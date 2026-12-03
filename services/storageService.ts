import { DynamicConfig } from '../types';
import { createDefaultConfig, CURRENT_SCHEMA_VERSION } from '../config/defaults';
import { sanitizeProposedConfig } from './configDiff';

const API_KEY_STORAGE_KEY = 'gemini_api_key';
const CONFIG_STORAGE_KEY = 'gemini_prompt_architect_config_v2';
const UNDO_CONFIG_STORAGE_KEY = 'gemini_prompt_architect_undo_v2';

export const loadApiKey = (): string => {
  try {
    return localStorage.getItem(API_KEY_STORAGE_KEY) || '';
  } catch {
    return '';
  }
};

export const saveApiKey = (key: string): void => {
  try {
    localStorage.setItem(API_KEY_STORAGE_KEY, key.trim());
  } catch (err) {
    console.error('Could not save API key:', err);
  }
};

export const isValidConfigV2 = (data: unknown): data is DynamicConfig => {
  if (!data || typeof data !== 'object') return false;
  const candidate = data as Partial<DynamicConfig>;
  return (
    candidate.schemaVersion === CURRENT_SCHEMA_VERSION &&
    Array.isArray(candidate.geminiModes) &&
    candidate.geminiModes.length > 0 &&
    Array.isArray(candidate.geminiThinkingLevels) &&
    Array.isArray(candidate.geminiTools) &&
    candidate.geminiTools.length > 0 &&
    Array.isArray(candidate.notebookTools) &&
    candidate.notebookTools.length > 0 &&
    typeof candidate.geminiRules === 'string' &&
    typeof candidate.notebookRules === 'string'
  );
};

export const loadStoredConfig = (): DynamicConfig => {
  try {
    const raw = localStorage.getItem(CONFIG_STORAGE_KEY);
    if (!raw) return createDefaultConfig();
    const parsed = JSON.parse(raw);
    if (isValidConfigV2(parsed)) {
      return {
        ...parsed,
        regionLabel: parsed.regionLabel || 'Deutschland (DE / EU)'
      };
    }
    return createDefaultConfig();
  } catch (err) {
    console.error('Failed to load stored config, falling back to defaults:', err);
    return createDefaultConfig();
  }
};

export const saveConfig = (nextConfig: DynamicConfig, previousConfig?: DynamicConfig): void => {
  try {
    if (previousConfig) {
      localStorage.setItem(UNDO_CONFIG_STORAGE_KEY, JSON.stringify(previousConfig));
    }
    localStorage.setItem(CONFIG_STORAGE_KEY, JSON.stringify(nextConfig));
  } catch (err) {
    console.error('Failed to persist config:', err);
  }
};

export const loadUndoConfig = (): DynamicConfig | null => {
  try {
    const raw = localStorage.getItem(UNDO_CONFIG_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return isValidConfigV2(parsed) ? parsed : null;
  } catch {
    return null;
  }
};

export const clearUndoConfig = (): void => {
  try {
    localStorage.removeItem(UNDO_CONFIG_STORAGE_KEY);
  } catch {
    // ignore
  }
};

export const resetStoredConfig = (currentConfig: DynamicConfig): DynamicConfig => {
  const defaults = createDefaultConfig();
  saveConfig(defaults, currentConfig);
  return defaults;
};

export const exportConfigToJson = (config: DynamicConfig): string =>
  JSON.stringify(config, null, 2);

export const parseImportedConfig = (
  jsonText: string,
  fallback: DynamicConfig
): DynamicConfig => {
  const parsed = JSON.parse(jsonText);
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Die Datei enthält kein gültiges JSON-Konfigurationsobjekt.');
  }
  return sanitizeProposedConfig(
    parsed,
    fallback,
    Array.isArray(parsed.sources) ? parsed.sources : fallback.sources,
    typeof parsed.lastUpdateSummary === 'string'
      ? parsed.lastUpdateSummary
      : 'Manuell importierte Konfiguration',
    Boolean(parsed.usedWebSearch)
  );
};
