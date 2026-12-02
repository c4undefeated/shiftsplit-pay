import { useState, type ReactNode } from 'react';
import type { AppState } from '../lib/types';
import type { PrivateState } from '../lib/private';
import { bill, defaultState } from '../lib/storage';
import { autoFloor, money } from '../lib/plan';
import { addDays, fmtDay, toISO } from '../lib/calendar';
import { Slider } from './ui';
import { DownloadIcon } from './InstallPrompt';

/** What a landing CTA loads into the calculator. */
export interface LandingLoad {
  apply: (s: AppState) => AppState;
  priv?: Partial<PrivateState>;
  /** Section to scroll to after opening the calculator. */
  focus?: string;
  message: string;
}

const weeklySlice = (monthly: number) => (Math.max(0, monthly) * 12) / 52;

export function Landing({
  onStart,
  onDemo,
  onLoad,
  onInstall,
  canInstall,
}: {
  onStart: () => void;
  onDemo: () => void;
  onLoad: (l: LandingLoad) => void;
  onInstall: () => void;
  canInstall: boolean;
}) {
  return (
    <div className="pb-[calc(2rem+env(safe-area-inset-bottom))]">
      <TopBar onStart={onStart} />
      <Hero onStart={onStart} onDemo={onDemo} />
      <Section id="struggles" eyebrow="Pick your money struggle" title="See the fix with your own numbers">
        <StruggleWidget onLoad={onLoad} />
      </Section>
      <Section eyebrow="Built for real paychecks" title="Everything you need to take control of your cash">
        <Bento />
      </Section>
      <Section eyebrow="The payday reset" title="Three moves, every payday">
        <ResetSteps />
      </Section>
      <BottomCta onStart={onStart} onInstall={onInstall} canInstall={canInstall} />
    </div>
  );
}

// ---------------------------------------------------------------- layout bits

function TopBar({ onStart }: { onStart: () => void }) {
  return (
    <div className="sticky top-0 z-30 border-b border-slate-800/70 bg-[#090d16]/85 pt-[env(safe-area-inset-top)] backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3">
        <div className="flex items-center gap-2.5">
          <img src="./icons/icon-192.png" alt="" width={34} height={34} className="h-[34px] w-[34px] rounded-xl" />
          <span className="text-base font-bold text-white">ShiftSplit Pay</span>
        </div>
        <button type="button" onClick={onStart} className="min-h-[44px] rounded-xl bg-emerald-500 px-4 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400 active:scale-[0.98]">
          Open Calculator
        </button>
      </div>
    </div>
  );
}

function Section({ id, eyebrow, title, children }: { id?: string; eyebrow: string; title: string; children: ReactNode }) {
  return (
    <section id={id} className="mx-auto max-w-6xl px-4 py-10 sm:py-14">
      <div className="mb-6 text-center sm:mb-8">
        <div className="text-xs font-semibold uppercase tracking-[0.2em] text-emerald-400">{eyebrow}</div>
        <h2 className="mt-2 text-2xl font-bold tracking-tight text-white sm:text-3xl">{title}</h2>
      </div>
      {children}
    </section>
  );
}

// ---------------------------------------------------------------- hero

