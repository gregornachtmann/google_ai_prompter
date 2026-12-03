import { GoogleGenAI } from '@google/genai';
import {
  AiPlatform,
  DynamicConfig,
  LiveUpdateProgress,
  PromptGenerationRequest,
  UpdateProposal,
  UpdateSource
} from '../types';
import { computeConfigDiff, RawProposedPayload, sanitizeProposedConfig } from './configDiff';

const ENGINE_MODEL = 'gemini-4-hydrogen';

const OFFICIAL_GOOGLE_HOSTS = [
  'blog.google',
  'support.google.com',
  'ai.google.dev',
  'ai.google',
  'deepmind.google',
  'workspace.google.com',
  'gemini.google',
  'gemini.google.com',
  'notebook.google',
  'notebook.google.com',
  'notebooklm.google',
  'notebooklm.google.com',
  'googleblog.com',
  'developers.googleblog.com',
  'cloud.google.com',
  'aistudio.google.com',
  'google.com'
];

const isOfficialGoogleSource = (url: string, title: string): boolean => {
  const haystack = `${title} ${url}`.toLowerCase();
  try {
    const host = new URL(url).hostname.toLowerCase();
    if (
      host !== 'vertexaisearch.cloud.google.com' &&
      OFFICIAL_GOOGLE_HOSTS.some((h) => host === h || host.endsWith(`.${h}`))
    ) {
      return true;
    }
  } catch {
    // ignore malformed URL
  }
  return OFFICIAL_GOOGLE_HOSTS.some(
    (domain) =>
      haystack.includes(domain) &&
      !haystack.includes('reddit.com') &&
      !haystack.includes('medium.com') &&
      !haystack.includes('youtube.com')
  );
};

const formatApiError = (error: unknown): string => {
  const message =
    error instanceof Error ? error.message : typeof error === 'string' ? error : String(error);
  const lower = message.toLowerCase();
  if (
    lower.includes('api key') ||
    lower.includes('api_key_invalid') ||
    lower.includes('401') ||
    lower.includes('unauthenticated')
  ) {
    return 'API Key ungültig oder abgelaufen. Bitte prüfe deinen Gemini API Key oben rechts.';
  }
  if (lower.includes('429') || lower.includes('resource_exhausted') || lower.includes('quota')) {
    return 'API-Kontingent (Rate Limit) vorübergehend erschöpft. Bitte warte kurz und versuche es erneut.';
  }
  return message;
};

const isSearchGroundingUnsupportedError = (error: unknown): boolean => {
  const msg = (error instanceof Error ? error.message : String(error)).toLowerCase();
  return (
    msg.includes('google_search') ||
    msg.includes('grounding') ||
    msg.includes('search') ||
    msg.includes('free tier') ||
    msg.includes('billing') ||
    msg.includes('403') ||
    msg.includes('permission_denied') ||
    msg.includes('not supported') ||
    msg.includes('not available')
  );
};

const extractCitationsAndQueries = (
  interaction: any
): { sources: UpdateSource[]; searchQueries: string[] } => {
  const sourcesMap = new Map<string, UpdateSource>();
  const queriesSet = new Set<string>();

  const steps = Array.isArray(interaction?.steps) ? interaction.steps : [];
  for (const step of steps) {
    if (step?.type === 'google_search_call' && Array.isArray(step?.arguments?.queries)) {
      for (const q of step.arguments.queries) {
        if (typeof q === 'string' && q.trim()) queriesSet.add(q.trim());
      }
    }
    if (step?.type === 'model_output' && Array.isArray(step?.content)) {
      for (const block of step.content) {
        if (block?.type === 'text' && Array.isArray(block?.annotations)) {
          for (const ann of block.annotations) {
            if (ann?.type === 'url_citation' && typeof ann.url === 'string' && ann.url.trim()) {
              const url = ann.url.trim();
              const title =
                typeof ann.title === 'string' && ann.title.trim() ? ann.title.trim() : url;
              const dedupeKey = `${title.toLowerCase()}|${url}`;
              if (!sourcesMap.has(dedupeKey)) {
                sourcesMap.set(dedupeKey, {
                  title,
                  url,
                  isOfficialGoogle: isOfficialGoogleSource(url, title)
                });
              }
            }
          }
        }
      }
    }
  }

  // Sort official Google sources first
  const sources = Array.from(sourcesMap.values()).sort(
    (a, b) => Number(b.isOfficialGoogle) - Number(a.isOfficialGoogle)
  );

  return {
    sources,
    searchQueries: Array.from(queriesSet)
  };
};

