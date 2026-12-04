import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Boxes,
  Cpu,
  Edit3,
  Minus,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { getT } from '../i18n/translations';
import {
  Equipment,
  EquipmentType,
  Language,
  SparePartInventoryItem,
} from '../types/models';

interface EquipmentManagerProps {
  lang: Language;
  equipmentList: Equipment[];
  spareParts: SparePartInventoryItem[];
  allowedEmails: string[];
  onSave: (
    data: Omit<Equipment, 'id' | 'createdAt' | 'updatedAt'>,
    existingId?: string
  ) => Promise<string>;
  onDelete: (id: string) => Promise<void>;
  onSeed10Groups: () => Promise<{ addedCount: number }>;
  onSaveSparePart: (
    data: Omit<SparePartInventoryItem, 'id' | 'createdAt' | 'updatedAt'>,
    existingId?: string
  ) => Promise<string>;
  onAdjustSparePartQty: (id: string, nextQuantity: number) => Promise<void>;
  onDeleteSparePart: (id: string) => Promise<void>;
  onSeedSpareParts: () => Promise<{ addedCount: number }>;
}

const PART_CATEGORIES_AR = ['زيوت', 'غاز التبريد', 'فلاتر', 'صمامات', 'أمان وكهرباء', 'أخرى'];
const PART_CATEGORIES_FR = ['Huiles', 'Fluide frigorigène', 'Filtres', 'Vannes / Détendeurs', 'Sécurité / Élec', 'Autre'];
const PART_UNITS = ['pcs', 'L', 'kg', 'm', 'boîte'];

