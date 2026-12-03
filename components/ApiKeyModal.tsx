import React, { useState, useEffect } from 'react';
import { ExternalLink, Key, ShieldCheck } from 'lucide-react';

interface ApiKeyModalProps {
  isOpen: boolean;
  onSave: (key: string) => void;
  onClose: () => void;
  initialKey: string;
  forceOpen: boolean;
}

export const ApiKeyModal: React.FC<ApiKeyModalProps> = ({
  isOpen,
  onSave,
  onClose,
  initialKey,
  forceOpen
}) => {
  const [keyInput, setKeyInput] = useState(initialKey);

  useEffect(() => {
    setKeyInput(initialKey);
  }, [initialKey, isOpen]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (keyInput.trim()) {
      onSave(keyInput.trim());
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full p-6 space-y-4 border border-slate-100">
        <div className="flex items-center gap-3 text-indigo-600">
          <div className="p-2.5 bg-indigo-50 rounded-xl">
            <Key size={22} />
          </div>
          <div>
            <h2 className="text-lg font-bold text-slate-900">Google Gemini API Key</h2>
            <p className="text-xs text-slate-500">Wird nur lokal in deinem Browser gespeichert</p>
          </div>
        </div>

        <p className="text-sm text-slate-600 leading-relaxed">
          Gib deinen API Key aus Google AI Studio ein, um Prompts zu generieren, Sprache zu
          transkribieren und das Live-Update für Google AI Pro &amp; Gemini Notebook auszuführen.
        </p>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700 uppercase tracking-wide">
              Dein API Key
            </label>
            <input
              type="password"
              value={keyInput}
              onChange={(e) => setKeyInput(e.target.value)}
              placeholder="AIzaSy..."
              autoFocus
              className="w-full p-3 rounded-xl border border-slate-300 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 outline-none transition-all font-mono text-sm"
            />
          </div>

          <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-3 text-xs text-slate-600 flex items-start gap-2">
            <ShieldCheck size={16} className="text-emerald-600 shrink-0 mt-0.5" />
            <span>
              <strong>Hinweis zur Live-Websuche:</strong> Prompt-Erstellung &amp; Transkription
              funktionieren auch im kostenlosen Tier. Für echtes Google Search Grounding beim
              Live-Update benötigt der Key aktiviertes Billing in AI Studio (5.000 Suchanfragen/Monat
              kostenlos inklusive) – ansonsten greift automatisch ein Fallback auf Gemini 4 Wissen.
            </span>
          </div>

          <div className="flex gap-3 pt-1">
            {!forceOpen && (
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 rounded-xl font-medium text-slate-600 hover:bg-slate-100 transition-colors text-sm"
              >
                Abbrechen
              </button>
            )}
            <button
              type="submit"
              disabled={!keyInput.trim()}
              className="flex-1 px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-300 disabled:cursor-not-allowed text-white rounded-xl font-semibold shadow-sm transition-all active:scale-[0.98] text-sm"
            >
              Speichern
            </button>
          </div>
        </form>

        <div className="pt-3 border-t border-slate-100">
          <a
            href="https://aistudio.google.com/apikey"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-center gap-2 w-full px-4 py-2.5 bg-blue-50 hover:bg-blue-100 text-blue-700 rounded-xl font-semibold transition-all border border-blue-200 text-sm"
          >
            <ExternalLink size={15} />
            API Key in Google AI Studio erstellen
          </a>
        </div>
      </div>
    </div>
  );
};
