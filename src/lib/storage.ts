import LZString from 'lz-string';
import type { AppState, Bill, BillFrequency, ZeroBasedCategory } from './types';
import { WEEKS_PER_PERIOD } from './frequency';
import { isISODate } from './calendar';
import type { CalendarState, DateOverride } from './types';

export const STORAGE_KEY = 'shiftsplit-pay:v1';
export const HASH_PREFIX = '#state=';

let idCounter = 0;
export const uid = () => `${Date.now().toString(36)}${(idCounter++).toString(36)}${Math.random().toString(36).slice(2, 6)}`;

export const bill = (name: string, amount: number, frequency: BillFrequency): Bill => ({ id: uid(), name, amount, frequency });
const cat = (name: string, amount: number, kind: ZeroBasedCategory['kind']): ZeroBasedCategory => ({ id: uid(), name, amount, kind });

export function defaultState(): AppState {
  return {
    version: 2,
    incomeMode: 'known',
    known: {
      payMode: 'fixed',
      schedule: 'weekly',
      amount: 0,
      amountA: 0,
      amountB: 0,
      labelA: 'Week A (Shorter)',
      labelB: 'Week B (Longer)',
      currentWeek: 'A',
      override: null,
      extra: 0,
      swing: { rotation: '223', frequency: 'weekly', shortAmount: 0, longAmount: 0, current: 'S', customPattern: ['S', 'L'] },
    },
    estimate: {
      payType: 'hourly',
      rate: 20,
      hoursMode: 'auto',
      totalHours: 40,
      otRule: 'period',
      week1Hours: 40,
      week2Hours: 40,
      regHours: 40,
      otHours: 0,
      otMultiplier: 1.5,
      days: 5,
      salary: 60000,
      frequency: 'weekly',
      filing: 'single',
      state: 'TX',
      retirement: { value: 0, unit: '%' },
      health: { value: 0, unit: '$' },
      localRate: 0,
      extra: 0,
    },
    bills: [],
    cushion: null,
    strategy: 'billsFirst',
    settings: {
      bfSavePct: 70,
      floorWeekly: 85,
      floorMode: 'auto',
      hvCapWeekly: 300,
      zbCategories: [cat('Groceries', 0, 'spend'), cat('Gas', 0, 'spend'), cat('Emergency Fund', 0, 'savings')],
    },
    calendar: defaultCalendar(),
  };
}

export function defaultCalendar(): CalendarState {
  return { nextPayday: null, anchorIndex: 0, selected: null, overrides: {}, otRate: 0, otMultiplier: 1.5, otTaxPct: 22, open: true };
}

function sanitizeCalendar(raw: unknown): CalendarState {
  const d = defaultCalendar();
  if (!isObj(raw)) return d;
  const overrides: Record<string, DateOverride> = {};
  if (isObj(raw.overrides)) {
    for (const [k, v] of Object.entries(raw.overrides).slice(0, 400)) {
      if (!isISODate(k) || !isObj(v)) continue;
      if (v.kind === 'ot' && typeof v.hours === 'number' && Number.isFinite(v.hours)) overrides[k] = { kind: 'ot', hours: Math.max(0, Math.min(200, v.hours)) };
      else if (v.kind === 'exact' && typeof v.amount === 'number' && Number.isFinite(v.amount)) overrides[k] = { kind: 'exact', amount: Math.max(0, v.amount) };
    }
  }
  return {
    nextPayday: isISODate(raw.nextPayday) ? raw.nextPayday : null,
    anchorIndex: Math.max(0, Math.min(50, Math.round(num(raw.anchorIndex, 0)))),
    selected: isISODate(raw.selected) ? raw.selected : null,
    overrides,
    otRate: Math.max(0, num(raw.otRate, 0)),
    otMultiplier: Math.max(1, num(raw.otMultiplier, 1.5)),
    otTaxPct: Math.min(80, Math.max(0, num(raw.otTaxPct, 22))),
    open: raw.open !== false,
  };
}

export type PresetId = 'alternating' | 'swing' | 'hourlyOT' | 'biweeklySalary';

