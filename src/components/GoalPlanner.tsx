import { useMemo, useState } from 'react';
import type { Verdict, GoalPlan } from '../lib/afford';
import { goalSplit, paydaysUntil } from '../lib/afford';
import { WEEKS_PER_PERIOD } from '../lib/frequency';
import { Slider } from './ui';
import { addDays, fmtDay, fromISO, monthGrid, sameDay, startOfDay, toISO } from '../lib/calendar';
import type { FundingMode } from '../lib/private';
import { money, pct, type Plan } from '../lib/plan';

// ---------------- Funding source toggle ----------------

export function FundingToggle({ value, onChange }: { value: FundingMode; onChange: (m: FundingMode) => void }) {
  const opts: { id: FundingMode; title: string; sub: string }[] = [
    { id: 'fresh', title: 'Save Fresh', sub: "Don't touch my existing savings" },
    { id: 'existing', title: 'Use Existing Savings', sub: 'Count my current saved cash' },
  ];
  return (
    <div role="radiogroup" aria-label="Funding source" className="grid grid-cols-2 gap-2 rounded-2xl bg-slate-950/70 p-1.5 ring-1 ring-slate-800">
      {opts.map((o) => {
        const on = value === o.id;
        return (
          <button
            key={o.id}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(o.id)}
            className={`min-h-[52px] rounded-xl px-3 py-2 text-left transition ${on ? 'bg-emerald-500/15 ring-1 ring-emerald-500/50' : 'hover:bg-slate-800/60'}`}
          >
            <div className={`flex items-center gap-1.5 text-sm font-semibold ${on ? 'text-emerald-200' : 'text-slate-300'}`}>
              <span aria-hidden className={`flex h-4 w-4 items-center justify-center rounded-full ring-2 ${on ? 'bg-emerald-400 ring-emerald-400' : 'ring-slate-600'}`}>
                {on && <span className="h-1.5 w-1.5 rounded-full bg-slate-950" />}
              </span>
              {o.title}
            </div>
            <div className="mt-0.5 text-[11px] leading-tight text-slate-400">{o.sub}</div>
          </button>
        );
      })}
    </div>
  );
}

// ---------------- "When do I want it?" target date ----------------

const CHIPS: { label: string; at: (t: Date) => Date }[] = [
  { label: '2 Weeks', at: (t) => addDays(t, 14) },
  { label: '1 Month', at: (t) => new Date(t.getFullYear(), t.getMonth() + 1, t.getDate()) },
  { label: '6 Weeks', at: (t) => addDays(t, 42) },
  { label: '2 Months', at: (t) => new Date(t.getFullYear(), t.getMonth() + 2, t.getDate()) },
  { label: '3 Months', at: (t) => new Date(t.getFullYear(), t.getMonth() + 3, t.getDate()) },
];

