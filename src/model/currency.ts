// Currency support: every ISO 4217 currency the runtime knows, ZAR as the standard.
// Rates are stored as "ZAR per 1 unit of currency" so ZAR is always 1.

const FALLBACK_CODES = [
  'ZAR', 'USD', 'EUR', 'GBP', 'BWP', 'NAD', 'LSL', 'SZL', 'MZN', 'ZMW', 'ZWG', 'MWK', 'AOA', 'KES', 'NGN',
  'GHS', 'EGP', 'MAD', 'TZS', 'UGX', 'RWF', 'ETB', 'MUR', 'SCR', 'MGA', 'CNY', 'JPY', 'INR', 'AUD', 'NZD',
  'CAD', 'CHF', 'SEK', 'NOK', 'DKK', 'PLN', 'CZK', 'HUF', 'TRY', 'AED', 'SAR', 'QAR', 'ILS', 'BRL', 'MXN',
  'ARS', 'CLP', 'SGD', 'HKD', 'KRW', 'THB', 'MYR', 'IDR', 'PHP', 'VND', 'PKR', 'BDT', 'LKR', 'RUB',
];

let cachedCodes: string[] | null = null;

/** All currency codes supported by the runtime (Chromium knows ~300), ZAR first. */
export function allCurrencyCodes(): string[] {
  if (cachedCodes) return cachedCodes;
  let codes: string[] = [];
  try {
    const intl = Intl as unknown as { supportedValuesOf?: (k: string) => string[] };
    if (typeof intl.supportedValuesOf === 'function') codes = intl.supportedValuesOf('currency');
  } catch {
    codes = [];
  }
  if (codes.length < 20) codes = [...FALLBACK_CODES];
  const set = new Set(codes);
  set.delete('ZAR');
  cachedCodes = ['ZAR', ...[...set].sort()];
  return cachedCodes;
}

export function currencyName(code: string): string {
  try {
    const dn = new Intl.DisplayNames(['en'], { type: 'currency' });
    return dn.of(code) ?? code;
  } catch {
    return code;
  }
}

/**
 * Indicative exchange rates (ZAR per unit). These are starting values only; the user is told to
 * update them (manually or from the European Central Bank reference rates) before costing.
 */
export const DEFAULT_ZAR_PER_UNIT: Record<string, number> = {
  ZAR: 1,
  USD: 17.6,
  EUR: 20.4,
  GBP: 23.5,
  BWP: 1.3,
  NAD: 1,
  LSL: 1,
  SZL: 1,
  CNY: 2.45,
  JPY: 0.115,
  INR: 0.2,
  AUD: 11.5,
  CAD: 12.7,
  CHF: 21.8,
};

export function convert(amount: number, from: string, to: string, zarPerUnit: Record<string, number>): number {
  if (from === to) return amount;
  const fromRate = from === 'ZAR' ? 1 : zarPerUnit[from];
  const toRate = to === 'ZAR' ? 1 : zarPerUnit[to];
  if (!fromRate || !toRate) return NaN;
  return (amount * fromRate) / toRate;
}

export function hasRate(code: string, zarPerUnit: Record<string, number>): boolean {
  return code === 'ZAR' || (zarPerUnit[code] ?? 0) > 0;
}

const formatterCache = new Map<string, Intl.NumberFormat>();

/** Money with the currency symbol, a space as thousands separator and a full stop as decimal mark. */
export function fmtMoney(amount: number, currency: string, decimals = 2): string {
  if (!Number.isFinite(amount)) return `${currency} -`;
  const key = `${currency}:${decimals}`;
  let f = formatterCache.get(key);
  if (!f) {
    try {
      f = new Intl.NumberFormat('en-ZA', {
        style: 'currency',
        currency,
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals,
      });
    } catch {
      f = new Intl.NumberFormat('en-ZA', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
    }
    formatterCache.set(key, f);
  }
  return f.formatToParts(amount).map((p) => (p.type === 'decimal' ? '.' : p.type === 'group' ? '\u00a0' : p.value)).join('');
}

/**
 * Parse the European Central Bank daily reference-rate XML (EUR based) into ZAR-per-unit rates.
 * Returns null when ZAR is missing from the feed.
 */
export function parseEcbXml(xml: string): { date: string; zarPerUnit: Record<string, number> } | null {
  const date = xml.match(/time=['"](\d{4}-\d{2}-\d{2})['"]/)?.[1] ?? '';
  const perEur: Record<string, number> = { EUR: 1 };
  const re = /currency=['"]([A-Z]{3})['"]\s+rate=['"]([\d.]+)['"]/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(xml))) perEur[m[1]] = parseFloat(m[2]);
  const zarPerEur = perEur.ZAR;
  if (!zarPerEur) return null;
  const zarPerUnit: Record<string, number> = {};
  for (const [code, rate] of Object.entries(perEur)) {
    if (rate > 0) zarPerUnit[code] = zarPerEur / rate;
  }
  zarPerUnit.ZAR = 1;
  return { date, zarPerUnit };
}
