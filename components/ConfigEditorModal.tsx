import React, { useState, useEffect, useRef } from 'react';
import {
  Check,
  Download,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Trash2,
  Undo2,
  Upload,
  X
} from 'lucide-react';
import { DynamicConfig, ExecutionTier } from '../types';
import { createDefaultConfig } from '../config/defaults';
import { slugifyId } from '../services/configDiff';
import { exportConfigToJson, parseImportedConfig } from '../services/storageService';

type EditorTab = 'modes' | 'geminiTools' | 'notebookTools' | 'rules';

interface ConfigEditorModalProps {
  isOpen: boolean;
  config: DynamicConfig;
  hasUndo: boolean;
  onSave: (nextConfig: DynamicConfig) => void;
  onUndo: () => void;
  onClose: () => void;
}

const cloneConfig = (cfg: DynamicConfig): DynamicConfig => JSON.parse(JSON.stringify(cfg));

export const ConfigEditorModal: React.FC<ConfigEditorModalProps> = ({
  isOpen,
  config,
  hasUndo,
  onSave,
  onUndo,
  onClose
}) => {
  const [activeTab, setActiveTab] = useState<EditorTab>('modes');
  const [draft, setDraft] = useState<DynamicConfig>(() => cloneConfig(config));
  const [importError, setImportError] = useState<string | null>(null);
  const importInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setDraft(cloneConfig(config));
      setImportError(null);
    }
  }, [isOpen, config]);

  if (!isOpen) return null;

  const handleExport = () => {
    const json = exportConfigToJson(draft);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `google-ai-prompter-config-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const imported = parseImportedConfig(text, draft);
      setDraft(imported);
      setImportError(null);
    } catch (err: any) {
      setImportError(err?.message || 'Konfiguration konnte nicht importiert werden.');
    } finally {
      e.target.value = '';
    }
  };

  const handleResetToDefaults = () => {
    if (
      window.confirm(
        'Möchtest du alle Modi, Tools, Notebook-Optionen und Regeln im Editor auf die kuratierten Standardwerte zurücksetzen?'
      )
    ) {
      setDraft(createDefaultConfig());
      setImportError(null);
    }
  };

  const handleSaveDraft = () => {
    const cleaned: DynamicConfig = {
      ...draft,
      geminiModes: draft.geminiModes
        .filter((m) => m.title.trim())
        .map((m) => ({
          ...m,
          id: m.id || slugifyId(m.title),
          title: m.title.trim(),
          badge: m.badge?.trim() || undefined,
          description: m.description.trim() || 'Gemini Modell-Option',
          promptGuidance: m.promptGuidance.trim() || 'Klare, präzise Anweisungen nutzen.'
        })),
      geminiThinkingLevels: draft.geminiThinkingLevels
        .filter((l) => l.title.trim())
        .map((l) => ({
          ...l,
          id: l.id || slugifyId(l.title),
          title: l.title.trim(),
          description: l.description.trim() || 'Denk-Tiefe',
          promptGuidance: l.promptGuidance.trim() || 'Aufgabenstellung klar strukturieren.'
        })),
      geminiTools: draft.geminiTools
        .filter((t) => t.title.trim())
        .map((t) => ({
          ...t,
          id: t.id || slugifyId(t.title),
          title: t.title.trim(),
          description: t.description.trim() || 'Gemini Werkzeug',
          promptGuidance: t.promptGuidance?.trim() || undefined
        })),
      notebookTools: draft.notebookTools
        .filter((t) => t.title.trim())
        .map((t) => ({
          ...t,
          id: t.id || slugifyId(t.title),
          title: t.title.trim(),
          description: t.description.trim() || 'Gemini Notebook Studio-Format',
          optionGroups: t.optionGroups
            .filter((g) => g.label.trim())
            .map((g) => ({
              label: g.label.trim(),
              options: g.options.map((o) => o.trim()).filter(Boolean)
            }))
            .filter((g) => g.options.length > 0),
          promptGuidance: t.promptGuidance?.trim() || undefined
        })),
      lastUpdated: `Manuell angepasst (${new Date().toLocaleString('de-DE', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      })})`
    };

    if (cleaned.geminiModes.length === 0 || cleaned.geminiTools.length === 0 || cleaned.notebookTools.length === 0) {
      setImportError(
        'Bitte behalte mindestens ein Gemini-Modell, ein Gemini-Tool und ein Gemini-Notebook-Tool bei.'
      );
      return;
    }

    onSave(cleaned);
    onClose();
  };

  return (
    <div className="fixed inset-0 bg-slate-900/65 backdrop-blur-sm z-50 flex items-center justify-center p-3 sm:p-5">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-4xl w-full max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-3 bg-slate-50/70">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-indigo-50 text-indigo-600">
              <SlidersHorizontal size={18} />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-slate-900">
                Oberfläche &amp; Regeln manuell anpassen
              </h2>
              <p className="text-xs text-slate-500">
                Bearbeite Modelle, Tools, Studio-Optionen oder Prompting-Regeln jederzeit direkt
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-200/60"
          >
            <X size={18} />
          </button>
        </div>

        {/* Tabs */}
        <div className="px-5 pt-3 border-b border-slate-200 flex gap-1 overflow-x-auto bg-white">
          {(
            [
              { id: 'modes', label: `Gemini Modi (${draft.geminiModes.length})` },
              { id: 'geminiTools', label: `Gemini Tools (${draft.geminiTools.length})` },
              { id: 'notebookTools', label: `Notebook Studio (${draft.notebookTools.length})` },
              { id: 'rules', label: 'Prompting-Regeln' }
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`px-3.5 py-2 text-xs sm:text-sm font-semibold rounded-t-xl border-b-2 transition-colors whitespace-nowrap ${
                activeTab === tab.id
                  ? 'border-indigo-600 text-indigo-700 bg-indigo-50/50'
                  : 'border-transparent text-slate-500 hover:text-slate-700 hover:bg-slate-50'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Error banner */}
        {importError && (
          <div className="mx-5 mt-3 p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800">
            {importError}
          </div>
        )}

        {/* Body */}
        <div className="p-5 overflow-y-auto flex-1 space-y-6">
          {/* TAB 1: MODES & THINKING LEVELS */}
          {activeTab === 'modes' && (
            <>
              <section className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Gemini Modelle / Modi (Google AI Pro)
                  </h3>
                  <button
                    type="button"
                    onClick={() =>
                      setDraft((prev) => ({
                        ...prev,
                        geminiModes: [
                          ...prev.geminiModes,
                          {
                            id: `mode-${Date.now()}`,
                            title: 'Neuer Modus',
                            badge: '',
                            description: '',
                            promptGuidance: '',
                            executionTier: 'balanced'
                          }
                        ]
                      }))
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-semibold"
                  >
                    <Plus size={14} /> Modus hinzufügen
                  </button>
                </div>

                <div className="space-y-3">
                  {draft.geminiModes.map((mode, idx) => (
                    <div
                      key={mode.id + idx}
                      className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/50 space-y-2.5"
                    >
                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                        <input
                          value={mode.title}
                          onChange={(e) => {
                            const val = e.target.value;
                            setDraft((prev) => {
                              const next = [...prev.geminiModes];
                              next[idx] = { ...next[idx], title: val };
                              return { ...prev, geminiModes: next };
                            });
                          }}
                          placeholder="Name (z.B. Gemini 4 Neon)"
                          className="sm:col-span-5 px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm font-semibold"
                        />
                        <input
                          value={mode.badge || ''}
                          onChange={(e) => {
                            const val = e.target.value;
                            setDraft((prev) => {
                              const next = [...prev.geminiModes];
                              next[idx] = { ...next[idx], badge: val };
                              return { ...prev, geminiModes: next };
                            });
                          }}
                          placeholder="Badge (optional, z.B. Pro / Schnell)"
                          className="sm:col-span-3 px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs"
                        />
                        <select
                          value={mode.executionTier}
                          onChange={(e) => {
                            const val = e.target.value as ExecutionTier;
                            setDraft((prev) => {
                              const next = [...prev.geminiModes];
                              next[idx] = { ...next[idx], executionTier: val };
                              return { ...prev, geminiModes: next };
                            });
                          }}
                          className="sm:col-span-3 px-2.5 py-2 rounded-lg border border-slate-300 bg-white text-xs"
                          title="Generator-Denktiefe"
                        >
                          <option value="fast">Generator: Schnell</option>
                          <option value="balanced">Generator: Ausgewogen</option>
                          <option value="deep">Generator: Tief</option>
                        </select>
                        <button
                          type="button"
                          onClick={() =>
                            setDraft((prev) => ({
                              ...prev,
                              geminiModes: prev.geminiModes.filter((_, i) => i !== idx)
                            }))
                          }
                          disabled={draft.geminiModes.length <= 1}
                          className="sm:col-span-1 flex items-center justify-center p-2 rounded-lg text-rose-500 hover:bg-rose-50 disabled:opacity-30"
                          title="Entfernen"
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                      <input
                        value={mode.description}
                        onChange={(e) => {
                          const val = e.target.value;
                          setDraft((prev) => {
                            const next = [...prev.geminiModes];
                            next[idx] = { ...next[idx], description: val };
                            return { ...prev, geminiModes: next };
                          });
                        }}
                        placeholder="Kurze Beschreibung"
                        className="w-full px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs"
                      />
                    </div>
                  ))}
                </div>
              </section>

              <section className="space-y-3 pt-2 border-t border-slate-100">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Denk-Tiefe / Thinking-Levels (optional)
                  </h3>
                  <button
                    type="button"
                    onClick={() =>
                      setDraft((prev) => ({
                        ...prev,
                        geminiThinkingLevels: [
                          ...prev.geminiThinkingLevels,
                          {
                            id: `level-${Date.now()}`,
                            title: 'Neues Level',
                            description: '',
                            promptGuidance: ''
                          }
                        ]
                      }))
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-semibold"
                  >
                    <Plus size={14} /> Level hinzufügen
                  </button>
                </div>

                {draft.geminiThinkingLevels.length === 0 ? (
                  <p className="text-xs text-slate-400 italic">
                    Keine separaten Thinking-Levels konfiguriert (wird im Hauptfenster ausgeblendet).
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {draft.geminiThinkingLevels.map((lvl, idx) => (
                      <div
                        key={lvl.id + idx}
                        className="p-3 rounded-xl border border-slate-200 bg-slate-50/50 grid grid-cols-1 sm:grid-cols-12 gap-2 items-center"
                      >
                        <input
                          value={lvl.title}
                          onChange={(e) => {
                            const val = e.target.value;
                            setDraft((prev) => {
                              const next = [...prev.geminiThinkingLevels];
                              next[idx] = { ...next[idx], title: val };
                              return { ...prev, geminiThinkingLevels: next };
                            });
                          }}
                          placeholder="Titel (z.B. Medium, High)"
                          className="sm:col-span-3 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold"
                        />
                        <input
                          value={lvl.description}
                          onChange={(e) => {
                            const val = e.target.value;
                            setDraft((prev) => {
                              const next = [...prev.geminiThinkingLevels];
                              next[idx] = { ...next[idx], description: val };
                              return { ...prev, geminiThinkingLevels: next };
                            });
                          }}
                          placeholder="Beschreibung"
                          className="sm:col-span-8 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setDraft((prev) => ({
                              ...prev,
                              geminiThinkingLevels: prev.geminiThinkingLevels.filter(
                                (_, i) => i !== idx
                              )
                            }))
                          }
                          className="sm:col-span-1 flex items-center justify-center p-1.5 rounded-lg text-rose-500 hover:bg-rose-50"
                          title="Entfernen"
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </>
          )}

          {/* TAB 2: GEMINI TOOLS */}
          {activeTab === 'geminiTools' && (
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Gemini Werkzeuge (Google AI Pro)
                </h3>
                <button
                  type="button"
                  onClick={() =>
                    setDraft((prev) => ({
                      ...prev,
                      geminiTools: [
                        ...prev.geminiTools,
                        {
                          id: `tool-${Date.now()}`,
                          title: 'Neues Tool',
                          description: '',
                          promptGuidance: ''
                        }
                      ]
                    }))
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-semibold"
                >
                  <Plus size={14} /> Tool hinzufügen
                </button>
              </div>

              <div className="space-y-3">
                {draft.geminiTools.map((tool, idx) => (
                  <div
                    key={tool.id + idx}
                    className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/50 space-y-2"
                  >
                    <div className="flex items-center gap-2">
                      <input
                        value={tool.title}
                        onChange={(e) => {
                          const val = e.target.value;
                          setDraft((prev) => {
                            const next = [...prev.geminiTools];
                            next[idx] = { ...next[idx], title: val };
                            return { ...prev, geminiTools: next };
                          });
                        }}
                        placeholder="Tool-Name"
                        className="flex-1 px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm font-semibold"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setDraft((prev) => ({
                            ...prev,
                            geminiTools: prev.geminiTools.filter((_, i) => i !== idx)
                          }))
                        }
                        disabled={draft.geminiTools.length <= 1}
                        className="p-2 rounded-lg text-rose-500 hover:bg-rose-50 disabled:opacity-30"
                        title="Entfernen"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                    <input
                      value={tool.description}
                      onChange={(e) => {
                        const val = e.target.value;
                        setDraft((prev) => {
                          const next = [...prev.geminiTools];
                          next[idx] = { ...next[idx], description: val };
                          return { ...prev, geminiTools: next };
                        });
                      }}
                      placeholder="Beschreibung für die Oberfläche"
                      className="w-full px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs"
                    />
                    <input
                      value={tool.promptGuidance || ''}
                      onChange={(e) => {
                        const val = e.target.value;
                        setDraft((prev) => {
                          const next = [...prev.geminiTools];
                          next[idx] = { ...next[idx], promptGuidance: val };
                          return { ...prev, geminiTools: next };
                        });
                      }}
                      placeholder="Prompt-Strategie-Hinweis für den Generator (optional)"
                      className="w-full px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs text-slate-600"
                    />
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* TAB 3: NOTEBOOK STUDIO TOOLS */}
          {activeTab === 'notebookTools' && (
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Gemini Notebook Studio-Inhalte &amp; Optionen
                </h3>
                <button
                  type="button"
                  onClick={() =>
                    setDraft((prev) => ({
                      ...prev,
                      notebookTools: [
                        ...prev.notebookTools,
                        {
                          id: `nb-${Date.now()}`,
                          title: 'Neues Studio-Format',
                          description: '',
                          optionGroups: [],
                          recommendedCharLimit: 'Keine Begrenzung',
                          promptGuidance: ''
                        }
                      ]
                    }))
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-xs font-semibold"
                >
                  <Plus size={14} /> Studio-Format hinzufügen
                </button>
              </div>

              <div className="space-y-4">
                {draft.notebookTools.map((tool, toolIdx) => (
                  <div
                    key={tool.id + toolIdx}
                    className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 space-y-3"
                  >
                    <div className="flex items-center gap-2">
                      <input
                        value={tool.title}
                        onChange={(e) => {
                          const val = e.target.value;
                          setDraft((prev) => {
                            const next = [...prev.notebookTools];
                            next[toolIdx] = { ...next[toolIdx], title: val };
                            return { ...prev, notebookTools: next };
                          });
                        }}
                        placeholder="Studio-Format Name"
                        className="flex-1 px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm font-semibold"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setDraft((prev) => ({
                            ...prev,
                            notebookTools: prev.notebookTools.filter((_, i) => i !== toolIdx)
                          }))
                        }
                        disabled={draft.notebookTools.length <= 1}
                        className="p-2 rounded-lg text-rose-500 hover:bg-rose-50 disabled:opacity-30"
                        title="Entfernen"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>

                    <input
                      value={tool.description}
                      onChange={(e) => {
                        const val = e.target.value;
                        setDraft((prev) => {
                          const next = [...prev.notebookTools];
                          next[toolIdx] = { ...next[toolIdx], description: val };
                          return { ...prev, notebookTools: next };
                        });
                      }}
                      placeholder="Kurze Beschreibung"
                      className="w-full px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs"
                    />

                    {/* Option Groups */}
                    <div className="space-y-2 pl-3 border-l-2 border-emerald-200">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                          Studio-Optionen (Kommagetrennt)
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setDraft((prev) => {
                              const next = [...prev.notebookTools];
                              next[toolIdx] = {
                                ...next[toolIdx],
                                optionGroups: [
                                  ...next[toolIdx].optionGroups,
                                  { label: 'Neue Kategorie', options: ['Option 1', 'Option 2'] }
                                ]
                              };
                              return { ...prev, notebookTools: next };
                            })
                          }
                          className="text-xs font-semibold text-emerald-700 hover:underline flex items-center gap-1"
                        >
                          <Plus size={12} /> Optionengruppe
                        </button>
                      </div>

                      {tool.optionGroups.length === 0 ? (
                        <p className="text-[11px] text-slate-400 italic">
                          Keine Studio-Voreinstellungen für dieses Format.
                        </p>
                      ) : (
                        tool.optionGroups.map((group, gIdx) => (
                          <div
                            key={gIdx}
                            className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center"
                          >
                            <input
                              value={group.label}
                              onChange={(e) => {
                                const val = e.target.value;
                                setDraft((prev) => {
                                  const next = [...prev.notebookTools];
                                  const groups = [...next[toolIdx].optionGroups];
                                  groups[gIdx] = { ...groups[gIdx], label: val };
                                  next[toolIdx] = { ...next[toolIdx], optionGroups: groups };
                                  return { ...prev, notebookTools: next };
                                });
                              }}
                              placeholder="Kategorie (z.B. Format)"
                              className="sm:col-span-3 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold"
                            />
                            <input
                              value={group.options.join(', ')}
                              onChange={(e) => {
                                const parts = e.target.value.split(',').map((s) => s.trimStart());
                                setDraft((prev) => {
                                  const next = [...prev.notebookTools];
                                  const groups = [...next[toolIdx].optionGroups];
                                  groups[gIdx] = { ...groups[gIdx], options: parts };
                                  next[toolIdx] = { ...next[toolIdx], optionGroups: groups };
                                  return { ...prev, notebookTools: next };
                                });
                              }}
                              placeholder="Option 1, Option 2, Option 3"
                              className="sm:col-span-8 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                setDraft((prev) => {
                                  const next = [...prev.notebookTools];
                                  next[toolIdx] = {
                                    ...next[toolIdx],
                                    optionGroups: next[toolIdx].optionGroups.filter(
                                      (_, i) => i !== gIdx
                                    )
                                  };
                                  return { ...prev, notebookTools: next };
                                })
                              }
                              className="sm:col-span-1 flex items-center justify-center p-1.5 rounded-lg text-rose-500 hover:bg-rose-50"
                              title="Gruppe entfernen"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* TAB 4: RULES */}
          {activeTab === 'rules' && (
            <div className="space-y-5">
              <div className="space-y-1.5">
                <label className="text-xs font-bold uppercase tracking-wider text-indigo-700">
                  Offizielle Prompting-Regeln: Gemini LLM (Google AI Pro)
                </label>
                <textarea
                  value={draft.geminiRules}
                  onChange={(e) => setDraft((prev) => ({ ...prev, geminiRules: e.target.value }))}
                  rows={8}
                  className="w-full p-3 rounded-xl border border-slate-300 text-xs sm:text-sm leading-relaxed font-sans focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold uppercase tracking-wider text-emerald-700">
                  Offizielle Prompting-Regeln: Gemini Notebook (NotebookLM)
                </label>
                <textarea
                  value={draft.notebookRules}
                  onChange={(e) => setDraft((prev) => ({ ...prev, notebookRules: e.target.value }))}
                  rows={7}
                  className="w-full p-3 rounded-xl border border-slate-300 text-xs sm:text-sm leading-relaxed font-sans focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 outline-none"
                />
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-slate-100 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="file"
              ref={importInputRef}
              accept="application/json,.json"
              onChange={handleImportFile}
              className="hidden"
            />
            <button
              type="button"
              onClick={handleExport}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-white border border-slate-200 text-slate-600 hover:bg-slate-100"
            >
              <Download size={13} /> Export
            </button>
            <button
              type="button"
              onClick={() => importInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-white border border-slate-200 text-slate-600 hover:bg-slate-100"
            >
              <Upload size={13} /> Import
            </button>
            {hasUndo && (
              <button
                type="button"
                onClick={() => {
                  onUndo();
                  onClose();
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-amber-50 border border-amber-200 text-amber-800 hover:bg-amber-100"
              >
                <Undo2 size={13} /> Letztes Update rückgängig
              </button>
            )}
            <button
              type="button"
              onClick={handleResetToDefaults}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-white border border-rose-200 text-rose-600 hover:bg-rose-50"
            >
              <RotateCcw size={13} /> Standardwerte
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-sm font-semibold text-slate-600 hover:bg-slate-200/70"
            >
              Abbrechen
            </button>
            <button
              type="button"
              onClick={handleSaveDraft}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-semibold bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm"
            >
              <Check size={15} /> Speichern
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