export function TargetDatePicker({ plan, value, onChange, compact }: { plan: Plan; value: string | null; onChange: (iso: string | null) => void; compact?: boolean }) {
  const today = startOfDay(new Date());
  const target = value ? fromISO(value) : null;
  const [open, setOpen] = useState(!compact || !!value);
  const [view, setView] = useState(() => {
    const d = target ?? today;
    return { y: d.getFullYear(), m: d.getMonth() };
  });
  const grid = useMemo(() => monthGrid(view.y, view.m), [view]);
  const goalPaydays = useMemo(() => (target ? paydaysUntil(plan, target, today) : []), [plan, value]); // eslint-disable-line react-hooks/exhaustive-deps
  const paySet = new Set(goalPaydays.map((p) => toISO(p.date)));
  const shift = (d: number) => setView((v) => ({ y: v.y + Math.floor((v.m + d) / 12), m: (((v.m + d) % 12) + 12) % 12 }));
  const pick = (d: Date) => {
    onChange(toISO(d));
    setView({ y: d.getFullYear(), m: d.getMonth() });
  };
  const monthLabel = new Date(view.y, view.m, 1).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });

  return (
    <div className="rounded-2xl bg-slate-950/50 p-3 ring-1 ring-slate-800">
      <div className="flex items-center justify-between gap-2">
        <div className="text-xs font-semibold uppercase tracking-wide text-slate-400">🎯 When do I want it?</div>
        {value && (
          <button type="button" onClick={() => onChange(null)} className="min-h-[36px] rounded-lg px-2 text-xs text-slate-400 hover:text-white">
            Clear date
          </button>
        )}
      </div>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {CHIPS.map((c) => {
          const d = c.at(today);
          const on = target && sameDay(d, target);
          return (
            <button
              key={c.label}
              type="button"
              onClick={() => {
                pick(d);
                setOpen(true);
              }}
              className={`min-h-[40px] rounded-full px-3 text-sm ring-1 transition ${on ? 'bg-emerald-500 font-semibold text-slate-950 ring-emerald-400' : 'bg-slate-800 text-slate-200 ring-slate-700 hover:bg-slate-700'}`}
            >
              {c.label}
            </button>
          );
        })}
        {compact && !open && (
          <button type="button" onClick={() => setOpen(true)} className="min-h-[40px] rounded-full bg-slate-800 px-3 text-sm text-slate-200 ring-1 ring-slate-700">
            📅 Pick a date
          </button>
        )}
      </div>

      {target && (
        <p className="mt-2 text-sm text-slate-300">
          <strong className="text-white">{fmtDay(target, { weekday: 'short', month: 'short', day: 'numeric' })}</strong> ·{' '}
          <strong className="text-emerald-300">
            {goalPaydays.length} payday{goalPaydays.length === 1 ? '' : 's'}
          </strong>{' '}
          from today{!plan.schedule && <span className="text-slate-500"> (assuming today is payday — set your Pay Calendar for exact dates)</span>}
        </p>
      )}

      {open && (
        <div className="mt-3">
          <div className="mb-1 flex items-center justify-between">
            <button type="button" aria-label="Previous month" onClick={() => shift(-1)} className="flex h-10 w-10 items-center justify-center rounded-lg text-lg text-slate-300 hover:bg-slate-800">
              ‹
            </button>
            <span className="text-sm font-semibold text-white">{monthLabel}</span>
            <button type="button" aria-label="Next month" onClick={() => shift(1)} className="flex h-10 w-10 items-center justify-center rounded-lg text-lg text-slate-300 hover:bg-slate-800">
              ›
            </button>
          </div>
          <div role="grid" aria-label={`Target date, ${monthLabel}`} className="grid grid-cols-7 gap-1">
            {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((w, i) => (
              <div key={i} className="text-center text-[10px] font-semibold text-slate-500">
                {w}
              </div>
            ))}
            {grid.map((d) => {
              const iso = toISO(d);
              const past = d < today;
              const isTarget = target && sameDay(d, target);
              const isPay = paySet.has(iso);
              const inMonth = d.getMonth() === view.m;
              const inRange = target && d >= today && d <= target;
              return (
                <button
                  key={iso}
                  type="button"
                  role="gridcell"
                  disabled={past}
                  aria-selected={!!isTarget}
                  aria-label={`${fmtDay(d, { weekday: 'long', month: 'long', day: 'numeric' })}${isPay ? ', payday toward goal' : ''}${isTarget ? ', target date' : ''}`}
                  onClick={() => pick(d)}
                  className={`relative flex min-h-[44px] flex-col items-center justify-center rounded-lg text-sm tabular-nums transition ${
                    past ? 'cursor-not-allowed text-slate-700' : inMonth ? 'text-slate-200 hover:bg-slate-800' : 'text-slate-500 hover:bg-slate-800/60'
                  } ${inRange && !isTarget ? 'bg-emerald-500/[0.06]' : ''} ${isPay ? '!bg-emerald-500/20 font-semibold text-emerald-100 ring-1 ring-emerald-500/40' : ''} ${
                    isTarget ? '!bg-emerald-500 font-bold !text-slate-950 shadow-[0_0_12px_2px_rgba(16,185,129,0.5)]' : ''
                  }`}
                >
                  {d.getDate()}
                  {isPay && !isTarget && <span aria-hidden className="absolute bottom-1 h-1 w-1 rounded-full bg-emerald-400" />}
                </button>
              );
            })}
          </div>
          <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-slate-400">
            <span className="flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded bg-emerald-500/30 ring-1 ring-emerald-500/50" /> paydays toward goal
            </span>
            <span className="flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded bg-emerald-500" /> target date
            </span>
          </div>
        </div>
      )}
    </div>
  );
}

// ---------------- Comfort rating & plan ----------------

