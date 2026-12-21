// Purchasing: rounding to purchase increments, cutting from standard lengths, single vs bulk prices.
import type { BulkPrice, Material } from '../model/types';
import { fmtNumber } from '../model/units';
import { UNIT_NAMES } from './defaults';

export interface PackUse {
  label: string;
  count: number;
  qty: number;
  price: number;
}

export interface PriceResult {
  cost: number;
  packs: PackUse[];
  /** Units bought at the single-unit price. */
  singles: number;
  /** Total purchase quantity in units. */
  qty: number;
}

/**
 * Cheapest way to buy at least `need` units, where `unit` is the purchase increment.
 * Single increments cost unitPrice*increment; packs cost their price. Uses an exact DP for normal
 * quantities and a greedy fallback for very large ones.
 */
export function bestPrice(need: number, unitPrice: number, increment: number, bulk: BulkPrice[]): PriceResult {
  const inc = increment > 0 ? increment : 1;
  const N = Math.max(0, Math.ceil(need / inc - 1e-9));
  const singleCost = unitPrice * inc;
  const packs = bulk
    .filter((b) => b.qty > 0 && b.price >= 0)
    .map((b) => ({ ...b, n: Math.max(1, Math.round(b.qty / inc)) }));
  if (N === 0) return { cost: 0, packs: [], singles: 0, qty: 0 };
  if (!packs.length) return { cost: N * singleCost, packs: [], singles: N * inc, qty: N * inc };

  const maxPack = Math.max(...packs.map((p) => p.n));
  const limit = N + maxPack;
  if (limit > 300000) {
    // greedy: best unit-price pack first, then the cheaper of singles or one more pack
    const sorted = [...packs].sort((a, b) => a.price / a.n - b.price / b.n);
    let remaining = N;
    const used: PackUse[] = [];
    let cost = 0;
    for (const p of sorted) {
      if (p.price / p.n >= singleCost) continue;
      const k = Math.floor(remaining / p.n);
      if (k > 0) {
        used.push({ label: p.label, count: k, qty: p.qty, price: p.price });
        cost += k * p.price;
        remaining -= k * p.n;
      }
    }
    cost += remaining * singleCost;
    return { cost, packs: used, singles: remaining * inc, qty: N * inc };
  }

  const cost = new Float64Array(limit + 1).fill(Infinity);
  const choice = new Int32Array(limit + 1).fill(-1); // -1 single, else pack index
  cost[0] = 0;
  for (let n = 1; n <= limit; n++) {
    let best = cost[n - 1] + singleCost;
    let ch = -1;
    for (let i = 0; i < packs.length; i++) {
      const p = packs[i];
      if (p.n <= n) {
        const c = cost[n - p.n] + p.price;
        if (c < best - 1e-9) {
          best = c;
          ch = i;
        }
      }
    }
    cost[n] = best;
    choice[n] = ch;
  }
  let bestN = N;
  for (let n = N; n <= limit; n++) if (cost[n] < cost[bestN] - 1e-9) bestN = n;
  const counts = new Array(packs.length).fill(0);
  let singles = 0;
  let n = bestN;
  while (n > 0) {
    const ch = choice[n];
    if (ch === -1) {
      singles++;
      n -= 1;
    } else {
      counts[ch]++;
      n -= packs[ch].n;
    }
  }
  const used = packs
    .map((p, i) => ({ label: p.label, count: counts[i], qty: p.qty, price: p.price }))
    .filter((u) => u.count > 0);
  return { cost: cost[bestN], packs: used, singles: singles * inc, qty: bestN * inc };
}

/** Longest member cut from stock lengths (m); anything longer is ignored. */
export const MAX_MEMBER_M = 10_000;

export interface CutResult {
  /** stock length (m) -> count */
  pieces: Map<number, number>;
  totalLength: number;
  offcut: number;
}

/**
 * Cut required member lengths from standard stock lengths using first-fit decreasing,
 * reusing offcuts. Members longer than the longest stock are spliced from several pieces.
 */
