import type { AppState, BillFrequency, PayFrequency } from './types';
import { addDays, paydaysBetween, snapAnchor, startOfDay, type Payday, type PaySchedule } from './calendar';
import { BILL_OCCURRENCES_PER_YEAR, billPerPaycheck, PERIODS_PER_YEAR, WEEKS_PER_PERIOD } from './frequency';
import { allocate, type Allocation, type Plan } from './plan';

export type Verdict = 'comfortable' | 'pushing' | 'risky';

/** New payment may use at most this share of post-bill cash to count as comfortable. */
export const COMFORT_MAX = 0.4;
/** Above this share it is over budget / risky. */
export const PUSHING_MAX = 0.75;

export interface CheckImpact {
  key: string;
  label: string;
  net: number;
  /** Cash left on this check after the existing bill set-aside. */
  leftover: number;
  /** Share of `leftover` the new payment would consume. */
  usage: number;
  /** Cash left after existing bills AND the new payment. */
  leftoverAfter: number;
  floor: number;
  verdict: Verdict;
  before: Allocation;
  after: Allocation;
}

export interface NewBillAnalysis {
  perCheck: number;
  weekly: number;
  /** Monthly amount ÷ 4 (the "4-week month" view) – only meaningful for monthly bills. */
  weeklyFourWeekMonth: number | null;
  monthly: number;
  rows: CheckImpact[];
  worst: CheckImpact;
  verdict: Verdict;
  reasons: string[];
  /** Largest per-check payment that stays comfortable on the worst check. */
  maxComfortPerCheck: number;
  reductionPerCheck: number;
  reductionMonthly: number;
  reductionWeekly: number;
  maxComfortMonthly: number;
}

const perCheckToMonthly = (n: number, f: PayFrequency) => (n * PERIODS_PER_YEAR[f]) / 12;
const perCheckToWeekly = (n: number, f: PayFrequency) => n / WEEKS_PER_PERIOD[f];

/**
 * Test a new recurring bill against every distinct check in the pay cycle
 * (e.g. both Week A and Week B, or short and long rotation checks).
 */
export function analyzeNewBill(state: AppState, plan: Plan, amount: number, frequency: BillFrequency): NewBillAnalysis {
  const f = plan.freq;
  const perCheck = billPerPaycheck(amount, frequency, f);
  const annual = Math.max(0, amount) * BILL_OCCURRENCES_PER_YEAR[frequency];
  const floor = plan.floor.active * WEEKS_PER_PERIOD[f];

  const seen = new Set<string>();
  const checks = plan.cycle.filter((c) => (seen.has(c.key) ? false : (seen.add(c.key), true)));

  const rows: CheckImpact[] = checks.map((c) => {
    const leftover = Math.max(0, c.net - plan.setAside);
    const leftoverAfter = c.net - plan.setAside - perCheck;
    const usage = perCheck <= 0 ? 0 : leftover > 0 ? perCheck / leftover : Infinity;
    let verdict: Verdict = 'comfortable';
    if (leftoverAfter < 0 || leftoverAfter < floor - 0.005 || usage > PUSHING_MAX) verdict = 'risky';
    else if (usage > COMFORT_MAX) verdict = 'pushing';
    return {
      key: c.key,
      label: c.label,
      net: c.net,
      leftover,
      usage,
      leftoverAfter,
      floor,
      verdict,
      before: allocate(c.net, plan.setAside, f, state.strategy, plan.effSettings),
      after: allocate(c.net, plan.setAside + perCheck, f, state.strategy, plan.effSettings),
    };
  });

  const rank: Record<Verdict, number> = { comfortable: 0, pushing: 1, risky: 2 };
  // Worst = the check with the least room (short week), breaking ties by verdict.
  const worst = rows.reduce((w, r) => (rank[r.verdict] > rank[w.verdict] || (rank[r.verdict] === rank[w.verdict] && r.leftover < w.leftover) ? r : w), rows[0]);
  const verdict = worst.verdict;

  const reasons: string[] = [];
  const multi = rows.length > 1;
  const on = (r: CheckImpact) => (multi ? `On your ${checkName(r.label)}` : 'On each check');
  if (perCheck > 0) {
    if (worst.leftoverAfter < 0) reasons.push(`${on(worst)}, bills plus this payment exceed your pay by ${fmt(-worst.leftoverAfter)}.`);
    else if (worst.leftoverAfter < worst.floor - 0.005)
      reasons.push(`${on(worst)}, only ${fmt(worst.leftoverAfter)} would be left, below your ${fmt(worst.floor)} minimum living floor.`);
    if (worst.leftover > 0) reasons.push(`${on(worst)}, it uses ${Math.round(Math.min(worst.usage, 9.99) * 100)}% of the ${fmt(worst.leftover)} left after current bills.`);
    if (multi) {
      const best = rows.reduce((b, r) => (r.leftover > b.leftover ? r : b), rows[0]);
      if (best !== worst) reasons.push(`On your ${checkName(best.label)} it would use ${Math.round(Math.min(best.usage, 9.99) * 100)}%.`);
    }
  }

  const maxComfortPerCheck = Math.max(0, Math.min(COMFORT_MAX * worst.leftover, worst.leftover - worst.floor));
  const reductionPerCheck = verdict === 'comfortable' ? 0 : Math.max(0, perCheck - maxComfortPerCheck);

  return {
    perCheck,
    weekly: annual / 52,
    weeklyFourWeekMonth: frequency === 'monthly' ? Math.max(0, amount) / 4 : null,
    monthly: annual / 12,
    rows,
    worst,
    verdict,
    reasons,
    maxComfortPerCheck,
    reductionPerCheck,
    reductionMonthly: perCheckToMonthly(reductionPerCheck, f),
    reductionWeekly: perCheckToWeekly(reductionPerCheck, f),
    maxComfortMonthly: perCheckToMonthly(maxComfortPerCheck, f),
  };
}

