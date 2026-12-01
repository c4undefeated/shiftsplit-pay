import type { PayFrequency } from './types';

/** Local-date helpers (no time zones: a payday is a calendar day). */
export const toISO = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const fromISO = (s: string) => {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
};
export const isISODate = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(fromISO(s).getTime());
export const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
export const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
export const sameDay = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
export const daysBetween = (a: Date, b: Date) => Math.round((startOfDay(b).getTime() - startOfDay(a).getTime()) / 86400000);
const daysInMonth = (y: number, m: number) => new Date(y, m + 1, 0).getDate();
const mod = (n: number, m: number) => ((n % m) + m) % m;

export const fmtDay = (d: Date, opts: Intl.DateTimeFormatOptions = { weekday: 'short', month: 'short', day: 'numeric' }) =>
  d.toLocaleDateString('en-US', d.getFullYear() !== new Date().getFullYear() ? { ...opts, year: 'numeric' } : opts);

export interface PaySchedule {
  freq: PayFrequency;
  /** A known payday (the user's "next payday"). */
  anchor: Date;
  /** Index into the check cycle that lands on `anchor`. */
  anchorIndex: number;
  cycleLen: number;
  /** Paydays before the anchor are only shown when they are already in the past (history). */
  today: Date;
}

export interface Payday {
  date: Date;
  /** Paychecks from the anchor (0 = anchor, negative = earlier). */
  k: number;
  /** Index into the check cycle (Week A/B, S/L…). */
  index: number;
}

/** Snap a date onto the schedule grid (semi-monthly → 1st/15th on or after). */
export function snapAnchor(d: Date, freq: PayFrequency): Date {
  d = startOfDay(d);
  if (freq !== 'semimonthly') return d;
  if (d.getDate() === 1 || d.getDate() === 15) return d;
  return d.getDate() < 15 ? new Date(d.getFullYear(), d.getMonth(), 15) : new Date(d.getFullYear(), d.getMonth() + 1, 1);
}

function step(d: Date, s: PaySchedule, dir: 1 | -1): Date {
  switch (s.freq) {
    case 'weekly':
      return addDays(d, 7 * dir);
    case 'biweekly':
      return addDays(d, 14 * dir);
    case 'semimonthly':
      if (dir === 1) return d.getDate() < 15 ? new Date(d.getFullYear(), d.getMonth(), 15) : new Date(d.getFullYear(), d.getMonth() + 1, 1);
      return d.getDate() > 1 ? new Date(d.getFullYear(), d.getMonth(), 1) : new Date(d.getFullYear(), d.getMonth() - 1, 15);
    case 'monthly': {
      const day = s.anchor.getDate();
      const y = d.getFullYear();
      const m = d.getMonth() + dir;
      const ny = y + Math.floor(m / 12);
      const nm = mod(m, 12);
      return new Date(ny, nm, Math.min(day, daysInMonth(ny, nm)));
    }
  }
}

const visible = (s: PaySchedule, p: { date: Date; k: number }) => p.k >= 0 || p.date < startOfDay(s.today);
const make = (s: PaySchedule, date: Date, k: number): Payday => ({ date, k, index: mod(s.anchorIndex + k, Math.max(1, s.cycleLen)) });

/** All paydays with from ≤ date ≤ to. */
export function paydaysBetween(s: PaySchedule, from: Date, to: Date): Payday[] {
  from = startOfDay(from);
  to = startOfDay(to);
  let d = s.anchor;
  let k = 0;
  let guard = 0;
  while (d > from && guard++ < 2000) {
    d = step(d, s, -1);
    k--;
  }
  const out: Payday[] = [];
  guard = 0;
  while (d <= to && guard++ < 2000) {
    if (d >= from && visible(s, { date: d, k })) out.push(make(s, d, k));
    d = step(d, s, 1);
    k++;
  }
  return out;
}

/** First payday on or after `d`. */
export function paydayOnOrAfter(s: PaySchedule, d: Date): Payday {
  d = startOfDay(d);
  if (d <= s.anchor) {
    // Before the anchor only past history exists; future dates before the anchor roll to it.
    const hist = paydaysBetween(s, d, addDays(s.anchor, -1));
    return hist[0] ?? make(s, s.anchor, 0);
  }
  let cur = s.anchor;
  let k = 0;
  let guard = 0;
  while (cur < d && guard++ < 5000) {
    cur = step(cur, s, 1);
    k++;
  }
  return make(s, cur, k);
}

/** The payday that falls exactly on `d`, if any. */
export function paydayOn(s: PaySchedule, d: Date): Payday | null {
  return paydaysBetween(s, d, d)[0] ?? null;
}

/** 6×7 grid of dates for a month view (Sun-first). */
export function monthGrid(year: number, month: number): Date[] {
  const first = new Date(year, month, 1);
  const start = addDays(first, -first.getDay());
  return Array.from({ length: 42 }, (_, i) => addDays(start, i));
}
