import { describe, expect, it } from 'vitest';
import { fromISO, monthGrid, paydayOn, paydayOnOrAfter, paydaysBetween, snapAnchor, toISO, type PaySchedule } from '../calendar';
import { buildPlan, fourWeekProjection } from '../plan';
import { analyzePurchase } from '../afford';
import { defaultState, presetState, sanitize, encodeState, decodeState } from '../storage';
import { estimatePaycheck } from '../tax/engine';

const TODAY = new Date(2026, 11, 1); // Tue Dec 1 2026
const iso = (d: Date) => toISO(d);

const sched = (p: Partial<PaySchedule>): PaySchedule => ({ freq: 'weekly', anchor: new Date(2026, 11, 4), anchorIndex: 0, cycleLen: 2, today: TODAY, ...p });

describe('schedule generation', () => {
  it('weekly from an anchor, alternating A/B index', () => {
    const s = sched({});
    const ps = paydaysBetween(s, new Date(2026, 11, 1), new Date(2026, 11, 31));
    expect(ps.map((p) => iso(p.date))).toEqual(['2026-12-04', '2026-12-11', '2026-12-18', '2026-12-25']);
    expect(ps.map((p) => p.index)).toEqual([0, 1, 0, 1]);
  });
  it('shows past paydays before the anchor as history, but never invents future ones before it', () => {
    const past = paydaysBetween(sched({ anchor: new Date(2026, 11, 11) }), new Date(2026, 10, 20), new Date(2026, 11, 12));
    // Nov 20 & 27 are history (before today); Dec 4 is in the future but before the anchor → not a payday.
    expect(past.map((p) => iso(p.date))).toEqual(['2026-11-20', '2026-11-27', '2026-12-11']);
    expect(past.map((p) => p.index)).toEqual([1, 0, 0]);
  });
  it('biweekly', () => {
    const s = sched({ freq: 'biweekly', anchor: new Date(2026, 11, 4), cycleLen: 1 });
    expect(paydaysBetween(s, TODAY, new Date(2027, 0, 31)).map((p) => iso(p.date))).toEqual(['2026-12-04', '2026-12-18', '2027-01-01', '2027-01-15', '2027-01-29']);
  });
  it('semi-monthly snaps to the 1st & 15th', () => {
    expect(iso(snapAnchor(new Date(2026, 11, 3), 'semimonthly'))).toBe('2026-12-15');
    expect(iso(snapAnchor(new Date(2026, 11, 20), 'semimonthly'))).toBe('2027-01-01');
    const s = sched({ freq: 'semimonthly', anchor: new Date(2026, 11, 15), cycleLen: 1 });
    expect(paydaysBetween(s, new Date(2026, 11, 15), new Date(2027, 1, 1)).map((p) => iso(p.date))).toEqual(['2026-12-15', '2027-01-01', '2027-01-15', '2027-02-01']);
  });
  it('monthly keeps the day of month, clamped for short months', () => {
    const s = sched({ freq: 'monthly', anchor: new Date(2027, 0, 31), cycleLen: 1 });
    expect(paydaysBetween(s, new Date(2027, 0, 1), new Date(2027, 3, 30)).map((p) => iso(p.date))).toEqual(['2027-01-31', '2027-02-28', '2027-03-31', '2027-04-30']);
  });
  it('next payday on/after a date', () => {
    const s = sched({});
    expect(iso(paydayOnOrAfter(s, TODAY).date)).toBe('2026-12-04');
    expect(paydayOnOrAfter(s, new Date(2026, 11, 12)).index).toBe(0); // Dec 18 = A
    expect(paydayOn(s, new Date(2026, 11, 10))).toBeNull();
  });
  it('month grid is 6 weeks starting Sunday', () => {
    const g = monthGrid(2026, 11);
    expect(g).toHaveLength(42);
    expect(g[0].getDay()).toBe(0);
    expect(iso(g[0])).toBe('2026-11-29');
  });
});

