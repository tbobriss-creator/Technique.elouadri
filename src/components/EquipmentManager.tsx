import React, { useMemo, useState } from 'react';
import { Edit3, Plus, Search, Trash2, X } from 'lucide-react';
import { getT } from '../i18n/translations';
import { Equipment, EquipmentType, Language } from '../types/models';

interface EquipmentManagerProps {
  lang: Language;
  equipmentList: Equipment[];
  allowedEmails: string[];
  onSave: (
    data: Omit<Equipment, 'id' | 'createdAt' | 'updatedAt'>,
    existingId?: string
  ) => Promise<string>;
  onDelete: (id: string) => Promise<void>;
}

export const EquipmentManager: React.FC<EquipmentManagerProps> = ({
  lang,
  equipmentList,
  allowedEmails,
  onSave,
  onDelete,
}) => {
  const t = getT(lang);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | EquipmentType>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Equipment | null>(null);

  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [location, setLocation] = useState('');
  const [type, setType] = useState<EquipmentType>('compresseur');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const openNew = () => {
    setEditing(null);
    setName('');
    setCode('');
    setLocation('');
    setType('compresseur');
    setNotes('');
    setModalOpen(true);
  };

  const openEdit = (eq: Equipment) => {
    setEditing(eq);
    setName(eq.name);
    setCode(eq.code);
    setLocation(eq.location);
    setType(eq.type);
    setNotes(eq.notes || '');
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !code.trim() || !location.trim()) return;
    setSaving(true);
    try {
      await onSave(
        {
          name: name.trim().slice(0, 120),
          code: code.trim().slice(0, 60),
          location: location.trim().slice(0, 120),
          type,
          notes: notes.trim().slice(0, 500),
          allowedEmails,
        },
        editing?.id
      );
      setModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return equipmentList.filter((eq) => {
      if (typeFilter !== 'all' && eq.type !== typeFilter) return false;
      if (!q) return true;
      return (
        eq.name.toLowerCase().includes(q) ||
        eq.code.toLowerCase().includes(q) ||
        eq.location.toLowerCase().includes(q)
      );
    });
  }, [equipmentList, search, typeFilter]);

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <h1 className="text-xl sm:text-2xl font-extrabold text-slate-950 dark:text-white">
          {t.shortcutEquipment}
        </h1>
        <button
          type="button"
          onClick={openNew}
          className="min-h-[48px] px-5 inline-flex items-center justify-center gap-2 rounded-xl bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-sm font-extrabold"
        >
          <Plus className="w-5 h-5" />
          <span>{t.equipmentAdd}</span>
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="sm:col-span-2 relative">
          <Search className="w-4 h-4 text-blue-700 dark:text-blue-300 absolute top-3.5 start-3.5" />
          <input
            type="text"
            placeholder={t.searchPlaceholder}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full min-h-[46px] rounded-xl border border-blue-200 dark:border-blue-800 bg-white dark:bg-[#0e1b33] text-slate-950 dark:text-white ps-10 pe-4 text-sm font-semibold"
          />
        </div>
        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value as 'all' | EquipmentType)}
          className="min-h-[46px] rounded-xl border border-blue-200 dark:border-blue-800 bg-white dark:bg-[#0e1b33] text-slate-950 dark:text-white px-3 text-sm font-bold"
        >
          <option value="all">{t.filterAll}</option>
          {(Object.keys(t.equipmentTypes) as EquipmentType[]).map((key) => (
            <option key={key} value={key}>
              {t.equipmentTypes[key]}
            </option>
          ))}
        </select>
      </div>

      {filtered.length === 0 ? (
        <div className="p-8 rounded-2xl bg-white dark:bg-[#0e1b33] border border-blue-200 dark:border-blue-800 text-center space-y-3">
          <p className="text-base font-bold text-slate-800 dark:text-blue-100">{t.noEquipmentYet}</p>
          <button
            type="button"
            onClick={openNew}
            className="min-h-[46px] px-5 rounded-xl bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 text-white text-sm font-extrabold"
          >
            {t.addFirstEquipment}
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {filtered.map((eq) => (
            <div
              key={eq.id}
              className="bg-white dark:bg-[#0e1b33] border border-blue-200 dark:border-blue-800 rounded-2xl p-4 space-y-2.5"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="text-base font-extrabold text-slate-950 dark:text-white truncate">
                    {eq.name}
                  </h3>
                  <p className="text-xs font-mono-tabular font-bold text-blue-700 dark:text-blue-300">
                    {eq.code} · {eq.location}
                  </p>
                </div>
                <span className="text-xs font-extrabold text-blue-700 dark:text-blue-300 shrink-0">
                  {t.equipmentTypes[eq.type]}
                </span>
              </div>
              {eq.notes && (
                <p className="text-xs font-medium text-slate-700 dark:text-slate-200">{eq.notes}</p>
              )}
              <div className="flex items-center gap-2 pt-2 border-t border-blue-100 dark:border-blue-900">
                <button
                  type="button"
                  onClick={() => openEdit(eq)}
                  className="flex-1 min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-blue-200 dark:border-blue-700 bg-white dark:bg-[#071121] text-xs font-extrabold text-slate-950 dark:text-white hover:bg-blue-50 dark:hover:bg-blue-950"
                >
                  <Edit3 className="w-3.5 h-3.5 text-blue-700 dark:text-blue-300" />
                  <span>{t.edit}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onDelete(eq.id)}
                  className="min-h-[42px] px-3 inline-flex items-center justify-center rounded-xl border border-red-200 dark:border-red-800 text-xs font-bold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4">
          <div className="bg-white dark:bg-[#0e1b33] w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl border border-blue-200 dark:border-blue-800 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-extrabold text-slate-950 dark:text-white">
                {editing ? t.equipmentEdit : t.equipmentAdd}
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
                  {t.fieldEquipmentName} *
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-blue-200 dark:border-blue-800 bg-white dark:bg-[#071121] text-slate-950 dark:text-white px-3 text-sm font-bold"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-blue-200 mb-1">
                    {t.fieldEquipmentCode} *
                  </label>
                  <input
                    type="text"
                    required
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    className="w-full min-h-[44px] rounded-xl border border-blue-200 dark:border-blue-800 bg-white dark:bg-[#071121] text-slate-950 dark:text-white px-3 text-sm font-bold font-mono-tabular"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-blue-200 mb-1">
                    {t.fieldEquipmentType} *
                  </label>
                  <select
                    value={type}
                    onChange={(e) => setType(e.target.value as EquipmentType)}
                    className="w-full min-h-[44px] rounded-xl border border-blue-200 dark:border-blue-800 bg-white dark:bg-[#071121] text-slate-950 dark:text-white px-3 text-sm font-bold"
                  >
                    {(Object.keys(t.equipmentTypes) as EquipmentType[]).map((key) => (
                      <option key={key} value={key}>
                        {t.equipmentTypes[key]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-blue-200 mb-1">
                  {t.fieldLocation} *
                </label>
                <input
                  type="text"
                  required
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-blue-200 dark:border-blue-800 bg-white dark:bg-[#071121] text-slate-950 dark:text-white px-3 text-sm font-bold"
                />
                <div className="flex flex-wrap gap-1 mt-1.5">
                  {[1, 2, 3, 4, 5].flatMap((ch) =>
                    [1, 2].map((gr) => (
                      <button
                        key={`ch${ch}_g${gr}`}
                        type="button"
                        onClick={() => {
                          setLocation(`Chambre ${ch} — Groupe à Vis ${gr}`);
                          if (!code.trim()) setCode(`CH${ch}-GV${gr}`);
                          if (!name.trim()) setName(`Groupe à Vis RIN 1x1250S EL — Ch${ch}.${gr}`);
                        }}
                        className="px-2 py-1 rounded-lg border border-blue-200 dark:border-blue-800 bg-blue-50/70 dark:bg-[#071121] text-[10px] font-bold text-slate-900 dark:text-blue-100 hover:bg-blue-100 dark:hover:bg-blue-950"
                      >
                        Ch{ch} · G{gr}
                      </button>
                    ))
                  )}
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-blue-200 mb-1">
                  {t.equipmentNotes}
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full rounded-xl border border-blue-200 dark:border-blue-800 bg-white dark:bg-[#071121] text-slate-950 dark:text-white p-3 text-sm font-medium"
                />
              </div>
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
