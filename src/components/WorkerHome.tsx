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
  const [activeTab, setActiveTab] = useState<'tasks' | 'feed'>('tasks');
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
    <div className="space-y-4">
      {/* Primary Worker CTA */}
      <div className="bg-blue-700 dark:bg-blue-900 text-white rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border border-blue-600 dark:border-blue-700">
        <div className="space-y-1">
          <p className="text-xs font-bold text-blue-100">
            {t.roleWorker} · {currentUserName}
          </p>
          <h1 className="text-xl font-extrabold">{t.workerLogCta}</h1>
        </div>
        <button
          type="button"
          onClick={onNewIntervention}
          className="min-h-[54px] px-6 inline-flex items-center justify-center gap-2.5 rounded-xl bg-white text-blue-700 text-base font-extrabold hover:bg-blue-50 active:scale-[0.99] transition-all shrink-0"
        >
          <PlusCircle className="w-5 h-5" />
          <span>{t.workerLogCta}</span>
        </button>
      </div>

      {/* Offline Queue Status */}
      {offlineQueue.length > 0 && (
        <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <CloudOff className="w-5 h-5 text-amber-700 dark:text-amber-300 mt-0.5 shrink-0" />
            <div>
              <p className="text-sm font-extrabold text-amber-900 dark:text-amber-200 font-mono-tabular">
                {offlineQueue.length} {t.pendingSyncCount}
              </p>
              <p className="text-xs font-semibold text-amber-800 dark:text-amber-300">
                {offlineQueue.map((q) => q.payload.equipmentName).join(' · ')}
              </p>
            </div>
          </div>
          {isOnline && (
            <button
              type="button"
              disabled={syncingQueue}
              onClick={onSyncQueue}
              className="min-h-[44px] px-4 inline-flex items-center justify-center gap-2 rounded-xl bg-amber-700 text-white text-xs font-extrabold hover:bg-amber-800 disabled:opacity-60"
            >
              <RefreshCw className={`w-4 h-4 ${syncingQueue ? 'animate-spin' : ''}`} />
              <span>{t.syncNow}</span>
            </button>
          )}
        </div>
      )}

      {/* Compact 2-Tab Switcher for Mobile One-Hand Navigation */}
      <div className="grid grid-cols-2 gap-1.5 bg-blue-50 dark:bg-[#0e1b33] p-1 rounded-2xl border border-blue-200 dark:border-blue-800">
        <button
          type="button"
          onClick={() => setActiveTab('tasks')}
          className={`min-h-[46px] px-3 rounded-xl text-sm font-extrabold flex items-center justify-center gap-2 transition-colors ${
            activeTab === 'tasks'
              ? 'bg-blue-700 dark:bg-blue-600 text-white'
              : 'text-slate-950 dark:text-blue-100 hover:bg-white dark:hover:bg-blue-950'
          }`}
        >
          <CheckSquare className="w-4 h-4 shrink-0" />
          <span className="truncate">
            {t.workerMyTasks} ({myTasks.length})
          </span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('feed')}
          className={`min-h-[46px] px-3 rounded-xl text-sm font-extrabold flex items-center justify-center gap-2 transition-colors ${
            activeTab === 'feed'
              ? 'bg-blue-700 dark:bg-blue-600 text-white'
              : 'text-slate-950 dark:text-blue-100 hover:bg-white dark:hover:bg-blue-950'
          }`}
        >
          <Wrench className="w-4 h-4 shrink-0" />
          <span className="truncate">
            {t.workerTeamFeed} ({interventions.length})
          </span>
        </button>
      </div>

      {/* Tab 1: My Assigned Tasks */}
      {activeTab === 'tasks' && (
        <section className="space-y-3">
          {myTasks.length === 0 ? (
            <div className="p-6 rounded-2xl bg-white dark:bg-[#0e1b33] border border-blue-200 dark:border-blue-800 text-sm font-bold text-slate-700 dark:text-blue-200">
              {t.noTasksAssigned}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {myTasks.map((task) => (
                <div
                  key={task.id}
                  className="bg-white dark:bg-[#0e1b33] border border-blue-200 dark:border-blue-800 rounded-2xl p-4 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <PriorityLabel priority={task.priority} lang={lang} />
                      <StatusLabel status={task.status} lang={lang} />
                    </div>
                    <h3 className="text-base font-extrabold text-slate-950 dark:text-white">
                      {task.title}
                    </h3>
                    <p className="text-xs font-bold text-blue-700 dark:text-blue-300">
                      {task.equipmentName || '-'} · {task.location || '-'}
                      {task.dueDate ? ` · ${task.dueDate}` : ''}
                    </p>
                    {task.description && (
                      <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                        {task.description}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => onLogFromTask(task)}
                    className="w-full min-h-[46px] rounded-xl bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 text-white text-sm font-extrabold"
                  >
                    {t.startInterventionFromTask}
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Tab 2: Team Interventions Feed */}
      {activeTab === 'feed' && (
        <section className="space-y-3">
          <div className="flex flex-wrap gap-1.5">
            {(['all', 'new', 'open', 'needs_review', 'completed'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setFilter(tab)}
                className={`min-h-[40px] px-3 rounded-xl text-xs font-extrabold transition-colors whitespace-nowrap ${
                  filter === tab
                    ? 'bg-blue-700 dark:bg-blue-600 text-white'
                    : 'bg-white dark:bg-[#0e1b33] border border-blue-200 dark:border-blue-800 text-slate-900 dark:text-blue-100 hover:bg-blue-50 dark:hover:bg-blue-950'
                }`}
              >
                {tab === 'all' ? t.filterAll : t.statuses[tab]}
              </button>
            ))}
          </div>

          <div className="relative">
            <Search className="w-4 h-4 text-blue-700 dark:text-blue-300 absolute top-3.5 start-3.5" />
            <input
              type="text"
              placeholder={t.searchPlaceholder}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full min-h-[44px] rounded-xl border border-blue-200 dark:border-blue-800 bg-white dark:bg-[#0e1b33] text-slate-950 dark:text-white ps-10 pe-4 text-sm font-semibold"
            />
          </div>

          {filteredInterventions.length === 0 ? (
            <div className="p-8 rounded-2xl bg-white dark:bg-[#0e1b33] border border-blue-200 dark:border-blue-800 text-center space-y-3">
              <p className="text-sm font-bold text-slate-700 dark:text-blue-200">
                {t.noInterventionsYet}
              </p>
              <button
                type="button"
                onClick={onNewIntervention}
                className="min-h-[46px] px-5 rounded-xl bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 text-white text-sm font-extrabold"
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
                  className="text-start bg-white dark:bg-[#0e1b33] border border-blue-200 dark:border-blue-800 rounded-2xl p-4 hover:border-blue-500 transition-colors space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="text-base font-extrabold text-slate-950 dark:text-white truncate">
                        {item.equipmentName}
                      </h3>
                      <p className="text-xs font-bold text-blue-700 dark:text-blue-300 font-mono-tabular truncate">
                        {item.location} · {item.workerNames.join(', ')}
                      </p>
                    </div>
                    <StatusLabel status={item.status} lang={lang} />
                  </div>
                  <p className="text-sm font-medium text-slate-800 dark:text-slate-200 line-clamp-2">
                    {item.problem}
                  </p>
                  <div className="flex items-center justify-between text-xs pt-1 border-t border-blue-100 dark:border-blue-900">
                    <PriorityLabel priority={item.priority} lang={lang} />
                    <span className="font-mono-tabular font-bold text-slate-700 dark:text-blue-200">
                      {new Date(item.occurredAt).toLocaleDateString(
                        lang === 'fr' ? 'fr-FR' : 'ar-MA'
                      )}{' '}
                      · {t.syncedBadge}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
};
