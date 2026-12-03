import {
  DiffEntry,
  DynamicConfig,
  ExecutionTier,
  GeminiMode,
  GeminiThinkingLevel,
  GeminiTool,
  NotebookOptionGroup,
  NotebookStudioTool,
  SectionDiff,
  UpdateSectionKey,
  UpdateSource
} from '../types';
import { CURRENT_SCHEMA_VERSION } from '../config/defaults';

export const UPDATE_SECTION_LABELS: Record<UpdateSectionKey, string> = {
  geminiModes: 'Gemini Modelle & Modi',
  geminiThinkingLevels: 'Gemini Denk-Tiefe (Thinking-Level)',
  geminiTools: 'Gemini Tools',
  notebookTools: 'Gemini Notebook Studio-Inhalte & Optionen',
  geminiRules: 'Offizielle Gemini Prompting-Regeln',
  notebookRules: 'Offizielle Gemini Notebook Prompting-Regeln'
};

export const ALL_UPDATE_SECTIONS: UpdateSectionKey[] = [
  'geminiModes',
  'geminiThinkingLevels',
  'geminiTools',
  'notebookTools',
  'geminiRules',
  'notebookRules'
];

export const slugifyId = (value: string): string =>
  value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'item';

const normalizeText = (text?: string): string =>
  (text || '').trim().replace(/\s+/g, ' ');

const normalizeKey = (text: string): string =>
  normalizeText(text).toLowerCase();

const validExecutionTier = (tier?: string): ExecutionTier => {
  if (tier === 'fast' || tier === 'balanced' || tier === 'deep') return tier;
  return 'balanced';
};

export interface RawProposedPayload {
  geminiModes?: Array<Partial<GeminiMode>>;
  geminiThinkingLevels?: Array<Partial<GeminiThinkingLevel>>;
  geminiTools?: Array<Partial<GeminiTool>>;
  notebookTools?: Array<Partial<NotebookStudioTool>>;
  geminiRules?: string;
  notebookRules?: string;
}

const dedupeByKey = <T,>(items: T[], getKey: (item: T) => string): T[] => {
  const seen = new Set<string>();
  const result: T[] = [];
  for (const item of items) {
    const key = getKey(item);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    result.push(item);
  }
  return result;
};