export function cutToStandardLengths(lengths: number[], stock: number[]): CutResult {
  const std = [...new Set(stock.filter((s) => s > 0))].sort((a, b) => a - b);
  const pieces = new Map<number, number>();
  if (!std.length || !lengths.length) return { pieces, totalLength: 0, offcut: 0 };
  const max = std[std.length - 1];
  const items: number[] = [];
  for (const L of lengths) {
    // a member longer than 10 km can only come from a damaged file; splitting it would never end
    if (!(L > 0) || !Number.isFinite(L) || L > MAX_MEMBER_M) continue;
    let rem = L;
    while (rem > max + 1e-9) {
      items.push(max);
      rem -= max;
    }
    if (rem > 1e-6) items.push(rem);
  }
  items.sort((a, b) => b - a);
  const bins: { size: number; used: number }[] = [];
  for (const it of items) {
    let placed = false;
    let bestBin = -1;
    let bestLeft = Infinity;
    for (let i = 0; i < bins.length; i++) {
      const left = bins[i].size - bins[i].used - it;
      if (left >= -1e-9 && left < bestLeft) {
        bestLeft = left;
        bestBin = i;
      }
    }
    if (bestBin >= 0) {
      bins[bestBin].used += it;
      placed = true;
    }
    // open new bins at the longest stock length; they are downsized after packing
    if (!placed) bins.push({ size: max, used: it });
  }
  // downsize each bin to the shortest stock that still fits what was cut from it
  let total = 0;
  let used = 0;
  for (const b of bins) {
    const size = std.find((s) => s >= b.used - 1e-9) ?? b.size;
    pieces.set(size, (pieces.get(size) ?? 0) + 1);
    total += size;
    used += b.used;
  }
  return { pieces, totalLength: total, offcut: total - used };
}

export interface PurchaseResult {
  netQty: number;
  grossQty: number;
  purchaseQty: number;
  cost: number;
  text: string;
  pieces?: { length: number; count: number }[];
  packs: PackUse[];
}

function fmtQ(q: number): string {
  return Number.isInteger(q) ? fmtNumber(q, 0) : fmtNumber(q, q < 10 ? 2 : 1);
}

/** Work out what to buy for a material and what it costs (in the material's currency). */
export function purchase(
  mat: Material,
  entries: { qty: number; wastePct: number; lengths?: number[] }[],
): PurchaseResult {
  const netQty = entries.reduce((s, e) => s + e.qty, 0);
  const lengths = entries.flatMap((e) => e.lengths ?? []);
  if (mat.standardLengths?.length && lengths.length) {
    const cut = cutToStandardLengths(lengths, mat.standardLengths);
    // waste: extra pieces of the most used stock length
    const extraFactor = (mat.wastePct ?? 0) / 100;
    const list = [...cut.pieces.entries()].sort((a, b) => a[0] - b[0]);
    const totalPieces = list.reduce((s, [, n]) => s + n, 0);
    const extra = Math.ceil(totalPieces * extraFactor - 1e-9);
    if (extra > 0 && list.length) {
      const top = list.reduce((a, b) => (b[1] > a[1] ? b : a));
      top[1] += extra;
    }
    const purchaseQty = list.reduce((s, [len, n]) => s + len * n, 0);
    const pieces = list.map(([length, count]) => ({ length, count }));
    const cost = purchaseQty * mat.price; // standard-length items are priced per metre
    const text = pieces.map((p) => `${p.count} × ${fmtNumber(p.length, 2)} m`).join(', ');
    return { netQty, grossQty: purchaseQty, purchaseQty, cost, text, pieces, packs: [] };
  }
  const grossQty = entries.reduce((s, e) => s + e.qty * (1 + (e.wastePct ?? 0) / 100), 0);
  const best = bestPrice(grossQty, mat.price, mat.increment || 1, mat.bulk ?? []);
  const parts: string[] = best.packs.map((p) => `${p.count} × ${p.label}`);
  if (best.singles > 0 || !parts.length) parts.push(`${fmtQ(best.singles)} ${mat.unit === 'each' ? '' : UNIT_NAMES[mat.unit] ?? mat.unit}`.trim());
  return {
    netQty,
    grossQty,
    purchaseQty: best.qty,
    cost: best.cost,
    text: parts.join(' + '),
    packs: best.packs,
  };
}