function Hero({ onStart, onDemo }: { onStart: () => void; onDemo: () => void }) {
  const pills = ['100% Free Forever', 'Zero Logins / No Account', 'Stays Private on Your Phone', 'Works Offline (PWA)'];
  return (
    <header className="relative overflow-hidden">
      <div aria-hidden className="pointer-events-none absolute -left-32 -top-40 h-[28rem] w-[28rem] rounded-full bg-emerald-500/20 blur-[110px]" />
      <div aria-hidden className="pointer-events-none absolute -right-40 top-20 h-[24rem] w-[24rem] rounded-full bg-amber-500/10 blur-[110px]" />
      <div className="relative mx-auto grid max-w-6xl items-center gap-10 px-4 pb-10 pt-10 sm:pt-16 lg:grid-cols-[1.15fr_1fr] lg:pb-16">
        <div>
          <span className="inline-flex items-center gap-2 rounded-full bg-amber-500/10 px-3 py-1 text-xs font-semibold text-amber-300 ring-1 ring-amber-500/30">
            <span aria-hidden className="h-1.5 w-1.5 animate-pulse rounded-full bg-amber-400" /> Stop working hard just to stay low on money
          </span>
          <h1 className="mt-4 text-[2.35rem] font-extrabold leading-[1.05] tracking-tight text-white sm:text-5xl lg:text-6xl">
            Stop Working Hard Just to Stay <span className="bg-gradient-to-r from-amber-300 to-amber-500 bg-clip-text text-transparent">Broke</span> Between Paydays.
          </h1>
          <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-300 sm:text-lg">
            Whether your hours swing every week, bills ambush your check, or you're picking up extra shifts and still wondering where your money went—ShiftSplit Pay splits every dollar
            before you spend it. 100% free, zero logins, built for real life.
          </p>
          <div className="mt-7 flex flex-col gap-3 sm:flex-row">
            <button
              type="button"
              onClick={onStart}
              className="min-h-[52px] rounded-2xl bg-emerald-500 px-6 text-base font-bold text-slate-950 shadow-lg shadow-emerald-500/25 transition hover:bg-emerald-400 active:scale-[0.98]"
            >
              Fix My Paycheck Split →
            </button>
            <button type="button" onClick={onDemo} className="min-h-[52px] rounded-2xl bg-slate-800/80 px-6 text-base font-semibold text-white ring-1 ring-slate-700 transition hover:bg-slate-700 active:scale-[0.98]">
              Explore Live Demo
            </button>
          </div>
          <ul className="mt-6 flex flex-wrap gap-2">
            {pills.map((p) => (
              <li key={p} className="flex items-center gap-1.5 rounded-full bg-slate-900/80 px-3 py-1.5 text-xs text-slate-300 ring-1 ring-slate-800">
                <span aria-hidden className="text-emerald-400">✓</span> {p}
              </li>
            ))}
          </ul>
        </div>
        <HeroCard />
      </div>
    </header>
  );
}

