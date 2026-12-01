export type PayFrequency = 'weekly' | 'biweekly' | 'semimonthly' | 'monthly';
/** Take-home pay modes: same check every payday, two alternating checks, or a rotating swing-shift pattern. */
export type KnownPayMode = 'fixed' | 'alternating' | 'swing';
export type SwingRotation = '223' | '4on4off' | 'custom';
/** S = short rotation check, L = long rotation check. */
export type RotationSlot = 'S' | 'L';
export type BillFrequency = 'weekly' | 'biweekly' | 'semimonthly' | 'monthly' | 'yearly';
export type FilingStatus = 'single' | 'married' | 'hoh';
export type IncomeMode = 'known' | 'estimate';
export type AmountUnit = '$' | '%';

export type StrategyId =
  | 'billsFirst'
  | 'hillValley'
  | 'r503020'
  | 'r602020'
  | 'r702010'
  | 'payYourselfFirst'
  | 'zeroBased';

export interface Bill {
  id: string;
  name: string;
  amount: number;
  frequency: BillFrequency;
}

export type ZeroBasedKind = 'savings' | 'spend' | 'buffer';

export interface ZeroBasedCategory {
  id: string;
  name: string;
  amount: number;
  kind: ZeroBasedKind;
}

export interface SwingIncome {
  rotation: SwingRotation;
  frequency: 'weekly' | 'biweekly';
  shortAmount: number;
  longAmount: number;
  /** Which rotation check just hit this payday. */
  current: RotationSlot;
  /** Custom check sequence (one entry per paycheck). */
  customPattern: RotationSlot[];
}

export interface KnownIncome {
  payMode: KnownPayMode;
  /** Pay frequency for the fixed / steady mode. */
  schedule: PayFrequency;
  amount: number;
  amountA: number;
  amountB: number;
  labelA: string;
  labelB: string;
  currentWeek: 'A' | 'B';
  /** One-off override for this check only; null = not used. */
  override: number | null;
  /** Extra side / gig income added to every check. */
  extra: number;
  swing: SwingIncome;
}

export interface Deduction {
  value: number;
  unit: AmountUnit;
}

export interface EstimateIncome {
  payType: 'hourly' | 'salary';
  rate: number;
  /** 'auto' = enter total hours and auto-split overtime; 'manual' = separate regular + OT fields. */
  hoursMode: 'auto' | 'manual';
  /** Total hours worked in the whole pay session (auto mode). */
  totalHours: number;
  /** Biweekly overtime rule: 'period' = over 80 hrs per check, 'perWeek' = over 40 in each week. */
  otRule: 'period' | 'perWeek';
  week1Hours: number;
  week2Hours: number;
  /** Manual mode: hours for the whole pay session. */
  regHours: number;
  otHours: number;
  otMultiplier: number;
  days: number;
  salary: number;
  frequency: PayFrequency;
  filing: FilingStatus;
  state: string;
  /** 401(k)/403(b)/traditional IRA via payroll – reduces income tax only. */
  retirement: Deduction;
  /** Section 125 health/dental/vision/FSA/HSA – reduces income tax AND FICA. */
  health: Deduction;
  /** Optional local / city / county income tax % (NYC, MD counties, OH cities, PA EIT, IN counties…). */
  localRate: number;
  extra: number;
}

export interface StrategySettings {
  bfSavePct: number;
  /** Minimum living cash per WEEK protected by Bills-First split. */
  floorWeekly: number;
  /** Hill & Valley weekly living cap. */
  hvCapWeekly: number;
  zbCategories: ZeroBasedCategory[];
}

export interface AppState {
  version: 2;
  incomeMode: IncomeMode;
  known: KnownIncome;
  estimate: EstimateIncome;
  bills: Bill[];
  /** Rounded / cushion bill set-aside per paycheck; null = use exact. */
  cushion: number | null;
  strategy: StrategyId;
  settings: StrategySettings;
}
