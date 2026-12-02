import type { AppState, DateOverride, PayFrequency, RotationSlot, StrategyId, StrategySettings, SwingIncome } from './types';
import { fromISO, paydayOn, paydayOnOrAfter, sameDay, snapAnchor, startOfDay, toISO, type Payday, type PaySchedule } from './calendar';
import { billMonthly, billPerPaycheck, DAYS_PER_PERIOD, PERIODS_PER_YEAR, WEEKS_PER_PERIOD } from './frequency';
import { estimatePaycheck, splitHours, type PaystubResult } from './tax/engine';

export interface StrategyMeta {
  id: StrategyId;
  name: string;
  short: string;
  blurb: string;
}

export const STRATEGIES: StrategyMeta[] = [
  { id: 'billsFirst', name: 'Bills-First Leftover Split', short: 'Bills-First', blurb: 'Lock in bills first, then split what is left into Save % / Live %, with an optional living-cash floor for short weeks.' },
  { id: 'hillValley', name: 'Baseline-Plus-Surplus (Hill & Valley)', short: 'Hill & Valley', blurb: 'Same living money every week. Big weeks sweep 100% of the surplus into savings.' },
  { id: 'r503020', name: 'Classic 50 / 30 / 20', short: '50/30/20', blurb: '50% needs (bills live here), 30% wants, 20% savings.' },
  { id: 'r602020', name: '60 / 20 / 20 Rule', short: '60/20/20', blurb: 'For high-overhead solo living: 60% needs, 20% wants, 20% savings.' },
  { id: 'r702010', name: '70 / 20 / 10 Rule', short: '70/20/10', blurb: '70% living (incl. bills), 20% savings, 10% debt payoff or emergency buffer.' },
  { id: 'payYourselfFirst', name: '80 / 20 Pay Yourself First', short: '80/20', blurb: '20% goes to savings the moment you are paid; bills and life come out of the other 80%.' },
  { id: 'zeroBased', name: 'Zero-Based Custom Allocator', short: 'Zero-Based', blurb: 'Give every dollar a job until Unassigned Cash = $0.00.' },
];

export const STRATEGY_BY_ID = Object.fromEntries(STRATEGIES.map((s) => [s.id, s])) as Record<StrategyId, StrategyMeta>;

export interface Segment {
  label: string;
  amount: number;
  tone: 'bills' | 'savings' | 'spend' | 'buffer' | 'muted';
}

export interface Allocation {
  net: number;
  bills: number;
  savings: number;
  buffer: number;
  spend: number;
  unassigned: number;
  /** Amount by which bills exceed this check (0 if covered). */
  shortfall: number;
  segments: Segment[];
  alerts: string[];
}

const r2 = (n: number) => Math.round(n * 100) / 100;