// ---------- one-time purchases ----------

export type PurchaseStatus = 'buyNow' | 'dipsCushion' | 'notYet' | 'empty';

export interface PurchaseAnalysis {
  status: PurchaseStatus;
  /** Cash available above the safety cushion. */
  available: number;
  /** Savings left after buying now. */
  balanceAfter: number;
  /** How far buying now would dig into the cushion. */
  cushionDip: number;
  /** Amount still to save to buy while keeping the cushion intact. */
  needed: number;
  weeklySavings: number;
  safeWeekly: number;
  weeks: number | null;
  targetDate: Date | null;
  pctFunded: number;
}

/** Average weekly savings slice from the active paycheck plan. */
export const weeklySavingsSlice = (plan: Plan) => plan.annual.savings / 52;

/** 1 week of bills – the default safety cushion. */
export const defaultCushion = (plan: Plan) => (plan.billsMonthly * 12) / 52;

export function analyzePurchase(opts: {
  balance: number;
  price: number;
  cushion: number;
  plan: Plan;
  savePct: number;
  today?: Date;
}): PurchaseAnalysis {
  const balance = Math.max(0, opts.balance);
  const price = Math.max(0, opts.price);
  const cushion = Math.max(0, opts.cushion);
  const weeklySavings = Math.max(0, weeklySavingsSlice(opts.plan));
  const safeWeekly = (weeklySavings * Math.min(100, Math.max(0, opts.savePct))) / 100;
  // The cushion only limits how much of the CURRENT balance can be spent; it is never
  // added on top of the price (a $330 item never needs $330 + cushion).
  const available = Math.max(0, balance - cushion);
  const needed = Math.max(0, price - available);
  const weeks = needed <= 0 ? 0 : safeWeekly > 0 ? Math.ceil(needed / safeWeekly - 1e-9) : null;
  const status: PurchaseStatus = price <= 0 ? 'empty' : price <= available ? 'buyNow' : price <= balance ? 'dipsCushion' : 'notYet';
  return {
    status,
    available,
    balanceAfter: balance - price,
    cushionDip: Math.max(0, price - available),
    needed,
    weeklySavings,
    safeWeekly,
    weeks,
    targetDate: weeks === null ? null : targetPayday(opts.plan, weeks, opts.today ?? new Date()),
    pctFunded: price > 0 ? Math.min(1, balance / price) : 0,
  };
}

