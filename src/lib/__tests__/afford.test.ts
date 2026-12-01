import { describe, expect, it } from 'vitest';
import { analyzeNewBill, analyzePurchase, paydayAfterWeeks, weeklySavingsSlice } from '../afford';
import { autoFloor, buildPlan } from '../plan';
import { decodeState, encodeState, presetState, sanitize } from '../storage';
import { sanitizePrivate } from '../private';

// Alternating preset: Week A $612, Week B $868, bill set-aside $500 → $112 / $368 left.
const alt = () => {
  const s = presetState('alternating');
  s.settings.floorMode = 'custom';
  s.settings.floorWeekly = 85;
  return s;
};

describe('new recurring bill', () => {
  it('comfortable when small on the short week', () => {
    const s = alt();
    const a = analyzeNewBill(s, buildPlan(s), 50, 'monthly');
    expect(a.perCheck).toBeCloseTo((50 * 12) / 52);
    expect(a.weekly).toBeCloseTo(11.54, 2);
    expect(a.weeklyFourWeekMonth).toBe(12.5);
    expect(a.rows.map((r) => r.key)).toEqual(['A', 'B']);
    expect(a.verdict).toBe('comfortable');
    expect(a.reductionMonthly).toBe(0);
  });
  it('risky when it cuts below the living floor on the short week', () => {
    const s = alt();
    const a = analyzeNewBill(s, buildPlan(s), 150, 'monthly'); // $34.62/wk → $77 left < $85 floor
    expect(a.worst.key).toBe('A');
    expect(a.verdict).toBe('risky');
    expect(a.rows.find((r) => r.key === 'B')!.verdict).toBe('comfortable');
    // max comfortable = min(40% × 112, 112 − 85) = 27/wk
    expect(a.maxComfortPerCheck).toBeCloseTo(27);
    expect(a.reductionWeekly).toBeCloseTo(150 * 12 / 52 - 27, 5);
    expect(a.reductionMonthly).toBeCloseTo((150 * 12 / 52 - 27) * 52 / 12, 5);
  });
  it('pushing between 40% and 75% when the floor is still met', () => {
    const s = alt();
    s.settings.floorWeekly = 0;
    const a = analyzeNewBill(s, buildPlan(s), 200, 'monthly'); // 46.15 / 112 = 41%
    expect(a.verdict).toBe('pushing');
    expect(a.reductionPerCheck).toBeCloseTo(200 * 12 / 52 - 0.4 * 112, 5);
  });
  it('risky above 75% or on a shortfall', () => {
    const s = alt();
    s.settings.floorWeekly = 0;
    expect(analyzeNewBill(s, buildPlan(s), 100, 'weekly').verdict).toBe('risky'); // 89%
    expect(analyzeNewBill(s, buildPlan(s), 200, 'weekly').worst.leftoverAfter).toBeLessThan(0);
  });
  it('adjusted split moves money from savings/living into bills', () => {
    const s = alt();
    const a = analyzeNewBill(s, buildPlan(s), 20, 'weekly');
    const b = a.rows.find((r) => r.key === 'B')!;
    expect(b.after.bills - b.before.bills).toBeCloseTo(20);
    expect(b.after.savings + b.after.spend).toBeCloseTo(b.before.savings + b.before.spend - 20);
  });
});

