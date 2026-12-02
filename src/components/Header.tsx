import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { AppState } from '../lib/types';
import { buildSyncLink, PRESETS, sanitize, type PresetId } from '../lib/storage';
import { Button } from './ui';

export function Header({
  state,
  onReplace,
  onReset,
  onPreset,
  notify,
  wishCount,
  showInstall,
  onInstallClick,
  onHome,
}: {
  onHome: () => void;
  wishCount: number;
  showInstall: boolean;
  onInstallClick: () => void;
  state: AppState;
  onReplace: (s: AppState) => void;
  onReset: () => void;
  onPreset: (id: PresetId) => void;
  notify: (msg: string) => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [menu, setMenu] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!menu) return;
    const close = (e: Event) => {
      if (!menuRef.current?.contains(e.target as Node)) setMenu(false);
    };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, [menu]);
  const reset = () => {
    setMenu(false);
    if (window.confirm('Reset everything? This clears all bills, settings, your saved balance and wishlist (including photos) on this device.')) onReset();
  };

  const copyLink = async () => {
    const link = buildSyncLink(state);
    try {
      await navigator.clipboard.writeText(link);
      notify('Sync link copied! It carries your pay, bills & plan — your savings balance and wishlist stay on this device.');
    } catch {
      window.prompt('Copy this sync link:', link);
    }
  };

  const exportJson = () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `shiftsplit-pay-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    notify('Backup downloaded.');
  };

  const importJson = async (file: File) => {
    try {
      const data = JSON.parse(await file.text());
      onReplace(sanitize(data));
      notify('Backup imported.');
    } catch {
      notify('That file is not a valid ShiftSplit backup.');
    }
  };

  return (
    <header className="z-30 pt-[env(safe-area-inset-top)] lg:sticky lg:top-0 border-b border-slate-800/80 bg-slate-950/85 backdrop-blur">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3">
        <div className="flex items-center gap-2.5">
          <Logo />
          <div>
            <h1 className="text-base font-bold leading-tight text-white sm:text-lg">ShiftSplit Pay</h1>
            <p className="text-[11px] leading-tight text-slate-400 sm:text-xs">Paycheck taxes · bills · savings — free, private, no login</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-1.5 max-sm:ml-auto sm:gap-2">
          <Button variant="primary" onClick={copyLink} title="Copy a bookmark link containing your full setup">
            <LinkIcon /> <span className="sm:hidden">Sync Link</span>
            <span className="hidden sm:inline">Copy Sync Link</span>
          </Button>
          <Button onClick={onHome} title="Home / How it works" className="!px-2.5">
            <HomeIcon />
            <span className="hidden sm:inline">How It Works</span>
            <span className="sr-only sm:hidden">Home / How It Works</span>
          </Button>
          {showInstall && (
            <Button onClick={onInstallClick} title="Install ShiftSplit as an app" className="!px-2.5">
              <InstallIcon />
              <span className="hidden sm:inline">Install App</span>
              <span className="sr-only sm:hidden">Install App</span>
            </Button>
          )}
          <a
            href="#wishlist"
            className="hidden min-h-[38px] items-center lg:inline-flex gap-1.5 whitespace-nowrap rounded-xl bg-violet-500/15 px-2.5 py-2 text-[13px] text-violet-200 ring-1 ring-violet-500/30 transition hover:bg-violet-500/25 sm:px-3 sm:text-sm"
          >
            ♡ Wishlist{wishCount > 0 && <span className="rounded-full bg-violet-500 px-1.5 text-[11px] font-bold text-white">{wishCount}</span>}
          </a>
          <div className="hidden gap-2 sm:flex">
            <Button onClick={exportJson} title="Download a JSON backup (excludes private savings & wishlist)">
              Export
            </Button>
            <Button onClick={() => fileRef.current?.click()} title="Restore from a JSON backup">
              Import
            </Button>
            <Button variant="danger" onClick={reset}>
              Reset
            </Button>
          </div>
          {/* Phones: Export / Import / Reset live in an overflow menu. */}
          <div ref={menuRef} className="relative sm:hidden">
            <Button onClick={() => setMenu((m) => !m)} title="More options" className="!px-3">
              <span aria-hidden className="text-lg leading-none">⋯</span>
              <span className="sr-only">More options</span>
            </Button>
            {menu && (
              <div role="menu" className="absolute right-0 top-full z-50 mt-2 w-56 overflow-hidden rounded-2xl bg-slate-900 py-1 shadow-2xl shadow-black/60 ring-1 ring-slate-700">
                <MenuItem
                  onClick={() => {
                    setMenu(false);
                    exportJson();
                  }}
                >
                  Export backup (JSON)
                </MenuItem>
                <MenuItem
                  onClick={() => {
                    setMenu(false);
                    fileRef.current?.click();
                  }}
                >
                  Import backup
                </MenuItem>
                <MenuItem danger onClick={reset}>
                  Reset everything
                </MenuItem>
              </div>
            )}
          </div>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) importJson(f);
              e.target.value = '';
            }}
          />
        </div>
      </div>
      <div className="mx-auto flex max-w-7xl items-center gap-2 overflow-x-auto px-4 pb-3 text-xs [scrollbar-width:none]">
        <span className="shrink-0 text-slate-500">Try a sample:</span>
        {PRESETS.map((p) => (
          <button
            key={p.id}
            type="button"
            title={p.desc}
            onClick={() => {
              if (state.bills.length === 0 || window.confirm(`Load the “${p.label}” sample? This replaces your current inputs.`)) onPreset(p.id);
            }}
            className="shrink-0 rounded-full border border-slate-700 bg-slate-900 px-3 py-1.5 text-slate-300 transition hover:border-sky-500 hover:text-white"
          >
            {p.label}
          </button>
        ))}
      </div>
    </header>
  );
}

function Logo() {
  return (
    <svg width="34" height="34" viewBox="0 0 64 64" aria-hidden>
      <rect width="64" height="64" rx="14" fill="#1e293b" />
      <circle cx="32" cy="32" r="18" fill="none" stroke="#f59e0b" strokeWidth="8" strokeDasharray="40 200" />
      <circle cx="32" cy="32" r="18" fill="none" stroke="#10b981" strokeWidth="8" strokeDasharray="36 200" strokeDashoffset="-42" />
      <circle cx="32" cy="32" r="18" fill="none" stroke="#0ea5e9" strokeWidth="8" strokeDasharray="32 200" strokeDashoffset="-80" />
    </svg>
  );
}

function MenuItem({ children, onClick, danger }: { children: ReactNode; onClick: () => void; danger?: boolean }) {
  return (
    <button type="button" role="menuitem" onClick={onClick} className={`flex min-h-[48px] w-full items-center px-4 text-left text-base ${danger ? 'text-rose-300' : 'text-slate-200'} hover:bg-slate-800 active:bg-slate-800`}>
      {children}
    </button>
  );
}

function HomeIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M3 10.5 12 3l9 7.5" />
      <path d="M5 9.5V21h14V9.5" />
    </svg>
  );
}

function InstallIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <rect x="6" y="2" width="12" height="20" rx="3" />
      <path d="M12 7v7M9 11l3 3 3-3" />
    </svg>
  );
}

function LinkIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
      <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
    </svg>
  );
}
