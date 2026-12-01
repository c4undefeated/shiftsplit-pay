import type { EstimateIncome, FilingStatus, PayFrequency } from '../types';
import { PERIODS_PER_YEAR, WEEKS_PER_PERIOD } from '../frequency';
import { STATE_BY_CODE, scheduleFor, type ByStatus, type Schedule } from './states';

/** 2026 federal standard deduction (post-OBBBA, inflation adjusted). */
export const FEDERAL_STD_DEDUCTION: ByStatus<number> = { single: 16100, married: 32200, hoh: 24150 };

/** 2026 federal brackets as [floor, ratePercent]. */
export const FEDERAL_BRACKETS: ByStatus<Schedule> = {
  single: [[0, 10], [12400, 12], [50400, 22], [105700, 24], [201775, 32], [256225, 35], [640600, 37]],
  married: [[0, 10], [24800, 12], [100800, 22], [211400, 24], [403550, 32], [512450, 35], [768700, 37]],
  hoh: [[0, 10], [17700, 12], [67450, 22], [105700, 24], [201750, 32], [256200, 35], [640600, 37]],
};

export const SOCIAL_SECURITY_RATE = 0.062;
export const SOCIAL_SECURITY_WAGE_BASE = 184500;
export const MEDICARE_RATE = 0.0145;
export const ADDITIONAL_MEDICARE_RATE = 0.009;
export const ADDITIONAL_MEDICARE_THRESHOLD = 200000;

export function taxFromSchedule(taxable: number, schedule: Schedule): number {
  if (taxable <= 0) return 0;
  let tax = 0;
  for (let i = 0; i < schedule.length; i++) {
    const [floor, rate] = schedule[i];
    const ceiling = i + 1 < schedule.length ? schedule[i + 1][0] : Infinity;
    if (taxable <= floor) break;
    tax += (Math.min(taxable, ceiling) - floor) * (rate / 100);
  }
  return tax;
}

export function marginalRate(taxable: number, schedule: Schedule): number {
  let rate = 0;
  for (const [floor, r] of schedule) if (taxable > floor) rate = r;
  return rate;
}

export function federalIncomeTax(annualTaxableWages: number, status: FilingStatus): number {
  const taxable = Math.max(0, annualTaxableWages - FEDERAL_STD_DEDUCTION[status]);
  return taxFromSchedule(taxable, FEDERAL_BRACKETS[status]);
}

export function ficaTax(annualFicaWages: number) {
  const ss = Math.min(Math.max(0, annualFicaWages), SOCIAL_SECURITY_WAGE_BASE) * SOCIAL_SECURITY_RATE;
  const medicare =
    Math.max(0, annualFicaWages) * MEDICARE_RATE +
    Math.max(0, annualFicaWages - ADDITIONAL_MEDICARE_THRESHOLD) * ADDITIONAL_MEDICARE_RATE;
  return { socialSecurity: ss, medicare };
}

export function stateIncomeTax(annualTaxableWages: number, stateCode: string, status: FilingStatus) {
  const info = STATE_BY_CODE[stateCode];
  if (!info || info.kind === 'none') {
    const payroll = info?.payroll ? statePayroll(annualTaxableWages, info.payroll) : 0;
    return { incomeTax: 0, payroll };
  }
  const std = info.stdDeduction === 'federal' ? FEDERAL_STD_DEDUCTION[status] : info.stdDeduction?.[status] ?? 0;
  const exemption = info.exemption?.[status] ?? 0;
  const taxable = Math.max(0, annualTaxableWages - std - exemption);
  let tax = taxFromSchedule(taxable, scheduleFor(info, status));
  tax -= info.credit?.[status] ?? 0;

  if (info.code === 'UT') {
    // Utah taxpayer tax credit: 6% of federal std deduction, reduced by 1.3% of income over a base.
    const base = status === 'married' ? 36426 : status === 'hoh' ? 27320 : 18213;
    const credit = Math.max(0, FEDERAL_STD_DEDUCTION[status] * 0.06 - Math.max(0, annualTaxableWages - base) * 0.013);
    tax -= credit;
  }
  return { incomeTax: Math.max(0, tax), payroll: info.payroll ? statePayroll(annualTaxableWages, info.payroll) : 0 };
}

function statePayroll(wages: number, p: { rate: number; wageCap?: number }) {
  return Math.min(wages, p.wageCap ?? Infinity) * (p.rate / 100);
}

