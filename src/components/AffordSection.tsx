import { useMemo } from 'react';
import type { AppState, BillFrequency, StrategySettings } from '../lib/types';
import { FloorField } from './FloorField';
import type { PrivateState } from '../lib/private';
import { analyzeNewBill, analyzePurchase, checkName, defaultCushion, planGoal, type CheckImpact, type Verdict } from '../lib/afford';
import { BILL_FREQ_LABEL, PERIOD_NOUN, WEEKS_PER_PERIOD } from '../lib/frequency';
import { fmtDay, fromISO } from '../lib/calendar';
import { FundingToggle, GoalPanel, GoalSplitPanel, TargetDatePicker } from './GoalPlanner';
import { money, pct, type Plan } from '../lib/plan';
import { Card, Field, MoneyField, NumberInput, SectionTitle, Select, Slider } from './ui';
import { masked, PrivateBalanceField } from './PrivateBalance';

const FREQS: BillFrequency[] = ['weekly', 'biweekly', 'semimonthly', 'monthly', 'yearly'];

const VERDICT: Record<Verdict, { label: string; icon: string; box: string; badge: string; text: string }> = {
  comfortable: { label: 'Comfortable', icon: '✓', box: 'bg-emerald-500/10 ring-emerald-500/40', badge: 'bg-emerald-500 text-slate-950', text: 'text-emerald-300' },
  pushing: { label: 'Pushing It', icon: '!', box: 'bg-amber-500/10 ring-amber-500/40', badge: 'bg-amber-400 text-slate-950', text: 'text-amber-300' },
  risky: { label: 'Over Budget / Risky', icon: '✕', box: 'bg-rose-500/10 ring-rose-500/40', badge: 'bg-rose-500 text-white', text: 'text-rose-300' },
};

export function AffordSection({
  state,
  plan,
  priv,
  setPriv,
  setSettings,
  onSaveWish,
}: {
  state: AppState;
  plan: Plan;
  priv: PrivateState;
  setPriv: (p: Partial<PrivateState>) => void;
  setSettings: (p: Partial<StrategySettings>) => void;
  onSaveWish: (d: WishDraft) => void;
}) {
  const tab = priv.affordTab;
  return (
    <Card id="afford">
      <SectionTitle step="5" title="Can I Afford This?" subtitle="Test a new bill or a one-time buy against your real paychecks before you commit." />
      <div role="tablist" aria-label="Affordability check type" className="mb-4 grid grid-cols-2 gap-2 rounded-2xl bg-slate-950/70 p-1.5 ring-1 ring-slate-800">
        {(
          [
            ['bill', 'New Recurring Bill', 'Car note, insurance, plan…'],
            ['purchase', 'One-Time Purchase', 'Buy now or save up?'],
          ] as const
        ).map(([id, title, sub]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            onClick={() => setPriv({ affordTab: id })}
            className={`rounded-xl px-3 py-2.5 text-left transition ${tab === id ? 'bg-gradient-to-br from-slate-700 to-slate-800 shadow ring-1 ring-slate-600' : 'hover:bg-slate-800/60'}`}
          >
            <div className={`text-sm font-semibold ${tab === id ? 'text-white' : 'text-slate-300'}`}>{title}</div>
            <div className="text-xs text-slate-400">{sub}</div>
          </button>
        ))}
      </div>
      {tab === 'bill' ? (
        <NewBillTab state={state} plan={plan} priv={priv} setPriv={setPriv} setSettings={setSettings} />
      ) : (
        <PurchaseTab plan={plan} priv={priv} setPriv={setPriv} onSaveWish={onSaveWish} />
      )}
    </Card>
  );
}

// ---------------- Sub-tab A ----------------

