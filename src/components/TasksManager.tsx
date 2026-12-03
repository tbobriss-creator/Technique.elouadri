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
  onSaveTask: (data: Omit<TaskItem, 'id' | 'createdAt' | 'updatedAt'>, existingId?: string) => Promise<string>;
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
        <h1 className="text-xl font-bold text-slate-900">{t.shortcutAssignTask}</h1>
        <button
          type="button"
          onClick={() => {
            setAssignedMemberId(activeWorkers[0]?.id || '');
            setModalOpen(true);
          }}
          className="min-h-[48px] px-5 inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 text-white text-sm font-bold hover:bg-slate-800"
        >
          <Plus className="w-5 h-5" />
          <span>{t.taskCreateTitle}</span>
        </button>
      </div>

      {sortedTasks.length === 0 ? (
        <div className="p-8 rounded-2xl bg-white border border-slate-200 text-center text-sm text-slate-500">
          {t.noTasksAssigned}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {sortedTasks.map((task) => (
            <div key={task.id} className="bg-white border border-slate-200 rounded-2xl p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <PriorityLabel priority={task.priority} lang={lang} />
                <StatusLabel status={task.status} lang={lang} />
              </div>
              <h3 className="text-base font-bold text-slate-900">{task.title}</h3>
              <p className="text-xs text-slate-500">
                {task.assignedMemberName}
                {task.equipmentName ? ` · ${task.equipmentName}` : ''}
                {task.dueDate ? ` · ${task.dueDate}` : ''}
              </p>
              {task.description && <p className="text-sm text-slate-700">{task.description}</p>}
              <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
                {task.status !== 'completed' && (
                  <button
                    type="button"
                    onClick={() => onUpdateStatus(task.id, 'completed')}
                    className="flex-1 min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-700 text-white text-xs font-semibold hover:bg-emerald-800"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>{t.statuses.completed}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onDeleteTask(task.id)}
                  className="min-h-[40px] px-3 inline-flex items-center justify-center rounded-xl border border-red-200 text-red-600 hover:bg-red-50"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-end sm:items-center justify-center sm:p-4">
          <div className="bg-white w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl border border-slate-200 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">{t.taskCreateTitle}</h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">{t.taskTitleLabel} *</label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">{t.taskAssignTo} *</label>
                <select
                  value={assignedMemberId}
                  onChange={(e) => setAssignedMemberId(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-sm"
                >
                  {activeWorkers.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name} ({w.role === 'manager' ? t.roleManager : t.roleWorker})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">{t.fieldEquipment}</label>
                <select
                  value={equipmentId}
                  onChange={(e) => setEquipmentId(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-sm"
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
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    {lang === 'fr' ? 'Priorité' : 'الأولوية'}
                  </label>
                  <select
                    value={priority}
                    onChange={(e) => setPriority(e.target.value as PriorityLevel)}
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-2.5 text-sm"
                  >
                    {(Object.keys(t.priorities) as PriorityLevel[]).map((key) => (
                      <option key={key} value={key}>
                        {t.priorities[key]}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">{t.taskDueDate}</label>
                  <input
                    type="date"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 px-2.5 text-sm font-mono-tabular"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">{t.taskDescLabel}</label>
                <textarea
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 p-3 text-sm"
                />
              </div>
              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="flex-1 min-h-[48px] rounded-xl border border-slate-300 text-sm font-semibold"
                >
                  {t.cancel}
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="flex-1 min-h-[48px] rounded-xl bg-slate-900 text-white text-sm font-bold disabled:opacity-60"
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
