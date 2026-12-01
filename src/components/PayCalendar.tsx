import { useEffect, useMemo, useState, type ReactNode } from 'react';
import type { CalendarState, DateOverride, IncomeMode } from '../lib/types';
import { daysBetween, fmtDay, fromISO, monthGrid, paydayOn, paydaysBetween, sameDay, startOfDay, toISO, type Payday } from '../lib/calendar';
import { money, type Plan } from '../lib/plan';
import { MoneyField, NumberInput, Segmented } from './ui';

const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

/** Week A / short rotation = sky, Week B / long rotation / steady = emerald. */
const tone = (key: string) =>
  key === 'A' || key === 'S'
    ? { cell: 'bg-sky-500/15 text-sky-50 ring-sky-500/40', dot: 'bg-sky-400', text: 'text-sky-300' }
    : { cell: 'bg-emerald-500/15 text-emerald-50 ring-emerald-500/40', dot: 'bg-emerald-400', text: 'text-emerald-300' };

export function countdownText(plan: Plan, today = new Date()) {
  if (!plan.upcoming) return null;
  const n = daysBetween(today, plan.upcoming.date);
  return { date: fmtDay(plan.upcoming.date), away: n <= 0 ? 'Today!' : n === 1 ? 'Tomorrow' : `${n} days away` };
}

/** "Next Payday: Fri, Dec 4 • 3 days away" quick-jump badge. */
export function NextPaydayBadge({ plan, onClick }: { plan: Plan; onClick: () => void }) {
  const c = countdownText(plan);
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex min-h-[44px] w-full items-center gap-2.5 rounded-xl bg-emerald-500/10 px-3 py-2 text-left ring-1 ring-emerald-500/30 transition hover:bg-emerald-500/15 active:scale-[0.99]"
    >
      <CalendarIcon />
      {c ? (
        <span className="min-w-0 flex-1 text-sm text-slate-200">
          <span className="text-slate-400">Next Payday:</span> <strong className="text-white">{c.date}</strong> <span className="text-slate-500">•</span>{' '}
          <span className="font-semibold text-emerald-300">{c.away}</span>
        </span>
      ) : (
        <span className="min-w-0 flex-1 text-sm text-slate-300">
          <strong className="text-white">Set your next payday</strong> to unlock your pay calendar
        </span>
      )}
      <span aria-hidden className="text-slate-400">
        ›
      </span>
    </button>
  );
}

