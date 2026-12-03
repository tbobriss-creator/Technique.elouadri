import { AppAlert, Intervention, Language, PriorityLevel, ServiceImpact } from '../types/models';
import { getT } from '../i18n/translations';

const THREE_DAYS_MS = 3 * 24 * 60 * 60 * 1000;

export function isCompressorIssue(equipmentType: string, problem: string): boolean {
  const lower = `${equipmentType} ${problem}`.toLowerCase();
  return (
    equipmentType === 'compresseur' ||
    lower.includes('compresseur') ||
    lower.includes('compressor') ||
    lower.includes('ضاغط') ||
    lower.includes('الكمبريسور') ||
    lower.includes('كومبريسور')
  );
}

export function computePriorityLevel(
  equipmentType: string,
  problem: string,
  safetyRisk: boolean,
  serviceImpact: ServiceImpact
): PriorityLevel {
  if (isCompressorIssue(equipmentType, problem)) {
    return 'critical_compressor';
  }
  if (safetyRisk) {
    return 'high_safety';
  }
  if (serviceImpact === 'stopped' || serviceImpact === 'degraded') {
    return 'high_service';
  }
  return 'normal';
}

export function getPriorityWeight(item: {
  equipmentType: string;
  problem?: string;
  title?: string;
  priority: PriorityLevel;
  safetyRisk?: boolean;
  serviceImpact?: ServiceImpact;
}): number {
  let score = 0;
  const text = item.problem || item.title || '';
  if (item.priority === 'critical_compressor' || isCompressorIssue(item.equipmentType, text)) {
    score += 1000;
  }
  if (item.safetyRisk || item.priority === 'high_safety') {
    score += 500;
  }
  if (item.serviceImpact === 'stopped') {
    score += 300;
  } else if (item.serviceImpact === 'degraded' || item.priority === 'high_service') {
    score += 150;
  }
  return score;
}

export function sortByOperationalPriority<
  T extends {
    equipmentType: string;
    problem?: string;
    title?: string;
    priority: PriorityLevel;
    safetyRisk?: boolean;
    serviceImpact?: ServiceImpact;
    occurredAt?: string;
  }
>(items: T[]): T[] {
  return [...items].sort((a, b) => {
    const diff = getPriorityWeight(b) - getPriorityWeight(a);
    if (diff !== 0) return diff;
    return (b.occurredAt || '').localeCompare(a.occurredAt || '');
  });
}

export function isOverdueMoreThan3Days(occurredAtIso: string, status: string, nowMs = Date.now()): boolean {
  if (status === 'completed') return false;
  const parsed = Date.parse(occurredAtIso);
  if (Number.isNaN(parsed)) return false;
  return nowMs - parsed > THREE_DAYS_MS;
}

export function getMissingInfoReasons(intervention: Intervention, lang: Language): string[] {
  const reasons: string[] = [];
  if (!intervention.measurements || intervention.measurements.length === 0) {
    reasons.push(lang === 'fr' ? 'Aucune mesure enregistrée' : 'لا توجد قياسات مسجلة');
  }
  if (!intervention.checksAndWork || intervention.checksAndWork.trim().length < 5) {
    reasons.push(lang === 'fr' ? 'Travaux/contrôles non détaillés' : 'الفحوصات والعمل المنجز غير مفصل');
  }
  if (intervention.returnedToService === 'unknown') {
    reasons.push(lang === 'fr' ? 'État de remise en service non précisé' : 'حالة عودة المعدة للخدمة غير محددة');
  }
  if ((intervention.status === 'open' || intervention.returnedToService === 'no') && !intervention.remainingOpen.trim()) {
    reasons.push(lang === 'fr' ? 'Reste ouvert non précisé' : 'لم يُذكر ما بقي مفتوحاً');
  }
  return reasons;
}

export function buildManagerAlerts(interventions: Intervention[], lang: Language): AppAlert[] {
  const t = getT(lang);
  const alerts: AppAlert[] = [];
  const nowMs = Date.now();

  for (const item of sortByOperationalPriority(interventions)) {
    if (item.status === 'new') {
      alerts.push({
        id: `new_${item.id}`,
        kind: 'new_intervention',
        severity: isCompressorIssue(item.equipmentType, item.problem) ? 'critical' : 'info',
        interventionId: item.id,
        title: `${t.alertNewIntervention}: ${item.equipmentName}`,
        detail: `${item.workerNames.join(', ')} · ${item.problem.slice(0, 90)}`,
        occurredAt: item.occurredAt,
      });
    }

    if (isOverdueMoreThan3Days(item.occurredAt, item.status, nowMs)) {
      alerts.push({
        id: `overdue_${item.id}`,
        kind: 'overdue_3d',
        severity: 'critical',
        interventionId: item.id,
        title: `${t.alertOverdue3d}: ${item.equipmentName}`,
        detail: `${item.location} · ${item.problem.slice(0, 90)}`,
        occurredAt: item.occurredAt,
      });
    }

    if (item.status !== 'completed') {
      const missing = getMissingInfoReasons(item, lang);
      if (missing.length > 0) {
        alerts.push({
          id: `missing_${item.id}`,
          kind: 'missing_info',
          severity: 'warning',
          interventionId: item.id,
          title: `${t.alertMissingInfo}: ${item.equipmentName}`,
          detail: missing.join(' · '),
          occurredAt: item.occurredAt,
        });
      }
    }
  }

  return alerts;
}
