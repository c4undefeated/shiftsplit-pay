import { useId } from 'react';
import type { StrategySettings } from '../lib/types';
import { money, type Plan } from '../lib/plan';
import { Field, NumberInput } from './ui';

/** Minimum Weekly Living Floor with an Auto / Custom pill and Reset to Auto. */
export function FloorField({ plan, setSettings }: { plan: Plan; setSettings: (p: Partial<StrategySettings>) => void }) {
  const id = useId();
  const f = plan.floor;
  const auto = f.mode === 'auto';
  return (
    <Field
      label="Minimum Weekly Living Floor"
      htmlFor={id}
      hint={
        auto ? (
          <>
            Auto: 35% of the {money(Math.max(0, f.shortLeftoverWeekly))}/wk left after bills on your smallest check (min $50, max 75%)
            {f.foodGuard && <> · reduced 40% because food/gas is already one of your bills</>}. Protected in every savings plan.
          </>
        ) : (
          <>
            Your own amount. Auto would be {money(f.auto, true)}/wk.{' '}
            <button type="button" onClick={() => setSettings({ floorMode: 'auto' })} className="font-semibold text-sky-300 hover:underline">
              Reset to Auto
            </button>
          </>
        )
      }
    >
      <NumberInput
        id={id}
        prefix="$"
        value={Math.round(f.active * 100) / 100}
        onChange={(v) => setSettings({ floorMode: 'custom', floorWeekly: Math.max(0, v ?? 0) })}
        suffix={
          <span className="flex items-center gap-1.5">
            <span className="text-slate-500">/wk</span>
            <span
              className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ring-1 ${
                auto ? 'bg-emerald-500/15 text-emerald-300 ring-emerald-500/30' : 'bg-amber-500/15 text-amber-300 ring-amber-500/30'
              }`}
            >
              {auto ? 'Auto' : 'Custom'}
            </span>
          </span>
        }
      />
    </Field>
  );
}