export function allocate(
  net: number,
  billSetAside: number,
  freq: PayFrequency,
  strategy: StrategyId,
  s: StrategySettings,
): Allocation {
  net = Math.max(0, net);
  const weeks = WEEKS_PER_PERIOD[freq];
  const bills = Math.min(billSetAside, net);
  const shortfall = Math.max(0, billSetAside - net);
  const leftover = Math.max(0, net - billSetAside);
  const alerts: string[] = [];
  let savings = 0;
  let buffer = 0;
  let spend = 0;
  let unassigned = 0;
  let segments: Segment[] = [];

  const ruleSplit = (needsPct: number, wantsPct: number, savePct: number, needsLabel = 'Needs') => {
    const needs = net * needsPct;
    const wants = net * wantsPct;
    let save = net * savePct;
    let otherNeeds = needs - bills;
    let w = wants;
    if (otherNeeds < 0) {
      alerts.push(
        `Fixed bills take ${pct(billSetAside / Math.max(net, 1))} of this check — over the ${Math.round(needsPct * 100)}% ${needsLabel.toLowerCase()} target. Wants were trimmed to cover them.`,
      );
      w += otherNeeds; // trim wants first
      otherNeeds = 0;
      if (w < 0) {
        save += w; // then savings
        w = 0;
        if (save < 0) save = 0;
      }
    }
    return { needs, otherNeeds, wants: w, save };
  };

  switch (strategy) {
    case 'billsFirst': {
      const savePct = clamp(s.bfSavePct, 0, 100) / 100;
      const floor = Math.max(0, s.floorWeekly) * weeks;
      let live = leftover * (1 - savePct);
      if (floor > 0 && live < floor) {
        const protectedLive = Math.min(leftover, floor);
        if (protectedLive > live) alerts.push(`Living-cash floor kicked in: protected ${money(protectedLive)} for gas & food this check.`);
        live = protectedLive;
      }
      spend = live;
      savings = leftover - live;
      segments = [
        { label: 'Bills', amount: bills, tone: 'bills' },
        { label: `Save ${Math.round(savePct * 100)}%`, amount: savings, tone: 'savings' },
        { label: `Live ${100 - Math.round(savePct * 100)}%`, amount: spend, tone: 'spend' },
      ];
      break;
    }
    case 'hillValley': {
      const cap = Math.max(0, s.hvCapWeekly) * weeks;
      spend = Math.min(leftover, cap);
      savings = leftover - spend;
      if (leftover < cap) alerts.push(`Valley week: only ${money(leftover)} left after bills, ${money(cap - leftover)} under your baseline.`);
      segments = [
        { label: 'Bills', amount: bills, tone: 'bills' },
        { label: 'Baseline living', amount: spend, tone: 'spend' },
        { label: 'Surplus → savings', amount: savings, tone: 'savings' },
      ];
      break;
    }
    case 'r503020':
    case 'r602020': {
      const [n, w, sv] = strategy === 'r503020' ? [0.5, 0.3, 0.2] : [0.6, 0.2, 0.2];
      const split = ruleSplit(n, w, sv);
      savings = Math.min(split.save, leftover);
      spend = Math.max(0, leftover - savings);
      segments = [
        { label: `Needs ${n * 100}% (bills)`, amount: bills, tone: 'bills' },
        { label: 'Needs (groceries, gas)', amount: Math.min(split.otherNeeds, spend), tone: 'spend' },
        { label: `Wants ${w * 100}%`, amount: Math.max(0, spend - Math.min(split.otherNeeds, spend)), tone: 'spend' },
        { label: `Savings ${sv * 100}%`, amount: savings, tone: 'savings' },
      ];
      break;
    }
    case 'r702010': {
      const living = net * 0.7;
      let save = net * 0.2;
      let debt = net * 0.1;
      let otherLiving = living - bills;
      if (otherLiving < 0) {
        alerts.push(`Bills are ${pct(billSetAside / Math.max(net, 1))} of this check — above the 70% living target. Debt/buffer then savings were reduced.`);
        debt += otherLiving;
        otherLiving = 0;
        if (debt < 0) {
          save += debt;
          debt = 0;
        }
        save = Math.max(0, save);
      }
      savings = Math.min(save, leftover);
      buffer = Math.min(debt, leftover - savings);
      spend = Math.max(0, leftover - savings - buffer);
      segments = [
        { label: 'Bills', amount: bills, tone: 'bills' },
        { label: 'Living 70% (rest)', amount: spend, tone: 'spend' },
        { label: 'Savings 20%', amount: savings, tone: 'savings' },
        { label: 'Debt / Emergency 10%', amount: buffer, tone: 'buffer' },
      ];
      break;
    }
    case 'payYourselfFirst': {
      savings = net * 0.2;
      const rest = net - savings;
      if (billSetAside > rest) {
        alerts.push(`Bills (${money(billSetAside)}) exceed the 80% left after saving. Savings reduced to cover bills.`);
        savings = Math.max(0, net - billSetAside);
      }
      spend = Math.max(0, net - savings - bills);
      segments = [
        { label: 'Savings 20% (first!)', amount: savings, tone: 'savings' },
        { label: 'Bills', amount: bills, tone: 'bills' },
        { label: 'Living (80% rest)', amount: spend, tone: 'spend' },
      ];
      break;
    }
    case 'zeroBased': {
      let remaining = leftover;
      segments = [{ label: 'Bills', amount: bills, tone: 'bills' }];
      for (const c of s.zbCategories) {
        const amt = Math.max(0, c.amount);
        if (c.kind === 'savings') savings += amt;
        else if (c.kind === 'buffer') buffer += amt;
        else spend += amt;
        remaining -= amt;
        segments.push({ label: c.name || 'Untitled', amount: amt, tone: c.kind === 'savings' ? 'savings' : c.kind === 'buffer' ? 'buffer' : 'spend' });
      }
      unassigned = remaining;
      if (r2(remaining) < 0) alerts.push(`Over-assigned by ${money(-remaining)} — trim a category.`);
      else if (r2(remaining) > 0) segments.push({ label: 'Unassigned', amount: remaining, tone: 'muted' });
      break;
    }
  }

  // Every percentage rule protects the minimum living floor (Bills-First and Zero-Based handle it themselves).
  if (strategy !== 'billsFirst' && strategy !== 'zeroBased') {
    const want = Math.min(Math.max(0, s.floorWeekly) * weeks, leftover);
    let need = want - spend;
    if (need > 0.005) {
      let moved = 0;
      const take = (tone: 'buffer' | 'savings') => {
        for (const seg of segments) {
          if (need <= 0.005 || seg.tone !== tone) continue;
          const t = Math.min(seg.amount, need);
          seg.amount -= t;
          need -= t;
          moved += t;
        }
      };
      take('buffer');
      take('savings');
      const fromBuffer = Math.min(buffer, moved);
      buffer -= fromBuffer;
      savings -= moved - fromBuffer;
      spend += moved;
      if (moved > 0.005) {
        segments.push({ label: 'Living floor top-up', amount: moved, tone: 'spend' });
        alerts.push(`Living floor protected: moved ${money(moved)} into living cash so you keep at least ${money(want)} this check.`);
      }
    }
  }

  if (shortfall > 0.005) alerts.unshift(`Bills need ${money(billSetAside)} but this check is only ${money(net)} — short ${money(shortfall)}.`);

  return { net, bills, savings, buffer, spend, unassigned, shortfall, segments, alerts };
}