describe('one-time purchase', () => {
  const plan = buildPlan(alt());
  it('buy now keeps the cushion', () => {
    const r = analyzePurchase({ balance: 1000, price: 500, cushion: 200, plan, savePct: 35 });
    expect(r.status).toBe('buyNow');
    expect(r.balanceAfter).toBe(500);
  });
  it('warns when it dips into the cushion', () => {
    const r = analyzePurchase({ balance: 1000, price: 900, cushion: 200, plan, savePct: 35 });
    expect(r.status).toBe('dipsCushion');
    expect(r.cushionDip).toBe(100);
    expect(r.needed).toBe(100);
  });
  it('builds a safe weekly save plan', () => {
    const r = analyzePurchase({ balance: 300, price: 1000, cushion: 100, plan, savePct: 35, today: new Date(2026, 11, 1) });
    expect(r.status).toBe('notYet');
    expect(r.needed).toBe(800);
    expect(r.safeWeekly).toBeCloseTo(weeklySavingsSlice(plan) * 0.35);
    expect(r.weeks).toBe(Math.ceil(800 / r.safeWeekly));
    expect(r.targetDate!.getTime()).toBe(new Date(2026, 11, 1 + r.weeks! * 7).getTime());
  });
  it('no savings slice → no timeline', () => {
    const s = alt();
    s.strategy = 'hillValley';
    s.settings.hvCapWeekly = 10000;
    const r = analyzePurchase({ balance: 0, price: 100, cushion: 0, plan: buildPlan(s), savePct: 35 });
    expect(r.weeks).toBeNull();
  });
  it('payday dates follow the pay schedule', () => {
    const d = new Date(2026, 11, 1);
    expect(paydayAfterWeeks('biweekly', 3, d)).toEqual(new Date(2026, 11, 29));
    expect(paydayAfterWeeks('semimonthly', 2, d)).toEqual(new Date(2026, 11, 15));
    expect(paydayAfterWeeks('semimonthly', 3, d)).toEqual(new Date(2027, 0, 1));
    expect(paydayAfterWeeks('monthly', 1, d)).toEqual(new Date(2027, 0, 1));
  });
});

describe('privacy', () => {
  it('sync link payload never carries private fields', () => {
    const leaked = { ...presetState('swing'), savingsBalance: 12345, wishlist: [{ name: 'Secret' }] };
    const decoded = sanitize(leaked) as unknown as Record<string, unknown>;
    expect(decoded.savingsBalance).toBeUndefined();
    expect(decoded.wishlist).toBeUndefined();
    const encoded = encodeState(presetState('swing'));
    expect(JSON.stringify(decodeState(encoded))).not.toMatch(/savingsBalance|wishlist/);
  });
  it('sanitizes private storage', () => {
    const p = sanitizePrivate({ savingsBalance: 'x', savePct: 500, wishlist: [{ name: 'TV', price: 400, priority: 'urgent' }] });
    expect(p.savingsBalance).toBe(0);
    expect(p.savePct).toBe(100);
    expect(p.wishlist[0]).toMatchObject({ name: 'TV', price: 400, priority: 'medium', hasPhoto: false });
  });
});

describe('auto living floor', () => {
  it('35% of short-week leftover, clamped to $50 … 75%', () => {
    expect(autoFloor(400, false)).toBe(140); // 35%
    expect(autoFloor(100, false)).toBe(50); // min $50
    expect(autoFloor(60, false)).toBe(45); // never above 75% of leftover
    expect(autoFloor(-20, false)).toBe(0);
    expect(autoFloor(400, true)).toBe(84); // −40% when food/gas is already a bill
  });
  it('plan uses the smallest check and switches between auto and custom', () => {
    const s = presetState('alternating'); // short week 612 − 500 set-aside = 112 → 39.2 → $50
    expect(s.settings.floorMode).toBe('auto');
    let p = buildPlan(s);
    expect(p.floor.shortLeftoverWeekly).toBeCloseTo(112);
    expect(p.floor.active).toBe(50);
    s.bills.push({ id: 'g', name: 'Groceries', amount: 0, frequency: 'weekly' });
    p = buildPlan(s);
    expect(p.floor.foodGuard).toBe(true);
    expect(p.floor.active).toBe(30);
    s.settings.floorMode = 'custom';
    s.settings.floorWeekly = 120;
    expect(buildPlan(s).floor.active).toBe(120);
  });
  it('every savings rule protects the floor', () => {
    const s = presetState('biweeklySalary');
    s.settings.floorMode = 'custom';
    s.settings.floorWeekly = 600; // $1,200 per biweekly check
    for (const id of ['payYourselfFirst', 'r503020', 'r702010', 'hillValley'] as const) {
      s.strategy = id;
      s.settings.hvCapWeekly = 100;
      const p = buildPlan(s);
      const a = p.currentAlloc;
      expect(a.spend).toBeGreaterThanOrEqual(Math.min(1200, a.net - a.bills) - 0.01);
      expect(a.bills + a.savings + a.spend + a.buffer).toBeCloseTo(a.net, 6);
    }
  });
  it('old saves keep a changed floor as custom, untouched default becomes auto', () => {
    expect(sanitize({ version: 2, settings: { floorWeekly: 85 } }).settings.floorMode).toBe('auto');
    expect(sanitize({ version: 2, settings: { floorWeekly: 120 } }).settings.floorMode).toBe('custom');
  });
});
