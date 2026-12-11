import { AQICategory } from '../types';

export function getAqiCategory(aqi: number): AQICategory {
  if (aqi <= 50) return 'Good';
  if (aqi <= 100) return 'Moderate';
  if (aqi <= 200) return 'Poor';
  if (aqi <= 300) return 'Very Poor';
  return 'Severe';
}

export function getCpcbAqiCategory(aqi: number): AQICategory {
  if (aqi <= 50) return 'Good';
  if (aqi <= 100) return 'Satisfactory';
  if (aqi <= 200) return 'Moderate';
  if (aqi <= 300) return 'Poor';
  if (aqi <= 400) return 'Very Poor';
  return 'Severe';
}

function linearSubIndex(
  value: number,
  breakpoints: ReadonlyArray<readonly [number, number, number, number]>
): number {
  for (const [cLow, cHigh, iLow, iHigh] of breakpoints) {
    if (value <= cHigh) {
      return Math.round(((iHigh - iLow) / (cHigh - cLow)) * (value - cLow) + iLow);
    }
  }
  const last = breakpoints[breakpoints.length - 1];
  return Math.min(500, Math.round(((last[3] - last[2]) / (last[1] - last[0])) * (value - last[0]) + last[2]));
}

export function computeUsAqiFromPm25(pm25: number): number {
  const c = Math.max(0, Math.round(pm25 * 10) / 10);
  return linearSubIndex(c, [
    [0.0, 12.0, 0, 50],
    [12.1, 35.4, 51, 100],
    [35.5, 55.4, 101, 150],
    [55.5, 150.4, 151, 200],
    [150.5, 250.4, 201, 300],
    [250.5, 350.4, 301, 400],
    [350.5, 500.4, 401, 500],
  ]);
}

export function computeUsAqiFromPm10(pm10: number): number {
  const c = Math.max(0, Math.round(pm10));
  return linearSubIndex(c, [
    [0, 54, 0, 50],
    [55, 154, 51, 100],
    [155, 254, 101, 150],
    [255, 354, 151, 200],
    [355, 424, 201, 300],
    [425, 504, 301, 400],
    [505, 604, 401, 500],
  ]);
}

/**
 * Indian CPCB National Air Quality Index (NAQI) calculation.
 * Expects concentrations in µg/m³ (CO in µg/m³ is converted to mg/m³ internally).
 */
export function computeIndianCpcbAqi(params: {
  pm25?: number | null;
  pm10?: number | null;
  no2?: number | null;
  so2?: number | null;
  coUg?: number | null;
  o3?: number | null;
}): { aqi: number; category: AQICategory; dominantPollutant: string } {
  const subIndices: Array<{ name: string; value: number }> = [];

  if (params.pm25 != null && Number.isFinite(params.pm25)) {
    subIndices.push({
      name: 'PM2.5',
      value: linearSubIndex(Math.max(0, params.pm25), [
        [0, 30, 0, 50],
        [30, 60, 51, 100],
        [60, 90, 101, 200],
        [90, 120, 201, 300],
        [120, 250, 301, 400],
        [250, 500, 401, 500],
      ]),
    });
  }

  if (params.pm10 != null && Number.isFinite(params.pm10)) {
    subIndices.push({
      name: 'PM10',
      value: linearSubIndex(Math.max(0, params.pm10), [
        [0, 50, 0, 50],
        [50, 100, 51, 100],
        [100, 250, 101, 200],
        [250, 350, 201, 300],
        [350, 430, 301, 400],
        [430, 600, 401, 500],
      ]),
    });
  }

  if (params.no2 != null && Number.isFinite(params.no2)) {
    subIndices.push({
      name: 'NO₂',
      value: linearSubIndex(Math.max(0, params.no2), [
        [0, 40, 0, 50],
        [40, 80, 51, 100],
        [80, 180, 101, 200],
        [180, 280, 201, 300],
        [280, 400, 301, 400],
        [400, 800, 401, 500],
      ]),
    });
  }

  if (params.so2 != null && Number.isFinite(params.so2)) {
    subIndices.push({
      name: 'SO₂',
      value: linearSubIndex(Math.max(0, params.so2), [
        [0, 40, 0, 50],
        [40, 80, 51, 100],
        [80, 380, 101, 200],
        [380, 800, 201, 300],
        [800, 1600, 301, 400],
        [1600, 2400, 401, 500],
      ]),
    });
  }

  if (params.o3 != null && Number.isFinite(params.o3)) {
    subIndices.push({
      name: 'O₃',
      value: linearSubIndex(Math.max(0, params.o3), [
        [0, 50, 0, 50],
        [50, 100, 51, 100],
        [100, 168, 101, 200],
        [168, 208, 201, 300],
        [208, 748, 301, 400],
        [748, 1000, 401, 500],
      ]),
    });
  }

  if (params.coUg != null && Number.isFinite(params.coUg)) {
    const coMg = Math.max(0, params.coUg / 1000);
    subIndices.push({
      name: 'CO',
      value: linearSubIndex(coMg, [
        [0, 1.0, 0, 50],
        [1.0, 2.0, 51, 100],
        [2.0, 10.0, 101, 200],
        [10.0, 17.0, 201, 300],
        [17.0, 34.0, 301, 400],
        [34.0, 60.0, 401, 500],
      ]),
    });
  }

  if (subIndices.length === 0) {
    return { aqi: 0, category: 'Good', dominantPollutant: 'PM2.5' };
  }

  const maxSub = subIndices.reduce((best, curr) => (curr.value > best.value ? curr : best), subIndices[0]);
  return {
    aqi: maxSub.value,
    category: getCpcbAqiCategory(maxSub.value),
    dominantPollutant: maxSub.name,
  };
}

