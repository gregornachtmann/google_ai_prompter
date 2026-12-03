import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Mic,
  MicOff,
  Copy,
  Sparkles,
  Image as ImageIcon,
  X,
  BookOpen,
  ExternalLink,
  Check,
  Key,
  Loader2,
  RefreshCw,
  Bot,
  Type,
  SlidersHorizontal,
  ChevronDown,
  ChevronUp,
  ShieldCheck,
  AlertCircle,
  Undo2,
  Scissors,
  BrainCircuit
} from 'lucide-react';
import {
  AiPlatform,
  DynamicConfig,
  LiveUpdateProgress,
  UpdateProposal,
  UpdateSectionKey,
  UploadedImage
} from './types';
import {
  applySelectedSections
} from './services/configDiff';
import {
  clearUndoConfig,
  loadApiKey,
  loadStoredConfig,
  loadUndoConfig,
  saveApiKey,
  saveConfig
} from './services/storageService';
import {
  generateOptimizedPrompt,
  runLiveConfigUpdate,
  shortenPromptToLimit,
  transcribeAudio,
  UpdateCancelledError
} from './services/geminiService';
import { ApiKeyModal } from './components/ApiKeyModal';
import { UpdatePreviewModal } from './components/UpdatePreviewModal';
import { ConfigEditorModal } from './components/ConfigEditorModal';
import { getModeIcon, getToolIcon } from './components/IconHelper';

interface StatusNotice {
  type: 'info' | 'success' | 'error';
  message: string;
  showUndo?: boolean;
}

const CHAR_LIMIT_OPTIONS = [
  'Keine Begrenzung',
  '500',
  '1000',
  '1500',
  '2000',
  '2500',
  '3000',
  '3500',
  '4000',
  '4500',
  '5000'
];

