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
const STAGE1_SEARCH_TIMEOUT_MS = 45_000;
const STAGE1_FALLBACK_TIMEOUT_MS = 35_000;
const STAGE2_TIMEOUT_MS = 45_000;
const PROMPT_GEN_TIMEOUT_MS = 60_000;

export class UpdateCancelledError extends Error {
  constructor() {
    super('Live-Update wurde abgebrochen.');
    this.name = 'UpdateCancelledError';
  }
}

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

const createTimedAbort = (timeoutMs: number, externalSignal?: AbortSignal) => {
  const controller = new AbortController();
  let timedOut = false;

  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort(new Error('TIMEOUT'));
  }, timeoutMs);

  const handleExternalAbort = () => {
    controller.abort(externalSignal?.reason || new Error('USER_ABORT'));
  };

  if (externalSignal) {
    if (externalSignal.aborted) {
      handleExternalAbort();
    } else {
      externalSignal.addEventListener('abort', handleExternalAbort, { once: true });
    }
  }

  return {
    signal: controller.signal,
    didTimeout: () => timedOut,
    isUserAborted: () => Boolean(externalSignal?.aborted),
    cleanup: () => {
      clearTimeout(timer);
      externalSignal?.removeEventListener('abort', handleExternalAbort);
    }
  };
};

const formatApiError = (error: unknown): string => {
  if (error instanceof UpdateCancelledError) return error.message;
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
  if (lower.includes('timeout') || lower.includes('timed out') || lower.includes('aborted')) {
    return 'Zeitüberschreitung bei der Antwort der Google API. Bitte versuche es erneut.';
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

const addCitationToMap = (
  sourcesMap: Map<string, UpdateSource>,
  ann: any
): void => {
  if (ann?.type !== 'url_citation' || typeof ann.url !== 'string' || !ann.url.trim()) return;
  const url = ann.url.trim();
  const title = typeof ann.title === 'string' && ann.title.trim() ? ann.title.trim() : url;
  const dedupeKey = `${title.toLowerCase()}|${url}`;
  if (!sourcesMap.has(dedupeKey)) {
    sourcesMap.set(dedupeKey, {
      title,
      url,
      isOfficialGoogle: isOfficialGoogleSource(url, title)
    });
  }
};

const mergeStepsIntoMetadata = (
  steps: any[],
  sourcesMap: Map<string, UpdateSource>,
  queriesSet: Set<string>
): void => {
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
            addCitationToMap(sourcesMap, ann);
          }
        }
      }
    }
  }
};

const LIVE_UPDATE_JSON_SCHEMA = {
  type: 'object',
  properties: {
    summary: {
      type: 'string',
      description:
        'Kurze, klare deutsche Zusammenfassung (2-3 Sätze), was laut aktuellen offiziellen Google-Quellen in Deutschland neu, umbenannt, geändert oder unverändert ist.'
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
      regionLabel: config.regionLabel,
      geminiModes: config.geminiModes.map((m) => m.title),
      geminiThinkingLevels: config.geminiThinkingLevels.map((l) => l.title),
      geminiTools: config.geminiTools.map((t) => t.title),
      notebookTools: config.notebookTools.map((t) => ({
        title: t.title,
        options: t.optionGroups.map((g) => `${g.label}: ${g.options.join(', ')}`)
      }))
    },
    null,
    2
  );
};

/**
 * Führt Stufe 1 per Streaming aus, sodass Suchanfragen & Quellen live angezeigt werden
 * und Timeouts / Abbrüche sofort greifen.
 */
