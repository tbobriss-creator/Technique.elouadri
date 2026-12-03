import React, { useMemo, useState } from 'react';
import { Plus, Search } from 'lucide-react';
import { getT } from '../i18n/translations';
import { Intervention, InterventionStatus, Language } from '../types/models';
import { isOverdueMoreThan3Days, sortByOperationalPriority } from '../utils/priority';
import { PriorityLabel, StatusLabel } from './StatusBadge';

interface InterventionsListViewProps {
  lang: Language;
  interventions: Intervention[];
  initialFilter?: 'all' | 'open' | InterventionStatus;
  onNewIntervention: () => void;
  onSelectIntervention: (item: Intervention) => void;
}

export const InterventionsListView: React.FC<InterventionsListViewProps> = ({
  lang,
  interventions,
  initialFilter = 'all',
  onNewIntervention,
  onSelectIntervention,
}) => {
  const t = getT(lang);
  const [filter, setFilter] = useState<'all' | InterventionStatus>(initialFilter);
  const [search, setSearch] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sortByOperationalPriority(interventions).filter((item) => {
      if (filter === 'open') {
        if (item.status === 'completed') return false;
      } else if (filter !== 'all' && item.status !== filter) {
        return false;
      }
      if (!q) return true;
      return (
        item.equipmentName.toLowerCase().includes(q) ||
        item.equipmentCode.toLowerCase().includes(q) ||
        item.location.toLowerCase().includes(q) ||
        item.problem.toLowerCase().includes(q) ||
        item.workerNames.some((w) => w.toLowerCase().includes(q))
      );
    });
  }, [interventions, filter, search]);

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <h1 className="text-xl sm:text-2xl font-extrabold text-slate-950 dark:text-white">
          {t.navInterventions}
        </h1>
        <button
          type="button"
          onClick={onNewIntervention}
          className="min-h-[48px] px-5 inline-flex items-center justify-center gap-2 rounded-xl bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-sm font-extrabold"
        >
          <Plus className="w-5 h-5" />
          <span>{t.shortcutLogIntervention}</span>
        </button>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {(['all', 'open', 'new', 'in_progress', 'needs_review', 'completed'] as const).map(
          (tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setFilter(tab)}
              className={`min-h-[40px] px-3.5 rounded-xl text-xs font-extrabold transition-colors whitespace-nowrap ${
                filter === tab
                  ? 'bg-blue-700 dark:bg-blue-600 text-white'
                  : 'bg-white dark:bg-[#0e1b33] border border-blue-200 dark:border-blue-800 text-slate-950 dark:text-blue-100 hover:bg-blue-50 dark:hover:bg-blue-950'
              }`}
            >
              {tab === 'all' ? t.filterAll : tab === 'open' ? t.filterOpen : t.statuses[tab]}
            </button>
          )
        )}
      </div>

      <div className="relative">
        <Search className="w-4 h-4 text-blue-700 dark:text-blue-300 absolute top-3.5 start-3.5" />
        <input
          type="text"
          placeholder={t.searchPlaceholder}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full min-h-[46px] rounded-xl border border-blue-200 dark:border-blue-800 bg-white dark:bg-[#0e1b33] text-slate-950 dark:text-white ps-10 pe-4 text-sm font-semibold"
        />
      </div>

      {filtered.length === 0 ? (
        <div className="p-8 rounded-2xl bg-white dark:bg-[#0e1b33] border border-blue-200 dark:border-blue-800 text-center space-y-3">
          <p className="text-base font-bold text-slate-800 dark:text-blue-100">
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
          {filtered.map((item) => {
            const overdue = isOverdueMoreThan3Days(item.occurredAt, item.status);
            return (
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
                      {item.equipmentCode || '-'} · {item.location} · {item.workerNames.join(', ')}
                    </p>
                  </div>
                  <StatusLabel status={item.status} lang={lang} />
                </div>
                <p className="text-sm font-semibold text-slate-800 dark:text-slate-200 line-clamp-2">
                  {item.problem}
                </p>
                <div className="flex items-center justify-between text-xs pt-1 border-t border-blue-100 dark:border-blue-900">
                  <PriorityLabel priority={item.priority} lang={lang} />
                  <span
                    className={`font-mono-tabular font-bold ${
                      overdue ? 'text-red-600 dark:text-red-400' : 'text-slate-600 dark:text-blue-200'
                    }`}
                  >
                    {new Date(item.occurredAt).toLocaleString(lang === 'fr' ? 'fr-FR' : 'ar-MA', {
                      dateStyle: 'short',
                      timeStyle: 'short',
                    })}
                    {overdue ? ` · ${t.alertOverdue3d}` : ''}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