// ---------- swing-shift rotations ----------

export const ROTATIONS: { id: SwingIncome['rotation']; label: string; desc: string }[] = [
  { id: '223', label: '2-2-3 Swing', desc: 'Panama / DuPont-style 14-day cycle: short and long checks alternate.' },
  { id: '4on4off', label: '4-on / 4-off', desc: '8-day cycle: runs of 4-shift weeks then 3-shift weeks.' },
  { id: 'custom', label: 'Custom Rotation', desc: 'Build your own short/long check sequence.' },
];

/**
 * Sequence of short (S) / long (L) checks for one full repeat of the rotation.
 * 4-on/4-off is simulated day by day over 56 days (the point where the 8-day
 * rotation and 7-day week line up again), so the pattern matches real calendars.
 */
export function rotationSequence(sw: SwingIncome): RotationSlot[] {
  if (sw.rotation === 'custom') return sw.customPattern.length ? sw.customPattern : ['S', 'L'];
  if (sw.rotation === '4on4off') {
    const daysPerCheck = sw.frequency === 'weekly' ? 7 : 14;
    const shifts: number[] = [];
    for (let start = 0; start < 56; start += daysPerCheck) {
      let n = 0;
      for (let d = start; d < start + daysPerCheck; d++) if (d % 8 < 4) n++;
      shifts.push(n);
    }
    const avg = shifts.reduce((a, b) => a + b, 0) / shifts.length;
    const seq = shifts.map((n): RotationSlot => (n > avg ? 'L' : 'S'));
    return seq.includes('S') && seq.includes('L') ? seq : ['S', 'L'];
  }
  return ['S', 'L'];
}

// ---------- derived plan ----------

export interface CheckSpec {
  key: string;
  label: string;
  net: number;
}

