import type { AppState, BillFrequency, PayFrequency } from './types';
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
  const floor = Math.max(0, state.settings.floorWeekly) * WEEKS_PER_PERIOD[f];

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
      before: allocate(c.net, plan.setAside, f, state.strategy, state.settings),
      after: allocate(c.net, plan.setAside + perCheck, f, state.strategy, state.settings),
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
  const available = balance - cushion;
  const needed = Math.max(0, price - available);
  const weeks = needed <= 0 ? 0 : safeWeekly > 0 ? Math.ceil(needed / safeWeekly - 1e-9) : null;
  const status: PurchaseStatus = price <= 0 ? 'empty' : price <= available ? 'buyNow' : price <= balance ? 'dipsCushion' : 'notYet';
  return {
    status,
    available,
    balanceAfter: balance - price,
    cushionDip: Math.max(0, price - Math.max(0, available)),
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