export const sanitizeProposedConfig = (
  raw: RawProposedPayload,
  fallback: DynamicConfig,
  sources: UpdateSource[],
  summary: string,
  usedWebSearch: boolean
): DynamicConfig => {
  const cleanModes: GeminiMode[] = dedupeByKey(
    (raw.geminiModes || [])
      .filter((m) => normalizeText(m.title).length > 0)
      .map((m) => {
        const title = normalizeText(m.title);
        return {
          id: slugifyId(m.id || title),
          title,
          badge: normalizeText(m.badge) || undefined,
          description: normalizeText(m.description) || 'Gemini Modell-Option in Google AI Pro.',
          promptGuidance:
            normalizeText(m.promptGuidance) ||
            'Strukturiere den Prompt klar, direkt und auf das Zielformat ausgerichtet.',
          executionTier: validExecutionTier(m.executionTier)
        };
      }),
    (m) => normalizeKey(m.title)
  );

  // Thinking levels MAY legitimately be empty if Google ever removes separate thinking levels;
  // however, if raw.geminiThinkingLevels is omitted/undefined, preserve current levels.
  const hasThinkingField = Array.isArray(raw.geminiThinkingLevels);
  const cleanThinkingLevels: GeminiThinkingLevel[] = hasThinkingField
    ? dedupeByKey(
        (raw.geminiThinkingLevels || [])
          .filter((l) => normalizeText(l.title).length > 0)
          .map((l) => {
            const title = normalizeText(l.title);
            return {
              id: slugifyId(l.id || title),
              title,
              description: normalizeText(l.description) || 'Einstellung für die Denk-Tiefe.',
              promptGuidance:
                normalizeText(l.promptGuidance) ||
                'Passe Detailtiefe und Constraints an das gewählte Thinking-Level an.'
            };
          }),
        (l) => normalizeKey(l.title)
      )
    : fallback.geminiThinkingLevels;

  const cleanGeminiTools: GeminiTool[] = dedupeByKey(
    (raw.geminiTools || [])
      .filter((t) => normalizeText(t.title).length > 0)
      .map((t) => {
        const title = normalizeText(t.title);
        return {
          id: slugifyId(t.id || title),
          title,
          description: normalizeText(t.description) || 'Gemini Werkzeug in Google AI Pro.',
          promptGuidance: normalizeText(t.promptGuidance) || undefined
        };
      }),
    (t) => normalizeKey(t.title)
  );

  const cleanNotebookTools: NotebookStudioTool[] = dedupeByKey(
    (raw.notebookTools || [])
      .filter((t) => normalizeText(t.title).length > 0)
      .map((t) => {
        const title = normalizeText(t.title);
        const groups: NotebookOptionGroup[] = dedupeByKey(
          (t.optionGroups || [])
            .filter((g) => normalizeText(g.label).length > 0 && Array.isArray(g.options))
            .map((g) => ({
              label: normalizeText(g.label),
              options: dedupeByKey(
                g.options.map((o) => normalizeText(o)).filter(Boolean),
                (o) => normalizeKey(o)
              )
            }))
            .filter((g) => g.options.length > 0),
          (g) => normalizeKey(g.label)
        );
        return {
          id: slugifyId(t.id || title),
          title,
          description: normalizeText(t.description) || 'Gemini Notebook Studio-Format.',
          optionGroups: groups,
          recommendedCharLimit: normalizeText(t.recommendedCharLimit) || 'Keine Begrenzung',
          promptGuidance: normalizeText(t.promptGuidance) || undefined
        };
      }),
    (t) => normalizeKey(t.title)
  );

  const geminiRules =
    (raw.geminiRules || '').trim().length >= 80 ? (raw.geminiRules || '').trim() : fallback.geminiRules;
  const notebookRules =
    (raw.notebookRules || '').trim().length >= 80
      ? (raw.notebookRules || '').trim()
      : fallback.notebookRules;

  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    planLabel: 'Google AI Pro',
    regionLabel: 'Deutschland (DE / EU)',
    geminiModes: cleanModes.length > 0 ? cleanModes : fallback.geminiModes,
    geminiThinkingLevels: cleanThinkingLevels,
    geminiTools: cleanGeminiTools.length > 0 ? cleanGeminiTools : fallback.geminiTools,
    notebookTools: cleanNotebookTools.length > 0 ? cleanNotebookTools : fallback.notebookTools,
    geminiRules,
    notebookRules,
    lastUpdated: new Date().toLocaleString('de-DE', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    }),
    sources: sources.length > 0 ? sources : fallback.sources,
    lastUpdateSummary: summary,
    usedWebSearch
  };
};

const formatOptionGroupsSummary = (groups: NotebookOptionGroup[]): string => {
  if (groups.length === 0) return 'Keine Voreinstellungen';
  return groups.map((g) => `${g.label}: ${g.options.join(', ')}`).join(' | ');
};

const diffNotebookOptionGroups = (
  oldGroups: NotebookOptionGroup[],
  newGroups: NotebookOptionGroup[]
): string[] => {
  const notes: string[] = [];
  const oldMap = new Map(oldGroups.map((g) => [normalizeKey(g.label), g]));
  const newMap = new Map(newGroups.map((g) => [normalizeKey(g.label), g]));

  for (const [key, nextGroup] of newMap.entries()) {
    const prevGroup = oldMap.get(key);
    if (!prevGroup) {
      notes.push(`Neue Optionengruppe "${nextGroup.label}" (${nextGroup.options.join(', ')})`);
      continue;
    }
    const prevSet = new Set(prevGroup.options.map(normalizeKey));
    const nextSet = new Set(nextGroup.options.map(normalizeKey));
    const added = nextGroup.options.filter((o) => !prevSet.has(normalizeKey(o)));
    const removed = prevGroup.options.filter((o) => !nextSet.has(normalizeKey(o)));
    if (added.length > 0 || removed.length > 0) {
      const parts: string[] = [];
      if (added.length > 0) parts.push(`+${added.join(', ')}`);
      if (removed.length > 0) parts.push(`-${removed.join(', ')}`);
      notes.push(`${nextGroup.label}: ${parts.join(' / ')}`);
    }
  }

  for (const [key, prevGroup] of oldMap.entries()) {
    if (!newMap.has(key)) {
      notes.push(`Entfernte Optionengruppe "${prevGroup.label}"`);
    }
  }

  return notes;
};

