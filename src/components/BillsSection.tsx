import { useState } from 'react';
import type { Bill, BillFrequency } from '../lib/types';
import { BILL_FREQ_LABEL, billPerPaycheck, conversionLabel, PAY_FREQ_LABEL, PERIOD_NOUN } from '../lib/frequency';
import { money, type Plan } from '../lib/plan';
import { uid } from '../lib/storage';
import { Badge, Card, MoneyField, NumberInput, SectionTitle, Select } from './ui';

const QUICK: { name: string; freq: BillFrequency }[] = [
  { name: 'Rent / Mortgage', freq: 'monthly' },
  { name: 'Car Payment', freq: 'monthly' },
  { name: 'Auto Insurance', freq: 'monthly' },
  { name: 'Phone', freq: 'monthly' },
  { name: 'Utilities', freq: 'monthly' },
  { name: 'Internet', freq: 'monthly' },
  { name: 'Subscriptions', freq: 'monthly' },
];

const FREQS: BillFrequency[] = ['weekly', 'biweekly', 'semimonthly', 'monthly', 'yearly'];

export function BillsSection({
  bills,
  setBills,
  cushion,
  setCushion,
  plan,
}: {
  bills: Bill[];
  setBills: (b: Bill[]) => void;
  cushion: number | null;
  setCushion: (c: number | null) => void;
  plan: Plan;
}) {
  const [name, setName] = useState('');
  const [amount, setAmount] = useState<number | null>(null);
  const [freq, setFreq] = useState<BillFrequency>('monthly');

  const add = (n: string, a: number, f: BillFrequency) => setBills([...bills, { id: uid(), name: n, amount: a, frequency: f }]);
  const update = (id: string, p: Partial<Bill>) => setBills(bills.map((b) => (b.id === id ? { ...b, ...p } : b)));
  const remove = (id: string) => setBills(bills.filter((b) => b.id !== id));

  const submit = () => {
    if (!name.trim() && !amount) return;
    add(name.trim() || 'Bill', amount ?? 0, freq);
    setName('');
    setAmount(null);
  };

  const noun = PERIOD_NOUN[plan.freq];
  const suggestions = [5, 10, 25, 50].map((step) => Math.ceil((plan.billsExact + 0.01) / step) * step).filter((v, i, a) => a.indexOf(v) === i && v > plan.billsExact);

  return (
    <Card id="bills">
      <SectionTitle step="2" title="Bills & Set-Aside" subtitle={`Mixed frequencies are normalized to your ${PAY_FREQ_LABEL[plan.freq].toLowerCase()} paycheck.`} />

      <div className="mb-3 flex flex-wrap gap-1.5">
        {QUICK.map((q) => (
          <button
            key={q.name}
            type="button"
            onClick={() => add(q.name, 0, q.freq)}
            className="rounded-full border border-amber-500/30 bg-amber-500/5 px-3 py-1.5 text-xs font-medium text-amber-200 transition hover:bg-amber-500/15"
          >
            + {q.name}
          </button>
        ))}
      </div>

      <form
        className="mb-4 grid grid-cols-[1fr_7rem] gap-2 sm:grid-cols-[1fr_8rem_9rem_auto]"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <input
          aria-label="Bill name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Bill name (e.g. Gym)"
          className="col-span-2 rounded-xl border border-slate-700 bg-slate-950/60 px-3 py-2.5 text-base text-white outline-none placeholder:text-slate-600 focus:border-sky-500 focus:ring-1 focus:ring-sky-500 sm:col-span-1"
        />
        <NumberInput ariaLabel="Bill amount" prefix="$" value={amount} nullable onChange={setAmount} />
        <Select ariaLabel="Bill frequency" value={freq} onChange={setFreq} options={FREQS.map((f) => ({ value: f, label: BILL_FREQ_LABEL[f] }))} />
        <button type="submit" className="col-span-2 rounded-xl bg-amber-500 px-4 py-2.5 text-sm font-semibold text-slate-950 hover:bg-amber-400 sm:col-span-1">
          Add Bill
        </button>
      </form>

      {bills.length === 0 ? (
        <p className="rounded-xl border border-dashed border-slate-700 p-6 text-center text-sm text-slate-500">No bills yet — tap a chip above or add your own.</p>
      ) : (
        <ul className="divide-y divide-slate-800 overflow-hidden rounded-xl ring-1 ring-slate-800">
          {bills.map((b) => {
            const per = billPerPaycheck(b.amount, b.frequency, plan.freq);
            return (
              <li key={b.id} className="grid grid-cols-[1fr_auto] items-center gap-2 bg-slate-950/30 p-2.5 sm:grid-cols-[1fr_7rem_8.5rem_7rem_auto]">
                <input
                  aria-label="Bill name"
                  value={b.name}
                  onChange={(e) => update(b.id, { name: e.target.value })}
                  className="min-w-0 rounded-lg bg-transparent px-2 py-1.5 text-base font-medium text-white outline-none focus:bg-slate-900 focus:ring-1 focus:ring-slate-700"
                />
                <button type="button" aria-label={`Remove ${b.name}`} onClick={() => remove(b.id)} className="flex h-11 w-11 items-center justify-center rounded-lg text-slate-500 hover:bg-rose-500/10 hover:text-rose-300 sm:order-last">
                  ✕
                </button>
                <NumberInput ariaLabel={`${b.name} amount`} prefix="$" value={b.amount} onChange={(v) => update(b.id, { amount: v ?? 0 })} className="!rounded-lg" />
                <Select ariaLabel={`${b.name} frequency`} value={b.frequency} onChange={(frequency) => update(b.id, { frequency })} options={FREQS.map((f) => ({ value: f, label: BILL_FREQ_LABEL[f] }))} className="!rounded-lg !py-2" />
                <div className="col-span-2 text-right text-sm tabular-nums sm:col-span-1">
                  <span className="font-semibold text-amber-300">{money(per)}</span>
                  <span className="text-xs text-slate-500">/{noun}</span>
                  <div className="text-[11px] text-slate-500">{conversionLabel(b.frequency, plan.freq)}</div>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <div className="mt-4 space-y-3 rounded-2xl bg-amber-500/[0.06] p-4 ring-1 ring-amber-500/20">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <div className="text-xs text-slate-400">Total Monthly Equivalent</div>
            <div className="text-lg font-semibold tabular-nums text-white">{money(plan.billsMonthly)}</div>
          </div>
          <div>
            <div className="text-xs text-slate-400">Exact Set-Aside / Paycheck</div>
            <div className="text-2xl font-bold tabular-nums text-amber-300">{money(plan.billsExact)}</div>
          </div>
        </div>
        <MoneyField
          label="Rounded / Cushion Set-Aside Override"
          nullable
          placeholder={plan.billsExact > 0 ? `e.g. ${Math.ceil(plan.billsExact / 25) * 25}` : 'Optional'}
          value={cushion}
          onChange={setCushion}
          hint="Round up to build an automatic buffer in your bills account."
        />
        {suggestions.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {suggestions.map((v) => (
              <button key={v} type="button" onClick={() => setCushion(v)} className="rounded-full bg-slate-800 px-2.5 py-1 text-xs text-slate-300 hover:bg-slate-700">
                Round to {money(v, true)}
              </button>
            ))}
            {cushion !== null && (
              <button type="button" onClick={() => setCushion(null)} className="rounded-full px-2.5 py-1 text-xs text-slate-400 hover:text-white">
                Use exact
              </button>
            )}
          </div>
        )}
        {cushion !== null && cushion > 0 && (
          plan.cushionPerCheck >= 0 ? (
            <Badge tone="savings">
              ✓ Builds +{money(plan.cushionMonthly)}/mo ({money(plan.cushionYearly, true)}/yr) automatic bill buffer.
            </Badge>
          ) : (
            <Badge tone="buffer">⚠ Override is {money(-plan.cushionPerCheck)} below your exact bills — you'll fall behind.</Badge>
          )
        )}
      </div>
    </Card>
  );
}