export const PRESETS: { id: PresetId; label: string; desc: string }[] = [
  { id: 'alternating', label: 'Alternating Shift Worker', desc: 'Week A / Week B checks of $612 & $868' },
  { id: 'swing', label: 'Swing Shift (2-2-3)', desc: '2-2-3 rotation, weekly pay, $1,020 & $1,410 checks' },
  { id: 'hourlyOT', label: 'Hourly Overtime Worker', desc: '$24/hr, 48 hrs/week (8 auto OT), North Carolina' },
  { id: 'biweeklySalary', label: 'Biweekly Salaried', desc: '$72k salary, California, 5% 401k' },
];

export function presetState(id: PresetId): AppState {
  const s = defaultState();
  if (id === 'alternating') {
    s.incomeMode = 'known';
    s.known = { ...s.known, payMode: 'alternating', amountA: 612, amountB: 868, currentWeek: 'A' };
    s.bills = [
      bill('Rent', 1150, 'monthly'),
      bill('Car Payment', 385, 'monthly'),
      bill('Auto Insurance', 142, 'monthly'),
      bill('Phone', 65, 'monthly'),
      bill('Utilities', 120, 'monthly'),
      bill('Subscriptions', 28, 'monthly'),
      bill('Gym', 120, 'yearly'),
    ];
    s.cushion = 500;
    s.strategy = 'billsFirst';
  } else if (id === 'swing') {
    s.incomeMode = 'known';
    s.known = { ...s.known, payMode: 'swing', swing: { ...s.known.swing, rotation: '223', frequency: 'weekly', shortAmount: 1020, longAmount: 1410, current: 'S' } };
    s.bills = [
      bill('Mortgage', 1780, 'monthly'),
      bill('Truck Payment', 560, 'monthly'),
      bill('Auto Insurance', 1320, 'yearly'),
      bill('Phone', 90, 'monthly'),
      bill('Utilities', 210, 'monthly'),
      bill('Internet', 70, 'monthly'),
      bill('Daycare', 450, 'biweekly'),
    ];
    s.strategy = 'hillValley';
    s.settings.hvCapWeekly = 275;
  } else if (id === 'hourlyOT') {
    s.incomeMode = 'estimate';
    s.estimate = { ...s.estimate, payType: 'hourly', rate: 24, hoursMode: 'auto', totalHours: 48, otMultiplier: 1.5, days: 5, frequency: 'weekly', filing: 'single', state: 'NC', retirement: { value: 3, unit: '%' }, health: { value: 28, unit: '$' } };
    s.bills = [
      bill('Rent', 1300, 'monthly'),
      bill('Car Payment', 420, 'monthly'),
      bill('Auto Insurance', 690, 'yearly'),
      bill('Phone', 80, 'monthly'),
      bill('Utilities', 140, 'monthly'),
      bill('Internet', 60, 'monthly'),
      bill('Childcare', 160, 'weekly'),
    ];
    s.strategy = 'hillValley';
    s.settings.hvCapWeekly = 250;
  } else {
    s.incomeMode = 'estimate';
    s.estimate = { ...s.estimate, payType: 'salary', salary: 72000, frequency: 'biweekly', days: 5, filing: 'single', state: 'CA', retirement: { value: 5, unit: '%' }, health: { value: 65, unit: '$' } };
    s.bills = [
      bill('Rent', 1650, 'monthly'),
      bill('Car Payment', 350, 'monthly'),
      bill('Auto Insurance', 110, 'monthly'),
      bill('Phone', 55, 'monthly'),
      bill('Utilities', 95, 'monthly'),
      bill('Internet', 50, 'monthly'),
      bill('Streaming', 32, 'monthly'),
      bill('Student Loan', 210, 'monthly'),
    ];
    s.strategy = 'r503020';
  }
  return s;
}

// ---------- validation / merge ----------

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const num = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const str = <T extends string>(v: unknown, allowed: readonly T[], d: T): T => (typeof v === 'string' && (allowed as readonly string[]).includes(v) ? (v as T) : d);
const text = (v: unknown, d: string) => (typeof v === 'string' ? v.slice(0, 80) : d);

