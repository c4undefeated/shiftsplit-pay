import type { FilingStatus } from '../types';

/**
 * A bracket schedule written as [incomeFloor, ratePercent] pairs:
 * income above each floor (up to the next floor) is taxed at that rate.
 */
export type Schedule = ReadonlyArray<readonly [number, number]>;

export type ByStatus<T> = { single: T; married: T; hoh: T };

export interface StateTaxInfo {
  code: string;
  name: string;
  kind: 'none' | 'flat' | 'progressive';
  /** Single-filer schedule. */
  single: Schedule;
  /** Married filing jointly schedule; 'double' = single thresholds × 2; omitted = same as single. */
  married?: Schedule | 'double';
  /** Head of household schedule; omitted = same as single. 'married' = use married schedule. */
  hoh?: Schedule | 'married';
  /** Standard deduction amounts or 'federal' to mirror the 2026 federal standard deduction. */
  stdDeduction?: ByStatus<number> | 'federal';
  /** Personal exemption amounts (subtracted from income). */
  exemption?: ByStatus<number>;
  /** Non-refundable personal credits subtracted from computed tax. */
  credit?: ByStatus<number>;
  /** Employee-paid state payroll tax (e.g. CA SDI). */
  payroll?: { rate: number; label: string; wageCap?: number };
  /** Short note shown under the selector. */
  note?: string;
  /** Hint that a local income tax commonly applies. */
  localHint?: string;
}

const flat = (rate: number): Schedule => [[0, rate]];
const same = (n: number): ByStatus<number> => ({ single: n, married: n, hoh: n });

/**
 * 2026 state income tax approximations for paycheck budgeting.
 * Values reflect enacted 2026 rates where known, otherwise the most recent
 * published (2025) brackets and deductions. Estimates only.
 */