const LIVE_UPDATE_JSON_SCHEMA = {
  type: 'object',
  properties: {
    summary: {
      type: 'string',
      description:
        'Kurze, klare deutsche Zusammenfassung (2-3 Sätze), was laut aktuellen offiziellen Google-Quellen neu, umbenannt, geändert oder unverändert ist.'
    },
    aiNotes: {
      type: 'array',
      description: 'Liste konkreter, knapper Stichpunkte zu wichtigen Funden oder Änderungen.',
      items: { type: 'string' }
    },
    geminiModes: {
      type: 'array',
      description:
        'Aktuelle Modell-/Modus-Auswahl in der Gemini Web-App (gemini.google.com) für Google AI Pro in DEUTSCHLAND (DE / EU) – OHNE Ultra-only und OHNE US-only Modelle.',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          title: { type: 'string' },
          badge: { type: 'string' },
          description: { type: 'string' },
          promptGuidance: { type: 'string' },
          executionTier: { type: 'string', enum: ['fast', 'balanced', 'deep'] }
        },
        required: ['id', 'title', 'description', 'promptGuidance', 'executionTier']
      }
    },
    geminiThinkingLevels: {
      type: 'array',
      description:
        'Aktuelle in Deutschland (DE / EU) verfügbare Denk-Tiefen / Thinking-Levels für Gemini (z.B. Standard (Auto), Low, Medium, High, xHigh). Leeres Array nur, falls Google diese komplett abgeschafft hat.',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          title: { type: 'string' },
          description: { type: 'string' },
          promptGuidance: { type: 'string' }
        },
        required: ['id', 'title', 'description', 'promptGuidance']
      }
    },
    geminiTools: {
      type: 'array',
      description:
        'Aktuelle in DEUTSCHLAND (DE / EU / EWR) offiziell freigeschaltete Werkzeuge in der Gemini Web-App (gemini.google.com) für Google AI Pro (inkl. Standard-Chat). Keine US-only oder im EWR gesperrten Funktionen!',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          title: { type: 'string' },
          description: { type: 'string' },
          promptGuidance: { type: 'string' }
        },
        required: ['id', 'title', 'description', 'promptGuidance']
      }
    },
    notebookTools: {
      type: 'array',
      description:
        'Aktuelle in DEUTSCHLAND (DE / EU / EWR) für Google AI Pro verfügbare Studio-Formate & Chat in Gemini Notebook (ehem. NotebookLM) mit ihren real existierenden Anpassungsoptionen.',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          title: { type: 'string' },
          description: { type: 'string' },
          recommendedCharLimit: { type: 'string' },
          promptGuidance: { type: 'string' },
          optionGroups: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                label: { type: 'string' },
                options: {
                  type: 'array',
                  items: { type: 'string' }
                }
              },
              required: ['label', 'options']
            }
          }
        },
        required: ['id', 'title', 'description', 'optionGroups', 'promptGuidance']
      }
    },
    geminiRules: {
      type: 'string',
      description:
        'Umfangreiche, nummerierte offizielle Google Prompting-Regeln (6-8 Punkte, getrennt mit \\n) speziell für Google Gemini (Google AI Pro).'
    },
    notebookRules: {
      type: 'string',
      description:
        'Umfangreiche, nummerierte offizielle Google Prompting-Regeln (5-7 Punkte, getrennt mit \\n) speziell für Gemini Notebook (ehem. NotebookLM).'
    }
  },
  required: [
    'summary',
    'aiNotes',
    'geminiModes',
    'geminiThinkingLevels',
    'geminiTools',
    'notebookTools',
    'geminiRules',
    'notebookRules'
  ]
};

const summarizeCurrentConfigForResearch = (config: DynamicConfig): string => {
  return JSON.stringify(
    {
      planLabel: config.planLabel,
      geminiModes: config.geminiModes.map((m) => ({
        id: m.id,
        title: m.title,
        badge: m.badge,
        executionTier: m.executionTier
      })),
      geminiThinkingLevels: config.geminiThinkingLevels.map((l) => ({
        id: l.id,
        title: l.title
      })),
      geminiTools: config.geminiTools.map((t) => ({
        id: t.id,
        title: t.title
      })),
      notebookTools: config.notebookTools.map((t) => ({
        id: t.id,
        title: t.title,
        optionGroups: t.optionGroups
      }))
    },
    null,
    2
  );
};