describe('calendar ↔ plan sync', () => {
  const alt = () => {
    const s = presetState('alternating'); // A $612 / B $868, weekly
    s.calendar.nextPayday = '2026-12-04';
    s.calendar.anchorIndex = 1; // Dec 4 is Week B
    return s;
  };

  it('next payday & its check come from the calendar', () => {
    const p = buildPlan(alt(), TODAY);
    expect(iso(p.upcoming!.date)).toBe('2026-12-04');
    expect(p.current.net).toBe(868);
    expect(fourWeekProjection(p).map((w) => w.check?.key)).toEqual(['B', 'A', 'B', 'A']);
  });

  it('rolls forward as time passes (anchor in the past)', () => {
    const p = buildPlan(alt(), new Date(2026, 11, 9)); // after Dec 4 → next is Dec 11 (A)
    expect(iso(p.upcoming!.date)).toBe('2026-12-11');
    expect(p.current.key).toBe('A');
    expect(p.current.net).toBe(612);
  });

  it('exact-amount override applies only to that date', () => {
    const s = alt();
    s.calendar.overrides['2026-12-11'] = { kind: 'exact', amount: 1222 };
    const next = buildPlan(s, TODAY);
    expect(next.current.net).toBe(868); // Dec 4 untouched
    s.calendar.selected = '2026-12-11';
    const sel = buildPlan(s, TODAY);
    expect(sel.viewingUpcoming).toBe(false);
    expect(sel.baseCurrent.key).toBe('A');
    expect(sel.current.net).toBe(1222);
    expect(sel.currentAlloc.net).toBe(1222);
    expect(sel.currentOverride).toEqual({ kind: 'exact', amount: 1222 });
    // baseline annual projection unaffected by a one-off date
    expect(sel.annual.net).toBeCloseTo(next.annual.net);
  });

  it('extra hours in known mode use rate × multiplier minus estimated tax', () => {
    const s = alt();
    s.calendar.overrides['2026-12-04'] = { kind: 'ot', hours: 6 };
    s.calendar.otRate = 20;
    s.calendar.otMultiplier = 1.5;
    s.calendar.otTaxPct = 20;
    const p = buildPlan(s, TODAY);
    expect(p.current.net).toBeCloseTo(868 + 6 * 30 * 0.8);
    expect(p.currentOverride?.kind).toBe('ot');
  });

  it('extra hours in estimator mode use the full tax engine', () => {
    const s = presetState('hourlyOT'); // $24/hr, 48 hrs weekly, NC
    s.calendar.nextPayday = '2026-12-04';
    s.calendar.overrides['2026-12-04'] = { kind: 'ot', hours: 5 };
    const p = buildPlan(s, TODAY);
    const base = estimatePaycheck(s.estimate).net;
    const more = estimatePaycheck({ ...s.estimate, totalHours: 53 }).net;
    expect(p.current.net).toBeCloseTo(more, 6);
    expect(p.current.net).toBeGreaterThan(base);
    expect(p.otPreview(5).exactTax).toBe(true);
  });

  it('legacy one-off override still applies when no date override', () => {
    const s = alt();
    s.known.override = 700;
    expect(buildPlan(s, TODAY).current.net).toBe(700);
    s.calendar.overrides['2026-12-04'] = { kind: 'exact', amount: 900 };
    expect(buildPlan(s, TODAY).current.net).toBe(900);
  });

  it('selected date not on the schedule falls back to next payday', () => {
    const s = alt();
    s.calendar.selected = '2026-12-05';
    expect(buildPlan(s, TODAY).viewingUpcoming).toBe(true);
  });

  it('wishlist target dates land on real paydays', () => {
    const s = alt();
    const p = buildPlan(s, TODAY);
    const r = analyzePurchase({ balance: 0, price: 500, cushion: 0, plan: p, savePct: 100, today: TODAY });
    expect(r.weeks).toBeGreaterThan(0);
    expect(r.targetDate!.getDay()).toBe(5); // a Friday payday
    expect(paydayOn(p.schedule!, r.targetDate!)).not.toBeNull();
  });

  it('semi-monthly works without setting a payday', () => {
    const s = defaultState();
    s.known.schedule = 'semimonthly';
    s.known.amount = 1500;
    expect(iso(buildPlan(s, TODAY).upcoming!.date)).toBe('2026-12-01'); // the 1st is a payday
    expect(iso(buildPlan(s, new Date(2026, 11, 2)).upcoming!.date)).toBe('2026-12-15');
  });

  it('calendar survives sync links and sanitizes junk', () => {
    const s = alt();
    s.calendar.overrides['2026-12-11'] = { kind: 'ot', hours: 4 };
    expect(decodeState(encodeState(s))!.calendar).toEqual(s.calendar);
    const bad = sanitize({ calendar: { nextPayday: 'tomorrow', overrides: { 'x': { kind: 'ot', hours: 3 }, '2026-12-11': { kind: 'exact', amount: 'lots' } } } });
    expect(bad.calendar.nextPayday).toBeNull();
    expect(bad.calendar.overrides).toEqual({});
    expect(sanitize({}).calendar.open).toBe(true);
    expect(fromISO('2026-02-03').getMonth()).toBe(1);
  });
});
