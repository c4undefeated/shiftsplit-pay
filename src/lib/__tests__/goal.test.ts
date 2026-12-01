import { describe, expect, it } from 'vitest';
import { earliestComfortableDate, paydaysUntil, planGoal } from '../afford';
import { buildPlan } from '../plan';
import { presetState } from '../storage';
import { toISO } from '../calendar';

// Alternating sample: A $612 / B $868, $500 set-aside, Bills-First 70/30, auto floor $50.
// Week A: 112 left → living 33.60 < floor → $50 living, $62 savings. Week B: 368 left → $257.60 savings.
const TODAY = new Date(2026, 11, 1);
const plan = () => buildPlan(presetState('alternating'), TODAY);

describe('payday counting', () => {
  it('counts paydays from today through the target (assumes today is payday without a calendar)', () => {
    const ps = paydaysUntil(plan(), new Date(2026, 11, 29), TODAY);
    expect(ps.map((p) => toISO(p.date))).toEqual(['2026-12-01', '2026-12-08', '2026-12-15', '2026-12-22', '2026-12-29']);
    expect(ps.map((p) => p.index)).toEqual([0, 1, 0, 1, 0]);
  });
  it('uses the real pay calendar when set', () => {
    const s = presetState('alternating');
    s.calendar.nextPayday = '2026-12-04';
    s.calendar.anchorIndex = 1;
    const ps = paydaysUntil(buildPlan(s, TODAY), new Date(2026, 11, 31), TODAY);
    expect(ps.map((p) => toISO(p.date))).toEqual(['2026-12-04', '2026-12-11', '2026-12-18', '2026-12-25']);
  });
  it('target before the next payday = zero paydays → too soon', () => {
    const s = presetState('alternating');
    s.calendar.nextPayday = '2026-12-04';
    const g = planGoal({ plan: buildPlan(s, TODAY), remaining: 50, target: new Date(2026, 11, 3), today: TODAY });
    expect(g.count).toBe(0);
    expect(g.rating).toBe('risky');
  });
});

describe('comfort-weighted split', () => {
  it('small goal: comfortable, short weeks keep ≥ 75% of their savings slice', () => {
    const g = planGoal({ plan: plan(), remaining: 200, target: new Date(2026, 11, 29), today: TODAY });
    expect(g.count).toBe(5);
    expect(g.capacity).toBeCloseTo(3 * 62 + 2 * 257.6, 6);
    expect(g.rating).toBe('comfortable');
    expect(g.split).toBe(true);
    expect(g.average).toBeCloseTo(40);
    expect(g.shortAmount).toBeCloseTo(15.5); // 25% of $62
    expect(g.longAmount).toBeCloseTo((200 - 3 * 15.5) / 2);
    expect(g.paydays.reduce((s, r) => s + r.amount, 0)).toBeCloseTo(200, 6);
    for (const r of g.paydays) expect(r.amount).toBeLessThanOrEqual(r.isShort ? 0.25 * r.savingsSlice + 1e-9 : r.safeMax + 1e-9);
    expect(g.next!.isShort).toBe(true);
  });
  it('pushing between 36% and 75% of savings capacity', () => {
    expect(planGoal({ plan: plan(), remaining: 400, target: new Date(2026, 11, 29), today: TODAY }).rating).toBe('pushing');
  });
  it('too soon above 75% and offers the earliest comfortable payday', () => {
    const g = planGoal({ plan: plan(), remaining: 600, target: new Date(2026, 11, 29), today: TODAY });
    expect(g.rating).toBe('risky');
    // needs Σ savings ≥ 600 / 0.35 = 1714.29 → reached on the 12th payday (Feb 16, 2027)
    expect(toISO(g.earliestComfortable!)).toBe('2027-02-16');
    const there = planGoal({ plan: plan(), remaining: 600, target: g.earliestComfortable!, today: TODAY });
    expect(there.rating).toBe('comfortable');
  });
  it('never takes more than the cash above bills + living floor', () => {
    const g = planGoal({ plan: plan(), remaining: 5000, target: new Date(2026, 11, 29), today: TODAY });
    expect(g.feasible).toBe(false);
    expect(g.rating).toBe('risky');
    for (const r of g.paydays) expect(r.amount).toBeLessThanOrEqual(r.safeMax + 1e-9);
  });
  it('steady pay → equal per-paycheck amounts', () => {
    const s = presetState('biweeklySalary');
    const g = planGoal({ plan: buildPlan(s, TODAY), remaining: 300, target: new Date(2027, 1, 1), today: TODAY });
    expect(g.split).toBe(false);
    const amts = g.paydays.map((r) => r.amount.toFixed(2));
    expect(new Set(amts).size).toBe(1);
    expect(g.average).toBeCloseTo(300 / g.count);
  });
  it('no savings slice → no comfortable date', () => {
    const s = presetState('alternating');
    s.strategy = 'hillValley';
    s.settings.hvCapWeekly = 10000;
    expect(earliestComfortableDate(buildPlan(s, TODAY), 100, TODAY)).toBeNull();
  });
  it('skipping an already-logged payday keeps the A/B pattern', () => {
    const g = planGoal({ plan: plan(), remaining: 200, target: new Date(2026, 11, 29), today: TODAY, from: new Date(2026, 11, 2) });
    expect(g.paydays.map((r) => toISO(r.date))).toEqual(['2026-12-08', '2026-12-15', '2026-12-22', '2026-12-29']);
    expect(g.next!.isShort).toBe(false); // Dec 8 is a long (Week B) payday
  });
});
