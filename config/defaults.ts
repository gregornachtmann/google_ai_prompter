import {
  DynamicConfig,
  GeminiMode,
  GeminiThinkingLevel,
  GeminiTool,
  NotebookStudioTool,
  UpdateSource
} from '../types';

export const CURRENT_SCHEMA_VERSION = 2;

export const DEFAULT_GEMINI_MODES: GeminiMode[] = [
  {
    id: 'auto',
    title: 'Auto',
    badge: 'Empfohlen',
    description:
      'Gemini wählt automatisch das passende Modell und die ideale Denk-Tiefe für deine Anfrage.',
    promptGuidance:
      'Formuliere klar, strukturiert und zielorientiert, damit das automatische Routing die Komplexität eindeutig erkennt.',
    executionTier: 'balanced'
  },
  {
    id: 'gemini-4-hydrogen',
    title: 'Gemini 4 Hydrogen',
    badge: 'Fast / Schnell',
    description:
      'Schnelles, effizientes Modell für Alltagsaufgaben, Entwürfe, Zusammenfassungen und rasche Iterationen.',
    promptGuidance:
      'Halte Anweisungen direkt, kompakt und explizit. Gib klare Formatvorgaben und bei Bedarf 1–2 kurze Beispiele (Few-Shot).',
    executionTier: 'fast'
  },
  {
    id: 'gemini-4-neon',
    title: 'Gemini 4 Neon',
    badge: 'Pro / Komplex',
    description:
      'Leistungsstarkes Frontier-Modell im Google AI Pro Abo für tiefgehende Analysen, komplexes Coding, Planung und mehrstufige Logik.',
    promptGuidance:
      'Definiere Ziel, Randbedingungen, Bewertungskriterien und gewünschtes Ergebnisformat präzise – überlasse dem Modell die interne Herleitung ohne starres Schritt-für-Schritt-Mikromanagement.',
    executionTier: 'deep'
  }
];

export const DEFAULT_GEMINI_THINKING_LEVELS: GeminiThinkingLevel[] = [
  {
    id: 'auto',
    title: 'Standard (Auto)',
    description: 'Gemini bestimmt die Denk-Tiefe dynamisch je nach Komplexität.',
    promptGuidance: 'Keine spezielle Denk-Tiefe erzwingen; klar strukturierte Aufgabenstellung nutzen.'
  },
  {
    id: 'low',
    title: 'Low',
    description: 'Geringe Denk-Zeit für schnelle, direkte Antworten bei klaren Aufgaben.',
    promptGuidance: 'Sehr direkte, eindeutige Aufgabenstellung mit konkreter Ausgabestruktur.'
  },
  {
    id: 'medium',
    title: 'Medium',
    description: 'Ausgewogene Balance aus Geschwindigkeit und logischer Analyse.',
    promptGuidance: 'Klare Ziele, Kontext und gewünschte Struktur vorgeben; kurze Begründungen anfordern.'
  },
  {
    id: 'high',
    title: 'High',
    description: 'Tiefes Durchdenken für komplexe Analysen, Strategien, Mathe und Code.',
    promptGuidance:
      'Präzise Randbedingungen, Qualitätskriterien, Randfälle und Zielformat definieren; Raum für fundierte Abwägung lassen.'
  },
  {
    id: 'xhigh',
    title: 'xHigh',
    description: 'Maximale Reasoning-Tiefe für besonders anspruchsvolle Logik- und Architekturaufgaben.',
    promptGuidance:
      'Vollständigen Problemkontext, harte Constraints, Verifikationskriterien und erwartete Tiefe exakt benennen.'
  }
];