function NewBillTab({ state, plan, priv, setPriv, setSettings }: { state: AppState; plan: Plan; priv: PrivateState; setPriv: (p: Partial<PrivateState>) => void; setSettings: (p: Partial<StrategySettings>) => void }) {
  const nb = priv.newBill;
  const set = (p: Partial<PrivateState['newBill']>) => setPriv({ newBill: { ...nb, ...p } });
  const a = useMemo(() => analyzeNewBill(state, plan, nb.amount, nb.frequency), [state, plan, nb.amount, nb.frequency]);
  const noun = PERIOD_NOUN[plan.freq];
  const name = nb.name.trim() || 'New payment';
  const v = VERDICT[a.verdict];
  const hasInput = nb.amount > 0;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-[1fr_8rem_9rem]">
        <div className="col-span-2 sm:col-span-1">
        <Field label="Bill / Payment Name">
          <input
            aria-label="Bill or payment name"
            value={nb.name}
            maxLength={60}
            placeholder="e.g. New Car Note"
            onChange={(e) => set({ name: e.target.value })}
            className="w-full rounded-xl border border-slate-700 bg-slate-950/60 px-3 py-2.5 text-base text-white outline-none placeholder:text-slate-600 focus:border-sky-500 focus:ring-1 focus:ring-sky-500"
          />
        </Field>
        </div>
        <MoneyField label="Amount" value={nb.amount} onChange={(x) => set({ amount: x ?? 0 })} />
        <Field label="Frequency">
          <Select ariaLabel="New bill frequency" value={nb.frequency} onChange={(frequency) => set({ frequency })} options={FREQS.map((f) => ({ value: f, label: BILL_FREQ_LABEL[f] }))} />
        </Field>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <FloorField plan={plan} setSettings={setSettings} />
        <div className="rounded-xl bg-slate-950/50 p-3 ring-1 ring-slate-800">
          <div className="text-xs text-slate-400">Weekly Impact</div>
          <div className="text-xl font-bold tabular-nums text-white">{money(a.weekly)}<span className="text-sm font-normal text-slate-400">/wk</span></div>
          <div className="text-[11px] text-slate-500">
            {a.weeklyFourWeekMonth !== null && hasInput ? `${money(a.weeklyFourWeekMonth)}/wk on a 4-week month · ` : ''}
            {money(a.monthly)}/mo{plan.freq !== 'weekly' ? ` · ${money(a.perCheck)}/${noun}` : ''}
          </div>
        </div>
      </div>

      {!hasInput ? (
        <p className="rounded-xl border border-dashed border-slate-700 p-5 text-center text-sm text-slate-500">Enter an amount to see if it fits your paychecks.</p>
      ) : plan.avgNet <= 0 ? (
        <p className="rounded-xl border border-dashed border-slate-700 p-5 text-center text-sm text-slate-500">Add your paycheck in section 1 first.</p>
      ) : (
        <>
          <div className={`rounded-2xl p-4 ring-1 ${v.box}`} role="status">
            <div className="flex flex-wrap items-center gap-2">
              <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-bold ${v.badge}`}>
                <span aria-hidden>{v.icon}</span> {v.label}
              </span>
              <span className="text-sm text-slate-300">
                {name} · {money(a.perCheck)}/{noun}
              </span>
            </div>
            <ul className="mt-2 space-y-1 text-sm text-slate-300">
              {a.reasons.map((r, i) => (
                <li key={i}>• {r}</li>
              ))}
              {a.verdict === 'comfortable' && <li>• Savings and living cash stay healthy, even on your smallest check.</li>}
            </ul>
          </div>

          {a.verdict !== 'comfortable' && (
            <div className="rounded-2xl bg-slate-950/50 p-4 ring-1 ring-slate-800">
              <div className="text-xs font-semibold uppercase tracking-widest text-sky-300">How to make it comfortable</div>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <div className="rounded-xl bg-slate-900 p-3 ring-1 ring-slate-800">
                  <div className="text-xs text-slate-400">Monthly bill reduction needed</div>
                  <div className="text-xl font-bold tabular-nums text-white">{money(a.reductionMonthly)}<span className="text-sm font-normal text-slate-400">/mo</span></div>
                </div>
                <div className="rounded-xl bg-slate-900 p-3 ring-1 ring-slate-800">
                  <div className="text-xs text-slate-400">Weekly trim needed</div>
                  <div className="text-xl font-bold tabular-nums text-white">{money(a.reductionWeekly)}<span className="text-sm font-normal text-slate-400">/wk</span></div>
                </div>
              </div>
              <p className="mt-2 text-sm text-slate-400">
                {a.maxComfortPerCheck > 0.005 ? (
                  <>
                    Keep {name.toLowerCase() === 'new payment' ? 'this payment' : name} at or under <strong className="text-white">{money(a.maxComfortMonthly)}/mo</strong> ({money(a.maxComfortPerCheck)}/{noun}) — or cut that much from existing bills — to land in the
                    Comfortable zone{a.rows.length > 1 ? ` on your ${checkName(a.worst.label)}` : ''}.
                  </>
                ) : (
                  <>Your current bills already leave no comfortable room on {a.rows.length > 1 ? `your ${checkName(a.worst.label)}` : 'your checks'}. Trim existing bills or raise income before adding this one.</>
                )}
              </p>
            </div>
          )}

          <div>
            <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">New adjusted split {plan.freq === 'weekly' ? '(per week)' : `(per ${noun} check)`}</div>
            <div className={`grid gap-2 ${a.rows.length > 1 ? 'sm:grid-cols-2' : ''}`}>
              {a.rows.map((r) => (
                <SplitCompare key={r.key} row={r} newPer={a.perCheck} name={name} multi={a.rows.length > 1} />
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function SplitCompare({ row, newPer, name, multi }: { row: CheckImpact; newPer: number; name: string; multi: boolean }) {
  const v = VERDICT[row.verdict];
  const lines: { label: string; before: number; after: number; tone: string; sub?: string }[] = [
    { label: 'Bills + new', before: row.before.bills, after: row.after.bills, tone: 'bg-amber-500', sub: `incl. ${money(Math.min(newPer, row.after.bills))} ${name}` },
    { label: 'Savings', before: row.before.savings + row.before.buffer, after: row.after.savings + row.after.buffer, tone: 'bg-emerald-500' },
    { label: 'Living cash', before: row.before.spend, after: row.after.spend, tone: 'bg-sky-500' },
  ];
  return (
    <div className="rounded-xl bg-slate-950/50 p-3 ring-1 ring-slate-800">
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="truncate text-sm font-medium text-white">{multi ? row.label : 'Each check'} · {money(row.net)}</span>
        <span className={`shrink-0 text-xs font-semibold ${v.text}`}>
          {v.icon} {Number.isFinite(row.usage) ? pct(Math.min(row.usage, 9.99)) : '—'} used
        </span>
      </div>
      <table className="w-full text-sm">
        <thead>
          <tr className="text-[11px] uppercase tracking-wide text-slate-500">
            <th className="pb-1 text-left font-medium" />
            <th className="pb-1 text-right font-medium">Now</th>
            <th className="pb-1 text-right font-medium">With it</th>
          </tr>
        </thead>
        <tbody>
          {lines.map((l) => {
            const d = l.after - l.before;
            return (
              <tr key={l.label}>
                <td className="py-0.5 text-slate-300">
                  <span className="flex items-center gap-1.5">
                    <span aria-hidden className={`h-2 w-2 shrink-0 rounded-full ${l.tone}`} />
                    {l.label}
                  </span>
                </td>
                <td className="py-0.5 text-right tabular-nums text-slate-400">{money(l.before)}</td>
                <td className="py-0.5 text-right tabular-nums text-white">
                  {money(l.after)}
                  {Math.abs(d) > 0.005 && <span className={`ml-1 text-[11px] ${d > 0 ? 'text-amber-300' : 'text-rose-300'}`}>{d > 0 ? '+' : '−'}{money(Math.abs(d))}</span>}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {row.after.shortfall > 0.005 && <p className="mt-2 text-xs text-rose-300">Short {money(row.after.shortfall)} on this check.</p>}
    </div>
  );
}

// ---------------- Sub-tab B ----------------

export interface WishDraft {
  name: string;
  price: number;
  saved: number;
  targetDate: string | null;
}

function PurchaseTab({ plan, priv, setPriv, onSaveWish }: { plan: Plan; priv: PrivateState; setPriv: (p: Partial<PrivateState>) => void; onSaveWish: (d: WishDraft) => void }) {
  const pu = priv.purchase;
  const set = (p: Partial<PrivateState['purchase']>) => setPriv({ purchase: { ...pu, ...p } });
  const hide = priv.hideBalance;
  const fresh = priv.fundingMode === 'fresh';
  const defCushion = defaultCushion(plan);
  const cushion = pu.cushion ?? defCushion;
  // Save Fresh measures progress from what's set aside for this item only (main savings untouched).
  const r = fresh
    ? analyzePurchase({ balance: pu.alreadySaved, price: pu.price, cushion: 0, plan, savePct: priv.savePct })
    : analyzePurchase({ balance: priv.savingsBalance, price: pu.price, cushion, plan, savePct: priv.savePct });
  const remaining = r.needed;
  const goal = useMemo(
    () => (pu.targetDate && remaining > 0 ? planGoal({ plan, remaining, target: fromISO(pu.targetDate) }) : null),
    [plan, remaining, pu.targetDate],
  );
  // requiredPerPaycheck = remaining ÷ paydays until the target date (or the safe weekly pace without one).
  const perPaycheck = goal ? (goal.count > 0 ? remaining / goal.count : remaining) : r.weeks !== null ? r.safeWeekly * WEEKS_PER_PERIOD[plan.freq] : 0;
  const item = pu.name.trim() || 'this item';
  const inWishlist = priv.wishlist.some((w) => w.name.trim().toLowerCase() === pu.name.trim().toLowerCase() && Math.abs(w.price - pu.price) < 0.01);

  return (
    <div className="space-y-4">
      <FundingToggle value={priv.fundingMode} onChange={(fundingMode) => setPriv({ fundingMode })} />
      {!fresh && <PrivateBalanceField value={priv.savingsBalance} onChange={(savingsBalance) => setPriv({ savingsBalance })} hidden={hide} onToggle={() => setPriv({ hideBalance: !hide })} />}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-[1fr_8rem_10rem]">
        <div className="col-span-2 sm:col-span-1">
          <Field label="Item Name">
            <input
              aria-label="Item name"
              value={pu.name}
              maxLength={60}
              placeholder="e.g. New laptop"
              onChange={(e) => set({ name: e.target.value })}
              className="w-full rounded-xl border border-slate-700 bg-slate-950/60 px-3 py-2.5 text-base text-white outline-none placeholder:text-slate-600 focus:border-sky-500 focus:ring-1 focus:ring-sky-500"
            />
          </Field>
        </div>
        <MoneyField label="Item Price" value={pu.price} onChange={(x) => set({ price: x ?? 0 })} />
        {fresh ? (
          <MoneyField label="Already Set Aside for This Item" value={pu.alreadySaved} onChange={(x) => set({ alreadySaved: Math.max(0, x ?? 0) })} hint="Optional · separate from your main savings" />
        ) : (
          <Field label="Safety Cushion to Keep" hint={pu.cushion === null ? `Default: 1 week of bills` : <button type="button" className="text-sky-300 hover:underline" onClick={() => set({ cushion: null })}>Reset to 1 week of bills ({money(defCushion, true)})</button>}>
            <NumberInput ariaLabel="Minimum safety cushion" prefix="$" nullable placeholder={defCushion.toFixed(0)} value={pu.cushion} onChange={(x) => set({ cushion: x })} />
          </Field>
        )}
      </div>

      {r.status === 'empty' ? (
        <p className="rounded-xl border border-dashed border-slate-700 p-5 text-center text-sm text-slate-500">Enter an item price to check it.</p>
      ) : (
        <>
          {fresh && (
            <div role="status" className={`rounded-2xl p-4 ring-1 ${remaining <= 0 ? 'bg-emerald-500/10 ring-emerald-500/40' : 'bg-slate-950/50 ring-slate-800'}`}>
              {remaining <= 0 ? (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500 px-3 py-1 text-sm font-bold text-slate-950">✓ Fully funded — buy it!</span>
              ) : (
                <>
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-slate-300">
                      Saving fresh for {item} — your main savings stays untouched.
                    </span>
                  </div>
                  <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-slate-800">
                    <div className="h-full rounded-full bg-emerald-500" style={{ width: `${r.pctFunded * 100}%` }} />
                  </div>
                  <div className="mt-1 flex justify-between text-xs text-slate-400">
                    <span>{money(pu.alreadySaved)} set aside · {Math.round(r.pctFunded * 100)}%</span>
                    <span>
                      Still needed: <strong className="text-white">{money(remaining)}</strong>
                    </span>
                  </div>
                </>
              )}
            </div>
          )}
          {!fresh && r.status === 'buyNow' && (
            <div role="status" className="rounded-2xl bg-emerald-500/10 p-4 ring-1 ring-emerald-500/40">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500 px-3 py-1 text-sm font-bold text-slate-950">✓ Affordable now</span>
              <p className="mt-2 text-sm text-slate-300">
                You can buy {item} outright and still keep your {money(cushion, true)} safety cushion. Savings after:{' '}
                <strong className="text-white">{masked(hide, r.balanceAfter)}</strong> ({masked(hide, r.available - pu.price)} above the cushion).
              </p>
            </div>
          )}
          {!fresh && r.status === 'dipsCushion' && (
            <div role="status" className="rounded-2xl bg-amber-500/10 p-4 ring-1 ring-amber-500/40">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-400 px-3 py-1 text-sm font-bold text-slate-950">! Possible, but drains your buffer</span>
              <p className="mt-2 text-sm text-slate-300">
                You have enough cash, but buying {item} now digs <strong className="text-white">{masked(hide, r.cushionDip)}</strong> into your {money(cushion, true)} safety cushion (leaving{' '}
                {masked(hide, r.balanceAfter)}). One surprise bill and you're short. Saving the difference first keeps you stress-free:
              </p>
            </div>
          )}
          {!fresh && r.status === 'notYet' && (
            <div role="status" className="rounded-2xl bg-rose-500/10 p-4 ring-1 ring-rose-500/40">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-500 px-3 py-1 text-sm font-bold text-white">✕ Not yet</span>
              <p className="mt-2 text-sm text-slate-300">
                Amount still needed for {item}: <strong className="text-white">{masked(hide, r.needed)}</strong> — only savings above your {money(cushion, true)} cushion count toward it.
              </p>
            </div>
          )}

          {remaining > 0 && (
            <>
              <TargetDatePicker plan={plan} value={pu.targetDate} onChange={(targetDate) => set({ targetDate })} />
              {goal ? (
                <GoalPanel g={goal} plan={plan} onPickDate={(targetDate) => set({ targetDate })} />
              ) : (
                <SavePlan hide={hide && !fresh} plan={plan} priv={priv} setPriv={setPriv} needed={r.needed} safeWeekly={r.safeWeekly} weeklySavings={r.weeklySavings} weeks={r.weeks} target={r.targetDate} />
              )}
              {perPaycheck > 0.005 && (
                <GoalSplitPanel
                  plan={plan}
                  perPaycheck={perPaycheck}
                  savePct={pu.goalSavePct}
                  onChange={(goalSavePct) => set({ goalSavePct })}
                  source={goal ? `${money(remaining)} ÷ ${goal.count} payday${goal.count === 1 ? '' : 's'} until your target date` : 'your safe weekly save pace — pick a target date to set it exactly'}
                />
              )}
            </>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={inWishlist}
              onClick={() => onSaveWish({ name: pu.name.trim() || 'Wishlist item', price: pu.price, saved: fresh ? pu.alreadySaved : 0, targetDate: pu.targetDate })}
              className="min-h-[44px] rounded-xl bg-violet-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-violet-400 disabled:cursor-default disabled:bg-slate-800 disabled:text-slate-400"
            >
              {inWishlist ? '✓ In your wishlist' : '♡ Save to My Wishlist'}
            </button>
            <span className="text-xs text-slate-500">Saved privately on this device{pu.targetDate ? ' with your target date' : ''}.</span>
          </div>
        </>
      )}
    </div>
  );
}

function SavePlan({
  hide,
  plan,
  priv,
  setPriv,
  needed,
  safeWeekly,
  weeklySavings,
  weeks,
  target,
}: {
  hide: boolean;
  plan: Plan;
  priv: PrivateState;
  setPriv: (p: Partial<PrivateState>) => void;
  needed: number;
  safeWeekly: number;
  weeklySavings: number;
  weeks: number | null;
  target: Date | null;
}) {
  return (
    <div className="rounded-2xl bg-slate-950/50 p-4 ring-1 ring-slate-800">
      <div className="text-xs font-semibold uppercase tracking-widest text-emerald-300">Safe weekly save plan</div>
      {weeklySavings <= 0.005 ? (
        <p className="mt-2 text-sm text-slate-400">Your current savings rule puts $0 into savings each week, so there's nothing to set aside yet. Pick a savings plan in section 3 (or lower bills) to build a timeline.</p>
      ) : (
        <>
          <div className="mt-3">
            <div className="mb-2 flex justify-between text-sm">
              <span className="text-slate-300">
                Use <strong className="text-white">{priv.savePct}%</strong> of your {money(weeklySavings)}/wk savings
              </span>
              <span className="tabular-nums text-emerald-300">{money(safeWeekly)}/wk</span>
            </div>
            <Slider ariaLabel="Share of weekly savings toward this purchase" min={10} max={100} step={5} value={priv.savePct} onChange={(savePct) => setPriv({ savePct })} />
            <p className="mt-1 text-[11px] text-slate-500">The other {100 - priv.savePct}% keeps building your general savings.</p>
          </div>
          <div className="mt-3 grid grid-cols-3 gap-2 text-center">
            <Tile label="Still needed" value={masked(hide, needed, true)} />
            <Tile label="Weeks" value={weeks === null ? '—' : String(weeks)} />
            <Tile label="Target payday" value={target ? fmtDay(target) : '—'} />
          </div>
          <p className="mt-2 text-[11px] text-slate-500">
            {plan.schedule
              ? 'Target is a real payday from your Pay Calendar.'
              : `Target assumes today is a payday (${plan.freq === 'semimonthly' ? 'paid the 1st & 15th' : plan.freq === 'monthly' ? 'paid the 1st' : `${plan.freq} pay`}) — set your next payday in the Pay Calendar for exact dates.`}
          </p>
        </>
      )}
    </div>
  );
}

function Tile({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-slate-900 p-2.5 ring-1 ring-slate-800">
      <div className="text-[11px] text-slate-400">{label}</div>
      <div className="text-base font-bold tabular-nums text-white">{value}</div>
    </div>
  );
}
