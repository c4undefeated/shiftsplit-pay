import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { AppState, EstimateIncome, KnownIncome, StrategySettings } from './lib/types';
import { buildPlan, money } from './lib/plan';
import { clearHash, defaultState, loadLocal, presetState, readHashState, saveLocal } from './lib/storage';
import { Header } from './components/Header';
import { IncomeSection } from './components/IncomeSection';
import { BillsSection } from './components/BillsSection';
import { SavingsSection } from './components/SavingsSection';
import { PaydayCard } from './components/PaydayCard';
import { Projection } from './components/Projection';
import { AffordSection } from './components/AffordSection';
import { WishlistSection } from './components/WishlistSection';
import { clearPhotos, clearPrivate, defaultPrivate, loadPrivate, savePrivate, type PrivateState } from './lib/private';
import { uid } from './lib/storage';

function initialState(): { state: AppState; fromLink: boolean } {
  const fromHash = readHashState();
  if (fromHash) {
    clearHash();
    return { state: fromHash, fromLink: true };
  }
  return { state: loadLocal() ?? defaultState(), fromLink: false };
}

export default function App() {
  const init = useRef(initialState());
  const [state, setState] = useState<AppState>(init.current.state);
  const [toast, setToast] = useState<string | null>(init.current.fromLink ? 'Setup loaded from your sync link and saved on this device.' : null);
  const toastTimer = useRef<number>();

  const notify = useCallback((msg: string) => {
    setToast(msg);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 3500);
  }, []);

  useEffect(() => {
    if (toast) toastTimer.current = window.setTimeout(() => setToast(null), 4000);
    return () => window.clearTimeout(toastTimer.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Auto-save on every change.
  useEffect(() => saveLocal(state), [state]);

  // Private, device-only data (savings balance, wishlist). Never part of sync links/exports.
  const [priv, setPrivState] = useState<PrivateState>(loadPrivate);
  useEffect(() => savePrivate(priv), [priv]);
  const setPriv = useCallback(
    (p: Partial<PrivateState> | ((cur: PrivateState) => Partial<PrivateState>)) => setPrivState((cur) => ({ ...cur, ...(typeof p === 'function' ? p(cur) : p) })),
    [],
  );
  const scrollTo = (id: string) => setTimeout(() => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);

  // Load a sync link pasted into an already-open tab.
  useEffect(() => {
    const onHash = () => {
      const s = readHashState();
      if (s) {
        clearHash();
        setState(s);
        notify('Setup loaded from sync link.');
      }
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, [notify]);

  const plan = useMemo(() => buildPlan(state), [state]);

  const setKnown = (p: Partial<KnownIncome>) => setState((s) => ({ ...s, known: { ...s.known, ...p } }));
  const setEstimate = (p: Partial<EstimateIncome>) => setState((s) => ({ ...s, estimate: { ...s.estimate, ...p } }));
  const setSettings = (p: Partial<StrategySettings>) => setState((s) => ({ ...s, settings: { ...s.settings, ...p } }));

  return (
    <div className="min-h-screen pb-24 lg:pb-0">
      <Header
        state={state}
        notify={notify}
        onReplace={setState}
        wishCount={priv.wishlist.length}
        onReset={() => {
          setState(defaultState());
          setPrivState(defaultPrivate());
          clearPrivate();
          clearPhotos().catch(() => undefined);
          notify('Everything reset.');
        }}
        onPreset={(id) => {
          setState(presetState(id));
          notify('Sample loaded — edit anything to make it yours.');
        }}
      />

      <main className="mx-auto max-w-7xl px-4 py-5">
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_400px]">
          <div className="space-y-5">
            <IncomeSection
              mode={state.incomeMode}
              setMode={(incomeMode) => setState((s) => ({ ...s, incomeMode }))}
              known={state.known}
              setKnown={setKnown}
              estimate={state.estimate}
              setEstimate={setEstimate}
              plan={plan}
            />
            <BillsSection
              bills={state.bills}
              setBills={(bills) => setState((s) => ({ ...s, bills }))}
              cushion={state.cushion}
              setCushion={(cushion) => setState((s) => ({ ...s, cushion }))}
              plan={plan}
            />
            <div className="lg:hidden">
              <PaydayCard plan={plan} />
            </div>
            <SavingsSection
              strategy={state.strategy}
              setStrategy={(strategy) => setState((s) => ({ ...s, strategy }))}
              settings={state.settings}
              setSettings={setSettings}
              plan={plan}
            />
          </div>
          <aside className="hidden lg:block">
            <div className="sticky top-[7.5rem] space-y-5">
              <PaydayCard plan={plan} />
            </div>
          </aside>
        </div>

        <div className="mt-5">
          <Projection plan={plan} strategy={state.strategy} />
        </div>

        <div className="mt-5">
          <AffordSection
            state={state}
            plan={plan}
            priv={priv}
            setPriv={setPriv}
            setFloor={(floorWeekly) => setSettings({ floorWeekly })}
            onSaveWish={(name, price) => {
              setPriv((p) => ({ wishlist: [...p.wishlist, { id: uid(), name, price, priority: 'medium', createdAt: Date.now(), hasPhoto: false }] }));
              notify(`Saved “${name}” to your private wishlist.`);
            }}
          />
        </div>

        <div className="mt-5">
          <WishlistSection
            plan={plan}
            priv={priv}
            setPriv={setPriv}
            notify={notify}
            onCheck={(item) => {
              setPriv((p) => ({ affordTab: 'purchase', purchase: { ...p.purchase, name: item.name, price: item.price } }));
              scrollTo('afford');
            }}
          />
        </div>
      </main>

      <footer className="mx-auto max-w-7xl px-4 pb-8 pt-4 text-center text-xs leading-relaxed text-slate-500">
        <p>
          <strong className="text-slate-400">Estimates only.</strong> 2026 federal, FICA and state tax calculations use the annualized paycheck method with published or
          enacted 2026 brackets and standard deductions where available. Actual withholding depends on your W-4, credits, local taxes and employer payroll settings. Use for
          budgeting, not tax filing.
        </p>
        <p className="mt-2">
          100% free · runs entirely in your browser · nothing is sent to any server. Your savings balance and wishlist photos never leave this device — they are excluded from sync links and
          exports.
        </p>
      </footer>

      {/* Mobile sticky summary */}
      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-slate-800 bg-slate-950/95 px-4 py-2.5 backdrop-blur lg:hidden" style={{ paddingBottom: 'max(0.625rem, env(safe-area-inset-bottom))' }}>
        <a href="#payday" className="mx-auto grid max-w-md grid-cols-3 gap-2 text-center">
          <MiniStat label="Bills" value={money(plan.currentAlloc.bills, true)} color="text-amber-300" />
          <MiniStat label="Save" value={money(plan.currentAlloc.savings + plan.currentAlloc.buffer, true)} color="text-emerald-300" />
          <MiniStat label="Spend" value={money(plan.currentAlloc.spend, true)} color="text-sky-300" />
        </a>
      </div>

      {toast && (
        <div role="status" aria-live="polite" className="fixed inset-x-0 bottom-20 z-40 mx-auto w-fit max-w-[calc(100%-2rem)] rounded-xl bg-slate-800 px-4 py-2.5 text-sm text-white shadow-2xl ring-1 ring-slate-600 lg:bottom-6">
          {toast}
        </div>
      )}
    </div>
  );
}

function MiniStat({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <div>
      <div className="text-[10px] uppercase tracking-wider text-slate-500">{label}</div>
      <div className={`text-base font-bold tabular-nums ${color}`}>{value}</div>
    </div>
  );
}
