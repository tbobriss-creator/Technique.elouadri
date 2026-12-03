import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Edit3,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import { getT } from '../i18n/translations';
import {
  AuditLogEntry,
  EquipmentType,
  Intervention,
  Language,
  UserRole,
} from '../types/models';
import { getMissingInfoReasons, isOverdueMoreThan3Days } from '../utils/priority';
import { PriorityLabel, StatusLabel } from './StatusBadge';

interface InterventionDetailModalProps {
  lang: Language;
  role: UserRole;
  currentUid: string;
  currentUserName: string;
  intervention: Intervention;
  onClose: () => void;
  onEdit: () => void;
  onManagerAction: (
    id: string,
    updates: Partial<Intervention>,
    auditEntry: AuditLogEntry
  ) => Promise<void>;
  onDelete?: (id: string) => Promise<void>;
}

export const InterventionDetailModal: React.FC<InterventionDetailModalProps> = ({
  lang,
  role,
  currentUid,
  currentUserName,
  intervention,
  onClose,
  onEdit,
  onManagerAction,
  onDelete,
}) => {
  const t = getT(lang);
  const [managerComment, setManagerComment] = useState(intervention.managerComment || '');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);

  const missingInfo = getMissingInfoReasons(intervention, lang);
  const overdue = isOverdueMoreThan3Days(intervention.occurredAt, intervention.status);

  const formatDate = (iso: string) => {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleString(lang === 'fr' ? 'fr-FR' : 'ar-MA', {
      dateStyle: 'medium',
      timeStyle: 'short',
    });
  };

  const handleReturnToWorker = async () => {
    setBusy(true);
    try {
      await onManagerAction(
        intervention.id,
        {
          status: 'needs_review',
          returnedToWorker: true,
          managerComment: managerComment.trim() || (lang === 'fr' ? 'Merci de compléter les informations.' : 'يرجى إكمال المعلومات الناقصة.'),
        },
        {
          actorUid: currentUid,
          actorName: currentUserName,
          actorRole: role,
          action: lang === 'fr' ? 'Renvoyé au technicien' : 'إرجاع للعامل لإكمال المعلومات',
          timestampIso: new Date().toISOString(),
          note: managerComment.trim(),
        }
      );
      onClose();
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmClosure = async () => {
    setBusy(true);
    try {
      await onManagerAction(
        intervention.id,
        {
          status: 'completed',
          returnedToWorker: false,
          closedByName: currentUserName,
          managerComment: managerComment.trim(),
        },
        {
          actorUid: currentUid,
          actorName: currentUserName,
          actorRole: role,
          action: lang === 'fr' ? 'Clôture confirmée par le responsable' : 'تأكيد إغلاق التدخل من طرف الرئيس',
          timestampIso: new Date().toISOString(),
          note: managerComment.trim(),
        }
      );
      onClose();
    } finally {
      setBusy(false);
    }
  };

  const canWorkerEdit = role === 'worker' && intervention.status !== 'completed';

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4">
      <div className="bg-white w-full sm:max-w-2xl max-h-[94vh] rounded-t-3xl sm:rounded-2xl border border-slate-200 flex flex-col overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h2 className="text-lg font-bold text-slate-900 truncate">{intervention.equipmentName}</h2>
            <p className="text-xs text-slate-500 font-mono-tabular">
              {intervention.equipmentCode || '-'} · {intervention.location} · {formatDate(intervention.occurredAt)}
            </p>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            {(role === 'manager' || canWorkerEdit) && (
              <button
                type="button"
                onClick={onEdit}
                className="min-h-[44px] px-3 inline-flex items-center gap-1.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Edit3 className="w-4 h-4" />
                <span>{t.edit}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="overflow-y-auto p-5 space-y-5">
          {/* Status & Priority strip */}
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
            <div className="flex items-center gap-3">
              <StatusLabel status={intervention.status} lang={lang} />
              <span aria-hidden="true" className="text-slate-300">·</span>
              <PriorityLabel priority={intervention.priority} lang={lang} />
            </div>
            <div className="text-xs text-slate-600">
              {t.equipmentTypes[(intervention.equipmentType as EquipmentType)] || intervention.equipmentType}
              {overdue && (
                <span className="ms-2 font-bold text-red-700">· {t.alertOverdue3d}</span>
              )}
            </div>
          </div>

          {intervention.returnedToWorker && intervention.managerComment && (
            <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 space-y-1">
              <p className="text-xs font-bold text-amber-800">{t.managerCommentLabel}</p>
              <p className="text-sm text-amber-900">{intervention.managerComment}</p>
            </div>
          )}

          {missingInfo.length > 0 && intervention.status !== 'completed' && (
            <div className="p-3.5 rounded-xl bg-orange-50 border border-orange-200 flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-orange-700 mt-0.5 shrink-0" />
              <div className="text-xs text-orange-900">
                <p className="font-bold">{t.alertMissingInfo}</p>
                <p>{missingInfo.join(' · ')}</p>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
            <div>
              <p className="text-xs font-semibold text-slate-500">{t.fieldWorkers}</p>
              <p className="font-medium text-slate-900 mt-0.5">{intervention.workerNames.join('، ')}</p>
            </div>
            <div>
              <p className="text-xs font-semibold text-slate-500">{t.fieldServiceImpact}</p>
              <p className="font-medium text-slate-900 mt-0.5">
                {t.serviceImpacts[intervention.serviceImpact]}
                {intervention.safetyRisk ? ` · ${t.fieldSafetyRisk}` : ''}
              </p>
            </div>
          </div>

          <div className="space-y-1">
            <p className="text-xs font-semibold text-slate-500">{t.fieldProblem}</p>
            <p className="text-sm text-slate-900 whitespace-pre-wrap bg-slate-50 p-3.5 rounded-xl border border-slate-200">
              {intervention.problem}
            </p>
          </div>

          {intervention.measurements.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-semibold text-slate-500">{t.fieldMeasurements}</p>
              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <table className="w-full text-sm">
                  <tbody className="divide-y divide-slate-100">
                    {intervention.measurements.map((m, idx) => (
                      <tr key={idx}>
                        <td className="px-3.5 py-2.5 text-slate-700 font-medium">{m.label}</td>
                        <td className="px-3.5 py-2.5 font-mono-tabular font-bold text-slate-900 text-end">
                          {m.value} <span className="font-normal text-slate-500">{m.unit}</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {intervention.checksAndWork && (
            <div className="space-y-1">
              <p className="text-xs font-semibold text-slate-500">{t.fieldChecksAndWork}</p>
              <p className="text-sm text-slate-800 whitespace-pre-wrap">{intervention.checksAndWork}</p>
            </div>
          )}

          {intervention.spareParts.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-slate-500">{t.fieldSpareParts}</p>
              <ul className="divide-y divide-slate-100 border border-slate-200 rounded-xl">
                {intervention.spareParts.map((part, idx) => (
                  <li key={idx} className="px-3.5 py-2 text-sm flex items-center justify-between">
                    <span className="text-slate-800">{part.name}</span>
                    <span className="font-mono-tabular text-slate-600">
                      {part.quantity} {part.unit}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {intervention.photos.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-semibold text-slate-500">{t.fieldPhotos}</p>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {intervention.photos.map((src, idx) => (
                  <img
                    key={idx}
                    src={src}
                    alt={`intervention-photo-${idx + 1}`}
                    className="w-full aspect-square object-cover rounded-xl border border-slate-200"
                  />
                ))}
              </div>
            </div>
          )}

          {intervention.audioRecording && (
            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-slate-500">{t.fieldAudio}</p>
              <audio controls src={intervention.audioRecording} className="w-full h-10" />
            </div>
          )}

          {intervention.aiMediaSummaryText && (
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
              <p className="text-xs font-bold text-slate-800">{t.aiSummaryTitle}</p>
              <p className="text-[11px] text-amber-700">{t.aiSummaryNotice}</p>
              <p className="text-xs text-slate-700 whitespace-pre-wrap">{intervention.aiMediaSummaryText}</p>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm border-t border-slate-200 pt-4">
            <div>
              <p className="text-xs font-semibold text-slate-500">{t.fieldReturnedToService}</p>
              <p className="font-semibold text-slate-900 mt-0.5">
                {t.returnedToServiceLabels[intervention.returnedToService]}
              </p>
            </div>
            <div>
              <p className="text-xs font-semibold text-slate-500">{t.fieldResult}</p>
              <p className="text-slate-800 mt-0.5">{intervention.result || '-'}</p>
            </div>
          </div>

          {intervention.remainingOpen && (
            <div>
              <p className="text-xs font-semibold text-slate-500">{t.fieldRemainingOpen}</p>
              <p className="text-sm text-red-700 mt-0.5 whitespace-pre-wrap">{intervention.remainingOpen}</p>
            </div>
          )}

          {/* Manager Review Controls */}
          {role === 'manager' && (
            <div className="border-t border-slate-200 pt-4 space-y-3">
              <p className="text-sm font-bold text-slate-900">{t.managerReviewSection}</p>
              <textarea
                rows={2}
                placeholder={t.managerCommentLabel}
                value={managerComment}
                onChange={(e) => setManagerComment(e.target.value)}
                className="w-full rounded-xl border border-slate-300 p-3 text-sm"
              />
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleReturnToWorker}
                  className="flex-1 min-h-[48px] px-4 inline-flex items-center justify-center gap-2 rounded-xl border border-amber-300 bg-amber-50 text-amber-900 text-xs font-bold hover:bg-amber-100 disabled:opacity-60"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>{t.returnToWorkerBtn}</span>
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleConfirmClosure}
                  className="flex-1 min-h-[48px] px-4 inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-700 text-white text-xs font-bold hover:bg-emerald-800 disabled:opacity-60"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{t.confirmClosureBtn}</span>
                </button>
              </div>

              {onDelete && (
                <div className="pt-2">
                  {!confirmDelete ? (
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(true)}
                      className="min-h-[40px] px-3 inline-flex items-center gap-1.5 text-xs font-semibold text-red-600 hover:bg-red-50 rounded-lg"
                    >
                      <Trash2 className="w-4 h-4" />
                      <span>{t.delete}</span>
                    </button>
                  ) : (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={async () => {
                          setBusy(true);
                          await onDelete(intervention.id);
                          onClose();
                        }}
                        className="min-h-[40px] px-3 rounded-lg bg-red-600 text-white text-xs font-bold"
                      >
                        {t.confirmDelete}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(false)}
                        className="min-h-[40px] px-3 rounded-lg border border-slate-300 text-xs font-semibold"
                      >
                        {t.cancel}
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Audit Log */}
          {intervention.auditLog.length > 0 && (
            <div className="border-t border-slate-200 pt-4 space-y-2">
              <p className="text-xs font-bold text-slate-600">{t.auditLogTitle}</p>
              <ul className="space-y-1.5 text-xs text-slate-600">
                {intervention.auditLog.map((entry, idx) => (
                  <li key={idx} className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 px-3 py-2 rounded-lg">
                    <span>
                      <strong className="text-slate-900">{entry.actorName}</strong> · {entry.action}
                      {entry.note ? ` (${entry.note})` : ''}
                    </span>
                    <span className="font-mono-tabular text-slate-500">{formatDate(entry.timestampIso)}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
