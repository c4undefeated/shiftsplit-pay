import { useId } from 'react';
import { money } from '../lib/plan';
import { Field, NumberInput } from './ui';

export const MASK = '$••••';

/** Show a money value, or a mask while the privacy eye is closed. */
export const masked = (hidden: boolean, n: number, whole = false) => (hidden ? MASK : money(n, whole));

export function PrivateBalanceField({
  value,
  onChange,
  hidden,
  onToggle,
}: {
  value: number;
  onChange: (v: number) => void;
  hidden: boolean;
  onToggle: () => void;
}) {
  const id = useId();
  return (
    <Field
      label="Current Saved Cash"
      htmlFor={id}
      hint={
        <span className="inline-flex items-center gap-1">
          <LockIcon /> Stays on this device only — never in sync links or exports.
        </span>
      }
    >
      <div className="flex gap-1.5">
        {hidden ? (
          <button
            type="button"
            id={id}
            onClick={onToggle}
            className="flex flex-1 items-center rounded-xl border border-slate-700 bg-slate-950/60 px-3 py-2.5 text-left text-base tracking-widest text-slate-300"
            aria-label="Savings balance hidden. Tap to show."
          >
            {MASK}
          </button>
        ) : (
          <NumberInput id={id} className="flex-1" prefix="$" value={value} onChange={(v) => onChange(v ?? 0)} />
        )}
        <EyeToggle hidden={hidden} onToggle={onToggle} />
      </div>
    </Field>
  );
}

export function EyeToggle({ hidden, onToggle, small }: { hidden: boolean; onToggle: () => void; small?: boolean }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={hidden}
      aria-label={hidden ? 'Show savings balance' : 'Hide savings balance'}
      title={hidden ? 'Show balance' : 'Hide balance'}
      className={`flex shrink-0 items-center justify-center rounded-xl bg-slate-800 text-slate-200 ring-1 ring-slate-700 hover:bg-slate-700 ${small ? 'h-11 w-11' : 'min-h-[44px] w-11'}`}
    >
      {hidden ? (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" />
          <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" />
          <path d="M14.12 14.12a3 3 0 1 1-4.24-4.24" />
          <line x1="1" y1="1" x2="23" y2="23" />
        </svg>
      ) : (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
          <circle cx="12" cy="12" r="3" />
        </svg>
      )}
    </button>
  );
}

export function LockIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <rect x="3" y="11" width="18" height="11" rx="2" />
      <path d="M7 11V7a5 5 0 0 1 10 0v4" />
    </svg>
  );
}