export function PayCalendar({
  plan,
  cal,
  mode,
  setCalendar,
  setAnchor,
}: {
  plan: Plan;
  cal: CalendarState;
  mode: IncomeMode;
  setCalendar: (p: Partial<CalendarState>) => void;
  setAnchor: (iso: string, index: number) => void;
}) {
  const today = startOfDay(new Date());
  const focus = plan.selected?.date ?? plan.upcoming?.date ?? today;
  const [view, setView] = useState(() => ({ y: focus.getFullYear(), m: focus.getMonth() }));
  const [anchorDraft, setAnchorDraft] = useState<Date | null>(null);
  const [editDate, setEditDate] = useState<Payday | null>(null);

  const grid = useMemo(() => monthGrid(view.y, view.m), [view]);
  const paydays = useMemo(() => {
    const map = new Map<string, Payday>();
    if (plan.schedule) for (const p of paydaysBetween(plan.schedule, grid[0], grid[41])) map.set(toISO(p.date), p);
    return map;
  }, [plan.schedule, grid]);

  const keys = [...new Map(plan.cycle.map((c) => [c.key, c])).values()];
  const monthLabel = new Date(view.y, view.m, 1).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  const shift = (d: number) => setView((v) => ({ y: v.y + Math.floor((v.m + d) / 12), m: (((v.m + d) % 12) + 12) % 12 }));
  const goToday = () => setView({ y: today.getFullYear(), m: today.getMonth() });

  const tap = (d: Date) => {
    const p = paydays.get(toISO(d));
    if (p) {
      setCalendar({ selected: plan.upcoming && sameDay(p.date, plan.upcoming.date) ? null : toISO(p.date) });
      setEditDate(p);
    } else setAnchorDraft(d);
  };

  const overrideCount = Object.keys(cal.overrides).filter((k) => fromISO(k) >= today).length;

  return (
    <div id="pay-calendar" className="scroll-mt-4 overflow-hidden rounded-2xl bg-slate-950/50 ring-1 ring-slate-800">
      <button
        type="button"
        aria-expanded={cal.open}
        onClick={() => setCalendar({ open: !cal.open })}
        className="flex min-h-[52px] w-full items-center gap-2.5 px-4 py-3 text-left"
      >
        <CalendarIcon />
        <span className="flex-1">
          <span className="block text-sm font-semibold text-white">Pay Calendar</span>
          <span className="block text-xs text-slate-400">
            {plan.schedule ? `Paydays, overtime & custom checks${overrideCount ? ` · ${overrideCount} upcoming change${overrideCount > 1 ? 's' : ''}` : ''}` : 'Tap a date to set your next payday'}
          </span>
        </span>
        <span aria-hidden className={`text-slate-400 transition-transform ${cal.open ? 'rotate-90' : ''}`}>
          ›
        </span>
      </button>

      {cal.open && (
        <div className="border-t border-slate-800 px-3 pb-4 pt-3 sm:px-4">
          <div className="mb-3 flex flex-wrap items-end gap-3">
            <label className="flex min-w-[11rem] flex-1 flex-col gap-1.5">
              <span className="text-xs font-medium uppercase tracking-wide text-slate-400">My Next Payday</span>
              <input
                type="date"
                value={plan.upcoming ? toISO(plan.upcoming.date) : ''}
                onChange={(e) => e.target.value && setAnchorDraft(fromISO(e.target.value))}
                className="min-h-[44px] w-full rounded-xl border border-slate-700 bg-slate-950/60 px-3 py-2 text-base text-white outline-none [color-scheme:dark] focus:border-sky-500 focus:ring-1 focus:ring-sky-500"
              />
            </label>
            {!plan.viewingUpcoming && (
              <button type="button" onClick={() => setCalendar({ selected: null })} className="min-h-[44px] rounded-xl bg-slate-800 px-3 text-sm text-slate-200 ring-1 ring-slate-700 hover:bg-slate-700">
                ↩ Back to next payday
              </button>
            )}
          </div>

          {!plan.schedule && (
            <p className="mb-3 rounded-xl bg-sky-500/10 px-3 py-2 text-sm text-sky-200 ring-1 ring-sky-500/30">👆 Tap your next payday below (or pick it above) — every payday after it is filled in automatically.</p>
          )}

          <div className="mb-2 flex items-center justify-between">
            <button type="button" aria-label="Previous month" onClick={() => shift(-1)} className="flex h-11 w-11 items-center justify-center rounded-xl text-xl text-slate-300 hover:bg-slate-800">
              ‹
            </button>
            <button type="button" onClick={goToday} className="min-h-[44px] rounded-xl px-3 text-base font-semibold text-white hover:bg-slate-800" title="Jump to this month">
              {monthLabel}
            </button>
            <button type="button" aria-label="Next month" onClick={() => shift(1)} className="flex h-11 w-11 items-center justify-center rounded-xl text-xl text-slate-300 hover:bg-slate-800">
              ›
            </button>
          </div>

          <div role="grid" aria-label={`Pay calendar, ${monthLabel}`} className="grid grid-cols-7 gap-1">
            {WEEKDAYS.map((w, i) => (
              <div key={i} role="columnheader" className="pb-1 text-center text-[11px] font-semibold uppercase text-slate-500">
                {w}
              </div>
            ))}
            {grid.map((d) => {
              const iso = toISO(d);
              const p = paydays.get(iso);
              const inMonth = d.getMonth() === view.m;
              const isToday = sameDay(d, today);
              const selected = p && plan.selected && sameDay(p.date, plan.selected.date);
              const ov = p ? cal.overrides[iso] : undefined;
              const key = p ? (plan.cycle[p.index] ?? plan.cycle[0]).key : '';
              const t = p ? tone(key) : null;
              const label = `${fmtDay(d, { weekday: 'long', month: 'long', day: 'numeric' })}${p ? `, payday${plan.cycle.length > 1 ? ` ${plan.cycle[p.index]?.label}` : ''}${ov ? ov.kind === 'ot' ? ', overtime added' : ', custom amount' : ''}` : ''}`;
              return (
                <button
                  key={iso}
                  type="button"
                  role="gridcell"
                  aria-label={label}
                  aria-selected={!!selected}
                  onClick={() => tap(d)}
                  className={`relative flex min-h-[48px] flex-col items-center justify-start rounded-xl pt-1.5 text-sm tabular-nums transition active:scale-95 ${
                    p ? `${t!.cell} font-semibold ring-1` : inMonth ? 'text-slate-300 hover:bg-slate-800/70' : 'text-slate-600 hover:bg-slate-800/40'
                  } ${!inMonth && p ? 'opacity-50' : ''} ${selected ? '!ring-2 !ring-emerald-300 shadow-[0_0_14px_2px_rgba(16,185,129,0.55)]' : ''}`}
                >
                  <span className={isToday ? 'rounded-md bg-white px-1 text-slate-950' : ''}>{d.getDate()}</span>
                  {p && (
                    <span className="mt-0.5 flex items-center gap-0.5">
                      <span aria-hidden className={`h-1.5 w-1.5 rounded-full ${t!.dot}`} />
                      {plan.cycle.length > 1 && <span className={`text-[9px] font-bold ${t!.text}`}>{key}</span>}
                    </span>
                  )}
                  {ov && (
                    <span className="absolute -right-0.5 -top-1 rounded-full bg-amber-400 px-1 text-[8.5px] font-extrabold leading-[14px] text-slate-950 shadow">{ov.kind === 'ot' ? '+OT' : '$'}</span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[11px] text-slate-400">
            {plan.schedule &&
              keys.map((c) => (
                <span key={c.key} className="flex items-center gap-1.5">
                  <span aria-hidden className={`h-2.5 w-2.5 rounded-full ${tone(c.key).dot}`} />
                  {plan.cycle.length > 1 ? c.label : 'Payday'}
                </span>
              ))}
            <span className="flex items-center gap-1.5">
              <span className="rounded-full bg-amber-400 px-1 text-[8.5px] font-extrabold text-slate-950">+OT</span> / <span className="rounded-full bg-amber-400 px-1 text-[8.5px] font-extrabold text-slate-950">$</span> extra hours / custom
            </span>
            <span className="flex items-center gap-1.5">
              <span aria-hidden className="h-2.5 w-2.5 rounded-full ring-2 ring-emerald-300" /> showing in Payday Plan
            </span>
          </div>
          {plan.schedule && <p className="mt-2 text-[11px] text-slate-500">Tap a payday to add overtime or a one-time amount. Tap any other day to move your next payday there.</p>}
        </div>
      )}

      {anchorDraft && (
        <AnchorSheet
          date={anchorDraft}
          plan={plan}
          onClose={() => setAnchorDraft(null)}
          onConfirm={(index) => {
            setAnchor(toISO(anchorDraft), index);
            setView({ y: anchorDraft.getFullYear(), m: anchorDraft.getMonth() });
            setAnchorDraft(null);
          }}
        />
      )}
      {editDate && (
        <DateSheet
          payday={editDate}
          plan={plan}
          cal={cal}
          mode={mode}
          setCalendar={setCalendar}
          onClose={() => setEditDate(null)}
        />
      )}
    </div>
  );
}

function AnchorSheet({ date, plan, onClose, onConfirm }: { date: Date; plan: Plan; onClose: () => void; onConfirm: (index: number) => void }) {
  const multi = plan.cycle.length > 1;
  // Default: whichever check the current schedule would put there, else the current check.
  const guess = plan.schedule ? paydayOn(plan.schedule, date)?.index ?? plan.startIndex : plan.startIndex;
  const [index, setIndex] = useState(guess);
  const past = startOfDay(date) < startOfDay(new Date());
  return (
    <Sheet title={fmtDay(date, { weekday: 'long', month: 'long', day: 'numeric' })} onClose={onClose}>
      <p className="text-sm text-slate-300">
        Make this {past ? 'a past payday to count from' : 'my next payday'}? Every {plan.freq === 'semimonthly' ? '1st & 15th' : plan.freq === 'monthly' ? 'month on this day' : plan.freq === 'biweekly' ? 'other week' : 'week'} after it is scheduled automatically.
      </p>
      {plan.freq === 'semimonthly' && <p className="mt-2 text-xs text-amber-300">Semi-monthly pay lands on the 1st & 15th — this will snap to the nearest one on or after this day.</p>}
      {multi && (
        <div className="mt-4">
          <div className="mb-1.5 text-xs font-medium uppercase tracking-wide text-slate-400">Which check lands on this day?</div>
          {plan.cycle.length <= 2 ? (
            <Segmented ariaLabel="Check on this payday" value={String(index)} onChange={(v) => setIndex(Number(v))} options={plan.cycle.map((c, i) => ({ value: String(i), label: `${c.label} · ${money(c.net, true)}` }))} />
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {plan.cycle.map((c, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => setIndex(i)}
                  aria-pressed={index === i}
                  className={`min-h-[44px] min-w-[44px] rounded-xl px-2 text-xs font-bold ring-1 ${index === i ? 'bg-emerald-500 text-slate-950 ring-emerald-400' : `${tone(c.key).cell}`}`}
                >
                  {c.key}
                  <span className="block text-[9px] font-normal opacity-70">#{i + 1}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
      <div className="mt-5 flex gap-2">
        <button type="button" onClick={onClose} className="min-h-[48px] flex-1 rounded-xl bg-slate-800 text-base text-slate-200 hover:bg-slate-700">
          Cancel
        </button>
        <button type="button" onClick={() => onConfirm(index)} className="min-h-[48px] flex-[2] rounded-xl bg-emerald-500 text-base font-semibold text-slate-950 hover:bg-emerald-400">
          Set as payday
        </button>
      </div>
    </Sheet>
  );
}

type Mode = 'normal' | 'ot' | 'exact';

function DateSheet({
  payday,
  plan,
  cal,
  mode,
  setCalendar,
  onClose,
}: {
  payday: Payday;
  plan: Plan;
  cal: CalendarState;
  mode: IncomeMode;
  setCalendar: (p: Partial<CalendarState>) => void;
  onClose: () => void;
}) {
  const iso = toISO(payday.date);
  const ov = cal.overrides[iso];
  const { base, net } = plan.checkFor(payday);
  const [draftMode, setDraftMode] = useState<Mode>(ov?.kind ?? 'normal');
  const [hours, setHours] = useState<number | null>(ov?.kind === 'ot' ? ov.hours : null);
  const [amount, setAmount] = useState<number | null>(ov?.kind === 'exact' ? ov.amount : null);

  // Apply edits live so the Payday Action Plan updates as you type.
  useEffect(() => {
    let next: DateOverride | null = null;
    if (draftMode === 'ot' && hours && hours > 0) next = { kind: 'ot', hours };
    if (draftMode === 'exact' && amount !== null && amount > 0) next = { kind: 'exact', amount };
    const cur = cal.overrides[iso];
    if (JSON.stringify(cur ?? null) === JSON.stringify(next)) return;
    const overrides = { ...cal.overrides };
    if (next) overrides[iso] = next;
    else delete overrides[iso];
    setCalendar({ overrides });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draftMode, hours, amount]);

  const preview = plan.otPreview(hours ?? 0);
  const exactTax = preview.exactTax;
  const needsRate = draftMode === 'ot' && !exactTax && preview.rate <= 0;
  const isUpcoming = plan.upcoming && sameDay(payday.date, plan.upcoming.date);
  const daysAway = daysBetween(new Date(), payday.date);

  return (
    <Sheet
      title={`${fmtDay(payday.date, { weekday: 'long', month: 'long', day: 'numeric' })} payday`}
      subtitle={isUpcoming ? `Next payday · ${daysAway <= 0 ? 'today' : daysAway === 1 ? 'tomorrow' : `${daysAway} days away`}` : daysAway < 0 ? 'Past payday' : `In ${daysAway} days`}
      onClose={onClose}
    >
      <div className="rounded-xl bg-slate-950/60 px-3 py-2.5 text-sm ring-1 ring-slate-800">
        <span className="text-slate-400">Scheduled:</span>{' '}
        <strong className="text-white">
          {plan.cycle.length > 1 ? `${base.label} — ` : ''}
          {money(base.net)}
        </strong>
      </div>

      <div className="mt-4">
        <div className="mb-1.5 text-xs font-medium uppercase tracking-wide text-slate-400">Worked extra hours / overtime this week?</div>
        <Segmented
          ariaLabel="Override for this payday"
          size="sm"
          value={draftMode}
          onChange={setDraftMode}
          options={[
            { value: 'normal', label: 'Normal check' },
            { value: 'ot', label: '+ Extra Hours' },
            { value: 'exact', label: 'Exact Amount' },
          ]}
        />
      </div>

      {draftMode === 'ot' && (
        <div className="mt-3 space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <MoneyField label="Extra Hours Worked" prefix="" suffix="hrs" step={0.25} nullable placeholder="e.g. 6" value={hours} onChange={setHours} />
            {exactTax ? (
              <div className="rounded-xl bg-slate-950/50 p-2.5 text-xs text-slate-400 ring-1 ring-slate-800">
                Using your estimator: {money(preview.rate)}/hr × {preview.multiplier}× with full 2026 tax math.
              </div>
            ) : (
              <MoneyField
                label="Hourly Rate"
                value={cal.otRate || (preview.rate > 0 ? preview.rate : null)}
                nullable
                placeholder="e.g. 22"
                onChange={(v) => setCalendar({ otRate: v ?? 0 })}
              />
            )}
          </div>
          {!exactTax && (
            <div className="grid grid-cols-2 gap-3">
              <div className="flex flex-col gap-1.5">
                <span className="text-xs font-medium uppercase tracking-wide text-slate-400">OT Multiplier</span>
                <div className="flex gap-1.5">
                  {[1, 1.5, 2].map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setCalendar({ otMultiplier: m })}
                      className={`min-h-[44px] flex-1 rounded-xl text-sm font-semibold ring-1 ${cal.otMultiplier === m ? 'bg-emerald-500 text-slate-950 ring-emerald-500' : 'bg-slate-800 text-slate-300 ring-slate-700'}`}
                    >
                      {m}×
                    </button>
                  ))}
                </div>
              </div>
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-medium uppercase tracking-wide text-slate-400">Est. tax on extra</span>
                <NumberInput ariaLabel="Estimated tax on extra pay" suffix="%" value={cal.otTaxPct} onChange={(v) => setCalendar({ otTaxPct: Math.min(80, v ?? 0) })} />
              </label>
            </div>
          )}
          {needsRate && <p className="text-xs text-amber-300">Enter your hourly rate to price the extra hours.</p>}
          {(hours ?? 0) > 0 && preview.rate > 0 && (
            <div className="rounded-xl bg-amber-500/10 px-3 py-2 text-sm text-amber-100 ring-1 ring-amber-500/30">
              {hours} hrs × {money(preview.rate * preview.multiplier)} = <strong>{money(preview.gross)}</strong> gross − ~{preview.taxPct.toFixed(0)}% tax ≈{' '}
              <strong className="text-white">+{money(preview.net)}</strong> take-home
            </div>
          )}
        </div>
      )}

      {draftMode === 'exact' && (
        <div className="mt-3">
          <MoneyField label="One-Time Exact Check Amount" nullable placeholder="e.g. 1222" value={amount} onChange={setAmount} hint={`Your take-home for just this payday${mode === 'known' ? ' (side/gig income is still added)' : ''}.`} />
        </div>
      )}

      <div className="mt-4 flex items-center justify-between rounded-xl bg-emerald-500/10 px-3 py-3 ring-1 ring-emerald-500/30">
        <span className="text-sm text-slate-300">This payday's check</span>
        <span className="text-right">
          <span className="block text-xl font-bold tabular-nums text-white">{money(net)}</span>
          {Math.abs(net - base.net) > 0.005 && (
            <span className={`text-xs ${net > base.net ? 'text-emerald-300' : 'text-rose-300'}`}>
              {net > base.net ? '+' : '−'}
              {money(Math.abs(net - base.net))} vs scheduled
            </span>
          )}
        </span>
      </div>
      <p className="mt-2 text-[11px] text-slate-500">Your Payday Action Plan now shows this check. Every other payday stays on your normal schedule.</p>

      <div className="mt-4 flex gap-2">
        {ov && (
          <button
            type="button"
            onClick={() => {
              setDraftMode('normal');
              setHours(null);
              setAmount(null);
            }}
            className="min-h-[48px] flex-1 rounded-xl text-base text-rose-300 ring-1 ring-rose-500/30 hover:bg-rose-500/10"
          >
            Clear Date Override
          </button>
        )}
        <button type="button" onClick={onClose} className="min-h-[48px] flex-1 rounded-xl bg-emerald-500 text-base font-semibold text-slate-950 hover:bg-emerald-400">
          Done
        </button>
      </div>
    </Sheet>
  );
}

function Sheet({ title, subtitle, children, onClose }: { title: string; subtitle?: string; children: ReactNode; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center sm:items-center" role="dialog" aria-modal="true" aria-label={title}>
      <button type="button" aria-label="Close" className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />
      <div className="relative max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-slate-900 p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-2xl ring-1 ring-slate-700 sm:rounded-3xl sm:pb-5">
        <div aria-hidden className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-slate-700 sm:hidden" />
        <button type="button" onClick={onClose} aria-label="Close" className="absolute right-3 top-3 flex h-11 w-11 items-center justify-center rounded-full text-xl text-slate-400 hover:bg-slate-800 hover:text-white">
          ✕
        </button>
        <h3 className="pr-12 text-lg font-semibold text-white">{title}</h3>
        {subtitle && <p className="mb-3 text-xs text-slate-400">{subtitle}</p>}
        {!subtitle && <div className="mb-3" />}
        {children}
      </div>
    </div>
  );
}

export function CalendarIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#34d399" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="shrink-0">
      <rect x="3" y="4" width="18" height="18" rx="3" />
      <path d="M16 2v4M8 2v4M3 10h18" />
      <path d="M8 15h.01M12 15h.01M16 15h.01" />
    </svg>
  );
}

