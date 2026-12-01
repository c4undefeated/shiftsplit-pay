import type { StrategyId, StrategySettings, ZeroBasedCategory } from '../lib/types';
import { PERIOD_NOUN } from '../lib/frequency';
import { money, recommend, STRATEGIES, STRATEGY_BY_ID, type Plan } from '../lib/plan';
import { uid } from '../lib/storage';
import { FloorField } from './FloorField';
import { Alert, Card, Dot, MoneyField, NumberInput, SectionTitle, Select, Slider, TONE_HEX } from './ui';

export function SavingsSection({
  strategy,
  setStrategy,
  settings,
  setSettings,
  plan,
}: {
  strategy: StrategyId;
  setStrategy: (s: StrategyId) => void;
  settings: StrategySettings;
  setSettings: (p: Partial<StrategySettings>) => void;
  plan: Plan;
}) {
  const rec = recommend(plan);
  const a = plan.currentAlloc;
  const total = Math.max(a.net, 0.01);

  return (
    <Card id="savings">
      <SectionTitle step="3" title="Savings Plan" subtitle="Pick a rule — every number updates live." />

      <div className="mb-4 rounded-2xl bg-gradient-to-br from-emerald-500/15 via-emerald-500/5 to-transparent p-4 ring-1 ring-emerald-500/30">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-semibold uppercase tracking-widest text-emerald-300">★ Best Plan For Your Numbers</div>
          {strategy === rec.id ? (
            <span className="text-xs text-emerald-300">✓ Active</span>
          ) : (
            <button type="button" onClick={() => setStrategy(rec.id)} className="rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400">
              Use this plan
            </button>
          )}
        </div>
        <div className="mt-1 text-lg font-semibold text-white">{rec.headline}</div>
        <p className="mt-1 text-sm text-slate-300">{rec.reason}</p>
        {rec.alternative && (
          <p className="mt-2 text-xs text-slate-400">
            Also a good fit:{' '}
            <button type="button" className="text-sky-300 underline-offset-2 hover:underline" onClick={() => setStrategy(rec.alternative!)}>
              {STRATEGY_BY_ID[rec.alternative].name}
            </button>
          </p>
        )}
      </div>

      <div className="grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label="Savings strategy">
        {STRATEGIES.map((s, i) => {
          const active = s.id === strategy;
          return (
            <button
              key={s.id}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => setStrategy(s.id)}
              className={`relative rounded-xl p-3 text-left transition ${active ? 'bg-slate-800 ring-2 ring-emerald-500' : 'bg-slate-950/40 ring-1 ring-slate-800 hover:ring-slate-600'}`}
            >
              <div className="flex items-center gap-2">
                <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ${active ? 'bg-emerald-500 text-slate-950' : 'bg-slate-800 text-slate-400'}`}>{i + 1}</span>
                <span className="text-sm font-semibold text-white">{s.name}</span>
                {s.id === rec.id && <span className="ml-auto text-[10px] font-semibold uppercase text-emerald-300">Recommended</span>}
              </div>
              <p className="mt-1 pl-7 text-xs text-slate-400">{s.blurb}</p>
            </button>
          );
        })}
      </div>

      <div className="mt-4 space-y-4 rounded-2xl bg-slate-950/40 p-4 ring-1 ring-slate-800">
        <StrategyControls strategy={strategy} settings={settings} setSettings={setSettings} plan={plan} />

        <div>
          <div className="mb-2 flex items-baseline justify-between text-xs text-slate-400">
            <span>This check: {money(a.net)}</span>
            <span>{STRATEGY_BY_ID[strategy].short}</span>
          </div>
          <div className="flex h-4 w-full gap-[2px] overflow-hidden rounded-md bg-slate-800" role="img" aria-label="Allocation of this check">
            {a.segments
              .filter((s) => s.amount > 0.005)
              .map((s, i) => (
                <div key={i} title={`${s.label}: ${money(s.amount)}`} style={{ width: `${(s.amount / total) * 100}%`, background: TONE_HEX[s.tone] }} />
              ))}
          </div>
          <ul className="mt-3 grid gap-1.5 text-sm sm:grid-cols-2">
            {a.segments.map((s, i) => (
              <li key={i} className="flex items-center justify-between gap-2 rounded-lg px-2 py-1 odd:bg-slate-900/40">
                <span className="flex items-center gap-2 text-slate-300">
                  <Dot tone={s.tone} />
                  {s.label}
                </span>
                <span className="tabular-nums text-white">{money(s.amount)}</span>
              </li>
            ))}
          </ul>
        </div>

        {a.alerts.length > 0 && (
          <div className="space-y-2">
            {a.alerts.map((m, i) => (
              <Alert key={i} tone={m.startsWith('Bills need') || m.startsWith('Over-assigned') ? 'buffer' : 'bills'}>
                {m}
              </Alert>
            ))}
          </div>
        )}
      </div>
    </Card>
  );
}

function StrategyControls({ strategy, settings, setSettings, plan }: { strategy: StrategyId; settings: StrategySettings; setSettings: (p: Partial<StrategySettings>) => void; plan: Plan }) {
  const noun = PERIOD_NOUN[plan.freq];
  switch (strategy) {
    case 'billsFirst':
      return (
        <div className="space-y-4">
          <div>
            <div className="mb-2 flex justify-between text-sm">
              <span className="text-emerald-300">Save {settings.bfSavePct}%</span>
              <span className="text-xs text-slate-500">of what's left after bills</span>
              <span className="text-sky-300">Live {100 - settings.bfSavePct}%</span>
            </div>
            <Slider ariaLabel="Save percentage" value={settings.bfSavePct} onChange={(bfSavePct) => setSettings({ bfSavePct })} />
            <div className="mt-2 flex flex-wrap gap-1.5">
              {[50, 60, 70, 80].map((v) => (
                <button key={v} type="button" onClick={() => setSettings({ bfSavePct: v })} className={`rounded-full px-2.5 py-1 text-xs ${settings.bfSavePct === v ? 'bg-emerald-500 text-slate-950' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'}`}>
                  {v}/{100 - v}
                </button>
              ))}
            </div>
          </div>
          <FloorField plan={plan} setSettings={setSettings} />
        </div>
      );
    case 'hillValley':
      return (
        <div className="space-y-4">
        <MoneyField
          label="Weekly Living Cash Cap (Baseline)"
          suffix="/wk"
          value={settings.hvCapWeekly}
          onChange={(v) => setSettings({ hvCapWeekly: v ?? 0 })}
          hint={`You'll keep the same living money every week; every dollar above it after bills goes to savings.${plan.freq !== 'weekly' ? ` (${money(settings.hvCapWeekly * (plan.freq === 'biweekly' ? 2 : plan.freq === 'semimonthly' ? 52 / 24 : 52 / 12))}/${noun})` : ''}`}
        />
        <FloorField plan={plan} setSettings={setSettings} />
        </div>
      );
    case 'zeroBased':
      return <ZeroBasedEditor settings={settings} setSettings={setSettings} plan={plan} />;
    default:
      return (
        <div className="space-y-4">
          <p className="text-sm text-slate-400">{STRATEGY_BY_ID[strategy].blurb} Bills are covered first inside the living/needs bucket.</p>
          <FloorField plan={plan} setSettings={setSettings} />
        </div>
      );
  }
}