const App: React.FC = () => {
  const [apiKey, setApiKey] = useState<string>('');
  const [isKeyModalOpen, setIsKeyModalOpen] = useState<boolean>(false);
  const [isEditorOpen, setIsEditorOpen] = useState<boolean>(false);

  // Dynamic Config State
  const [appConfig, setAppConfig] = useState<DynamicConfig>(() => loadStoredConfig());
  const [hasUndo, setHasUndo] = useState<boolean>(() => Boolean(loadUndoConfig()));
  const [isRulesExpanded, setIsRulesExpanded] = useState<boolean>(false);

  // Live Update State
  const [isUpdatingConfig, setIsUpdatingConfig] = useState<boolean>(false);
  const [updateProgress, setUpdateProgress] = useState<LiveUpdateProgress | null>(null);
  const [updateElapsedSec, setUpdateElapsedSec] = useState<number>(0);
  const [updateProposal, setUpdateProposal] = useState<UpdateProposal | null>(null);
  const [statusNotice, setStatusNotice] = useState<StatusNotice | null>(null);
  const updateAbortRef = useRef<AbortController | null>(null);

  // Platform & Selection State
  const [selectedPlatform, setSelectedPlatform] = useState<AiPlatform>(AiPlatform.GEMINI);
  const [selectedGeminiToolId, setSelectedGeminiToolId] = useState<string>(
    () => appConfig.geminiTools[0]?.id || 'standard-chat'
  );
  const [selectedGeminiModeId, setSelectedGeminiModeId] = useState<string>(
    () => appConfig.geminiModes[0]?.id || 'auto'
  );
  const [selectedThinkingLevelId, setSelectedThinkingLevelId] = useState<string>(
    () => appConfig.geminiThinkingLevels[0]?.id || 'auto'
  );

  // Gemini Notebook (NotebookLM) Selection State
  const [selectedNotebookToolId, setSelectedNotebookToolId] = useState<string>(
    () => appConfig.notebookTools[0]?.id || 'audio-zusammenfassung'
  );
  const [notebookSelections, setNotebookSelections] = useState<Record<string, string>>({});
  const [notebookCharLimit, setNotebookCharLimit] = useState<string>(
    () => appConfig.notebookTools[0]?.recommendedCharLimit || 'Keine Begrenzung'
  );

  // I/O State
  const [userInput, setUserInput] = useState<string>('');
  const [generatedPrompt, setGeneratedPrompt] = useState<string>('');
  const [uploadedImages, setUploadedImages] = useState<UploadedImage[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isShortening, setIsShortening] = useState<boolean>(false);
  const [copySuccess, setCopySuccess] = useState<boolean>(false);

  // Audio State
  const [isRecording, setIsRecording] = useState<boolean>(false);
  const [isTranscribing, setIsTranscribing] = useState<boolean>(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Derived active objects (guaranteed valid even after dynamic updates!)
  const activeGeminiTool = useMemo(
    () =>
      appConfig.geminiTools.find((t) => t.id === selectedGeminiToolId) || appConfig.geminiTools[0],
    [appConfig.geminiTools, selectedGeminiToolId]
  );

  const activeGeminiMode = useMemo(
    () =>
      appConfig.geminiModes.find((m) => m.id === selectedGeminiModeId) || appConfig.geminiModes[0],
    [appConfig.geminiModes, selectedGeminiModeId]
  );

  const activeThinkingLevel = useMemo(
    () =>
      appConfig.geminiThinkingLevels.find((l) => l.id === selectedThinkingLevelId) ||
      appConfig.geminiThinkingLevels[0],
    [appConfig.geminiThinkingLevels, selectedThinkingLevelId]
  );

  const activeNotebookTool = useMemo(
    () =>
      appConfig.notebookTools.find((t) => t.id === selectedNotebookToolId) ||
      appConfig.notebookTools[0],
    [appConfig.notebookTools, selectedNotebookToolId]
  );

  // Load API Key on mount
  useEffect(() => {
    const storedKey = loadApiKey();
    if (storedKey) setApiKey(storedKey);
    else setIsKeyModalOpen(true);
  }, []);

  // Keep selections valid whenever appConfig changes (e.g. after live update or manual edit)
  useEffect(() => {
    if (!appConfig.geminiTools.some((t) => t.id === selectedGeminiToolId)) {
      setSelectedGeminiToolId(appConfig.geminiTools[0]?.id || '');
    }
    if (!appConfig.geminiModes.some((m) => m.id === selectedGeminiModeId)) {
      setSelectedGeminiModeId(appConfig.geminiModes[0]?.id || '');
    }
    if (
      appConfig.geminiThinkingLevels.length > 0 &&
      !appConfig.geminiThinkingLevels.some((l) => l.id === selectedThinkingLevelId)
    ) {
      setSelectedThinkingLevelId(appConfig.geminiThinkingLevels[0]?.id || '');
    }
    if (!appConfig.notebookTools.some((t) => t.id === selectedNotebookToolId)) {
      setSelectedNotebookToolId(appConfig.notebookTools[0]?.id || '');
    }
  }, [
    appConfig,
    selectedGeminiToolId,
    selectedGeminiModeId,
    selectedThinkingLevelId,
    selectedNotebookToolId
  ]);

  // Sync NotebookLM studio option defaults when tool or config changes
  useEffect(() => {
    if (!activeNotebookTool) return;
    setNotebookSelections((prev) => {
      const next: Record<string, string> = {};
      for (const group of activeNotebookTool.optionGroups) {
        const existing = prev[group.label];
        next[group.label] =
          existing && group.options.includes(existing) ? existing : group.options[0] || '';
      }
      return next;
    });
    const rec = activeNotebookTool.recommendedCharLimit;
    if (rec && CHAR_LIMIT_OPTIONS.includes(rec)) {
      setNotebookCharLimit(rec);
    } else {
      setNotebookCharLimit('Keine Begrenzung');
    }
  }, [activeNotebookTool]);

  const handleSaveKey = (key: string) => {
    if (!key.trim()) return;
    saveApiKey(key.trim());
    setApiKey(key.trim());
    setIsKeyModalOpen(false);
    setStatusNotice({ type: 'success', message: 'API Key wurde lokal im Browser gespeichert.' });
  };

  // Elapsed timer while Live-Update runs
  useEffect(() => {
    if (!isUpdatingConfig) {
      setUpdateElapsedSec(0);
      return;
    }
    const startedAt = Date.now();
    const interval = setInterval(() => {
      setUpdateElapsedSec(Math.floor((Date.now() - startedAt) / 1000));
    }, 500);
    return () => clearInterval(interval);
  }, [isUpdatingConfig]);

  // --- LIVE UPDATE (2-Stage Streaming + Diff Preview) ---
  const handleCancelLiveUpdate = () => {
    updateAbortRef.current?.abort();
  };

  const handleStartLiveUpdate = async () => {
    if (!apiKey) {
      setIsKeyModalOpen(true);
      return;
    }
    const abortController = new AbortController();
    updateAbortRef.current = abortController;

    setIsUpdatingConfig(true);
    setStatusNotice(null);
    setUpdateProgress({
      stage: 1,
      message: 'Stufe 1/2: Starte Google-Websuche (Deutschland · Google AI Pro)...'
    });

    try {
      const proposal = await runLiveConfigUpdate(
        apiKey,
        appConfig,
        (progress) => {
          setUpdateProgress(progress);
        },
        abortController.signal
      );
      setUpdateProposal(proposal);
    } catch (err: any) {
      if (err instanceof UpdateCancelledError || abortController.signal.aborted) {
        setStatusNotice({
          type: 'info',
          message: 'Live-Update wurde abgebrochen.'
        });
      } else {
        setStatusNotice({
          type: 'error',
          message: `Live-Update fehlgeschlagen: ${err?.message || 'Unbekannter Fehler.'}`
        });
      }
    } finally {
      updateAbortRef.current = null;
      setIsUpdatingConfig(false);
      setUpdateProgress(null);
    }
  };

  const handleApplyProposal = (selectedSections: Set<UpdateSectionKey>) => {
    if (!updateProposal) return;
    const nextConfig = applySelectedSections(
      appConfig,
      updateProposal.proposedConfig,
      selectedSections
    );
    saveConfig(nextConfig, appConfig);
    setAppConfig(nextConfig);
    setHasUndo(true);
    setUpdateProposal(null);
    setStatusNotice({
      type: 'success',
      message:
        selectedSections.size > 0
          ? `Update übernommen (${selectedSections.size} ${
              selectedSections.size === 1 ? 'Bereich' : 'Bereiche'
            } aktualisiert).`
          : 'Prüf-Zeitstempel & offizielle Quellen wurden aktualisiert.',
      showUndo: selectedSections.size > 0
    });
  };

  const handleSaveManualConfig = (nextConfig: DynamicConfig) => {
    saveConfig(nextConfig, appConfig);
    setAppConfig(nextConfig);
    setHasUndo(true);
    setStatusNotice({
      type: 'success',
      message: 'Manuelle Anpassungen wurden gespeichert.',
      showUndo: true
    });
  };

  const handleUndoLastChange = () => {
    const previous = loadUndoConfig();
    if (!previous) return;
    saveConfig(previous);
    clearUndoConfig();
    setAppConfig(previous);
    setHasUndo(false);
    setStatusNotice({
      type: 'info',
      message: 'Die vorherige Konfiguration wurde wiederhergestellt.'
    });
  };

  // --- PROMPT GENERATION ---
  const executePromptGeneration = async () => {
    if (!userInput.trim() && uploadedImages.length === 0) {
      setStatusNotice({
        type: 'error',
        message: 'Bitte gib zuerst eine Beschreibung ein oder lade ein Referenzbild hoch.'
      });
      return;
    }
    if (!apiKey) {
      setIsKeyModalOpen(true);
      return;
    }

    setIsLoading(true);
    setStatusNotice(null);
    try {
      const result = await generateOptimizedPrompt(
        {
          platform: selectedPlatform,
          userDescription: userInput,
          geminiTool: selectedPlatform === AiPlatform.GEMINI ? activeGeminiTool : undefined,
          geminiMode: selectedPlatform === AiPlatform.GEMINI ? activeGeminiMode : undefined,
          geminiThinkingLevel:
            selectedPlatform === AiPlatform.GEMINI && appConfig.geminiThinkingLevels.length > 0
              ? activeThinkingLevel
              : undefined,
          images: selectedPlatform === AiPlatform.GEMINI ? uploadedImages : [],
          notebookTool:
            selectedPlatform === AiPlatform.NOTEBOOK_LM ? activeNotebookTool : undefined,
          notebookSelections:
            selectedPlatform === AiPlatform.NOTEBOOK_LM ? notebookSelections : undefined,
          notebookCharLimit:
            selectedPlatform === AiPlatform.NOTEBOOK_LM ? notebookCharLimit : undefined
        },
        appConfig,
        apiKey
      );
      setGeneratedPrompt(result);
    } catch (err: any) {
      setStatusNotice({
        type: 'error',
        message: `Fehler bei der Prompt-Erstellung: ${err?.message || 'Unbekannter Fehler.'}`
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleShortenPrompt = async () => {
    if (!generatedPrompt || !apiKey) return;
    const limitNum = parseInt(notebookCharLimit, 10);
    if (Number.isNaN(limitNum)) return;

    setIsShortening(true);
    setStatusNotice(null);
    try {
      const shortened = await shortenPromptToLimit(generatedPrompt, limitNum, apiKey);
      setGeneratedPrompt(shortened);
    } catch (err: any) {
      setStatusNotice({
        type: 'error',
        message: `Kürzen fehlgeschlagen: ${err?.message || 'Unbekannter Fehler.'}`
      });
    } finally {
      setIsShortening(false);
    }
  };

  // --- AUDIO RECORDING & TRANSCRIPTION ---
  const handleTranscription = async (audioBlob: Blob) => {
    if (!apiKey) {
      setIsKeyModalOpen(true);
      return;
    }
    setIsTranscribing(true);
    setStatusNotice(null);

    try {
      const base64Audio = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => {
          const result = reader.result as string;
          resolve(result.includes(',') ? result.split(',')[1] : result);
        };
        reader.onerror = () => reject(new Error('Audio konnte nicht gelesen werden.'));
        reader.readAsDataURL(audioBlob);
      });

      const transcript = await transcribeAudio(
        base64Audio,
        audioBlob.type || 'audio/webm',
        apiKey
      );
      if (transcript) {
        setUserInput((prev) => (prev.trim() ? `${prev.trim()}\n${transcript}` : transcript));
      }
    } catch (err: any) {
      setStatusNotice({
        type: 'error',
        message: `Transkription fehlgeschlagen: ${err?.message || 'Unbekannter Fehler.'}`
      });
    } finally {
      setIsTranscribing(false);
    }
  };

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mediaRecorder = new MediaRecorder(stream);
      audioChunksRef.current = [];
      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) audioChunksRef.current.push(event.data);
      };
      mediaRecorder.onstop = async () => {
        const mimeType = mediaRecorder.mimeType || 'audio/webm';
        const audioBlob = new Blob(audioChunksRef.current, { type: mimeType });
        stream.getTracks().forEach((track) => track.stop());
        await handleTranscription(audioBlob);
      };
      mediaRecorder.start();
      mediaRecorderRef.current = mediaRecorder;
      setIsRecording(true);
    } catch {
      setStatusNotice({
        type: 'error',
        message: 'Mikrofon-Zugriff verweigert. Bitte erlaube den Zugriff in den Browser-Einstellungen.'
      });
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
    }
  };

  // --- IMAGE UPLOAD ---
  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files;
    if (!files) return;
    const newImages: UploadedImage[] = [];
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const base64 = await new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(reader.result as string);
        reader.readAsDataURL(file);
      });
      newImages.push({
        file,
        previewUrl: URL.createObjectURL(file),
        base64,
        mimeType: file.type
      });
    }
    setUploadedImages((prev) => [...prev, ...newImages]);
    event.target.value = '';
  };

  const removeImage = (index: number) => {
    setUploadedImages((prev) => {
      const target = prev[index];
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((_, i) => i !== index);
    });
  };

  // --- COPY & OPEN ---
  const handleCopy = () => {
    navigator.clipboard.writeText(generatedPrompt);
    setCopySuccess(true);
    setTimeout(() => setCopySuccess(false), 2000);
  };

  const handleOpenAiTool = () => {
    navigator.clipboard.writeText(generatedPrompt);
    setCopySuccess(true);
    setTimeout(() => setCopySuccess(false), 3000);
    const url =
      selectedPlatform === AiPlatform.NOTEBOOK_LM
        ? 'https://notebooklm.google.com/'
        : 'https://gemini.google.com/app';
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const activeRules =
    selectedPlatform === AiPlatform.GEMINI ? appConfig.geminiRules : appConfig.notebookRules;

  const numericCharLimit =
    selectedPlatform === AiPlatform.NOTEBOOK_LM && notebookCharLimit !== 'Keine Begrenzung'
      ? parseInt(notebookCharLimit, 10)
      : null;

  const exceedsCharLimit = Boolean(
    numericCharLimit && generatedPrompt.length > numericCharLimit
  );

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 font-sans pb-12">
      {/* Top Action Bar */}
      <div className="sticky top-0 z-30 bg-slate-50/90 backdrop-blur-md border-b border-slate-200/70">
        <div className="max-w-6xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-2">
          {/* Left: Live Update + Manual Customize */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={handleStartLiveUpdate}
              disabled={isUpdatingConfig}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 bg-white border border-slate-200 text-slate-700 hover:text-indigo-600 hover:border-indigo-300 rounded-xl text-xs font-bold shadow-sm transition-all ${
                isUpdatingConfig ? 'opacity-75 cursor-not-allowed' : ''
              }`}
              title="Recherchiert aktuelle in Deutschland verfügbare Google AI Pro & Gemini Notebook Features und zeigt Änderungen vorab im Vergleich"
            >
              <RefreshCw size={14} className={isUpdatingConfig ? 'animate-spin text-indigo-600' : ''} />
              <span>
                {isUpdatingConfig
                  ? `Aktualisiere (${updateProgress?.stage || 1}/2)...`
                  : 'Tools & Regeln Live aktualisieren'}
              </span>
            </button>

            <button
              onClick={() => setIsEditorOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-slate-200 text-slate-600 hover:text-slate-900 hover:border-slate-300 rounded-xl text-xs font-semibold shadow-sm transition-all"
              title="Modelle, Tools, Studio-Optionen & Regeln manuell bearbeiten oder zurücksetzen"
            >
              <SlidersHorizontal size={14} />
              <span className="hidden sm:inline">Anpassen</span>
            </button>

            <span className="hidden lg:inline-flex items-center gap-1.5 text-[11px] text-slate-400 font-mono pl-1">
              Stand: {appConfig.lastUpdated}
            </span>
          </div>

          {/* Right: API Key */}
          <button
            onClick={() => setIsKeyModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-slate-200 hover:border-indigo-300 text-slate-600 hover:text-indigo-600 rounded-xl text-xs font-semibold shadow-sm transition-all"
          >
            <span
              className={`w-2 h-2 rounded-full ${apiKey ? 'bg-emerald-500' : 'bg-amber-400'}`}
            />
            <Key size={13} />
            <span>{apiKey ? 'API Key wechseln' : 'API Key eingeben'}</span>
          </button>
        </div>

        {/* Live Update Progress Strip */}
        {isUpdatingConfig && updateProgress && (
          <div className="bg-indigo-600 text-white text-xs py-2.5 px-4">
            <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Loader2 size={14} className="animate-spin shrink-0" />
                <span className="font-semibold">{updateProgress.message}</span>
                {updateProgress.detail && (
                  <span className="hidden sm:inline text-indigo-100 truncate max-w-md">
                    · {updateProgress.detail}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <span className="font-mono text-[11px] bg-white/15 px-2 py-0.5 rounded-md">
                  {Math.floor(updateElapsedSec / 60)}:
                  {String(updateElapsedSec % 60).padStart(2, '0')}
                </span>
                <button
                  type="button"
                  onClick={handleCancelLiveUpdate}
                  className="px-2.5 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-white font-semibold transition-colors"
                >
                  Abbrechen
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Modals */}
      <ApiKeyModal
        isOpen={isKeyModalOpen}
        onSave={handleSaveKey}
        onClose={() => setIsKeyModalOpen(false)}
        initialKey={apiKey}
        forceOpen={!apiKey}
      />

      <UpdatePreviewModal
        proposal={updateProposal}
        onApply={handleApplyProposal}
        onReject={() => setUpdateProposal(null)}
      />

      <ConfigEditorModal
        isOpen={isEditorOpen}
        config={appConfig}
        hasUndo={hasUndo}
        onSave={handleSaveManualConfig}
        onUndo={handleUndoLastChange}
        onClose={() => setIsEditorOpen(false)}
      />

      <main className="max-w-6xl mx-auto px-4 pt-6 space-y-6">
        {/* Status Toast / Alert */}
        {statusNotice && (
          <div
            className={`max-w-4xl mx-auto rounded-xl px-4 py-3 text-xs sm:text-sm border flex items-center justify-between gap-3 shadow-sm ${
              statusNotice.type === 'error'
                ? 'bg-rose-50 border-rose-200 text-rose-800'
                : statusNotice.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-blue-50 border-blue-200 text-blue-900'
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              {statusNotice.type === 'error' ? (
                <AlertCircle size={16} className="shrink-0" />
              ) : (
                <Check size={16} className="shrink-0" />
              )}
              <span className="font-medium">{statusNotice.message}</span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {statusNotice.showUndo && hasUndo && (
                <button
                  onClick={handleUndoLastChange}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-emerald-300 text-emerald-800 hover:bg-emerald-100 text-xs font-semibold"
                >
                  <Undo2 size={12} /> Rückgängig
                </button>
              )}
              <button
                onClick={() => setStatusNotice(null)}
                className="p-1 rounded-md hover:bg-black/5"
                title="Schließen"
              >
                <X size={14} />
              </button>
            </div>
          </div>
        )}

        {/* Header */}
        <header className="text-center space-y-2">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-indigo-50 border border-indigo-100 text-indigo-700 text-xs font-semibold">
            <Sparkles size={12} />
            <span>
              {appConfig.planLabel} · {appConfig.regionLabel} · Dynamisch aktualisierbar
            </span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-900">
            Google AI <span className="gradient-text">Prompt Architect</span>
          </h1>
          <p className="text-slate-500 text-sm max-w-xl mx-auto">
            Wähle Plattform, Modell und Tool – erhalte einen maßgeschneiderten Prompt nach
            offiziellen Google-Richtlinien.
          </p>
        </header>

        {/* PLATFORM SWITCHER */}
        <div className="bg-white p-1.5 rounded-2xl shadow-sm border border-slate-200 flex max-w-4xl mx-auto">
          <button
            onClick={() => setSelectedPlatform(AiPlatform.GEMINI)}
            className={`flex-1 flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-sm font-bold transition-all ${
              selectedPlatform === AiPlatform.GEMINI
                ? 'bg-indigo-600 text-white shadow-md'
                : 'text-slate-600 hover:bg-slate-50'
            }`}
          >
            <Sparkles size={17} />
            <span>Gemini LLM</span>
          </button>
          <button
            onClick={() => setSelectedPlatform(AiPlatform.NOTEBOOK_LM)}
            className={`flex-1 flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-sm font-bold transition-all ${
              selectedPlatform === AiPlatform.NOTEBOOK_LM
                ? 'bg-emerald-600 text-white shadow-md'
                : 'text-slate-600 hover:bg-slate-50'
            }`}
          >
            <BookOpen size={17} />
            <span>Gemini Notebook</span>
            <span
              className={`hidden sm:inline text-[11px] font-medium px-1.5 py-0.5 rounded-md ${
                selectedPlatform === AiPlatform.NOTEBOOK_LM
                  ? 'bg-white/20 text-white'
                  : 'bg-slate-100 text-slate-500'
              }`}
            >
              NotebookLM
            </span>
          </button>
        </div>

        {/* COLLAPSIBLE ACTIVE RULES VIEWER (Platform-specific!) */}
        <div
          className={`max-w-4xl mx-auto rounded-xl border transition-all overflow-hidden ${
            selectedPlatform === AiPlatform.GEMINI
              ? 'bg-indigo-50/50 border-indigo-100'
              : 'bg-emerald-50/50 border-emerald-100'
          }`}
        >
          <button
            type="button"
            onClick={() => setIsRulesExpanded((v) => !v)}
            className="w-full px-4 py-2.5 flex items-center justify-between gap-2 text-left"
          >
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <ShieldCheck
                size={15}
                className={
                  selectedPlatform === AiPlatform.GEMINI ? 'text-indigo-600' : 'text-emerald-600'
                }
              />
              <span
                className={`font-bold ${
                  selectedPlatform === AiPlatform.GEMINI ? 'text-indigo-900' : 'text-emerald-900'
                }`}
              >
                Aktive {selectedPlatform === AiPlatform.GEMINI ? 'Gemini' : 'Gemini Notebook'}{' '}
                Prompting-Regeln
              </span>
              <span className="text-[11px] text-slate-500 font-mono">
                · Stand: {appConfig.lastUpdated}
              </span>
            </div>
            <span className="text-slate-500 shrink-0">
              {isRulesExpanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
            </span>
          </button>

          {isRulesExpanded && (
            <div className="px-4 pb-4 pt-1 border-t border-black/5 space-y-3">
              <p className="text-xs text-slate-700 whitespace-pre-line leading-relaxed">
                {activeRules}
              </p>
              {appConfig.sources.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-black/5">
                  <span className="text-[11px] font-semibold text-slate-500 mr-1">Quellen:</span>
                  {appConfig.sources.slice(0, 6).map((src, i) => (
                    <a
                      key={i}
                      href={src.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white border border-slate-200 text-[11px] text-slate-600 hover:text-indigo-600 hover:border-indigo-200"
                    >
                      <span className="truncate max-w-[200px]">{src.title}</span>
                      <ExternalLink size={10} />
                    </a>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* 1. SELECTION (Gemini Tool or Gemini Notebook Studio Format) */}
        <section className="bg-white p-5 rounded-2xl shadow-sm border border-slate-200/80">
          <div className="flex items-center justify-between mb-4">
            <label className="text-xs font-bold text-slate-500 uppercase tracking-wider">
              1. {selectedPlatform === AiPlatform.GEMINI ? 'Ziel-Tool in Gemini' : 'Studio-Format / Ausgabe-Typ'}
            </label>
            <span className="text-[11px] text-slate-400">
              {selectedPlatform === AiPlatform.GEMINI
                ? `${appConfig.geminiTools.length} Tools`
                : `${appConfig.notebookTools.length} Formate`}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
            {selectedPlatform === AiPlatform.GEMINI
              ? appConfig.geminiTools.map((tool) => {
                  const isActive = activeGeminiTool?.id === tool.id;
                  return (
                    <button
                      key={tool.id}
                      onClick={() => setSelectedGeminiToolId(tool.id)}
                      className={`flex flex-col items-start justify-start gap-2 p-4 rounded-2xl border transition-all text-left group ${
                        isActive
                          ? 'bg-indigo-50/70 border-indigo-300 ring-1 ring-indigo-100 shadow-sm'
                          : 'bg-white border-slate-200 hover:border-indigo-200 hover:bg-indigo-50/20'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <div
                          className={
                            isActive
                              ? 'text-indigo-600'
                              : 'text-slate-400 group-hover:text-indigo-500'
                          }
                        >
                          {getToolIcon(tool.title)}
                        </div>
                        <span
                          className={`font-semibold text-sm ${
                            isActive ? 'text-indigo-900' : 'text-slate-700'
                          }`}
                        >
                          {tool.title}
                        </span>
                      </div>
                      <p
                        className={`text-xs leading-relaxed ${
                          isActive ? 'text-indigo-700/90' : 'text-slate-500'
                        }`}
                      >
                        {tool.description}
                      </p>
                    </button>
                  );
                })
              : appConfig.notebookTools.map((tool) => {
                  const isActive = activeNotebookTool?.id === tool.id;
                  return (
                    <button
                      key={tool.id}
                      onClick={() => setSelectedNotebookToolId(tool.id)}
                      className={`flex flex-col items-start justify-start gap-2 p-4 rounded-2xl border transition-all text-left group ${
                        isActive
                          ? 'bg-emerald-50/80 border-emerald-300 ring-1 ring-emerald-100 shadow-sm'
                          : 'bg-white border-slate-200 hover:border-emerald-200 hover:bg-emerald-50/20'
                      }`}
                    >
                      <div className="flex items-center gap-2 w-full">
                        <div
                          className={
                            isActive
                              ? 'text-emerald-600'
                              : 'text-slate-400 group-hover:text-emerald-500'
                          }
                        >
                          {getToolIcon(tool.title)}
                        </div>
                        <span
                          className={`font-semibold text-sm leading-snug ${
                            isActive ? 'text-emerald-900' : 'text-slate-700'
                          }`}
                        >
                          {tool.title}
                        </span>
                      </div>
                      <p
                        className={`text-xs leading-relaxed ${
                          isActive ? 'text-emerald-800/85' : 'text-slate-500'
                        }`}
                      >
                        {tool.description}
                      </p>
                    </button>
                  );
                })}
          </div>
        </section>

        {/* 2. DYNAMIC SETTINGS (Gemini Modes + Thinking Level OR Notebook Studio Options) */}
        {selectedPlatform === AiPlatform.GEMINI ? (
          <section className="bg-white p-5 rounded-2xl shadow-sm border border-slate-200/80 max-w-4xl mx-auto space-y-5">
            {/* 2a. Dynamic Gemini Modes */}
            <div>
              <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-3">
                2. Modell / Modus ({appConfig.planLabel})
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {appConfig.geminiModes.map((mode) => {
                  const isActive = activeGeminiMode?.id === mode.id;
                  return (
                    <button
                      key={mode.id}
                      onClick={() => setSelectedGeminiModeId(mode.id)}
                      className={`flex flex-col items-start gap-1.5 p-3.5 rounded-xl border transition-all text-left ${
                        isActive
                          ? 'bg-indigo-50/80 border-indigo-300 ring-1 ring-indigo-100 shadow-sm'
                          : 'bg-white border-slate-200 hover:border-indigo-200 hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 w-full">
                        <div className="flex items-center gap-2">
                          <span className={isActive ? 'text-indigo-600' : 'text-slate-400'}>
                            {getModeIcon(mode.title, mode.executionTier)}
                          </span>
                          <span
                            className={`text-sm font-bold ${
                              isActive ? 'text-indigo-900' : 'text-slate-700'
                            }`}
                          >
                            {mode.title}
                          </span>
                        </div>
                        {mode.badge && (
                          <span
                            className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                              isActive
                                ? 'bg-indigo-100 text-indigo-800'
                                : 'bg-slate-100 text-slate-500'
                            }`}
                          >
                            {mode.badge}
                          </span>
                        )}
                      </div>
                      <p
                        className={`text-xs leading-relaxed ${
                          isActive ? 'text-indigo-700/90' : 'text-slate-500'
                        }`}
                      >
                        {mode.description}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 2b. Dynamic Thinking / Reasoning Levels */}
            {appConfig.geminiThinkingLevels.length > 0 && (
              <div className="pt-4 border-t border-slate-100">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                  <label className="text-xs font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
                    <BrainCircuit size={14} className="text-indigo-500" />
                    Denk-Tiefe / Thinking-Level
                  </label>
                  {activeThinkingLevel && (
                    <span className="text-xs text-slate-500">
                      {activeThinkingLevel.description}
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  {appConfig.geminiThinkingLevels.map((lvl) => {
                    const isActive = activeThinkingLevel?.id === lvl.id;
                    return (
                      <button
                        key={lvl.id}
                        onClick={() => setSelectedThinkingLevelId(lvl.id)}
                        className={`px-3.5 py-2 rounded-xl border text-xs sm:text-sm font-semibold transition-all ${
                          isActive
                            ? 'bg-indigo-600 border-indigo-600 text-white shadow-sm'
                            : 'bg-slate-50 border-slate-200 text-slate-600 hover:border-indigo-200 hover:bg-indigo-50/40'
                        }`}
                      >
                        {lvl.title}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </section>
        ) : (
          <section className="bg-white p-5 rounded-2xl shadow-sm border border-slate-200/80 space-y-5">
            <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider">
              2. Studio-Einstellungen für:{' '}
              <span className="text-emerald-700">{activeNotebookTool?.title}</span>
            </label>

            {activeNotebookTool && activeNotebookTool.optionGroups.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {activeNotebookTool.optionGroups.map((group) => (
                  <div
                    key={group.label}
                    className="bg-slate-50/70 p-4 rounded-xl border border-slate-200/70"
                  >
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600 mb-3">
                      {group.label}
                    </h3>
                    <div className="flex flex-wrap gap-2">
                      {group.options.map((option) => {
                        const isSelected = notebookSelections[group.label] === option;
                        return (
                          <button
                            key={option}
                            onClick={() =>
                              setNotebookSelections((prev) => ({
                                ...prev,
                                [group.label]: option
                              }))
                            }
                            className={`px-3.5 py-2 rounded-xl border transition-all text-xs sm:text-sm font-medium text-left ${
                              isSelected
                                ? 'bg-emerald-600 border-emerald-600 text-white shadow-sm'
                                : 'bg-white border-slate-200 text-slate-700 hover:border-emerald-300 hover:bg-emerald-50/50'
                            }`}
                          >
                            {option}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-sm text-slate-500 italic p-4 bg-slate-50 rounded-xl border border-slate-100 text-center">
                Für dieses Format sind in Gemini Notebook keine gesonderten Studio-Voreinstellungen
                erforderlich.
              </div>
            )}

            {/* Character limit selector */}
            <div className="bg-slate-50/70 p-4 rounded-xl border border-slate-200/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-700 flex items-center gap-2">
                  <Type size={16} className="text-emerald-600" />
                  Maximale Zeichenanzahl (Studio-Eingabefeld)
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Manche Eingabefelder in Gemini Notebook Studio haben ein Zeichenlimit.
                </p>
              </div>
              <select
                value={notebookCharLimit}
                onChange={(e) => setNotebookCharLimit(e.target.value)}
                className="w-full sm:w-56 p-2.5 rounded-xl border border-slate-200 bg-white text-sm font-medium text-slate-700 focus:border-emerald-400 focus:ring-2 focus:ring-emerald-100 outline-none shadow-sm"
              >
                {CHAR_LIMIT_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt === 'Keine Begrenzung' ? opt : `Max. ${opt} Zeichen`}
                  </option>
                ))}
              </select>
            </div>
          </section>
        )}

        {/* 3. INPUT AREA */}
        <section className="bg-white p-5 rounded-2xl shadow-sm border border-slate-200/80 max-w-4xl mx-auto">
          <div className="flex justify-between items-center mb-3">
            <label className="text-xs font-bold text-slate-500 uppercase tracking-wider">
              3. Beschreibung &amp; Kontext
            </label>
            <div className="flex items-center gap-2">
              {selectedPlatform === AiPlatform.GEMINI && (
                <>
                  <input
                    type="file"
                    ref={fileInputRef}
                    className="hidden"
                    accept="image/*"
                    multiple
                    onChange={handleFileUpload}
                  />
                  <button
                    onClick={() => fileInputRef.current?.click()}
                    className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-indigo-600 hover:bg-indigo-50 px-2.5 py-1.5 rounded-lg transition-all border border-slate-200 hover:border-indigo-200"
                    title="Referenzbilder hochladen"
                  >
                    <ImageIcon size={15} />
                    <span className="hidden sm:inline">Bild</span>
                  </button>
                </>
              )}

              {isTranscribing && (
                <div className="flex items-center gap-1.5 text-indigo-600 animate-pulse text-xs font-semibold px-2">
                  <Loader2 size={14} className="animate-spin" />
                  <span>Transkribiere...</span>
                </div>
              )}

              <button
                onClick={isRecording ? stopRecording : startRecording}
                disabled={isTranscribing}
                title={isRecording ? 'Aufnahme stoppen' : 'Sprachaufnahme starten'}
                className={`p-2 rounded-full transition-all duration-300 flex items-center justify-center ${
                  isRecording
                    ? 'bg-rose-500 text-white animate-pulse ring-4 ring-rose-100'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                } ${isTranscribing ? 'opacity-50 cursor-not-allowed' : ''}`}
              >
                {isRecording ? <MicOff size={17} /> : <Mic size={17} />}
              </button>
            </div>
          </div>

          <textarea
            value={userInput}
            onChange={(e) => setUserInput(e.target.value)}
            onKeyDown={(e) => {
              if ((e.metaKey || e.ctrlKey) && e.key === 'Enter' && !isLoading) {
                executePromptGeneration();
              }
            }}
            placeholder={
              isRecording
                ? 'Sprich jetzt... (Beende die Aufnahme durch Klick auf das Mikrofon)'
                : selectedPlatform === AiPlatform.GEMINI
                ? "Was möchtest du erreichen? (z. B. 'Recherchiere aktuelle Entwicklungen bei Festkörperbatterien' oder 'Erstelle eine saubere Architektur-Bewertung für mein Projekt')"
                : "Was möchtest du aus deinen Quellen herausholen? (z. B. 'Fokussiere die Audio-Zusammenfassung auf die wichtigsten rechtlichen Änderungen für die Praxis')"
            }
            className={`w-full h-32 p-3.5 rounded-xl border border-slate-200 focus:border-indigo-400 focus:ring-4 focus:ring-indigo-50 transition-all resize-none text-sm sm:text-base leading-relaxed outline-none ${
              isRecording ? 'bg-rose-50/30 border-rose-300' : ''
            }`}
          />

          <div className="mt-2 flex items-center justify-between text-[11px] text-slate-400">
            <span>Tipp: Cmd/Ctrl + Enter erstellt den Prompt direkt.</span>
            <span>{userInput.length} Zeichen</span>
          </div>

          {selectedPlatform === AiPlatform.GEMINI && uploadedImages.length > 0 && (
            <div className="flex flex-wrap gap-2 mt-3 pt-3 border-t border-slate-100">
              {uploadedImages.map((img, index) => (
                <div
                  key={index}
                  className="relative group/img w-16 h-16 rounded-lg overflow-hidden border border-slate-200 shadow-sm"
                >
                  <img src={img.previewUrl} alt="Preview" className="w-full h-full object-cover" />
                  <button
                    onClick={() => removeImage(index)}
                    className="absolute inset-0 bg-black/50 flex items-center justify-center opacity-0 group-hover/img:opacity-100 transition-opacity text-white"
                    title="Bild entfernen"
                  >
                    <X size={14} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* 4. ACTION BUTTON */}
        <div className="max-w-4xl mx-auto">
          <button
            onClick={executePromptGeneration}
            disabled={isLoading || isRecording || isTranscribing}
            className={`w-full py-4 px-6 rounded-2xl font-bold text-white shadow-lg transform hover:scale-[1.005] active:scale-[0.995] transition-all flex items-center justify-center gap-2 ${
              isLoading || isRecording || isTranscribing
                ? 'bg-slate-400 cursor-not-allowed shadow-none'
                : selectedPlatform === AiPlatform.GEMINI
                ? 'bg-indigo-600 hover:bg-indigo-700 shadow-indigo-500/20'
                : 'bg-emerald-600 hover:bg-emerald-700 shadow-emerald-500/20'
            }`}
          >
            {isLoading ? (
              <>
                <Loader2 size={20} className="animate-spin" />
                <span>Generiere Prompt...</span>
              </>
            ) : (
              <>
                {selectedPlatform === AiPlatform.GEMINI ? (
                  <Sparkles size={20} />
                ) : (
                  <Bot size={20} />
                )}
                <span>
                  {selectedPlatform === AiPlatform.GEMINI
                    ? 'Prompt Erstellen'
                    : 'Gemini Notebook Instruktion Erstellen'}
                </span>
              </>
            )}
          </button>
        </div>

        {/* 5. OUTPUT SECTION */}
        {generatedPrompt && (
          <section className="bg-white rounded-2xl shadow-lg border border-slate-200/80 overflow-hidden max-w-4xl mx-auto">
            <div className="bg-slate-50 border-b border-slate-100 px-4 py-3 flex flex-wrap justify-between items-center gap-2">
              <div className="flex items-center gap-2.5">
                <h2 className="font-bold text-slate-700 text-sm flex items-center gap-2">
                  <Sparkles
                    className={
                      selectedPlatform === AiPlatform.NOTEBOOK_LM
                        ? 'text-emerald-500'
                        : 'text-amber-500'
                    }
                    size={16}
                  />
                  Ergebnis
                </h2>
                <span
                  className={`text-xs font-mono px-2 py-0.5 rounded-full border ${
                    exceedsCharLimit
                      ? 'bg-amber-50 border-amber-200 text-amber-800 font-semibold'
                      : 'bg-white border-slate-200 text-slate-500'
                  }`}
                >
                  {numericCharLimit
                    ? `${generatedPrompt.length} / ${numericCharLimit} Zeichen`
                    : `${generatedPrompt.length} Zeichen`}
                </span>
              </div>

              <div className="flex items-center gap-2">
                {exceedsCharLimit && (
                  <button
                    onClick={handleShortenPrompt}
                    disabled={isShortening}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-900 text-xs font-semibold transition-colors disabled:opacity-60"
                  >
                    {isShortening ? (
                      <Loader2 size={12} className="animate-spin" />
                    ) : (
                      <Scissors size={12} />
                    )}
                    <span>Auf {numericCharLimit} Zeichen kürzen</span>
                  </button>
                )}

                {copySuccess && (
                  <span className="text-emerald-600 text-xs font-semibold flex items-center gap-1">
                    <Check size={14} /> Kopiert!
                  </span>
                )}
              </div>
            </div>

            <div className="p-5 bg-slate-50/40">
              <pre className="whitespace-pre-wrap font-mono text-xs sm:text-sm leading-relaxed text-slate-800 bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
                {generatedPrompt}
              </pre>
            </div>

            <div className="bg-slate-50 p-4 border-t border-slate-100 flex flex-col sm:flex-row gap-3">
              <button
                onClick={handleCopy}
                className="flex-1 flex items-center justify-center gap-2 px-4 py-3 rounded-xl text-sm font-semibold transition-all bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 shadow-sm active:scale-[0.98]"
              >
                <Copy size={16} /> Text Kopieren
              </button>
              <button
                onClick={handleOpenAiTool}
                className={`flex-1 flex items-center justify-center gap-2 px-4 py-3 rounded-xl text-sm font-semibold transition-all text-white shadow-md active:scale-[0.98] ${
                  selectedPlatform === AiPlatform.GEMINI
                    ? 'bg-indigo-600 hover:bg-indigo-700'
                    : 'bg-emerald-600 hover:bg-emerald-700'
                }`}
              >
                <ExternalLink size={16} />
                In {selectedPlatform === AiPlatform.GEMINI ? 'Gemini' : 'Gemini Notebook'} öffnen
              </button>
            </div>
          </section>
        )}
      </main>
    </div>
  );
};

export default App;
