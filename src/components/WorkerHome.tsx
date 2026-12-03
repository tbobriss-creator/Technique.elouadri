import React, { useMemo, useState } from 'react';
import {
  CheckSquare,
  CloudOff,
  PlusCircle,
  RefreshCw,
  Search,
  Wrench,
} from 'lucide-react';
import { getT } from '../i18n/translations';
import {
  Intervention,
  InterventionStatus,
  Language,
  OfflineQueuedIntervention,
  TaskItem,
} from '../types/models';
import { sortByOperationalPriority } from '../utils/priority';
import { PriorityLabel, StatusLabel } from './StatusBadge';

interface WorkerHomeProps {
  lang: Language;
  currentMemberId: string;
  currentUserName: string;
  isOnline: boolean;
  offlineQueue: OfflineQueuedIntervention[];
  syncingQueue: boolean;
  onSyncQueue: () => void;
  tasks: TaskItem[];
  interventions: Intervention[];
  onNewIntervention: () => void;
  onLogFromTask: (task: TaskItem) => void;
  onSelectIntervention: (item: Intervention) => void;
}

export const WorkerHome: React.FC<WorkerHomeProps> = ({
  lang,
  currentMemberId,
  currentUserName,
  isOnline,
  offlineQueue,
  syncingQueue,
  onSyncQueue,
  tasks,
  interventions,
  onNewIntervention,
  onLogFromTask,
  onSelectIntervention,
}) => {
  const t = getT(lang);
  const [filter, setFilter] = useState<'all' | InterventionStatus>('all');
  const [search, setSearch] = useState('');

  const myTasks = useMemo(
    () =>
      sortByOperationalPriority(
        tasks.filter(
          (task) =>
            task.status !== 'completed' &&
            (task.assignedMemberId === currentMemberId ||
              task.assignedMemberName.toLowerCase() === currentUserName.toLowerCase())
        )
      ),
    [tasks, currentMemberId, currentUserName]
  );

  const filteredInterventions = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sortByOperationalPriority(interventions).filter((item) => {
      if (filter !== 'all' && item.status !== filter) return false;
      if (!q) return true;
      return (
        item.equipmentName.toLowerCase().includes(q) ||
        item.location.toLowerCase().includes(q) ||
        item.problem.toLowerCase().includes(q) ||
        item.workerNames.some((w) => w.toLowerCase().includes(q))
      );
    });
  }, [interventions, filter, search]);

  return (
    <div className="space-y-6">
      {/* Primary Worker CTA */}
      <div className="bg-slate-900 text-white rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <p className="text-xs text-slate-300">{t.roleWorker} · {currentUserName}</p>
          <h1 className="text-xl font-bold">{t.workerLogCta}</h1>
        </div>
        <button
          type="button"
          onClick={onNewIntervention}
          className="min-h-[54px] px-6 inline-flex items-center justify-center gap-2.5 rounded-xl bg-sky-500 text-slate-950 text-base font-bold hover:bg-sky-400 active:scale-[0.99] transition-all shrink-0"
        >
          <PlusCircle className="w-5 h-5" />
          <span>{t.workerLogCta}</span>
        </button>
      </div>

      {/* Offline Queue Status */}
      {offlineQueue.length > 0 && (
        <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <CloudOff className="w-5 h-5 text-amber-700 mt-0.5 shrink-0" />
            <div>
              <p className="text-sm font-bold text-amber-900 font-mono-tabular">
                {offlineQueue.length} {t.pendingSyncCount}
              </p>
              <p className="text-xs text-amber-800">
                {offlineQueue.map((q) => q.payload.equipmentName).join(' · ')}
              </p>
            </div>
          </div>
          {isOnline && (
            <button
              type="button"
              disabled={syncingQueue}
              onClick={onSyncQueue}
              className="min-h-[44px] px-4 inline-flex items-center justify-center gap-2 rounded-xl bg-amber-700 text-white text-xs font-bold hover:bg-amber-800 disabled:opacity-60"
            >
              <RefreshCw className={`w-4 h-4 ${syncingQueue ? 'animate-spin' : ''}`} />
              <span>{t.syncNow}</span>
            </button>
          )}
        </div>
      )}

      {/* My Assigned Tasks */}
      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <CheckSquare className="w-5 h-5 text-sky-700" />
          <h2 className="text-base font-bold text-slate-900">{t.workerMyTasks}</h2>
          <span className="text-xs font-mono-tabular text-slate-500">({myTasks.length})</span>
        </div>

        {myTasks.length === 0 ? (
          <div className="p-5 rounded-2xl bg-white border border-slate-200 text-sm text-slate-500">
            {t.noTasksAssigned}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {myTasks.map((task) => (
              <div
                key={task.id}
                className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-col justify-between gap-3"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <PriorityLabel priority={task.priority} lang={lang} />
                    <StatusLabel status={task.status} lang={lang} />
                  </div>
                  <h3 className="text-base font-bold text-slate-900">{task.title}</h3>
                  <p className="text-xs text-slate-500">
                    {task.equipmentName || '-'} · {task.location || '-'}
                    {task.dueDate ? ` · ${task.dueDate}` : ''}
                  </p>
                  {task.description && (
                    <p className="text-sm text-slate-700">{task.description}</p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => onLogFromTask(task)}
                  className="w-full min-h-[44px] rounded-xl bg-slate-900 text-white text-xs font-bold hover:bg-slate-800"
                >
                  {t.startInterventionFromTask}
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Team Interventions Feed */}
      <section className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Wrench className="w-5 h-5 text-slate-700" />
            <h2 className="text-base font-bold text-slate-900">{t.workerTeamFeed}</h2>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(['all', 'new', 'open', 'needs_review', 'completed'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setFilter(tab)}
                className={`min-h-[40px] px-3 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap ${
                  filter === tab
                    ? 'bg-slate-900 text-white'
                    : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                {tab === 'all' ? t.filterAll : t.statuses[tab]}
              </button>
            ))}
          </div>
        </div>

        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute top-3.5 start-3.5" />
          <input
            type="text"
            placeholder={t.searchPlaceholder}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-white ps-10 pe-4 text-sm"
          />
        </div>

        {filteredInterventions.length === 0 ? (
          <div className="p-8 rounded-2xl bg-white border border-slate-200 text-center space-y-3">
            <p className="text-sm text-slate-500">{t.noInterventionsYet}</p>
            <button
              type="button"
              onClick={onNewIntervention}
              className="min-h-[44px] px-5 rounded-xl bg-slate-900 text-white text-sm font-semibold"
            >
              {t.logFirstIntervention}
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            {filteredInterventions.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectIntervention(item)}
                className="text-start bg-white border border-slate-200 rounded-2xl p-4 hover:border-slate-300 transition-colors space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="text-base font-bold text-slate-900 truncate">{item.equipmentName}</h3>
                    <p className="text-xs text-slate-500 font-mono-tabular truncate">
                      {item.location} · {item.workerNames.join(', ')}
                    </p>
                  </div>
                  <StatusLabel status={item.status} lang={lang} />
                </div>
                <p className="text-sm text-slate-700 line-clamp-2">{item.problem}</p>
                <div className="flex items-center justify-between text-xs text-slate-500 pt-1 border-t border-slate-100">
                  <PriorityLabel priority={item.priority} lang={lang} />
                  <span className="font-mono-tabular">
                    {new Date(item.occurredAt).toLocaleDateString(lang === 'fr' ? 'fr-FR' : 'ar-MA')} · {t.syncedBadge}
                  </span>
                </div>
              </button>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
