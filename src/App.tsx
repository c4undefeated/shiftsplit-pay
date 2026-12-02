import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { AppState, CalendarState, EstimateIncome, KnownIncome, StrategySettings } from './lib/types';
import { toISO } from './lib/calendar';
import { buildPlan } from './lib/plan';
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
import { isStandalone, useInstall } from './lib/pwa';
import { Landing, type LandingLoad } from './components/Landing';
import { hasMeaningfulData, isReturningVisitor, markOpenedApp } from './lib/storage';
import { InstallBanner, InstallSheet } from './components/InstallPrompt';
import { MobileNav } from './components/MobileNav';

/** First-time web visitors see the landing page; returning users, sync links and the installed app go straight to the calculator. */
function initialView(fromLink: boolean): 'home' | 'app' {
  if (fromLink || isStandalone() || isReturningVisitor()) return 'app';
  return 'home';
}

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
  const [view, setView] = useState<'home' | 'app'>(() => initialView(init.current.fromLink));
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

  // PWA install banner / instructions sheet.
  const install = useInstall();
  const [installSheet, setInstallSheet] = useState(false);
  const showBanner = !install.standalone && !install.dismissed && (install.platform !== 'other' || install.canPrompt);
  const onInstalled = () => {
    setInstallSheet(false);
    install.dismiss();
    notify('ShiftSplit installed — open it from your Home Screen.');
  };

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
  const setCalendar = useCallback((p: Partial<CalendarState>) => setState((s) => ({ ...s, calendar: { ...s.calendar, ...p } })), []);
  const setAnchor = (iso: string, index: number) => {
    setState((s) => {
      const next = { ...s, calendar: { ...s.calendar, nextPayday: iso, anchorIndex: index, selected: null } };
      // Keep the "which check is this payday" toggles in step with the calendar.
      const key = plan.cycle[index]?.key;
      if (s.incomeMode === 'known' && s.known.payMode === 'alternating' && (key === 'A' || key === 'B')) next.known = { ...s.known, currentWeek: key };
      if (s.incomeMode === 'known' && s.known.payMode === 'swing' && (key === 'S' || key === 'L')) next.known = { ...s.known, swing: { ...s.known.swing, current: key } };
      return next;
    });
    notify('Pay calendar updated.');
  };
  // Toggling "this payday is Week B" re-anchors the calendar on the next payday.
  const onPickCurrent = (index: number) => {
    if (!state.calendar.nextPayday || !plan.upcoming) return;
    const iso = toISO(plan.upcoming.date);
    setState((s) => ({ ...s, calendar: { ...s.calendar, nextPayday: iso, anchorIndex: index } }));
  };

  // ---------- landing ⇄ calculator ----------
  const openApp = (focus?: string) => {
    markOpenedApp();
    setView('app');
    setTimeout(() => {
      const el = focus ? document.getElementById(focus) : null;
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      else window.scrollTo({ top: 0 });
    }, 60);
  };
  const okToReplace = () => !hasMeaningfulData(state) || window.confirm('Replace the numbers already saved on this device?');
  const openDemo = () => {
    if (!okToReplace()) return openApp();
    setState(presetState('alternating'));
    notify('Demo loaded — an alternating-shift worker. Change anything to make it yours.');
    openApp('payday');
  };
  const loadFromLanding = (l: LandingLoad) => {
    if (!okToReplace()) return openApp();
    setState((s) => l.apply(s));
    if (l.priv) setPriv(l.priv);
    notify(l.message);
    openApp(l.focus);
  };
  const goHome = () => {
    setView('home');
    window.scrollTo({ top: 0 });
  };

  if (view === 'home') {
    return (
      <div className="min-h-screen">
        <Landing onStart={() => openApp()} onDemo={openDemo} onLoad={loadFromLanding} onInstall={() => setInstallSheet(true)} canInstall={!install.standalone} />
        <InstallSheet api={install} open={installSheet} onClose={() => setInstallSheet(false)} onInstalled={onInstalled} />
        {toast && (
          <div role="status" aria-live="polite" className="fixed inset-x-0 bottom-[calc(1.5rem+env(safe-area-inset-bottom))] z-50 mx-auto w-fit max-w-[calc(100%-2rem)] rounded-xl bg-slate-800 px-4 py-2.5 text-sm text-white shadow-2xl ring-1 ring-slate-600">
            {toast}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="min-h-screen pb-[calc(8.75rem+env(safe-area-inset-bottom))] lg:pb-0">
      {/* Solid strip behind the iOS status bar (black-translucent) so content never scrolls under the clock. */}
      <div aria-hidden className="fixed inset-x-0 top-0 z-50 h-[env(safe-area-inset-top)] bg-[#090d16]/95 backdrop-blur" />
      <Header
        state={state}
        notify={notify}
        onReplace={setState}
        wishCount={priv.wishlist.length}
        showInstall={!install.standalone}
        onHome={goHome}
        onInstallClick={() => setInstallSheet(true)}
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
        {showBanner && (
          <div className="mb-5">
            <InstallBanner api={install} onDismiss={install.dismiss} onInstalled={onInstalled} />
          </div>
        )}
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
              cal={state.calendar}
              setCalendar={setCalendar}
              setAnchor={setAnchor}
              onPickCurrent={onPickCurrent}
            />
            <BillsSection
              bills={state.bills}
              setBills={(bills) => setState((s) => ({ ...s, bills }))}
              cushion={state.cushion}
              setCushion={(cushion) => setState((s) => ({ ...s, cushion }))}
              plan={plan}
            />
            <div className="lg:hidden">
              <PaydayCard plan={plan} onBackToNext={() => setCalendar({ selected: null })} onOpenCalendar={() => { setCalendar({ open: true }); setTimeout(() => document.getElementById('pay-calendar')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 30); }} />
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
              <PaydayCard id="payday-desktop" plan={plan} onBackToNext={() => setCalendar({ selected: null })} onOpenCalendar={() => { setCalendar({ open: true }); setTimeout(() => document.getElementById('pay-calendar')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 30); }} />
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
            setSettings={setSettings}
            onSaveWish={(d) => {
              setPriv((p) => ({ wishlist: [...p.wishlist, { id: uid(), name: d.name, price: d.price, priority: 'medium', createdAt: Date.now(), hasPhoto: false, saved: d.saved, targetDate: d.targetDate, log: [] }] }));
              notify(`Saved “${d.name}” to your private wishlist.`);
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
              setPriv((p) => ({ affordTab: 'purchase', purchase: { ...p.purchase, name: item.name, price: item.price, alreadySaved: item.saved, targetDate: item.targetDate } }));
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

      <MobileNav plan={plan} />
      <InstallSheet api={install} open={installSheet} onClose={() => setInstallSheet(false)} onInstalled={onInstalled} />

      {toast && (
        <div role="status" aria-live="polite" className="fixed inset-x-0 bottom-[calc(8.5rem+env(safe-area-inset-bottom))] z-50 mx-auto w-fit max-w-[calc(100%-2rem)] rounded-xl bg-slate-800 px-4 py-2.5 text-sm text-white shadow-2xl ring-1 ring-slate-600 lg:bottom-6">
          {toast}
        </div>
      )}
    </div>
  );
}