/**
 * 2-Stufen Live-Update Engine:
 * Stufe 1: Offizielle Google-Recherche via Google Search Grounding (mit sauberem Free-Tier-Fallback)
 * Stufe 2: Striktes JSON-Schema-Structuring + Validierung + Programmatischer Diff
 */
export const runLiveConfigUpdate = async (
  apiKey: string,
  currentConfig: DynamicConfig,
  onProgress?: (progress: LiveUpdateProgress) => void
): Promise<UpdateProposal> => {
  if (!apiKey.trim()) {
    throw new Error('Kein Gemini API Key hinterlegt.');
  }

  const ai = new GoogleGenAI({ apiKey: apiKey.trim() });
  const today = new Date().toISOString().slice(0, 10);
  const currentSnapshot = summarizeCurrentConfigForResearch(currentConfig);

  // --- STUFE 1: Live-Recherche ---
  onProgress?.({
    stage: 1,
    message: 'Stufe 1/2: Recherchiere offizielle Google-Quellen (Fokus: Deutschland / Google AI Pro)...'
  });

  const researchPrompt = `Heute ist der ${today}.
Du bist ein präziser Recherche-Analyst für offizielle Google-KI-Produkte in DEUTSCHLAND.
Recherchiere den AKTUELLEN, OFFIZIELLEN Stand für zwei Google-Produkte:
A) **Google Gemini Web-App (gemini.google.com)** – AUSSCHLIESSLICH für **Google AI Pro** Abonnenten in **DEUTSCHLAND (DE / EU / EWR)** (schließe Ultra-only Modelle/Features explizit aus!).
B) **Gemini Notebook (ehemals NotebookLM)** – AUSSCHLIESSLICH Funktionen, Studio-Formate & Anpassungsoptionen, die in **DEUTSCHLAND (DE / EU / EWR)** für Google AI Pro freigeschaltet sind.

STRENGE REGIONAL- & QUELLENREGELN (ZWINGEND):
1. **NUR DEUTSCHLAND-VERFÜGBARE FUNKTIONEN:** Prüfe bei JEDEM Modell, Tool und Studio-Format ausdrücklich die Verfügbarkeit in **Deutschland / der EU / im EWR**!
   - Schließe STRIKT alle US-only-, UK-only-, nur auf Englisch beschränkten Labs-/Preview-Features oder im EWR gesperrten Funktionen aus (z. B. automatisierte KI-Telefonanrufe, US-only Chrome Auto-Browsing, US-only Personal Intelligence / Tasks, im EWR blockierte Video-Upload-Bearbeitung oder Google-AI-Ultra-exklusive Modelle wie Gemini 4 Carbon).
   - Wenn für ein neu angekündigtes Feature NICHT klar belegt ist, dass es bereits in Deutschland / im EWR ausgerollt wurde, nimm es NICHT als aktives Feature auf (erwähne es höchstens kurz als Randnotiz "noch nicht in DE verfügbar").
2. **OFFIZIELLE QUELLEN:** Bevorzuge strikt offizielle Google-Quellen: support.google.com (insbesondere deutsche Hilfeseiten & Länderverfügbarkeitslisten), blog.google, ai.google.dev, deepmind.google, workspace.google.com, gemini.google, notebook.google / notebooklm.google. Ignoriere unbestätigte Gerüchte oder Influencer-Tipps.

Prüfe konkret folgende 5 Bereiche für **Deutschland + Google AI Pro** und vergleiche sie mit unserem AKTUELLEN Konfigurations-Stand unten:
1. **Gemini Modelle / Modi (Google AI Pro in DE)**: Wie heißen die aktuell in Deutschland auswählbaren Modelle/Modi auf gemini.google.com für Google AI Pro? Gab es Umbenennungen, neue Modelle oder entfernte Modi?
2. **Gemini Denk-Tiefe / Thinking-Levels (in DE)**: Welche Thinking-/Reasoning-Stufen (z. B. Low, Medium, High, xHigh) existieren aktuell?
3. **Gemini Werkzeuge (Tools in Google AI Pro in DE)**: Welche Werkzeuge sind in Deutschland direkt auf gemini.google.com verfügbar (z. B. Standard-Chat, Deep Research, Canvas, Bild erstellen, Video erstellen [Text/Bild-zu-Video], Musik erstellen, Lernhilfe, Gems / Skills)? Ist ein echtes neues, in Deutschland freigeschaltetes Tool hinzugekommen, umbenannt oder entfernt worden?
4. **Gemini Notebook (ehem. NotebookLM) Studio-Inhalte & Optionen (in DE)**: Welche Studio-Tools sind in Deutschland für Google AI Pro nutzbar (Audio-Zusammenfassung, Videoübersicht, Infografik, Präsentation, Berichte, Mindmap, Karteikarten, Quiz, Datentabelle, Datenanalyse & Code, Quellen-Chat oder neue in DE verfügbare Studio-Formate)? Welche echten Anpassungsoptionen bieten diese Tools heute?
5. **Offizielle Google Prompting Best Practices**: Was sind die aktuellsten offiziellen Google-Empfehlungen für:
   - Gemini Prompting (inkl. Reasoning-/Thinking-Modelle, Struktur, Delimiter, Multimodal)
   - Gemini Notebook / NotebookLM Prompting (Source-Grounding, Studio-Steuerung / Producer Notes, Zitate)

AKTUELLER STAND IN UNSERER APP (zum Vergleich):
${currentSnapshot}

Erstelle einen strukturierten, faktenbasierten Recherche-Bericht auf Deutsch. Benenne klar:
- Was sich für Nutzer in **Deutschland (Google AI Pro)** gegenüber dem aktuellen Stand wirklich geändert hat (Neu / Umbenannt / Aktualisiert / Entfernt)
- Welche US-only/Ultra-Features bewusst ausgeschlossen wurden
- Was unverändert geblieben ist.`;

  let researchReport = '';
  let sources: UpdateSource[] = [];
  let searchQueries: string[] = [];
  let usedWebSearch = true;
  let fallbackNotice: string | undefined;

  try {
    const searchInteraction = await ai.interactions.create({
      model: ENGINE_MODEL,
      input: researchPrompt,
      tools: [{ type: 'google_search' }],
      generation_config: {
        thinking_level: 'medium'
      },
      store: false
    });

    researchReport = (searchInteraction.output_text || '').trim();
    const extracted = extractCitationsAndQueries(searchInteraction);
    sources = extracted.sources;
    searchQueries = extracted.searchQueries;
    usedWebSearch = true;
  } catch (err) {
    // Auth errors must surface immediately
    const errText = formatApiError(err);
    if (errText.includes('API Key ungültig')) {
      throw new Error(errText);
    }

    if (isSearchGroundingUnsupportedError(err)) {
      usedWebSearch = false;
      fallbackNotice =
        'Google Search Grounding ist für diesen API Key nicht freigeschaltet (erfordert Paid Tier in Google AI Studio, inkl. 5.000 kostenlose Suchanfragen/Monat). Der Abgleich erfolgte daher auf Basis des aktuellen Modellwissens von Gemini 4 Hydrogen.';

      onProgress?.({
        stage: 1,
        message: 'Stufe 1/2: Live-Suche nicht verfügbar – prüfe mit aktuellem Gemini 4 Wissen...'
      });

      const fallbackInteraction = await ai.interactions.create({
        model: ENGINE_MODEL,
        input: researchPrompt,
        generation_config: {
          thinking_level: 'medium'
        },
        store: false
      });
      researchReport = (fallbackInteraction.output_text || '').trim();
    } else {
      throw new Error(`Fehler bei Stufe 1 (Recherche): ${errText}`);
    }
  }

  if (!researchReport) {
    throw new Error('Die Recherche lieferte keine auswertbaren Ergebnisse zurück.');
  }

  // --- STUFE 2: Striktes Schema-Structuring ---
  onProgress?.({
    stage: 2,
    message: 'Stufe 2/2: Strukturiere Änderungen & erstelle Vergleichsvorschau...'
  });

  const synthesisPrompt = `Du überführst den folgenden Recherche-Bericht in die strukturierte JSON-Konfiguration für den "Google AI Prompt Architect" (Sprache der UI: Deutsch, Region: AUSSCHLIESSLICH Deutschland / EU / EWR, Ziel-Abo: Google AI Pro).

WICHTIGE REGELN:
1. **STRIKTER DEUTSCHLAND-FILTER:** Übernimm AUSSCHLIESSLICH Modelle, Tools und Notebook-Studio-Optionen, die in **Deutschland (DE / EU / EWR)** offiziell für Google AI Pro verfügbar sind! Entferne oder ignoriere strikt alle US-only-, UK-only-, EWR-gesperrten oder Google-AI-Ultra-exklusiven Features. Nutze natürliche deutsche UI-Bezeichnungen.
2. **ECHTE UPDATES STATT STARRER DEFAULTS:** Wenn der Recherche-Bericht belegt, dass ein in Deutschland verfügbares Modell/Modus, Thinking-Level, Tool oder eine Notebook-Studio-Option umbenannt, neu freigeschaltet, im Aufbau verändert oder entfernt wurde, übernimm diese Änderung exakt!
3. **KEINE SCHEIN-ÄNDERUNGEN:** Wenn ein Element aus der bestehenden Konfiguration unverändert aktuell und in Deutschland verfügbar ist, behalte dessen exakte \`id\` und \`title\` bei, damit im Diff nur echte Änderungen erscheinen!
4. **STRIKTE TRENNUNG:** Mische niemals Gemini-Tools in \`notebookTools\` (z.B. gehört Deep Research zu Gemini) und niemals Ultra-only Features in Google AI Pro.
5. **OPTIONEN NUR WENN REAL:** Erfinde für Notebook-Studio-Tools keine Optionen, die es dort nicht gibt (z.B. Mindmap hat leeres \`optionGroups: []\`, falls keine Studio-Optionen existieren).
6. **GETRENNTE REGELWERKE:**
   - \`geminiRules\`: 6–8 präzise, nummerierte offizielle Google Prompting-Anweisungen (mit \\n) speziell für Gemini (Google AI Pro in DE, Reasoning/Thinking, Multimodal, Struktur).
   - \`notebookRules\`: 5–7 präzise, nummerierte offizielle Google Prompting-Anweisungen (mit \\n) speziell für Gemini Notebook (striktes Source-Grounding, Halluzinationsschutz, Studio Producer Notes).
   Falls sich die Regeln fachlich nicht verbessert haben, übernimm die bestehenden Regeln unverändert.

BESTEHENDE KONFIGURATION:
${JSON.stringify(
  {
    geminiModes: currentConfig.geminiModes,
    geminiThinkingLevels: currentConfig.geminiThinkingLevels,
    geminiTools: currentConfig.geminiTools,
    notebookTools: currentConfig.notebookTools,
    geminiRules: currentConfig.geminiRules,
    notebookRules: currentConfig.notebookRules
  },
  null,
  2
)}

RECHERCHE-BERICHT (Stufe 1):
${researchReport}`;

  let structuredInteraction;
  try {
    structuredInteraction = await ai.interactions.create({
      model: ENGINE_MODEL,
      input: synthesisPrompt,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: LIVE_UPDATE_JSON_SCHEMA
      },
      generation_config: {
        thinking_level: 'low'
      },
      store: false
    });
  } catch (err) {
    throw new Error(`Fehler bei Stufe 2 (Strukturierung): ${formatApiError(err)}`);
  }

  const rawJsonText = (structuredInteraction.output_text || '').trim();
  if (!rawJsonText) {
    throw new Error('Stufe 2 lieferte kein JSON-Ergebnis zurück.');
  }

  let parsedPayload: RawProposedPayload & { summary?: string; aiNotes?: string[] };
  try {
    parsedPayload = JSON.parse(rawJsonText);
  } catch {
    throw new Error('Das strukturierte Update-JSON konnte nicht geparst werden.');
  }

  const summary =
    typeof parsedPayload.summary === 'string' && parsedPayload.summary.trim()
      ? parsedPayload.summary.trim()
      : 'Prüfung auf aktuelle Google-Standards abgeschlossen.';

  const aiNotes = Array.isArray(parsedPayload.aiNotes)
    ? parsedPayload.aiNotes.filter((n): n is string => typeof n === 'string' && n.trim().length > 0)
    : [];

  const proposedConfig = sanitizeProposedConfig(
    parsedPayload,
    currentConfig,
    sources,
    summary,
    usedWebSearch
  );

  const { diffs, totalChanges } = computeConfigDiff(currentConfig, proposedConfig);

  return {
    proposedConfig,
    summary,
    aiNotes,
    sources,
    searchQueries,
    usedWebSearch,
    fallbackNotice,
    diffs,
    totalChanges
  };
};