const COMFORT: Record<Verdict, { label: string; badge: string; box: string; text: string }> = {
  comfortable: { label: 'Comfortable', badge: 'bg-emerald-500 text-slate-950', box: 'bg-emerald-500/10 ring-emerald-500/40', text: 'text-emerald-300' },
  pushing: { label: 'Pushing It / Tight', badge: 'bg-amber-400 text-slate-950', box: 'bg-amber-500/10 ring-amber-500/40', text: 'text-amber-300' },
  risky: { label: 'Too Soon / Over Budget', badge: 'bg-rose-500 text-white', box: 'bg-rose-500/10 ring-rose-500/40', text: 'text-rose-300' },
};

export function ComfortBadge({ rating, small }: { rating: Verdict; small?: boolean }) {
  const c = COMFORT[rating];
  return (
    <span className={`inline-flex items-center gap-1 rounded-full font-bold ${c.badge} ${small ? 'px-2 py-0.5 text-[10px]' : 'px-3 py-1 text-sm'}`}>
      {rating === 'comfortable' ? '✓' : rating === 'pushing' ? '!' : '✕'} {c.label}
    </span>
  );
}

/** "Set aside $X on short weeks / $Y on long weeks" (or "$X/paycheck"). */
export function setAsideText(g: GoalPlan): string {
  if (g.count === 0) return 'No paydays before this date';
  if (g.split) return `Set aside ${money(g.shortAmount)} on short weeks / ${money(g.longAmount)} on long weeks`;
  return `Set aside ${money(g.average)}/paycheck`;
}

export function GoalPanel({ g, plan, onPickDate }: { g: GoalPlan; plan: Plan; onPickDate: (iso: string) => void }) {
  const c = COMFORT[g.rating];
  const usage = Number.isFinite(g.usage) ? Math.min(g.usage, 9.99) : Infinity;
  return (
    <div className={`rounded-2xl p-4 ring-1 ${c.box}`} role="status">
      <div className="flex flex-wrap items-center gap-2">
        <ComfortBadge rating={g.rating} />
        <span className="text-sm text-slate-300">
          {money(g.remaining)} over {g.count} payday{g.count === 1 ? '' : 's'}
        </span>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2">
        <div className="rounded-xl bg-slate-950/60 p-3 ring-1 ring-slate-800">
          <div className="text-[11px] text-slate-400">Average per payday</div>
          <div className="text-lg font-bold tabular-nums text-white">{money(g.average)}</div>
        </div>
        <div className="rounded-xl bg-slate-950/60 p-3 ring-1 ring-slate-800">
          <div className="text-[11px] text-slate-400">Share of your savings slice</div>
          <div className={`text-lg font-bold tabular-nums ${c.text}`}>{Number.isFinite(usage) ? pct(usage) : '—'}</div>
        </div>
      </div>

      {g.count > 0 && (
        <div className="mt-3 rounded-xl bg-slate-950/60 p-3 ring-1 ring-slate-800">
          <div className="text-xs font-semibold uppercase tracking-wide text-slate-400">{g.split ? 'Comfort-weighted split' : 'Per paycheck'}</div>
          {g.split ? (
            <div className="mt-2 grid grid-cols-2 gap-2 text-center">
              <div className="rounded-lg bg-sky-500/10 p-2 ring-1 ring-sky-500/30">
                <div className="text-[11px] text-sky-300">Short weeks</div>
                <div className="text-base font-bold tabular-nums text-white">{money(g.shortAmount)}</div>
              </div>
              <div className="rounded-lg bg-emerald-500/10 p-2 ring-1 ring-emerald-500/30">
                <div className="text-[11px] text-emerald-300">Long weeks</div>
                <div className="text-base font-bold tabular-nums text-white">{money(g.longAmount)}</div>
              </div>
            </div>
          ) : (
            <div className="mt-1 text-xl font-bold tabular-nums text-white">{money(g.average)}</div>
          )}
          <ol className="mt-3 max-h-40 space-y-1 overflow-y-auto pr-1 text-xs">
            {g.paydays.map((r) => (
              <li key={toISO(r.date)} className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-slate-300">
                  <span aria-hidden className={`h-2 w-2 rounded-full ${r.isShort ? 'bg-sky-400' : 'bg-emerald-400'}`} />
                  {fmtDay(r.date)}
                  {g.split && <span className="text-slate-500">· {r.isShort ? 'short' : 'long'}</span>}
                </span>
                <span className="tabular-nums text-white">{money(r.amount)}</span>
              </li>
            ))}
          </ol>
          <p className="mt-2 text-[11px] text-slate-500">
            Comes out of each payday's savings transfer — your {money(plan.floor.active, true)}/wk living floor is never touched
            {g.split ? ', and short weeks keep at least 75% of their savings slice' : ''}.
          </p>
        </div>
      )}

      {g.rating !== 'comfortable' && g.earliestComfortable && (
        <button
          type="button"
          onClick={() => onPickDate(toISO(g.earliestComfortable!))}
          className={`mt-3 flex min-h-[48px] w-full items-center justify-center gap-1.5 rounded-xl px-3 text-sm font-semibold ${
            g.rating === 'risky' ? 'bg-rose-500 text-white hover:bg-rose-400' : 'bg-slate-800 text-amber-200 ring-1 ring-amber-500/30 hover:bg-slate-700'
          }`}
        >
          📅 Switch to Earliest Comfortable Date ({fmtDay(g.earliestComfortable)})
        </button>
      )}
      {g.rating !== 'comfortable' && !g.earliestComfortable && (
        <p className="mt-3 text-sm text-rose-200">Your current savings rule leaves no savings slice to build toward this — pick a plan with savings in section 3, or trim bills.</p>
      )}
    </div>
  );
}