/** Payday when the goal is reached: the real pay calendar if set, otherwise an estimate. */
export function targetPayday(plan: Plan, weeks: number, today: Date): Date {
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  if (plan.paydayOnOrAfter) return plan.paydayOnOrAfter(new Date(start.getFullYear(), start.getMonth(), start.getDate() + Math.max(0, weeks) * 7));
  return paydayAfterWeeks(plan.freq, weeks, today);
}

/**
 * The first payday on or after `weeks` weeks from today, assuming today is a payday
 * for weekly/biweekly pay, the 1st & 15th for semi-monthly and the 1st for monthly.
 */
export function paydayAfterWeeks(freq: PayFrequency, weeks: number, today: Date): Date {
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  if (weeks <= 0) return start;
  const target = new Date(start);
  target.setDate(target.getDate() + weeks * 7);
  if (freq === 'weekly') return target;
  if (freq === 'biweekly') {
    const d = new Date(start);
    while (d < target) d.setDate(d.getDate() + 14);
    return d;
  }
  // semi-monthly (1st & 15th) or monthly (1st)
  const d = new Date(target.getFullYear(), target.getMonth(), 1);
  const candidates = (y: number, m: number) => (freq === 'semimonthly' ? [new Date(y, m, 1), new Date(y, m, 15)] : [new Date(y, m, 1)]);
  for (let i = 0; i < 3; i++) {
    for (const c of candidates(d.getFullYear(), d.getMonth() + i)) if (c >= target) return c;
  }
  return target;
}

/** "Week A" → "Week A check"; "Short Rotation Check" stays as is. */
export const checkName = (label: string) => (/check$/i.test(label.trim()) ? label.trim() : `${label.trim()} check`);

function fmt(n: number) {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(n);
}

// ---------- target-date goals (Save Fresh / Use Existing) ----------

/** Short-week item slice may use at most this share of that check's savings slice (keeps 75% intact). */
export const SHORT_WEEK_MAX_SHARE = 0.25;
export const GOAL_COMFORT_MAX = 0.35;
export const GOAL_PUSHING_MAX = 0.75;

/** The real pay calendar, or one that assumes today is a payday when none is set. */
export function goalSchedule(plan: Plan, today: Date): PaySchedule {
  if (plan.schedule) return plan.schedule;
  const t = startOfDay(today);
  return { freq: plan.freq, anchor: snapAnchor(t, plan.freq), anchorIndex: plan.startIndex, cycleLen: plan.cycle.length, today: t };
}

/** Paydays from `from` (default today, inclusive) through the target date. */
export function paydaysUntil(plan: Plan, target: Date, today: Date, from: Date = today): Payday[] {
  const t = startOfDay(today);
  const f = startOfDay(from) < t ? t : startOfDay(from);
  if (startOfDay(target) < f) return [];
  return paydaysBetween(goalSchedule(plan, t), f, target);
}

export interface GoalPayday {
  date: Date;
  key: string;
  label: string;
  net: number;
  /** This check's savings transfer under the active savings rule. */
  savingsSlice: number;
  /** Most that could go to the item without dipping below the living floor. */
  safeMax: number;
  isShort: boolean;
  /** Comfort-weighted amount to set aside for the item on this payday. */
  amount: number;
}

export interface GoalPlan {
  remaining: number;
  target: Date;
  paydays: GoalPayday[];
  count: number;
  /** Remaining ÷ paydays. */
  average: number;
  /** Σ savings slices across those paydays. */
  capacity: number;
  /** Σ cash above bills + living floor across those paydays. */
  hardCap: number;
  usage: number;
  rating: Verdict;
  /** True when checks differ (alternating / swing) so short/long amounts are shown. */
  split: boolean;
  shortAmount: number;
  longAmount: number;
  /** Fully fundable without dipping below the floor or the short-week 75% rule. */
  feasible: boolean;
  earliestComfortable: Date | null;
  next: GoalPayday | null;
}

