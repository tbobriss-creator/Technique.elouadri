import { Language } from '../types/models';

export type MeasurementSeverity = 'normal' | 'warning' | 'critical';

export interface MeasurementEvaluation {
  severity: MeasurementSeverity;
  hint: string;
}

export function evaluateMeasurement(
  label: string,
  valueStr: string,
  unit: string,
  lang: Language
): MeasurementEvaluation {
  const num = parseFloat(String(valueStr).replace(',', '.'));
  if (Number.isNaN(num)) {
    return { severity: 'normal', hint: '' };
  }

  const l = label.toLowerCase();
  const u = unit.toLowerCase();

  // HP Pressure
  if ((l.includes('hp') || l.includes('طرد') || l.includes('refoulement') || l.includes('condens')) && u === 'bar') {
    if (num >= 25 || num < 8) {
      return {
        severity: 'critical',
        hint: lang === 'fr' ? 'HP hors seuil critique (8–25 bar)' : 'ضغط HP خارج الحد الحرج (8–25 bar)',
      };
    }
    if (num >= 21 || num < 10) {
      return {
        severity: 'warning',
        hint: lang === 'fr' ? 'HP à surveiller (normal 10–21 bar)' : 'ضغط HP يحتاج مراقبة (العادي 10–21 bar)',
      };
    }
    return { severity: 'normal', hint: lang === 'fr' ? 'HP normal (10–21 bar)' : 'HP عادي (10–21 bar)' };
  }

  // BP Pressure
  if ((l.includes('bp') || l.includes('سحب') || l.includes('aspiration')) && u === 'bar') {
    if (num < 0.5 || num > 6.5) {
      return {
        severity: 'critical',
        hint: lang === 'fr' ? 'BP critique (0.5–6.5 bar)' : 'ضغط BP حرج (0.5–6.5 bar)',
      };
    }
    if (num < 1.0 || num > 5.5) {
      return {
        severity: 'warning',
        hint: lang === 'fr' ? 'BP limite (normal 1.0–5.5 bar)' : 'ضغط BP حدي (1.0–5.5 bar)',
      };
    }
    return { severity: 'normal', hint: lang === 'fr' ? 'BP normal (1.0–5.5 bar)' : 'BP عادي (1.0–5.5 bar)' };
  }

  // Oil Temperature (FCO)
  if ((l.includes('fco') || l.includes('huile') || l.includes('زيت')) && u.includes('c')) {
    if (num > 85 || num < 20) {
      return {
        severity: 'critical',
        hint: lang === 'fr' ? 'Temp. huile critique (>85°C ou <20°C)' : 'حرارة الزيت حرجة (>85°C أو <20°C)',
      };
    }
    if (num > 72 || num < 30) {
      return {
        severity: 'warning',
        hint: lang === 'fr' ? 'Temp. huile élevée (normal 30–72°C)' : 'حرارة الزيت مرتفعة (30–72°C)',
      };
    }
    return { severity: 'normal', hint: lang === 'fr' ? 'Huile normal (30–72°C)' : 'حرارة الزيت عادية (30–72°C)' };
  }

  // Oil Pressure
  if ((l.includes('huile') || l.includes('زيت')) && u === 'bar') {
    if (num < 1.5 || num > 26) {
      return {
        severity: 'critical',
        hint: lang === 'fr' ? 'Pression huile critique (<1.5 bar)' : 'ضغط الزيت حرج (<1.5 bar)',
      };
    }
    if (num < 2.5 || num > 22) {
      return {
        severity: 'warning',
        hint: lang === 'fr' ? 'Pression huile limite (2.5–22 bar)' : 'ضغط الزيت حدي (2.5–22 bar)',
      };
    }
    return { severity: 'normal', hint: lang === 'fr' ? 'Pression huile OK' : 'ضغط الزيت عادي' };
  }

  // Cold Room Temperature
  if ((l.includes('chambre') || l.includes('غرفة')) && u.includes('c')) {
    if (num > 10) {
      return {
        severity: 'critical',
        hint: lang === 'fr' ? 'Temp. chambre trop haute (>10°C)' : 'حرارة الغرفة مرتفعة جداً (>10°C)',
      };
    }
    if (num > 6) {
      return {
        severity: 'warning',
        hint: lang === 'fr' ? 'Temp. chambre à surveiller (>6°C)' : 'حرارة الغرفة تستدعي المراقبة (>6°C)',
      };
    }
    return { severity: 'normal', hint: lang === 'fr' ? 'Temp. chambre OK (≤6°C)' : 'حرارة الغرفة جيدة (≤6°C)' };
  }

  // Superheat / Economizer
  if ((l.includes('surchauf') || l.includes('تسخين') || l.includes('econ')) && u.includes('c')) {
    if (num < 2 || num > 18) {
      return {
        severity: 'critical',
        hint: lang === 'fr' ? 'Surchauffe critique (2–18°C)' : 'التسخين المفرط حرج (2–18°C)',
      };
    }
    if (num < 4 || num > 14) {
      return {
        severity: 'warning',
        hint: lang === 'fr' ? 'Surchauffe hors plage (4–14°C)' : 'التسخين المفرط حدي (4–14°C)',
      };
    }
    return { severity: 'normal', hint: lang === 'fr' ? 'Surchauffe OK (4–14°C)' : 'التسخين المفرط عادي (4–14°C)' };
  }

  // Compressor Amps
  if ((l.includes('intens') || l.includes('تيار') || l.includes('amp')) && u === 'a') {
    if (num > 140 || num === 0) {
      return {
        severity: 'critical',
        hint: lang === 'fr' ? 'Intensité critique (0 ou >140 A)' : 'شدة التيار حرجة (0 أو >140 A)',
      };
    }
    if (num > 115) {
      return {
        severity: 'warning',
        hint: lang === 'fr' ? 'Intensité élevée (>115 A)' : 'شدة التيار مرتفعة (>115 A)',
      };
    }
    return { severity: 'normal', hint: lang === 'fr' ? 'Intensité normale' : 'شدة التيار عادية' };
  }

  return { severity: 'normal', hint: '' };
}
