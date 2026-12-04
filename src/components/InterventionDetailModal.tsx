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
import { evaluateMeasurement } from '../utils/measurementThresholds';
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
          managerComment:
            managerComment.trim() ||
            (lang === 'fr'
              ? 'Merci de compléter les informations.'
              : 'يرجى إكمال المعلومات الناقصة.'),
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
          action:
            lang === 'fr'
              ? 'Clôture confirmée par le responsable'
              : 'تأكيد إغلاق التدخل من طرف الرئيس',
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
    <div className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4">
      <div className="bg-white dark:bg-[#0e1b33] w-full sm:max-w-2xl max-h-[94vh] rounded-t-3xl sm:rounded-2xl border border-blue-200 dark:border-blue-800 flex flex-col overflow-hidden">
        <div className="px-5 py-4 bg-blue-700 dark:bg-blue-900 text-white flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h2 className="text-lg font-extrabold truncate">{intervention.equipmentName}</h2>
            <p className="text-xs font-bold text-blue-100 font-mono-tabular">
              {intervention.equipmentCode || '-'} · {intervention.location} ·{' '}
              {formatDate(intervention.occurredAt)}
            </p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {(role === 'manager' || canWorkerEdit) && (
              <button
                type="button"
                onClick={onEdit}
                className="min-h-[44px] px-3.5 inline-flex items-center gap-1.5 rounded-xl bg-white text-blue-700 text-xs font-extrabold hover:bg-blue-50"
              >
                <Edit3 className="w-4 h-4" />
                <span>{t.edit}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-blue-800/70 hover:bg-blue-800 text-white"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="overflow-y-auto p-5 space-y-5">
          {/* Status & Priority strip */}
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-blue-100 dark:border-blue-900">
            <div className="flex items-center gap-3">
              <StatusLabel status={intervention.status} lang={lang} />
              <span aria-hidden="true" className="text-blue-300 dark:text-blue-700">
                ·
              </span>
              <PriorityLabel priority={intervention.priority} lang={lang} />
            </div>
            <div className="text-xs font-bold text-slate-700 dark:text-blue-200">
              {t.equipmentTypes[intervention.equipmentType as EquipmentType] ||
                intervention.equipmentType}
              {overdue && (
                <span className="ms-2 font-extrabold text-red-600 dark:text-red-400">
                  · {t.alertOverdue3d}
                </span>
              )}
            </div>
          </div>

          {intervention.returnedToWorker && intervention.managerComment && (
            <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 space-y-1">
              <p className="text-xs font-extrabold text-amber-800 dark:text-amber-300">
                {t.managerCommentLabel}
              </p>
              <p className="text-sm font-medium text-amber-900 dark:text-amber-100">
                {intervention.managerComment}
              </p>
            </div>
          )}

          {missingInfo.length > 0 && intervention.status !== 'completed' && (
            <div className="p-3.5 rounded-xl bg-orange-50 dark:bg-orange-950/50 border border-orange-200 dark:border-orange-800 flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-orange-700 dark:text-orange-400 mt-0.5 shrink-0" />
              <div className="text-xs text-orange-900 dark:text-orange-200">
                <p className="font-extrabold">{t.alertMissingInfo}</p>
                <p className="font-medium">{missingInfo.join(' · ')}</p>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
            <div>
              <p className="text-xs font-bold text-blue-700 dark:text-blue-300">{t.fieldWorkers}</p>
              <p className="font-extrabold text-slate-950 dark:text-white mt-0.5">
                {intervention.workerNames.join('، ')}
              </p>
            </div>
            <div>
              <p className="text-xs font-bold text-blue-700 dark:text-blue-300">
                {t.fieldServiceImpact}
              </p>
              <p className="font-extrabold text-slate-950 dark:text-white mt-0.5">
                {t.serviceImpacts[intervention.serviceImpact]}
                {intervention.safetyRisk ? ` · ${t.fieldSafetyRisk}` : ''}
              </p>
            </div>
          </div>

          <div className="space-y-1">
            <p className="text-xs font-bold text-blue-700 dark:text-blue-300">{t.fieldProblem}</p>
            <p className="text-sm font-medium text-slate-950 dark:text-white whitespace-pre-wrap bg-blue-50/50 dark:bg-[#071121] p-3.5 rounded-xl border border-blue-200 dark:border-blue-800">
              {intervention.problem}
            </p>
          </div>

          {intervention.measurements.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-bold text-blue-700 dark:text-blue-300">
                {t.fieldMeasurements}
              </p>
              <div className="border border-blue-200 dark:border-blue-800 rounded-xl overflow-hidden">
                <table className="w-full text-sm">
                  <tbody className="divide-y divide-blue-100 dark:divide-blue-900">
                    {intervention.measurements.map((m, idx) => {
                      const evalRes = evaluateMeasurement(m.label, m.value, m.unit, lang);
                      return (
                        <tr key={idx}>
                          <td className="px-3.5 py-2.5 text-slate-800 dark:text-blue-100 font-bold">
                            <span>{m.label}</span>
                            {evalRes.severity !== 'normal' && evalRes.hint && (
                              <p
                                className={`text-[11px] font-extrabold mt-0.5 ${
                                  evalRes.severity === 'critical'
                                    ? 'text-red-600 dark:text-red-400'
                                    : 'text-amber-700 dark:text-amber-300'
                                }`}
                              >
                                ⚠ {evalRes.hint}
                              </p>
                            )}
                          </td>
                          <td
                            className={`px-3.5 py-2.5 font-mono-tabular font-extrabold text-end ${
                              evalRes.severity === 'critical'
                                ? 'text-red-600 dark:text-red-400'
                                : evalRes.severity === 'warning'
                                ? 'text-amber-700 dark:text-amber-300'
                                : 'text-slate-950 dark:text-white'
                            }`}
                          >
                            {m.value}{' '}
                            <span className="font-semibold text-blue-700 dark:text-blue-300">
                              {m.unit}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {intervention.checksAndWork && (
            <div className="space-y-1">
              <p className="text-xs font-bold text-blue-700 dark:text-blue-300">
                {t.fieldChecksAndWork}
              </p>
              <p className="text-sm font-medium text-slate-900 dark:text-slate-100 whitespace-pre-wrap">
                {intervention.checksAndWork}
              </p>
            </div>
          )}

          {intervention.spareParts.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-xs font-bold text-blue-700 dark:text-blue-300">
                {t.fieldSpareParts}
              </p>
              <ul className="divide-y divide-blue-100 dark:divide-blue-900 border border-blue-200 dark:border-blue-800 rounded-xl">
                {intervention.spareParts.map((part, idx) => (
                  <li key={idx} className="px-3.5 py-2 text-sm flex items-center justify-between">
                    <span className="font-bold text-slate-950 dark:text-white">{part.name}</span>
                    <span className="font-mono-tabular font-bold text-blue-700 dark:text-blue-300">
                      {part.quantity} {part.unit}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {intervention.photos.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-bold text-blue-700 dark:text-blue-300">{t.fieldPhotos}</p>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {intervention.photos.map((src, idx) => (
                  <img
                    key={idx}
                    src={src}
                    alt={`intervention-photo-${idx + 1}`}
                    className="w-full aspect-square object-cover rounded-xl border border-blue-200 dark:border-blue-800"
                  />
                ))}
              </div>
            </div>
          )}

          {intervention.audioRecording && (
            <div className="space-y-1.5">
              <p className="text-xs font-bold text-blue-700 dark:text-blue-300">{t.fieldAudio}</p>
              <audio controls src={intervention.audioRecording} className="w-full h-10" />
            </div>
          )}

          {intervention.aiMediaSummaryText && (
            <div className="p-3.5 rounded-xl bg-blue-50 dark:bg-[#071121] border border-blue-200 dark:border-blue-800 space-y-1">
              <p className="text-xs font-extrabold text-slate-950 dark:text-white">
                {t.aiSummaryTitle}
              </p>
              <p className="text-[11px] font-bold text-amber-700 dark:text-amber-300">
                {t.aiSummaryNotice}
              </p>
              <p className="text-xs font-medium text-slate-800 dark:text-blue-100 whitespace-pre-wrap">
                {intervention.aiMediaSummaryText}
              </p>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm border-t border-blue-100 dark:border-blue-900 pt-4">
            <div>
              <p className="text-xs font-bold text-blue-700 dark:text-blue-300">
                {t.fieldReturnedToService}
              </p>
              <p className="font-extrabold text-slate-950 dark:text-white mt-0.5">
                {t.returnedToServiceLabels[intervention.returnedToService]}
              </p>
            </div>
            <div>
              <p className="text-xs font-bold text-blue-700 dark:text-blue-300">{t.fieldResult}</p>
              <p className="font-medium text-slate-900 dark:text-slate-100 mt-0.5">
                {intervention.result || '-'}
              </p>
            </div>
          </div>

          {intervention.remainingOpen && (
            <div>
              <p className="text-xs font-bold text-blue-700 dark:text-blue-300">
                {t.fieldRemainingOpen}
              </p>
              <p className="text-sm font-bold text-red-600 dark:text-red-400 mt-0.5 whitespace-pre-wrap">
                {intervention.remainingOpen}
              </p>
            </div>
          )}

          {/* Manager Review Controls */}
          {role === 'manager' && (
            <div className="border-t border-blue-100 dark:border-blue-900 pt-4 space-y-3">
              <p className="text-sm font-extrabold text-slate-950 dark:text-white">
                {t.managerReviewSection}
              </p>
              <textarea
                rows={2}
                placeholder={t.managerCommentLabel}
                value={managerComment}
                onChange={(e) => setManagerComment(e.target.value)}
                className="w-full rounded-xl border border-blue-200 dark:border-blue-800 bg-white dark:bg-[#071121] text-slate-950 dark:text-white p-3 text-sm font-medium"
              />
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleReturnToWorker}
                  className="flex-1 min-h-[48px] px-4 inline-flex items-center justify-center gap-2 rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/60 text-amber-900 dark:text-amber-200 text-xs font-extrabold hover:bg-amber-100 disabled:opacity-60"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>{t.returnToWorkerBtn}</span>
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleConfirmClosure}
                  className="flex-1 min-h-[48px] px-4 inline-flex items-center justify-center gap-2 rounded-xl bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 text-white text-xs font-extrabold disabled:opacity-60"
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
                      className="min-h-[40px] px-3 inline-flex items-center gap-1.5 text-xs font-bold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50 rounded-lg"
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
                        className="min-h-[40px] px-3 rounded-lg bg-red-600 text-white text-xs font-extrabold"
                      >
                        {t.confirmDelete}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(false)}
                        className="min-h-[40px] px-3 rounded-lg border border-blue-200 dark:border-blue-800 bg-white dark:bg-[#071121] text-slate-950 dark:text-white text-xs font-bold"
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
            <div className="border-t border-blue-100 dark:border-blue-900 pt-4 space-y-2">
              <p className="text-xs font-extrabold text-blue-700 dark:text-blue-300">
                {t.auditLogTitle}
              </p>
              <ul className="space-y-1.5 text-xs text-slate-800 dark:text-blue-100">
                {intervention.auditLog.map((entry, idx) => (
                  <li
                    key={idx}
                    className="flex flex-wrap items-center justify-between gap-2 bg-blue-50/50 dark:bg-[#071121] border border-blue-100 dark:border-blue-900 px-3 py-2 rounded-lg"
                  >
                    <span>
                      <strong className="text-slate-950 dark:text-white">{entry.actorName}</strong> ·{' '}
                      {entry.action}
                      {entry.note ? ` (${entry.note})` : ''}
                    </span>
                    <span className="font-mono-tabular font-bold text-blue-700 dark:text-blue-300">
                      {formatDate(entry.timestampIso)}
                    </span>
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
