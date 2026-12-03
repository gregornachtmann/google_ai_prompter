import React, { useState, useEffect } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Globe,
  Minus,
  Pencil,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
  X
} from 'lucide-react';
import { DiffEntry, UpdateProposal, UpdateSectionKey } from '../types';
import { ALL_UPDATE_SECTIONS } from '../services/configDiff';

interface UpdatePreviewModalProps {
  proposal: UpdateProposal | null;
  onApply: (selectedSections: Set<UpdateSectionKey>) => void;
  onReject: () => void;
}

export const UpdatePreviewModal: React.FC<UpdatePreviewModalProps> = ({
  proposal,
  onApply,
  onReject
}) => {
  const [selectedSections, setSelectedSections] = useState<Set<UpdateSectionKey>>(new Set());
  const [expandedRuleSections, setExpandedRuleSections] = useState<Set<string>>(new Set());
  const [showQueries, setShowQueries] = useState<boolean>(false);

  useEffect(() => {
    if (!proposal) return;
    const initiallySelected = new Set<UpdateSectionKey>();
    for (const key of ALL_UPDATE_SECTIONS) {
      if (proposal.diffs[key].hasChanges) {
        initiallySelected.add(key);
      }
    }
    setSelectedSections(initiallySelected);
    setExpandedRuleSections(new Set());
    setShowQueries(false);
  }, [proposal]);

  if (!proposal) return null;

  const changedSections = ALL_UPDATE_SECTIONS.filter((k) => proposal.diffs[k].hasChanges);
  const unchangedSections = ALL_UPDATE_SECTIONS.filter((k) => !proposal.diffs[k].hasChanges);

  const toggleSection = (key: UpdateSectionKey) => {
    setSelectedSections((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const toggleRuleDiff = (id: string) => {
    setExpandedRuleSections((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectAllChanged = () => {
    setSelectedSections(new Set(changedSections));
  };

  const selectNone = () => {
    setSelectedSections(new Set());
  };

  const renderEntryBadge = (kind: DiffEntry['kind']) => {
    if (kind === 'added') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-100 text-emerald-800 shrink-0">
          <Plus size={11} /> Neu
        </span>
      );
    }
    if (kind === 'removed') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-rose-100 text-rose-800 shrink-0">
          <Minus size={11} /> Entfernt
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-100 text-amber-800 shrink-0">
        <Pencil size={11} /> Geändert
      </span>
    );
  };

  const officialCount = proposal.sources.filter((s) => s.isOfficialGoogle).length;

  return (
    <div className="fixed inset-0 bg-slate-900/65 backdrop-blur-sm z-50 flex items-center justify-center p-3 sm:p-5">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-3xl w-full max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-100 flex items-start justify-between gap-3 bg-slate-50/70">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                <Sparkles size={18} className="text-indigo-600" />
                Live-Update Vorschau
              </h2>
              {proposal.usedWebSearch ? (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800">
                  <Globe size={12} /> Live-Websuche
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-100 text-amber-800">
                  <AlertTriangle size={12} /> Modellwissen-Fallback
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500">
              Prüfe die gefundenen Änderungen für <strong>Google AI Pro (Deutschland / EU)</strong>{' '}
              &amp; Gemini Notebook und wähle aus, was übernommen werden soll. US-only- und
              Ultra-exklusive Funktionen werden gezielt ausgeschlossen.
            </p>
          </div>
          <button
            onClick={onReject}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-200/60 transition-colors"
            title="Schließen"
          >
            <X size={18} />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="p-5 overflow-y-auto space-y-5 flex-1">
          {/* Fallback Notice */}
          {proposal.fallbackNotice && (
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-3.5 text-xs text-amber-900 flex items-start gap-2.5">
              <AlertTriangle size={16} className="text-amber-600 shrink-0 mt-0.5" />
              <p className="leading-relaxed">{proposal.fallbackNotice}</p>
            </div>
          )}

          {/* Summary */}
          <div className="bg-indigo-50/60 border border-indigo-100 rounded-xl p-4 space-y-2">
            <p className="text-sm text-slate-800 leading-relaxed font-medium">
              {proposal.summary}
            </p>
            {proposal.aiNotes.length > 0 && (
              <ul className="space-y-1 pt-1">
                {proposal.aiNotes.map((note, idx) => (
                  <li key={idx} className="text-xs text-slate-600 flex items-start gap-2">
                    <span className="text-indigo-500 font-bold mt-0.5">•</span>
                    <span>{note}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Sources */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
                <ShieldCheck size={14} className="text-emerald-600" />
                Quellen ({proposal.sources.length}
                {officialCount > 0 ? `, davon ${officialCount} offiziell von Google` : ''})
              </h3>
              {proposal.searchQueries.length > 0 && (
                <button
                  onClick={() => setShowQueries((v) => !v)}
                  className="text-xs text-indigo-600 hover:text-indigo-800 flex items-center gap-1 font-medium"
                >
                  <Search size={12} />
                  {showQueries ? 'Suchanfragen ausblenden' : `${proposal.searchQueries.length} Suchanfragen`}
                </button>
              )}
            </div>

            {showQueries && proposal.searchQueries.length > 0 && (
              <div className="flex flex-wrap gap-1.5 p-2.5 bg-slate-50 rounded-xl border border-slate-200/80">
                {proposal.searchQueries.map((q, i) => (
                  <span
                    key={i}
                    className="text-[11px] font-mono bg-white border border-slate-200 px-2 py-0.5 rounded-md text-slate-600"
                  >
                    &ldquo;{q}&rdquo;
                  </span>
                ))}
              </div>
            )}

            {proposal.sources.length > 0 ? (
              <div className="flex flex-wrap gap-2">
                {proposal.sources.slice(0, 10).map((src, i) => (
                  <a
                    key={i}
                    href={src.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs border transition-all max-w-full ${
                      src.isOfficialGoogle
                        ? 'bg-emerald-50/70 border-emerald-200 text-emerald-900 hover:bg-emerald-100'
                        : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {src.isOfficialGoogle && (
                      <ShieldCheck size={12} className="text-emerald-600 shrink-0" />
                    )}
                    <span className="truncate max-w-[220px]">{src.title}</span>
                    <ExternalLink size={11} className="opacity-60 shrink-0" />
                  </a>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-400 italic">
                Keine externen Web-Zitate für diesen Durchlauf geliefert.
              </p>
            )}
          </div>

          {/* Diff Sections */}
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                Erkannte Änderungen ({proposal.totalChanges})
              </h3>
              {changedSections.length > 1 && (
                <div className="flex items-center gap-3 text-xs">
                  <button
                    onClick={selectAllChanged}
                    className="text-indigo-600 hover:underline font-medium"
                  >
                    Alle auswählen
                  </button>
                  <button
                    onClick={selectNone}
                    className="text-slate-500 hover:underline font-medium"
                  >
                    Keine
                  </button>
                </div>
              )}
            </div>

            {changedSections.length === 0 ? (
              <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 flex items-center gap-3 text-emerald-900">
                <CheckCircle2 size={20} className="text-emerald-600 shrink-0" />
                <div>
                  <p className="text-sm font-semibold">
                    Deine Konfiguration ist bereits auf dem aktuellen Stand!
                  </p>
                  <p className="text-xs text-emerald-700 mt-0.5">
                    Es wurden keine neuen, umbenannten oder entfernten Modelle, Tools,
                    Studio-Optionen oder Regel-Updates gefunden.
                  </p>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                {changedSections.map((key) => {
                  const section = proposal.diffs[key];
                  const isChecked = selectedSections.has(key);
                  const isRuleSection = key === 'geminiRules' || key === 'notebookRules';

                  return (
                    <div
                      key={key}
                      className={`rounded-xl border transition-all overflow-hidden ${
                        isChecked
                          ? 'border-indigo-300 bg-white shadow-sm'
                          : 'border-slate-200 bg-slate-50/50 opacity-75'
                      }`}
                    >
                      <label className="flex items-center justify-between gap-3 px-4 py-3 bg-slate-50/80 border-b border-slate-100 cursor-pointer select-none">
                        <div className="flex items-center gap-2.5">
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => toggleSection(key)}
                            className="w-4 h-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                          />
                          <span className="text-sm font-bold text-slate-800">{section.label}</span>
                        </div>
                        <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-700">
                          {section.entries.length}{' '}
                          {section.entries.length === 1 ? 'Änderung' : 'Änderungen'}
                        </span>
                      </label>

                      <div className="p-3.5 space-y-2.5">
                        {section.entries.map((entry, idx) => {
                          const ruleId = `${key}-${idx}`;
                          const isExpanded = expandedRuleSections.has(ruleId);
                          return (
                            <div
                              key={idx}
                              className="p-2.5 rounded-lg bg-slate-50/80 border border-slate-200/70 space-y-1.5"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-2 min-w-0">
                                  {renderEntryBadge(entry.kind)}
                                  <span className="text-sm font-semibold text-slate-800 truncate">
                                    {entry.title}
                                  </span>
                                </div>
                                {isRuleSection && (
                                  <button
                                    type="button"
                                    onClick={() => toggleRuleDiff(ruleId)}
                                    className="text-xs text-indigo-600 hover:text-indigo-800 flex items-center gap-1 font-medium shrink-0"
                                  >
                                    {isExpanded ? (
                                      <>
                                        Weniger <ChevronUp size={13} />
                                      </>
                                    ) : (
                                      <>
                                        Vorher / Nachher <ChevronDown size={13} />
                                      </>
                                    )}
                                  </button>
                                )}
                              </div>

                              {isRuleSection ? (
                                isExpanded ? (
                                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 pt-1">
                                    <div className="p-2.5 rounded-lg bg-rose-50/60 border border-rose-200/70">
                                      <div className="text-[11px] font-bold text-rose-700 uppercase mb-1">
                                        Vorher
                                      </div>
                                      <p className="text-xs text-slate-700 whitespace-pre-line leading-relaxed">
                                        {entry.before}
                                      </p>
                                    </div>
                                    <div className="p-2.5 rounded-lg bg-emerald-50/60 border border-emerald-200/70">
                                      <div className="text-[11px] font-bold text-emerald-700 uppercase mb-1">
                                        Neu
                                      </div>
                                      <p className="text-xs text-slate-700 whitespace-pre-line leading-relaxed">
                                        {entry.after}
                                      </p>
                                    </div>
                                  </div>
                                ) : (
                                  <p className="text-xs text-slate-500 line-clamp-2 whitespace-pre-line">
                                    {entry.after}
                                  </p>
                                )
                              ) : (
                                <div className="text-xs space-y-1">
                                  {entry.before && entry.kind !== 'added' && (
                                    <p className="text-slate-500">
                                      <span className="font-semibold text-slate-600">Vorher:</span>{' '}
                                      <span className={entry.kind === 'removed' ? 'line-through' : ''}>
                                        {entry.before}
                                      </span>
                                    </p>
                                  )}
                                  {entry.after && entry.kind !== 'removed' && (
                                    <p className="text-slate-700">
                                      <span className="font-semibold text-emerald-700">Neu:</span>{' '}
                                      {entry.after}
                                    </p>
                                  )}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Unchanged sections summary */}
            {unchangedSections.length > 0 && (
              <div className="pt-1 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                <span className="font-medium">Unverändert:</span>
                {unchangedSections.map((k) => (
                  <span
                    key={k}
                    className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 border border-slate-200/70"
                  >
                    {proposal.diffs[k].label}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-slate-100 bg-slate-50 flex flex-wrap items-center justify-end gap-2.5">
          <button
            onClick={onReject}
            className="px-4 py-2.5 rounded-xl text-sm font-semibold text-slate-600 hover:bg-slate-200/70 transition-colors"
          >
            {changedSections.length === 0 ? 'Schließen' : 'Ablehnen'}
          </button>
          {changedSections.length === 0 ? (
            <button
              onClick={() => onApply(new Set())}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm transition-all active:scale-[0.98]"
            >
              <Check size={16} />
              Prüf-Zeitstempel &amp; Quellen sichern
            </button>
          ) : (
            <button
              onClick={() => onApply(selectedSections)}
              disabled={selectedSections.size === 0}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-300 disabled:cursor-not-allowed text-white shadow-sm transition-all active:scale-[0.98]"
            >
              <Check size={16} />
              Ausgewählte Änderungen übernehmen ({selectedSections.size})
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
