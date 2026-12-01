import { useEffect, useRef, useState } from 'react';
import { analyzePurchase, defaultCushion } from '../lib/afford';
import { fmtDay } from '../lib/calendar';
import { money, type Plan } from '../lib/plan';
import { compressImage, deletePhoto, getPhoto, putPhoto, type Priority, type PrivateState, type WishItem } from '../lib/private';
import { uid } from '../lib/storage';
import { Card, Field, MoneyField, SectionTitle, Segmented } from './ui';
import { EyeToggle, LockIcon, masked } from './PrivateBalance';

const PRIORITY: Record<Priority, { label: string; cls: string; rank: number }> = {
  high: { label: 'High', cls: 'bg-rose-500/15 text-rose-300 ring-rose-500/30', rank: 0 },
  medium: { label: 'Medium', cls: 'bg-amber-500/15 text-amber-300 ring-amber-500/30', rank: 1 },
  low: { label: 'Low', cls: 'bg-slate-700/60 text-slate-300 ring-slate-600', rank: 2 },
};

/** Loads object URLs for photos stored in IndexedDB and revokes them on change/unmount. */
function usePhotoUrls(items: WishItem[], version: number) {
  const [urls, setUrls] = useState<Record<string, string>>({});
  const key = items.filter((i) => i.hasPhoto).map((i) => i.id).join('|');
  useEffect(() => {
    let alive = true;
    const created: string[] = [];
    (async () => {
      const next: Record<string, string> = {};
      for (const it of items) {
        if (!it.hasPhoto) continue;
        try {
          const blob = await getPhoto(it.id);
          if (blob) {
            const u = URL.createObjectURL(blob);
            created.push(u);
            next[it.id] = u;
          }
        } catch {
          /* photo missing or IndexedDB blocked */
        }
      }
      if (alive) setUrls(next);
      else created.forEach((u) => URL.revokeObjectURL(u));
    })();
    return () => {
      alive = false;
      created.forEach((u) => URL.revokeObjectURL(u));
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, version]);
  return urls;
}

export function WishlistSection({
  plan,
  priv,
  setPriv,
  onCheck,
  notify,
}: {
  plan: Plan;
  priv: PrivateState;
  setPriv: (p: Partial<PrivateState> | ((p: PrivateState) => Partial<PrivateState>)) => void;
  onCheck: (item: WishItem) => void;
  notify: (msg: string) => void;
}) {
  const [photoVersion, setPhotoVersion] = useState(0);
  const urls = usePhotoUrls(priv.wishlist, photoVersion);
  const hide = priv.hideBalance;
  const cushion = priv.purchase.cushion ?? defaultCushion(plan);
  const items = [...priv.wishlist].sort((a, b) => PRIORITY[a.priority].rank - PRIORITY[b.priority].rank || a.createdAt - b.createdAt);
  const total = priv.wishlist.reduce((s, w) => s + w.price, 0);
  const replaceTarget = useRef<string | null>(null);
  const replaceInput = useRef<HTMLInputElement>(null);

  const remove = async (it: WishItem) => {
    if (!window.confirm(`Delete “${it.name}” from your wishlist?`)) return;
    setPriv((p) => ({ wishlist: p.wishlist.filter((w) => w.id !== it.id) }));
    if (it.hasPhoto) deletePhoto(it.id).catch(() => undefined);
  };

  const attachPhoto = async (id: string, file: File) => {
    try {
      const blob = await compressImage(file);
      await putPhoto(id, blob);
      setPriv((p) => ({ wishlist: p.wishlist.map((w) => (w.id === id ? { ...w, hasPhoto: true } : w)) }));
      setPhotoVersion((v) => v + 1);
    } catch {
      notify('Could not read that photo. Try a JPEG or PNG.');
    }
  };

  return (
    <Card id="wishlist">
      <SectionTitle
        step="6"
        title="My Private Wishlist"
        subtitle="Photos and prices stay on this device — no login, no uploads."
        right={
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <span>
              {priv.wishlist.length} item{priv.wishlist.length === 1 ? '' : 's'} · {money(total, true)}
            </span>
            <EyeToggle small hidden={hide} onToggle={() => setPriv({ hideBalance: !hide })} />
          </div>
        }
      />

      <AddForm
        onAdd={async (draft) => {
          const id = uid();
          let hasPhoto = false;
          if (draft.photo) {
            try {
              await putPhoto(id, draft.photo);
              hasPhoto = true;
            } catch {
              notify('Photo storage is blocked in this browser — item saved without a photo.');
            }
          }
          setPriv((p) => ({ wishlist: [...p.wishlist, { id, name: draft.name, price: draft.price, priority: draft.priority, createdAt: Date.now(), hasPhoto }] }));
          notify(`Added “${draft.name}” to your wishlist.`);
        }}
        notify={notify}
      />

      <input
        ref={replaceInput}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f && replaceTarget.current) attachPhoto(replaceTarget.current, f);
          e.target.value = '';
        }}
      />

      {items.length === 0 ? (
        <p className="mt-4 rounded-xl border border-dashed border-slate-700 p-6 text-center text-sm text-slate-500">Nothing here yet. Snap a photo of something you want and see exactly when you can buy it stress-free.</p>
      ) : (
        <ul className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {items.map((it) => {
            const r = analyzePurchase({ balance: priv.savingsBalance, price: it.price, cushion, plan, savePct: priv.savePct });
            const funded = r.pctFunded;
            const ready = r.needed <= 0;
            const url = urls[it.id];
            return (
              <li key={it.id} className="flex flex-col overflow-hidden rounded-2xl bg-slate-950/50 ring-1 ring-slate-800">
                <div className="relative aspect-[4/3] bg-slate-900">
                  {url ? (
                    <img src={url} alt={it.name} className="h-full w-full object-cover" loading="lazy" />
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        replaceTarget.current = it.id;
                        replaceInput.current?.click();
                      }}
                      className="flex h-full w-full flex-col items-center justify-center gap-1 text-slate-500 hover:text-slate-300"
                    >
                      <CameraIcon />
                      <span className="text-xs">Add photo</span>
                    </button>
                  )}
                  <span className={`absolute left-2 top-2 rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 backdrop-blur ${PRIORITY[it.priority].cls}`}>{PRIORITY[it.priority].label}</span>
                  {ready && <span className="absolute right-2 top-2 rounded-full bg-emerald-500 px-2 py-0.5 text-[11px] font-bold text-slate-950">Ready ✓</span>}
                </div>
                <div className="flex flex-1 flex-col gap-2 p-3">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="min-w-0 break-words text-sm font-semibold text-white">{it.name}</h3>
                    <span className="shrink-0 text-base font-bold tabular-nums text-white">{money(it.price)}</span>
                  </div>
                  <div>
                    <div
                      className="h-2.5 w-full overflow-hidden rounded-full bg-slate-800"
                      role="progressbar"
                      aria-label={`${it.name} funded`}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={hide ? undefined : Math.round(funded * 100)}
                    >
                      {hide ? (
                        <div className="h-full w-full bg-[repeating-linear-gradient(45deg,#334155_0_6px,#1e293b_6px_12px)]" />
                      ) : (
                        <div className={`h-full rounded-full ${funded >= 1 ? 'bg-emerald-400' : 'bg-emerald-500'}`} style={{ width: `${funded * 100}%` }} />
                      )}
                    </div>
                    <div className="mt-1 flex justify-between text-[11px] text-slate-400">
                      <span>{hide ? '••% funded' : `${Math.round(funded * 100)}% funded`}</span>
                      <span>{masked(hide, Math.min(priv.savingsBalance, it.price), true)} saved</span>
                    </div>
                  </div>
                  <p className="rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs text-slate-300">
                    {ready ? (
                      <>Ready now — buy it and keep your {money(cushion, true)} cushion.</>
                    ) : r.weeks === null ? (
                      <>No savings slice in your plan yet — set one in section 3.</>
                    ) : (
                      <>
                        {r.status === 'dipsCushion' && <span className="mb-0.5 block text-amber-300">Cash covers it, but buying now dips into your {money(cushion, true)} cushion.</span>}
                        Safe Weekly Save: <strong className="text-emerald-300">{money(r.safeWeekly)}/wk</strong> • Ready in <strong className="text-white">{r.weeks} week{r.weeks === 1 ? '' : 's'}</strong>
                        {r.targetDate && (
                          <span className="mt-0.5 block text-slate-400">
                            📅 Ready by <strong className="text-white">{fmtDay(r.targetDate)}</strong>
                            {plan.schedule ? ' payday' : ''}
                          </span>
                        )}
                      </>
                    )}
                  </p>
                  <div className="mt-auto flex gap-2 pt-1">
                    <button type="button" onClick={() => onCheck(it)} className="flex-1 rounded-xl bg-sky-500/15 px-3 py-2 text-xs font-semibold text-sky-200 ring-1 ring-sky-500/30 hover:bg-sky-500/25">
                      Check Affordability
                    </button>
                    <button type="button" aria-label={`Delete ${it.name}`} onClick={() => remove(it)} className="rounded-xl px-3 py-2 text-xs text-rose-300 ring-1 ring-rose-500/30 hover:bg-rose-500/10">
                      Delete
                    </button>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <p className="mt-3 flex items-center gap-1.5 text-[11px] text-slate-500">
        <LockIcon /> Each card assumes your full current savings and uses {priv.savePct}% of your weekly savings slice (change it in “One-Time Purchase”).
      </p>
    </Card>
  );
}

function AddForm({ onAdd, notify }: { onAdd: (d: { name: string; price: number; priority: Priority; photo: Blob | null }) => Promise<void>; notify: (m: string) => void }) {
  const [name, setName] = useState('');
  const [price, setPrice] = useState<number | null>(null);
  const [priority, setPriority] = useState<Priority>('medium');
  const [photo, setPhoto] = useState<Blob | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const camRef = useRef<HTMLInputElement>(null);
  const libRef = useRef<HTMLInputElement>(null);

  useEffect(() => () => (preview ? URL.revokeObjectURL(preview) : undefined), [preview]);

  const pick = async (f: File | undefined) => {
    if (!f) return;
    setBusy(true);
    try {
      const blob = await compressImage(f);
      setPhoto(blob);
      setPreview(URL.createObjectURL(blob));
    } catch {
      notify('Could not read that photo. Try a JPEG or PNG.');
    } finally {
      setBusy(false);
    }
  };

  const submit = async () => {
    if (!name.trim() || !price) {
      notify('Add an item name and price.');
      return;
    }
    setBusy(true);
    await onAdd({ name: name.trim(), price, priority, photo });
    setName('');
    setPrice(null);
    setPriority('medium');
    setPhoto(null);
    setPreview(null);
    setBusy(false);
  };

  return (
    <form
      className="grid gap-3 rounded-2xl bg-slate-950/40 p-3 ring-1 ring-slate-800 sm:grid-cols-[7rem_1fr]"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <div className="flex flex-row gap-2 sm:flex-col">
        <div className="flex aspect-square w-24 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-slate-900 ring-1 ring-slate-800 sm:w-full">
          {preview ? <img src={preview} alt="Selected item" className="h-full w-full object-cover" /> : <CameraIcon />}
        </div>
        <div className="flex flex-1 flex-col gap-1.5">
          <button type="button" onClick={() => camRef.current?.click()} className="rounded-lg bg-slate-800 px-2 py-1.5 text-xs text-slate-200 hover:bg-slate-700">
            📷 Camera
          </button>
          <button type="button" onClick={() => libRef.current?.click()} className="rounded-lg bg-slate-800 px-2 py-1.5 text-xs text-slate-200 hover:bg-slate-700">
            🖼 Photos
          </button>
          {preview && (
            <button type="button" onClick={() => (setPhoto(null), setPreview(null))} className="text-[11px] text-slate-500 hover:text-slate-300">
              Remove photo
            </button>
          )}
        </div>
        <input ref={camRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => (pick(e.target.files?.[0]), (e.target.value = ''))} />
        <input ref={libRef} type="file" accept="image/*" className="hidden" onChange={(e) => (pick(e.target.files?.[0]), (e.target.value = ''))} />
      </div>
      <div className="space-y-3">
        <div className="grid grid-cols-[1fr_8rem] gap-3">
          <Field label="Item Name">
            <input
              aria-label="Wishlist item name"
              value={name}
              maxLength={60}
              placeholder="e.g. PS5, couch, trip"
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-xl border border-slate-700 bg-slate-950/60 px-3 py-2.5 text-base text-white outline-none placeholder:text-slate-600 focus:border-sky-500 focus:ring-1 focus:ring-sky-500"
            />
          </Field>
          <MoneyField label="Price Tag" nullable placeholder="0" value={price} onChange={setPrice} />
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-[14rem] flex-1">
            <Field label="Priority">
              <Segmented
                ariaLabel="Priority"
                size="sm"
                value={priority}
                onChange={setPriority}
                options={[
                  { value: 'high', label: 'High' },
                  { value: 'medium', label: 'Medium' },
                  { value: 'low', label: 'Low' },
                ]}
              />
            </Field>
          </div>
          <button type="submit" disabled={busy} className="rounded-xl bg-violet-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-violet-400 disabled:opacity-50">
            {busy ? 'Working…' : '+ Add to Wishlist'}
          </button>
        </div>
      </div>
    </form>
  );
}

function CameraIcon() {
  return (
    <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className="text-slate-500" aria-hidden>
      <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
      <circle cx="12" cy="13" r="4" />
    </svg>
  );
}