function goalRows(plan: Plan, paydays: Payday[]): GoalPayday[] {
  const nets = plan.cycle.map((c) => c.net);
  const maxBase = Math.max(...nets);
  const split = new Set(nets.map((n) => Math.round(n * 100))).size > 1;
  const floorPer = plan.floor.active * WEEKS_PER_PERIOD[plan.freq];
  return paydays.map((p) => {
    const c = plan.checkFor(p);
    const a = allocate(c.net, plan.setAside, plan.freq, plan.strategy, plan.effSettings);
    return {
      date: p.date,
      key: c.base.key,
      label: c.base.label,
      net: c.net,
      savingsSlice: Math.max(0, a.savings),
      safeMax: Math.max(0, c.net - plan.setAside - floorPer),
      isShort: split && c.base.net < maxBase - 0.005,
      amount: 0,
    };
  });
}

/** Water-fill `need` across rows by weight, never exceeding each row's cap. */
function fill(rows: GoalPayday[], need: number, cap: (r: GoalPayday) => number, weight: (r: GoalPayday) => number): number {
  for (let iter = 0; iter < 50 && need > 0.005; iter++) {
    const open = rows.filter((r) => cap(r) - r.amount > 0.005);
    if (!open.length) break;
    let W = open.reduce((s, r) => s + Math.max(0, weight(r)), 0);
    const w = W > 0 ? weight : () => 1;
    if (W <= 0) W = open.length;
    let given = 0;
    for (const r of open) {
      const g = Math.min(cap(r) - r.amount, (need * Math.max(0, w(r))) / W);
      r.amount += g;
      given += g;
    }
    need -= given;
    if (given < 0.005) break;
  }
  return need;
}

/** `from` lets a goal skip paydays already logged (defaults to today). */
export function planGoal(opts: { plan: Plan; remaining: number; target: Date; today?: Date; from?: Date }): GoalPlan {
  const today = startOfDay(opts.today ?? new Date());
  const from = opts.from ?? today;
  const remaining = Math.max(0, opts.remaining);
  const rows = goalRows(opts.plan, paydaysUntil(opts.plan, opts.target, today, from));
  const split = rows.some((r) => r.isShort) && rows.some((r) => !r.isShort);

  // Tier 1: short weeks ≤ 25% of their savings slice, long weeks ≤ 100% of theirs, weighted by slice size.
  const tier1 = (r: GoalPayday) => (r.isShort ? SHORT_WEEK_MAX_SHARE * r.savingsSlice : r.savingsSlice);
  let left = fill(rows, remaining, (r) => Math.min(tier1(r), r.safeMax), (r) => r.savingsSlice);
  // Tier 2: long weeks may use spare living cash above the floor (short weeks stay protected).
  if (left > 0.005) left = fill(rows, left, (r) => (r.isShort ? Math.min(tier1(r), r.safeMax) : r.safeMax), (r) => r.safeMax);

  const capacity = rows.reduce((s, r) => s + r.savingsSlice, 0);
  const hardCap = rows.reduce((s, r) => s + r.safeMax, 0);
  const usage = remaining <= 0 ? 0 : capacity > 0 ? remaining / capacity : Infinity;
  const feasible = left <= 0.005;
  let rating: Verdict = usage <= GOAL_COMFORT_MAX ? 'comfortable' : usage <= GOAL_PUSHING_MAX ? 'pushing' : 'risky';
  if (!feasible && remaining > 0) rating = 'risky';

  const avgOf = (rs: GoalPayday[]) => (rs.length ? rs.reduce((s, r) => s + r.amount, 0) / rs.length : 0);
  return {
    remaining,
    target: startOfDay(opts.target),
    paydays: rows,
    count: rows.length,
    average: rows.length ? remaining / rows.length : remaining,
    capacity,
    hardCap,
    usage,
    rating,
    split,
    shortAmount: avgOf(rows.filter((r) => r.isShort)),
    longAmount: avgOf(rows.filter((r) => !r.isShort)),
    feasible,
    earliestComfortable: earliestComfortableDate(opts.plan, remaining, today, from),
    next: rows[0] ?? null,
  };
}

