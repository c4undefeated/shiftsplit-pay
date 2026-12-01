import { describe, expect, it } from 'vitest';
import { estimatePaycheck, federalIncomeTax, ficaTax, stateIncomeTax, taxFromSchedule } from '../tax/engine';
import { STATES } from '../tax/states';
import { defaultState, presetState, sanitize, encodeState, decodeState } from '../storage';
import { billPerPaycheck, conversionLabel } from '../frequency';
import { allocate, buildPlan, fourWeekProjection, recommend } from '../plan';

describe('federal', () => {
  it('computes 2026 single tax on $60k wages', () => {
    // taxable 43,900 → 1,240 + 31,500 × 12% = 5,020
    expect(federalIncomeTax(60000, 'single')).toBeCloseTo(5020, 2);
  });
  it('is zero below the standard deduction', () => {
    expect(federalIncomeTax(16000, 'single')).toBe(0);
    expect(federalIncomeTax(32000, 'married')).toBe(0);
  });
  it('applies FICA wage cap and additional Medicare', () => {
    const f = ficaTax(250000);
    expect(f.socialSecurity).toBeCloseTo(184500 * 0.062, 2);
    expect(f.medicare).toBeCloseTo(250000 * 0.0145 + 50000 * 0.009, 2);
  });
});

describe('state table', () => {
  it('covers all 50 states + DC', () => {
    expect(STATES).toHaveLength(51);
    expect(new Set(STATES.map((s) => s.code)).size).toBe(51);
  });
  it('no-tax states charge nothing', () => {
    for (const c of ['AK', 'FL', 'NV', 'NH', 'SD', 'TN', 'TX', 'WY']) expect(stateIncomeTax(80000, c, 'single').incomeTax).toBe(0);
  });
  it('NC flat 3.99% after standard deduction', () => {
    expect(stateIncomeTax(60000, 'NC', 'single').incomeTax).toBeCloseTo((60000 - 12750) * 0.0399, 2);
  });
  it('PA flat with no deduction', () => {
    expect(stateIncomeTax(50000, 'PA', 'single').incomeTax).toBeCloseTo(1535, 2);
  });
  it('brackets are ascending everywhere', () => {
    for (const s of STATES) for (let i = 1; i < s.single.length; i++) expect(s.single[i][0]).toBeGreaterThan(s.single[i - 1][0]);
  });
  it('progressive schedule math', () => {
    expect(taxFromSchedule(15000, [[0, 10], [10000, 20]])).toBeCloseTo(2000, 5);
  });
});

describe('paycheck estimate', () => {
  it('hourly OT gross', () => {
    const s = defaultState().estimate;
    const r = estimatePaycheck({ ...s, rate: 20, regHours: 40, otHours: 10, otMultiplier: 1.5, frequency: 'weekly', state: 'TX' });
    expect(r.regularPay).toBe(800);
    expect(r.overtimePay).toBe(300);
    expect(r.gross).toBe(1100);
    expect(r.net).toBeLessThan(1100);
    expect(r.net).toBeCloseTo(r.gross - r.totalTax, 6);
  });
  it('salary biweekly TX', () => {
    const s = defaultState().estimate;
    const r = estimatePaycheck({ ...s, payType: 'salary', salary: 60000, frequency: 'biweekly', state: 'TX' });
    expect(r.gross).toBeCloseTo(60000 / 26, 6);
    expect(r.federal * 26).toBeCloseTo(5020, 1);
    expect(r.fica * 26).toBeCloseTo(4590, 1);
  });
});

describe('bills', () => {
  it('normalizes to weekly pay', () => {
    expect(billPerPaycheck(100, 'biweekly', 'weekly')).toBeCloseTo(50);
    expect(billPerPaycheck(1300, 'monthly', 'weekly')).toBeCloseTo(300);
    expect(billPerPaycheck(520, 'yearly', 'weekly')).toBeCloseTo(10);
    expect(billPerPaycheck(100, 'semimonthly', 'weekly')).toBeCloseTo(2400 / 52);
    expect(conversionLabel('monthly', 'weekly')).toBe('÷ 4.333');
    expect(conversionLabel('weekly', 'biweekly')).toBe('× 2');
  });
});

describe('allocation', () => {
  const settings = defaultState().settings;
  it('bills-first 70/30 split', () => {
    const a = allocate(1000, 400, 'weekly', 'billsFirst', { ...settings, floorWeekly: 0 });
    expect(a.bills).toBe(400);
    expect(a.savings).toBeCloseTo(420);
    expect(a.spend).toBeCloseTo(180);
  });
  it('bills-first floor protects living cash', () => {
    const a = allocate(600, 400, 'weekly', 'billsFirst', { ...settings, floorWeekly: 85 });
    expect(a.spend).toBeCloseTo(85);
    expect(a.savings).toBeCloseTo(115);
  });
  it('hill & valley caps living', () => {
    const a = allocate(1000, 400, 'weekly', 'hillValley', { ...settings, hvCapWeekly: 250 });
    expect(a.spend).toBe(250);
    expect(a.savings).toBe(350);
  });
  it('every strategy sums to net', () => {
    for (const id of ['billsFirst', 'hillValley', 'r503020', 'r602020', 'r702010', 'payYourselfFirst'] as const) {
      for (const [net, b] of [[1000, 300], [800, 600], [500, 700]]) {
        const a = allocate(net, b, 'weekly', id, settings);
        expect(a.bills + a.savings + a.spend + a.buffer + a.unassigned).toBeCloseTo(net, 6);
        expect(Math.min(a.savings, a.spend, a.buffer)).toBeGreaterThanOrEqual(0);
      }
    }
  });
  it('flags 50/30/20 when bills exceed needs', () => {
    expect(allocate(1000, 600, 'weekly', 'r503020', settings).alerts.length).toBeGreaterThan(0);
  });
});

describe('plan', () => {
  it('alternating preset builds A/B projection and recommends bills-first', () => {
    const p = buildPlan(presetState('alternating'));
    expect(p.cycle).toHaveLength(2);
    const weeks = fourWeekProjection(p);
    expect(weeks.map((w) => w.check?.key)).toEqual(['A', 'B', 'A', 'B']);
    expect(recommend(p).id).toBe('billsFirst');
    expect(p.setAside).toBe(500);
  });
  it('biweekly salary pays weeks 1 and 3', () => {
    const p = buildPlan(presetState('biweeklySalary'));
    expect(fourWeekProjection(p).map((w) => !!w.check)).toEqual([true, false, true, false]);
  });
  it('round-trips state through the sync link encoding', () => {
    const s = presetState('hourlyOT');
    expect(decodeState(encodeState(s))).toEqual(s);
  });
  it('sanitize rejects garbage', () => {
    const s = sanitize({ strategy: 'evil', bills: [{ amount: 'x' }], estimate: { state: '<script>' } });
    expect(s.strategy).toBe('billsFirst');
    expect(s.bills[0].amount).toBe(0);
    expect(s.estimate.state).toBe('TX');
  });
});