export const EquipmentManager: React.FC<EquipmentManagerProps> = ({
  lang,
  equipmentList,
  spareParts,
  allowedEmails,
  onSave,
  onDelete,
  onSeed10Groups,
  onSaveSparePart,
  onAdjustSparePartQty,
  onDeleteSparePart,
  onSeedSpareParts,
}) => {
  const t = getT(lang);
  const [subTab, setSubTab] = useState<'registry' | 'stock'>('registry');
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | EquipmentType>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Equipment | null>(null);
  const [seedNotice, setSeedNotice] = useState<string | null>(null);
  const [seeding, setSeeding] = useState(false);

  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [location, setLocation] = useState('');
  const [type, setType] = useState<EquipmentType>('compresseur');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  // Spare parts stock modal state
  const [partModalOpen, setPartModalOpen] = useState(false);
  const [editingPart, setEditingPart] = useState<SparePartInventoryItem | null>(null);
  const [partName, setPartName] = useState('');
  const [partCode, setPartCode] = useState('');
  const [partCategory, setPartCategory] = useState(lang === 'fr' ? 'Filtres' : 'فلاتر');
  const [partQty, setPartQty] = useState('1');
  const [partMinThreshold, setPartMinThreshold] = useState('2');
  const [partUnit, setPartUnit] = useState('pcs');
  const [partLocation, setPartLocation] = useState('');
  const [partNotes, setPartNotes] = useState('');

  const lowStockCount = useMemo(
    () => spareParts.filter((p) => p.quantity <= p.minThreshold).length,
    [spareParts]
  );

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

  const handleSeed10 = async () => {
    setSeeding(true);
    setSeedNotice(null);
    try {
      const res = await onSeed10Groups();
      setSeedNotice(
        res.addedCount > 0
          ? `${t.seed10GroupsDone} (+${res.addedCount})`
          : lang === 'fr'
          ? 'Tous les 10 Groupes à Vis sont déjà enregistrés.'
          : 'المجموعات الـ 10 مسجلة بالكامل بالفعل.'
      );
    } finally {
      setSeeding(false);
    }
  };

  const openNewPart = () => {
    setEditingPart(null);
    setPartName('');
    setPartCode('');
    setPartCategory(lang === 'fr' ? PART_CATEGORIES_FR[0] : PART_CATEGORIES_AR[0]);
    setPartQty('1');
    setPartMinThreshold('2');
    setPartUnit('pcs');
    setPartLocation(lang === 'fr' ? 'Magasin principal' : 'المخزن الرئيسي');
    setPartNotes('');
    setPartModalOpen(true);
  };

  const openEditPart = (p: SparePartInventoryItem) => {
    setEditingPart(p);
    setPartName(p.name);
    setPartCode(p.code);
    setPartCategory(p.category || (lang === 'fr' ? PART_CATEGORIES_FR[0] : PART_CATEGORIES_AR[0]));
    setPartQty(String(p.quantity));
    setPartMinThreshold(String(p.minThreshold));
    setPartUnit(p.unit || 'pcs');
    setPartLocation(p.location || '');
    setPartNotes(p.notes || '');
    setPartModalOpen(true);
  };

  const handleSavePartSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!partName.trim()) return;
    setSaving(true);
    try {
      await onSaveSparePart(
        {
          name: partName.trim().slice(0, 120),
          code: partCode.trim().slice(0, 60),
          category: partCategory.trim().slice(0, 60),
          quantity: Math.max(0, Number(partQty) || 0),
          minThreshold: Math.max(0, Number(partMinThreshold) || 0),
          unit: partUnit.trim().slice(0, 30) || 'pcs',
          location: partLocation.trim().slice(0, 120),
          notes: partNotes.trim().slice(0, 500),
          allowedEmails,
        },
        editingPart?.id
      );
      setPartModalOpen(false);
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

  const filteredParts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...spareParts]
      .filter((p) => {
        if (!q) return true;
        return (
          p.name.toLowerCase().includes(q) ||
          p.code.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const aLow = a.quantity <= a.minThreshold ? 0 : 1;
        const bLow = b.quantity <= b.minThreshold ? 0 : 1;
        return aLow - bLow;
      });
  }, [spareParts, search]);

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="grid grid-cols-2 gap-1 bg-blue-50 dark:bg-[#0e1b33] p-1 rounded-2xl border border-blue-200 dark:border-blue-800">
          <button
            type="button"
            onClick={() => setSubTab('registry')}
            className={`min-h-[42px] px-3.5 rounded-xl text-xs sm:text-sm font-extrabold flex items-center justify-center gap-1.5 transition-colors ${
              subTab === 'registry'
                ? 'bg-blue-700 dark:bg-blue-600 text-white'
                : 'text-slate-950 dark:text-blue-100 hover:bg-white dark:hover:bg-blue-950'
            }`}
          >
            <Cpu className="w-4 h-4 shrink-0" />
            <span className="truncate">
              {t.eqTabRegistry} ({equipmentList.length})
            </span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('stock')}
            className={`min-h-[42px] px-3.5 rounded-xl text-xs sm:text-sm font-extrabold flex items-center justify-center gap-1.5 transition-colors ${
              subTab === 'stock'
                ? 'bg-blue-700 dark:bg-blue-600 text-white'
                : 'text-slate-950 dark:text-blue-100 hover:bg-white dark:hover:bg-blue-950'
            }`}
          >
            <Boxes className="w-4 h-4 shrink-0" />
            <span className="truncate">{t.eqTabStock}</span>
            {lowStockCount > 0 && (
              <span className="px-1.5 py-0.5 rounded-full bg-red-600 text-white text-[10px] font-mono-tabular">
                {lowStockCount}
              </span>
            )}
          </button>
        </div>

        {subTab === 'registry' ? (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={seeding}
              onClick={handleSeed10}
              className="min-h-[44px] px-3.5 inline-flex items-center justify-center gap-1.5 rounded-xl border border-blue-300 dark:border-blue-700 bg-white dark:bg-[#0e1b33] text-blue-800 dark:text-blue-200 text-xs font-extrabold hover:bg-blue-50 disabled:opacity-60"
            >
              <Sparkles className="w-4 h-4 shrink-0" />
              <span>{t.seed10GroupsBtn}</span>
            </button>
            <button
              type="button"
              onClick={openNew}
              className="min-h-[44px] px-4 inline-flex items-center justify-center gap-2 rounded-xl bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-xs sm:text-sm font-extrabold"
            >
              <Plus className="w-4 h-4" />
              <span>{t.equipmentAdd}</span>
            </button>
          </div>
        ) : (
          <div className="flex flex-wrap gap-2">
            {spareParts.length === 0 && (
              <button
                type="button"
                onClick={() => void onSeedSpareParts()}
                className="min-h-[44px] px-3.5 inline-flex items-center justify-center gap-1.5 rounded-xl border border-blue-300 dark:border-blue-700 bg-white dark:bg-[#0e1b33] text-blue-800 dark:text-blue-200 text-xs font-extrabold hover:bg-blue-50"
              >
                <Sparkles className="w-4 h-4 shrink-0" />
                <span>{t.stockSeedBtn}</span>
              </button>
            )}
            <button
              type="button"
              onClick={openNewPart}
              className="min-h-[44px] px-4 inline-flex items-center justify-center gap-2 rounded-xl bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-xs sm:text-sm font-extrabold"
            >
              <Plus className="w-4 h-4" />
              <span>{t.stockAddBtn}</span>
            </button>
          </div>
        )}
      </div>

      {seedNotice && (
        <div className="p-3 rounded-xl bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 text-xs font-extrabold text-blue-800 dark:text-blue-200">
          {seedNotice}
        </div>
      )}

      {/* Search Bar */}
      <div className={`grid grid-cols-1 ${subTab === 'registry' ? 'sm:grid-cols-3' : ''} gap-3`}>
        <div className={`${subTab === 'registry' ? 'sm:col-span-2' : ''} relative`}>
          <Search className="w-4 h-4 text-blue-700 dark:text-blue-300 absolute top-3.5 start-3.5" />
          <input
            type="text"
            placeholder={t.searchPlaceholder}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full min-h-[46px] rounded-xl border border-blue-200 dark:border-blue-800 bg-white dark:bg-[#0e1b33] text-slate-950 dark:text-white ps-10 pe-4 text-sm font-semibold"
          />
        </div>
        {subTab === 'registry' && (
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
        )}
      </div>

      {/* TAB 1: Equipment Registry */}
      {subTab === 'registry' && (
        <>
          {filtered.length === 0 ? (
            <div className="p-8 rounded-2xl bg-white dark:bg-[#0e1b33] border border-blue-200 dark:border-blue-800 text-center space-y-3">
              <p className="text-base font-bold text-slate-800 dark:text-blue-100">{t.noEquipmentYet}</p>
              <div className="flex flex-wrap justify-center gap-2">
                <button
                  type="button"
                  onClick={handleSeed10}
                  className="min-h-[46px] px-5 rounded-xl border border-blue-300 dark:border-blue-700 bg-blue-50 dark:bg-[#071121] text-blue-800 dark:text-blue-200 text-sm font-extrabold"
                >
                  {t.seed10GroupsBtn}
                </button>
                <button
                  type="button"
                  onClick={openNew}
                  className="min-h-[46px] px-5 rounded-xl bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 text-white text-sm font-extrabold"
                >
                  {t.addFirstEquipment}
                </button>
              </div>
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
        </>
      )}

      {/* TAB 2: Spare Parts & Fluids Stock */}
      {subTab === 'stock' && (
        <>
          {filteredParts.length === 0 ? (
            <div className="p-8 rounded-2xl bg-white dark:bg-[#0e1b33] border border-blue-200 dark:border-blue-800 text-center space-y-3">
              <p className="text-base font-bold text-slate-800 dark:text-blue-100">
                {lang === 'fr' ? 'Aucune pièce en stock.' : 'لا توجد قطع مسجلة في المخزون بعد.'}
              </p>
              <button
                type="button"
                onClick={() => void onSeedSpareParts()}
                className="min-h-[46px] px-5 rounded-xl bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 text-white text-sm font-extrabold"
              >
                {t.stockSeedBtn}
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {filteredParts.map((part) => {
                const isLow = part.quantity <= part.minThreshold;
                return (
                  <div
                    key={part.id}
                    className={`bg-white dark:bg-[#0e1b33] rounded-2xl p-4 space-y-3 border ${
                      isLow
                        ? 'border-red-400 dark:border-red-700'
                        : 'border-blue-200 dark:border-blue-800'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="text-base font-extrabold text-slate-950 dark:text-white truncate">
                          {part.name}
                        </h3>
                        <p className="text-xs font-mono-tabular font-bold text-blue-700 dark:text-blue-300">
                          {part.code || '-'} · {part.category} · {part.location || '-'}
                        </p>
                      </div>
                      {isLow && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-red-600 text-white text-[10px] font-extrabold shrink-0">
                          <AlertTriangle className="w-3 h-3" />
                          <span>{t.stockLowBadge}</span>
                        </span>
                      )}
                    </div>

                    <div className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-blue-50/70 dark:bg-[#071121] border border-blue-100 dark:border-blue-900">
                      <div>
                        <p className="text-lg font-extrabold font-mono-tabular text-slate-950 dark:text-white">
                          {part.quantity}{' '}
                          <span className="text-xs font-bold text-blue-700 dark:text-blue-300">
                            {part.unit}
                          </span>
                        </p>
                        <p className="text-[11px] font-bold text-slate-600 dark:text-blue-200 font-mono-tabular">
                          {t.stockThresholdLabel}: {part.minThreshold} {part.unit}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void onAdjustSparePartQty(part.id, Math.max(0, part.quantity - 1))}
                          className="w-9 h-9 rounded-lg border border-blue-200 dark:border-blue-700 bg-white dark:bg-[#0e1b33] flex items-center justify-center text-slate-950 dark:text-white hover:bg-blue-100"
                        >
                          <Minus className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void onAdjustSparePartQty(part.id, part.quantity + 1)}
                          className="w-9 h-9 rounded-lg bg-blue-700 text-white flex items-center justify-center hover:bg-blue-800"
                        >
                          <Plus className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {part.notes && (
                      <p className="text-xs font-medium text-slate-700 dark:text-slate-200">{part.notes}</p>
                    )}

                    <div className="flex items-center gap-2 pt-2 border-t border-blue-100 dark:border-blue-900">
                      <button
                        type="button"
                        onClick={() => openEditPart(part)}
                        className="flex-1 min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-blue-200 dark:border-blue-700 bg-white dark:bg-[#071121] text-xs font-extrabold text-slate-950 dark:text-white"
                      >
                        <Edit3 className="w-3.5 h-3.5 text-blue-700 dark:text-blue-300" />
                        <span>{t.edit}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void onDeleteSparePart(part.id)}
                        className="min-h-[40px] px-3 inline-flex items-center justify-center rounded-xl border border-red-200 dark:border-red-800 text-xs font-bold text-red-600 dark:text-red-400"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* Equipment Add/Edit Modal */}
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

      {/* Spare Part Add/Edit Modal */}
      {partModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4">
          <div className="bg-white dark:bg-[#0e1b33] w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl border border-blue-200 dark:border-blue-800 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-extrabold text-slate-950 dark:text-white">
                {editingPart ? t.edit : t.stockAddBtn}
              </h2>
              <button
                type="button"
                onClick={() => setPartModalOpen(false)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-700 dark:text-blue-200 hover:bg-blue-50 dark:hover:bg-blue-950"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSavePartSubmit} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-blue-200 mb-1">
                  {t.partName} *
                </label>
                <input
                  type="text"
                  required
                  value={partName}
                  onChange={(e) => setPartName(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-blue-200 dark:border-blue-800 bg-white dark:bg-[#071121] text-slate-950 dark:text-white px-3 text-sm font-bold"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-blue-200 mb-1">
                    {t.fieldEquipmentCode}
                  </label>
                  <input
                    type="text"
                    value={partCode}
                    onChange={(e) => setPartCode(e.target.value)}
                    className="w-full min-h-[44px] rounded-xl border border-blue-200 dark:border-blue-800 bg-white dark:bg-[#071121] text-slate-950 dark:text-white px-3 text-sm font-bold font-mono-tabular"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-blue-200 mb-1">
                    {t.stockCategoryLabel}
                  </label>
                  <select
                    value={partCategory}
                    onChange={(e) => setPartCategory(e.target.value)}
                    className="w-full min-h-[44px] rounded-xl border border-blue-200 dark:border-blue-800 bg-white dark:bg-[#071121] text-slate-950 dark:text-white px-3 text-sm font-bold"
                  >
                    {(lang === 'fr' ? PART_CATEGORIES_FR : PART_CATEGORIES_AR).map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-blue-200 mb-1">
                    {t.partQty}
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.5"
                    value={partQty}
                    onChange={(e) => setPartQty(e.target.value)}
                    className="w-full min-h-[44px] rounded-xl border border-blue-200 dark:border-blue-800 bg-white dark:bg-[#071121] text-slate-950 dark:text-white px-2.5 text-sm font-bold font-mono-tabular"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-blue-200 mb-1">
                    {t.stockThresholdLabel}
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.5"
                    value={partMinThreshold}
                    onChange={(e) => setPartMinThreshold(e.target.value)}
                    className="w-full min-h-[44px] rounded-xl border border-blue-200 dark:border-blue-800 bg-white dark:bg-[#071121] text-slate-950 dark:text-white px-2.5 text-sm font-bold font-mono-tabular"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-blue-200 mb-1">
                    {t.partUnit}
                  </label>
                  <select
                    value={partUnit}
                    onChange={(e) => setPartUnit(e.target.value)}
                    className="w-full min-h-[44px] rounded-xl border border-blue-200 dark:border-blue-800 bg-white dark:bg-[#071121] text-slate-950 dark:text-white px-2 text-sm font-bold"
                  >
                    {PART_UNITS.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-blue-200 mb-1">
                  {t.fieldLocation}
                </label>
                <input
                  type="text"
                  value={partLocation}
                  onChange={(e) => setPartLocation(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-blue-200 dark:border-blue-800 bg-white dark:bg-[#071121] text-slate-950 dark:text-white px-3 text-sm font-bold"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-blue-200 mb-1">
                  {t.equipmentNotes}
                </label>
                <textarea
                  rows={2}
                  value={partNotes}
                  onChange={(e) => setPartNotes(e.target.value)}
                  className="w-full rounded-xl border border-blue-200 dark:border-blue-800 bg-white dark:bg-[#071121] text-slate-950 dark:text-white p-3 text-sm font-medium"
                />
              </div>
              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPartModalOpen(false)}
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
