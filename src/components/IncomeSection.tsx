import type { CalendarState, EstimateIncome, IncomeMode, KnownIncome, KnownPayMode, PayFrequency, SwingIncome } from '../lib/types';
import { NextPaydayBadge, PayCalendar } from './PayCalendar';
import { PAY_FREQ_LABEL, PERIOD_NOUN, WEEKS_PER_PERIOD } from '../lib/frequency';
import { STATES, STATE_BY_CODE, topRate } from '../lib/tax/states';
import { splitHours } from '../lib/tax/engine';
import { money, pct, ROTATIONS, rotationSequence, type Plan } from '../lib/plan';
import { Badge, Card, Field, MoneyField, NumberInput, SectionTitle, Segmented, Select } from './ui';

export function IncomeSection({
  mode,
  setMode,
  known,
  setKnown,
  estimate,
  setEstimate,
  plan,
  cal,
  setCalendar,
  setAnchor,
  onPickCurrent,
}: {
  cal: CalendarState;
  setCalendar: (p: Partial<CalendarState>) => void;
  setAnchor: (iso: string, index: number) => void;
  /** User picked which check is "this payday" (keeps the calendar in step). */
  onPickCurrent: (index: number) => void;
  mode: IncomeMode;
  setMode: (m: IncomeMode) => void;
  known: KnownIncome;
  setKnown: (p: Partial<KnownIncome>) => void;
  estimate: EstimateIncome;
  setEstimate: (p: Partial<EstimateIncome>) => void;
  plan: Plan;
}) {
  return (
    <Card id="income">
      <SectionTitle step="1" title="Your Paycheck" subtitle="Enter the check you already know, or estimate it from your hours and state taxes." />
      <div className="mb-4">
        <NextPaydayBadge
          plan={plan}
          onClick={() => {
            if (!cal.open) setCalendar({ open: true });
            setTimeout(() => document.getElementById('pay-calendar')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 30);
          }}
        />
      </div>
      <div role="tablist" aria-label="Income mode" className="mb-5 grid grid-cols-2 gap-2 rounded-2xl bg-slate-950/70 p-1.5 ring-1 ring-slate-800">
        {(
          [
            ['known', 'I Know My Take-Home', 'Enter your net check'],
            ['estimate', 'Estimate My Check', 'Hourly / Salary + taxes'],
          ] as const
        ).map(([m, title, sub]) => (
          <button
            key={m}
            role="tab"
            aria-selected={mode === m}
            type="button"
            onClick={() => setMode(m)}
            className={`rounded-xl px-3 py-2.5 text-left transition ${mode === m ? 'bg-gradient-to-br from-slate-700 to-slate-800 shadow ring-1 ring-slate-600' : 'hover:bg-slate-800/60'}`}
          >
            <div className={`text-sm font-semibold ${mode === m ? 'text-white' : 'text-slate-300'}`}>{title}</div>
            <div className="text-xs text-slate-400">{sub}</div>
          </button>
        ))}
      </div>
      {mode === 'known' ? <KnownForm known={known} setKnown={setKnown} plan={plan} onPickCurrent={onPickCurrent} /> : <EstimateForm e={estimate} set={setEstimate} plan={plan} />}
      <div className="mt-5">
        <PayCalendar plan={plan} cal={cal} mode={mode} setCalendar={setCalendar} setAnchor={setAnchor} />
      </div>
    </Card>
  );
}

const PAY_MODES: { value: KnownPayMode; title: string; sub: string; icon: number[] }[] = [
  { value: 'fixed', title: 'Fixed / Steady', sub: 'Same check every payday', icon: [3, 3, 3, 3] },
  { value: 'alternating', title: 'Alternating', sub: 'Week A / Week B checks', icon: [2, 4, 2, 4] },
  { value: 'swing', title: 'Swing / Rotating', sub: '2-2-3, 4-on/4-off, custom', icon: [4, 4, 2, 2] },
];