const findMatch = <T extends { id: string; title: string }>(
  item: T,
  candidates: T[]
): T | undefined => {
  const byId = candidates.find((c) => normalizeKey(c.id) === normalizeKey(item.id));
  if (byId) return byId;
  return candidates.find((c) => normalizeKey(c.title) === normalizeKey(item.title));
};

const diffSimpleNamedList = <T extends { id: string; title: string; description: string; badge?: string }>(
  prevList: T[],
  nextList: T[]
): DiffEntry[] => {
  const entries: DiffEntry[] = [];
  const matchedPrev = new Set<T>();

  for (const next of nextList) {
    const prev = findMatch(next, prevList);
    if (!prev) {
      entries.push({
        kind: 'added',
        title: next.title,
        after: next.badge ? `[${next.badge}] ${next.description}` : next.description
      });
    } else {
      matchedPrev.add(prev);
      const titleChanged = normalizeText(prev.title) !== normalizeText(next.title);
      const badgeChanged = normalizeText(prev.badge) !== normalizeText(next.badge);
      const descChanged = normalizeText(prev.description) !== normalizeText(next.description);
      if (titleChanged || badgeChanged || descChanged) {
        entries.push({
          kind: 'updated',
          title: titleChanged ? `${prev.title} → ${next.title}` : next.title,
          before: prev.badge ? `[${prev.badge}] ${prev.description}` : prev.description,
          after: next.badge ? `[${next.badge}] ${next.description}` : next.description
        });
      }
    }
  }

  for (const prev of prevList) {
    if (!matchedPrev.has(prev)) {
      entries.push({
        kind: 'removed',
        title: prev.title,
        before: prev.description
      });
    }
  }

  return entries;
};

const diffNotebookTools = (
  prevList: NotebookStudioTool[],
  nextList: NotebookStudioTool[]
): DiffEntry[] => {
  const entries: DiffEntry[] = [];
  const matchedPrev = new Set<NotebookStudioTool>();

  for (const next of nextList) {
    const prev = findMatch(next, prevList);
    if (!prev) {
      entries.push({
        kind: 'added',
        title: next.title,
        after: `${next.description}${
          next.optionGroups.length > 0 ? ` — Optionen: ${formatOptionGroupsSummary(next.optionGroups)}` : ''
        }`
      });
    } else {
      matchedPrev.add(prev);
      const titleChanged = normalizeText(prev.title) !== normalizeText(next.title);
      const descChanged = normalizeText(prev.description) !== normalizeText(next.description);
      const optionNotes = diffNotebookOptionGroups(prev.optionGroups, next.optionGroups);

      if (titleChanged || descChanged || optionNotes.length > 0) {
        entries.push({
          kind: 'updated',
          title: titleChanged ? `${prev.title} → ${next.title}` : next.title,
          before:
            optionNotes.length > 0
              ? formatOptionGroupsSummary(prev.optionGroups)
              : prev.description,
          after:
            optionNotes.length > 0
              ? optionNotes.join(' · ')
              : next.description
        });
      }
    }
  }

  for (const prev of prevList) {
    if (!matchedPrev.has(prev)) {
      entries.push({
        kind: 'removed',
        title: prev.title,
        before: prev.description
      });
    }
  }

  return entries;
};

