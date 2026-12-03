import React, { useMemo } from 'react';
import {
  AlertOctagon,
  BarChart3,
  Bell,
  CheckSquare,
  Cpu,
  PlusCircle,
  Users,
  Wrench,
} from 'lucide-react';
import { getT } from '../i18n/translations';
import {
  AppAlert,
  Intervention,
  Language,
  TaskItem,
  TeamRosterMember,
} from '../types/models';
import {
  buildManagerAlerts,
  isCompressorIssue,
  isOverdueMoreThan3Days,
  sortByOperationalPriority,
} from '../utils/priority';
import { PriorityLabel, StatusLabel } from './StatusBadge';

export type ManagerSection =
  | 'home'
  | 'interventions'
  | 'tasks'
  | 'equipment'
  | 'team'
  | 'reports'
  | 'ai';

interface ManagerDashboardProps {
  lang: Language;
  interventions: Intervention[];
  tasks: TaskItem[];
  rosterList: TeamRosterMember[];
  onNavigate: (section: ManagerSection, filterStatus?: 'open' | 'all') => void;
  onNewIntervention: () => void;
  onSelectIntervention: (item: Intervention) => void;
}

export const ManagerDashboard: React.FC<ManagerDashboardProps> = ({
  lang,
  interventions,
  tasks,
  rosterList,
  onNavigate,
  onNewIntervention,
  onSelectIntervention,
}) => {
  const t = getT(lang);

  const stats = useMemo(() => {
    const newCount = interventions.filter((i) => i.status === 'new').length;
    const openCount = interventions.filter((i) => i.status !== 'completed').length;
    const overdueCount = interventions.filter((i) =>
      isOverdueMoreThan3Days(i.occurredAt, i.status)
    ).length;
    const compressorCount = interventions.filter(
      (i) => i.status !== 'completed' && isCompressorIssue(i.equipmentType, i.problem)
    ).length;
    return { newCount, openCount, overdueCount, compressorCount };
  }, [interventions]);

  const alerts: AppAlert[] = useMemo(
    () => buildManagerAlerts(interventions, lang).slice(0, 8),
    [interventions, lang]
  );

  const priorityQueue = useMemo(
    () => sortByOperationalPriority(interventions.filter((i) => i.status !== 'completed')).slice(0, 8),
    [interventions]
  );

  const tasksByWorker = useMemo(() => {
    const activeWorkers = rosterList.filter((r) => r.active);
    return activeWorkers.map((worker) => {
      const workerTasks = tasks.filter(
        (tk) => tk.assignedMemberId === worker.id && tk.status !== 'completed'
      );
      return { worker, tasks: workerTasks };
    });
  }, [rosterList, tasks]);

  const shortcuts = [
    {
      id: 'new_int',
      label: t.shortcutLogIntervention,
      icon: PlusCircle,
      accent: 'bg-slate-900 text-white border-slate-900 hover:bg-slate-800',
      onClick: onNewIntervention,
    },
    {
      id: 'assign_task',
      label: t.shortcutAssignTask,
      icon: CheckSquare,
      accent: 'bg-white text-slate-900 border-slate-200 hover:bg-slate-50',
      onClick: () => onNavigate('tasks'),
    },
    {
      id: 'team',
      label: t.shortcutTeam,
      icon: Users,
      accent: 'bg-white text-slate-900 border-slate-200 hover:bg-slate-50',
      onClick: () => onNavigate('team'),
    },
    {
      id: 'equipment',
      label: t.shortcutEquipment,
      icon: Cpu,
      accent: 'bg-white text-slate-900 border-slate-200 hover:bg-slate-50',
      onClick: () => onNavigate('equipment'),
    },
    {
      id: 'open_int',
      label: `${t.shortcutOpenInterventions} (${stats.openCount})`,
      icon: Wrench,
      accent: 'bg-white text-slate-900 border-slate-200 hover:bg-slate-50',
      onClick: () => onNavigate('interventions', 'open'),
    },
    {
      id: 'reports',
      label: t.shortcutReports,
      icon: BarChart3,
      accent: 'bg-white text-slate-900 border-slate-200 hover:bg-slate-50',
      onClick: () => onNavigate('reports'),
    },
  ];

  return (
    <div className="space-y-6">
      {/* 6 Manager Shortcuts */}
      <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {shortcuts.map((sc) => {
          const Icon = sc.icon;
          return (
            <button
              key={sc.id}
              type="button"
              onClick={sc.onClick}
              className={`min-h-[84px] p-4 rounded-2xl border flex flex-col items-start justify-between gap-2 text-start transition-colors ${sc.accent}`}
            >
              <Icon className="w-5 h-5 shrink-0" />
              <span className="text-sm font-bold leading-snug">{sc.label}</span>
            </button>
          );
        })}
      </section>

      {/* KPI Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <p className="text-xs font-semibold text-slate-500">{t.dashboardNew}</p>
          <p className="text-2xl font-bold font-mono-tabular text-slate-900 mt-1">{stats.newCount}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <p className="text-xs font-semibold text-slate-500">{t.dashboardOpen}</p>
          <p className="text-2xl font-bold font-mono-tabular text-sky-700 mt-1">{stats.openCount}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <p className="text-xs font-semibold text-slate-500">{t.dashboardOverdue}</p>
          <p className={`text-2xl font-bold font-mono-tabular mt-1 ${stats.overdueCount > 0 ? 'text-red-700' : 'text-slate-900'}`}>
            {stats.overdueCount}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <p className="text-xs font-semibold text-slate-500">{t.dashboardCompressor}</p>
          <p className={`text-2xl font-bold font-mono-tabular mt-1 ${stats.compressorCount > 0 ? 'text-red-700' : 'text-slate-900'}`}>
            {stats.compressorCount}
          </p>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Priority Queue */}
        <section className="lg:col-span-2 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <AlertOctagon className="w-5 h-5 text-red-700" />
              <span>{t.priorityQueueTitle}</span>
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('interventions', 'all')}
              className="text-xs font-semibold text-sky-700 hover:underline min-h-[36px] px-2"
            >
              {t.filterAll}
            </button>
          </div>

          {priorityQueue.length === 0 ? (
            <div className="p-6 rounded-2xl bg-white border border-slate-200 text-sm text-slate-500">
              {t.noInterventionsYet}
            </div>
          ) : (
            <div className="space-y-2.5">
              {priorityQueue.map((item) => {
                const overdue = isOverdueMoreThan3Days(item.occurredAt, item.status);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSelectIntervention(item)}
                    className="w-full text-start bg-white border border-slate-200 rounded-2xl p-4 hover:border-slate-300 transition-colors space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <PriorityLabel priority={item.priority} lang={lang} />
                      <div className="flex items-center gap-2">
                        {overdue && (
                          <span className="text-xs font-bold text-red-700">{t.alertOverdue3d}</span>
                        )}
                        <StatusLabel status={item.status} lang={lang} />
                      </div>
                    </div>
                    <div className="flex items-baseline justify-between gap-2">
                      <h3 className="text-base font-bold text-slate-900">{item.equipmentName}</h3>
                      <span className="text-xs font-mono-tabular text-slate-500">
                        {new Date(item.occurredAt).toLocaleDateString(lang === 'fr' ? 'fr-FR' : 'ar-MA')}
                      </span>
                    </div>
                    <p className="text-sm text-slate-700 line-clamp-2">{item.problem}</p>
                    <p className="text-xs text-slate-500">
                      {item.location} · {item.workerNames.join(', ')}
                    </p>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* Alerts & Tasks by Worker */}
        <aside className="space-y-6">
          <div className="space-y-3">
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Bell className="w-5 h-5 text-amber-600" />
              <span>{t.alertsTitle}</span>
            </h2>
            {alerts.length === 0 ? (
              <div className="p-4 rounded-2xl bg-white border border-slate-200 text-xs text-slate-500">
                {t.noAlerts}
              </div>
            ) : (
              <div className="bg-white border border-slate-200 rounded-2xl divide-y divide-slate-100">
                {alerts.map((alert) => {
                  const target = interventions.find((i) => i.id === alert.interventionId);
                  return (
                    <button
                      key={alert.id}
                      type="button"
                      onClick={() => target && onSelectIntervention(target)}
                      className="w-full text-start p-3.5 hover:bg-slate-50 transition-colors space-y-0.5"
                    >
                      <p
                        className={`text-xs font-bold ${
                          alert.severity === 'critical'
                            ? 'text-red-700'
                            : alert.severity === 'warning'
                            ? 'text-amber-700'
                            : 'text-sky-700'
                        }`}
                      >
                        {alert.title}
                      </p>
                      <p className="text-xs text-slate-600 line-clamp-2">{alert.detail}</p>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="space-y-3">
            <h2 className="text-base font-bold text-slate-900">{t.tasksByWorker}</h2>
            <div className="bg-white border border-slate-200 rounded-2xl divide-y divide-slate-100">
              {tasksByWorker.map(({ worker, tasks: wt }) => (
                <div key={worker.id} className="p-3.5 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-slate-900 truncate">{worker.name}</p>
                    <p className="text-xs text-slate-500 truncate">
                      {worker.role === 'manager' ? t.roleManager : t.roleWorker}
                      {worker.specialty ? ` · ${worker.specialty}` : ''}
                    </p>
                  </div>
                  <span className="font-mono-tabular text-sm font-bold text-slate-900 shrink-0">
                    {wt.length}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
};