export interface Plan {
  freq: PayFrequency;
  periods: number;
  /** True when checks follow a repeating multi-check pattern (alternating or swing). */
  alternating: boolean;
  /** Index in `cycle` of this payday's check. */
  startIndex: number;
  paystub: PaystubResult | null;
  /** Recurring cycle of checks (2 for alternating, 1 otherwise). */
  cycle: CheckSpec[];
  current: CheckSpec;
  avgNet: number;
  billsExact: number;
  billsMonthly: number;
  setAside: number;
  cushionPerCheck: number;
  cushionMonthly: number;
  cushionYearly: number;
  billRatio: number;
  volatile: boolean;
  currentAlloc: Allocation;
  cycleAllocs: Allocation[];
  dailyBudget: number;
  daysPerPeriod: number;
  annual: { net: number; bills: number; savings: number; buffer: number; spend: number };
  monthly: { net: number; bills: number; savings: number; buffer: number; spend: number };
  annualTax: number;
  // ---- pay calendar ----
  /** Payday schedule (null until the user sets a next payday; semi-monthly works without one). */
  schedule: PaySchedule | null;
  /** Next payday on or after today. */
  upcoming: Payday | null;
  /** Payday the Payday Action Plan is showing (defaults to `upcoming`). */
  selected: Payday | null;
  viewingUpcoming: boolean;
  /** Override applied to the selected payday, if any. */
  currentOverride: DateOverride | null;
  /** Baseline (scheduled) check for the selected payday. */
  baseCurrent: CheckSpec;
  /** Scheduled check, take-home after any override, and the override for a payday. */
  checkFor: (p: Payday) => { base: CheckSpec; net: number; override: DateOverride | null };
  /** Extra take-home from working `hours` extra hours on one check. */
  otPreview: (hours: number) => OtPreview;
  /** First payday on/after a date, from the real schedule (null without one). */
  paydayOnOrAfter: ((d: Date) => Date) | null;
  strategy: StrategyId;
  /** Minimum weekly living floor actually in force. */
  floor: { auto: number; active: number; mode: 'auto' | 'custom'; foodGuard: boolean; shortLeftoverWeekly: number };
  /** Strategy settings with the active floor applied (use for any allocate() call). */
  effSettings: StrategySettings;
}

/** Bills that already cover food or fuel (so the living floor shouldn't count them twice). */
export const FOOD_BILL = /\b(groceries|grocery|food|gas)\b/i;

/**
 * Auto floor: 35% of the cash left after bills on the smallest check (per week),
 * at least $50 but never more than 75% of that leftover; −40% if food/gas is already a bill.
 */
export function autoFloor(shortLeftoverWeekly: number, foodGuard: boolean): number {
  const L = Math.max(0, shortLeftoverWeekly);
  let v = Math.min(Math.max(0.35 * L, 50), 0.75 * L);
  if (foodGuard) v *= 0.6;
  return Math.round(Math.max(0, v));
}

export interface OtPreview {
  hours: number;
  rate: number;
  multiplier: number;
  gross: number;
  net: number;
  /** True when taxes come from the full 2026 tax engine (estimator, hourly). */
  exactTax: boolean;
  taxPct: number;
}