export function getAqiTheme(category: AQICategory) {
  switch (category) {
    case 'Good':
      return {
        hex: '#16a34a',
        bgLight: 'bg-emerald-50 text-emerald-800 border-emerald-300',
        badge: 'bg-emerald-100 text-emerald-800 border-emerald-200',
        barClass: 'bg-emerald-600',
        textColor: 'text-emerald-700',
        borderColor: 'border-emerald-500',
        description: 'Minimal health impact; clean ambient air quality.',
      };
    case 'Satisfactory':
    case 'Moderate':
      return {
        hex: '#d97706',
        bgLight: 'bg-amber-50 text-amber-900 border-amber-300',
        badge: 'bg-amber-100 text-amber-800 border-amber-200',
        barClass: 'bg-amber-500',
        textColor: 'text-amber-700',
        borderColor: 'border-amber-500',
        description: 'Moderate air quality; acceptable for most healthy individuals.',
      };
    case 'Poor':
      return {
        hex: '#ea580c',
        bgLight: 'bg-orange-50 text-orange-900 border-orange-300',
        badge: 'bg-orange-100 text-orange-800 border-orange-200',
        barClass: 'bg-orange-600',
        textColor: 'text-orange-700',
        borderColor: 'border-orange-500',
        description: 'Breathing discomfort to most people on prolonged exposure.',
      };
    case 'Very Poor':
      return {
        hex: '#dc2626',
        bgLight: 'bg-red-50 text-red-900 border-red-300',
        badge: 'bg-red-100 text-red-800 border-red-200',
        barClass: 'bg-red-600',
        textColor: 'text-red-700',
        borderColor: 'border-red-500',
        description: 'Respiratory illness to people on prolonged exposure.',
      };
    case 'Severe':
    default:
      return {
        hex: '#7f1d1d',
        bgLight: 'bg-rose-100 text-rose-950 border-rose-400',
        badge: 'bg-rose-200 text-rose-900 border-rose-300',
        barClass: 'bg-rose-900',
        textColor: 'text-rose-900',
        borderColor: 'border-rose-900',
        description: 'Affects healthy people and seriously impacts those with existing diseases.',
      };
  }
}

export function getFireInfluenceBadge(influence: 'Low' | 'Moderate' | 'High' | 'Severe') {
  switch (influence) {
    case 'Low':
      return { bg: 'bg-forest-100 text-forest-800 border-forest-200', label: 'Low Fire Tracer' };
    case 'Moderate':
      return { bg: 'bg-amber-100 text-amber-800 border-amber-200', label: 'Moderate Influence' };
    case 'High':
      return { bg: 'bg-rust-100 text-rust-800 border-rust-200', label: 'High Plume Influence' };
    case 'Severe':
      return { bg: 'bg-danger-100 text-danger-800 border-danger-200', label: 'Severe Agricultural Burn' };
  }
}
