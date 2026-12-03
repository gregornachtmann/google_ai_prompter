export enum AiPlatform {
  GEMINI = 'Gemini LLM',
  NOTEBOOK_LM = 'Gemini Notebook'
}

export type ExecutionTier = 'fast' | 'balanced' | 'deep';

export interface UploadedImage {
  file: File;
  previewUrl: string;
  base64: string;
  mimeType: string;
}

export interface GeminiMode {
  id: string;
  title: string;
  badge?: string;
  description: string;
  promptGuidance: string;
  executionTier: ExecutionTier;
}

export interface GeminiThinkingLevel {
  id: string;
  title: string;
  description: string;
  promptGuidance: string;
}

export interface GeminiTool {
  id: string;
  title: string;
  description: string;
  promptGuidance?: string;
}

export interface NotebookOptionGroup {
  label: string;
  options: string[];
}

export interface NotebookStudioTool {
  id: string;
  title: string;
  description: string;
  optionGroups: NotebookOptionGroup[];
  recommendedCharLimit?: string;
  promptGuidance?: string;
}

export interface UpdateSource {
  title: string;
  url: string;
  isOfficialGoogle: boolean;
}

export interface DynamicConfig {
  schemaVersion: number;
  planLabel: string;
  regionLabel: string;
  geminiModes: GeminiMode[];
  geminiThinkingLevels: GeminiThinkingLevel[];
  geminiTools: GeminiTool[];
  notebookTools: NotebookStudioTool[];
  geminiRules: string;
  notebookRules: string;
  lastUpdated: string;
  sources: UpdateSource[];
  lastUpdateSummary?: string;
  usedWebSearch?: boolean;
}

export type UpdateSectionKey =
  | 'geminiModes'
  | 'geminiThinkingLevels'
  | 'geminiTools'
  | 'notebookTools'
  | 'geminiRules'
  | 'notebookRules';

export interface DiffEntry {
  kind: 'added' | 'updated' | 'removed';
  title: string;
  before?: string;
  after?: string;
}

export interface SectionDiff {
  key: UpdateSectionKey;
  label: string;
  entries: DiffEntry[];
  hasChanges: boolean;
}

export interface UpdateProposal {
  proposedConfig: DynamicConfig;
  summary: string;
  aiNotes: string[];
  sources: UpdateSource[];
  searchQueries: string[];
  usedWebSearch: boolean;
  fallbackNotice?: string;
  diffs: Record<UpdateSectionKey, SectionDiff>;
  totalChanges: number;
}

export interface LiveUpdateProgress {
  stage: 1 | 2;
  message: string;
  detail?: string;
}

export interface PromptGenerationRequest {
  platform: AiPlatform;
  userDescription: string;
  // Gemini specific
  geminiTool?: GeminiTool;
  geminiMode?: GeminiMode;
  geminiThinkingLevel?: GeminiThinkingLevel;
  images: UploadedImage[];
  // Gemini Notebook (NotebookLM) specific
  notebookTool?: NotebookStudioTool;
  notebookSelections?: Record<string, string>;
  notebookCharLimit?: string;
}
