import React, { useEffect, useMemo, useState } from 'react';
import {
  CalendarClock,
  CheckCircle2,
  CheckSquare,
  MessageCircle,
  Plus,
  Sparkles,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import { getT } from '../i18n/translations';
import {
  CircuitComponentRef,
  Equipment,
  Language,
  PreventiveFrequency,
  PreventivePlan,
  PriorityLevel,
  TaskItem,
  TeamAccount,
  TeamRosterMember,
} from '../types/models';
import { buildWhatsAppShareUrl } from '../utils/notifications';
import { isCompressorIssue, sortByOperationalPriority } from '../utils/priority';
import { ComponentDispatchPayload } from './CoolingSystemDiagram';
import { PriorityLabel, StatusLabel } from './StatusBadge';

interface TasksManagerProps {
  lang: Language;
  currentUid: string;
  currentUserName: string;
  allowedEmails: string[];
  tasks: TaskItem[];
  preventivePlans: PreventivePlan[];
  equipmentList: Equipment[];
  rosterList: TeamRosterMember[];
  teamAccounts?: TeamAccount[];
  prefillFromCircuit?: ComponentDispatchPayload | null;
  onClearPrefill?: () => void;
  onSaveTask: (
    data: Omit<TaskItem, 'id' | 'createdAt' | 'updatedAt'>,
    existingId?: string
  ) => Promise<string>;
  onUpdateStatus: (id: string, status: TaskItem['status']) => Promise<void>;
  onDeleteTask: (id: string) => Promise<void>;
  onSavePreventivePlan: (
    data: Omit<PreventivePlan, 'id' | 'createdAt' | 'updatedAt'>,
    existingId?: string
  ) => Promise<string>;
  onUpdatePreventiveProgress: (
    id: string,
    updates: Pick<PreventivePlan, 'currentHours' | 'lastDoneDate' | 'nextDueDate' | 'nextDueHours'>
  ) => Promise<void>;
  onDeletePreventivePlan: (id: string) => Promise<void>;
  onSeedPreventivePlans: () => Promise<{ addedCount: number }>;
}

export const TasksManager: React.FC<TasksManagerProps> = ({
  lang,
  currentUid,
  currentUserName,
  allowedEmails,
  tasks,
  preventivePlans,
  equipmentList,
  rosterList,
  teamAccounts = [],
  prefillFromCircuit,
  onClearPrefill,
  onSaveTask,
  onUpdateStatus,
  onDeleteTask,
  onSavePreventivePlan,
  onUpdatePreventiveProgress,
  onDeletePreventivePlan,
  onSeedPreventivePlans,
}) => {
  const t = getT(lang);
  const [subTab, setSubTab] = useState<'tasks' | 'preventive'>('tasks');
  const [modalOpen, setModalOpen] = useState(false);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [equipmentId, setEquipmentId] = useState('');
  const [customLocation, setCustomLocation] = useState('');
  const [customEqName, setCustomEqName] = useState('');
  const [customEqType, setCustomEqType] = useState('compresseur');
  const [pendingCircuitRef, setPendingCircuitRef] = useState<CircuitComponentRef | undefined>(undefined);
  const [assignedMemberId, setAssignedMemberId] = useState('');
  const [priority, setPriority] = useState<PriorityLevel>('normal');
  const [dueDate, setDueDate] = useState(new Date().toISOString().slice(0, 10));
  const [saving, setSaving] = useState(false);

  // Preventive plan modal
  const [pmModalOpen, setPmModalOpen] = useState(false);
  const [pmTitle, setPmTitle] = useState('');
  const [pmEqCode, setPmEqCode] = useState('CH1-GV1');
  const [pmLocation, setPmLocation] = useState('Chambre 1 — Groupe à Vis 1');
  const [pmFreq, setPmFreq] = useState<PreventiveFrequency>('monthly');
  const [pmIntervalDays, setPmIntervalDays] = useState('30');
  const [pmIntervalHours, setPmIntervalHours] = useState('500');
  const [pmCurrentHours, setPmCurrentHours] = useState('0');
  const [pmChecklist, setPmChecklist] = useState('');

  const activeWorkers = rosterList.filter((r) => r.active);
  const sortedTasks = useMemo(() => sortByOperationalPriority(tasks), [tasks]);

  const todayIso = new Date().toISOString().slice(0, 10);
  const overduePlansCount = useMemo(
    () =>
      preventivePlans.filter(
        (p) => p.active && (p.nextDueDate <= todayIso || p.currentHours >= p.nextDueHours)
      ).length,
    [preventivePlans, todayIso]
  );

  // Open prefilled Task modal when dispatched from CoolingSystemDiagram
  useEffect(() => {
    if (!prefillFromCircuit) return;
    setSubTab('tasks');
    setTitle(prefillFromCircuit.problem.slice(0, 160));
    setDescription(`${prefillFromCircuit.equipmentName} — ${prefillFromCircuit.location}`);
    const matchEq = equipmentList.find(
      (e) => e.code.toUpperCase() === prefillFromCircuit.equipmentCode.toUpperCase()
    );
    setEquipmentId(matchEq?.id || '');
    setCustomEqName(prefillFromCircuit.equipmentName);
    setCustomEqType(prefillFromCircuit.equipmentType);
    setCustomLocation(prefillFromCircuit.location);
    setPendingCircuitRef(prefillFromCircuit.circuitRef);
    setPriority(prefillFromCircuit.priority);
    setAssignedMemberId(activeWorkers[0]?.id || '');
    setModalOpen(true);
    onClearPrefill?.();
  }, [prefillFromCircuit]);

  const getWorkerPhone = (memberId: string, memberName: string): string => {
    const byId = teamAccounts.find((a) => a.id === memberId);
    if (byId?.phone) return byId.phone;
    const byName = teamAccounts.find(
      (a) => a.name.trim().toLowerCase() === memberName.trim().toLowerCase()
    );
    return byName?.phone || '';
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const assigned = activeWorkers.find((w) => w.id === assignedMemberId) || activeWorkers[0];
    if (!title.trim() || !assigned) return;

    const eq = equipmentList.find((item) => item.id === equipmentId);
    const effectiveEqName = eq?.name || customEqName;
    const effectiveEqType = eq?.type || customEqType || 'autre';
    const effectiveLocation = eq?.location || customLocation;

    const effectivePriority: PriorityLevel =
      eq && isCompressorIssue(eq.type, title) ? 'critical_compressor' : priority;

    setSaving(true);
    try {
      await onSaveTask({
        title: title.trim().slice(0, 160),
        description: description.trim().slice(0, 2000),
        equipmentId: eq?.id || '',
        equipmentName: effectiveEqName.slice(0, 120),
        equipmentType: effectiveEqType,
        location: effectiveLocation.slice(0, 120),
        assignedMemberId: assigned.id,
        assignedMemberName: assigned.name,
        priority: effectivePriority,
        status: 'new',
        dueDate,
        ...(pendingCircuitRef ? { circuitRef: pendingCircuitRef } : {}),
        createdByUid: currentUid,
        createdByName: currentUserName,
        allowedEmails,
      });
      setTitle('');
      setDescription('');
      setEquipmentId('');
      setCustomEqName('');
      setCustomLocation('');
      setPendingCircuitRef(undefined);
      setModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const handleCreatePmSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pmTitle.trim()) return;
    setSaving(true);
    try {
      const days = Math.max(1, Number(pmIntervalDays) || 30);
      const hrsInt = Math.max(50, Number(pmIntervalHours) || 500);
      const curHrs = Math.max(0, Number(pmCurrentHours) || 0);
      const nextDate = new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
      await onSavePreventivePlan({
        title: pmTitle.trim().slice(0, 160),
        equipmentCode: pmEqCode.trim().slice(0, 60),
        location: pmLocation.trim().slice(0, 120),
        frequency: pmFreq,
        intervalDays: days,
        intervalHours: hrsInt,
        currentHours: curHrs,
        nextDueHours: curHrs + hrsInt,
        lastDoneDate: todayIso,
        nextDueDate: nextDate,
        checklist: pmChecklist.trim().slice(0, 1000),
        active: true,
        allowedEmails,
      });
      setPmTitle('');
      setPmChecklist('');
      setPmModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const handleMarkPlanDone = async (plan: PreventivePlan) => {
    const days = Math.max(1, plan.intervalDays || 30);
    const nextDate = new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const nextHours = plan.currentHours + Math.max(50, plan.intervalHours || 500);
    await onUpdatePreventiveProgress(plan.id, {
      currentHours: plan.currentHours,
      lastDoneDate: todayIso,
      nextDueDate: nextDate,
      nextDueHours: nextHours,
    });
  };

  const handleConvertPlanToTask = (plan: PreventivePlan) => {
    setSubTab('tasks');
    setTitle(`${plan.title} (${plan.equipmentCode})`);
    setDescription(plan.checklist || plan.location);
    const matchEq = equipmentList.find(
      (e) => e.code.toUpperCase() === plan.equipmentCode.toUpperCase()
    );
    setEquipmentId(matchEq?.id || '');
    setCustomEqName(plan.equipmentCode);
    setCustomLocation(plan.location);
    setPendingCircuitRef(undefined);
    setPriority('high_service');
    setAssignedMemberId(activeWorkers[0]?.id || '');
    setModalOpen(true);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="grid grid-cols-2 gap-1 bg-blue-50 dark:bg-[#0e1b33] p-1 rounded-2xl border border-blue-200 dark:border-blue-800">
          <button
            type="button"
            onClick={() => setSubTab('tasks')}
            className={`min-h-[42px] px-3.5 rounded-xl text-xs sm:text-sm font-extrabold flex items-center justify-center gap-1.5 transition-colors ${
              subTab === 'tasks'
                ? 'bg-blue-700 dark:bg-blue-600 text-white'
                : 'text-slate-950 dark:text-blue-100 hover:bg-white dark:hover:bg-blue-950'
            }`}
          >
            <CheckSquare className="w-4 h-4 shrink-0" />
            <span className="truncate">
              {t.tasksTabAssigned} ({sortedTasks.length})
            </span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('preventive')}
            className={`min-h-[42px] px-3.5 rounded-xl text-xs sm:text-sm font-extrabold flex items-center justify-center gap-1.5 transition-colors ${
              subTab === 'preventive'
                ? 'bg-blue-700 dark:bg-blue-600 text-white'
                : 'text-slate-950 dark:text-blue-100 hover:bg-white dark:hover:bg-blue-950'
            }`}
          >
            <CalendarClock className="w-4 h-4 shrink-0" />
            <span className="truncate">{t.tasksTabPreventive}</span>
            {overduePlansCount > 0 && (
              <span className="px-1.5 py-0.5 rounded-full bg-red-600 text-white text-[10px] font-mono-tabular">
                {overduePlansCount}
              </span>
            )}
          </button>
        </div>

        {subTab === 'tasks' ? (
          <button
            type="button"
            onClick={() => {
              setPendingCircuitRef(undefined);
              setCustomEqName('');
              setCustomLocation('');
              setAssignedMemberId(activeWorkers[0]?.id || '');
              setModalOpen(true);
            }}
            className="min-h-[46px] px-5 inline-flex items-center justify-center gap-2 rounded-xl bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-sm font-extrabold"
          >
            <Plus className="w-5 h-5" />
            <span>{t.taskCreateTitle}</span>
          </button>
        ) : (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void onSeedPreventivePlans()}
              className="min-h-[44px] px-3.5 inline-flex items-center justify-center gap-1.5 rounded-xl border border-blue-300 dark:border-blue-700 bg-white dark:bg-[#0e1b33] text-blue-800 dark:text-blue-200 text-xs font-extrabold hover:bg-blue-50"
            >
              <Sparkles className="w-4 h-4" />
              <span>{t.pmSeedBtn}</span>
            </button>
            <button
              type="button"
              onClick={() => setPmModalOpen(true)}
              className="min-h-[44px] px-4 inline-flex items-center justify-center gap-1.5 rounded-xl bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 text-white text-xs sm:text-sm font-extrabold"
            >
              <Plus className="w-4 h-4" />
              <span>{t.pmAddBtn}</span>
            </button>
          </div>
        )}
      </div>

      {/* SUB-TAB 1: Assigned Tasks */}
      {subTab === 'tasks' && (
        <>
          {sortedTasks.length === 0 ? (
            <div className="p-8 rounded-2xl bg-white dark:bg-[#0e1b33] border border-blue-200 dark:border-blue-800 text-center text-base font-bold text-slate-700 dark:text-blue-200">
              {t.noTasksAssigned}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {sortedTasks.map((task) => {
                const phone = getWorkerPhone(task.assignedMemberId, task.assignedMemberName);
                const waText = `FroidOps · ${task.title}\n${task.equipmentName || ''} ${task.location ? `(${task.location})` : ''}\n${task.description || ''}`;
                const waUrl = buildWhatsAppShareUrl(phone, waText);

                return (
                  <div
                    key={task.id}
                    className="bg-white dark:bg-[#0e1b33] border border-blue-200 dark:border-blue-800 rounded-2xl p-4 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <PriorityLabel priority={task.priority} lang={lang} />
                      <StatusLabel status={task.status} lang={lang} />
                    </div>
                    <h3 className="text-base font-extrabold text-slate-950 dark:text-white">
                      {task.title}
                    </h3>
                    <p className="text-xs font-bold text-blue-700 dark:text-blue-300">
                      {task.assignedMemberName}
                      {task.equipmentName ? ` · ${task.equipmentName}` : ''}
                      {task.dueDate ? ` · ${task.dueDate}` : ''}
                    </p>
                    {task.description && (
                      <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                        {task.description}
                      </p>
                    )}
                    <div className="flex items-center gap-2 pt-2 border-t border-blue-100 dark:border-blue-900">
                      {task.status !== 'completed' && (
                        <button
                          type="button"
                          onClick={() => onUpdateStatus(task.id, 'completed')}
                          className="flex-1 min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 text-white text-xs font-extrabold"
                        >
                          <CheckCircle2 className="w-4 h-4" />
                          <span>{t.statuses.completed}</span>
                        </button>
                      )}
                      <a
                        href={waUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        title={t.shareWhatsApp}
                        className="min-h-[42px] px-3 inline-flex items-center justify-center gap-1 rounded-xl border border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 text-xs font-extrabold hover:bg-emerald-100"
                      >
                        <MessageCircle className="w-4 h-4" />
                        <span className="hidden sm:inline">{t.shareWhatsApp}</span>
                      </a>
                      <button
                        type="button"
                        onClick={() => onDeleteTask(task.id)}
                        className="min-h-[42px] px-3 inline-flex items-center justify-center rounded-xl border border-red-200 dark:border-red-800 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50"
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

      {/* SUB-TAB 2: Preventive Maintenance & Running Hours */}
      {subTab === 'preventive' && (
        <>
          {preventivePlans.length === 0 ? (
            <div className="p-8 rounded-2xl bg-white dark:bg-[#0e1b33] border border-blue-200 dark:border-blue-800 text-center space-y-3">
              <p className="text-base font-bold text-slate-700 dark:text-blue-200">
                {lang === 'fr'
                  ? 'Aucun plan préventif configuré.'
                  : 'لا يوجد جدول صيانة وقائية مسجل بعد.'}
              </p>
              <button
                type="button"
                onClick={() => void onSeedPreventivePlans()}
                className="min-h-[46px] px-5 rounded-xl bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 text-white text-sm font-extrabold"
              >
                {t.pmSeedBtn}
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {preventivePlans.map((plan) => {
                const isDue =
                  plan.nextDueDate <= todayIso || plan.currentHours >= plan.nextDueHours;
                return (
                  <div
                    key={plan.id}
                    className={`bg-white dark:bg-[#0e1b33] rounded-2xl p-4 space-y-3 border ${
                      isDue
                        ? 'border-amber-400 dark:border-amber-600'
                        : 'border-blue-200 dark:border-blue-800'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="text-base font-extrabold text-slate-950 dark:text-white truncate">
                          {plan.title}
                        </h3>
                        <p className="text-xs font-mono-tabular font-bold text-blue-700 dark:text-blue-300">
                          {plan.equipmentCode} · {plan.location}
                        </p>
                      </div>
                      {isDue && (
                        <span className="px-2 py-0.5 rounded-lg bg-amber-600 text-white text-[10px] font-extrabold shrink-0">
                          {t.pmOverdueBadge}
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-2 p-2.5 rounded-xl bg-blue-50/70 dark:bg-[#071121] border border-blue-100 dark:border-blue-900 text-xs">
                      <div>
                        <span className="text-slate-600 dark:text-blue-200 font-bold block">
                          {t.pmHoursLabel}
                        </span>
                        <span className="font-mono-tabular font-extrabold text-slate-950 dark:text-white">
                          {plan.currentHours}h / {plan.nextDueHours}h
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-600 dark:text-blue-200 font-bold block">
                          {t.pmNextDueDateLabel}
                        </span>
                        <span className="font-mono-tabular font-extrabold text-slate-950 dark:text-white">
                          {plan.nextDueDate}
                        </span>
                      </div>
                    </div>

                    {plan.checklist && (
                      <p className="text-xs font-medium text-slate-700 dark:text-slate-200">
                        {plan.checklist}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-blue-100 dark:border-blue-900">
                      <button
                        type="button"
                        onClick={() =>
                          void onUpdatePreventiveProgress(plan.id, {
                            currentHours: plan.currentHours + 24,
                            lastDoneDate: plan.lastDoneDate,
                            nextDueDate: plan.nextDueDate,
                            nextDueHours: plan.nextDueHours,
                          })
                        }
                        className="min-h-[38px] px-2.5 rounded-xl border border-blue-200 dark:border-blue-700 bg-white dark:bg-[#071121] text-xs font-extrabold text-slate-950 dark:text-white"
                      >
                        +24h
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleMarkPlanDone(plan)}
                        className="min-h-[38px] px-3 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-extrabold inline-flex items-center gap-1"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>{t.pmMarkDoneBtn}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleConvertPlanToTask(plan)}
                        className="min-h-[38px] px-3 rounded-xl border border-blue-300 dark:border-blue-700 bg-blue-50 dark:bg-[#071121] text-blue-800 dark:text-blue-200 text-xs font-extrabold inline-flex items-center gap-1"
                      >
                        <Wrench className="w-3.5 h-3.5" />
                        <span>{t.pmConvertToTaskBtn}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void onDeletePreventivePlan(plan.id)}
                        className="min-h-[38px] px-2.5 rounded-xl border border-red-200 dark:border-red-800 text-red-600 dark:text-red-400 ms-auto"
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

      {/* Create Task Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4">
          <div className="bg-white dark:bg-[#0e1b33] w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl border border-blue-200 dark:border-blue-800 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-extrabold text-slate-950 dark:text-white">
                {t.taskCreateTitle}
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
                  {t.taskTitleLabel} *
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-blue-200 dark:border-blue-800 bg-white dark:bg-[#071121] text-slate-950 dark:text-white px-3 text-sm font-bold"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-blue-200 mb-1">
                  {t.taskAssignTo} *
                </label>
                <select
                  value={assignedMemberId}
                  onChange={(e) => setAssignedMemberId(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-blue-200 dark:border-blue-800 bg-white dark:bg-[#071121] text-slate-950 dark:text-white px-3 text-sm font-bold"
                >
                  {activeWorkers.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name} ({w.role === 'manager' ? t.roleManager : t.roleWorker})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-blue-200 mb-1">
                  {t.fieldEquipment}
                </label>
                <select
                  value={equipmentId}
                  onChange={(e) => setEquipmentId(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-blue-200 dark:border-blue-800 bg-white dark:bg-[#071121] text-slate-950 dark:text-white px-3 text-sm font-bold"
                >
                  <option value="">{customEqName || '--'}</option>
                  {equipmentList.map((eq) => (
                    <option key={eq.id} value={eq.id}>
                      {eq.name} ({eq.code}) — {eq.location}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-blue-200 mb-1">
                    {lang === 'fr' ? 'Priorité' : 'الأولوية'}
                  </label>
                  <select
                    value={priority}
                    onChange={(e) => setPriority(e.target.value as PriorityLevel)}
                    className="w-full min-h-[44px] rounded-xl border border-blue-200 dark:border-blue-800 bg-white dark:bg-[#071121] text-slate-950 dark:text-white px-2.5 text-sm font-bold"
                  >
                    {(Object.keys(t.priorities) as PriorityLevel[]).map((key) => (
                      <option key={key} value={key}>
                        {t.priorities[key]}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-blue-200 mb-1">
                    {t.taskDueDate}
                  </label>
                  <input
                    type="date"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="w-full min-h-[44px] rounded-xl border border-blue-200 dark:border-blue-800 bg-white dark:bg-[#071121] text-slate-950 dark:text-white px-2.5 text-sm font-bold font-mono-tabular"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-blue-200 mb-1">
                  {t.taskDescLabel}
                </label>
                <textarea
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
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
                  {saving ? t.saving : t.createTaskBtn}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Create Preventive Plan Modal */}
      {pmModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4">
          <div className="bg-white dark:bg-[#0e1b33] w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl border border-blue-200 dark:border-blue-800 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-extrabold text-slate-950 dark:text-white">
                {t.pmAddBtn}
              </h2>
              <button
                type="button"
                onClick={() => setPmModalOpen(false)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-700 dark:text-blue-200 hover:bg-blue-50 dark:hover:bg-blue-950"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreatePmSubmit} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-blue-200 mb-1">
                  {t.taskTitleLabel} *
                </label>
                <input
                  type="text"
                  required
                  value={pmTitle}
                  onChange={(e) => setPmTitle(e.target.value)}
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
                    value={pmEqCode}
                    onChange={(e) => setPmEqCode(e.target.value)}
                    className="w-full min-h-[44px] rounded-xl border border-blue-200 dark:border-blue-800 bg-white dark:bg-[#071121] text-slate-950 dark:text-white px-3 text-sm font-bold font-mono-tabular"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-blue-200 mb-1">
                    {t.fieldLocation}
                  </label>
                  <input
                    type="text"
                    value={pmLocation}
                    onChange={(e) => setPmLocation(e.target.value)}
                    className="w-full min-h-[44px] rounded-xl border border-blue-200 dark:border-blue-800 bg-white dark:bg-[#071121] text-slate-950 dark:text-white px-3 text-sm font-bold"
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-blue-200 mb-1">
                    {lang === 'fr' ? 'Fréquence' : 'الدورية'}
                  </label>
                  <select
                    value={pmFreq}
                    onChange={(e) => {
                      const f = e.target.value as PreventiveFrequency;
                      setPmFreq(f);
                      setPmIntervalDays(f === 'weekly' ? '7' : f === 'monthly' ? '30' : f === 'annual' ? '365' : '30');
                    }}
                    className="w-full min-h-[44px] rounded-xl border border-blue-200 dark:border-blue-800 bg-white dark:bg-[#071121] text-slate-950 dark:text-white px-2 text-xs font-bold"
                  >
                    {(Object.keys(t.pmFrequencies) as PreventiveFrequency[]).map((k) => (
                      <option key={k} value={k}>
                        {t.pmFrequencies[k]}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-blue-200 mb-1">
                    {t.pmHoursLabel}
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={pmCurrentHours}
                    onChange={(e) => setPmCurrentHours(e.target.value)}
                    className="w-full min-h-[44px] rounded-xl border border-blue-200 dark:border-blue-800 bg-white dark:bg-[#071121] text-slate-950 dark:text-white px-2 text-sm font-bold font-mono-tabular"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-blue-200 mb-1">
                    + {lang === 'fr' ? 'Intervalle h' : 'كل (ساعة)'}
                  </label>
                  <input
                    type="number"
                    min="50"
                    value={pmIntervalHours}
                    onChange={(e) => setPmIntervalHours(e.target.value)}
                    className="w-full min-h-[44px] rounded-xl border border-blue-200 dark:border-blue-800 bg-white dark:bg-[#071121] text-slate-950 dark:text-white px-2 text-sm font-bold font-mono-tabular"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-blue-200 mb-1">
                  {t.taskDescLabel}
                </label>
                <textarea
                  rows={2}
                  value={pmChecklist}
                  onChange={(e) => setPmChecklist(e.target.value)}
                  className="w-full rounded-xl border border-blue-200 dark:border-blue-800 bg-white dark:bg-[#071121] text-slate-950 dark:text-white p-3 text-sm font-medium"
                />
              </div>
              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPmModalOpen(false)}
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