const runStreamingStage1 = async (
  ai: GoogleGenAI,
  researchPrompt: string,
  useGoogleSearch: boolean,
  timeoutMs: number,
  externalSignal: AbortSignal | undefined,
  onProgress?: (progress: LiveUpdateProgress) => void
): Promise<{
  reportText: string;
  sources: UpdateSource[];
  searchQueries: string[];
  timedOutWithPartial: boolean;
}> => {
  const timed = createTimedAbort(timeoutMs, externalSignal);
  const sourcesMap = new Map<string, UpdateSource>();
  const queriesSet = new Set<string>();
  let reportText = '';
  let textStarted = false;

  try {
    const stream = await ai.interactions.create(
      {
        model: ENGINE_MODEL,
        input: researchPrompt,
        tools: useGoogleSearch ? [{ type: 'google_search' }] : undefined,
        generation_config: {
          thinking_level: 'low',
          max_output_tokens: 2048
        },
        stream: true,
        automatic_continuation: false,
        store: false
      },
      {
        retries: { strategy: 'none' },
        timeout_ms: timeoutMs,
        fetch_options: { signal: timed.signal }
      }
    );

    for await (const event of stream as AsyncIterable<any>) {
      if (event?.event_type === 'error') {
        const msg = event?.error?.message || 'Unbekannter Streaming-Fehler der Gemini API.';
        throw new Error(msg);
      }

      if (event?.event_type === 'step.start') {
        const step = event?.step;
        if (step?.type === 'google_search_call') {
          const qs: string[] = Array.isArray(step?.arguments?.queries) ? step.arguments.queries : [];
          qs.forEach((q) => q?.trim() && queriesSet.add(q.trim()));
          const latestQuery = qs[qs.length - 1];
          onProgress?.({
            stage: 1,
            message: 'Stufe 1/2: Live-Websuche bei Google läuft...',
            detail: latestQuery ? `Suche: „${latestQuery}“` : undefined
          });
        }
      }

      if (event?.event_type === 'step.delta') {
        const delta = event?.delta;
        if (delta?.type === 'google_search_call') {
          const qs: string[] = Array.isArray(delta?.arguments?.queries)
            ? delta.arguments.queries
            : [];
          qs.forEach((q) => q?.trim() && queriesSet.add(q.trim()));
          const latestQuery = qs[qs.length - 1];
          if (latestQuery) {
            onProgress?.({
              stage: 1,
              message: `Stufe 1/2: Live-Websuche (${queriesSet.size} ${
                queriesSet.size === 1 ? 'Abfrage' : 'Abfragen'
              })...`,
              detail: `Suche: „${latestQuery}“`
            });
          }
        } else if (delta?.type === 'text_annotation_delta' && Array.isArray(delta?.annotations)) {
          for (const ann of delta.annotations) {
            addCitationToMap(sourcesMap, ann);
          }
          onProgress?.({
            stage: 1,
            message: 'Stufe 1/2: Werte offizielle Quellen aus...',
            detail: `${sourcesMap.size} ${sourcesMap.size === 1 ? 'Quelle' : 'Quellen'} erfasst`
          });
        } else if (delta?.type === 'text' && typeof delta?.text === 'string') {
          reportText += delta.text;
          if (!textStarted) {
            textStarted = true;
            onProgress?.({
              stage: 1,
              message: useGoogleSearch
                ? 'Stufe 1/2: Fasse Web-Recherche zusammen...'
                : 'Stufe 1/2: Prüfe aktuellen Stand (Gemini 4 Wissen)...',
              detail:
                sourcesMap.size > 0
                  ? `${sourcesMap.size} Quellen gefunden`
                  : queriesSet.size > 0
                  ? `${queriesSet.size} Suchanfragen abgeschlossen`
                  : undefined
            });
          }
        }
      }

      if (event?.event_type === 'interaction.completed') {
        const steps = Array.isArray(event?.interaction?.steps) ? event.interaction.steps : [];
        mergeStepsIntoMetadata(steps, sourcesMap, queriesSet);
      }
    }

    const sources = Array.from(sourcesMap.values()).sort(
      (a, b) => Number(b.isOfficialGoogle) - Number(a.isOfficialGoogle)
    );

    return {
      reportText: reportText.trim(),
      sources,
      searchQueries: Array.from(queriesSet),
      timedOutWithPartial: false
    };
  } catch (err) {
    if (timed.isUserAborted()) {
      throw new UpdateCancelledError();
    }
    // If search timed out AFTER we already streamed a usable report, salvage it gracefully!
    if (timed.didTimeout() && reportText.trim().length >= 250) {
      const sources = Array.from(sourcesMap.values()).sort(
        (a, b) => Number(b.isOfficialGoogle) - Number(a.isOfficialGoogle)
      );
      return {
        reportText: reportText.trim(),
        sources,
        searchQueries: Array.from(queriesSet),
        timedOutWithPartial: true
      };
    }
    if (timed.didTimeout()) {
      const timeoutErr = new Error('STAGE1_TIMEOUT');
      throw timeoutErr;
    }
    throw err;
  } finally {
    timed.cleanup();
  }
};