export const DEFAULT_GEMINI_TOOLS: GeminiTool[] = [
  {
    id: 'standard-chat',
    title: 'Standard-Chat',
    description: 'Der normale, freie Chat mit Gemini ohne speziellen Werkzeug-Fokus.',
    promptGuidance: 'Klassischer strukturierter Prompt mit Persona, Aufgabe, Kontext und Ausgabeformat.'
  },
  {
    id: 'deep-research',
    title: 'Deep Research',
    description:
      'Autonomer Recherche-Agent, der zahlreiche Webquellen systematisch auswertet und einen ausführlichen, zitierten Bericht erstellt.',
    promptGuidance:
      'Definiere klare Forschungsfragen, Zeitrahmen, Fokus-Regionen, auszuschließende Themen, gewünschte Quellenarten und die exakte Gliederung des Abschlussberichts.'
  },
  {
    id: 'canvas',
    title: 'Canvas',
    description:
      'Interaktiver geteilter Arbeitsbereich zum gemeinsamen Schreiben, Überarbeiten, Formatieren und Entwickeln von Dokumenten oder Code.',
    promptGuidance:
      'Fordere ein sauber gegliedertes, direkt editierbares Artefakt (Dokument, Konzept oder Code) mit klaren Abschnitten, Zielgruppe, Tonfall und konkreten Qualitätskriterien an.'
  },
  {
    id: 'bild-erstellen',
    title: 'Bild erstellen',
    description:
      'Erstelle oder bearbeite hochauflösende Bilder mit Googles aktuellem Bildmodell (Nano Banana 2.1 / Pro).',
    promptGuidance:
      'Beschreibe Motiv, Perspektive, Bildkomposition, Beleuchtung, Farbpalette, Stil/Medium, Stimmung, Details und gewünschtes Seitenverhältnis präzise in zusammenhängender Bildsprache.'
  },
  {
    id: 'video-erstellen',
    title: 'Video erstellen',
    description:
      'Generiere eindrucksvolle Videoclips aus Textbeschreibungen oder Referenzbildern (Veo / Gemini Omni – Text- & Bild-zu-Video in DE).',
    promptGuidance:
      'Beschreibe Szene, Handlung/Bewegungsablauf, Kameraführung (z. B. langsame Kamerafahrt, Drohne, Close-up), Lichtstimmung, visuellen Stil, Tempo und Sound-/Atmosphärenhinweise. Formuliere für Text-zu-Video oder Bild-zu-Video (keine EWR-eingeschränkte Video-Upload-Bearbeitung voraussetzen).'
  },
  {
    id: 'musik-erstellen',
    title: 'Musik erstellen',
    description:
      'Erstelle maßgeschneiderte Audio-Tracks, Jingles oder Hintergrundmusik direkt in Gemini (Lyria, in DE ab 18 Jahren verfügbar).',
    promptGuidance:
      'Spezifiziere Genre, Stimmung, Tempo (BPM), Instrumentierung, Aufbau (Intro/Hook/Outro), Gesang vs. Instrumental und den geplanten Verwendungszweck.'
  },
  {
    id: 'lernhilfe',
    title: 'Lernhilfe (Guided Learning)',
    description:
      'Persönlicher Tutor zur Prüfungsvorbereitung, zum schrittweisen Erklären von Konzepten und zum aktiven Üben.',
    promptGuidance:
      'Definiere Vorwissen, Lernziel, didaktische Methode (z. B. sokratische Fragen, Schritt-für-Schritt-Erklärung, Verständnischecks) und bitte darum, nicht sofort alle Lösungen vorwegzunehmen.'
  },
  {
    id: 'skills-gems',
    title: 'Gems / Skills',
    description:
      'Wiederverwendbare, benutzerdefinierte KI-Experten mit dauerhaften System-Instruktionen für wiederkehrende Aufgaben.',
    promptGuidance:
      'Schreibe eine wiederverwendbare System-Instruktion mit klarer Rolle, festen Arbeitsabläufen, Ein-/Ausgaberegeln, Leitplanken und Rückfrage-Logik.'
  }
];

