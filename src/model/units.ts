// Unit formatting and parsing. Internal lengths are millimetres.
import type { UnitSystem } from './types';

export const MM_PER_INCH = 25.4;
export const MM_PER_FOOT = 304.8;
export const M2_PER_FT2 = 0.09290304;
export const M3_PER_YD3 = 0.764554857984;
export const M3_PER_FT3 = 0.028316846592;
export const KG_PER_LB = 0.45359237;

function groupThousands(s: string): string {
  // South African style: space as thousands separator, full stop as decimal mark.
  const [int, dec] = s.split('.');
  const neg = int.startsWith('-');
  const digits = neg ? int.slice(1) : int;
  const grouped = digits.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return (neg ? '-' : '') + grouped + (dec !== undefined ? '.' + dec : '');
}

export function fmtNumber(n: number, decimals = 0): string {
  if (!Number.isFinite(n)) return '-';
  const fixed = n.toFixed(decimals);
  return groupThousands(fixed === '-0' ? '0' : fixed);
}

/** Feet-and-inches text, rounded to the nearest 1/8". */
/** Quantity with sensible decimals: whole numbers without decimals, small values with two. */
export function fmtQty(n: number): string {
  if (!Number.isFinite(n)) return '-';
  const r = Math.round(n * 1000) / 1000;
  if (Number.isInteger(r)) return fmtNumber(r, 0);
  return fmtNumber(r, Math.abs(r) < 10 ? 2 : Math.abs(r) < 100 ? 1 : 0);
}

export function fmtFeetInches(mm: number): string {
  const neg = mm < 0;
  let inches = Math.abs(mm) / MM_PER_INCH;
  inches = Math.round(inches * 8) / 8;
  const ft = Math.floor(inches / 12);
  let rem = inches - ft * 12;
  rem = Math.round(rem * 8) / 8;
  const whole = Math.floor(rem);
  const frac = rem - whole;
  let fracStr = '';
  if (frac > 0) {
    const eighths = Math.round(frac * 8);
    const g = eighths % 4 === 0 ? 4 : eighths % 2 === 0 ? 2 : 1;
    fracStr = ` ${eighths / g}/${8 / g}`;
  }
  const s = ft > 0 ? `${ft}' ${whole}${fracStr}"` : `${whole}${fracStr}"`;
  return (neg ? '-' : '') + s;
}

/** Length for labels and inputs: metric mm (or m for long runs), imperial ft-in. */
export function fmtLength(mm: number, units: UnitSystem, opts: { metres?: boolean; decimals?: number } = {}): string {
  if (units === 'imperial') return fmtFeetInches(mm);
  if (opts.metres) return `${fmtNumber(mm / 1000, opts.decimals ?? 2)} m`;
  return `${fmtNumber(mm, opts.decimals ?? 0)} mm`;
}

/** Bare number for an input field (no unit suffix). */
export function lengthToInput(mm: number, units: UnitSystem): string {
  if (units === 'imperial') return fmtFeetInches(mm);
  return String(Math.round(mm * 10) / 10);
}

export function fmtArea(m2: number, units: UnitSystem, decimals = 2): string {
  if (units === 'imperial') return `${fmtNumber(m2 / M2_PER_FT2, decimals === 2 ? 1 : decimals)} ft²`;
  return `${fmtNumber(m2, decimals)} m²`;
}

export function fmtVolume(m3: number, units: UnitSystem, decimals = 2): string {
  if (units === 'imperial') return `${fmtNumber(m3 / M3_PER_YD3, decimals)} yd³`;
  return `${fmtNumber(m3, decimals)} m³`;
}

export function fmtAngle(deg: number): string {
  return `${fmtNumber(deg, Number.isInteger(deg) ? 0 : 1)}°`;
}

/**
 * Parse a length typed by the user into millimetres.
 * Accepts: "3200", "3 200", "3200mm", "3.2m", "3,2m", "320cm", "10'6\"", "10' 6 1/2\"", "10ft 6in", "6in", "12'".
 * A bare number is millimetres in metric mode and decimal feet in imperial mode.
 */
export function parseLength(input: string, units: UnitSystem): number | null {
  // "6 000" and "12 500 mm": the app shows lengths with a space between thousands (also a no-break
  // space), so a value copied from a label must read back; "6 1/2" (a fraction) is left alone
  const grouped = input.replace(/(\d)\s(?=\d{3}(?!\d))/g, '$1');
  const s = grouped.trim().toLowerCase().replace(/,/g, '.').replace(/\s+/g, ' ');
  if (!s) return null;

  const num = '(-?\\d+(?:\\.\\d+)?)';
  let m: RegExpMatchArray | null;

  if ((m = s.match(new RegExp(`^${num}\\s*mm$`)))) return parseFloat(m[1]);
  if ((m = s.match(new RegExp(`^${num}\\s*cm$`)))) return parseFloat(m[1]) * 10;
  if ((m = s.match(new RegExp(`^${num}\\s*m$`)))) return parseFloat(m[1]) * 1000;

  // Imperial forms: feet and/or inches with optional fraction.
  const imperial = s.match(
    /^(?:(-?\d+(?:\.\d+)?)\s*(?:'|ft|feet|foot))?\s*(?:(\d+(?:\.\d+)?)?(?:\s*(\d+)\/(\d+))?\s*(?:"|in|inch|inches))?$/,
  );
  if (imperial && (imperial[1] !== undefined || imperial[2] !== undefined || imperial[3] !== undefined)) {
    const ft = imperial[1] ? parseFloat(imperial[1]) : 0;
    let inches = imperial[2] ? parseFloat(imperial[2]) : 0;
    if (imperial[3] && imperial[4]) inches += parseInt(imperial[3], 10) / parseInt(imperial[4], 10);
    const sign = ft < 0 ? -1 : 1;
    return sign * (Math.abs(ft) * MM_PER_FOOT + inches * MM_PER_INCH);
  }

  if ((m = s.match(new RegExp(`^${num}$`)))) {
    const v = parseFloat(m[1]);
    return units === 'imperial' ? v * MM_PER_FOOT : v;
  }
  return null;
}

export function unitLabel(unit: string, units: UnitSystem): string {
  const metricLabels: Record<string, string> = { m2: 'm²', m3: 'm³', l: 'L' };
  if (units === 'metric') return metricLabels[unit] ?? unit;
  const imperialLabels: Record<string, string> = { m: 'ft', m2: 'ft²', m3: 'yd³', kg: 'lb', l: 'gal' };
  return imperialLabels[unit] ?? unit;
}

/** Convert a purchase quantity expressed in a metric unit to the display unit system. */
export function qtyToDisplay(qty: number, unit: string, units: UnitSystem): number {
  if (units === 'metric') return qty;
  switch (unit) {
    case 'm': return (qty * 1000) / MM_PER_FOOT;
    case 'm2': return qty / M2_PER_FT2;
    case 'm3': return qty / M3_PER_YD3;
    case 'kg': return qty / KG_PER_LB;
    case 'l': return qty / 3.785411784; // US gallons
    default: return qty;
  }
}

/** Price per metric unit converted to price per display unit. */
export function unitPriceToDisplay(price: number, unit: string, units: UnitSystem): number {
  const perOne = qtyToDisplay(1, unit, units);
  return perOne === 0 ? price : price / perOne;
}
