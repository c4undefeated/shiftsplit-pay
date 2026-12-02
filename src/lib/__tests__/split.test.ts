import { describe, expect, it } from 'vitest';
import { analyzePurchase, goalSplit } from '../afford';
import { buildPlan } from '../plan';
import { presetState } from '../storage';

const TODAY = new Date(2026, 11, 2);
const plan = () => buildPlan(presetState('alternating'), TODAY);

describe('no cushion double-count', () => {
  it('Save Fresh: a $330 item needs exactly $330 minus what is set aside', () => {
    const p = plan();
    expect(analyzePurchase({ balance: 0, price: 330, cushion: 0, plan: p, savePct: 35 }).needed).toBe(330);
    expect(analyzePurchase({ balance: 80, price: 330, cushion: 0, plan: p, savePct: 35 }).needed).toBe(250);
  });
  it('Use Existing with $0 or low savings never adds the cushion to the price', () => {
    const p = plan();
    expect(analyzePurchase({ balance: 0, price: 330, cushion: 501, plan: p, savePct: 35 }).needed).toBe(330);
    expect(analyzePurchase({ balance: 300, price: 330, cushion: 501, plan: p, savePct: 35 }).needed).toBe(330);
  });
  it('Use Existing only spends savings above the cushion', () => {
    const p = plan();
    const r = analyzePurchase({ balance: 700, price: 330, cushion: 501, plan: p, savePct: 35 });
    expect(r.available).toBe(199);
    expect(r.needed).toBe(131);
    expect(r.status).toBe('dipsCushion');
    expect(analyzePurchase({ balance: 900, price: 330, cushion: 501, plan: p, savePct: 35 }).status).toBe('buyNow');
  });
});

describe('goal slice inside the payday split', () => {
  it('100% from savings when the smallest savings slice covers it', () => {
    const g = goalSplit(plan(), 40, 100);
    expect(g.rows.map((r) => r.key)).toEqual(['A', 'B']); // smallest, largest
    const [a, b] = g.rows;
    expect(a.committed).toBeCloseTo(540);
    expect(a.newSave).toBeCloseTo(22);
    expect(a.newLive).toBeCloseTo(50);
    expect(b.newSave).toBeCloseTo(217.6);
    expect(g.tight).toBe(false);
    expect(g.recommendedPct).toBe(100);
  });
  it('50/50 blend splits the slice exactly', () => {
    const g = goalSplit(plan(), 75, 50);
    expect(g.rows[1].fromSave).toBeCloseTo(37.5);
    expect(g.rows[1].fromLive).toBeCloseTo(37.5);
  });
  it('taking living cash below the floor on the short week is flagged Too Tight', () => {
    // Short week live is $50 = the floor, so any living share breaks it there.
    const g = goalSplit(plan(), 40, 50);
    expect(g.rows[0].newLive).toBeCloseTo(30);
    expect(g.rows[0].tight).toBe(true);
    expect(g.tight).toBe(true);
    expect(g.maxLivePct).toBe(0);
  });
  it('savings shortfall spills into living cash and is caught', () => {
    const g = goalSplit(plan(), 75, 100); // short-week savings is only $62
    expect(g.rows[0].spill).toBeCloseTo(13);
    expect(g.rows[0].newLive).toBeCloseTo(37);
    expect(g.tight).toBe(true);
    expect(g.recommendedPct).toBeNull(); // no split keeps the short week above its floor
  });
  it('recommends the smallest living share that stays above the floor', () => {
    const s = presetState('alternating');
    s.settings.floorMode = 'custom';
    s.settings.floorWeekly = 20; // short week now: $78.40 save, $33.60 live → $13.60 of living room
    const g = goalSplit(buildPlan(s, TODAY), 90, 100);
    // $90 − $78.40 = $11.60 must come from living (≈12.9% → 15%); room allows 13.6/90 ≈ 15.1% → 15%
    expect(g.maxLivePct).toBe(15);
    expect(g.recommendedPct).toBe(85);
    const at = goalSplit(buildPlan(s, TODAY), 90, g.recommendedPct!);
    expect(at.tight).toBe(false);
    expect(at.rows[0].newLive).toBeGreaterThanOrEqual(20);
  });
});