/** A sample payday split, drawn with the app's real colors. */
function HeroCard() {
  // Sample: an $868 long-week check, $1,900/mo of bills, Bills-First 70% save / 30% live.
  const check = 868;
  const billsSlice = weeklySlice(1900);
  const save = (check - billsSlice) * 0.7;
  const live = check - billsSlice - save;
  const parts = [
    { label: 'Bills account', amount: billsSlice, color: '#f59e0b', text: 'text-amber-300' },
    { label: 'Savings & goals', amount: save, color: '#10b981', text: 'text-emerald-300' },
    { label: 'Safe to spend', amount: live, color: '#0ea5e9', text: 'text-sky-300' },
  ];
  return (
    <div className="relative mx-auto w-full max-w-sm">
      <div aria-hidden className="absolute inset-0 -rotate-3 rounded-[2rem] bg-emerald-500/10 ring-1 ring-emerald-500/20" />
      <div className="relative rounded-[2rem] bg-slate-900/90 p-5 shadow-2xl shadow-black/50 ring-1 ring-slate-700 backdrop-blur">
        <div className="flex items-center justify-between">
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-widest text-slate-400">Friday payday</div>
            <div className="text-sm text-slate-300">Long week · 4 shifts</div>
          </div>
          <div className="text-right">
            <div className="text-[11px] text-slate-400">Check</div>
            <div className="text-2xl font-bold tabular-nums text-white">{money(check)}</div>
          </div>
        </div>
        <div className="mt-4 flex h-3 gap-[2px] overflow-hidden rounded-full" role="img" aria-label="Sample split: bills, savings, safe to spend">
          {parts.map((p) => (
            <div key={p.label} style={{ width: `${(p.amount / check) * 100}%`, background: p.color }} />
          ))}
        </div>
        <ol className="mt-4 space-y-2">
          {parts.map((p, i) => (
            <li key={p.label} className="flex items-center gap-3 rounded-xl bg-slate-950/60 p-3 ring-1 ring-slate-800">
              <span className="flex h-7 w-7 items-center justify-center rounded-full text-sm font-bold text-slate-950" style={{ background: p.color }}>
                {i + 1}
              </span>
              <span className="flex-1 text-sm text-slate-200">{p.label}</span>
              <span className={`text-base font-bold tabular-nums ${p.text}`}>{money(p.amount)}</span>
            </li>
          ))}
        </ol>
        <div className="mt-3 rounded-xl bg-sky-500/10 px-3 py-2 text-center text-xs text-sky-200 ring-1 ring-sky-500/20">
          {money(live / 7)}/day guilt-free · rent already covered
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- struggle widget

type Tab = 'low' | 'extra' | 'swing' | 'save';
const TABS: { id: Tab; emoji: string; label: string }[] = [
  { id: 'low', emoji: '😮‍💨', label: 'Always Low Between Checks' },
  { id: 'extra', emoji: '⏱️', label: 'Working Extra & Still Behind' },
  { id: 'swing', emoji: '📉', label: 'Hours Swing Every Week' },
  { id: 'save', emoji: '🎯', label: 'Trying to Save Without Going Broke' },
];

function StruggleWidget({ onLoad }: { onLoad: (l: LandingLoad) => void }) {
  const [tab, setTab] = useState<Tab>('low');
  return (
    <div className="overflow-hidden rounded-3xl bg-slate-900/70 ring-1 ring-slate-800">
      <div role="tablist" aria-label="Money struggles" className="grid grid-cols-2 gap-1.5 border-b border-slate-800 bg-slate-950/60 p-2 lg:grid-cols-4">
        {TABS.map((t) => {
          const on = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={on}
              onClick={() => setTab(t.id)}
              className={`flex min-h-[56px] items-center gap-2 rounded-2xl px-3 py-2 text-left text-[13px] font-semibold leading-tight transition sm:text-sm ${
                on ? 'bg-emerald-500/15 text-white ring-1 ring-emerald-500/50' : 'text-slate-400 hover:bg-slate-800/70 hover:text-slate-200'
              }`}
            >
              <span aria-hidden className="text-xl">
                {t.emoji}
              </span>
              {t.label}
            </button>
          );
        })}
      </div>
      <div role="tabpanel" className="p-4 sm:p-6">
        {tab === 'low' && <LowTab onLoad={onLoad} />}
        {tab === 'extra' && <ExtraTab onLoad={onLoad} />}
        {tab === 'swing' && <SwingTab onLoad={onLoad} />}
        {tab === 'save' && <SaveTab onLoad={onLoad} />}
      </div>
    </div>
  );
}

function Knob({ label, value, min, max, step, onChange, suffix = '' }: { label: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void; suffix?: string }) {
  return (
    <div>
      <div className="mb-2 flex items-baseline justify-between gap-2">
        <span className="text-xs font-medium uppercase tracking-wide text-slate-400">{label}</span>
        <span className="text-lg font-bold tabular-nums text-white">
          {money(value, true)}
          {suffix}
        </span>
      </div>
      <Slider ariaLabel={label} min={min} max={max} step={step} value={value} onChange={onChange} />
    </div>
  );
}

/** Side-by-side "panic" vs "ShiftSplit" columns of weekly cash left. */
function Compare({ panic, fix, panicNote, fixNote, unit = 'left to live on' }: { panic: { label: string; value: number }[]; fix: { label: string; value: number }[]; panicNote: ReactNode; fixNote: ReactNode; unit?: string }) {
  const max = Math.max(1, ...panic.map((w) => Math.abs(w.value)), ...fix.map((w) => Math.abs(w.value)));
  const col = (rows: { label: string; value: number }[], good: boolean) => (
    <ul className="space-y-2">
      {rows.map((w) => {
        const neg = w.value < 0;
        return (
          <li key={w.label} className="grid grid-cols-[4.5rem_1fr_auto] items-center gap-2 text-sm">
            <span className="text-slate-400">{w.label}</span>
            <span className="h-3 overflow-hidden rounded-full bg-slate-800">
              <span className={`block h-full rounded-full ${neg ? 'bg-rose-500' : good ? 'bg-emerald-500' : 'bg-amber-500'}`} style={{ width: `${Math.max(3, (Math.abs(w.value) / max) * 100)}%` }} />
            </span>
            <span className={`w-20 text-right font-bold tabular-nums ${neg ? 'text-rose-300' : 'text-white'}`}>{neg ? `−${money(-w.value, true)}` : money(w.value, true)}</span>
          </li>
        );
      })}
    </ul>
  );
  return (
    <div className="grid gap-3 md:grid-cols-2">
      <div className="rounded-2xl bg-rose-500/[0.06] p-4 ring-1 ring-rose-500/30">
        <div className="mb-3 flex items-center justify-between gap-2">
          <span className="text-sm font-bold text-rose-200">😬 The Panic Way</span>
          <span className="text-[11px] text-slate-500">{unit}</span>
        </div>
        {col(panic, false)}
        <p className="mt-3 text-xs text-slate-400">{panicNote}</p>
      </div>
      <div className="rounded-2xl bg-emerald-500/[0.07] p-4 ring-1 ring-emerald-500/40">
        <div className="mb-3 flex items-center justify-between gap-2">
          <span className="text-sm font-bold text-emerald-200">✅ The ShiftSplit Way</span>
          <span className="text-[11px] text-slate-500">{unit}</span>
        </div>
        {col(fix, true)}
        <p className="mt-3 text-xs text-slate-300">{fixNote}</p>
      </div>
    </div>
  );
}

function LoadButton({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="mt-5 flex min-h-[52px] w-full items-center justify-center rounded-2xl bg-emerald-500 px-5 text-base font-bold text-slate-950 shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-400 active:scale-[0.99] sm:w-auto">
      Load These Numbers Into My Calculator →
    </button>
  );
}

/** A clean fixed-weekly starting point for loaded numbers. */
const fixedWeekly = (s: AppState, weekly: number, monthlyBills: number, extra = 0): AppState => {
  const d = defaultState();
  return {
    ...s,
    incomeMode: 'known',
    known: { ...d.known, payMode: 'fixed', schedule: 'weekly', amount: weekly, extra },
    bills: [bill('Monthly bills (rent, car, phone…)', monthlyBills, 'monthly')],
    cushion: null,
    strategy: 'billsFirst',
    settings: { ...s.settings, floorMode: 'auto' },
    calendar: d.calendar,
  };
};

function LowTab({ onLoad }: { onLoad: (l: LandingLoad) => void }) {
  const [take, setTake] = useState(750);
  const [bills, setBills] = useState(1800);
  const slice = weeklySlice(bills);
  const panic = [{ label: 'Week 1', value: take - bills }, { label: 'Week 2', value: take }, { label: 'Week 3', value: take }, { label: 'Week 4', value: take }];
  const fix = [1, 2, 3, 4].map((w) => ({ label: `Week ${w}`, value: take - slice }));
  const left = take - slice;
  return (
    <div>
      <p className="mb-4 text-sm text-slate-300">Rent and the big bills all hit at the start of the month. One week gets wiped out, then you overspend the "rich" weeks. Drag to match your life:</p>
      <div className="mb-5 grid gap-5 sm:grid-cols-2">
        <Knob label="Weekly take-home" value={take} min={250} max={2500} step={10} onChange={setTake} />
        <Knob label="Total monthly bills" value={bills} min={200} max={5000} step={25} onChange={setBills} />
      </div>
      <Compare
        panic={panic}
        fix={fix}
        panicNote={take - bills < 0 ? `Week 1 is ${money(bills - take, true)} short — late fees, overdrafts, borrowing.` : `Week 1 leaves ${money(take - bills, true)}, then weeks 2–4 feel "rich" and disappear.`}
        fixNote={
          left >= 0 ? (
            <>
              Move just <strong className="text-amber-300">{money(slice)}/wk</strong> into a bills account every payday. Every week keeps <strong className="text-white">{money(left)}</strong> — never stuck on $0 when rent is due.
            </>
          ) : (
            <>Your bills ({money(slice)}/wk) are bigger than your check. ShiftSplit shows exactly how much to trim or earn to close the gap.</>
          )
        }
      />
      <LoadButton onClick={() => onLoad({ apply: (s) => fixedWeekly(s, take, bills), focus: 'payday', message: 'Your numbers are loaded — here is your weekly split.' })} />
    </div>
  );
}

function ExtraTab({ onLoad }: { onLoad: (l: LandingLoad) => void }) {
  const [base, setBase] = useState(700);
  const [extra, setExtra] = useState(180);
  const [bills, setBills] = useState(1800);
  const slice = weeklySlice(bills);
  const leftover = base + extra - slice;
  const save = Math.max(0, leftover * 0.7);
  const live = Math.max(0, leftover - save);
  const weeks = [4, 8, 12];
  return (
    <div>
      <p className="mb-4 text-sm text-slate-300">Overtime and side gigs feel like "bonus" money, so it melts into takeout and gas. After 3 months of extra hours you're still behind.</p>
      <div className="mb-5 grid gap-5 sm:grid-cols-3">
        <Knob label="Regular weekly check" value={base} min={250} max={2500} step={10} onChange={setBase} />
        <Knob label="Extra hours / gig per week" value={extra} min={0} max={800} step={10} onChange={setExtra} />
        <Knob label="Monthly bills" value={bills} min={200} max={5000} step={25} onChange={setBills} />
      </div>
      <Compare
        unit="saved so far"
        panic={weeks.map((w) => ({ label: `Week ${w}`, value: 0 }))}
        fix={weeks.map((w) => ({ label: `Week ${w}`, value: save * w }))}
        panicNote={<>The extra {money(extra * 52 / 12, true)}/month never gets a job, so it's gone by the next shift.</>}
        fixNote={
          leftover > 0 ? (
            <>
              Bills first ({money(slice)}/wk), then 70% of what's left is locked into savings & goals: <strong className="text-emerald-300">{money(save)}/wk</strong> saved, still{' '}
              <strong className="text-white">{money(live)}/wk</strong> to live on.
            </>
          ) : (
            <>Even with extra hours, bills eat the whole check — ShiftSplit shows the exact gap to close.</>
          )
        }
      />
      <LoadButton onClick={() => onLoad({ apply: (s) => fixedWeekly(s, base, bills, extra), focus: 'payday', message: 'Loaded — your extra income now has a job every payday.' })} />
    </div>
  );
}

function SwingTab({ onLoad }: { onLoad: (l: LandingLoad) => void }) {
  const [short, setShort] = useState(560);
  const [long, setLong] = useState(940);
  const [bills, setBills] = useState(1800);
  const slice = weeklySlice(bills);
  const floor = autoFloor(short - slice, false);
  const panic = [
    { label: 'Short wk', value: short - bills },
    { label: 'Long wk', value: long },
    { label: 'Short wk', value: short },
    { label: 'Long wk', value: long },
  ];
  const fix = panic.map((w, i) => ({ label: w.label, value: (i % 2 ? long : short) - slice }));
  return (
    <div>
      <p className="mb-4 text-sm text-slate-300">Rent lands on a short week and you're scrambling; the long week feels like a raise and vanishes. Set your two kinds of checks:</p>
      <div className="mb-5 grid gap-5 sm:grid-cols-3">
        <Knob label="Short-week check" value={short} min={200} max={2000} step={10} onChange={(v) => setShort(Math.min(v, long))} />
        <Knob label="Long-week check" value={long} min={250} max={3000} step={10} onChange={(v) => setLong(Math.max(v, short))} />
        <Knob label="Monthly bills" value={bills} min={200} max={5000} step={25} onChange={setBills} />
      </div>
      <Compare
        panic={panic}
        fix={fix}
        panicNote={short - bills < 0 ? `When rent hits a short week you're ${money(bills - short, true)} short.` : 'Bills land wherever the calendar puts them — some weeks you just get lucky.'}
        fixNote={
          short - slice >= 0 ? (
            <>
              The same <strong className="text-amber-300">{money(slice)}</strong> bill slice every week, and a <strong className="text-white">{money(floor, true)}/wk living floor</strong> locked in on short weeks.
              Long weeks top up savings instead of disappearing.
            </>
          ) : (
            <>Your short week can't cover the bill slice on its own — ShiftSplit plans the long week to carry it.</>
          )
        }
      />
      <LoadButton
        onClick={() =>
          onLoad({
            apply: (s) => {
              const n = fixedWeekly(s, 0, bills);
              return { ...n, known: { ...n.known, payMode: 'alternating', amountA: short, amountB: long, currentWeek: 'A' } };
            },
            focus: 'payday',
            message: 'Loaded your short & long weeks — your living floor is protected.',
          })
        }
      />
    </div>
  );
}

function SaveTab({ onLoad }: { onLoad: (l: LandingLoad) => void }) {
  const [goal, setGoal] = useState(450);
  const [weeks, setWeeks] = useState(8);
  const [take, setTake] = useState(750);
  const [bills, setBills] = useState(1800);
  const slice = weeklySlice(bills);
  const afterBills = take - slice;
  const floor = autoFloor(afterBills, false);
  const perWeek = goal / weeks;
  const leftLiving = afterBills - perWeek;
  const ok = leftLiving >= floor;
  const target = addDays(new Date(), weeks * 7);
  return (
    <div>
      <p className="mb-4 text-sm text-slate-300">Want a $300–$600 cushion or a new phone? Grabbing it all at once means raiding savings or skipping groceries. Spread it instead:</p>
      <div className="mb-5 grid gap-5 sm:grid-cols-2">
        <Knob label="Goal amount" value={goal} min={100} max={1500} step={25} onChange={setGoal} />
        <div>
          <div className="mb-2 flex items-baseline justify-between">
            <span className="text-xs font-medium uppercase tracking-wide text-slate-400">Weeks to get there</span>
            <span className="text-lg font-bold tabular-nums text-white">{weeks} weeks</span>
          </div>
          <Slider ariaLabel="Weeks to reach goal" min={2} max={20} step={1} value={weeks} onChange={setWeeks} />
        </div>
        <Knob label="Weekly take-home" value={take} min={250} max={2500} step={10} onChange={setTake} />
        <Knob label="Monthly bills" value={bills} min={200} max={5000} step={25} onChange={setBills} />
      </div>
      <Compare
        panic={[
          { label: 'This week', value: afterBills - goal },
          { label: 'Next week', value: afterBills },
        ]}
        fix={[
          { label: 'This week', value: leftLiving },
          { label: 'Next week', value: leftLiving },
        ]}
        panicNote={afterBills - goal < 0 ? `Buying it this week leaves you ${money(goal - afterBills, true)} short — or dips into savings you were protecting.` : 'One big hit this week, then you hope nothing else breaks.'}
        fixNote={
          ok ? (
            <>
              Set aside <strong className="text-emerald-300">{money(perWeek)}/wk</strong> for {weeks} weeks — ready by <strong className="text-white">{fmtDay(target)}</strong>, existing savings untouched, still above your{' '}
              {money(floor, true)}/wk living floor.
            </>
          ) : (
            <>
              {money(perWeek)}/wk would squeeze you under a {money(floor, true)}/wk living floor. ShiftSplit finds the earliest comfortable date for you.
            </>
          )
        }
      />
      <LoadButton
        onClick={() =>
          onLoad({
            apply: (s) => fixedWeekly(s, take, bills),
            priv: { affordTab: 'purchase', fundingMode: 'fresh', purchase: { name: 'My savings goal', price: goal, cushion: null, alreadySaved: 0, targetDate: toISO(target), goalSavePct: 100 } },
            focus: 'afford',
            message: 'Loaded your goal — here is your payday-by-payday plan.',
          })
        }
      />
    </div>
  );
}

// ---------------------------------------------------------------- bento & steps

function Bento() {
  const cards: { icon: string; title: string; body: string; accent: string; wide?: boolean }[] = [
    {
      icon: '🧾',
      title: 'Mixed-Frequency Bill Normalizer',
      body: 'Rent, car notes, insurance, phone, subscriptions — enter them once (weekly, biweekly, monthly, yearly) and get one clean per-paycheck number.',
      accent: 'from-amber-500/20 ring-amber-500/30',
      wide: true,
    },
    {
      icon: '🧮',
      title: '2026 Paycheck & 50-State Tax Estimator',
      body: 'Enter your hourly rate, overtime (1.5× after 40 hrs) and state to see your real net pay before payday hits.',
      accent: 'from-violet-500/20 ring-violet-500/30',
    },
    {
      icon: '🛍️',
      title: '“Can I Afford This?” & Private Wishlist',
      body: 'Stress-test a new recurring payment or save for a target-date purchase without dipping into your savings or leaving yourself broke for the week.',
      accent: 'from-emerald-500/20 ring-emerald-500/30',
    },
    {
      icon: '📅',
      title: 'Payday & Overtime Calendar',
      body: 'See every payday ahead, tap a week you worked extra, and your split updates for just that check.',
      accent: 'from-sky-500/20 ring-sky-500/30',
    },
    {
      icon: '🔒',
      title: 'Private by Design',
      body: 'No account, no server. Your numbers and wishlist photos stay on your phone — even offline.',
      accent: 'from-slate-500/20 ring-slate-600/40',
      wide: true,
    },
  ];
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {cards.map((c) => (
        <div key={c.title} className={`rounded-3xl bg-gradient-to-br to-slate-900/80 p-5 ring-1 ${c.accent} ${c.wide ? 'lg:col-span-2' : ''}`}>
          <div aria-hidden className="text-3xl">
            {c.icon}
          </div>
          <h3 className="mt-3 text-lg font-bold text-white">{c.title}</h3>
          <p className="mt-1.5 text-sm leading-relaxed text-slate-300">{c.body}</p>
        </div>
      ))}
    </div>
  );
}

function ResetSteps() {
  const steps = [
    { n: 1, title: 'Lock In Your Bills Slice', body: 'The same small amount every payday goes straight to bills — rent is never a surprise.', color: 'bg-amber-500', ring: 'ring-amber-500/30', text: 'text-amber-300' },
    { n: 2, title: 'Pay Your Savings & Goals First', body: 'Your savings and wishlist goals get funded before the weekend gets a vote.', color: 'bg-emerald-500', ring: 'ring-emerald-500/30', text: 'text-emerald-300' },
    { n: 3, title: 'Spend Your Safe-to-Spend Guilt-Free', body: 'Whatever is left is yours, with a daily budget and a living floor that never hits $0.', color: 'bg-sky-500', ring: 'ring-sky-500/30', text: 'text-sky-300' },
  ];
  return (
    <ol className="grid gap-3 md:grid-cols-3">
      {steps.map((s, i) => (
        <li key={s.n} className={`relative rounded-3xl bg-slate-900/70 p-5 ring-1 ${s.ring}`}>
          <span className={`flex h-10 w-10 items-center justify-center rounded-full text-lg font-extrabold text-slate-950 ${s.color}`}>{s.n}</span>
          <h3 className={`mt-3 text-lg font-bold ${s.text}`}>{s.title}</h3>
          <p className="mt-1 text-sm text-slate-300">{s.body}</p>
          {i < steps.length - 1 && (
            <span aria-hidden className="absolute -right-3 top-1/2 z-10 hidden h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full bg-slate-800 text-slate-300 ring-1 ring-slate-700 md:flex">
              →
            </span>
          )}
        </li>
      ))}
    </ol>
  );
}

function BottomCta({ onStart, onInstall, canInstall }: { onStart: () => void; onInstall: () => void; canInstall: boolean }) {
  return (
    <section className="mx-auto max-w-6xl px-4 pb-6">
      {canInstall && (
        <div className="mb-4 flex flex-col items-start gap-3 rounded-3xl bg-slate-900/70 p-5 ring-1 ring-slate-800 sm:flex-row sm:items-center">
          <img src="./icons/icon-192.png" alt="" width={48} height={48} className="h-12 w-12 rounded-2xl" />
          <div className="flex-1">
            <h3 className="text-base font-bold text-white">Add it to your iPhone or Android Home Screen</h3>
            <p className="text-sm text-slate-400">Opens full-screen like a real app, works with no signal, still free and login-free.</p>
          </div>
          <button type="button" onClick={onInstall} className="flex min-h-[48px] items-center gap-2 rounded-xl bg-slate-800 px-4 text-sm font-semibold text-white ring-1 ring-slate-700 hover:bg-slate-700">
            <DownloadIcon /> How to install
          </button>
        </div>
      )}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-emerald-500/25 via-slate-900 to-slate-900 p-7 text-center ring-1 ring-emerald-500/40 sm:p-10">
        <div aria-hidden className="pointer-events-none absolute -bottom-24 left-1/2 h-48 w-96 -translate-x-1/2 rounded-full bg-emerald-500/20 blur-3xl" />
        <h2 className="relative text-2xl font-extrabold text-white sm:text-3xl">Your next payday can feel different.</h2>
        <p className="relative mx-auto mt-2 max-w-lg text-sm text-slate-300 sm:text-base">Two minutes to set up. No sign-up, no bank login, nothing to pay — ever.</p>
        <button
          type="button"
          onClick={onStart}
          className="relative mt-6 min-h-[56px] w-full rounded-2xl bg-emerald-500 px-8 text-lg font-bold text-slate-950 shadow-xl shadow-emerald-500/30 transition hover:bg-emerald-400 active:scale-[0.98] sm:w-auto"
        >
          Start Splitting My Paycheck — Free
        </button>
      </div>
      <p className="mt-6 text-center text-xs text-slate-500">Tax figures are 2026 estimates for budgeting, not tax advice. Everything runs on your device.</p>
    </section>
  );
}