const diffRulesText = (label: string, prevText: string, nextText: string): DiffEntry[] => {
  if (normalizeText(prevText) === normalizeText(nextText)) return [];
  return [
    {
      kind: 'updated',
      title: `${label} aktualisiert`,
      before: prevText,
      after: nextText
    }
  ];
};

export const computeConfigDiff = (
  current: DynamicConfig,
  proposed: DynamicConfig
): { diffs: Record<UpdateSectionKey, SectionDiff>; totalChanges: number } => {
  const geminiModesEntries = diffSimpleNamedList(current.geminiModes, proposed.geminiModes);
  const geminiThinkingEntries = diffSimpleNamedList(
    current.geminiThinkingLevels,
    proposed.geminiThinkingLevels
  );
  const geminiToolsEntries = diffSimpleNamedList(current.geminiTools, proposed.geminiTools);
  const notebookToolsEntries = diffNotebookTools(current.notebookTools, proposed.notebookTools);
  const geminiRulesEntries = diffRulesText(
    'Gemini Prompting-Regeln',
    current.geminiRules,
    proposed.geminiRules
  );
  const notebookRulesEntries = diffRulesText(
    'Gemini Notebook Prompting-Regeln',
    current.notebookRules,
    proposed.notebookRules
  );

  const diffs: Record<UpdateSectionKey, SectionDiff> = {
    geminiModes: {
      key: 'geminiModes',
      label: UPDATE_SECTION_LABELS.geminiModes,
      entries: geminiModesEntries,
      hasChanges: geminiModesEntries.length > 0
    },
    geminiThinkingLevels: {
      key: 'geminiThinkingLevels',
      label: UPDATE_SECTION_LABELS.geminiThinkingLevels,
      entries: geminiThinkingEntries,
      hasChanges: geminiThinkingEntries.length > 0
    },
    geminiTools: {
      key: 'geminiTools',
      label: UPDATE_SECTION_LABELS.geminiTools,
      entries: geminiToolsEntries,
      hasChanges: geminiToolsEntries.length > 0
    },
    notebookTools: {
      key: 'notebookTools',
      label: UPDATE_SECTION_LABELS.notebookTools,
      entries: notebookToolsEntries,
      hasChanges: notebookToolsEntries.length > 0
    },
    geminiRules: {
      key: 'geminiRules',
      label: UPDATE_SECTION_LABELS.geminiRules,
      entries: geminiRulesEntries,
      hasChanges: geminiRulesEntries.length > 0
    },
    notebookRules: {
      key: 'notebookRules',
      label: UPDATE_SECTION_LABELS.notebookRules,
      entries: notebookRulesEntries,
      hasChanges: notebookRulesEntries.length > 0
    }
  };

  const totalChanges = Object.values(diffs).reduce((acc, s) => acc + s.entries.length, 0);
  return { diffs, totalChanges };
};

export const applySelectedSections = (
  current: DynamicConfig,
  proposed: DynamicConfig,
  selectedSections: Set<UpdateSectionKey>
): DynamicConfig => {
  return {
    ...current,
    schemaVersion: CURRENT_SCHEMA_VERSION,
    geminiModes: selectedSections.has('geminiModes') ? proposed.geminiModes : current.geminiModes,
    geminiThinkingLevels: selectedSections.has('geminiThinkingLevels')
      ? proposed.geminiThinkingLevels
      : current.geminiThinkingLevels,
    geminiTools: selectedSections.has('geminiTools') ? proposed.geminiTools : current.geminiTools,
    notebookTools: selectedSections.has('notebookTools')
      ? proposed.notebookTools
      : current.notebookTools,
    geminiRules: selectedSections.has('geminiRules') ? proposed.geminiRules : current.geminiRules,
    notebookRules: selectedSections.has('notebookRules')
      ? proposed.notebookRules
      : current.notebookRules,
    lastUpdated: proposed.lastUpdated,
    sources: proposed.sources.length > 0 ? proposed.sources : current.sources,
    lastUpdateSummary: proposed.lastUpdateSummary,
    usedWebSearch: proposed.usedWebSearch
  };
};
