import { useEffect, useState, type ReactNode } from 'react';
import { money, type Plan } from '../lib/plan';

const TABS: { id: string; label: string; icon: ReactNode }[] = [
  { id: 'income', label: 'Paycheck', icon: <Icon d="M3 7h18v10H3zM7 12h.01M17 12h.01M12 14.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z" /> },
  { id: 'bills', label: 'Bills', icon: <Icon d="M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6" /> },
  { id: 'savings', label: 'Savings Plan', icon: <Icon d="M19 9a7 7 0 1 0-12.9 3.8L4 17h4l1.2 2h5.6L16 17h1.5a2.5 2.5 0 0 0 0-5M15 8h.01" /> },
  { id: 'afford', label: 'Can I Afford?', icon: <Icon d="M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3M12 17h.01" /> },
  { id: 'wishlist', label: 'Wishlist', icon: <Icon d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21.2l8.8-8.8a5.5 5.5 0 0 0 0-7.8z" /> },
];

function Icon({ d }: { d: string }) {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={d} />
    </svg>
  );
}

export const scrollToSection = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });

/** Tracks which section is under the upper part of the viewport. */
function useActiveSection(ids: string[]) {
  const [active, setActive] = useState(ids[0]);
  useEffect(() => {
    let raf = 0;
    const update = () => {
      raf = 0;
      const line = window.innerHeight * 0.35;
      let current = ids[0];
      for (const id of ids) {
        const el = document.getElementById(id);
        if (el && el.getBoundingClientRect().top <= line) current = id;
      }
      // At the very bottom, highlight the last tab.
      if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4) current = ids[ids.length - 1];
      setActive(current);
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [ids]);
  return [active, setActive] as const;
}

const IDS = TABS.map((t) => t.id);

/** Sticky payday pill + native-style bottom tab bar (phones/tablets only). */
export function MobileNav({ plan }: { plan: Plan }) {
  const [active, setActive] = useActiveSection(IDS);
  const a = plan.currentAlloc;
  return (
    <div className="fixed inset-x-0 bottom-0 z-40 lg:hidden">
      <div className="px-3 pb-2">
        <button
          type="button"
          onClick={() => scrollToSection('payday')}
          aria-label={`This payday: bills ${money(a.bills, true)}, save ${money(a.savings + a.buffer, true)}, live ${money(a.spend, true)}. Show payday plan.`}
          className="mx-auto flex min-h-[44px] w-full max-w-md items-center gap-2 rounded-full bg-slate-900/95 py-1.5 pl-4 pr-2 shadow-xl shadow-black/50 ring-1 ring-slate-700 backdrop-blur active:scale-[0.99]"
        >
          <span className="shrink-0 text-[10px] font-semibold uppercase tracking-wider text-slate-400">Payday</span>
          <span className="flex min-w-0 flex-1 items-center justify-around gap-1 text-sm font-bold tabular-nums">
            <Pill dot="bg-amber-500" label="Bills" value={money(a.bills, true)} color="text-amber-300" />
            <Pill dot="bg-emerald-500" label="Save" value={money(a.savings + a.buffer, true)} color="text-emerald-300" />
            <Pill dot="bg-sky-500" label="Live" value={money(a.spend, true)} color="text-sky-300" />
          </span>
          <span aria-hidden className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-800 text-slate-300">
            ›
          </span>
        </button>
      </div>
      <nav aria-label="Sections" className="border-t border-slate-800 bg-[#090d16]/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-lg">
        <ul className="mx-auto grid max-w-xl grid-cols-5">
          {TABS.map((t) => {
            const on = active === t.id;
            return (
              <li key={t.id}>
                <a
                  href={`#${t.id}`}
                  aria-current={on ? 'true' : undefined}
                  onClick={(e) => {
                    e.preventDefault();
                    setActive(t.id);
                    scrollToSection(t.id);
                  }}
                  className={`relative flex min-h-[56px] flex-col items-center justify-center gap-0.5 px-0.5 text-center text-[10.5px] font-medium leading-[1.1] transition-colors ${on ? 'text-emerald-400' : 'text-slate-400 active:text-slate-200'}`}
                >
                  {on && <span aria-hidden className="absolute top-0 h-0.5 w-8 rounded-full bg-emerald-400" />}
                  {t.icon}
                  <span className="max-w-full">{t.label}</span>
                </a>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}

function Pill({ dot, label, value, color }: { dot: string; label: string; value: string; color: string }) {
  return (
    <span className="flex min-w-0 flex-col items-center leading-none">
      <span className="flex items-center gap-1 text-[9px] font-semibold uppercase tracking-wider text-slate-400">
        <span aria-hidden className={`h-1.5 w-1.5 shrink-0 rounded-full ${dot}`} />
        {label}
      </span>
      <span className={`mt-0.5 max-w-full truncate ${color}`}>{value}</span>
    </span>
  );
}
