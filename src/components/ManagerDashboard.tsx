import React, { useMemo, useState } from 'react';
import {
  AlertOctagon,
  BarChart3,
  Bell,
  Bot,
  CheckSquare,
  Cpu,
  DoorOpen,
  PlusCircle,
  Users,
  Wrench,
} from 'lucide-react';
import { getT } from '../i18n/translations';
import {
  AppAlert,
  Intervention,
  Language,
  RoomRecord,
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
  | 'rooms'
  | 'interventions'
  | 'tasks'
  | 'equipment'
  | 'team'
  | 'reports'
  | 'ai';

interface ManagerDashboardProps {
  lang: Language;
  rooms: RoomRecord[];
  interventions: Intervention[];
  tasks: TaskItem[];
  rosterList: TeamRosterMember[];
  onNavigate: (section: ManagerSection, filterStatus?: 'open' | 'all') => void;
  onNewIntervention: () => void;
  onSelectIntervention: (item: Intervention) => void;
}

export const ManagerDashboard: React.FC<ManagerDashboardProps> = ({
  lang,
  rooms,
  interventions,
  tasks,
  rosterList,
  onNavigate,
  onNewIntervention,
  onSelectIntervention,
}) => {
  const t = getT(lang);
  const [activeTab, setActiveTab] = useState<'priority' | 'alerts' | 'workers'>('priority');

  const stats = useMemo(() => {
    const newCount = interventions.filter((i) => i.status === 'new').length;
    const openCount = interventions.filter((i) => i.status !== 'completed').length;
    const overdueCount = interventions.filter((i) =>
      isOverdueMoreThan3Days(i.occurredAt, i.status)
    ).length;
    const compressorCount = interventions.filter(
      (i) => i.status !== 'completed' && isCompressorIssue(i.equipmentType, i.problem)
    ).length;
    const brokenRoomsCount = rooms.filter(
      (r) =>
        r.status !== 'operational' ||
        r.equipment.some((e) => e.status !== 'working') ||
        (r.circuits || []).some((c) => c.components.some((n) => n.status !== 'working'))
    ).length;
    return {
      newCount,
      openCount,
      overdueCount,
      compressorCount,
      brokenRoomsCount,
    };
  }, [interventions, rooms]);

  const alerts: AppAlert[] = useMemo(
    () => buildManagerAlerts(interventions, lang).slice(0, 8),
    [interventions, lang]
  );

  const priorityQueue = useMemo(
    () => sortByOperationalPriority(interventions.filter((i) => i.status !== 'completed')).slice(0, 6),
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

  const compactBarActions = [
    {
      id: 'new_int',
      label: lang === 'fr' ? 'Nouveau' : 'تدخل',
      icon: PlusCircle,
      primary: true,
      onClick: onNewIntervention,
    },
    {
      id: 'rooms',
      label: `${t.navRooms} (${rooms.length})`,
      icon: DoorOpen,
      primary: false,
      onClick: () => onNavigate('rooms'),
    },
    {
      id: 'equipment',
      label: lang === 'fr' ? 'Équip.' : 'المعدات',
      icon: Cpu,
      primary: false,
      onClick: () => onNavigate('equipment'),
    },
    {
      id: 'open_int',
      label: lang === 'fr' ? `Ouvert (${stats.openCount})` : `مفتوح (${stats.openCount})`,
      icon: Wrench,
      primary: false,
      onClick: () => onNavigate('interventions', 'open'),
    },
    {
      id: 'assign_task',
      label: lang === 'fr' ? 'Tâches' : 'مهمة',
      icon: CheckSquare,
      primary: false,
      onClick: () => onNavigate('tasks'),
    },
    {
      id: 'team',
      label: lang === 'fr' ? 'Équipe' : 'الفريق',
      icon: Users,
      primary: false,
      onClick: () => onNavigate('team'),
    },
    {
      id: 'reports',
      label: lang === 'fr' ? 'Rapports' : 'التقارير',
      icon: BarChart3,
      primary: false,
      onClick: () => onNavigate('reports'),
    },
    {
      id: 'ai',
      label: lang === 'fr' ? 'IA/CAREL' : 'المساعد',
      icon: Bot,
      primary: false,
      onClick: () => onNavigate('ai'),
    },
  ];

  return (
    <div className="space-y-3">
      {/* Compact Non-Scrolling Top Shortcut Bar (4x2 Mobile, 8x1 Desktop) */}
      <section className="grid grid-cols-4 lg:grid-cols-8 gap-1.5">
        {compactBarActions.map((sc) => {
          const Icon = sc.icon;
          return (
            <button
              key={sc.id}
              type="button"
              onClick={sc.onClick}
              className={`min-h-[42px] px-1.5 py-1.5 rounded-xl border flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 text-[10.5px] sm:text-xs font-extrabold text-center transition-colors ${
                sc.primary
                  ? 'bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white border-blue-700 dark:border-blue-500'
                  : 'bg-white/90 hover:bg-blue-50 dark:bg-[#0e1b33]/90 dark:hover:bg-blue-950 text-slate-950 dark:text-white border-blue-200 dark:border-blue-800'
              }`}
            >
              <Icon
                className={`w-4 h-4 shrink-0 ${
                  sc.primary ? 'text-white' : 'text-blue-700 dark:text-blue-300'
                }`}
              />
              <span className="truncate max-w-full">{sc.label}</span>
            </button>
          );
        })}
      </section>

      {/* Compact KPI Strip */}
      <section className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <button
          type="button"
          onClick={() => onNavigate('rooms')}
          className="text-start bg-white/90 dark:bg-[#0e1b33]/90 border border-blue-200 dark:border-blue-800 rounded-2xl p-3.5 hover:border-blue-400 transition-colors"
        >
          <p className="text-xs font-bold text-slate-700 dark:text-blue-200">{t.navRooms}</p>
          <p className="text-2xl font-extrabold font-mono-tabular text-blue-700 dark:text-blue-300 mt-0.5">
            {rooms.length}
            {stats.brokenRoomsCount > 0 && (
              <span className="text-sm text-red-600 dark:text-red-400 ms-2">
                ({stats.brokenRoomsCount} !)
              </span>
            )}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('interventions', 'open')}
          className="text-start bg-white/90 dark:bg-[#0e1b33]/90 border border-blue-200 dark:border-blue-800 rounded-2xl p-3.5 hover:border-blue-400 transition-colors"
        >
          <p className="text-xs font-bold text-slate-700 dark:text-blue-200">{t.dashboardOpen}</p>
          <p className="text-2xl font-extrabold font-mono-tabular text-blue-700 dark:text-blue-300 mt-0.5">
            {stats.openCount}
          </p>
        </button>

        <div className="bg-white/90 dark:bg-[#0e1b33]/90 border border-blue-200 dark:border-blue-800 rounded-2xl p-3.5">
          <p className="text-xs font-bold text-slate-700 dark:text-blue-200">{t.dashboardOverdue}</p>
          <p
            className={`text-2xl font-extrabold font-mono-tabular mt-0.5 ${
              stats.overdueCount > 0
                ? 'text-red-600 dark:text-red-400'
                : 'text-slate-950 dark:text-white'
            }`}
          >
            {stats.overdueCount}
          </p>
        </div>

        <div className="bg-white/90 dark:bg-[#0e1b33]/90 border border-blue-200 dark:border-blue-800 rounded-2xl p-3.5">
          <p className="text-xs font-bold text-slate-700 dark:text-blue-200">
            {t.dashboardCompressor}
          </p>
          <p
            className={`text-2xl font-extrabold font-mono-tabular mt-0.5 ${
              stats.compressorCount > 0
                ? 'text-red-600 dark:text-red-400'
                : 'text-slate-950 dark:text-white'
            }`}
          >
            {stats.compressorCount}
          </p>
        </div>
      </section>

      {/* Tabbed Workspace */}
      <section className="space-y-3">
        <div className="grid grid-cols-3 gap-1.5 w-full sm:w-auto sm:inline-grid bg-blue-50 dark:bg-[#0e1b33] p-1 rounded-2xl border border-blue-200 dark:border-blue-800">
          <button
            type="button"
            onClick={() => setActiveTab('priority')}
            className={`min-h-[42px] px-3 rounded-xl text-xs sm:text-sm font-extrabold transition-colors flex items-center justify-center gap-1.5 ${
              activeTab === 'priority'
                ? 'bg-blue-700 dark:bg-blue-600 text-white'
                : 'text-slate-900 dark:text-blue-100 hover:bg-white dark:hover:bg-blue-950'
            }`}
          >
            <AlertOctagon className="w-4 h-4 shrink-0" />
            <span className="truncate">{t.dashboardTabPriority}</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('alerts')}
            className={`min-h-[42px] px-3 rounded-xl text-xs sm:text-sm font-extrabold transition-colors flex items-center justify-center gap-1.5 ${
              activeTab === 'alerts'
                ? 'bg-blue-700 dark:bg-blue-600 text-white'
                : 'text-slate-900 dark:text-blue-100 hover:bg-white dark:hover:bg-blue-950'
            }`}
          >
            <Bell className="w-4 h-4 shrink-0" />
            <span className="truncate">
              {t.dashboardTabAlerts} ({alerts.length})
            </span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('workers')}
            className={`min-h-[42px] px-3 rounded-xl text-xs sm:text-sm font-extrabold transition-colors flex items-center justify-center gap-1.5 ${
              activeTab === 'workers'
                ? 'bg-blue-700 dark:bg-blue-600 text-white'
                : 'text-slate-900 dark:text-blue-100 hover:bg-white dark:hover:bg-blue-950'
            }`}
          >
            <Users className="w-4 h-4 shrink-0" />
            <span className="truncate">{t.dashboardTabWorkers}</span>
          </button>
        </div>

        {/* Tab 1: Priority Queue */}
        {activeTab === 'priority' && (
          <div className="space-y-2.5">
            {priorityQueue.length === 0 ? (
              <div className="p-6 rounded-2xl bg-white/90 dark:bg-[#0e1b33]/90 border border-blue-200 dark:border-blue-800 text-sm font-bold text-slate-700 dark:text-blue-200">
                {t.noInterventionsYet}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {priorityQueue.map((item) => {
                  const overdue = isOverdueMoreThan3Days(item.occurredAt, item.status);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onSelectIntervention(item)}
                      className="w-full text-start bg-white/90 dark:bg-[#0e1b33]/90 border border-blue-200 dark:border-blue-800 rounded-2xl p-4 hover:border-blue-500 transition-colors space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <PriorityLabel priority={item.priority} lang={lang} />
                        <div className="flex items-center gap-2">
                          {overdue && (
                            <span className="text-xs font-extrabold text-red-600 dark:text-red-400">
                              {t.alertOverdue3d}
                            </span>
                          )}
                          <StatusLabel status={item.status} lang={lang} />
                        </div>
                      </div>
                      <div className="flex items-baseline justify-between gap-2">
                        <h3 className="text-base font-extrabold text-slate-950 dark:text-white truncate">
                          {item.equipmentName}
                        </h3>
                        <span className="text-xs font-mono-tabular font-bold text-blue-700 dark:text-blue-300 shrink-0">
                          {new Date(item.occurredAt).toLocaleDateString(
                            lang === 'fr' ? 'fr-FR' : 'ar-MA'
                          )}
                        </span>
                      </div>
                      <p className="text-sm font-semibold text-slate-800 dark:text-slate-200 line-clamp-2">
                        {item.problem}
                      </p>
                      <p className="text-xs font-bold text-slate-600 dark:text-blue-200">
                        {item.location} · {item.workerNames.join(', ')}
                      </p>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Tab 2: Alerts */}
        {activeTab === 'alerts' && (
          <div>
            {alerts.length === 0 ? (
              <div className="p-6 rounded-2xl bg-white/90 dark:bg-[#0e1b33]/90 border border-blue-200 dark:border-blue-800 text-sm font-bold text-slate-700 dark:text-blue-200">
                {t.noAlerts}
              </div>
            ) : (
              <div className="bg-white/90 dark:bg-[#0e1b33]/90 border border-blue-200 dark:border-blue-800 rounded-2xl divide-y divide-blue-100 dark:divide-blue-900">
                {alerts.map((alert) => {
                  const target = interventions.find((i) => i.id === alert.interventionId);
                  return (
                    <button
                      key={alert.id}
                      type="button"
                      onClick={() => target && onSelectIntervention(target)}
                      className="w-full text-start p-4 hover:bg-blue-50 dark:hover:bg-blue-950/60 transition-colors space-y-1"
                    >
                      <p
                        className={`text-sm font-extrabold ${
                          alert.severity === 'critical'
                            ? 'text-red-600 dark:text-red-400'
                            : alert.severity === 'warning'
                            ? 'text-amber-700 dark:text-amber-300'
                            : 'text-blue-700 dark:text-blue-300'
                        }`}
                      >
                        {alert.title}
                      </p>
                      <p className="text-xs font-semibold text-slate-800 dark:text-slate-200 line-clamp-2">
                        {alert.detail}
                      </p>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Tab 3: Tasks by Worker */}
        {activeTab === 'workers' && (
          <div className="bg-white/90 dark:bg-[#0e1b33]/90 border border-blue-200 dark:border-blue-800 rounded-2xl divide-y divide-blue-100 dark:divide-blue-900">
            {tasksByWorker.map(({ worker, tasks: wt }) => (
              <div key={worker.id} className="p-4 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-base font-extrabold text-slate-950 dark:text-white truncate">
                    {worker.name}
                  </p>
                  <p className="text-xs font-bold text-slate-600 dark:text-blue-200 truncate">
                    {worker.role === 'manager' ? t.roleManager : t.roleWorker}
                    {worker.specialty ? ` · ${worker.specialty}` : ''}
                  </p>
                </div>
                <span className="font-mono-tabular text-lg font-extrabold text-blue-700 dark:text-blue-300 shrink-0">
                  {wt.length}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
