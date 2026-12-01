import type { EstimateIncome, IncomeMode, KnownIncome, KnownSchedule, PayFrequency } from '../lib/types';
import { PAY_FREQ_LABEL, SCHEDULE_LABEL, WEEKS_PER_PERIOD } from '../lib/frequency';
import { STATES, STATE_BY_CODE, topRate } from '../lib/tax/states';
import { money, pct, type Plan } from '../lib/plan';
import { Badge, Card, Field, MoneyField, NumberInput, SectionTitle, Segmented, Select } from './ui';

export function IncomeSection({
  mode,
  setMode,
  known,
  setKnown,
  estimate,
  setEstimate,
  plan,
}: {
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
      {mode === 'known' ? <KnownForm known={known} setKnown={setKnown} plan={plan} /> : <EstimateForm e={estimate} set={setEstimate} plan={plan} />}
    </Card>
  );
}

function KnownForm({ known: k, setKnown, plan }: { known: KnownIncome; setKnown: (p: Partial<KnownIncome>) => void; plan: Plan }) {
  const schedules: KnownSchedule[] = ['weekly', 'biweekly', 'semimonthly', 'monthly', 'alternating'];
  return (
    <div className="space-y-4">
      <Field label="Pay Schedule">
        <Segmented
          ariaLabel="Pay schedule"
          size="sm"
          value={k.schedule}
          onChange={(schedule) => setKnown({ schedule })}
          options={schedules.map((s) => ({ value: s, label: s === 'semimonthly' ? 'Semi-Mo (1st & 15th)' : SCHEDULE_LABEL[s] }))}
        />
      </Field>

      {k.schedule === 'alternating' ? (
        <div className="space-y-3 rounded-xl bg-slate-950/40 p-3 ring-1 ring-slate-800">
          <p className="text-xs text-slate-400">Weekly checks that alternate between two amounts (e.g. 3-shift vs 4-shift weeks).</p>
          <div className="grid gap-3 sm:grid-cols-2">
            {(['A', 'B'] as const).map((w) => (
              <div key={w} className="space-y-2">
                <input
                  aria-label={`Week ${w} name`}
                  value={w === 'A' ? k.labelA : k.labelB}
                  onChange={(e) => setKnown(w === 'A' ? { labelA: e.target.value } : { labelB: e.target.value })}
                  className="w-full bg-transparent text-xs font-medium uppercase tracking-wide text-slate-300 outline-none focus:text-white"
                />
                <NumberInput ariaLabel={`Week ${w} take-home`} prefix="$" value={w === 'A' ? k.amountA : k.amountB} onChange={(v) => setKnown(w === 'A' ? { amountA: v ?? 0 } : { amountB: v ?? 0 })} />
              </div>
            ))}
          </div>
          <Field label="Which check is this payday?">
            <Segmented
              ariaLabel="Current week"
              value={k.currentWeek}
              onChange={(currentWeek) => setKnown({ currentWeek })}
              options={[
                { value: 'A', label: `A · ${k.labelA || 'Week A'}` },
                { value: 'B', label: `B · ${k.labelB || 'Week B'}` },
              ]}
            />
          </Field>
        </div>
      ) : (
        <MoneyField label={`${PAY_FREQ_LABEL[k.schedule as PayFrequency]} Take-Home Check`} value={k.amount} onChange={(v) => setKnown({ amount: v ?? 0 })} hint="Your normal net pay after taxes & deductions." />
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
        {plan.alternating && <Badge>Avg {money(plan.avgNet)}/wk</Badge>}
        <Badge>≈ {money(plan.annual.net, true)}/yr take-home</Badge>
      </div>
    </div>
  );
}

function EstimateForm({ e, set, plan }: { e: EstimateIncome; set: (p: Partial<EstimateIncome>) => void; plan: Plan }) {
  const info = STATE_BY_CODE[e.state];
  const freqs: PayFrequency[] = ['weekly', 'biweekly', 'semimonthly', 'monthly'];
  const weeks = WEEKS_PER_PERIOD[e.frequency];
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
        <Field label="Pay Frequency">
          <Select ariaLabel="Pay frequency" value={e.frequency} onChange={(frequency) => set({ frequency })} options={freqs.map((f) => ({ value: f, label: PAY_FREQ_LABEL[f] }))} />
        </Field>
      </div>

      {e.payType === 'hourly' ? (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <MoneyField label="Hourly Rate" value={e.rate} onChange={(v) => set({ rate: v ?? 0 })} />
            <MoneyField label="Regular Hrs / Week" prefix="" suffix="hrs" value={e.regHours} onChange={(v) => set({ regHours: v ?? 0 })} />
            <MoneyField label="Overtime Hrs / Week" prefix="" suffix="hrs" value={e.otHours} onChange={(v) => set({ otHours: v ?? 0 })} />
            <MoneyField label="OT Multiplier" prefix="" suffix="×" step={0.25} value={e.otMultiplier} onChange={(v) => set({ otMultiplier: v ?? 1.5 })} hint={`OT rate ${money(e.rate * (e.otMultiplier || 1.5))}/hr`} />
            <MoneyField label="Days Worked / Week" prefix="" suffix="days" step={1} value={e.days} onChange={(v) => set({ days: Math.min(7, Math.max(0, v ?? 0)) })} />
          </div>
          {weeks !== 1 && <p className="text-xs text-slate-500">Hours are per week — each {PAY_FREQ_LABEL[e.frequency].toLowerCase()} check covers {weeks.toFixed(weeks % 1 ? 2 : 0)} weeks.</p>}
        </>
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
            <Row label="Regular" value={money(p.regularPay)} small />
            <Row label="Overtime" value={money(p.overtimePay)} small />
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
