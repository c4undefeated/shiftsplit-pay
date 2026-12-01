import { useRef } from 'react';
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
}: {
  wishCount: number;
  state: AppState;
  onReplace: (s: AppState) => void;
  onReset: () => void;
  onPreset: (id: PresetId) => void;
  notify: (msg: string) => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);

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
    <header className="z-30 lg:sticky lg:top-0 border-b border-slate-800/80 bg-slate-950/85 backdrop-blur">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3">
        <div className="flex items-center gap-2.5">
          <Logo />
          <div>
            <h1 className="text-base font-bold leading-tight text-white sm:text-lg">ShiftSplit Pay</h1>
            <p className="text-[11px] leading-tight text-slate-400 sm:text-xs">Paycheck taxes · bills · savings — free, private, no login</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-1.5 sm:gap-2">
          <Button variant="primary" onClick={copyLink} title="Copy a bookmark link containing your full setup">
            <LinkIcon /> Copy Sync Link
          </Button>
          <a
            href="#wishlist"
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl bg-violet-500/15 px-2.5 py-2 text-[13px] text-violet-200 ring-1 ring-violet-500/30 transition hover:bg-violet-500/25 sm:px-3 sm:text-sm"
          >
            ♡ Wishlist{wishCount > 0 && <span className="rounded-full bg-violet-500 px-1.5 text-[11px] font-bold text-white">{wishCount}</span>}
          </a>
          <Button onClick={exportJson} title="Download a JSON backup (excludes private savings & wishlist)">
            Export
          </Button>
          <Button onClick={() => fileRef.current?.click()} title="Restore from a JSON backup">
            Import
          </Button>
          <Button
            variant="danger"
            onClick={() => {
              if (window.confirm('Reset everything? This clears all bills, settings, your saved balance and wishlist (including photos) on this device.')) onReset();
            }}
          >
            Reset
          </Button>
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

function LinkIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
      <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
    </svg>
  );
}
