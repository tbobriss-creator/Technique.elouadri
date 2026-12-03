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
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 no-print">
        <h1 className="text-xl sm:text-2xl font-extrabold text-slate-950 dark:text-white">
          {t.reportsTitle}
        </h1>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex p-1 bg-blue-50 dark:bg-[#0e1b33] border border-blue-200 dark:border-blue-800 rounded-xl">
            <button
              type="button"
              onClick={() => setPeriod('daily')}
              className={`min-h-[38px] px-3 rounded-lg text-xs font-extrabold ${
                period === 'daily'
                  ? 'bg-blue-700 dark:bg-blue-600 text-white'
                  : 'text-slate-900 dark:text-blue-100'
              }`}
            >
              {t.reportDaily}
            </button>
            <button
              type="button"
              onClick={() => setPeriod('weekly')}
              className={`min-h-[38px] px-3 rounded-lg text-xs font-extrabold ${
                period === 'weekly'
                  ? 'bg-blue-700 dark:bg-blue-600 text-white'
                  : 'text-slate-900 dark:text-blue-100'
              }`}
            >
              {t.reportWeekly}
            </button>
          </div>

          <input
            type="date"
            value={anchorDate}
            onChange={(e) => setAnchorDate(e.target.value)}
            className="min-h-[42px] rounded-xl border border-blue-200 dark:border-blue-800 bg-white dark:bg-[#0e1b33] text-slate-950 dark:text-white px-3 text-sm font-bold font-mono-tabular"
          />

          <button
            type="button"
            onClick={() => window.print()}
            className="min-h-[42px] px-4 inline-flex items-center gap-2 rounded-xl bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 text-white text-xs font-extrabold"
          >
            <Printer className="w-4 h-4" />
            <span>{t.reportPrint}</span>
          </button>
        </div>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white dark:bg-[#0e1b33] border border-blue-200 dark:border-blue-800 rounded-2xl p-4">
          <p className="text-xs font-bold text-slate-700 dark:text-blue-200">
            {t.reportCompletedWork}
          </p>
          <p className="text-2xl font-extrabold font-mono-tabular text-emerald-700 dark:text-emerald-400 mt-1">
            {reportData.completedWork.length}
          </p>
        </div>
        <div className="bg-white dark:bg-[#0e1b33] border border-blue-200 dark:border-blue-800 rounded-2xl p-4">
          <p className="text-xs font-bold text-slate-700 dark:text-blue-200">
            {t.reportParticipatingWorkers}
          </p>
          <p className="text-2xl font-extrabold font-mono-tabular text-slate-950 dark:text-white mt-1">
            {reportData.workers.length}
          </p>
        </div>
        <div className="bg-white dark:bg-[#0e1b33] border border-blue-200 dark:border-blue-800 rounded-2xl p-4">
          <p className="text-xs font-bold text-slate-700 dark:text-blue-200">
            {t.reportMeasurements}
          </p>
          <p className="text-2xl font-extrabold font-mono-tabular text-blue-700 dark:text-blue-300 mt-1">
            {reportData.measurementsList.length}
          </p>
        </div>
        <div className="bg-white dark:bg-[#0e1b33] border border-blue-200 dark:border-blue-800 rounded-2xl p-4">
          <p className="text-xs font-bold text-slate-700 dark:text-blue-200">
            {t.dashboardOverdue}
          </p>
          <p className="text-2xl font-extrabold font-mono-tabular text-red-600 dark:text-red-400 mt-1">
            {reportData.overdueOnly.length}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Completed & Participating Workers */}
        <section className="bg-white dark:bg-[#0e1b33] border border-blue-200 dark:border-blue-800 rounded-2xl p-5 space-y-4">
          <div>
            <h2 className="text-base font-extrabold text-slate-950 dark:text-white">
              {t.reportParticipatingWorkers}
            </h2>
            <p className="text-sm font-semibold text-slate-800 dark:text-blue-100 mt-1">
              {reportData.workers.length > 0 ? reportData.workers.join(' · ') : '-'}
            </p>
          </div>
          <div className="border-t border-blue-100 dark:border-blue-900 pt-4 space-y-2">
            <h2 className="text-base font-extrabold text-slate-950 dark:text-white">
              {t.reportCompletedWork}
            </h2>
            {reportData.completedWork.length === 0 ? (
              <p className="text-xs font-semibold text-slate-600 dark:text-blue-200">
                {t.noInterventionsYet}
              </p>
            ) : (
              <ul className="divide-y divide-blue-100 dark:divide-blue-900 text-sm">
                {reportData.completedWork.map((item) => (
                  <li key={item.id} className="py-2.5 flex items-start justify-between gap-2">
                    <div>
                      <p className="font-extrabold text-slate-950 dark:text-white">
                        {item.equipmentName}
                      </p>
                      <p className="text-xs font-medium text-slate-700 dark:text-slate-200">
                        {item.problem}
                      </p>
                    </div>
                    <span className="text-xs font-mono-tabular font-bold text-blue-700 dark:text-blue-300 shrink-0">
                      {item.workerNames.join(', ')}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>

        {/* Measurements Table */}
        <section className="bg-white dark:bg-[#0e1b33] border border-blue-200 dark:border-blue-800 rounded-2xl p-5 space-y-3">
          <h2 className="text-base font-extrabold text-slate-950 dark:text-white">
            {t.reportMeasurements}
          </h2>
          {reportData.measurementsList.length === 0 ? (
            <p className="text-xs font-semibold text-slate-600 dark:text-blue-200">-</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-300 text-start">
                    <th className="py-2 text-start font-extrabold">{t.fieldEquipment}</th>
                    <th className="py-2 text-start font-extrabold">{t.measurementLabel}</th>
                    <th className="py-2 text-end font-extrabold">{t.measurementValue}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-blue-100 dark:divide-blue-900">
                  {reportData.measurementsList.map((m, idx) => (
                    <tr key={idx}>
                      <td className="py-2 font-bold text-slate-950 dark:text-white">
                        {m.equipmentName}
                      </td>
                      <td className="py-2 font-medium text-slate-700 dark:text-blue-100">
                        {m.label}
                      </td>
                      <td className="py-2 text-end font-mono-tabular font-extrabold text-slate-950 dark:text-white">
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
        <section className="bg-white dark:bg-[#0e1b33] border border-blue-200 dark:border-blue-800 rounded-2xl p-5 space-y-3">
          <h2 className="text-base font-extrabold text-slate-950 dark:text-white">
            {t.reportOpenOverdue}
          </h2>
          {reportData.openAndOverdue.length === 0 ? (
            <p className="text-xs font-semibold text-slate-600 dark:text-blue-200">-</p>
          ) : (
            <ul className="divide-y divide-blue-100 dark:divide-blue-900 text-sm">
              {reportData.openAndOverdue.map((item) => (
                <li key={item.id} className="py-2.5 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-extrabold text-slate-950 dark:text-white truncate">
                      {item.equipmentName}
                    </p>
                    <p className="text-xs font-medium text-slate-700 dark:text-slate-200 truncate">
                      {item.remainingOpen || item.problem}
                    </p>
                  </div>
                  <StatusLabel status={item.status} lang={lang} />
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Recurring Faults */}
        <section className="bg-white dark:bg-[#0e1b33] border border-blue-200 dark:border-blue-800 rounded-2xl p-5 space-y-3">
          <h2 className="text-base font-extrabold text-slate-950 dark:text-white">
            {t.reportRecurringFaults}
          </h2>
          {reportData.recurringFaults.length === 0 ? (
            <p className="text-xs font-semibold text-slate-600 dark:text-blue-200">-</p>
          ) : (
            <ul className="divide-y divide-blue-100 dark:divide-blue-900 text-sm">
              {reportData.recurringFaults.map((rf) => (
                <li key={rf.equipmentName} className="py-2.5 space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-extrabold text-slate-950 dark:text-white">
                      {rf.equipmentName}
                    </span>
                    <span className="font-mono-tabular font-extrabold text-red-600 dark:text-red-400">
                      {rf.count}x
                    </span>
                  </div>
                  <p className="text-xs font-medium text-slate-700 dark:text-slate-200">
                    {rf.samples.join(' · ')}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Backup Export & Restore */}
      <section className="bg-white dark:bg-[#0e1b33] border border-blue-200 dark:border-blue-800 rounded-2xl p-5 space-y-4 no-print">
        <div>
          <h2 className="text-base font-extrabold text-slate-950 dark:text-white">
            {t.backupTitle}
          </h2>
          <p className="text-xs font-medium text-slate-700 dark:text-blue-200 mt-0.5">
            {t.backupNotice}
          </p>
        </div>

        {restoreMessage && (
          <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-800 dark:text-emerald-300 font-bold">
            {restoreMessage}
          </div>
        )}
        {restoreError && (
          <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800 text-xs text-red-700 dark:text-red-300 font-bold">
            {restoreError}
          </div>
        )}

        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={handleExportBackup}
            className="min-h-[48px] px-5 inline-flex items-center gap-2 rounded-xl bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 text-white text-sm font-extrabold"
          >
            <Download className="w-4 h-4" />
            <span>{t.backupExport}</span>
          </button>

          <label className="min-h-[48px] px-5 inline-flex items-center gap-2 rounded-xl border border-blue-300 dark:border-blue-700 bg-white dark:bg-[#071121] text-slate-950 dark:text-white text-sm font-extrabold hover:bg-blue-50 dark:hover:bg-blue-950 cursor-pointer">
            <Upload className="w-4 h-4 text-blue-700 dark:text-blue-300" />
            <span>{t.backupImport}</span>
            <input
              type="file"
              accept="application/json"
              onChange={handleImportBackup}
              className="hidden"
            />
          </label>
        </div>
      </section>
    </div>
  );
};
