import { useEffect, useId, useRef, useState, type ReactNode } from 'react';

export function Card({ children, className = '', id }: { children: ReactNode; className?: string; id?: string }) {
  return (
    <section id={id} className={`rounded-2xl border border-slate-800 bg-slate-900/70 p-4 shadow-xl shadow-black/20 sm:p-5 ${className}`}>
      {children}
    </section>
  );
}

export function SectionTitle({ step, title, subtitle, right }: { step?: string; title: string; subtitle?: string; right?: ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
      <div>
        <h2 className="flex items-center gap-2 text-lg font-semibold text-white">
          {step && <span className="flex h-6 w-6 items-center justify-center rounded-full bg-slate-800 text-xs font-bold text-slate-300">{step}</span>}
          {title}
        </h2>
        {subtitle && <p className="mt-0.5 text-sm text-slate-400">{subtitle}</p>}
      </div>
      {right}
    </div>
  );
}

/**
 * Numeric input that keeps the raw string while typing (so "", "12." etc. work)
 * and reports a parsed number (or null when empty).
 */
export function NumberInput({
  value,
  onChange,
  prefix,
  suffix,
  placeholder = '0',
  step = 'any',
  min = 0,
  className = '',
  ariaLabel,
  id,
  nullable = false,
}: {
  value: number | null;
  onChange: (v: number | null) => void;
  prefix?: string;
  suffix?: ReactNode;
  placeholder?: string;
  step?: number | 'any';
  min?: number;
  className?: string;
  ariaLabel?: string;
  id?: string;
  nullable?: boolean;
}) {
  const toStr = (v: number | null) => (v === null || v === 0 ? '' : String(v));
  const [raw, setRaw] = useState(toStr(value));
  const focused = useRef(false);

  useEffect(() => {
    if (!focused.current) setRaw(toStr(value));
  }, [value]);

  return (
    <div className={`flex items-center rounded-xl border border-slate-700 bg-slate-950/60 focus-within:border-sky-500 focus-within:ring-1 focus-within:ring-sky-500 ${className}`}>
      {prefix && <span className="pl-3 text-sm text-slate-500">{prefix}</span>}
      <input
        id={id}
        aria-label={ariaLabel}
        inputMode="decimal"
        type="number"
        step={step}
        min={min}
        placeholder={placeholder}
        value={raw}
        onFocus={(e) => {
          focused.current = true;
          e.currentTarget.select();
        }}
        onBlur={() => {
          focused.current = false;
          setRaw(toStr(value));
        }}
        onChange={(e) => {
          const s = e.target.value;
          setRaw(s);
          if (s.trim() === '') onChange(nullable ? null : 0);
          else {
            const n = parseFloat(s);
            if (Number.isFinite(n)) onChange(n);
          }
        }}
        className="w-full min-w-0 bg-transparent px-3 py-2.5 text-base text-white tabular-nums outline-none placeholder:text-slate-600 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
      />
      {suffix && <span className="pr-3 text-sm text-slate-500">{suffix}</span>}
    </div>
  );
}

export function Field({ label, hint, children, htmlFor }: { label: string; hint?: ReactNode; children: ReactNode; htmlFor?: string }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={htmlFor} className="text-xs font-medium uppercase tracking-wide text-slate-400">
        {label}
      </label>
      {children}
      {hint && <p className="text-xs text-slate-500">{hint}</p>}
    </div>
  );
}

export function MoneyField(props: {
  label: string;
  value: number | null;
  onChange: (v: number | null) => void;
  hint?: ReactNode;
  prefix?: string;
  suffix?: string;
  nullable?: boolean;
  placeholder?: string;
  step?: number | 'any';
}) {
  const id = useId();
  return (
    <Field label={props.label} hint={props.hint} htmlFor={id}>
      <NumberInput
        id={id}
        value={props.value}
        onChange={props.onChange}
        prefix={props.prefix ?? (props.suffix ? undefined : '$')}
        suffix={props.suffix}
        nullable={props.nullable}
        placeholder={props.placeholder}
        step={props.step}
      />
    </Field>
  );
}

export function Select<T extends string>({
  value,
  onChange,
  options,
  ariaLabel,
  id,
  className = '',
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: string }[];
  ariaLabel?: string;
  id?: string;
  className?: string;
}) {
  return (
    <select
      id={id}
      aria-label={ariaLabel}
      value={value}
      onChange={(e) => onChange(e.target.value as T)}
      className={`w-full rounded-xl border border-slate-700 bg-slate-950/60 px-3 py-2.5 text-base text-white outline-none focus:border-sky-500 focus:ring-1 focus:ring-sky-500 ${className}`}
    >
      {options.map((o) => (
        <option key={o.value} value={o.value} className="bg-slate-900">
          {o.label}
        </option>
      ))}
    </select>
  );
}