export const STATES: StateTaxInfo[] = [
  {
    code: 'AL', name: 'Alabama', kind: 'progressive',
    single: [[0, 2], [500, 4], [3000, 5]],
    married: [[0, 2], [1000, 4], [6000, 5]],
    hoh: [[0, 2], [500, 4], [3000, 5]],
    stdDeduction: { single: 3000, married: 8500, hoh: 5200 },
    exemption: { single: 1500, married: 3000, hoh: 3000 },
    note: 'AL also lets you deduct federal tax paid; this estimate ignores that, so it may run slightly high.',
    localHint: 'Some AL cities (e.g. Birmingham 1%) levy an occupational tax.',
  },
  { code: 'AK', name: 'Alaska', kind: 'none', single: flat(0) },
  { code: 'AZ', name: 'Arizona', kind: 'flat', single: flat(2.5), stdDeduction: 'federal' },
  {
    code: 'AR', name: 'Arkansas', kind: 'progressive',
    single: [[0, 0], [5500, 2], [10900, 3], [15600, 3.4], [25700, 3.9]],
    stdDeduction: { single: 2410, married: 4820, hoh: 2410 },
    credit: { single: 29, married: 58, hoh: 58 },
  },
  {
    code: 'CA', name: 'California', kind: 'progressive',
    single: [[0, 1], [11079, 2], [26264, 4], [41452, 6], [57542, 8], [72724, 9.3], [371479, 10.3], [445771, 11.3], [742953, 12.3], [1000000, 13.3]],
    married: [[0, 1], [22158, 2], [52528, 4], [82904, 6], [115084, 8], [145448, 9.3], [742958, 10.3], [891542, 11.3], [1000000, 12.3], [1485906, 13.3]],
    hoh: [[0, 1], [22173, 2], [52530, 4], [67716, 6], [83805, 8], [98990, 9.3], [505208, 10.3], [606251, 11.3], [1000000, 12.3], [1010417, 13.3]],
    stdDeduction: { single: 5706, married: 11412, hoh: 11412 },
    credit: { single: 153, married: 306, hoh: 153 },
    payroll: { rate: 1.3, label: 'CA SDI' },
  },
  { code: 'CO', name: 'Colorado', kind: 'flat', single: flat(4.4), stdDeduction: 'federal', localHint: 'Denver & Aurora charge a small flat monthly OPT.' },
  {
    code: 'CT', name: 'Connecticut', kind: 'progressive',
    single: [[0, 2], [10000, 4.5], [50000, 5.5], [100000, 6], [200000, 6.5], [250000, 6.9], [500000, 6.99]],
    married: 'double',
    hoh: [[0, 2], [16000, 4.5], [80000, 5.5], [160000, 6], [320000, 6.5], [400000, 6.9], [800000, 6.99]],
    exemption: { single: 15000, married: 24000, hoh: 19000 },
    note: 'CT personal exemption phases out at higher incomes; estimate uses the full exemption.',
  },
  {
    code: 'DE', name: 'Delaware', kind: 'progressive',
    single: [[0, 0], [2000, 2.2], [5000, 3.9], [10000, 4.8], [20000, 5.2], [25000, 5.55], [60000, 6.6]],
    stdDeduction: { single: 3250, married: 6500, hoh: 3250 },
    credit: { single: 110, married: 220, hoh: 110 },
    localHint: 'Wilmington levies a 1.25% city wage tax.',
  },
  {
    code: 'DC', name: 'District of Columbia', kind: 'progressive',
    single: [[0, 4], [10000, 6], [40000, 6.5], [60000, 8.5], [250000, 9.25], [500000, 9.75], [1000000, 10.75]],
    stdDeduction: 'federal',
  },
  { code: 'FL', name: 'Florida', kind: 'none', single: flat(0) },
  {
    code: 'GA', name: 'Georgia', kind: 'flat', single: flat(5.19),
    stdDeduction: { single: 12000, married: 24000, hoh: 12000 },
  },
  {
    code: 'HI', name: 'Hawaii', kind: 'progressive',
    single: [[0, 1.4], [9600, 3.2], [14400, 5.5], [19200, 6.4], [24000, 6.8], [36000, 7.2], [48000, 7.6], [125000, 7.9], [175000, 8.25], [225000, 9], [275000, 10], [325000, 11]],
    married: 'double',
    hoh: [[0, 1.4], [14400, 3.2], [21600, 5.5], [28800, 6.4], [36000, 6.8], [54000, 7.2], [72000, 7.6], [187500, 7.9], [262500, 8.25], [337500, 9], [412500, 10], [487500, 11]],
    stdDeduction: { single: 8000, married: 16000, hoh: 12000 },
    exemption: { single: 1144, married: 2288, hoh: 1144 },
  },
  { code: 'ID', name: 'Idaho', kind: 'flat', single: flat(5.3), stdDeduction: 'federal' },
  { code: 'IL', name: 'Illinois', kind: 'flat', single: flat(4.95), exemption: { single: 2850, married: 5700, hoh: 2850 } },
  {
    code: 'IN', name: 'Indiana', kind: 'flat', single: flat(2.95), exemption: { single: 1000, married: 2000, hoh: 1000 },
    localHint: 'Every IN county adds a local income tax (≈0.5%–3%). Add yours in Local Tax %.',
  },
  { code: 'IA', name: 'Iowa', kind: 'flat', single: flat(3.8), stdDeduction: 'federal' },
  {
    code: 'KS', name: 'Kansas', kind: 'progressive',
    single: [[0, 5.2], [23000, 5.58]],
    married: 'double',
    stdDeduction: { single: 3605, married: 8240, hoh: 6180 },
    exemption: { single: 9160, married: 18320, hoh: 9160 },
  },
  {
    code: 'KY', name: 'Kentucky', kind: 'flat', single: flat(3.5), stdDeduction: same(3270),
    localHint: 'Many KY cities/counties levy an occupational tax (≈1%–2.5%).',
  },
  { code: 'LA', name: 'Louisiana', kind: 'flat', single: flat(3), stdDeduction: { single: 12500, married: 25000, hoh: 25000 } },
  {
    code: 'ME', name: 'Maine', kind: 'progressive',
    single: [[0, 5.8], [26800, 6.75], [63450, 7.15]],
    married: [[0, 5.8], [53600, 6.75], [126900, 7.15]],
    hoh: [[0, 5.8], [40200, 6.75], [95150, 7.15]],
    stdDeduction: 'federal',
    exemption: { single: 5150, married: 10300, hoh: 5150 },
  },
  {
    code: 'MD', name: 'Maryland', kind: 'progressive',
    single: [[0, 2], [1000, 3], [2000, 4], [3000, 4.75], [100000, 5], [125000, 5.25], [150000, 5.5], [250000, 5.75], [500000, 6.25], [1000000, 6.5]],
    married: [[0, 2], [1000, 3], [2000, 4], [3000, 4.75], [150000, 5], [175000, 5.25], [225000, 5.5], [300000, 5.75], [600000, 6.25], [1200000, 6.5]],
    hoh: 'married',
    stdDeduction: { single: 3350, married: 6700, hoh: 6700 },
    exemption: { single: 3200, married: 6400, hoh: 3200 },
    localHint: 'MD counties add 2.25%–3.3% local tax. Add yours in Local Tax %.',
  },
  {
    code: 'MA', name: 'Massachusetts', kind: 'progressive',
    single: [[0, 5], [1083150, 9]],
    married: [[0, 5], [1083150, 9]],
    exemption: { single: 4400, married: 8800, hoh: 6800 },
  },
  {
    code: 'MI', name: 'Michigan', kind: 'flat', single: flat(4.25), exemption: { single: 5800, married: 11600, hoh: 5800 },
    localHint: 'Detroit (2.4%) and ~24 MI cities levy a city income tax.',
  },
  {
    code: 'MN', name: 'Minnesota', kind: 'progressive',
    single: [[0, 5.35], [32570, 6.8], [106990, 7.85], [198630, 9.85]],
    married: [[0, 5.35], [47620, 6.8], [189180, 7.85], [330410, 9.85]],
    hoh: [[0, 5.35], [40100, 6.8], [161130, 7.85], [264050, 9.85]],
    stdDeduction: { single: 14950, married: 29900, hoh: 22500 },
  },
  {
    code: 'MS', name: 'Mississippi', kind: 'flat',
    single: [[0, 0], [10000, 4]],
    stdDeduction: { single: 2300, married: 4600, hoh: 3400 },
    exemption: { single: 6000, married: 12000, hoh: 9500 },
  },
  {
    code: 'MO', name: 'Missouri', kind: 'progressive',
    single: [[0, 0], [1313, 2], [2626, 2.5], [3939, 3], [5252, 3.5], [6565, 4], [7878, 4.5], [9191, 4.7]],
    stdDeduction: 'federal',
    localHint: 'Kansas City & St. Louis levy a 1% earnings tax.',
  },
  {
    code: 'MT', name: 'Montana', kind: 'progressive',
    single: [[0, 4.7], [47500, 5.65]],
    married: 'double',
    hoh: [[0, 4.7], [71250, 5.65]],
    stdDeduction: 'federal',
  },
  {
    code: 'NE', name: 'Nebraska', kind: 'progressive',
    single: [[0, 2.46], [4030, 3.51], [24120, 4.55]],
    married: 'double',
    hoh: [[0, 2.46], [7510, 3.51], [38590, 4.55]],
    stdDeduction: { single: 8600, married: 17200, hoh: 12600 },
    credit: { single: 171, married: 342, hoh: 171 },
  },
  { code: 'NV', name: 'Nevada', kind: 'none', single: flat(0) },
  { code: 'NH', name: 'New Hampshire', kind: 'none', single: flat(0), note: 'No tax on wages.' },
  {
    code: 'NJ', name: 'New Jersey', kind: 'progressive',
    single: [[0, 1.4], [20000, 1.75], [35000, 3.5], [40000, 5.525], [75000, 6.37], [500000, 8.97], [1000000, 10.75]],
    married: [[0, 1.4], [20000, 1.75], [50000, 2.45], [70000, 3.5], [80000, 5.525], [150000, 6.37], [500000, 8.97], [1000000, 10.75]],
    hoh: 'married',
    exemption: { single: 1000, married: 2000, hoh: 1000 },
    payroll: { rate: 0.42, label: 'NJ SDI/FLI', wageCap: 171100 },
    localHint: 'Newark levies a 1% payroll tax (employer-paid).',
  },
  {
    code: 'NM', name: 'New Mexico', kind: 'progressive',
    single: [[0, 1.5], [5500, 3.2], [16500, 4.3], [33500, 4.7], [66500, 4.9], [210000, 5.9]],
    married: [[0, 1.5], [8000, 3.2], [25000, 4.3], [50000, 4.7], [100000, 4.9], [315000, 5.9]],
    hoh: 'married',
    stdDeduction: 'federal',
  },
  {
    code: 'NY', name: 'New York', kind: 'progressive',
    single: [[0, 3.9], [8500, 4.4], [11700, 5.15], [13900, 5.4], [80650, 5.9], [215400, 6.85], [1077550, 9.65], [5000000, 10.3], [25000000, 10.9]],
    married: [[0, 3.9], [17150, 4.4], [23600, 5.15], [27900, 5.4], [161550, 5.9], [323200, 6.85], [2155350, 9.65], [5000000, 10.3], [25000000, 10.9]],
    hoh: [[0, 3.9], [12800, 4.4], [17650, 5.15], [20900, 5.4], [107650, 5.9], [269300, 6.85], [1616450, 9.65], [5000000, 10.3], [25000000, 10.9]],
    stdDeduction: { single: 8000, married: 16050, hoh: 11200 },
    payroll: { rate: 0.89, label: 'NY SDI/PFL', wageCap: 98000 },
    localHint: 'NYC residents add ≈3.08%–3.88%; Yonkers adds a surcharge.',
  },
  {
    code: 'NC', name: 'North Carolina', kind: 'flat', single: flat(3.99),
    stdDeduction: { single: 12750, married: 25500, hoh: 19125 },
  },
  {
    code: 'ND', name: 'North Dakota', kind: 'progressive',
    single: [[0, 0], [48475, 1.95], [244825, 2.5]],
    married: [[0, 0], [80975, 1.95], [298075, 2.5]],
    hoh: [[0, 0], [64950, 1.95], [271450, 2.5]],
    stdDeduction: 'federal',
  },
  {
    code: 'OH', name: 'Ohio', kind: 'flat',
    single: [[0, 0], [26050, 2.75]],
    exemption: same(2400),
    localHint: 'Most OH cities levy 1%–2.5% municipal income tax. Add yours in Local Tax %.',
  },
  {
    code: 'OK', name: 'Oklahoma', kind: 'progressive',
    single: [[0, 0], [3750, 2.5], [4900, 3.5], [7200, 4.5]],
    married: 'double',
    hoh: 'married',
    stdDeduction: { single: 6350, married: 12700, hoh: 9350 },
    exemption: { single: 1000, married: 2000, hoh: 1000 },
  },
  {
    code: 'OR', name: 'Oregon', kind: 'progressive',
    single: [[0, 4.75], [4400, 6.75], [11050, 8.75], [125000, 9.9]],
    married: 'double',
    hoh: 'married',
    stdDeduction: { single: 2835, married: 5670, hoh: 4560 },
    credit: { single: 256, married: 512, hoh: 256 },
    payroll: { rate: 0.4, label: 'OR Paid Leave', wageCap: 184500 },
    localHint: 'Portland Metro & Multnomah County add tax on higher incomes.',
  },
  {
    code: 'PA', name: 'Pennsylvania', kind: 'flat', single: flat(3.07),
    localHint: 'Almost every PA municipality levies an EIT (≈1%; Philadelphia ≈3.75%).',
  },
  {
    code: 'RI', name: 'Rhode Island', kind: 'progressive',
    single: [[0, 3.75], [79900, 4.75], [181650, 5.99]],
    stdDeduction: { single: 10900, married: 21800, hoh: 16350 },
    exemption: { single: 5100, married: 10200, hoh: 5100 },
    payroll: { rate: 1.3, label: 'RI TDI', wageCap: 89200 },
  },
  {
    code: 'SC', name: 'South Carolina', kind: 'progressive',
    single: [[0, 0], [3560, 3], [17830, 6]],
    stdDeduction: 'federal',
  },
  { code: 'SD', name: 'South Dakota', kind: 'none', single: flat(0) },
  { code: 'TN', name: 'Tennessee', kind: 'none', single: flat(0) },
  { code: 'TX', name: 'Texas', kind: 'none', single: flat(0) },
  {
    code: 'UT', name: 'Utah', kind: 'flat', single: flat(4.45),
    note: 'Includes Utah’s taxpayer credit (6% of the federal standard deduction, phased out at higher incomes).',
  },
  {
    code: 'VT', name: 'Vermont', kind: 'progressive',
    single: [[0, 3.35], [47900, 6.6], [116000, 7.6], [242000, 8.75]],
    married: [[0, 3.35], [79950, 6.6], [193300, 7.6], [294600, 8.75]],
    hoh: [[0, 3.35], [64200, 6.6], [165700, 7.6], [268300, 8.75]],
    stdDeduction: { single: 7400, married: 14850, hoh: 11100 },
    exemption: { single: 5300, married: 10600, hoh: 5300 },
  },
  {
    code: 'VA', name: 'Virginia', kind: 'progressive',
    single: [[0, 2], [3000, 3], [5000, 5], [17000, 5.75]],
    stdDeduction: { single: 8750, married: 17500, hoh: 8750 },
    exemption: { single: 930, married: 1860, hoh: 930 },
  },
  {
    code: 'WA', name: 'Washington', kind: 'none', single: flat(0),
    payroll: { rate: 1.13, label: 'WA PFML + Cares', wageCap: 184500 },
  },
  {
    code: 'WV', name: 'West Virginia', kind: 'progressive',
    single: [[0, 2.16], [10000, 2.82], [25000, 3.17], [40000, 4.23], [60000, 4.59]],
    exemption: { single: 2000, married: 4000, hoh: 2000 },
  },
  {
    code: 'WI', name: 'Wisconsin', kind: 'progressive',
    single: [[0, 3.5], [14680, 4.4], [29370, 5.3], [323290, 7.65]],
    married: [[0, 3.5], [19580, 4.4], [39150, 5.3], [431060, 7.65]],
    stdDeduction: { single: 13560, married: 25110, hoh: 17520 },
    exemption: { single: 700, married: 1400, hoh: 700 },
    note: 'WI standard deduction shrinks as income rises; estimate uses the maximum amount.',
  },
  { code: 'WY', name: 'Wyoming', kind: 'none', single: flat(0) },
];

export const STATE_BY_CODE: Record<string, StateTaxInfo> = Object.fromEntries(STATES.map((s) => [s.code, s]));

export function scheduleFor(info: StateTaxInfo, status: FilingStatus): Schedule {
  const doubled = (s: Schedule): Schedule => s.map(([floor, rate]) => [floor * 2, rate] as const);
  const married = info.married === 'double' ? doubled(info.single) : info.married ?? info.single;
  if (status === 'married') return married;
  if (status === 'hoh') {
    if (info.hoh === 'married') return married;
    return info.hoh ?? info.single;
  }
  return info.single;
}

/** Top marginal rate for display (e.g. "5.75%"). */
export function topRate(info: StateTaxInfo): number {
  return info.single[info.single.length - 1][1];
}
