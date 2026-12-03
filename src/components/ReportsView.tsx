import React, { useMemo, useState } from 'react';
import { Download, Printer, Upload } from 'lucide-react';
import { getT } from '../i18n/translations';
import {
  Equipment,
  Intervention,
  Language,
  TaskItem,
  TeamRosterMember,
} from '../types/models';
import {
  buildBackupPayload,
  restoreBackupPayload,
  WorkspaceBackupPayload,
} from '../utils/firestoreService';
import { isOverdueMoreThan3Days } from '../utils/priority';
import { StatusLabel } from './StatusBadge';

interface ReportsViewProps {
  lang: Language;
  equipmentList: Equipment[];
  tasks: TaskItem[];
  interventions: Intervention[];
  rosterList: TeamRosterMember[];
  allowedEmails: string[];
  managerUid: string;
}

export const ReportsView: React.FC<ReportsViewProps> = ({
  lang,
  equipmentList,
  tasks,
  interventions,
  rosterList,
  allowedEmails,
  managerUid,
}) => {
  const t = getT(lang);
  const [period, setPeriod] = useState<'daily' | 'weekly'>('daily');
  const [anchorDate, setAnchorDate] = useState(new Date().toISOString().slice(0, 10));
  const [restoreMessage, setRestoreMessage] = useState<string | null>(null);
  const [restoreError, setRestoreError] = useState<string | null>(null);

  const reportData = useMemo(() => {
    const endMs = new Date(`${anchorDate}T23:59:59`).getTime();
    const startMs =
      period === 'daily'
        ? new Date(`${anchorDate}T00:00:00`).getTime()
        : endMs - 7 * 24 * 60 * 60 * 1000;

    const inWindow = interventions.filter((i) => {
      const ts = Date.parse(i.occurredAt);
      return !Number.isNaN(ts) && ts >= startMs && ts <= endMs;
    });

    const completedWork = inWindow.filter((i) => i.status === 'completed');
    const workerSet = new Set<string>();
    inWindow.forEach((i) => i.workerNames.forEach((w) => workerSet.add(w)));

    const measurementsList = inWindow.flatMap((i) =>
      i.measurements.map((m) => ({
        equipmentName: i.equipmentName,
        occurredAt: i.occurredAt,
        label: m.label,
        value: m.value,
        unit: m.unit,
      }))
    );

    const openAndOverdue = interventions.filter((i) => i.status !== 'completed');
    const overdueOnly = openAndOverdue.filter((i) =>
      isOverdueMoreThan3Days(i.occurredAt, i.status)
    );

    const freqMap = new Map<string, { equipmentName: string; count: number; samples: string[] }>();
    interventions.forEach((i) => {
      const key = i.equipmentName || i.equipmentCode || 'Unknown';
      const entry = freqMap.get(key) || { equipmentName: i.equipmentName, count: 0, samples: [] };
      entry.count += 1;
      if (entry.samples.length < 3) entry.samples.push(i.problem.slice(0, 80));
      freqMap.set(key, entry);
    });
    const recurringFaults = Array.from(freqMap.values())
      .filter((x) => x.count >= 2)
      .sort((a, b) => b.count - a.count);

    return {
      inWindow,
      completedWork,
      workers: Array.from(workerSet),
      measurementsList,
      openAndOverdue,
      overdueOnly,
      recurringFaults,
    };
  }, [interventions, period, anchorDate]);

  const handleExportBackup = () => {
    const payload = buildBackupPayload(equipmentList, tasks, interventions, rosterList);
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `froidops-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportBackup = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setRestoreError(null);
    setRestoreMessage(null);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as WorkspaceBackupPayload;
      const res = await restoreBackupPayload(parsed, allowedEmails, managerUid);
      setRestoreMessage(
        lang === 'fr'
          ? `Restauration réussie (${res.restoredCount} éléments).`
          : `تم استرجاع النسخة الاحتياطية بنجاح (${res.restoredCount} سجل).`
      );
    } catch (err) {
      setRestoreError(err instanceof Error ? err.message : 'Invalid backup file');
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 no-print">
        <h1 className="text-xl font-bold text-slate-900">{t.reportsTitle}</h1>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex p-1 bg-slate-100 rounded-xl">
            <button
              type="button"
              onClick={() => setPeriod('daily')}
              className={`min-h-[38px] px-3 rounded-lg text-xs font-semibold ${
                period === 'daily' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              {t.reportDaily}
            </button>
            <button
              type="button"
              onClick={() => setPeriod('weekly')}
              className={`min-h-[38px] px-3 rounded-lg text-xs font-semibold ${
                period === 'weekly' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              {t.reportWeekly}
            </button>
          </div>

          <input
            type="date"
            value={anchorDate}
            onChange={(e) => setAnchorDate(e.target.value)}
            className="min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 text-sm font-mono-tabular"
          />

          <button
            type="button"
            onClick={() => window.print()}
            className="min-h-[42px] px-4 inline-flex items-center gap-2 rounded-xl bg-slate-900 text-white text-xs font-bold hover:bg-slate-800"
          >
            <Printer className="w-4 h-4" />
            <span>{t.reportPrint}</span>
          </button>
        </div>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <p className="text-xs font-semibold text-slate-500">{t.reportCompletedWork}</p>
          <p className="text-2xl font-bold font-mono-tabular text-emerald-700 mt-1">
            {reportData.completedWork.length}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <p className="text-xs font-semibold text-slate-500">{t.reportParticipatingWorkers}</p>
          <p className="text-2xl font-bold font-mono-tabular text-slate-900 mt-1">
            {reportData.workers.length}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <p className="text-xs font-semibold text-slate-500">{t.reportMeasurements}</p>
          <p className="text-2xl font-bold font-mono-tabular text-sky-700 mt-1">
            {reportData.measurementsList.length}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <p className="text-xs font-semibold text-slate-500">{t.dashboardOverdue}</p>
          <p className="text-2xl font-bold font-mono-tabular text-red-700 mt-1">
            {reportData.overdueOnly.length}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Completed & Participating Workers */}
        <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
          <div>
            <h2 className="text-base font-bold text-slate-900">{t.reportParticipatingWorkers}</h2>
            <p className="text-sm text-slate-700 mt-1">
              {reportData.workers.length > 0 ? reportData.workers.join(' · ') : '-'}
            </p>
          </div>
          <div className="border-t border-slate-100 pt-4 space-y-2">
            <h2 className="text-base font-bold text-slate-900">{t.reportCompletedWork}</h2>
            {reportData.completedWork.length === 0 ? (
              <p className="text-xs text-slate-500">{t.noInterventionsYet}</p>
            ) : (
              <ul className="divide-y divide-slate-100 text-sm">
                {reportData.completedWork.map((item) => (
                  <li key={item.id} className="py-2.5 flex items-start justify-between gap-2">
                    <div>
                      <p className="font-bold text-slate-900">{item.equipmentName}</p>
                      <p className="text-xs text-slate-600">{item.problem}</p>
                    </div>
                    <span className="text-xs font-mono-tabular text-slate-500 shrink-0">
                      {item.workerNames.join(', ')}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>

        {/* Measurements Table */}
        <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
          <h2 className="text-base font-bold text-slate-900">{t.reportMeasurements}</h2>
          {reportData.measurementsList.length === 0 ? (
            <p className="text-xs text-slate-500">-</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500 text-start">
                    <th className="py-2 text-start">{t.fieldEquipment}</th>
                    <th className="py-2 text-start">{t.measurementLabel}</th>
                    <th className="py-2 text-end">{t.measurementValue}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {reportData.measurementsList.map((m, idx) => (
                    <tr key={idx}>
                      <td className="py-2 font-medium text-slate-900">{m.equipmentName}</td>
                      <td className="py-2 text-slate-600">{m.label}</td>
                      <td className="py-2 text-end font-mono-tabular font-bold text-slate-900">
                        {m.value} {m.unit}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Open & Overdue */}
        <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
          <h2 className="text-base font-bold text-slate-900">{t.reportOpenOverdue}</h2>
          {reportData.openAndOverdue.length === 0 ? (
            <p className="text-xs text-slate-500">-</p>
          ) : (
            <ul className="divide-y divide-slate-100 text-sm">
              {reportData.openAndOverdue.map((item) => (
                <li key={item.id} className="py-2.5 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-bold text-slate-900 truncate">{item.equipmentName}</p>
                    <p className="text-xs text-slate-600 truncate">{item.remainingOpen || item.problem}</p>
                  </div>
                  <StatusLabel status={item.status} lang={lang} />
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Recurring Faults */}
        <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
          <h2 className="text-base font-bold text-slate-900">{t.reportRecurringFaults}</h2>
          {reportData.recurringFaults.length === 0 ? (
            <p className="text-xs text-slate-500">-</p>
          ) : (
            <ul className="divide-y divide-slate-100 text-sm">
              {reportData.recurringFaults.map((rf) => (
                <li key={rf.equipmentName} className="py-2.5 space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-900">{rf.equipmentName}</span>
                    <span className="font-mono-tabular font-bold text-red-700">{rf.count}x</span>
                  </div>
                  <p className="text-xs text-slate-600">{rf.samples.join(' · ')}</p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Backup Export & Restore */}
      <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4 no-print">
        <div>
          <h2 className="text-base font-bold text-slate-900">{t.backupTitle}</h2>
          <p className="text-xs text-slate-600 mt-0.5">{t.backupNotice}</p>
        </div>

        {restoreMessage && (
          <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 font-semibold">
            {restoreMessage}
          </div>
        )}
        {restoreError && (
          <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 font-semibold">
            {restoreError}
          </div>
        )}

        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={handleExportBackup}
            className="min-h-[48px] px-5 inline-flex items-center gap-2 rounded-xl bg-slate-900 text-white text-sm font-bold hover:bg-slate-800"
          >
            <Download className="w-4 h-4" />
            <span>{t.backupExport}</span>
          </button>

          <label className="min-h-[48px] px-5 inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white text-slate-800 text-sm font-bold hover:bg-slate-50 cursor-pointer">
            <Upload className="w-4 h-4" />
            <span>{t.backupImport}</span>
            <input type="file" accept="application/json" onChange={handleImportBackup} className="hidden" />
          </label>
        </div>
      </section>
    </div>
  );
};