export function buildPlan(state: AppState, today: Date = new Date()): Plan {
  let freq: PayFrequency;
  let cycle: CheckSpec[];
  let paystub: PaystubResult | null = null;
  let alternating = false;
  let volatile = false;

  let startIndex = 0;

  if (state.incomeMode === 'known') {
    const k = state.known;
    const extra = Math.max(0, k.extra);
    const spread = (a: number, b: number) => {
      const hi = Math.max(a, b);
      return hi > 0 && (hi - Math.min(a, b)) / hi > 0.1;
    };
    if (k.payMode === 'alternating') {
      freq = 'weekly';
      alternating = true;
      cycle = [
        { key: 'A', label: k.labelA || 'Week A', net: Math.max(0, k.amountA) + extra },
        { key: 'B', label: k.labelB || 'Week B', net: Math.max(0, k.amountB) + extra },
      ];
      volatile = spread(cycle[0].net, cycle[1].net);
      startIndex = k.currentWeek === 'B' ? 1 : 0;
    } else if (k.payMode === 'swing') {
      const sw = k.swing;
      freq = sw.frequency;
      alternating = true;
      const short = Math.max(0, sw.shortAmount) + extra;
      const long = Math.max(0, sw.longAmount) + extra;
      cycle = rotationSequence(sw).map((slot) =>
        slot === 'S' ? { key: 'S', label: 'Short Rotation Check', net: short } : { key: 'L', label: 'Long Rotation Check', net: long },
      );
      volatile = spread(short, long);
      startIndex = Math.max(0, cycle.findIndex((c) => c.key === sw.current));
    } else {
      freq = k.schedule;
      cycle = [{ key: 'N', label: 'Paycheck', net: Math.max(0, k.amount) + extra }];
    }
  } else {
    const e = state.estimate;
    freq = e.frequency;
    paystub = estimatePaycheck(e);
    const net = paystub.net + Math.max(0, e.extra);
    cycle = [{ key: 'N', label: 'Paycheck', net }];
    volatile = e.payType === 'hourly' && (paystub.hours?.otHours ?? 0) > 0;
  }

  // ---------- pay calendar: which payday, which check, which override ----------
  const cal = state.calendar;
  const day0 = startOfDay(today);
  const extraIncome = Math.max(0, state.incomeMode === 'known' ? state.known.extra : state.estimate.extra);
  let schedule: PaySchedule | null = null;
  if (cal.nextPayday) schedule = { freq, anchor: snapAnchor(fromISO(cal.nextPayday), freq), anchorIndex: cal.anchorIndex, cycleLen: cycle.length, today: day0 };
  else if (freq === 'semimonthly') schedule = { freq, anchor: snapAnchor(day0, freq), anchorIndex: startIndex, cycleLen: cycle.length, today: day0 };

  let upcoming: Payday | null = null;
  let selected: Payday | null = null;
  if (schedule) {
    upcoming = paydayOnOrAfter(schedule, day0);
    startIndex = upcoming.index;
    if (cal.selected) selected = paydayOn(schedule, fromISO(cal.selected));
    selected ??= upcoming;
  }
  const viewingUpcoming = !selected || !upcoming || sameDay(selected.date, upcoming.date);

  const otPreview = (hours: number): OtPreview => {
    hours = Math.max(0, hours);
    const e = state.estimate;
    if (state.incomeMode === 'estimate' && e.payType === 'hourly' && paystub) {
      const h = splitHours(e);
      const alt = estimatePaycheck({ ...e, hoursMode: 'manual', regHours: h.regHours, otHours: h.otHours + hours });
      const gross = alt.gross - paystub.gross;
      const net = alt.net - paystub.net;
      return { hours, rate: paystub.hourlyRate, multiplier: e.otMultiplier || 1.5, gross, net, exactTax: true, taxPct: gross > 0 ? (1 - net / gross) * 100 : 0 };
    }
    const rate = cal.otRate > 0 ? cal.otRate : state.incomeMode === 'estimate' ? (e.payType === 'hourly' ? e.rate : e.salary / 2080) : 0;
    const multiplier = cal.otMultiplier || 1.5;
    const gross = hours * rate * multiplier;
    return { hours, rate, multiplier, gross, net: gross * (1 - cal.otTaxPct / 100), exactTax: false, taxPct: cal.otTaxPct };
  };

  const checkFor = (p: Payday) => {
    const base = cycle[p.index] ?? cycle[0];
    const override = cal.overrides[toISO(p.date)] ?? null;
    let net = base.net;
    if (override?.kind === 'exact') net = Math.max(0, override.amount) + extraIncome;
    else if (override?.kind === 'ot') net = base.net + otPreview(override.hours).net;
    return { base, net, override };
  };

  const baseCurrent = cycle[selected ? selected.index : startIndex] ?? cycle[0];
  let current: CheckSpec = baseCurrent;
  let currentOverride: DateOverride | null = null;
  if (selected) {
    const c = checkFor(selected);
    currentOverride = c.override;
    if (c.override) current = { ...baseCurrent, label: `${baseCurrent.label} ${c.override.kind === 'ot' ? '+ OT' : '(custom)'}`, net: c.net };
  }
  // The legacy one-off "this check" override still applies to the next payday when no date override is set.
  if (!currentOverride && viewingUpcoming && state.incomeMode === 'known' && state.known.override !== null && state.known.override > 0) {
    current = { key: 'override', label: 'This check (override)', net: state.known.override + extraIncome };
    currentOverride = { kind: 'exact', amount: state.known.override };
  }
  if (currentOverride) volatile = true;

  const periods = PERIODS_PER_YEAR[freq];
  const billsExact = state.bills.reduce((sum, b) => sum + billPerPaycheck(b.amount, b.frequency, freq), 0);
  const billsMonthly = state.bills.reduce((sum, b) => sum + billMonthly(b.amount, b.frequency), 0);
  const setAside = state.cushion !== null && state.cushion > 0 ? state.cushion : billsExact;
  const cushionPerCheck = setAside - billsExact;
  const avgNet = cycle.reduce((s, c) => s + c.net, 0) / cycle.length;

  // ---------- minimum weekly living floor (auto or custom) ----------
  const weeksPer = WEEKS_PER_PERIOD[freq];
  const smallestNet = Math.min(...cycle.map((c) => c.net));
  const shortLeftoverWeekly = (smallestNet - setAside) / weeksPer;
  const foodGuard = state.bills.some((b) => FOOD_BILL.test(b.name));
  const auto = autoFloor(shortLeftoverWeekly, foodGuard);
  const floorMode = state.settings.floorMode;
  const activeFloor = floorMode === 'custom' ? Math.max(0, state.settings.floorWeekly) : auto;
  const effSettings: StrategySettings = { ...state.settings, floorWeekly: activeFloor };

  const alloc = (net: number) => allocate(net, setAside, freq, state.strategy, effSettings);
  const cycleAllocs = cycle.map((c) => alloc(c.net));
  const currentAlloc = alloc(current.net);

  const perCycle = periods / cycle.length;
  const sumKey = (k: 'net' | 'bills' | 'savings' | 'buffer' | 'spend') => cycleAllocs.reduce((s, a) => s + a[k], 0) * perCycle;
  const annual = { net: sumKey('net'), bills: sumKey('bills'), savings: sumKey('savings'), buffer: sumKey('buffer'), spend: sumKey('spend') };
  const monthly = {
    net: annual.net / 12,
    bills: annual.bills / 12,
    savings: annual.savings / 12,
    buffer: annual.buffer / 12,
    spend: annual.spend / 12,
  };

  const daysPerPeriod = DAYS_PER_PERIOD[freq];
  return {
    freq,
    periods,
    alternating,
    startIndex,
    paystub,
    cycle,
    current,
    avgNet,
    billsExact,
    billsMonthly,
    setAside,
    cushionPerCheck,
    cushionMonthly: (cushionPerCheck * periods) / 12,
    cushionYearly: cushionPerCheck * periods,
    billRatio: avgNet > 0 ? setAside / avgNet : setAside > 0 ? Infinity : 0,
    volatile,
    currentAlloc,
    cycleAllocs,
    dailyBudget: currentAlloc.spend / daysPerPeriod,
    daysPerPeriod,
    annual,
    monthly,
    annualTax: paystub ? paystub.totalTax * paystub.periods : 0,
    schedule,
    upcoming,
    selected,
    viewingUpcoming,
    currentOverride,
    baseCurrent,
    checkFor,
    otPreview,
    paydayOnOrAfter: schedule ? (d: Date) => paydayOnOrAfter(schedule!, d).date : null,
    strategy: state.strategy,
    floor: { auto, active: activeFloor, mode: floorMode, foodGuard, shortLeftoverWeekly },
    effSettings,
  };
}

