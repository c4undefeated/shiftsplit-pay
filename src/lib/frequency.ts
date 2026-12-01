import type { BillFrequency, KnownSchedule, PayFrequency } from './types';

export const PERIODS_PER_YEAR: Record<PayFrequency, number> = {
  weekly: 52,
  biweekly: 26,
  semimonthly: 24,
  monthly: 12,
};

export const BILL_OCCURRENCES_PER_YEAR: Record<BillFrequency, number> = {
  weekly: 52,
  biweekly: 26,
  semimonthly: 24,
  monthly: 12,
  yearly: 1,
};

/** How many calendar weeks one paycheck covers. */
export const WEEKS_PER_PERIOD: Record<PayFrequency, number> = {
  weekly: 1,
  biweekly: 2,
  semimonthly: 52 / 24,
  monthly: 52 / 12,
};

/** How many calendar days one paycheck covers (for the daily budget). */
export const DAYS_PER_PERIOD: Record<PayFrequency, number> = {
  weekly: 7,
  biweekly: 14,
  semimonthly: 365 / 24,
  monthly: 365 / 12,
};

export const PAY_FREQ_LABEL: Record<PayFrequency, string> = {
  weekly: 'Weekly',
  biweekly: 'Biweekly',
  semimonthly: 'Semi-Monthly',
  monthly: 'Monthly',
};

export const SCHEDULE_LABEL: Record<KnownSchedule, string> = {
  ...PAY_FREQ_LABEL,
  alternating: 'Alternating A / B',
};

export const BILL_FREQ_LABEL: Record<BillFrequency, string> = {
  weekly: 'Weekly',
  biweekly: 'Biweekly',
  semimonthly: 'Semi-Monthly',
  monthly: 'Monthly',
  yearly: 'Yearly',
};

export const PERIOD_NOUN: Record<PayFrequency, string> = {
  weekly: 'wk',
  biweekly: '2 wks',
  semimonthly: 'half-month',
  monthly: 'mo',
};

/** Alternating A/B schedules are paid weekly. */
export const scheduleToFrequency = (s: KnownSchedule): PayFrequency => (s === 'alternating' ? 'weekly' : s);

/**
 * Normalize a bill to an exact per-paycheck amount.
 * e.g. weekly pay: Biweekly ÷ 2, Semi-Monthly × 24 ÷ 52, Monthly ÷ 4.333, Yearly ÷ 52.
 */
export function billPerPaycheck(amount: number, billFreq: BillFrequency, payFreq: PayFrequency): number {
  return (Math.max(0, amount) * BILL_OCCURRENCES_PER_YEAR[billFreq]) / PERIODS_PER_YEAR[payFreq];
}

export function billMonthly(amount: number, billFreq: BillFrequency): number {
  return (Math.max(0, amount) * BILL_OCCURRENCES_PER_YEAR[billFreq]) / 12;
}

/** Human-readable conversion formula for a bill into the pay period. */
export function conversionLabel(billFreq: BillFrequency, payFreq: PayFrequency): string {
  const occ = BILL_OCCURRENCES_PER_YEAR[billFreq];
  const per = PERIODS_PER_YEAR[payFreq];
  if (occ === per) return '× 1';
  const ratio = per / occ;
  if (Number.isInteger(ratio)) return `÷ ${ratio}`;
  const inv = occ / per;
  if (Number.isInteger(inv)) return `× ${inv}`;
  if (occ === 12 && per === 52) return '÷ 4.333';
  return `× ${occ} ÷ ${per}`;
}