// ---------------- Goal slice inside the payday split ----------------

export function GoalSplitPanel({ plan, perPaycheck, savePct, onChange, source }: { plan: Plan; perPaycheck: number; savePct: number; onChange: (pct: number) => void; source: string }) {
  const s = goalSplit(plan, perPaycheck, savePct);
  const weeks = WEEKS_PER_PERIOD[plan.freq];
  const noun = plan.freq === 'weekly' ? 'week' : 'check';
  const multi = s.rows.length > 1;
  const worst = s.rows.find((r) => r.tight);
  const chips: { label: string; pct: number }[] = [
    { label: '100% Save', pct: 100 },
    { label: '75 / 25', pct: 75 },
    { label: '50 / 50', pct: 50 },
  ];

  return (
    <div className={`rounded-2xl p-4 ring-1 ${s.tight ? 'bg-rose-500/[0.07] ring-rose-500/40' : 'bg-slate-950/50 ring-slate-800'}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-xs font-semibold uppercase tracking-widest text-sky-300">Your payday split with this goal</div>
        {s.tight ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-rose-500 px-2 py-0.5 text-[10px] font-bold text-white">✕ Unaffordable / Too Tight</span>
        ) : (
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500 px-2 py-0.5 text-[10px] font-bold text-slate-950">✓ Living floor protected</span>
        )}
      </div>
      <p className="mt-1 text-xs text-slate-400">
        Item goal: <strong className="text-white">{money(s.perPaycheck)}</strong> per {noun} ({source}).
      </p>

      <div className="mt-3">
        <div className="mb-1 text-xs font-medium uppercase tracking-wide text-slate-400">Where should this slice come from?</div>
        <div className="mb-2 flex justify-between text-sm">
          <span className="text-emerald-300">
            Savings {s.savePct}% · {money((s.perPaycheck * s.savePct) / 100)}
          </span>
          <span className="text-sky-300">
            Living {100 - s.savePct}% · {money((s.perPaycheck * (100 - s.savePct)) / 100)}
          </span>
        </div>
        <Slider ariaLabel="Share of the goal slice from savings" min={0} max={100} step={5} value={s.savePct} onChange={onChange} />
        <div className="mt-2 flex flex-wrap gap-1.5">
          {chips.map((c) => (
            <button key={c.label} type="button" onClick={() => onChange(c.pct)} className={`min-h-[36px] rounded-full px-3 text-xs ${s.savePct === c.pct ? 'bg-emerald-500 font-semibold text-slate-950' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'}`}>
              {c.label}
            </button>
          ))}
          {s.recommendedPct !== null && (
            <button type="button" onClick={() => onChange(s.recommendedPct!)} className={`min-h-[36px] rounded-full px-3 text-xs ring-1 ${s.savePct === s.recommendedPct ? 'bg-emerald-500 font-semibold text-slate-950 ring-emerald-400' : 'bg-emerald-500/10 text-emerald-200 ring-emerald-500/40 hover:bg-emerald-500/20'}`}>
              ★ Recommended {s.recommendedPct}/{100 - s.recommendedPct}
            </button>
          )}
        </div>
        <p className="mt-1.5 text-[11px] text-slate-500">
          {s.recommendedPct === 100
            ? 'Recommended: take it all from your savings slice — your living cash stays exactly as it is.'
            : s.recommendedPct !== null
              ? `Recommended: your savings slice can't cover it on every ${noun}, so blend in up to ${s.maxLivePct}% from living cash — that still keeps you at or above your ${money(plan.floor.active, true)}/wk floor.`
              : `No split works: even taking the most allowed from living cash would drop you below your ${money(plan.floor.active, true)}/wk living floor. Pick a later date.`}
        </p>
      </div>

      <div className={`mt-3 grid grid-cols-1 gap-2 ${multi ? 'sm:grid-cols-2' : ''}`}>
        {s.rows.map((r, i) => (
          <div key={r.key + i} className={`min-w-0 rounded-xl p-3 ring-1 ${r.tight ? 'bg-rose-500/10 ring-rose-500/40' : 'bg-slate-950/60 ring-slate-800'}`}>
            <div className="mb-2 flex items-center justify-between gap-2 text-sm">
              <span className="truncate font-medium text-white">
                {multi ? `${i === 0 ? 'Smallest' : 'Largest'}: ${r.label}` : 'Each check'} · {money(r.net)}
              </span>
              <span className={`shrink-0 text-xs font-semibold ${r.tight ? 'text-rose-300' : 'text-emerald-300'}`}>{r.tight ? '✕ Too Tight' : '✓ OK'}</span>
            </div>
            <dl className="space-y-1 text-sm">
              <Line dot="bg-amber-500" label="Existing Bills" value={money(r.bills)} />
              <Line dot="bg-violet-500" label="+ Item Goal" value={money(r.goal)} />
              <Line label="= Total Committed" value={money(r.committed)} strong />
              <div className="my-1 border-t border-slate-800" />
              <Line dot="bg-emerald-500" label="New General Save" value={money(r.newSave)} delta={r.newSave - r.save} />
              <Line dot="bg-sky-500" label="New Live" value={money(r.newLive)} delta={r.newLive - r.live} warn={r.tight} sub={weeks !== 1 ? `≈ ${money(r.newLive / weeks)}/wk` : undefined} />
            </dl>
            {r.spill > 0.005 && <p className="mt-2 text-[11px] text-amber-300">Savings slice only covers {money(r.fromSave)} here — {money(r.spill)} spills into living cash.</p>}
            {r.tight && (
              <p className="mt-2 text-[11px] text-rose-200">
                Leaves {money(r.newLive / weeks)}/wk to live on — below your {money(plan.floor.active, true)}/wk minimum living floor.
              </p>
            )}
          </div>
        ))}
      </div>

      {s.tight && (
        <div role="alert" className="mt-3 rounded-xl bg-rose-500/10 px-3 py-2.5 text-sm text-rose-100 ring-1 ring-rose-500/40">
          <strong>Unaffordable / Too Tight:</strong> this split leaves {money(worst!.newLive / weeks)}/wk to live on{multi ? ` on your ${worst!.label} check` : ''}.
          {s.recommendedPct !== null && s.recommendedPct !== s.savePct ? (
            <button type="button" onClick={() => onChange(s.recommendedPct!)} className="mt-2 block min-h-[44px] w-full rounded-xl bg-emerald-500 px-3 text-sm font-semibold text-slate-950 hover:bg-emerald-400">
              Use safe split ({s.recommendedPct}% Save / {100 - s.recommendedPct}% Live)
            </button>
          ) : (
            <span> Take less from living cash or pick a later date.</span>
          )}
        </div>
      )}
    </div>
  );
}

function Line({ label, value, dot, strong, delta, warn, sub }: { label: string; value: string; dot?: string; strong?: boolean; delta?: number; warn?: boolean; sub?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-2">
      <dt className={`flex items-center gap-1.5 ${strong ? 'font-semibold text-white' : 'text-slate-300'}`}>
        {dot && <span aria-hidden className={`h-2 w-2 shrink-0 rounded-full ${dot}`} />}
        {label}
      </dt>
      <dd className={`text-right tabular-nums ${warn ? 'text-rose-300' : strong ? 'font-semibold text-white' : 'text-white'}`}>
        {value}
        {delta !== undefined && Math.abs(delta) > 0.005 && <span className="ml-1 text-[11px] text-rose-300">−{money(Math.abs(delta))}</span>}
        {sub && <span className="block text-[10px] text-slate-500">{sub}</span>}
      </dd>
    </div>
  );
}