// ---------- recommendation ----------

export interface Recommendation {
  id: StrategyId;
  headline: string;
  reason: string;
  alternative?: StrategyId;
}

export function recommend(plan: Plan): Recommendation {
  const ratio = plan.billRatio;
  const ratioTxt = Number.isFinite(ratio) ? pct(ratio) : '100%+';
  if (plan.avgNet <= 0) {
    return { id: 'billsFirst', headline: 'Enter your pay to get a recommendation', reason: 'Add your take-home check (or estimate it) and your bills — we will match you to the best plan automatically.' };
  }
  if (ratio > 0.45) {
    return {
      id: 'billsFirst',
      headline: 'Bills-First Leftover Split',
      reason: `Your bills eat ${ratioTxt} of an average check — above the 45% line where percentage rules break. Lock the ${money(plan.setAside)} bill set-aside first, then split only what is left so a short check never leaves rent unpaid.`,
      alternative: 'hillValley',
    };
  }
  if (plan.volatile) {
    if (ratio <= 0.35) {
      return {
        id: 'hillValley',
        headline: 'Baseline-Plus-Surplus (Hill & Valley)',
        reason: `Your checks swing, but bills are a manageable ${ratioTxt}. A fixed weekly living baseline keeps your lifestyle steady, and every bigger "hill" week automatically sweeps its surplus into savings.`,
        alternative: 'billsFirst',
      };
    }
    return {
      id: 'billsFirst',
      headline: 'Bills-First Leftover Split',
      reason: `Your checks vary (alternating/overtime/one-off), and bills are ${ratioTxt} of pay. Covering bills first, then splitting the leftover, adapts automatically to every check size — add a living-cash floor to protect short weeks.`,
      alternative: 'hillValley',
    };
  }
  if (ratio <= 0.3) {
    return {
      id: 'payYourselfFirst',
      headline: '80 / 20 Pay Yourself First',
      reason: `Steady checks and bills at only ${ratioTxt} of pay — you have room to lock away 20% the moment you are paid and still live comfortably on the rest.`,
      alternative: 'r503020',
    };
  }
  return {
    id: 'r503020',
    headline: 'Classic 50 / 30 / 20 Rule',
    reason: `Steady checks with bills at ${ratioTxt} of pay fit neatly inside the 50% needs bucket, leaving 30% for wants and a solid 20% for savings.`,
    alternative: 'payYourselfFirst',
  };
}

