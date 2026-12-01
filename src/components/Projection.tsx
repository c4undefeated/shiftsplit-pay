import { useState } from 'react';
import { fourWeekProjection, money, pct, STRATEGY_BY_ID, type Plan } from '../lib/plan';
import type { StrategyId } from '../lib/types';
import { Card, Dot, SectionTitle, Stat, TONE_HEX, type Tone } from './ui';

type Key = 'bills' | 'savings' | 'buffer' | 'spend';
const KEYS: { key: Key; label: string; tone: Exclude<Tone, 'default'> }[] = [
  { key: 'bills', label: 'Bills', tone: 'bills' },
  { key: 'savings', label: 'Savings', tone: 'savings' },
  { key: 'buffer', label: 'Debt / Buffer', tone: 'buffer' },
  { key: 'spend', label: 'Safe-to-Spend', tone: 'spend' },
];

export function Projection({ plan, strategy }: { plan: Plan; strategy: StrategyId }) {
  const weeks = fourWeekProjection(plan);
  const maxNet = Math.max(1, ...weeks.map((w) => w.alloc?.net ?? 0));
  const showBuffer = plan.annual.buffer > 0.005;
  const keys = KEYS.filter((k) => k.key !== 'buffer' || showBuffer);

  return (
    <Card id="projection">
      <SectionTitle
        step="4"
        title="4-Week Cash Flow & Annual Projection"
        subtitle={`${STRATEGY_BY_ID[strategy].name}${plan.alternating ? ' · alternating Week A / Week B' : ''}`}
      />

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {weeks.map((w) => (
          <div key={w.week} className="flex flex-col rounded-xl bg-slate-950/50 p-3 ring-1 ring-slate-800">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wide text-slate-400">Week {w.week}</span>
              {w.check && plan.alternating && <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-bold text-slate-300">{w.check.key}</span>}
            </div>
            {w.check && w.alloc ? (
              <>
                <div className="mt-0.5 truncate text-xs text-slate-500" title={w.check.label}>
                  {w.check.label}
                </div>
                <div className="mt-1 text-lg font-bold tabular-nums text-white">{money(w.alloc.net)}</div>
                <div className="mt-2 flex h-24 items-end">
                  <div className="flex w-full flex-col-reverse gap-[2px] overflow-hidden rounded-t-[4px]" style={{ height: `${(w.alloc.net / maxNet) * 100}%` }}>
                    {keys.map((k) =>
                      w.alloc![k.key] > 0.005 ? (
                        <div key={k.key} title={`${k.label}: ${money(w.alloc![k.key])}`} style={{ flexGrow: w.alloc![k.key], background: TONE_HEX[k.tone] }} className="min-h-[2px]" />
                      ) : null,
                    )}
                  </div>
                </div>
                <dl className="mt-2 space-y-0.5 text-xs">
                  {keys.map((k) => (
                    <div key={k.key} className="flex justify-between gap-1">
                      <dt className="flex items-center gap-1 text-slate-400">
                        <Dot tone={k.tone} />
                        {k.label}
                      </dt>
                      <dd className="tabular-nums text-slate-200">{money(w.alloc![k.key], true)}</dd>
                    </div>
                  ))}
                </dl>
              </>
            ) : (
              <div className="flex flex-1 flex-col items-center justify-center py-6 text-center text-xs text-slate-500">
                <span className="text-2xl" aria-hidden>
                  ·
                </span>
                No payday — live on the last check's budget
              </div>
            )}
          </div>
        ))}
      </div>

      <div className="mt-5 grid items-center gap-5 md:grid-cols-[260px_1fr]">
        <Donut plan={plan} />
        <div className="grid grid-cols-2 gap-2 lg:grid-cols-3">
          <Stat label="Monthly Total Saved" value={money(plan.monthly.savings, true)} tone="savings" />
          <Stat label="Annual Savings Projection" value={money(plan.annual.savings, true)} tone="savings" sub={plan.annual.buffer > 0 ? `+ ${money(plan.annual.buffer, true)} debt/buffer` : undefined} />
          <Stat label="Annual Bills Covered" value={money(plan.annual.bills, true)} tone="bills" sub={plan.cushionYearly > 0 ? `incl. ${money(plan.cushionYearly, true)} cushion` : undefined} />
          <Stat label="Annual Safe-to-Spend" value={money(plan.annual.spend, true)} tone="spend" sub={`${money(plan.monthly.spend, true)}/mo`} />
          <Stat label="Annual Take-Home" value={money(plan.annual.net, true)} sub={`${money(plan.monthly.net, true)}/mo`} />
          {plan.paystub ? <Stat label="Annual Taxes (est.)" value={money(plan.annualTax, true)} tone="tax" sub={`${pct(plan.paystub.effectiveRate, 1)} effective`} /> : <Stat label="Savings Rate" value={pct(plan.annual.net > 0 ? plan.annual.savings / plan.annual.net : 0)} tone="savings" sub="of take-home" />}
        </div>
      </div>
    </Card>
  );
}

function Donut({ plan }: { plan: Plan }) {
  const [hover, setHover] = useState<number | null>(null);
  const slices = [
    ...(plan.paystub && plan.annualTax > 0 ? [{ label: 'Taxes', value: plan.annualTax, tone: 'tax' as const }] : []),
    { label: 'Bills', value: plan.annual.bills, tone: 'bills' as const },
    { label: 'Savings', value: plan.annual.savings, tone: 'savings' as const },
    ...(plan.annual.buffer > 0.005 ? [{ label: 'Debt / Buffer', value: plan.annual.buffer, tone: 'buffer' as const }] : []),
    { label: 'Safe-to-Spend', value: plan.annual.spend, tone: 'spend' as const },
  ];
  const total = slices.reduce((s, x) => s + x.value, 0);
  const R = 70;
  const C = 2 * Math.PI * R;
  const gap = total > 0 ? 2 : 0;
  let offset = 0;
  const active = hover !== null ? slices[hover] : null;

  return (
    <div className="flex flex-col items-center gap-3">
      <svg viewBox="0 0 200 200" className="h-52 w-52" role="img" aria-label="Annual allocation donut chart">
        <circle cx="100" cy="100" r={R} fill="none" stroke="#1e293b" strokeWidth="26" />
        {total > 0 &&
          slices.map((s, i) => {
            const len = (s.value / total) * C;
            const dash = Math.max(0, len - gap);
            const el = (
              <circle
                key={s.label}
                cx="100"
                cy="100"
                r={R}
                fill="none"
                stroke={TONE_HEX[s.tone]}
                strokeWidth={hover === i ? 30 : 26}
                strokeDasharray={`${dash} ${C - dash}`}
                strokeDashoffset={-offset}
                transform="rotate(-90 100 100)"
                onMouseEnter={() => setHover(i)}
                onMouseLeave={() => setHover(null)}
                onClick={() => setHover(hover === i ? null : i)}
                className="cursor-pointer transition-[stroke-width]"
              >
                <title>{`${s.label}: ${money(s.value, true)} (${pct(s.value / total)})`}</title>
              </circle>
            );
            offset += len;
            return el;
          })}
        <text x="100" y="94" textAnchor="middle" className="fill-slate-400 text-[11px]">
          {active ? active.label : plan.paystub ? 'Annual pay' : 'Annual take-home'}
        </text>
        <text x="100" y="116" textAnchor="middle" className="fill-white text-[18px] font-bold">
          {money(active ? active.value : total, true)}
        </text>
        {active && total > 0 && (
          <text x="100" y="134" textAnchor="middle" className="fill-slate-400 text-[11px]">
            {pct(active.value / total)}
          </text>
        )}
      </svg>
      <ul className="flex flex-wrap justify-center gap-x-3 gap-y-1 text-xs text-slate-300">
        {slices.map((s, i) => (
          <li key={s.label} className="flex items-center gap-1.5" onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}>
            <Dot tone={s.tone} />
            {s.label} <span className="tabular-nums text-slate-500">{total > 0 ? pct(s.value / total) : '0%'}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