export const DEFAULT_NOTEBOOK_TOOLS: NotebookStudioTool[] = [
  {
    id: 'audio-zusammenfassung',
    title: 'Audio-Zusammenfassung',
    description:
      'Verwandelt deine Quellen in eine Podcast-ähnliche Diskussion zwischen zwei KI-Hosts (inkl. Fokus- & Regieanweisungen).',
    optionGroups: [
      {
        label: 'Format',
        options: ['Detaillierte Analyse', 'Zusammenfassung', 'Kritische Bewertung', 'Diskussion']
      },
      {
        label: 'Länge',
        options: ['Kurz', 'Standard', 'Lang']
      }
    ],
    recommendedCharLimit: '1000',
    promptGuidance:
      'Formuliere klare Regieanweisungen für die Hosts: Themenschwerpunkte, Zielgruppe, Tonfall, welche Aspekte der Quellen vertieft und welche weggelassen werden sollen.'
  },
  {
    id: 'video-uebersicht',
    title: 'Videoübersicht',
    description:
      'Erstellt eine visuelle, animierte Video-Erklärung oder ein Cinematic Video Overview direkt aus deinen Dokumenten.',
    optionGroups: [
      {
        label: 'Format',
        options: ['Erklärvideo', 'Zusammenfassung', 'Cinematic Deep Dive']
      },
      {
        label: 'Visueller Stil',
        options: [
          'Automatische Auswahl',
          'Benutzerdefiniert',
          'Klassisch Whiteboard',
          'Kawaii',
          'Anime',
          'Wasserfarben',
          'Retro-Druck',
          'Traditionell',
          'Papierkunst'
        ]
      }
    ],
    recommendedCharLimit: '1500',
    promptGuidance:
      'Gib klare Producer Notes an: zentraler roter Faden, visuelle Schwerpunkte, gewünschter Erzählstil, Zielgruppe und die wichtigsten Kernaussagen aus den Quellen.'
  },
  {
    id: 'infografik',
    title: 'Infografik',
    description:
      'Verdichtet komplexe Inhalte deiner Quellen zu übersichtlichen visuellen Grafiken, Zeitstrahlen oder Vergleichen.',
    optionGroups: [
      {
        label: 'Ausrichtung',
        options: ['Querformat', 'Hochformat', 'Quadrat']
      },
      {
        label: 'Visueller Stil',
        options: [
          'Automatische Auswahl',
          'Sketch Note',
          'Kawaii',
          'Professionell',
          'Wissenschaft',
          'Anime',
          'Tonfigur',
          'Editorial',
          'Anleitung',
          'Bento Grid',
          'Ziegelsteine'
        ]
      },
      {
        label: 'Detaillierungsgrad',
        options: ['Kurz gefasst', 'Standard', 'Detailliert']
      }
    ],
    recommendedCharLimit: '1000',
    promptGuidance:
      'Definiere Hauptbotschaft, visuelle Struktur (z. B. Vergleich, Zeitstrahl, Prozess, Kennzahlen), Zielgruppe und welche Zahlen oder Fakten aus den Quellen hervorgehoben werden müssen.'
  },
  {
    id: 'praesentation',
    title: 'Präsentation (Slide Deck)',
    description:
      'Erstellt strukturierte Präsentationsfolien (inkl. gezielter Folien-Überarbeitung / Slide Revisions) aus deinen Quellen.',
    optionGroups: [
      {
        label: 'Format',
        options: ['Detaillierte Präsentation', 'Folien für Vortragende']
      },
      {
        label: 'Länge',
        options: ['Kurz', 'Standard', 'Ausführlich']
      }
    ],
    recommendedCharLimit: '1500',
    promptGuidance:
      'Lege Zielgruppe, Storyline, gewünschte Kernaussagen pro Abschnitt, Tonalität und visuelle Prioritäten für die Folien fest.'
  },
  {
    id: 'berichte',
    title: 'Berichte',
    description:
      'Erstellt tiefgehende schriftliche Ausarbeitungen, Briefing-Dokumente, Lernpläne oder eigene Berichtsformate.',
    optionGroups: [
      {
        label: 'Format',
        options: [
          'Eigenen Bericht erstellen',
          'Überblick / Briefing Doc',
          'Lernplan / Study Guide',
          'Blog Post',
          'PDF-Bericht mit Diagrammen'
        ]
      }
    ],
    recommendedCharLimit: '2000',
    promptGuidance:
      'Definiere exakte Abschnittsstruktur, Zielgruppe, Detailtiefe, gewünschte Tabellen/Zusammenfassungen und Quellenbelege.'
  },
  {
    id: 'mindmap',
    title: 'Mindmap',
    description:
      'Visualisiert Themen, Konzepte und Zusammenhänge deiner Quellen als interaktiven, verzweigten Themenbaum.',
    optionGroups: [],
    recommendedCharLimit: 'Keine Begrenzung',
    promptGuidance:
      'Falls du einen ergänzenden Chat-Prompt zur Mindmap-Vorbereitung nutzt, gib den zentralen Fokus-Knoten, die gewünschte Hierarchietiefe und abzugrenzende Teilbereiche an.'
  },
  {
    id: 'karteikarten',
    title: 'Karteikarten',
    description:
      'Generiert interaktive Lernkarten zum aktiven Wiederholen (inkl. Fortschritts-Tracking und gezieltem Nachüben).',
    optionGroups: [
      {
        label: 'Schwierigkeitsgrad',
        options: ['Einfach', 'Mittel', 'Schwierig']
      },
      {
        label: 'Umfang',
        options: ['Kompakt', 'Standard', 'Umfangreich']
      }
    ],
    recommendedCharLimit: '1000',
    promptGuidance:
      'Benenne Schwerpunktthemen, Abfragestil (Definitionen, Anwendung, Transferfragen) und prüfungsrelevante Begriffe aus den Quellen.'
  },
  {
    id: 'quiz',
    title: 'Quiz',
    description:
      'Erstellt interaktive Wissens-Tests auf Basis deiner hochgeladenen Dokumente mit Erklärungen zu den Lösungen.',
    optionGroups: [
      {
        label: 'Schwierigkeitsgrad',
        options: ['Einfach', 'Mittel', 'Schwierig']
      },
      {
        label: 'Umfang',
        options: ['Kompakt', 'Standard', 'Umfangreich']
      }
    ],
    recommendedCharLimit: '1000',
    promptGuidance:
      'Spezifiziere relevante Kapitel/Themen, Fragetypen, Fokus auf Verständnis vs. Faktenwissen und hilfreiche Erläuterungen zu jeder Antwort.'
  },
  {
    id: 'datentabelle',
    title: 'Datentabelle',
    description:
      'Extrahiert unstrukturierte Fakten, Kennzahlen und Vergleiche aus deinen Quellen in eine saubere Tabelle.',
    optionGroups: [
      {
        label: 'Sprache',
        options: ['Deutsch', 'Englisch', 'Spanisch', 'Französisch']
      }
    ],
    recommendedCharLimit: '1500',
    promptGuidance:
      'Lege exakte Spaltenüberschriften, Vergleichskriterien, Sortierung und Umgang mit fehlenden Werten (z. B. "Nicht in Quellen erwähnt") fest.'
  },
  {
    id: 'datenanalyse-code',
    title: 'Datenanalyse & Code',
    description:
      'Nutzt die integrierte Cloud-Ausführungsumgebung in Gemini Notebook für Berechnungen, Diagramme und strukturierte Exporte (CSV/JSON).',
    optionGroups: [
      {
        label: 'Ausgabeformat',
        options: ['Analyse-Bericht & Charts', 'Tabelle / Budget-Sheet', 'Strukturierte Daten (CSV/JSON)']
      }
    ],
    recommendedCharLimit: '2000',
    promptGuidance:
      'Definiere Kennzahlen, Berechnungen, gewünschte Visualisierungen/Diagrammtypen und das genaue Daten- oder Exportformat strikt auf Basis der Quellen.'
  },
  {
    id: 'quellen-chat',
    title: 'Freier Quellen-Chat',
    description:
      'Direkter, quellenbasierter Chat in Gemini Notebook mit exakten Zitaten – ohne ein spezielles Studio-Format.',
    optionGroups: [
      {
        label: 'Antwort-Tiefe',
        options: ['Präzise Antwort', 'Strukturierter Vergleich', 'Tiefenanalyse mit Zitaten']
      }
    ],
    recommendedCharLimit: 'Keine Begrenzung',
    promptGuidance:
      'Stelle eine präzise Frage an die Dokumente, verlange Quellenverweise und schließe externes Wissen ausdrücklich aus.'
  }
];

