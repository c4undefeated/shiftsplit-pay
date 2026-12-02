import { daysBetween, fmtDay } from '../lib/calendar';
import { useState } from 'react';
import { PAY_FREQ_LABEL } from '../lib/frequency';
import { money, type Plan } from '../lib/plan';
import { Card } from './ui';

export function PaydayCard({ plan, onBackToNext, onOpenCalendar, id = 'payday' }: { plan: Plan; onBackToNext: () => void; onOpenCalendar: () => void; id?: string }) {
  const when = plan.selected ? fmtDay(plan.selected.date) : null;
  const away = plan.selected ? daysBetween(new Date(), plan.selected.date) : null;
  const a = plan.currentAlloc;
  const [done, setDone] = useState<Record<number, boolean>>({});
  const days = plan.daysPerPeriod;
  const dayLabel = Number.isInteger(days) ? `${days}` : days.toFixed(1);

  const steps: { tone: string; ring: string; text: string; amount: number; title: string; sub?: string }[] = [
    { tone: 'bg-amber-500', ring: 'ring-amber-500/30', text: 'text-amber-300', amount: a.bills, title: 'Move into Bills Account', sub: plan.cushionPerCheck > 0.005 ? `includes ${money(plan.cushionPerCheck)} cushion` : undefined },
    { tone: 'bg-emerald-500', ring: 'ring-emerald-500/30', text: 'text-emerald-300', amount: a.savings, title: 'Transfer into Savings' },
  ];
  if (a.buffer > 0.005) steps.push({ tone: 'bg-rose-500', ring: 'ring-rose-500/30', text: 'text-rose-300', amount: a.buffer, title: 'Send to Debt / Emergency Buffer' });
  steps.push({
    tone: 'bg-sky-500',
    ring: 'ring-sky-500/30',
    text: 'text-sky-300',
    amount: a.spend,
    title: 'Keep in Checking for living',
    sub: `${money(plan.dailyBudget)}/day for ${dayLabel} days`,
  });
  if (a.unassigned > 0.005) steps.push({ tone: 'bg-slate-500', ring: 'ring-slate-500/30', text: 'text-slate-300', amount: a.unassigned, title: 'Still unassigned' });

  return (
    <Card id={id} className="relative overflow-hidden">
      <div aria-hidden className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full bg-emerald-500/10 blur-3xl" />
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="text-xs font-semibold uppercase tracking-widest text-slate-400">Payday Action Plan</div>
          <div className="text-sm text-slate-300">
            {plan.baseCurrent.label === 'Paycheck' ? PAY_FREQ_LABEL[plan.freq] : plan.baseCurrent.label}
          </div>
          <button type="button" onClick={onOpenCalendar} className="mt-1 inline-flex min-h-[32px] items-center gap-1.5 rounded-lg text-left text-xs text-emerald-300 hover:underline">
            {when ? (
              <>
                📅 {when}
                <span className="text-slate-500">· {away! < 0 ? 'past' : away === 0 ? 'today' : away === 1 ? 'tomorrow' : `in ${away} days`}</span>
              </>
            ) : (
              <>📅 Set your payday</>
            )}
          </button>
          {plan.currentOverride && (
            <span className="ml-1.5 rounded-full bg-amber-400 px-1.5 py-0.5 text-[10px] font-extrabold text-slate-950">{plan.currentOverride.kind === 'ot' ? '+OT' : 'Custom'}</span>
          )}
        </div>
        <div className="text-right">
          <div className="text-xs text-slate-400">Check</div>
          <div className="text-2xl font-bold tabular-nums text-white">{money(a.net)}</div>
        </div>
      </div>

      {!plan.viewingUpcoming && (
        <div className="mt-3 flex items-center justify-between gap-2 rounded-xl bg-sky-500/10 px-3 py-2 text-xs text-sky-200 ring-1 ring-sky-500/30">
          <span>Previewing a different payday from your calendar.</span>
          <button type="button" onClick={onBackToNext} className="min-h-[36px] shrink-0 rounded-lg bg-sky-500/20 px-2.5 font-semibold hover:bg-sky-500/30">
            Back to next payday
          </button>
        </div>
      )}

      {a.shortfall > 0.005 && (
        <div className="mt-3 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-200">
          ⚠ This check is {money(a.shortfall)} short of your bill set-aside. Cover the gap from your bill buffer or a bigger check.
        </div>
      )}

      <ol className="mt-4 space-y-2">
        {steps.map((s, i) => (
          <li key={i}>
            <button
              type="button"
              onClick={() => setDone((d) => ({ ...d, [i]: !d[i] }))}
              aria-pressed={!!done[i]}
              className={`flex w-full items-center gap-3 rounded-xl bg-slate-950/50 p-3 text-left ring-1 transition ${s.ring} ${done[i] ? 'opacity-50' : 'hover:bg-slate-950/80'}`}
            >
              <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-sm font-bold text-slate-950 ${s.tone}`}>{done[i] ? '✓' : i + 1}</span>
              <span className="min-w-0 flex-1">
                <span className={`block text-sm text-slate-200 ${done[i] ? 'line-through' : ''}`}>{s.title}</span>
                {s.sub && <span className="block text-xs text-slate-500">{s.sub}</span>}
              </span>
              <span className={`text-lg font-bold tabular-nums ${s.text}`}>{money(s.amount)}</span>
            </button>
          </li>
        ))}
      </ol>

      <div className="mt-4 grid grid-cols-2 gap-2 text-center">
        <div className="rounded-xl bg-sky-500/10 p-3 ring-1 ring-sky-500/20">
          <div className="text-xs text-sky-300">Safe-to-Spend / Day</div>
          <div className="text-xl font-bold tabular-nums text-white">{money(plan.dailyBudget)}</div>
        </div>
        <div className="rounded-xl bg-emerald-500/10 p-3 ring-1 ring-emerald-500/20">
          <div className="text-xs text-emerald-300">Saved / Month</div>
          <div className="text-xl font-bold tabular-nums text-white">{money(plan.monthly.savings, true)}</div>
        </div>
      </div>
      <p className="mt-3 text-center text-[11px] text-slate-500">Tap a step to check it off.</p>
    </Card>
  );
}