/**
 * 2-Stufen Live-Update Engine:
 * Stufe 1: Schnelle Streaming-Recherche via Google Search Grounding (max. 45s, abbrechbar, sauberer Fallback)
 * Stufe 2: Striktes JSON-Schema-Structuring (max. 45s, abbrechbar) + Programmatischer Diff
 */
export const runLiveConfigUpdate = async (
  apiKey: string,
  currentConfig: DynamicConfig,
  onProgress?: (progress: LiveUpdateProgress) => void,
  externalSignal?: AbortSignal
): Promise<UpdateProposal> => {
  if (!apiKey.trim()) {
    throw new Error('Kein Gemini API Key hinterlegt.');
  }

  const ai = new GoogleGenAI({ apiKey: apiKey.trim() });
  const today = new Date().toISOString().slice(0, 10);
  const currentSnapshot = summarizeCurrentConfigForResearch(currentConfig);

  console.info('[LiveUpdate] Starte 2-Stufen-Prüfung (Deutschland / Google AI Pro)...');

  // --- STUFE 1: Schnelle Live-Recherche (Streaming) ---
  onProgress?.({
    stage: 1,
    message: 'Stufe 1/2: Starte Google-Websuche (Fokus: Deutschland · Google AI Pro)...'
  });

  const researchPrompt = `Heute ist der ${today}.
Prüfe kurz und präzise den AKTUELLEN offiziellen Stand in **DEUTSCHLAND (DE / EU / EWR)** für:
A) **Google Gemini Web-App (gemini.google.com)** – NUR **Google AI Pro** (keine Ultra-only Modelle wie Carbon, keine US-only/EWR-gesperrten Features!).
B) **Gemini Notebook (ehem. NotebookLM)** – Studio-Formate & Anpassungsoptionen in **Deutschland (Google AI Pro)**.

EFFIZIENZ- & QUELLENREGELN:
- Führe **maximal 3–4 kurze, gezielte Suchanfragen** durch (bevorzugt support.google.com, blog.google, ai.google.dev, deepmind.google).
- Schließe STRIKT alle US-only-, UK-only-, EWR-gesperrten oder Ultra-exklusiven Funktionen aus.
- Antworte **extrem kompakt im Stichpunkt-Format (max. 450 Wörter)** für diese 5 Punkte im Vergleich zu unserem aktuellen Stand:
  1. Gemini Modelle/Modi (DE, Google AI Pro)
  2. Gemini Denk-Tiefe / Thinking-Levels
  3. Gemini Tools (DE, Google AI Pro)
  4. Gemini Notebook Studio-Formate & deren Optionen (DE, Google AI Pro)
  5. Offizielle Google Prompting-Regeln (nur falls es echte Neuerungen für Gemini oder Notebook gibt)
- Benenne pro Punkt kurz: "Unverändert" ODER konkret "Neu / Umbenannt / Geändert / Entfernt".

AKTUELLER STAND IN DER APP:
${currentSnapshot}`;

  let researchReport = '';
  let sources: UpdateSource[] = [];
  let searchQueries: string[] = [];
  let usedWebSearch = true;
  let fallbackNotice: string | undefined;

  const t1Start = performance.now();
  try {
    const stage1 = await runStreamingStage1(
      ai,
      researchPrompt,
      true,
      STAGE1_SEARCH_TIMEOUT_MS,
      externalSignal,
      onProgress
    );
    researchReport = stage1.reportText;
    sources = stage1.sources;
    searchQueries = stage1.searchQueries;
    usedWebSearch = true;
    console.info(
      `[LiveUpdate] Stufe 1 abgeschlossen in ${Math.round(performance.now() - t1Start)}ms (${sources.length} Quellen, ${searchQueries.length} Suchanfragen).`
    );
  } catch (err) {
    if (err instanceof UpdateCancelledError || externalSignal?.aborted) {
      throw new UpdateCancelledError();
    }

    const errText = formatApiError(err);
    if (errText.includes('API Key ungültig')) {
      throw new Error(errText);
    }

    const isTimeout = err instanceof Error && err.message === 'STAGE1_TIMEOUT';
    if (isTimeout || isSearchGroundingUnsupportedError(err)) {
      usedWebSearch = false;
      fallbackNotice = isTimeout
        ? 'Die Live-Google-Suche hat nach 45 Sekunden nicht rechtzeitig geantwortet (Timeout). Der Abgleich erfolgte daher direkt auf Basis des aktuellen Wissens von Gemini 4 Hydrogen – du kannst die Live-Suche jederzeit erneut starten.'
        : 'Google Search Grounding ist für diesen API Key nicht freigeschaltet (erfordert Paid Tier in Google AI Studio, inkl. 5.000 kostenlose Suchanfragen/Monat). Der Abgleich erfolgte daher auf Basis des aktuellen Modellwissens von Gemini 4 Hydrogen.';

      console.warn('[LiveUpdate] Stufe 1 Fallback ohne Websuche:', err);
      onProgress?.({
        stage: 1,
        message: isTimeout
          ? 'Stufe 1/2: Websuche-Timeout – prüfe direkt mit Gemini 4 Wissen...'
          : 'Stufe 1/2: Live-Suche nicht verfügbar – prüfe mit Gemini 4 Wissen...'
      });

      const fallbackStage1 = await runStreamingStage1(
        ai,
        researchPrompt,
        false,
        STAGE1_FALLBACK_TIMEOUT_MS,
        externalSignal,
        onProgress
      );
      researchReport = fallbackStage1.reportText;
    } else {
      throw new Error(`Fehler bei Stufe 1 (Recherche): ${errText}`);
    }
  }

  if (!researchReport) {
    throw new Error('Die Recherche lieferte keine auswertbaren Ergebnisse zurück.');
  }

  if (externalSignal?.aborted) {
    throw new UpdateCancelledError();
  }

  // --- STUFE 2: Striktes Schema-Structuring ---
  onProgress?.({
    stage: 2,
    message: 'Stufe 2/2: Strukturiere Änderungen & erstelle Vergleichsvorschau...',
    detail: sources.length > 0 ? `${sources.length} Quellen übernommen` : undefined
  });

  const synthesisPrompt = `Du überführst den folgenden Recherche-Bericht in die strukturierte JSON-Konfiguration für den "Google AI Prompt Architect" (Sprache der UI: Deutsch, Region: AUSSCHLIESSLICH Deutschland / EU / EWR, Ziel-Abo: Google AI Pro).

WICHTIGE REGELN:
1. **STRIKTER DEUTSCHLAND-FILTER:** Übernimm AUSSCHLIESSLICH Modelle, Tools und Notebook-Studio-Optionen, die in **Deutschland (DE / EU / EWR)** offiziell für Google AI Pro verfügbar sind! Entferne oder ignoriere strikt alle US-only-, UK-only-, EWR-gesperrten oder Google-AI-Ultra-exklusiven Features. Nutze natürliche deutsche UI-Bezeichnungen.
2. **ECHTE UPDATES STATT STARRER DEFAULTS:** Wenn der Recherche-Bericht belegt, dass ein in Deutschland verfügbares Modell/Modus, Thinking-Level, Tool oder eine Notebook-Studio-Option umbenannt, neu freigeschaltet, im Aufbau verändert oder entfernt wurde, übernimm diese Änderung exakt!
3. **KEINE SCHEIN-ÄNDERUNGEN:** Wenn ein Element aus der bestehenden Konfiguration unverändert aktuell und in Deutschland verfügbar ist, behalte dessen exakte \`id\`, \`title\`, \`description\` und \`optionGroups\` bei, damit im Diff nur echte Änderungen erscheinen!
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

  const stage2Timed = createTimedAbort(STAGE2_TIMEOUT_MS, externalSignal);
  const t2Start = performance.now();
  let rawJsonText = '';

  try {
    const structuredInteraction = await ai.interactions.create(
      {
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
        automatic_continuation: false,
        store: false
      },
      {
        retries: { strategy: 'none' },
        timeout_ms: STAGE2_TIMEOUT_MS,
        fetch_options: { signal: stage2Timed.signal }
      }
    );
    rawJsonText = (structuredInteraction.output_text || '').trim();
    console.info(
      `[LiveUpdate] Stufe 2 abgeschlossen in ${Math.round(performance.now() - t2Start)}ms.`
    );
  } catch (err) {
    if (stage2Timed.isUserAborted()) {
      throw new UpdateCancelledError();
    }
    throw new Error(`Fehler bei Stufe 2 (Strukturierung): ${formatApiError(err)}`);
  } finally {
    stage2Timed.cleanup();
  }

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
      : 'Prüfung auf aktuelle Google-Standards (Deutschland · Google AI Pro) abgeschlossen.';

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

  const userPromptText = `Nutzerbeschreibung / Ziel:\n${
    request.userDescription || '(Siehe angehängte Referenzbilder)'
  }`;

  const hasImages = request.platform === AiPlatform.GEMINI && request.images.length > 0;

  let interactionInput:
    | string
    | Array<{
        type: 'user_input';
        content: Array<
          | { type: 'text'; text: string }
          | { type: 'image'; data: string; mime_type: string }
        >;
      }> = userPromptText;

  if (hasImages) {
    const contentBlocks: Array<
      | { type: 'text'; text: string }
      | { type: 'image'; data: string; mime_type: string }
    > = [{ type: 'text', text: userPromptText }];

    for (const img of request.images) {
      const base64Data = img.base64.includes(',') ? img.base64.split(',')[1] : img.base64;
      contentBlocks.push({
        type: 'image',
        data: base64Data,
        mime_type: img.mimeType || 'image/jpeg'
      });
    }

    interactionInput = [
      {
        type: 'user_input',
        content: contentBlocks
      }
    ];
  }

  const timed = createTimedAbort(PROMPT_GEN_TIMEOUT_MS);
  try {
    const interaction = await ai.interactions.create(
      {
        model: ENGINE_MODEL,
        system_instruction: systemInstruction,
        input: interactionInput,
        generation_config: {
          thinking_level: thinkingLevel
        },
        automatic_continuation: false,
        store: false
      },
      {
        retries: { strategy: 'none' },
        timeout_ms: PROMPT_GEN_TIMEOUT_MS,
        fetch_options: { signal: timed.signal }
      }
    );

    const text = (interaction.output_text || '').trim();
    if (!text) {
      throw new Error('Es konnte kein Prompt generiert werden.');
    }
    return text;
  } catch (err) {
    throw new Error(formatApiError(err));
  } finally {
    timed.cleanup();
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
  const timed = createTimedAbort(35_000);
  try {
    const interaction = await ai.interactions.create(
      {
        model: ENGINE_MODEL,
        system_instruction: `Du kürzt Prompts verlustarm und präzise. Behalte alle wichtigen Anforderungen, Quellen-Regeln und Stilvorgaben bei, aber bleibe ZWINGEND unter ${maxChars} Zeichen (inkl. Leerzeichen). Gib NUR den gekürzten Prompt zurück.`,
        input: `Kürze folgenden Prompt auf maximal ${maxChars} Zeichen (aktuell ${promptText.length} Zeichen):\n\n${promptText}`,
        generation_config: {
          thinking_level: 'low'
        },
        automatic_continuation: false,
        store: false
      },
      {
        retries: { strategy: 'none' },
        timeout_ms: 35_000,
        fetch_options: { signal: timed.signal }
      }
    );
    return (interaction.output_text || '').trim() || promptText;
  } catch (err) {
    throw new Error(formatApiError(err));
  } finally {
    timed.cleanup();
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
  const timed = createTimedAbort(45_000);

  try {
    const interaction = await ai.interactions.create(
      {
        model: ENGINE_MODEL,
        input: [
          {
            type: 'user_input',
            content: [
              {
                type: 'text',
                text: 'Erstelle ein präzises Transkript dieser Sprachaufnahme in der gesprochenen Sprache. Entferne offensichtliche Fülllaute, aber verändere keinen Inhalt. Gib ausschließlich den transkribierten Text zurück.'
              },
              {
                type: 'audio',
                data: base64Audio,
                mime_type: cleanMime
              }
            ]
          }
        ],
        generation_config: {
          thinking_level: 'low'
        },
        automatic_continuation: false,
        store: false
      },
      {
        retries: { strategy: 'none' },
        timeout_ms: 45_000,
        fetch_options: { signal: timed.signal }
      }
    );

    return (interaction.output_text || '').trim();
  } catch (err) {
    throw new Error(formatApiError(err));
  } finally {
    timed.cleanup();
  }
};