export const DEFAULT_GEMINI_RULES = `1. 4-Säulen-Framework (Google Prompting Guide): Kombiniere klare Persona/Rolle, präzise Aufgabe mit aktivem Verb (z. B. "Analysiere", "Entwirf", "Vergleiche"), ausreichenden Kontext (Zielgruppe, Randbedingungen) und ein eindeutiges Ausgabeformat.
2. Klar & direkt formulieren: Vermeide Füllwörter, vage Wünsche oder künstliches "Überreden". Beschreibe konkret, was ein sehr gutes Ergebnis ausmacht.
3. Klare Trennung durch Delimiter: Trenne Anweisungen, Kontext und Eingabedaten sauber mit Markdown-Überschriften oder XML-Tags (z. B. <kontext>...</kontext>), wenn Text/Daten verarbeitet werden.
4. Reasoning- & Thinking-Modelle richtig ansprechen: Gib bei High/xHigh- oder Pro-Modellen das Endziel, harte Constraints und Qualitätskriterien vor, statt starre Schritt-für-Schritt-Gedankengänge vorzuschreiben.
5. Beispiele (Few-Shot) gezielt nutzen: Füge bei strengen Stil-, Ton- oder Strukturvorgaben kurze Musterbeispiele oder ein exaktes Template ein.
6. Multimodale Referenzen: Wenn Bilder oder Dateien angehängt sind, verweise explizit auf konkrete Elemente in den beigefügten Medien und formuliere gezielte Aufgaben statt pauschaler Fragen.
7. Tool-spezifische Stärken ausspielen: Passe den Prompt gezielt an das gewählte Gemini-Tool an (z. B. Forschungsfragen & Gliederung für Deep Research; Bildsprache, Licht & Komposition für Bild/Video; editierbare Dokument-/Codestruktur für Canvas).`;

