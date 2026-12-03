import React, { useMemo, useState } from 'react';
import { CheckCircle2, Plus, Trash2, X } from 'lucide-react';
import { getT } from '../i18n/translations';
import {
  Equipment,
  Language,
  PriorityLevel,
  TaskItem,
  TeamRosterMember,
} from '../types/models';
import { isCompressorIssue, sortByOperationalPriority } from '../utils/priority';
import { PriorityLabel, StatusLabel } from './StatusBadge';

interface TasksManagerProps {
  lang: Language;
  currentUid: string;
  currentUserName: string;
  allowedEmails: string[];
  tasks: TaskItem[];
  equipmentList: Equipment[];
  rosterList: TeamRosterMember[];
  onSaveTask: (
    data: Omit<TaskItem, 'id' | 'createdAt' | 'updatedAt'>,
    existingId?: string
  ) => Promise<string>;
  onUpdateStatus: (id: string, status: TaskItem['status']) => Promise<void>;
  onDeleteTask: (id: string) => Promise<void>;
}

export const TasksManager: React.FC<TasksManagerProps> = ({
  lang,
  currentUid,
  currentUserName,
  allowedEmails,
  tasks,
  equipmentList,
  rosterList,
  onSaveTask,
  onUpdateStatus,
  onDeleteTask,
}) => {
  const t = getT(lang);
  const [modalOpen, setModalOpen] = useState(false);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [equipmentId, setEquipmentId] = useState('');
  const [assignedMemberId, setAssignedMemberId] = useState('');
  const [priority, setPriority] = useState<PriorityLevel>('normal');
  const [dueDate, setDueDate] = useState(new Date().toISOString().slice(0, 10));
  const [saving, setSaving] = useState(false);

  const activeWorkers = rosterList.filter((r) => r.active);
  const sortedTasks = useMemo(() => sortByOperationalPriority(tasks), [tasks]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const assigned = activeWorkers.find((w) => w.id === assignedMemberId) || activeWorkers[0];
    if (!title.trim() || !assigned) return;

    const eq = equipmentList.find((item) => item.id === equipmentId);
    const effectivePriority: PriorityLevel =
      eq && isCompressorIssue(eq.type, title) ? 'critical_compressor' : priority;

    setSaving(true);
    try {
      await onSaveTask({
        title: title.trim().slice(0, 160),
        description: description.trim().slice(0, 2000),
        equipmentId: eq?.id || '',
        equipmentName: eq?.name || '',
        equipmentType: eq?.type || 'autre',
        location: eq?.location || '',
        assignedMemberId: assigned.id,
        assignedMemberName: assigned.name,
        priority: effectivePriority,
        status: 'new',
        dueDate,
        createdByUid: currentUid,
        createdByName: currentUserName,
        allowedEmails,
      });
      setTitle('');
      setDescription('');
      setEquipmentId('');
      setModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <h1 className="text-xl sm:text-2xl font-extrabold text-slate-950 dark:text-white">
          {t.shortcutAssignTask}
        </h1>
        <button
          type="button"
          onClick={() => {
            setAssignedMemberId(activeWorkers[0]?.id || '');
            setModalOpen(true);
          }}
          className="min-h-[48px] px-5 inline-flex items-center justify-center gap-2 rounded-xl bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-sm font-extrabold"
        >
          <Plus className="w-5 h-5" />
          <span>{t.taskCreateTitle}</span>
        </button>
      </div>

      {sortedTasks.length === 0 ? (
        <div className="p-8 rounded-2xl bg-white dark:bg-[#0e1b33] border border-blue-200 dark:border-blue-800 text-center text-base font-bold text-slate-700 dark:text-blue-200">
          {t.noTasksAssigned}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {sortedTasks.map((task) => (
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
                <button
                  type="button"
                  onClick={() => onDeleteTask(task.id)}
                  className="min-h-[42px] px-3 inline-flex items-center justify-center rounded-xl border border-red-200 dark:border-red-800 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50"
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
                  <option value="">--</option>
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
    </div>
  );
};