/** First payday by which the goal needs ≤ 35% of the savings slices since today. */
export function earliestComfortableDate(plan: Plan, remaining: number, today: Date, from: Date = today): Date | null {
  if (remaining <= 0) return startOfDay(today);
  const rows = goalRows(plan, paydaysUntil(plan, addDays(today, 365 * 4), today, from));
  let cum = 0;
  for (const r of rows) {
    cum += r.savingsSlice;
    if (remaining <= GOAL_COMFORT_MAX * cum + 0.005) return r.date;
  }
  return null;
}

// ---------- goal slice inside the payday split ----------

export interface SplitRow {
  key: string;
  label: string;
  net: number;
  bills: number;
  goal: number;
  /** Bills + item goal. */
  committed: number;
  fromSave: number;
  fromLive: number;
  /** Part of the "from savings" share that the savings slice couldn't cover and spilled into living cash. */
  spill: number;
  save: number;
  live: number;
  newSave: number;
  newLive: number;
  /** Living floor for this check (weekly floor × weeks in the period). */
  floor: number;
  tight: boolean;
}

export interface GoalSplit {
  perPaycheck: number;
  savePct: number;
  rows: SplitRow[];
  tight: boolean;
  /** Cleanest split: 100% savings if it fits, else the smallest living share that keeps every check above the floor. */
  recommendedPct: number | null;
  /** Largest % of the slice that can come from living cash without breaking the floor on any check. */
  maxLivePct: number;
}

/**
 * Plug a per-paycheck goal slice into the active payday split. `savePct` of the slice comes
 * from the savings transfer and the rest from living cash; anything the savings slice can't
 * cover spills into living cash. Checked on the smallest and largest scheduled checks.
 */
export function goalSplit(plan: Plan, perPaycheck: number, savePct: number): GoalSplit {
  const goal = Math.max(0, perPaycheck);
  const pct = Math.min(100, Math.max(0, savePct)) / 100;
  const floor = plan.floor.active * WEEKS_PER_PERIOD[plan.freq];

  const order = plan.cycle.map((c, i) => ({ c, a: plan.cycleAllocs[i] })).sort((x, y) => x.c.net - y.c.net);
  const picks = order.length > 1 && order[0].c.net !== order[order.length - 1].c.net ? [order[0], order[order.length - 1]] : [order[0]];

  const rows: SplitRow[] = picks.map(({ c, a }) => {
    const save = Math.max(0, a.savings + a.buffer);
    const live = Math.max(0, a.spend);
    const wantSave = goal * pct;
    const fromSave = Math.min(wantSave, save);
    const spill = wantSave - fromSave;
    const fromLive = goal * (1 - pct) + spill;
    const newLive = live - fromLive;
    return {
      key: c.key,
      label: c.label,
      net: c.net,
      bills: a.bills,
      goal,
      committed: a.bills + goal,
      fromSave,
      fromLive,
      spill,
      save,
      live,
      newSave: save - fromSave,
      newLive,
      floor,
      tight: goal > 0 && newLive < Math.min(floor, live) - 0.005,
    };
  });

  // Largest living share every check can afford while staying at/above the floor.
  const liveRoom = Math.min(...rows.map((r) => Math.max(0, r.live - r.floor)));
  const maxLivePct = goal > 0 ? Math.min(100, Math.floor(((liveRoom / goal) * 100) / 5) * 5) : 100;
  // Smallest living share needed because the savings slice is too small on some check.
  const minSave = Math.min(...rows.map((r) => r.save));
  const needLivePct = goal > 0 ? Math.max(0, Math.ceil(((goal - minSave) / goal) * 100 / 5) * 5) : 0;
  const recommendedPct = goal <= 0 ? 100 : needLivePct <= maxLivePct ? 100 - needLivePct : null;

  return { perPaycheck: goal, savePct: pct * 100, rows, tight: rows.some((r) => r.tight), recommendedPct, maxLivePct };
}