const PAY = ['weekly', 'biweekly', 'semimonthly', 'monthly'] as const;
const BILLF = ['weekly', 'biweekly', 'semimonthly', 'monthly', 'yearly'] as const;
const STRATS = ['billsFirst', 'hillValley', 'r503020', 'r602020', 'r702010', 'payYourselfFirst', 'zeroBased'] as const;

/** Merge untrusted (imported / URL / storage) data onto defaults, dropping anything malformed. */
export function sanitize(raw: unknown): AppState {
  const d = defaultState();
  if (!isObj(raw)) return d;
  const k = isObj(raw.known) ? raw.known : {};
  const e = isObj(raw.estimate) ? raw.estimate : {};
  const st = isObj(raw.settings) ? raw.settings : {};
  const legacy = raw.version !== 2;
  const ded = (v: unknown, def: { value: number; unit: '$' | '%' }) =>
    isObj(v) ? { value: num(v.value, def.value), unit: str(v.unit, ['$', '%'] as const, def.unit) } : def;

  const sw = isObj(k.swing) ? k.swing : {};
  const frequency = str(e.frequency, PAY, d.estimate.frequency);
  // v1 stored manual regular/OT hours per WEEK; v2 stores them per pay session.
  const hrsScale = legacy ? WEEKS_PER_PERIOD[frequency] : 1;
  const slots = (v: unknown) =>
    Array.isArray(v) ? v.filter((x): x is 'S' | 'L' => x === 'S' || x === 'L').slice(0, 26) : null;

  return {
    version: 2,
    incomeMode: str(raw.incomeMode, ['known', 'estimate'] as const, d.incomeMode),
    known: {
      payMode: k.schedule === 'alternating' ? 'alternating' : str(k.payMode, ['fixed', 'alternating', 'swing'] as const, d.known.payMode),
      schedule: str(k.schedule, PAY, d.known.schedule),
      amount: num(k.amount, d.known.amount),
      amountA: num(k.amountA, d.known.amountA),
      amountB: num(k.amountB, d.known.amountB),
      labelA: text(k.labelA, d.known.labelA),
      labelB: text(k.labelB, d.known.labelB),
      currentWeek: str(k.currentWeek, ['A', 'B'] as const, 'A'),
      override: typeof k.override === 'number' && Number.isFinite(k.override) ? k.override : null,
      extra: num(k.extra, 0),
      swing: {
        rotation: str(sw.rotation, ['223', '4on4off', 'custom'] as const, d.known.swing.rotation),
        frequency: str(sw.frequency, ['weekly', 'biweekly'] as const, d.known.swing.frequency),
        shortAmount: num(sw.shortAmount, 0),
        longAmount: num(sw.longAmount, 0),
        current: str(sw.current, ['S', 'L'] as const, 'S'),
        customPattern: slots(sw.customPattern) ?? d.known.swing.customPattern,
      },
    },
    estimate: {
      payType: str(e.payType, ['hourly', 'salary'] as const, d.estimate.payType),
      rate: num(e.rate, d.estimate.rate),
      // Old saves used separate regular/OT fields: keep them in manual mode so nothing changes.
      hoursMode: legacy && !('hoursMode' in e) ? 'manual' : str(e.hoursMode, ['auto', 'manual'] as const, d.estimate.hoursMode),
      totalHours: num(e.totalHours, legacy ? (num(e.regHours, 40) + num(e.otHours, 0)) * hrsScale : d.estimate.totalHours),
      otRule: str(e.otRule, ['period', 'perWeek'] as const, 'period'),
      week1Hours: num(e.week1Hours, 40),
      week2Hours: num(e.week2Hours, 40),
      regHours: num(e.regHours, d.estimate.regHours) * hrsScale,
      otHours: num(e.otHours, d.estimate.otHours) * hrsScale,
      otMultiplier: num(e.otMultiplier, d.estimate.otMultiplier),
      days: num(e.days, d.estimate.days),
      salary: num(e.salary, d.estimate.salary),
      frequency,
      filing: str(e.filing, ['single', 'married', 'hoh'] as const, d.estimate.filing),
      state: typeof e.state === 'string' && /^[A-Z]{2}$/.test(e.state) ? e.state : d.estimate.state,
      retirement: ded(e.retirement, d.estimate.retirement),
      health: ded(e.health, d.estimate.health),
      localRate: num(e.localRate, 0),
      extra: num(e.extra, 0),
    },
    bills: Array.isArray(raw.bills)
      ? raw.bills.filter(isObj).slice(0, 200).map((b) => ({
          id: typeof b.id === 'string' ? b.id : uid(),
          name: text(b.name, 'Bill'),
          amount: num(b.amount, 0),
          frequency: str(b.frequency, BILLF, 'monthly'),
        }))
      : [],
    cushion: typeof raw.cushion === 'number' && Number.isFinite(raw.cushion) ? raw.cushion : null,
    strategy: str(raw.strategy, STRATS, d.strategy),
    settings: {
      bfSavePct: num(st.bfSavePct, d.settings.bfSavePct),
      floorWeekly: num(st.floorWeekly, d.settings.floorWeekly),
      // Saves from before the auto floor existed: the untouched old default (85) becomes Auto.
      floorMode:
        st.floorMode === 'auto' || st.floorMode === 'custom'
          ? st.floorMode
          : typeof st.floorWeekly === 'number' && st.floorWeekly !== 85
            ? 'custom'
            : 'auto',
      hvCapWeekly: num(st.hvCapWeekly, d.settings.hvCapWeekly),
      zbCategories: Array.isArray(st.zbCategories)
        ? st.zbCategories.filter(isObj).slice(0, 100).map((c) => ({
            id: typeof c.id === 'string' ? c.id : uid(),
            name: text(c.name, 'Category'),
            amount: num(c.amount, 0),
            kind: str(c.kind, ['savings', 'spend', 'buffer'] as const, 'spend'),
          }))
        : d.settings.zbCategories,
    },
    calendar: sanitizeCalendar(raw.calendar),
  };
}

