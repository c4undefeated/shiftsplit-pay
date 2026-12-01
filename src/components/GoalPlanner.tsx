import { useMemo, useState } from 'react';
import type { Verdict, GoalPlan } from '../lib/afford';
import { paydaysUntil } from '../lib/afford';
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