export function Segmented<T extends string>({
  value,
  onChange,
  options,
  ariaLabel,
  size = 'md',
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: ReactNode }[];
  ariaLabel?: string;
  size?: 'sm' | 'md';
}) {
  return (
    <div role="radiogroup" aria-label={ariaLabel} className="flex flex-wrap gap-1 rounded-xl bg-slate-950/70 p-1 ring-1 ring-slate-800">
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(o.value)}
            className={`min-h-[44px] flex-1 whitespace-nowrap rounded-lg sm:min-h-[36px] font-medium transition ${size === 'sm' ? 'px-2 py-1.5 text-xs' : 'px-3 py-2 text-sm'} ${
              active ? 'bg-slate-700 text-white shadow' : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'
            }`}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

export function Stat({ label, value, tone = 'default', sub }: { label: string; value: string; tone?: Tone; sub?: string }) {
  return (
    <div className="rounded-xl bg-slate-950/50 p-3 ring-1 ring-slate-800">
      <div className="flex items-center gap-1.5 text-xs text-slate-400">
        {tone !== 'default' && <Dot tone={tone} />}
        {label}
      </div>
      <div className="mt-1 text-lg font-semibold tabular-nums text-white">{value}</div>
      {sub && <div className="text-xs text-slate-500">{sub}</div>}
    </div>
  );
}

export type Tone = 'bills' | 'savings' | 'spend' | 'tax' | 'buffer' | 'muted' | 'default';

export const TONE_HEX: Record<Exclude<Tone, 'default'>, string> = {
  bills: '#f59e0b',
  savings: '#10b981',
  spend: '#0ea5e9',
  tax: '#8b5cf6',
  buffer: '#f43f5e',
  muted: '#475569',
};

export const TONE_TEXT: Record<Exclude<Tone, 'default'>, string> = {
  bills: 'text-amber-400',
  savings: 'text-emerald-400',
  spend: 'text-sky-400',
  tax: 'text-violet-400',
  buffer: 'text-rose-400',
  muted: 'text-slate-400',
};

export function Dot({ tone }: { tone: Exclude<Tone, 'default'> }) {
  return <span aria-hidden className="inline-block h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: TONE_HEX[tone] }} />;
}

export function Badge({ children, tone = 'muted' }: { children: ReactNode; tone?: Exclude<Tone, 'default'> }) {
  const cls: Record<Exclude<Tone, 'default'>, string> = {
    bills: 'bg-amber-500/10 text-amber-300 ring-amber-500/30',
    savings: 'bg-emerald-500/10 text-emerald-300 ring-emerald-500/30',
    spend: 'bg-sky-500/10 text-sky-300 ring-sky-500/30',
    tax: 'bg-violet-500/10 text-violet-300 ring-violet-500/30',
    buffer: 'bg-rose-500/10 text-rose-300 ring-rose-500/30',
    muted: 'bg-slate-800 text-slate-300 ring-slate-700',
  };
  return <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium ring-1 ${cls[tone]}`}>{children}</span>;
}

export function Alert({ children, tone = 'bills' }: { children: ReactNode; tone?: 'bills' | 'buffer' | 'spend' }) {
  const cls = {
    bills: 'border-amber-500/30 bg-amber-500/10 text-amber-200',
    buffer: 'border-rose-500/30 bg-rose-500/10 text-rose-200',
    spend: 'border-sky-500/30 bg-sky-500/10 text-sky-200',
  }[tone];
  return (
    <div role="status" className={`flex gap-2 rounded-xl border px-3 py-2 text-sm ${cls}`}>
      <span aria-hidden>{tone === 'spend' ? 'ℹ' : '⚠'}</span>
      <span>{children}</span>
    </div>
  );
}

export function Button({
  children,
  onClick,
  variant = 'ghost',
  className = '',
  title,
  type = 'button',
}: {
  children: ReactNode;
  onClick?: () => void;
  variant?: 'primary' | 'ghost' | 'danger' | 'subtle';
  className?: string;
  title?: string;
  type?: 'button' | 'submit';
}) {
  const v = {
    primary: 'bg-emerald-500 text-slate-950 hover:bg-emerald-400 font-semibold',
    ghost: 'bg-slate-800/80 text-slate-200 hover:bg-slate-700 ring-1 ring-slate-700',
    subtle: 'text-slate-300 hover:bg-slate-800',
    danger: 'bg-rose-500/10 text-rose-300 ring-1 ring-rose-500/30 hover:bg-rose-500/20',
  }[variant];
  return (
    <button type={type} title={title} onClick={onClick} className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 whitespace-nowrap rounded-xl sm:min-h-[38px] px-2.5 py-2 text-[13px] transition sm:px-3 sm:text-sm ${v} ${className}`}>
      {children}
    </button>
  );
}

export function Slider({ value, onChange, min = 0, max = 100, step = 5, ariaLabel }: { value: number; onChange: (v: number) => void; min?: number; max?: number; step?: number; ariaLabel?: string }) {
  return (
    <input
      type="range"
      aria-label={ariaLabel}
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
      className="h-2 w-full cursor-pointer appearance-none rounded-full bg-slate-800 accent-emerald-500"
    />
  );
}