// ---------- persistence ----------

export function loadLocal(): AppState | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? sanitize(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

export function saveLocal(state: AppState) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    /* storage full or blocked — app keeps working in-memory */
  }
}

export function encodeState(state: AppState): string {
  return LZString.compressToEncodedURIComponent(JSON.stringify(state));
}

export function decodeState(encoded: string): AppState | null {
  try {
    const json = LZString.decompressFromEncodedURIComponent(encoded);
    if (!json) return null;
    return sanitize(JSON.parse(json));
  } catch {
    return null;
  }
}

export function buildSyncLink(state: AppState): string {
  const { origin, pathname, search } = window.location;
  return `${origin}${pathname}${search}${HASH_PREFIX}${encodeState(state)}`;
}

/** Reads a `#state=` hash if present. */
export function readHashState(): AppState | null {
  const h = window.location.hash;
  if (!h.startsWith(HASH_PREFIX)) return null;
  return decodeState(h.slice(HASH_PREFIX.length));
}

export function clearHash() {
  const { pathname, search } = window.location;
  window.history.replaceState(null, '', pathname + search);
}

// ---------- first-visit routing ----------

export const OPENED_APP_KEY = 'shiftsplit_opened_app';

/** True when the user has entered real paycheck or bill data (not just untouched defaults). */
export function hasMeaningfulData(s: AppState): boolean {
  const k = s.known;
  const d = defaultState().estimate;
  const e = s.estimate;
  const estimateTouched = s.incomeMode === 'estimate' && (e.rate !== d.rate || e.salary !== d.salary || e.totalHours !== d.totalHours || e.state !== d.state || e.payType !== d.payType);
  return (
    s.bills.length > 0 ||
    k.amount > 0 ||
    k.amountA > 0 ||
    k.amountB > 0 ||
    k.swing.shortAmount > 0 ||
    k.swing.longAmount > 0 ||
    s.calendar.nextPayday !== null ||
    estimateTouched
  );
}

/** Returning visitors skip the landing page: saved data on this device, or they've opened the calculator before. */
export function isReturningVisitor(): boolean {
  try {
    if (localStorage.getItem(OPENED_APP_KEY) === 'true') return true;
  } catch {
    /* storage blocked */
  }
  const saved = loadLocal();
  return saved !== null && hasMeaningfulData(saved);
}

export function markOpenedApp() {
  try {
    localStorage.setItem(OPENED_APP_KEY, 'true');
  } catch {
    /* ignore */
  }
}
