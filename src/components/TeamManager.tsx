import React, { useState } from 'react';
import { ArrowRightLeft, Edit3, ShieldCheck, Trash2, UserPlus, X } from 'lucide-react';
import { getT } from '../i18n/translations';
import { Language, TeamAccount } from '../types/models';

interface TeamManagerProps {
  lang: Language;
  currentManagerEmail: string;
  accounts: TeamAccount[];
  onSaveMember: (
    member: Omit<TeamAccount, 'id' | 'createdAt' | 'updatedAt' | 'managerEmail'>,
    existingId?: string
  ) => Promise<string>;
  onDeleteMember: (id: string) => Promise<void>;
  onTransferManager: (newEmail: string, newName?: string) => Promise<void>;
}

export const TeamManager: React.FC<TeamManagerProps> = ({
  lang,
  currentManagerEmail,
  accounts,
  onSaveMember,
  onDeleteMember,
  onTransferManager,
}) => {
  const t = getT(lang);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<TeamAccount | null>(null);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [specialty, setSpecialty] = useState('');
  const [active, setActive] = useState(true);
  const [saving, setSaving] = useState(false);

  const [transferOpen, setTransferOpen] = useState(false);
  const [newManagerEmail, setNewManagerEmail] = useState('');
  const [newManagerName, setNewManagerName] = useState('');
  const [transferring, setTransferring] = useState(false);
  const [transferError, setTransferError] = useState<string | null>(null);

  const workerAccounts = accounts.filter((a) => a.role === 'worker');
  const managerAccount = accounts.find((a) => a.role === 'manager');

  const openAddWorker = () => {
    setEditing(null);
    setName('');
    setEmail('');
    setPhone('');
    setSpecialty('');
    setActive(true);
    setModalOpen(true);
  };

  const openEditWorker = (acc: TeamAccount) => {
    setEditing(acc);
    setName(acc.name);
    setEmail(acc.email);
    setPhone(acc.phone);
    setSpecialty(acc.specialty);
    setActive(acc.active);
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !email.trim()) return;
    setSaving(true);
    try {
      await onSaveMember(
        {
          name: name.trim(),
          email: email.trim().toLowerCase(),
          phone: phone.trim(),
          specialty: specialty.trim(),
          role: editing?.role || 'worker',
          active,
          uid: editing?.uid || '',
        },
        editing?.id
      );
      setModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const handleTransferSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setTransferError(null);
    const cleaned = newManagerEmail.trim().toLowerCase();
    if (!cleaned || !cleaned.includes('@') || cleaned === currentManagerEmail) {
      setTransferError(
        lang === 'fr'
          ? 'Veuillez saisir une nouvelle adresse Gmail valide.'
          : 'يرجى إدخال بريد Gmail جديد وصحيح مختلف عن البريد الحالي.'
      );
      return;
    }
    setTransferring(true);
    try {
      await onTransferManager(cleaned, newManagerName.trim() || undefined);
    } catch (err) {
      setTransferError(err instanceof Error ? err.message : 'Transfer failed');
      setTransferring(false);
    }
  };

  const emptySlotsCount = Math.max(0, 4 - workerAccounts.length);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-950 dark:text-white">
            {t.teamTitle}
          </h1>
          <p className="text-xs sm:text-sm font-medium text-slate-700 dark:text-blue-200 mt-0.5">
            {t.teamSubtitle}
          </p>
        </div>
        <button
          type="button"
          onClick={openAddWorker}
          className="min-h-[48px] px-5 inline-flex items-center justify-center gap-2 rounded-xl bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-sm font-extrabold shrink-0"
        >
          <UserPlus className="w-5 h-5" />
          <span>{t.addWorker}</span>
        </button>
      </div>

      {/* Manager Account */}
      <div className="bg-white dark:bg-[#0e1b33] border border-blue-200 dark:border-blue-800 rounded-2xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-blue-700 dark:bg-blue-600 text-white flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-base font-extrabold text-slate-950 dark:text-white truncate">
                {managerAccount?.name || t.roleManager} ·{' '}
                <span className="text-blue-700 dark:text-blue-300">{t.roleManager}</span>
              </p>
              <p className="text-xs font-mono-tabular font-bold text-slate-700 dark:text-blue-200 truncate">
                {currentManagerEmail}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setTransferOpen((v) => !v)}
            className="min-h-[42px] px-3.5 inline-flex items-center gap-2 rounded-xl border border-blue-300 dark:border-blue-700 bg-white dark:bg-[#071121] text-xs font-extrabold text-slate-950 dark:text-white hover:bg-blue-50 dark:hover:bg-blue-950"
          >
            <ArrowRightLeft className="w-4 h-4 text-blue-700 dark:text-blue-300" />
            <span>{t.transferManagerTitle}</span>
          </button>
        </div>

        {transferOpen && (
          <form
            onSubmit={handleTransferSubmit}
            className="pt-3 border-t border-blue-100 dark:border-blue-900 space-y-3"
          >
            <p className="text-xs font-medium text-slate-700 dark:text-blue-200">
              {t.transferManagerDesc}
            </p>
            {transferError && (
              <div className="p-2.5 rounded-xl bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800 text-xs font-bold text-red-700 dark:text-red-300">
                {transferError}
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-blue-200 mb-1">
                  {t.newManagerEmailLabel} *
                </label>
                <input
                  type="email"
                  required
                  value={newManagerEmail}
                  onChange={(e) => setNewManagerEmail(e.target.value)}
                  placeholder="mon.gmail.personnel@gmail.com"
                  className="w-full min-h-[44px] rounded-xl border border-blue-200 dark:border-blue-800 bg-white dark:bg-[#071121] text-slate-950 dark:text-white px-3 text-sm font-bold font-mono-tabular"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-blue-200 mb-1">
                  {t.fieldFullName}
                </label>
                <input
                  type="text"
                  value={newManagerName}
                  onChange={(e) => setNewManagerName(e.target.value)}
                  placeholder={managerAccount?.name || t.roleManager}
                  className="w-full min-h-[44px] rounded-xl border border-blue-200 dark:border-blue-800 bg-white dark:bg-[#071121] text-slate-950 dark:text-white px-3 text-sm font-bold"
                />
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="submit"
                disabled={transferring}
                className="min-h-[44px] px-4 rounded-xl bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 text-white text-xs font-extrabold disabled:opacity-60"
              >
                {transferring ? t.saving : t.transferManagerBtn}
              </button>
              <button
                type="button"
                onClick={() => setTransferOpen(false)}
                className="min-h-[44px] px-4 rounded-xl border border-blue-200 dark:border-blue-800 bg-white dark:bg-[#071121] text-slate-950 dark:text-white text-xs font-bold"
              >
                {t.cancel}
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Worker Accounts */}
      <div className="space-y-3">
        <h2 className="text-sm font-extrabold text-slate-900 dark:text-blue-100">
          {t.workerSlotPrompt} ({workerAccounts.length}/4+)
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {workerAccounts.map((w) => (
            <div
              key={w.id}
              className="bg-white dark:bg-[#0e1b33] border border-blue-200 dark:border-blue-800 rounded-2xl p-4 space-y-2"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="text-base font-extrabold text-slate-950 dark:text-white truncate">
                    {w.name}
                  </h3>
                  <p className="text-xs font-mono-tabular font-bold text-blue-700 dark:text-blue-300 truncate">
                    {w.email}
                  </p>
                  {w.phone && (
                    <p className="text-xs font-mono-tabular font-semibold text-slate-700 dark:text-blue-200">
                      {w.phone}
                    </p>
                  )}
                </div>
                <span
                  className={`text-xs font-extrabold ${
                    w.active
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {w.active ? t.activeLabel : t.inactiveLabel}
                </span>
              </div>
              {w.specialty && (
                <p className="text-xs font-medium text-slate-700 dark:text-slate-200">
                  {w.specialty}
                </p>
              )}
              <div className="flex items-center gap-2 pt-2 border-t border-blue-100 dark:border-blue-900">
                <button
                  type="button"
                  onClick={() => openEditWorker(w)}
                  className="flex-1 min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-blue-200 dark:border-blue-700 bg-white dark:bg-[#071121] text-xs font-extrabold text-slate-950 dark:text-white hover:bg-blue-50 dark:hover:bg-blue-950"
                >
                  <Edit3 className="w-3.5 h-3.5 text-blue-700 dark:text-blue-300" />
                  <span>{t.edit}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteMember(w.id)}
                  className="min-h-[42px] px-3 inline-flex items-center justify-center rounded-xl border border-red-200 dark:border-red-800 text-xs font-bold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}

          {Array.from({ length: emptySlotsCount }).map((_, idx) => (
            <button
              key={`empty-${idx}`}
              type="button"
              onClick={openAddWorker}
              className="min-h-[116px] rounded-2xl border border-dashed border-blue-300 dark:border-blue-700 bg-blue-50/40 dark:bg-[#0e1b33]/70 hover:bg-blue-50 dark:hover:bg-blue-950/60 flex flex-col items-center justify-center gap-1.5 text-blue-700 dark:text-blue-300 transition-colors p-4"
            >
              <UserPlus className="w-5 h-5" />
              <span className="text-xs font-extrabold">{t.addWorker}</span>
            </button>
          ))}
        </div>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4">
          <div className="bg-white dark:bg-[#0e1b33] w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl border border-blue-200 dark:border-blue-800 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-extrabold text-slate-950 dark:text-white">
                {editing ? t.edit : t.addWorker}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-700 dark:text-blue-200 hover:bg-blue-50 dark:hover:bg-blue-950"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-blue-200 mb-1">
                  {t.fieldFullName} *
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-blue-200 dark:border-blue-800 bg-white dark:bg-[#071121] text-slate-950 dark:text-white px-3 text-sm font-bold"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-blue-200 mb-1">
                  {t.fieldGoogleEmail} *
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="technician@gmail.com"
                  className="w-full min-h-[44px] rounded-xl border border-blue-200 dark:border-blue-800 bg-white dark:bg-[#071121] text-slate-950 dark:text-white px-3 text-sm font-bold font-mono-tabular"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-blue-200 mb-1">
                  {t.fieldPhone}
                </label>
                <input
                  type="text"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-blue-200 dark:border-blue-800 bg-white dark:bg-[#071121] text-slate-950 dark:text-white px-3 text-sm font-bold font-mono-tabular"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-blue-200 mb-1">
                  {t.fieldSpecialty}
                </label>
                <input
                  type="text"
                  value={specialty}
                  onChange={(e) => setSpecialty(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-blue-200 dark:border-blue-800 bg-white dark:bg-[#071121] text-slate-950 dark:text-white px-3 text-sm font-bold"
                />
              </div>
              <label className="min-h-[44px] flex items-center gap-2.5 text-sm font-bold text-slate-950 dark:text-white cursor-pointer">
                <input
                  type="checkbox"
                  checked={active}
                  onChange={(e) => setActive(e.target.checked)}
                  className="w-4 h-4 accent-blue-700"
                />
                <span>{t.activeLabel}</span>
              </label>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="flex-1 min-h-[48px] rounded-xl border border-blue-200 dark:border-blue-800 bg-white dark:bg-[#071121] text-slate-950 dark:text-white text-sm font-bold"
                >
                  {t.cancel}
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="flex-1 min-h-[48px] rounded-xl bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 text-white text-sm font-extrabold disabled:opacity-60"
                >
                  {saving ? t.saving : t.saveSettings}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
