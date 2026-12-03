# Google AI Prompt Architect

Ein Prompt-Generator für **Google Gemini (Google AI Pro)** und **Gemini Notebook (ehemals NotebookLM)** mit dynamischer Oberfläche und 2-Stufen-Live-Update.

## Highlights

- **Fokus auf Deutschland & Google AI Pro:** Es werden ausschließlich Funktionen, Modelle, Tools und Studio-Optionen abgebildet, die in **Deutschland (DE / EU / EWR)** im Google-AI-Pro-Abo verfügbar sind (keine US-only-, EWR-gesperrten oder Ultra-exklusiven Features).
- **Zwei Plattformen, getrennte Regelwerke:** Optimierte Prompts für `gemini.google.com` (Google AI Pro, DE) und `Gemini Notebook` (Studio-Formate + Quellen-Chat) mit jeweils eigenen, offiziellen Google-Prompting-Regeln.
- **Dynamische Oberfläche:** Gemini-Modelle/Modi, Denk-Tiefen (`Low`, `Medium`, `High`, `xHigh`), Gemini-Tools sowie Gemini Notebook Studio-Inhalte samt Anpassungsoptionen sind vollständig datengetrieben statt fest einprogrammiert.
- **2-Stufen-Live-Update mit Diff-Vorschau:**
  1. **Stufe 1:** Live-Recherche über die moderne Gemini Interactions API (`gemini-4-hydrogen`) mit Google Search Grounding (inkl. Quellen-Extraktion und sauberem Fallback für Free-Tier-Keys).
  2. **Stufe 2:** Striktes JSON-Schema-Structuring + programmatischer Diff-Vergleich. Änderungen (Neu / Geändert / Entfernt) lassen sich bereichsweise prüfen, selektiv übernehmen oder ablehnen.
- **Hybrid-Kontrolle:** Kuratierte Standardwerte im Code, manueller Editor zum Anpassen einzelner Modi/Tools/Optionen/Regeln, JSON Export/Import, Undo-Funktion und Reset auf Standardwerte.
- **Komfort-Funktionen:** Spracheingabe per Mikrofon-Transkription, Referenzbild-Upload für Gemini, Live-Zeichenzähler und 1-Klick-Kürzen für Notebook-Zeichenlimits.

## Lokal starten

**Voraussetzungen:** Node.js >= 22

```bash
npm install
npm run dev
```

Der persönliche Google Gemini API Key wird beim ersten Öffnen abgefragt und ausschließlich lokal im Browser (`localStorage`) gespeichert.

## Build & Deployment (Netlify)

```bash
npm run build
```

Die `netlify.toml` konfiguriert Node 22, `npm run build` und das Publish-Verzeichnis `dist` automatisch.