/**
 * Generiert den optimierten Prompt für Gemini LLM oder Gemini Notebook (NotebookLM).
 */
export const generateOptimizedPrompt = async (
  request: PromptGenerationRequest,
  config: DynamicConfig,
  apiKey: string
): Promise<string> => {
  if (!apiKey.trim()) {
    throw new Error('Fehlender API Key. Bitte gib deinen Gemini API Key oben rechts ein.');
  }

  const ai = new GoogleGenAI({ apiKey: apiKey.trim() });

  let systemInstruction = '';
  let thinkingLevel: 'low' | 'medium' | 'high' = 'medium';

  if (request.platform === AiPlatform.GEMINI) {
    const tool = request.geminiTool;
    const mode = request.geminiMode;
    const level = request.geminiThinkingLevel;

    if (mode?.executionTier === 'fast') thinkingLevel = 'low';
    else if (mode?.executionTier === 'deep') thinkingLevel = 'high';
    else thinkingLevel = 'medium';

    const toolContext =
      !tool || tool.id === 'standard-chat'
        ? 'den normalen Standard-Chat (ohne speziellen Werkzeug-Fokus)'
        : `das Gemini-Werkzeug "${tool.title}" (${tool.description})`;

    systemInstruction = `Du bist ein Weltklasse-Prompt-Architect, spezialisiert auf die Google Gemini Web-App (Google AI Pro, Deutschland / EU).
Deine Aufgabe: Verwandle die Nutzerbeschreibung in einen sofort einsatzbereiten, hochoptimierten Prompt.

**Ziel-Konfiguration in Gemini (Google AI Pro · Deutschland):**
- **Region & Verfügbarkeit:** Deutschland (DE / EU / EWR) – referenziere ausschließlich Funktionen, die in Deutschland verfügbar sind.
- **Werkzeug:** ${toolContext}
${tool?.promptGuidance ? `- **Werkzeug-Strategie:** ${tool.promptGuidance}` : ''}
- **Modell / Modus:** ${mode ? `${mode.title}${mode.badge ? ` (${mode.badge})` : ''} — ${mode.description}` : 'Auto'}
${mode?.promptGuidance ? `- **Modell-Strategie:** ${mode.promptGuidance}` : ''}
${
  level
    ? `- **Denk-Tiefe / Thinking-Level:** ${level.title} — ${level.promptGuidance}`
    : ''
}
- **Angehängte Referenzbilder:** ${
      request.images.length > 0
        ? `JA (${request.images.length} Bild(er)). Analysiere die Bilder sorgfältig und referenziere relevante visuelle Details im Prompt.`
        : 'Nein'
    }

**OFFIZIELLE GOOGLE GEMINI PROMPTING-REGELN (Zwingend beachten):**
${config.geminiRules}

**Ausgaberegel:**
- Antworte in der Sprache der Nutzerbeschreibung (standardmäßig Deutsch, außer der Nutzer wünscht eine andere Sprache).
- Gib AUSSCHLIESSLICH den fertigen, direkt kopierbaren Prompt aus – ohne einleitende Sätze, ohne Meta-Kommentare und ohne umschließende Markdown-Codeblöcke.`;
  } else {
    const tool = request.notebookTool;
    const selections = request.notebookSelections || {};
    const settingsString = Object.entries(selections)
      .filter(([, val]) => val && val.trim())
      .map(([key, val]) => `- ${key}: "${val}"`)
      .join('\n');

    const charLimit = request.notebookCharLimit || 'Keine Begrenzung';
    const limitInstruction =
      charLimit !== 'Keine Begrenzung'
        ? `\n\n**STRIKTES ZEICHENLIMIT:** Der generierte Prompt DARF MAXIMAL ${charLimit} ZEICHEN (inkl. Leerzeichen) lang sein! Formuliere maximal prägnant und dicht, damit er sicher in das Studio-Eingabefeld von Gemini Notebook passt.`
        : '';

    systemInstruction = `Du bist ein Experte für Google Gemini Notebook (ehemals NotebookLM) Prompting und Studio-Regie (Google AI Pro, Deutschland / EU).
Deine Aufgabe: Erstelle eine perfekt optimierte Instruktion bzw. ein sofort nutzbares Prompt-Template für Gemini Notebook.

**Ziel-Konfiguration in Gemini Notebook (Deutschland):**
- **Region & Verfügbarkeit:** Deutschland (DE / EU / EWR) – referenziere ausschließlich Funktionen, die in Deutschland verfügbar sind.
- **Ausgabe-Typ / Studio-Tool:** ${tool ? `${tool.title} (${tool.description})` : 'Freier Quellen-Chat'}
${tool?.promptGuidance ? `- **Tool-Strategie:** ${tool.promptGuidance}` : ''}
${settingsString ? `- **Gewählte Studio-Einstellungen:**\n${settingsString}` : ''}${limitInstruction}

**OFFIZIELLE GOOGLE GEMINI NOTEBOOK PROMPTING-REGELN (Zwingend beachten):**
${config.notebookRules}

**Ausgaberegel:**
- Antworte in der Sprache der Nutzerbeschreibung (standardmäßig Deutsch, außer der Nutzer wünscht eine andere Sprache).
- Gib AUSSCHLIESSLICH die fertige, direkt in Gemini Notebook kopierbare Instruktion aus – ohne Einleitung, ohne Meta-Kommentare und ohne umschließende Codeblöcke.`;
  }

  const inputBlocks: Array<
    | { type: 'text'; text: string }
    | { type: 'image'; data: string; mime_type: string }
  > = [
    {
      type: 'text',
      text: `Nutzerbeschreibung / Ziel:\n${request.userDescription || '(Siehe angehängte Referenzbilder)'}`
    }
  ];

  if (request.platform === AiPlatform.GEMINI && request.images.length > 0) {
    for (const img of request.images) {
      const base64Data = img.base64.includes(',') ? img.base64.split(',')[1] : img.base64;
      inputBlocks.push({
        type: 'image',
        data: base64Data,
        mime_type: img.mimeType || 'image/jpeg'
      });
    }
  }

  try {
    const interaction = await ai.interactions.create({
      model: ENGINE_MODEL,
      system_instruction: systemInstruction,
      input: inputBlocks,
      generation_config: {
        thinking_level: thinkingLevel
      },
      store: false
    });

    const text = (interaction.output_text || '').trim();
    if (!text) {
      throw new Error('Es konnte kein Prompt generiert werden.');
    }
    return text;
  } catch (err) {
    throw new Error(formatApiError(err));
  }
};