function ZeroBasedEditor({ settings, setSettings, plan }: { settings: StrategySettings; setSettings: (p: Partial<StrategySettings>) => void; plan: Plan }) {
  const cats = settings.zbCategories;
  const set = (c: ZeroBasedCategory[]) => setSettings({ zbCategories: c });
  const unassigned = plan.currentAlloc.unassigned;
  const done = Math.abs(unassigned) < 0.005;
  return (
    <div className="space-y-3">
      <p className="text-xs text-slate-400">Bills ({money(plan.currentAlloc.bills)}) are already assigned. Give every remaining dollar a job:</p>
      <ul className="space-y-2">
        {cats.map((c) => (
          <li key={c.id} className="grid grid-cols-[1fr_6.5rem_auto] gap-2 sm:grid-cols-[1fr_7rem_7.5rem_auto]">
            <input
              aria-label="Category name"
              value={c.name}
              onChange={(e) => set(cats.map((x) => (x.id === c.id ? { ...x, name: e.target.value } : x)))}
              className="min-w-0 rounded-xl border border-slate-700 bg-slate-950/60 px-3 py-2 text-base text-white outline-none focus:border-sky-500"
            />
            <NumberInput ariaLabel={`${c.name} amount`} prefix="$" value={c.amount} onChange={(v) => set(cats.map((x) => (x.id === c.id ? { ...x, amount: v ?? 0 } : x)))} />
            <button type="button" aria-label={`Remove ${c.name}`} onClick={() => set(cats.filter((x) => x.id !== c.id))} className="flex h-11 w-11 items-center justify-center rounded-lg text-slate-500 hover:text-rose-300 sm:order-last">
              ✕
            </button>
            <Select
              ariaLabel={`${c.name} type`}
              className="col-span-3 !py-2 sm:col-span-1"
              value={c.kind}
              onChange={(kind) => set(cats.map((x) => (x.id === c.id ? { ...x, kind } : x)))}
              options={[
                { value: 'spend', label: 'Spending' },
                { value: 'savings', label: 'Savings' },
                { value: 'buffer', label: 'Debt / Buffer' },
              ]}
            />
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button type="button" onClick={() => set([...cats, { id: uid(), name: 'New category', amount: 0, kind: 'spend' }])} className="rounded-xl bg-slate-800 px-3 py-2 text-sm text-slate-200 hover:bg-slate-700">
          + Add category
        </button>
        {unassigned > 0.005 && cats.length > 0 && (
          <button
            type="button"
            onClick={() => set(cats.map((x, i) => (i === cats.length - 1 ? { ...x, amount: Math.round((x.amount + unassigned) * 100) / 100 } : x)))}
            className="text-xs text-sky-300 hover:underline"
          >
            Put remaining {money(unassigned)} in “{cats[cats.length - 1].name}”
          </button>
        )}
      </div>
      <div className={`flex items-center justify-between rounded-xl px-3 py-2.5 ring-1 ${done ? 'bg-emerald-500/10 ring-emerald-500/30' : unassigned < 0 ? 'bg-rose-500/10 ring-rose-500/30' : 'bg-slate-900 ring-slate-700'}`}>
        <span className="text-sm text-slate-300">Unassigned Cash</span>
        <span className={`text-lg font-bold tabular-nums ${done ? 'text-emerald-300' : unassigned < 0 ? 'text-rose-300' : 'text-white'}`}>
          {money(unassigned)} {done && '✓'}
        </span>
      </div>
    </div>
  );
}