export const DEFAULT_NOTEBOOK_RULES = `1. Striktes Source-Grounding: Weise Gemini Notebook (NotebookLM) ausdrücklich an, AUSSCHLIESSLICH die hochgeladenen Quellen zu verwenden und kein externes Wissen hinzuzufügen.
2. Halluzinationsschutz & Lücken markieren: Fordere explizit ein, dass fehlende Informationen klar als "Nicht in den Quellen enthalten" gekennzeichnet werden und relevante Aussagen mit Quellenverweisen belegt werden.
3. Studio-gerechte Regieanweisungen: Formuliere für Studio-Tools (Audio-Zusammenfassung, Videoübersicht, Infografik, Präsentation, Quiz, Karteikarten) direkte, sofort wirksame Steuerungs- und Fokus-Anweisungen ("Producer Notes") statt langer Vorreden.
4. Präzise Eingrenzung: Benenne konkret, welche Themen, Zielgruppen, Perspektiven oder Dokumentabschnitte im Fokus stehen sollen und was bewusst ausgeklammert wird.
5. Klare Struktur & Kürze: Nutze prägnante, eindeutige Formulierungen und halte gewählte Zeichenlimits der Studio-Eingabefelder strikt ein.`;

export const DEFAULT_SOURCES: UpdateSource[] = [
  {
    title: 'Google AI – Gemini Prompting Strategies (ai.google.dev)',
    url: 'https://ai.google.dev/gemini-api/docs/prompting-strategies',
    isOfficialGoogle: true
  },
  {
    title: 'Google Blog – Gemini & Gemini Notebook Updates (blog.google)',
    url: 'https://blog.google/technology/google-deepmind/',
    isOfficialGoogle: true
  },
  {
    title: 'Google Support – Gemini Apps & Notebook Hilfe (support.google.com)',
    url: 'https://support.google.com/gemini/',
    isOfficialGoogle: true
  }
];

export const createDefaultConfig = (): DynamicConfig => ({
  schemaVersion: CURRENT_SCHEMA_VERSION,
  planLabel: 'Google AI Pro',
  regionLabel: 'Deutschland (DE / EU)',
  geminiModes: DEFAULT_GEMINI_MODES.map((m) => ({ ...m })),
  geminiThinkingLevels: DEFAULT_GEMINI_THINKING_LEVELS.map((l) => ({ ...l })),
  geminiTools: DEFAULT_GEMINI_TOOLS.map((t) => ({ ...t })),
  notebookTools: DEFAULT_NOTEBOOK_TOOLS.map((t) => ({
    ...t,
    optionGroups: t.optionGroups.map((g) => ({
      label: g.label,
      options: [...g.options]
    }))
  })),
  geminiRules: DEFAULT_GEMINI_RULES,
  notebookRules: DEFAULT_NOTEBOOK_RULES,
  lastUpdated: 'Standard-Stand (Dezember 2026 · DE)',
  sources: DEFAULT_SOURCES.map((s) => ({ ...s })),
  lastUpdateSummary:
    'Kuratierte Defaults ausschließlich für in Deutschland verfügbare Funktionen (Google AI Pro & Gemini Notebook Studio).',
  usedWebSearch: false
});