// ---------- 4-week projection ----------

export interface WeekColumn {
  week: number;
  check: CheckSpec | null;
  alloc: Allocation | null;
}

/** Which weeks in a 4-week window receive a paycheck. */
export function fourWeekProjection(plan: Plan): WeekColumn[] {
  const weeks: WeekColumn[] = [];
  const paydayWeeks: Record<PayFrequency, number[]> = {
    weekly: [1, 2, 3, 4],
    biweekly: [1, 3],
    semimonthly: [1, 3],
    monthly: [1],
  };
  const payWeeks = paydayWeeks[plan.freq];
  let idx = 0;
  // Start the projection on this payday's check so Week 1 = this check.
  const startOffset = plan.startIndex;
  for (let w = 1; w <= 4; w++) {
    if (payWeeks.includes(w)) {
      const ci = (idx + startOffset) % plan.cycle.length;
      weeks.push({ week: w, check: plan.cycle[ci], alloc: plan.cycleAllocs[ci] });
      idx++;
    } else {
      weeks.push({ week: w, check: null, alloc: null });
    }
  }
  return weeks;
}

// ---------- formatting ----------

const fmt = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 2, maximumFractionDigits: 2 });
const fmt0 = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });

export function money(n: number, whole = false): string {
  if (!Number.isFinite(n)) return '—';
  const v = Math.abs(n) < 0.005 ? 0 : n;
  return whole ? fmt0.format(v) : fmt.format(v);
}

export function pct(n: number, digits = 0): string {
  if (!Number.isFinite(n)) return '—';
  return `${(n * 100).toFixed(digits)}%`;
}

function clamp(n: number, lo: number, hi: number) {
  return Math.min(hi, Math.max(lo, n));
}
