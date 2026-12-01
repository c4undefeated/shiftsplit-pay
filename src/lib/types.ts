export type PayFrequency = 'weekly' | 'biweekly' | 'semimonthly' | 'monthly';
export type KnownSchedule = PayFrequency | 'alternating';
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

export interface KnownIncome {
  schedule: KnownSchedule;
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
}

export interface Deduction {
  value: number;
  unit: AmountUnit;
}

export interface EstimateIncome {
  payType: 'hourly' | 'salary';
  rate: number;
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
  version: 1;
  incomeMode: IncomeMode;
  known: KnownIncome;
  estimate: EstimateIncome;
  bills: Bill[];
  /** Rounded / cushion bill set-aside per paycheck; null = use exact. */
  cushion: number | null;
  strategy: StrategyId;
  settings: StrategySettings;
}
