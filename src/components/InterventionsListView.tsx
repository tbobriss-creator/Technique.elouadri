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
        <h1 className="text-xl font-bold text-slate-900">{t.navInterventions}</h1>
        <button
          type="button"
          onClick={onNewIntervention}
          className="min-h-[48px] px-5 inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 text-white text-sm font-bold hover:bg-slate-800"
        >
          <Plus className="w-5 h-5" />
          <span>{t.shortcutLogIntervention}</span>
        </button>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {(['all', 'open', 'new', 'in_progress', 'needs_review', 'completed'] as const).map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setFilter(tab)}
            className={`min-h-[40px] px-3.5 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap ${
              filter === tab
                ? 'bg-slate-900 text-white'
                : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            {tab === 'all' ? t.filterAll : tab === 'open' ? t.filterOpen : t.statuses[tab]}
          </button>
        ))}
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

      {filtered.length === 0 ? (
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
          {filtered.map((item) => {
            const overdue = isOverdueMoreThan3Days(item.occurredAt, item.status);
            return (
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
                      {item.equipmentCode || '-'} · {item.location} · {item.workerNames.join(', ')}
                    </p>
                  </div>
                  <StatusLabel status={item.status} lang={lang} />
                </div>
                <p className="text-sm text-slate-700 line-clamp-2">{item.problem}</p>
                <div className="flex items-center justify-between text-xs pt-1 border-t border-slate-100">
                  <PriorityLabel priority={item.priority} lang={lang} />
                  <span className={`font-mono-tabular ${overdue ? 'text-red-700 font-bold' : 'text-slate-500'}`}>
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
