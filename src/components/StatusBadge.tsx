import React from 'react';
import { AlertCircle, CheckCircle2, Clock, Eye, Wrench } from 'lucide-react';
import { InterventionStatus, Language, PriorityLevel } from '../types/models';
import { getT } from '../i18n/translations';

export const StatusLabel: React.FC<{ status: InterventionStatus; lang: Language }> = ({ status, lang }) => {
  const t = getT(lang);
  const label = t.statuses[status] || status;

  switch (status) {
    case 'completed':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 whitespace-nowrap">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          <span>{label}</span>
        </span>
      );
    case 'needs_review':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700 whitespace-nowrap">
          <Eye className="w-3.5 h-3.5 shrink-0" />
          <span>{label}</span>
        </span>
      );
    case 'open':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-700 whitespace-nowrap">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          <span>{label}</span>
        </span>
      );
    case 'in_progress':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-700 whitespace-nowrap">
          <Wrench className="w-3.5 h-3.5 shrink-0" />
          <span>{label}</span>
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 whitespace-nowrap">
          <Clock className="w-3.5 h-3.5 shrink-0" />
          <span>{label}</span>
        </span>
      );
  }
};

export const PriorityLabel: React.FC<{ priority: PriorityLevel; lang: Language }> = ({ priority, lang }) => {
  const t = getT(lang);
  const label = t.priorities[priority] || priority;

  if (priority === 'critical_compressor') {
    return <span className="text-xs font-bold text-red-700">{label}</span>;
  }
  if (priority === 'high_safety') {
    return <span className="text-xs font-bold text-orange-700">{label}</span>;
  }
  if (priority === 'high_service') {
    return <span className="text-xs font-semibold text-amber-700">{label}</span>;
  }
  return <span className="text-xs font-medium text-slate-500">{label}</span>;
};
