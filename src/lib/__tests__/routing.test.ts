import { describe, expect, it } from 'vitest';
import { defaultState, hasMeaningfulData, presetState } from '../storage';

describe('landing routing', () => {
  it('untouched defaults are not "saved data" (autosave alone never skips the landing page)', () => {
    expect(hasMeaningfulData(defaultState())).toBe(false);
  });
  it('real paycheck, bills or calendar data counts', () => {
    for (const id of ['alternating', 'swing', 'hourlyOT', 'biweeklySalary'] as const) expect(hasMeaningfulData(presetState(id))).toBe(true);
    const s = defaultState();
    s.known.amount = 640;
    expect(hasMeaningfulData(s)).toBe(true);
    const t = defaultState();
    t.calendar.nextPayday = '2026-12-04';
    expect(hasMeaningfulData(t)).toBe(true);
    const e = defaultState();
    e.incomeMode = 'estimate';
    expect(hasMeaningfulData(e)).toBe(false); // just switching tabs isn't data
    e.estimate.rate = 23.5;
    expect(hasMeaningfulData(e)).toBe(true);
  });
});