export interface HoursBreakdown {
  regHours: number;
  otHours: number;
  totalHours: number;
  /** Hours threshold per pay session (null when entered manually or per-week rule). */
  threshold: number | null;
  ruleLabel: string;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/**
 * Split hours into regular vs overtime for one pay session.
 * Weekly: OT after 40. Biweekly: OT after 80 for the period, or after 40 in each week.
 * Semi-monthly / monthly: OT after 40 hrs/week on average (40 × weeks in the period).
 */
export function splitHours(e: EstimateIncome): HoursBreakdown {
  const pos = (n: number) => Math.max(0, n || 0);
  if (e.hoursMode === 'manual') {
    const reg = pos(e.regHours);
    const ot = pos(e.otHours);
    return { regHours: reg, otHours: ot, totalHours: reg + ot, threshold: null, ruleLabel: 'Regular & overtime entered manually' };
  }
  if (e.frequency === 'biweekly' && e.otRule === 'perWeek') {
    const w1 = pos(e.week1Hours);
    const w2 = pos(e.week2Hours);
    const reg = Math.min(w1, 40) + Math.min(w2, 40);
    return { regHours: reg, otHours: w1 + w2 - reg, totalHours: w1 + w2, threshold: null, ruleLabel: 'Overtime after 40 hrs in each week' };
  }
  const total = pos(e.totalHours);
  const threshold = round2(40 * WEEKS_PER_PERIOD[e.frequency]);
  const reg = Math.min(total, threshold);
  const ruleLabel =
    e.frequency === 'weekly'
      ? 'Overtime after 40 hrs/week'
      : e.frequency === 'biweekly'
        ? 'Overtime after 80 hrs per 2-week check'
        : `Overtime after 40 hrs/week avg (${threshold} hrs per check)`;
  return { regHours: reg, otHours: total - reg, totalHours: total, threshold, ruleLabel };
}

export interface PaystubResult {
  hours: HoursBreakdown | null;
  hourlyRate: number;
  otRate: number;
  frequency: PayFrequency;
  periods: number;
  gross: number;
  regularPay: number;
  overtimePay: number;
  weeklyGross: number;
  dailyGross: number;
  dailyNet: number;
  retirement: number;
  health: number;
  federal: number;
  socialSecurity: number;
  medicare: number;
  fica: number;
  state: number;
  statePayroll: number;
  statePayrollLabel: string | null;
  local: number;
  totalTax: number;
  net: number;
  effectiveRate: number;
  federalMarginal: number;
  annualGross: number;
  annualNet: number;
}

const resolve = (d: { value: number; unit: '$' | '%' }, gross: number) =>
  Math.max(0, d.unit === '%' ? (gross * d.value) / 100 : d.value);

/**
 * Annualized paycheck method: project the check to a full year, compute annual
 * tax liability, then divide back down to one pay period.
 */
export function estimatePaycheck(e: EstimateIncome): PaystubResult {
  const periods = PERIODS_PER_YEAR[e.frequency];
  const weeksPerCheck = WEEKS_PER_PERIOD[e.frequency];

  let regularPay: number;
  let overtimePay: number;
  let hours: HoursBreakdown | null = null;
  const hourlyRate = Math.max(0, e.rate);
  const otRate = hourlyRate * Math.max(1, e.otMultiplier || 1.5);
  if (e.payType === 'hourly') {
    // Hours are for the whole pay session.
    hours = splitHours(e);
    regularPay = hourlyRate * hours.regHours;
    overtimePay = otRate * hours.otHours;
  } else {
    regularPay = Math.max(0, e.salary) / periods;
    overtimePay = 0;
  }
  const gross = regularPay + overtimePay;
  const retirement = Math.min(gross, resolve(e.retirement, gross));
  const health = Math.min(gross - retirement, resolve(e.health, gross));

  const annualGross = gross * periods;
  const annualIncomeWages = (gross - retirement - health) * periods;
  const annualFicaWages = (gross - health) * periods;

  const fedAnnual = federalIncomeTax(annualIncomeWages, e.filing);
  const fica = ficaTax(annualFicaWages);
  const st = stateIncomeTax(annualIncomeWages, e.state, e.filing);
  const localAnnual = Math.max(0, annualIncomeWages) * (Math.max(0, e.localRate) / 100);

  const federal = fedAnnual / periods;
  const socialSecurity = fica.socialSecurity / periods;
  const medicare = fica.medicare / periods;
  const state = st.incomeTax / periods;
  const statePayrollAmt = st.payroll / periods;
  const local = localAnnual / periods;
  const totalTax = federal + socialSecurity + medicare + state + statePayrollAmt + local;
  const net = Math.max(0, gross - retirement - health - totalTax);

  const weeklyGross = gross / weeksPerCheck;
  const days = Math.max(1, Math.min(7, Math.round(e.days) || 5));
  const info = STATE_BY_CODE[e.state];

  return {
    hours,
    hourlyRate,
    otRate,
    frequency: e.frequency,
    periods,
    gross,
    regularPay,
    overtimePay,
    weeklyGross,
    dailyGross: weeklyGross / days,
    dailyNet: net / weeksPerCheck / days,
    retirement,
    health,
    federal,
    socialSecurity,
    medicare,
    fica: socialSecurity + medicare,
    state,
    statePayroll: statePayrollAmt,
    statePayrollLabel: info?.payroll?.label ?? null,
    local,
    totalTax,
    net,
    effectiveRate: gross > 0 ? totalTax / gross : 0,
    federalMarginal: marginalRate(Math.max(0, annualIncomeWages - FEDERAL_STD_DEDUCTION[e.filing]), FEDERAL_BRACKETS[e.filing]),
    annualGross,
    annualNet: net * periods,
  };
}
