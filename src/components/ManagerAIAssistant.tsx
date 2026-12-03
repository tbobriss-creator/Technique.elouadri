import React, { useMemo, useState } from 'react';
import { Bot, Cpu, Send, ShieldAlert, Sparkles } from 'lucide-react';
import { auth } from '../firebase';
import { getT } from '../i18n/translations';
import {
  Equipment,
  Intervention,
  Language,
  ManagerSettings,
  TaskItem,
} from '../types/models';

interface ManagerAIAssistantProps {
  lang: Language;
  managerEmail: string;
  settings: ManagerSettings;
  interventions: Intervention[];
  tasks: TaskItem[];
  equipmentList: Equipment[];
  onSaveSettings: (next: Omit<ManagerSettings, 'updatedAt'>) => Promise<void>;
}

interface ChatMsg {
  role: 'user' | 'assistant';
  text: string;
}

export const ManagerAIAssistant: React.FC<ManagerAIAssistantProps> = ({
  lang,
  managerEmail,
  settings,
  interventions,
  tasks,
  equipmentList,
  onSaveSettings,
}) => {
  const t = getT(lang);
  const [subTab, setSubTab] = useState<'assistant' | 'carel'>('assistant');

  const [aiEnabled, setAiEnabled] = useState(settings.aiEnabled);
  const [aiAck, setAiAck] = useState(settings.aiTermsAcknowledged);
  const [carelHost, setCarelHost] = useState(settings.carelPlannedHost || '');
  const [savingSettings, setSavingSettings] = useState(false);

  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [question, setQuestion] = useState('');
  const [sending, setSending] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  const recordsSummary = useMemo(() => {
    const eqSummary = equipmentList
      .slice(0, 30)
      .map((e) => `${e.name} (${e.code}, ${e.type}, ${e.location})`)
      .join(' | ');

    const intSummary = interventions
      .slice(0, 35)
      .map((i) => {
        const meas = i.measurements.map((m) => `${m.label}:${m.value}${m.unit}`).join(', ');
        return `[${i.occurredAt.slice(0, 16)}] ${i.equipmentName} (${i.equipmentType}) @ ${i.location} | Statut:${i.status} | Priorité:${i.priority} | Problème:${i.problem} | Mesures:${meas || 'AUCUNE'} | Travaux:${i.checksAndWork || 'NON PRÉCISÉ'} | Retour service:${i.returnedToService} | Ouvert:${i.remainingOpen || '-'}`;
      })
      .join('\n');

    const taskSummary = tasks
      .slice(0, 20)
      .map((tk) => `${tk.title} -> ${tk.assignedMemberName} (${tk.status})`)
      .join(' | ');

    return `Équipements (${equipmentList.length}): ${eqSummary}\n\nInterventions (${interventions.length}):\n${intSummary}\n\nTâches (${tasks.length}): ${taskSummary}`;
  }, [equipmentList, interventions, tasks]);

  const handleSaveAiSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      await onSaveSettings({
        managerEmail,
        aiEnabled: aiAck ? aiEnabled : false,
        aiTermsAcknowledged: aiAck,
        carelPlannedHost: carelHost.trim().slice(0, 120),
        carelIntegrationStage: 'not_connected_phase_2',
      });
    } finally {
      setSavingSettings(false);
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!question.trim() || !settings.aiEnabled) return;

    const userText = question.trim();
    setQuestion('');
    setAiError(null);
    const nextHistory = [...messages, { role: 'user' as const, text: userText }];
    setMessages(nextHistory);
    setSending(true);

    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) throw new Error('Authentication required');

      const res = await fetch('/api/ai/assistant', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          question: userText,
          language: lang,
          recordsSummary,
          history: nextHistory.slice(-6),
        }),
      });
      const json = (await res.json()) as { answer?: string; error?: string };
      if (!res.ok) throw new Error(json.error || 'AI Assistant failed');

      setMessages((prev) => [...prev, { role: 'assistant', text: json.answer || '' }]);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Request failed');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex p-1 bg-blue-50 dark:bg-[#0e1b33] border border-blue-200 dark:border-blue-800 rounded-xl">
          <button
            type="button"
            onClick={() => setSubTab('assistant')}
            className={`min-h-[42px] px-4 inline-flex items-center gap-2 rounded-lg text-xs font-extrabold ${
              subTab === 'assistant'
                ? 'bg-blue-700 dark:bg-blue-600 text-white'
                : 'text-slate-900 dark:text-blue-100'
            }`}
          >
            <Bot className="w-4 h-4" />
            <span>{t.aiTabTitle}</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('carel')}
            className={`min-h-[42px] px-4 inline-flex items-center gap-2 rounded-lg text-xs font-extrabold ${
              subTab === 'carel'
                ? 'bg-blue-700 dark:bg-blue-600 text-white'
                : 'text-slate-900 dark:text-blue-100'
            }`}
          >
            <Cpu className="w-4 h-4" />
            <span>{t.carelTabTitle}</span>
          </button>
        </div>
      </div>

      {subTab === 'assistant' ? (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {/* AI Settings & Limits Disclosure */}
          <form
            onSubmit={handleSaveAiSettings}
            className="bg-white dark:bg-[#0e1b33] border border-blue-200 dark:border-blue-800 rounded-2xl p-5 space-y-4 h-fit"
          >
            <div className="flex items-center gap-2 text-slate-950 dark:text-white font-extrabold text-base">
              <Sparkles className="w-5 h-5 text-blue-700 dark:text-blue-300" />
              <h2>{t.aiSettingsTitle}</h2>
            </div>

            <p className="text-xs font-medium text-slate-800 dark:text-blue-100 leading-relaxed bg-blue-50 dark:bg-[#071121] p-3.5 rounded-xl border border-blue-200 dark:border-blue-800">
              {t.aiDisclosure}
            </p>

            <label className="flex items-start gap-2.5 text-xs font-bold text-slate-900 dark:text-blue-100 cursor-pointer">
              <input
                type="checkbox"
                checked={aiAck}
                onChange={(e) => {
                  setAiAck(e.target.checked);
                  if (!e.target.checked) setAiEnabled(false);
                }}
                className="w-4 h-4 mt-0.5 accent-blue-700 shrink-0"
              />
              <span>{t.aiAcknowledgeLabel}</span>
            </label>

            <label className="flex items-start gap-2.5 text-xs font-extrabold text-slate-950 dark:text-white cursor-pointer">
              <input
                type="checkbox"
                disabled={!aiAck}
                checked={aiEnabled}
                onChange={(e) => setAiEnabled(e.target.checked)}
                className="w-4 h-4 mt-0.5 accent-blue-700 shrink-0"
              />
              <span>{t.aiEnableToggle}</span>
            </label>

            <button
              type="submit"
              disabled={savingSettings}
              className="w-full min-h-[44px] rounded-xl bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 text-white text-xs font-extrabold disabled:opacity-60"
            >
              {savingSettings ? t.saving : t.saveSettings}
            </button>
          </form>

          {/* AI Chat Panel */}
          <div className="lg:col-span-2 bg-white dark:bg-[#0e1b33] border border-blue-200 dark:border-blue-800 rounded-2xl flex flex-col min-h-[440px] overflow-hidden">
            <div className="px-5 py-3.5 border-b border-blue-200 dark:border-blue-800 flex items-center justify-between">
              <p className="text-sm font-extrabold text-slate-950 dark:text-white">{t.aiTabTitle}</p>
              <span className="text-xs font-semibold text-blue-700 dark:text-blue-300">
                {t.aiMissingInfoTip}
              </span>
            </div>

            <div className="flex-1 p-5 space-y-3 overflow-y-auto max-h-[400px]">
              {!settings.aiEnabled ? (
                <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 text-xs font-bold text-amber-900 dark:text-amber-200 flex items-start gap-2.5">
                  <ShieldAlert className="w-4 h-4 mt-0.5 shrink-0" />
                  <span>
                    {lang === 'fr'
                      ? 'Veuillez lire les limites d’utilisation et activer les fonctions IA dans le panneau ci-contre avant utilisation.'
                      : 'يرجى قراءة حدود الاستخدام وتفعيل ميزات الذكاء الاصطناعي في اللوحة الجانبية قبل البدء.'}
                  </span>
                </div>
              ) : messages.length === 0 ? (
                <div className="text-xs font-bold text-slate-600 dark:text-blue-200 py-8 text-center">
                  {t.aiMissingInfoTip}
                </div>
              ) : (
                messages.map((m, idx) => (
                  <div
                    key={idx}
                    className={`p-3.5 rounded-2xl text-sm font-medium whitespace-pre-wrap ${
                      m.role === 'user'
                        ? 'bg-blue-700 dark:bg-blue-600 text-white ms-8'
                        : 'bg-blue-50 dark:bg-[#071121] border border-blue-200 dark:border-blue-800 text-slate-950 dark:text-white me-8'
                    }`}
                  >
                    {m.text}
                  </div>
                ))
              )}
              {aiError && (
                <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800 text-xs font-bold text-red-700 dark:text-red-300">
                  {aiError}
                </div>
              )}
            </div>

            <form
              onSubmit={handleSend}
              className="p-3.5 border-t border-blue-200 dark:border-blue-800 flex gap-2"
            >
              <input
                type="text"
                disabled={!settings.aiEnabled || sending}
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder={t.aiPromptPlaceholder}
                className="flex-1 min-h-[48px] rounded-xl border border-blue-200 dark:border-blue-800 bg-white dark:bg-[#071121] text-slate-950 dark:text-white px-3.5 text-sm font-semibold disabled:opacity-60"
              />
              <button
                type="submit"
                disabled={!settings.aiEnabled || sending || !question.trim()}
                className="min-h-[48px] px-5 inline-flex items-center gap-2 rounded-xl bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 text-white text-sm font-extrabold disabled:opacity-50"
              >
                <Send className="w-4 h-4" />
                <span>{t.aiSend}</span>
              </button>
            </form>
          </div>
        </div>
      ) : (
        /* CAREL Boss Mini Read-Only Readiness */
        <div className="bg-white dark:bg-[#0e1b33] border border-blue-200 dark:border-blue-800 rounded-2xl p-6 space-y-5 max-w-3xl">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-extrabold text-slate-950 dark:text-white">{t.carelTitle}</h2>
            <span className="text-xs font-extrabold text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 px-3 py-1 rounded-lg">
              {t.carelNotConnectedBadge}
            </span>
          </div>

          <p className="text-sm font-medium text-slate-800 dark:text-blue-100 leading-relaxed">
            {t.carelDescription}
          </p>

          <div className="bg-blue-50 dark:bg-[#071121] border border-blue-200 dark:border-blue-800 rounded-xl p-4 space-y-2">
            <p className="text-xs font-extrabold text-slate-950 dark:text-white">
              {t.carelPlannedScopeTitle}
            </p>
            <ul className="space-y-1.5 text-xs font-medium text-slate-800 dark:text-blue-200 list-disc list-inside">
              {t.carelPlannedItems.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>

          <form
            onSubmit={handleSaveAiSettings}
            className="space-y-3 pt-2 border-t border-blue-100 dark:border-blue-900"
          >
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-blue-200 mb-1">
                {t.carelHostLabel}
              </label>
              <input
                type="text"
                value={carelHost}
                onChange={(e) => setCarelHost(e.target.value)}
                placeholder="ex: boss-mini.local (Phase 2)"
                className="w-full min-h-[44px] rounded-xl border border-blue-200 dark:border-blue-800 bg-white dark:bg-[#071121] text-slate-950 dark:text-white px-3 text-sm font-bold font-mono-tabular"
              />
            </div>
            <button
              type="submit"
              disabled={savingSettings}
              className="min-h-[44px] px-5 rounded-xl bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 text-white text-xs font-extrabold disabled:opacity-60"
            >
              {savingSettings ? t.saving : t.saveSettings}
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
