import React, { useMemo, useState } from 'react';
import { AlertTriangle, Download, FileSpreadsheet, Printer, Upload } from 'lucide-react';
import { getT } from '../i18n/translations';
import {
  Equipment,
  Intervention,
  Language,
  PreventivePlan,
  RoomRecord,
  SparePartInventoryItem,
  TaskItem,
  TeamRosterMember,
} from '../types/models';
import {
  buildBackupPayload,
  restoreBackupPayload,
  WorkspaceBackupPayload,
} from '../utils/firestoreService';
import { evaluateMeasurement } from '../utils/measurementThresholds';
import { isOverdueMoreThan3Days } from '../utils/priority';
import { StatusLabel } from './StatusBadge';

interface ReportsViewProps {
  lang: Language;
  equipmentList: Equipment[];
  tasks: TaskItem[];
  interventions: Intervention[];
  rosterList: TeamRosterMember[];
  rooms: RoomRecord[];
  preventivePlans: PreventivePlan[];
  spareParts: SparePartInventoryItem[];
  allowedEmails: string[];
  managerUid: string;
}

function escapeCsvCell(value: string): string {
  const clean = (value || '').replace(/\r?\n/g, ' ');
  return `"${clean.replace(/"/g, '""')}"`;
}

export const ReportsView: React.FC<ReportsViewProps> = ({
  lang,
  equipmentList,
  tasks,
  interventions,
  rosterList,
  rooms,
  preventivePlans,
  spareParts,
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
      i.measurements.map((m) => {
        const evalRes = evaluateMeasurement(m.label, m.value, m.unit, lang);
        return {
          equipmentName: i.equipmentName,
          occurredAt: i.occurredAt,
          label: m.label,
          value: m.value,
          unit: m.unit,
          severity: evalRes.severity,
          hint: evalRes.hint,
        };
      })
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

    // Chambre summary (1..5) for interventions & abnormal measurement alerts
    const chambreSummary = [1, 2, 3, 4, 5].map((num) => {
      const token = `chambre ${num}`;
      const shortToken = `ch${num}`;
      const matched = inWindow.filter((i) => {
        const hay = `${i.location} ${i.equipmentName} ${i.equipmentCode}`.toLowerCase();
        return hay.includes(token) || hay.includes(shortToken);
      });
      let alertCount = 0;
      let criticalCount = 0;
      matched.forEach((i) => {
        i.measurements.forEach((m) => {
          const ev = evaluateMeasurement(m.label, m.value, m.unit, lang);
          if (ev.severity === 'critical') {
            alertCount++;
            criticalCount++;
          } else if (ev.severity === 'warning') {
            alertCount++;
          }
        });
      });
      return {
        num,
        label: `Chambre ${num}`,
        count: matched.length,
        alertCount,
        criticalCount,
      };
    });

    const maxChambreCount = Math.max(1, ...chambreSummary.map((c) => c.count));

    return {
      inWindow,
      completedWork,
      workers: Array.from(workerSet),
      measurementsList,
      abnormalMeasurementsCount: measurementsList.filter((m) => m.severity !== 'normal').length,
      openAndOverdue,
      overdueOnly,
      recurringFaults,
      chambreSummary,
      maxChambreCount,
    };
  }, [interventions, period, anchorDate, lang]);

  const handleExportCsv = () => {
    const headers = [
      'Date',
      'Equipment',
      'Code',
      'Location',
      'Priority',
      'Status',
      'Workers',
      'Problem',
      'Checks & Work',
      'Result',
      'Measurements',
      'Spare Parts',
    ];
    const rows = reportData.inWindow.map((item) => {
      const measStr = item.measurements
        .map((m) => {
          const ev = evaluateMeasurement(m.label, m.value, m.unit, lang);
          const tag = ev.severity === 'critical' ? ' [CRIT]' : ev.severity === 'warning' ? ' [WARN]' : '';
          return `${m.label}: ${m.value} ${m.unit}${tag}`;
        })
        .join(' | ');
      const partsStr = item.spareParts
        .map((p) => `${p.name} (${p.quantity} ${p.unit})`)
        .join(' | ');

      return [
        item.occurredAt,
        item.equipmentName,
        item.equipmentCode,
        item.location,
        t.priorities[item.priority] || item.priority,
        t.statuses[item.status] || item.status,
        item.workerNames.join(' / '),
        item.problem,
        item.checksAndWork,
        item.result,
        measStr,
        partsStr,
      ]
        .map(escapeCsvCell)
        .join(',');
    });

    const csvContent = `\uFEFF${headers.map(escapeCsvCell).join(',')}\n${rows.join('\n')}`;
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `froidops-rapport-${period}-${anchorDate}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportBackup = () => {
    const payload = buildBackupPayload(
      equipmentList,
      tasks,
      interventions,
      rosterList,
      rooms,
      preventivePlans,
      spareParts
    );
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
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 no-print">
        <h1 className="text-xl sm:text-2xl font-extrabold text-slate-950 dark:text-white">
          {t.reportsTitle}
        </h1>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex p-1 bg-blue-50 dark:bg-[#0e1b33] border border-blue-200 dark:border-blue-800 rounded-xl">
            <button
              type="button"
              onClick={() => setPeriod('daily')}
              className={`min-h-[36px] px-3 rounded-lg text-xs font-extrabold ${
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
              className={`min-h-[36px] px-3 rounded-lg text-xs font-extrabold ${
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
            className="min-h-[40px] rounded-xl border border-blue-200 dark:border-blue-800 bg-white dark:bg-[#0e1b33] text-slate-950 dark:text-white px-3 text-sm font-bold font-mono-tabular"
          />

          <button
            type="button"
            onClick={handleExportCsv}
            className="min-h-[40px] px-3.5 inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-extrabold"
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>{t.reportExportCsv}</span>
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="min-h-[40px] px-3.5 inline-flex items-center gap-1.5 rounded-xl bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 text-white text-xs font-extrabold"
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
          <div className="flex items-baseline gap-2 mt-1">
            <p className="text-2xl font-extrabold font-mono-tabular text-blue-700 dark:text-blue-300">
              {reportData.measurementsList.length}
            </p>
            {reportData.abnormalMeasurementsCount > 0 && (
              <span className="text-xs font-extrabold text-red-600 dark:text-red-400 font-mono-tabular">
                ({reportData.abnormalMeasurementsCount} !)
              </span>
            )}
          </div>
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

      {/* Chambre Measurements & Alerts Summary */}
      <section className="bg-white dark:bg-[#0e1b33] border border-blue-200 dark:border-blue-800 rounded-2xl p-4 space-y-3">
        <h2 className="text-sm font-extrabold text-slate-950 dark:text-white">
          {t.reportChambresSummary}
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-5 gap-2.5">
          {reportData.chambreSummary.map((ch) => {
            const pct = Math.round((ch.count / reportData.maxChambreCount) * 100);
            return (
              <div
                key={ch.num}
                className={`p-3 rounded-xl border ${
                  ch.criticalCount > 0
                    ? 'border-red-300 dark:border-red-700 bg-red-50/50 dark:bg-red-950/30'
                    : ch.alertCount > 0
                    ? 'border-amber-300 dark:border-amber-700 bg-amber-50/50 dark:bg-amber-950/30'
                    : 'border-blue-100 dark:border-blue-900 bg-blue-50/30 dark:bg-[#071121]'
                }`}
              >
                <div className="flex items-center justify-between gap-1 mb-1.5">
                  <span className="text-xs font-extrabold text-slate-950 dark:text-white">
                    {ch.label}
                  </span>
                  <span className="text-xs font-mono-tabular font-extrabold text-blue-700 dark:text-blue-300">
                    {ch.count}
                  </span>
                </div>
                <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full rounded-full ${
                      ch.criticalCount > 0
                        ? 'bg-red-600'
                        : ch.alertCount > 0
                        ? 'bg-amber-500'
                        : 'bg-blue-600'
                    }`}
                    style={{ width: `${ch.count === 0 ? 0 : Math.max(12, pct)}%` }}
                  />
                </div>
                {ch.alertCount > 0 && (
                  <p className="mt-1.5 text-[11px] font-bold text-red-700 dark:text-red-300 flex items-center gap-1">
                    <AlertTriangle className="w-3 h-3 shrink-0" />
                    <span>
                      {ch.alertCount} {lang === 'fr' ? 'alerte(s)' : 'تنبيه'}
                    </span>
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </section>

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

        {/* Measurements Table with Threshold Highlights */}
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
                    <tr
                      key={idx}
                      className={
                        m.severity === 'critical'
                          ? 'bg-red-50/70 dark:bg-red-950/30'
                          : m.severity === 'warning'
                          ? 'bg-amber-50/70 dark:bg-amber-950/30'
                          : ''
                      }
                    >
                      <td className="py-2 font-bold text-slate-950 dark:text-white">
                        {m.equipmentName}
                      </td>
                      <td className="py-2 font-medium text-slate-700 dark:text-blue-100">
                        <div>{m.label}</div>
                        {m.severity !== 'normal' && m.hint && (
                          <div
                            className={`text-[10px] font-extrabold ${
                              m.severity === 'critical'
                                ? 'text-red-700 dark:text-red-300'
                                : 'text-amber-700 dark:text-amber-300'
                            }`}
                          >
                            {m.hint}
                          </div>
                        )}
                      </td>
                      <td
                        className={`py-2 text-end font-mono-tabular font-extrabold ${
                          m.severity === 'critical'
                            ? 'text-red-700 dark:text-red-300'
                            : m.severity === 'warning'
                            ? 'text-amber-700 dark:text-amber-300'
                            : 'text-slate-950 dark:text-white'
                        }`}
                      >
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
