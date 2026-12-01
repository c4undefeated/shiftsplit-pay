import { useEffect, useState, type ReactNode } from 'react';
import { isIosNonSafari, type Platform } from '../lib/pwa';

type InstallApi = {
  platform: Platform;
  canPrompt: boolean;
  promptInstall: () => Promise<boolean>;
};

/** Dismissible card shown near the top of the page until installed or closed with X. */
export function InstallBanner({ api, onDismiss, onInstalled }: { api: InstallApi; onDismiss: () => void; onInstalled: () => void }) {
  return (
    <div role="region" aria-label="Install ShiftSplit as an app" className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-emerald-500/15 via-slate-900 to-slate-900 p-4 pr-12 ring-1 ring-emerald-500/30">
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss install banner"
        className="absolute right-1.5 top-1.5 flex h-11 w-11 items-center justify-center rounded-full text-slate-400 transition hover:bg-slate-800 hover:text-white"
      >
        <CloseIcon />
      </button>
      <div className="flex items-start gap-3">
        <img src="./icons/icon-192.png" alt="" width={44} height={44} className="h-11 w-11 shrink-0 rounded-xl shadow-lg shadow-black/40" />
        <div className="min-w-0">
          <div className="text-sm font-semibold text-white">Get the ShiftSplit app</div>
          <p className="text-xs text-slate-400">Full-screen, one tap from your Home Screen, works offline. Free — no app store, no login.</p>
        </div>
      </div>
      <div className="mt-3">
        <InstallSteps api={api} onInstalled={onInstalled} compact />
      </div>
    </div>
  );
}

/** Bottom sheet with full instructions, reopened from the header's Install icon. */
export function InstallSheet({ api, open, onClose, onInstalled }: { api: InstallApi; open: boolean; onClose: () => void; onInstalled: () => void }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center sm:items-center" role="dialog" aria-modal="true" aria-labelledby="install-title">
      <button type="button" aria-label="Close" className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-full max-w-md rounded-t-3xl bg-slate-900 p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-2xl ring-1 ring-slate-700 sm:rounded-3xl sm:pb-5">
        <div aria-hidden className="mx-auto mb-4 h-1.5 w-10 rounded-full bg-slate-700 sm:hidden" />
        <button type="button" onClick={onClose} aria-label="Close install instructions" className="absolute right-3 top-3 flex h-11 w-11 items-center justify-center rounded-full text-slate-400 hover:bg-slate-800 hover:text-white">
          <CloseIcon />
        </button>
        <div className="mb-4 flex items-center gap-3 pr-10">
          <img src="./icons/icon-192.png" alt="" width={52} height={52} className="h-13 w-13 rounded-2xl" style={{ height: 52, width: 52 }} />
          <div>
            <h2 id="install-title" className="text-lg font-semibold text-white">Install ShiftSplit</h2>
            <p className="text-xs text-slate-400">Launches full-screen like a native app and works offline.</p>
          </div>
        </div>
        <InstallSteps api={api} onInstalled={onInstalled} />
      </div>
    </div>
  );
}

function InstallSteps({ api, onInstalled, compact }: { api: InstallApi; onInstalled: () => void; compact?: boolean }) {
  const [busy, setBusy] = useState(false);
  const installBtn = api.canPrompt && (
    <button
      type="button"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        const ok = await api.promptInstall();
        setBusy(false);
        if (ok) onInstalled();
      }}
      className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 text-base font-semibold text-slate-950 shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-400 active:scale-[0.99] disabled:opacity-60"
    >
      <DownloadIcon /> Install ShiftSplit App
    </button>
  );

  if (api.platform === 'ios') {
    const nonSafari = isIosNonSafari();
    return (
      <ol className={`space-y-2 ${compact ? 'text-xs' : 'text-sm'}`}>
        <Step n={1} icon={<ShareIcon />}>
          Tap the <strong className="text-white">Share</strong> button <ShareIcon inline /> {nonSafari ? 'next to the address bar' : 'at the bottom of Safari'}.
        </Step>
        <Step n={2} icon={<PlusSquareIcon />}>
          Scroll down and tap <strong className="text-white">“Add to Home Screen”</strong>.
        </Step>
        <Step n={3} icon={<span className="text-xs font-bold text-sky-300">Add</span>}>
          Tap <strong className="text-white">“Add”</strong> in the top right — ShiftSplit launches full-screen like a native app.
        </Step>
      </ol>
    );
  }

  if (api.platform === 'android') {
    return (
      <div className="space-y-2">
        {installBtn}
        <p className={`flex items-center gap-2 rounded-xl bg-slate-950/50 px-3 py-2 text-slate-300 ring-1 ring-slate-800 ${compact ? 'text-xs' : 'text-sm'}`}>
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-slate-800 text-base font-bold text-white" aria-hidden>
            ⋮
          </span>
          <span>
            {api.canPrompt ? 'Or tap' : 'Tap'} the <strong className="text-white">⋮ menu</strong> → <strong className="text-white">“Install app”</strong> or <strong className="text-white">“Add to Home screen”</strong>.
          </span>
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {installBtn}
      <p className={`text-slate-400 ${compact ? 'text-xs' : 'text-sm'}`}>
        {api.canPrompt ? 'Or use' : 'Use'} the install icon in your browser's address bar (Chrome / Edge), or open this page on your phone to add it to your Home Screen.
      </p>
    </div>
  );
}

function Step({ n, icon, children }: { n: number; icon: ReactNode; children: ReactNode }) {
  return (
    <li className="flex items-center gap-3 rounded-xl bg-slate-950/50 px-3 py-2.5 text-slate-300 ring-1 ring-slate-800">
      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-800 text-xs font-bold text-slate-300">{n}</span>
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-sky-500/10 ring-1 ring-sky-500/30">{icon}</span>
      <span className="min-w-0">{children}</span>
    </li>
  );
}

export function ShareIcon({ inline }: { inline?: boolean }) {
  return (
    <svg width={inline ? 14 : 20} height={inline ? 14 : 20} viewBox="0 0 24 24" fill="none" stroke="#7dd3fc" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-label={inline ? 'Share icon' : undefined} aria-hidden={!inline} className={inline ? 'inline -mt-0.5' : ''}>
      <path d="M8 10H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8a2 2 0 0 0-2-2h-2" />
      <path d="M12 15V2" />
      <path d="M8.5 5.5 12 2l3.5 3.5" />
    </svg>
  );
}

function PlusSquareIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#7dd3fc" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <rect x="3" y="3" width="18" height="18" rx="4" />
      <path d="M12 8v8M8 12h8" />
    </svg>
  );
}

export function DownloadIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M12 3v12" />
      <path d="m7 10 5 5 5-5" />
      <path d="M5 21h14" />
    </svg>
  );
}

function CloseIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden>
      <path d="M6 6l12 12M18 6 6 18" />
    </svg>
  );
}