const LABEL_IDEAS: [string, string][] = [
  ['Week A (Shorter)', 'Week B (Longer)'],
  ['36-Hr Week', '48-Hr Week'],
  ['Off Week', 'On Week'],
];

function KnownForm({ known: k, setKnown, plan, onPickCurrent }: { known: KnownIncome; setKnown: (p: Partial<KnownIncome>) => void; plan: Plan; onPickCurrent: (index: number) => void }) {
  // With a pay calendar set, "this payday" follows the calendar rather than the stored toggle.
  const currentKey = plan.cycle[plan.startIndex]?.key;
  const setSwing = (p: Partial<SwingIncome>) => setKnown({ swing: { ...k.swing, ...p } });
  const fixedFreqs: PayFrequency[] = ['weekly', 'biweekly', 'semimonthly', 'monthly'];
  return (
    <div className="space-y-4">
      <Field label="How do your checks come in?">
        <div role="radiogroup" aria-label="Paycheck type" className="grid grid-cols-3 gap-2">
          {PAY_MODES.map((m) => {
            const active = k.payMode === m.value;
            return (
              <button
                key={m.value}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => setKnown({ payMode: m.value })}
                className={`rounded-xl p-2.5 text-left transition sm:p-3 ${active ? 'bg-slate-800 ring-2 ring-sky-500' : 'bg-slate-950/40 ring-1 ring-slate-800 hover:ring-slate-600'}`}
              >
                <div aria-hidden className="flex h-4 items-end gap-[2px]">
                  {m.icon.map((h, i) => (
                    <span key={i} className={`w-1.5 rounded-t-sm ${active ? 'bg-sky-400' : 'bg-slate-600'}`} style={{ height: `${h * 25}%` }} />
                  ))}
                </div>
                <div className={`mt-1 text-[13px] font-semibold leading-tight sm:text-sm ${active ? 'text-white' : 'text-slate-300'}`}>{m.title}</div>
                <div className="mt-0.5 text-[11px] leading-tight text-slate-400 sm:text-xs">{m.sub}</div>
              </button>
            );
          })}
        </div>
      </Field>

      {k.payMode === 'fixed' && (
        <div className="space-y-3 rounded-xl bg-slate-950/40 p-3 ring-1 ring-slate-800">
          <p className="text-xs text-slate-400">Fixed schedule, same take-home amount every payday.</p>
          <Field label="Pay Frequency">
            <Segmented
              ariaLabel="Pay frequency"
              size="sm"
              value={k.schedule}
              onChange={(schedule) => setKnown({ schedule })}
              options={fixedFreqs.map((f) => ({ value: f, label: f === 'semimonthly' ? 'Semi-Mo (1st & 15th)' : PAY_FREQ_LABEL[f] }))}
            />
          </Field>
          <MoneyField label={`${PAY_FREQ_LABEL[k.schedule]} Take-Home Check`} value={k.amount} onChange={(v) => setKnown({ amount: v ?? 0 })} hint="Your normal net pay after taxes & deductions." />
        </div>
      )}

      {k.payMode === 'alternating' && (
        <div className="space-y-3 rounded-xl bg-slate-950/40 p-3 ring-1 ring-slate-800">
          <p className="text-xs text-slate-400">Weekly checks that alternate between two amounts. Name each week however you like.</p>
          <div className="grid gap-3 sm:grid-cols-2">
            {(['A', 'B'] as const).map((w) => (
              <div key={w} className="space-y-2 rounded-xl bg-slate-900/60 p-2.5 ring-1 ring-slate-800">
                <Field label={`Week ${w} label`}>
                  <input
                    aria-label={`Week ${w} label`}
                    value={w === 'A' ? k.labelA : k.labelB}
                    maxLength={40}
                    placeholder={w === 'A' ? 'Week A (Shorter)' : 'Week B (Longer)'}
                    onChange={(e) => setKnown(w === 'A' ? { labelA: e.target.value } : { labelB: e.target.value })}
                    className="w-full rounded-xl border border-slate-700 bg-slate-950/60 px-3 py-2 text-base text-white outline-none placeholder:text-slate-600 focus:border-sky-500 focus:ring-1 focus:ring-sky-500"
                  />
                </Field>
                <NumberInput ariaLabel={`${w === 'A' ? k.labelA || 'Week A' : k.labelB || 'Week B'} take-home`} prefix="$" value={w === 'A' ? k.amountA : k.amountB} onChange={(v) => setKnown(w === 'A' ? { amountA: v ?? 0 } : { amountB: v ?? 0 })} />
              </div>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <span className="text-slate-500">Label ideas:</span>
            {LABEL_IDEAS.map(([a, b]) => (
              <button key={a} type="button" onClick={() => setKnown({ labelA: a, labelB: b })} className="rounded-full bg-slate-800 px-2.5 py-1 text-slate-300 hover:bg-slate-700">
                {a} / {b}
              </button>
            ))}
          </div>
          <Field label="Which check is this payday?">
            <Segmented
              ariaLabel="Current week"
              value={currentKey === 'B' ? 'B' : 'A'}
              onChange={(currentWeek) => {
                setKnown({ currentWeek });
                onPickCurrent(currentWeek === 'B' ? 1 : 0);
              }}
              options={[
                { value: 'A', label: k.labelA || 'Week A' },
                { value: 'B', label: k.labelB || 'Week B' },
              ]}
            />
          </Field>
        </div>
      )}

      {k.payMode === 'swing' && (
        <SwingForm
          sw={k.swing}
          set={setSwing}
          plan={plan}
          onPickCurrent={(slot) => {
            setSwing({ current: slot });
            onPickCurrent(Math.max(0, plan.cycle.findIndex((c) => c.key === slot)));
          }}
        />
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        <MoneyField
          label="This Check's Exact Override"
          nullable
          placeholder="Optional"
          value={k.override}
          onChange={(v) => setKnown({ override: v })}
          hint="One-off swing this payday? Enter it here — only the Payday Action plan uses it."
        />
        <MoneyField label="Extra Side / Gig Income" value={k.extra} onChange={(v) => setKnown({ extra: v ?? 0 })} hint="Added to every check (DoorDash, tips, side work)." />
      </div>

      <div className="flex flex-wrap items-center gap-2 text-sm">
        <Badge tone="spend">Using {money(plan.current.net)} for this payday</Badge>
        {plan.alternating && <Badge>Avg {money(plan.avgNet)}/{PERIOD_NOUN[plan.freq]}</Badge>}
        <Badge>≈ {money(plan.annual.net, true)}/yr take-home</Badge>
      </div>
    </div>
  );
}

function SwingForm({ sw, set, plan, onPickCurrent }: { sw: SwingIncome; set: (p: Partial<SwingIncome>) => void; plan: Plan; onPickCurrent: (slot: 'S' | 'L') => void }) {
  const seq = rotationSequence(sw);
  const rot = ROTATIONS.find((r) => r.id === sw.rotation)!;
  const toggleSlot = (i: number) => set({ customPattern: seq.map((x, j) => (j === i ? (x === 'S' ? 'L' : 'S') : x)) });
  return (
    <div className="space-y-3 rounded-xl bg-slate-950/40 p-3 ring-1 ring-slate-800">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Pay Cycle">
          <Segmented
            ariaLabel="Swing pay cycle"
            value={sw.frequency}
            onChange={(frequency) => set({ frequency })}
            options={[
              { value: 'weekly', label: 'Weekly' },
              { value: 'biweekly', label: 'Biweekly' },
            ]}
          />
        </Field>
        <Field label="Rotation">
          <Segmented ariaLabel="Rotation preset" size="sm" value={sw.rotation} onChange={(rotation) => set({ rotation, customPattern: rotation === 'custom' ? seq : sw.customPattern })} options={ROTATIONS.map((r) => ({ value: r.id, label: r.label }))} />
        </Field>
      </div>
      <p className="text-xs text-slate-400">
        {rot.desc}
        {sw.rotation === '223' && sw.frequency === 'biweekly' && ' On biweekly pay a 2-2-3 often lands equal checks — enter the same amount twice if yours do.'}
      </p>

      <div className="grid grid-cols-2 gap-3">
        <MoneyField label="Short Rotation Check" value={sw.shortAmount} onChange={(v) => set({ shortAmount: v ?? 0 })} />
        <MoneyField label="Long Rotation Check" value={sw.longAmount} onChange={(v) => set({ longAmount: v ?? 0 })} />
      </div>

      <Field label="Which rotation check just hit this payday?">
        <Segmented
          ariaLabel="Current rotation check"
          value={plan.cycle[plan.startIndex]?.key === 'L' ? 'L' : 'S'}
          onChange={onPickCurrent}
          options={[
            { value: 'S', label: 'Short check' },
            { value: 'L', label: 'Long check' },
          ]}
        />
      </Field>

      <div>
        <div className="mb-1.5 flex items-center justify-between text-xs">
          <span className="font-medium uppercase tracking-wide text-slate-400">Check pattern ({seq.length} {sw.frequency === 'weekly' ? 'weeks' : 'checks'} then repeats)</span>
          {sw.rotation === 'custom' && <span className="text-slate-500">Tap to flip S ↔ L</span>}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {seq.map((slot, i) => {
            const isNow = i === plan.startIndex;
            const cls = `flex h-9 min-w-[2.25rem] flex-col items-center justify-center rounded-lg px-1.5 text-xs font-bold ring-1 ${
              slot === 'L' ? 'bg-sky-500/15 text-sky-200 ring-sky-500/40' : 'bg-slate-800 text-slate-300 ring-slate-700'
            } ${isNow ? 'outline outline-2 outline-offset-1 outline-emerald-400' : ''}`;
            const body = (
              <>
                {slot}
                <span className="text-[9px] font-normal text-slate-500">#{i + 1}</span>
              </>
            );
            return sw.rotation === 'custom' ? (
              <button key={i} type="button" aria-label={`Check ${i + 1}: ${slot === 'S' ? 'short' : 'long'} — tap to flip`} onClick={() => toggleSlot(i)} className={cls}>
                {body}
              </button>
            ) : (
              <span key={i} className={cls} title={slot === 'S' ? 'Short rotation check' : 'Long rotation check'}>
                {body}
              </span>
            );
          })}
          {sw.rotation === 'custom' && (
            <>
              <button type="button" disabled={seq.length >= 26} onClick={() => set({ customPattern: [...seq, 'S'] })} className="h-9 rounded-lg bg-slate-800 px-2.5 text-xs text-slate-200 hover:bg-slate-700 disabled:opacity-40">
                + Check
              </button>
              <button type="button" disabled={seq.length <= 1} onClick={() => set({ customPattern: seq.slice(0, -1) })} className="h-9 rounded-lg bg-slate-800 px-2.5 text-xs text-slate-200 hover:bg-slate-700 disabled:opacity-40">
                − Check
              </button>
            </>
          )}
        </div>
        <p className="mt-1.5 text-[11px] text-slate-500">S = short check · L = long check · green outline = this payday. The 4-week projection follows this pattern.</p>
      </div>
    </div>
  );
}

function EstimateForm({ e, set, plan }: { e: EstimateIncome; set: (p: Partial<EstimateIncome>) => void; plan: Plan }) {
  const info = STATE_BY_CODE[e.state];
  const freqs: PayFrequency[] = ['weekly', 'biweekly', 'semimonthly', 'monthly'];
  // Keep hours per week roughly constant when the pay session length changes (40 weekly → 80 biweekly).
  const changeFreq = (frequency: PayFrequency) => {
    const k = WEEKS_PER_PERIOD[frequency] / WEEKS_PER_PERIOD[e.frequency];
    const r = (n: number) => Math.round(n * k * 100) / 100;
    set({ frequency, totalHours: r(e.totalHours), regHours: r(e.regHours), otHours: r(e.otHours) });
  };
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Pay Type">
          <Segmented
            ariaLabel="Pay type"
            value={e.payType}
            onChange={(payType) => set({ payType })}
            options={[
              { value: 'hourly', label: 'Hourly' },
              { value: 'salary', label: 'Annual Salary' },
            ]}
          />
        </Field>
        <Field label="Pay Session Frequency">
          <Select ariaLabel="Pay session frequency" value={e.frequency} onChange={changeFreq} options={freqs.map((f) => ({ value: f, label: FREQ_SESSION_LABEL[f] }))} />
        </Field>
      </div>

      {e.payType === 'hourly' ? (
        <HoursForm e={e} set={set} plan={plan} />
      ) : (
        <div className="grid grid-cols-2 gap-3">
          <MoneyField label="Annual Salary" value={e.salary} onChange={(v) => set({ salary: v ?? 0 })} />
          <MoneyField label="Days Worked / Week" prefix="" suffix="days" step={1} value={e.days} onChange={(v) => set({ days: Math.min(7, Math.max(0, v ?? 0)) })} />
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Filing Status">
          <Select
            ariaLabel="Filing status"
            value={e.filing}
            onChange={(filing) => set({ filing })}
            options={[
              { value: 'single', label: 'Single' },
              { value: 'married', label: 'Married Filing Jointly' },
              { value: 'hoh', label: 'Head of Household' },
            ]}
          />
        </Field>
        <Field
          label="State"
          hint={
            info &&
            (info.kind === 'none'
              ? 'No state income tax on wages 🎉'
              : `${info.kind === 'flat' ? 'Flat' : 'Progressive, top'} ${topRate(info)}%${info.payroll ? ` · ${info.payroll.label} ${info.payroll.rate}%` : ''}`)
          }
        >
          <Select ariaLabel="State" value={e.state} onChange={(state) => set({ state })} options={STATES.map((s) => ({ value: s.code, label: `${s.name} (${s.code})` }))} />
        </Field>
      </div>
      {(info?.note || info?.localHint) && (
        <div className="space-y-1 text-xs text-slate-500">
          {info.note && <p>{info.note}</p>}
          {info.localHint && <p className="text-amber-300/80">📍 {info.localHint}</p>}
        </div>
      )}

      <details className="group rounded-xl bg-slate-950/40 ring-1 ring-slate-800" open={e.retirement.value > 0 || e.health.value > 0 || e.localRate > 0}>
        <summary className="cursor-pointer list-none select-none px-3 py-2.5 text-sm font-medium text-slate-300">Pre-tax deductions & local tax <span className="text-slate-500">(optional)</span></summary>
        <div className="grid gap-3 px-3 pb-3 sm:grid-cols-3">
          <DeductionField label="401(k) / Retirement" hint="Cuts income tax only" d={e.retirement} onChange={(retirement) => set({ retirement })} />
          <DeductionField label="Health / Dental / HSA" hint="Cuts income tax + FICA" d={e.health} onChange={(health) => set({ health })} />
          <MoneyField label="Local / City Tax" prefix="" suffix="%" step={0.1} value={e.localRate} onChange={(v) => set({ localRate: v ?? 0 })} hint="NYC, OH cities, PA EIT…" />
        </div>
      </details>

      <MoneyField label="Extra Side / Gig Income (after tax)" value={e.extra} onChange={(v) => set({ extra: v ?? 0 })} hint="Added on top of the estimated net for each check." />

      {plan.paystub && <PaystubCard plan={plan} hourly={e.payType === 'hourly'} days={e.days} />}
    </div>
  );
}

const FREQ_SESSION_LABEL: Record<PayFrequency, string> = {
  weekly: 'Weekly (1 week)',
  biweekly: 'Biweekly (2 weeks)',
  semimonthly: 'Semi-Monthly (~2.17 weeks)',
  monthly: 'Monthly (~4.33 weeks)',
};

function HoursForm({ e, set, plan }: { e: EstimateIncome; set: (p: Partial<EstimateIncome>) => void; plan: Plan }) {
  const h = plan.paystub?.hours ?? splitHours(e);
  const p = plan.paystub;
  const mult = e.otMultiplier || 1.5;
  const session = e.frequency === 'weekly' ? 'this week' : 'this pay session';
  const biweeklyPerWeek = e.frequency === 'biweekly' && e.otRule === 'perWeek';
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-3">
        <MoneyField label="Hourly Rate" value={e.rate} onChange={(v) => set({ rate: v ?? 0 })} />
        <Field label="OT Multiplier" hint={`OT rate ${money(e.rate * mult)}/hr`}>
          <div className="flex gap-1.5">
            <NumberInput ariaLabel="Overtime multiplier" className="flex-1" suffix="×" step={0.25} min={1} value={e.otMultiplier} onChange={(v) => set({ otMultiplier: v ?? 1.5 })} />
            {[1.5, 2].map((m) => (
              <button key={m} type="button" onClick={() => set({ otMultiplier: m })} className={`shrink-0 rounded-xl px-2.5 text-xs font-semibold ring-1 ${mult === m ? 'bg-emerald-500 text-slate-950 ring-emerald-500' : 'bg-slate-800 text-slate-300 ring-slate-700 hover:bg-slate-700'}`}>
                {m.toFixed(1)}×
              </button>
            ))}
          </div>
        </Field>
      </div>

      <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl bg-slate-950/40 px-3 py-2.5 ring-1 ring-slate-800">
        <span>
          <span className="block text-sm font-medium text-white">Auto-Split Overtime After 40 hrs/week</span>
          <span className="block text-xs text-slate-400">{e.hoursMode === 'auto' ? 'Enter total hours — overtime is calculated for you.' : 'Off: enter regular and overtime hours separately.'}</span>
        </span>
        <input
          type="checkbox"
          role="switch"
          checked={e.hoursMode === 'auto'}
          onChange={(ev) =>
            set(
              ev.target.checked
                ? { hoursMode: 'auto', totalHours: Math.round((e.regHours + e.otHours) * 100) / 100 || e.totalHours }
                : { hoursMode: 'manual', regHours: h.regHours, otHours: h.otHours },
            )
          }
          className="peer sr-only"
        />
        <span aria-hidden className="relative h-6 w-11 shrink-0 rounded-full bg-slate-700 transition after:absolute after:left-0.5 after:top-0.5 after:h-5 after:w-5 after:rounded-full after:bg-white after:transition peer-checked:bg-emerald-500 peer-checked:after:translate-x-5 peer-focus-visible:ring-2 peer-focus-visible:ring-sky-500" />
      </label>

      {e.hoursMode === 'auto' && e.frequency === 'biweekly' && (
        <Field label="Biweekly Overtime Rule">
          <Segmented
            ariaLabel="Biweekly overtime rule"
            size="sm"
            value={e.otRule}
            onChange={(otRule) => set({ otRule })}
            options={[
              { value: 'period', label: 'Over 80 hrs per check' },
              { value: 'perWeek', label: 'Over 40 in each week' },
            ]}
          />
        </Field>
      )}

      <div className="grid grid-cols-2 gap-3">
        {e.hoursMode === 'manual' ? (
          <>
            <MoneyField label={`Regular Hrs (${session})`} prefix="" suffix="hrs" value={e.regHours} onChange={(v) => set({ regHours: v ?? 0 })} />
            <MoneyField label={`Overtime Hrs (${session})`} prefix="" suffix="hrs" value={e.otHours} onChange={(v) => set({ otHours: v ?? 0 })} />
          </>
        ) : biweeklyPerWeek ? (
          <>
            <MoneyField label="Week 1 Hours" prefix="" suffix="hrs" value={e.week1Hours} onChange={(v) => set({ week1Hours: v ?? 0 })} />
            <MoneyField label="Week 2 Hours" prefix="" suffix="hrs" value={e.week2Hours} onChange={(v) => set({ week2Hours: v ?? 0 })} />
          </>
        ) : (
          <MoneyField
            label={`Total Hours Worked (${session})`}
            prefix=""
            suffix="hrs"
            value={e.totalHours}
            onChange={(v) => set({ totalHours: v ?? 0 })}
            hint={h.threshold !== null ? `OT starts after ${h.threshold} hrs` : undefined}
          />
        )}
        <MoneyField label="Days Worked / Week" prefix="" suffix="days" step={1} value={e.days} onChange={(v) => set({ days: Math.min(7, Math.max(0, v ?? 0)) })} />
      </div>

      {p && (
        <div className="rounded-xl bg-slate-950/60 p-3 text-sm ring-1 ring-slate-800" aria-live="polite">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-1 text-xs text-slate-400">
            <span className="font-medium uppercase tracking-wide">Gross pay breakdown</span>
            <span>{h.ruleLabel}</span>
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-slate-300">
              Regular: <span className="tabular-nums text-white">{fmtHrs(h.regHours)} hrs</span> @ {money(p.hourlyRate)}
            </span>
            <span className="tabular-nums text-white">= {money(p.regularPay)}</span>
          </div>
          <div className="mt-1 flex items-baseline justify-between gap-2">
            <span className="text-slate-300">
              Overtime ({fmtHrs(mult)}x): <span className="tabular-nums text-white">{fmtHrs(h.otHours)} hrs</span> @ {money(p.otRate)}
            </span>
            <span className={`tabular-nums ${h.otHours > 0 ? 'text-emerald-300' : 'text-slate-400'}`}>= {money(p.overtimePay)}</span>
          </div>
          <div className="mt-2 flex items-baseline justify-between gap-2 border-t border-slate-800 pt-2">
            <span className="font-semibold text-white">→ Total Gross Pay <span className="text-xs font-normal text-slate-500">({fmtHrs(h.totalHours)} hrs)</span></span>
            <span className="text-base font-bold tabular-nums text-white">{money(p.gross)}</span>
          </div>
          {(e.frequency === 'semimonthly' || e.frequency === 'monthly') && e.hoursMode === 'auto' && (
            <p className="mt-2 text-[11px] text-slate-500">Overtime law counts each workweek separately; for semi-monthly/monthly checks this uses a 40 hrs/week average. Use manual mode if your stub differs.</p>
          )}
        </div>
      )}
    </div>
  );
}

const fmtHrs = (n: number) => (Math.round(n * 100) / 100).toString();

function DeductionField({ label, hint, d, onChange }: { label: string; hint: string; d: { value: number; unit: '$' | '%' }; onChange: (d: { value: number; unit: '$' | '%' }) => void }) {
  return (
    <Field label={label} hint={hint}>
      <div className="flex gap-1.5">
        <NumberInput ariaLabel={label} className="flex-1" prefix={d.unit === '$' ? '$' : undefined} suffix={d.unit === '%' ? '%' : undefined} value={d.value} onChange={(v) => onChange({ ...d, value: v ?? 0 })} />
        <button
          type="button"
          aria-label={`Switch ${label} to ${d.unit === '$' ? 'percent' : 'dollars'}`}
          onClick={() => onChange({ ...d, unit: d.unit === '$' ? '%' : '$' })}
          className="w-11 shrink-0 rounded-xl bg-slate-800 text-sm font-semibold text-slate-200 ring-1 ring-slate-700 hover:bg-slate-700"
        >
          {d.unit === '$' ? '$' : '%'}
        </button>
      </div>
    </Field>
  );
}

function PaystubCard({ plan, hourly, days }: { plan: Plan; hourly: boolean; days: number }) {
  const p = plan.paystub!;
  const rows: { label: string; value: number; tone?: 'tax' | 'muted'; sub?: string }[] = [
    { label: 'Federal Income Tax', value: p.federal, tone: 'tax', sub: `${p.federalMarginal}% bracket` },
    { label: 'Social Security (6.2%)', value: p.socialSecurity, tone: 'tax' },
    { label: 'Medicare (1.45%)', value: p.medicare, tone: 'tax' },
    { label: 'State Income Tax', value: p.state, tone: 'tax' },
  ];
  if (p.statePayroll > 0) rows.push({ label: p.statePayrollLabel ?? 'State payroll', value: p.statePayroll, tone: 'tax' });
  if (p.local > 0) rows.push({ label: 'Local / City Tax', value: p.local, tone: 'tax' });
  if (p.retirement > 0) rows.push({ label: '401(k) / Retirement', value: p.retirement, tone: 'muted' });
  if (p.health > 0) rows.push({ label: 'Health / Pre-tax benefits', value: p.health, tone: 'muted' });

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-700 bg-gradient-to-b from-slate-900 to-slate-950">
      <div className="flex items-center justify-between border-b border-dashed border-slate-700 px-4 py-3">
        <div>
          <div className="text-xs uppercase tracking-widest text-slate-400">Paystub Summary</div>
          <div className="text-sm text-slate-300">{PAY_FREQ_LABEL[p.frequency]} check · 2026 estimate</div>
        </div>
        <span className="shrink-0"><Badge tone="tax">{pct(p.effectiveRate, 1)} eff. tax</Badge></span>
      </div>
      <div className="space-y-2 px-4 py-3 text-sm">
        <Row label="Gross Pay" value={money(p.gross)} strong />
        {hourly && (
          <div className="ml-3 space-y-1 text-xs text-slate-400">
            <Row label={`Regular${p.hours ? ` (${fmtHrs(p.hours.regHours)} hrs)` : ''}`} value={money(p.regularPay)} small />
            <Row label={`Overtime${p.hours ? ` (${fmtHrs(p.hours.otHours)} hrs)` : ''}`} value={money(p.overtimePay)} small />
          </div>
        )}
        <Row label={`Daily Earnings Avg (${Math.max(1, Math.round(days) || 5)} days/wk)`} value={`${money(p.dailyGross)} gross · ${money(p.dailyNet)} net`} small />
        <div className="my-2 border-t border-slate-800" />
        {rows.map((r) => (
          <Row key={r.label} label={r.label} value={`−${money(r.value)}`} tone={r.tone} sub={r.sub} />
        ))}
        <div className="my-2 border-t border-slate-800" />
        <Row label="Total Taxes" value={money(p.totalTax)} tone="tax" />
      </div>
      <div className="flex items-end justify-between bg-sky-500/10 px-4 py-3 ring-1 ring-inset ring-sky-500/20">
        <div>
          <div className="text-xs uppercase tracking-wider text-sky-300">Estimated Net Take-Home</div>
          <div className="text-xs text-slate-400">≈ {money(p.annualNet, true)}/yr · feeds your plan below</div>
        </div>
        <div className="text-2xl font-bold tabular-nums text-white">{money(p.net)}</div>
      </div>
    </div>
  );
}

function Row({ label, value, strong, small, tone, sub }: { label: string; value: string; strong?: boolean; small?: boolean; tone?: 'tax' | 'muted'; sub?: string }) {
  return (
    <div className={`flex items-baseline justify-between gap-3 ${small ? 'text-xs text-slate-400' : ''}`}>
      <span className={`flex items-center gap-2 ${strong ? 'font-semibold text-white' : 'text-slate-300'} ${small ? 'text-slate-400' : ''}`}>
        {tone === 'tax' && <span aria-hidden className="h-2 w-2 rounded-full bg-violet-500" />}
        {label}
        {sub && <span className="hidden text-xs text-slate-500 sm:inline">{sub}</span>}
      </span>
      <span className={`shrink-0 whitespace-nowrap text-right tabular-nums ${strong ? 'font-semibold text-white' : tone === 'tax' ? 'text-violet-300' : 'text-slate-200'} ${small ? 'text-slate-400' : ''}`}>{value}</span>
    </div>
  );
}