/**
 * Kürzt einen generierten Prompt intelligent auf ein gewünschtes Zeichenlimit (für NotebookLM Studio-Felder).
 */
export const shortenPromptToLimit = async (
  promptText: string,
  maxChars: number,
  apiKey: string
): Promise<string> => {
  const ai = new GoogleGenAI({ apiKey: apiKey.trim() });
  try {
    const interaction = await ai.interactions.create({
      model: ENGINE_MODEL,
      system_instruction: `Du kürzt Prompts verlustarm und präzise. Behalte alle wichtigen Anforderungen, Quellen-Regeln und Stilvorgaben bei, aber bleibe ZWINGEND unter ${maxChars} Zeichen (inkl. Leerzeichen). Gib NUR den gekürzten Prompt zurück.`,
      input: `Kürze folgenden Prompt auf maximal ${maxChars} Zeichen (aktuell ${promptText.length} Zeichen):\n\n${promptText}`,
      generation_config: {
        thinking_level: 'low'
      },
      store: false
    });
    return (interaction.output_text || '').trim() || promptText;
  } catch (err) {
    throw new Error(formatApiError(err));
  }
};

/**
 * Transkribiert eine Sprachaufnahme über Gemini 4 Hydrogen (Inline-Audio).
 */
export const transcribeAudio = async (
  base64Audio: string,
  mimeType: string,
  apiKey: string
): Promise<string> => {
  if (!apiKey.trim()) {
    throw new Error('Fehlender API Key für die Transkription.');
  }

  const ai = new GoogleGenAI({ apiKey: apiKey.trim() });
  const cleanMime = mimeType.split(';')[0] || 'audio/webm';

  try {
    const interaction = await ai.interactions.create({
      model: ENGINE_MODEL,
      input: [
        {
          type: 'text',
          text: 'Erstelle ein präzises Transkript dieser Sprachaufnahme in der gesprochenen Sprache. Entferne offensichtliche Fülllaute, aber verändere keinen Inhalt. Gib ausschließlich den transkribierten Text zurück.'
        },
        {
          type: 'audio',
          data: base64Audio,
          mime_type: cleanMime
        }
      ],
      generation_config: {
        thinking_level: 'low'
      },
      store: false
    });

    return (interaction.output_text || '').trim();
  } catch (err) {
    throw new Error(formatApiError(err));
  }
};
