import { useEffect, useMemo, useRef, useState } from 'react';
import { analyzePurchase, defaultCushion, planGoal } from '../lib/afford';
import { WEEKS_PER_PERIOD } from '../lib/frequency';
import { ComfortBadge, FundingToggle, setAsideText, TargetDatePicker } from './GoalPlanner';
import { addDays, fmtDay, fromISO, startOfDay, toISO } from '../lib/calendar';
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

interface ItemDraft {
  name: string;
  price: number;
  priority: Priority;
  /** New photo, or null to keep the current one. */
  photo: Blob | null;
  removePhoto: boolean;
  saved: number;
  targetDate: string | null;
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
  const fresh = priv.fundingMode === 'fresh';
  const cushion = priv.purchase.cushion ?? defaultCushion(plan);
  const items = [...priv.wishlist].sort((a, b) => PRIORITY[a.priority].rank - PRIORITY[b.priority].rank || a.createdAt - b.createdAt);
  const total = priv.wishlist.reduce((s, w) => s + w.price, 0);
  const [editing, setEditing] = useState<WishItem | null>(null);
  const formRef = useRef<HTMLDivElement>(null);
  const replaceTarget = useRef<string | null>(null);
  const replaceInput = useRef<HTMLInputElement>(null);
  const update = (id: string, f: (w: WishItem) => WishItem) => setPriv((p) => ({ wishlist: p.wishlist.map((w) => (w.id === id ? f(w) : w)) }));

  const remove = async (it: WishItem) => {
    if (!window.confirm(`Delete “${it.name}” from your wishlist?`)) return;
    setPriv((p) => ({ wishlist: p.wishlist.filter((w) => w.id !== it.id) }));
    if (it.hasPhoto) deletePhoto(it.id).catch(() => undefined);
    if (editing?.id === it.id) setEditing(null);
  };

  const attachPhoto = async (id: string, file: Blob, compressed = false) => {
    try {
      const blob = compressed ? file : await compressImage(file);
      await putPhoto(id, blob);
      update(id, (w) => ({ ...w, hasPhoto: true }));
      setPhotoVersion((v) => v + 1);
      return true;
    } catch {
      notify('Could not save that photo. Try a JPEG or PNG.');
      return false;
    }
  };

  const save = async (d: ItemDraft) => {
    if (editing) {
      const id = editing.id;
      update(id, (w) => ({ ...w, name: d.name, price: d.price, priority: d.priority, saved: d.saved, targetDate: d.targetDate }));
      if (d.photo) await attachPhoto(id, d.photo, true);
      else if (d.removePhoto && editing.hasPhoto) {
        deletePhoto(id).catch(() => undefined);
        update(id, (w) => ({ ...w, hasPhoto: false }));
      }
      setEditing(null);
      notify(`Updated “${d.name}”.`);
      return;
    }
    const id = uid();
    let hasPhoto = false;
    if (d.photo) {
      try {
        await putPhoto(id, d.photo);
        hasPhoto = true;
      } catch {
        notify('Photo storage is blocked in this browser — item saved without a photo.');
      }
    }
    setPriv((p) => ({
      wishlist: [...p.wishlist, { id, name: d.name, price: d.price, priority: d.priority, createdAt: Date.now(), hasPhoto, saved: d.saved, targetDate: d.targetDate, log: [] }],
    }));
    notify(`Added “${d.name}” to your wishlist.`);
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
            {!fresh && <EyeToggle small hidden={hide} onToggle={() => setPriv({ hideBalance: !hide })} />}
          </div>
        }
      />

      <div className="mb-4">
        <FundingToggle value={priv.fundingMode} onChange={(fundingMode) => setPriv({ fundingMode })} />
        <p className="mt-1.5 text-[11px] text-slate-500">
          {fresh
            ? 'Each item tracks only what you set aside for it — your main savings balance is never counted or touched.'
            : `Items are measured against your saved cash minus your ${money(cushion, true)} safety cushion.`}
        </p>
      </div>

      <div ref={formRef} className="scroll-mt-4">
        <ItemForm
          key={editing?.id ?? 'new'}
          editing={editing}
          editingPhotoUrl={editing ? urls[editing.id] ?? null : null}
          plan={plan}
          fresh={fresh}
          onSubmit={save}
          onCancel={() => setEditing(null)}
          notify={notify}
        />
      </div>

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
          {items.map((it) => (
            <WishCard
              key={it.id}
              it={it}
              url={urls[it.id]}
              plan={plan}
              priv={priv}
              fresh={fresh}
              cushion={cushion}
              onAddPhoto={() => {
                replaceTarget.current = it.id;
                replaceInput.current?.click();
              }}
              onEdit={() => {
                setEditing(it);
                setTimeout(() => formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 30);
              }}
              onCheck={() => onCheck(it)}
              onDelete={() => remove(it)}
              onUpdate={(f) => update(it.id, f)}
              notify={notify}
            />
          ))}
        </ul>
      )}
      <p className="mt-3 flex items-center gap-1.5 text-[11px] text-slate-500">
        <LockIcon />
        {fresh
          ? 'Plans come out of each payday’s savings transfer and never dip below your living floor.'
          : `Each card assumes your full current savings and uses ${priv.savePct}% of your weekly savings slice when no target date is set.`}
      </p>
    </Card>
  );
}

function WishCard({
  it,
  url,
  plan,
  priv,
  fresh,
  cushion,
  onAddPhoto,
  onEdit,
  onCheck,
  onDelete,
  onUpdate,
  notify,
}: {
  it: WishItem;
  url?: string;
  plan: Plan;
  priv: PrivateState;
  fresh: boolean;
  cushion: number;
  onAddPhoto: () => void;
  onEdit: () => void;
  onCheck: () => void;
  onDelete: () => void;
  onUpdate: (f: (w: WishItem) => WishItem) => void;
  notify: (m: string) => void;
}) {
  const hide = priv.hideBalance && !fresh;
  const r = fresh
    ? analyzePurchase({ balance: it.saved, price: it.price, cushion: 0, plan, savePct: priv.savePct })
    : analyzePurchase({ balance: priv.savingsBalance, price: it.price, cushion, plan, savePct: priv.savePct });
  const remaining = r.needed;
  const ready = remaining <= 0;
  const funded = r.pctFunded;
  const lastLog = it.log[it.log.length - 1];
  // A payday you already logged a set-aside for isn't counted again.
  const today = startOfDay(new Date());
  const from = lastLog && fromISO(lastLog.date) >= today ? addDays(fromISO(lastLog.date), 1) : today;
  const fromKey = toISO(from);
  const goal = useMemo(
    () => (it.targetDate && remaining > 0 ? planGoal({ plan, remaining, target: fromISO(it.targetDate), from: fromISO(fromKey) }) : null),
    [plan, remaining, it.targetDate, fromKey],
  );
  // What to set aside this payday: the goal plan's next slice, or the safe weekly pace per check.
  const logAmount = Math.min(remaining, goal?.next ? goal.next.amount : r.safeWeekly * WEEKS_PER_PERIOD[plan.freq]);

  return (
    <li className="flex flex-col overflow-hidden rounded-2xl bg-slate-950/50 ring-1 ring-slate-800">
      <div className="relative aspect-[4/3] bg-slate-900">
        {url ? (
          <img src={url} alt={it.name} className="h-full w-full object-cover" loading="lazy" />
        ) : (
          <button type="button" onClick={onAddPhoto} className="flex h-full w-full flex-col items-center justify-center gap-1 text-slate-500 hover:text-slate-300">
            <CameraIcon />
            <span className="text-xs">Add photo</span>
          </button>
        )}
        <span className={`absolute left-2 top-2 rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 backdrop-blur ${PRIORITY[it.priority].cls}`}>{PRIORITY[it.priority].label}</span>
        {ready ? (
          <span className="absolute right-2 top-2 rounded-full bg-emerald-500 px-2 py-0.5 text-[11px] font-bold text-slate-950">Ready ✓</span>
        ) : (
          goal && (
            <span className="absolute right-2 top-2">
              <ComfortBadge small rating={goal.rating} />
            </span>
          )
        )}
      </div>
      <div className="flex flex-1 flex-col gap-2 p-3">
        <div className="flex items-start justify-between gap-2">
          <h3 className="min-w-0 break-words text-sm font-semibold text-white">{it.name}</h3>
          <span className="shrink-0 text-base font-bold tabular-nums text-white">{money(it.price)}</span>
        </div>
        <div>
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-800" role="progressbar" aria-label={`${it.name} funded`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={hide ? undefined : Math.round(funded * 100)}>
            {hide ? (
              <div className="h-full w-full bg-[repeating-linear-gradient(45deg,#334155_0_6px,#1e293b_6px_12px)]" />
            ) : (
              <div className={`h-full rounded-full ${funded >= 1 ? 'bg-emerald-400' : 'bg-emerald-500'}`} style={{ width: `${funded * 100}%` }} />
            )}
          </div>
          <div className="mt-1 flex justify-between text-[11px] text-slate-400">
            <span>{hide ? '••% funded' : `${Math.round(funded * 100)}% funded`}</span>
            <span>{fresh ? `${money(it.saved, true)} set aside` : `${masked(hide, Math.min(priv.savingsBalance, it.price), true)} saved`}</span>
          </div>
        </div>

        {it.targetDate && (
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="text-slate-300">
              🎯 Target <strong className="text-white">{fmtDay(fromISO(it.targetDate))}</strong>
              {goal && <span className="text-slate-500"> · {goal.count} payday{goal.count === 1 ? '' : 's'}</span>}
            </span>
          </div>
        )}

        <div className="rounded-lg bg-slate-900 px-2.5 py-2 text-xs text-slate-300">
          {ready ? (
            <>{fresh ? 'Fully funded from your set-asides — enjoy it!' : `Ready now — buy it and keep your ${money(cushion, true)} cushion.`}</>
          ) : goal ? (
            <>
              <strong className="text-white">{setAsideText(goal)}</strong>
              {goal.rating !== 'comfortable' && goal.earliestComfortable && (
                <button
                  type="button"
                  onClick={() => onUpdate((w) => ({ ...w, targetDate: toISO(goal.earliestComfortable!) }))}
                  className={`mt-1.5 block min-h-[36px] w-full rounded-lg px-2 text-left font-semibold ${goal.rating === 'risky' ? 'bg-rose-500/15 text-rose-200 ring-1 ring-rose-500/30' : 'bg-amber-500/10 text-amber-200 ring-1 ring-amber-500/30'}`}
                >
                  📅 Switch to Earliest Comfortable Date ({fmtDay(goal.earliestComfortable)})
                </button>
              )}
            </>
          ) : r.weeks === null ? (
            <>No savings slice in your plan yet — set one in section 3.</>
          ) : (
            <>
              {!fresh && r.status === 'dipsCushion' && <span className="mb-0.5 block text-amber-300">Cash covers it, but buying now dips into your {money(cushion, true)} cushion.</span>}
              Safe Weekly Save: <strong className="text-emerald-300">{money(r.safeWeekly)}/wk</strong> • Ready in <strong className="text-white">{r.weeks} week{r.weeks === 1 ? '' : 's'}</strong>
              {r.targetDate && (
                <span className="mt-0.5 block text-slate-400">
                  📅 Ready by <strong className="text-white">{fmtDay(r.targetDate)}</strong>
                  {plan.schedule ? ' payday' : ''}
                </span>
              )}
              <button type="button" onClick={onEdit} className="mt-1 block text-sky-300 hover:underline">
                🎯 Pick a target date
              </button>
            </>
          )}
        </div>

        {fresh && !ready && logAmount > 0.005 && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                const amt = Math.round(logAmount * 100) / 100;
                onUpdate((w) => ({ ...w, saved: Math.round((w.saved + amt) * 100) / 100, log: [...w.log, { date: toISO(new Date()), amount: amt }].slice(-200) }));
                notify(`Logged +${money(amt)} toward “${it.name}”.`);
              }}
              className="min-h-[44px] flex-1 rounded-xl bg-emerald-500 px-3 text-sm font-semibold text-slate-950 hover:bg-emerald-400 active:scale-[0.99]"
            >
              Log Progress +{money(logAmount)}
            </button>
            {lastLog && (
              <button
                type="button"
                title={`Undo +${money(lastLog.amount)} logged ${fmtDay(fromISO(lastLog.date))}`}
                onClick={() => onUpdate((w) => ({ ...w, saved: Math.max(0, Math.round((w.saved - lastLog.amount) * 100) / 100), log: w.log.slice(0, -1) }))}
                className="min-h-[44px] rounded-xl px-3 text-xs text-slate-300 ring-1 ring-slate-700 hover:bg-slate-800"
              >
                Undo
              </button>
            )}
          </div>
        )}
        {fresh && lastLog && <p className="-mt-1 text-[11px] text-slate-500">Last logged +{money(lastLog.amount)} on {fmtDay(fromISO(lastLog.date))}</p>}

        <div className="mt-auto flex gap-2 pt-1">
          <button type="button" onClick={onCheck} className="min-h-[44px] flex-1 rounded-xl bg-sky-500/15 px-2 text-xs font-semibold text-sky-200 ring-1 ring-sky-500/30 hover:bg-sky-500/25">
            Check Affordability
          </button>
          <button type="button" onClick={onEdit} className="min-h-[44px] rounded-xl px-3 text-xs text-slate-200 ring-1 ring-slate-700 hover:bg-slate-800">
            Edit
          </button>
          <button type="button" aria-label={`Delete ${it.name}`} onClick={onDelete} className="min-h-[44px] rounded-xl px-3 text-xs text-rose-300 ring-1 ring-rose-500/30 hover:bg-rose-500/10">
            Delete
          </button>
        </div>
      </div>
    </li>
  );
}

function ItemForm({
  editing,
  editingPhotoUrl,
  plan,
  fresh,
  onSubmit,
  onCancel,
  notify,
}: {
  editing: WishItem | null;
  editingPhotoUrl: string | null;
  plan: Plan;
  fresh: boolean;
  onSubmit: (d: ItemDraft) => Promise<void>;
  onCancel: () => void;
  notify: (m: string) => void;
}) {
  const [name, setName] = useState(editing?.name ?? '');
  const [price, setPrice] = useState<number | null>(editing?.price ?? null);
  const [priority, setPriority] = useState<Priority>(editing?.priority ?? 'medium');
  const [saved, setSaved] = useState<number>(editing?.saved ?? 0);
  const [targetDate, setTargetDate] = useState<string | null>(editing?.targetDate ?? null);
  const [photo, setPhoto] = useState<Blob | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [removePhoto, setRemovePhoto] = useState(false);
  const [busy, setBusy] = useState(false);
  const camRef = useRef<HTMLInputElement>(null);
  const libRef = useRef<HTMLInputElement>(null);

  useEffect(() => () => (preview ? URL.revokeObjectURL(preview) : undefined), [preview]);
  const shown = preview ?? (removePhoto ? null : editingPhotoUrl);
  const remaining = Math.max(0, (price ?? 0) - (fresh ? saved : 0));
  const goal = useMemo(
    () => (fresh && targetDate && remaining > 0 ? planGoal({ plan, remaining, target: fromISO(targetDate) }) : null),
    [fresh, plan, remaining, targetDate],
  );

  const pick = async (f: File | undefined) => {
    if (!f) return;
    setBusy(true);
    try {
      const blob = await compressImage(f);
      setPhoto(blob);
      setPreview(URL.createObjectURL(blob));
      setRemovePhoto(false);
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
    await onSubmit({ name: name.trim(), price, priority, photo, removePhoto, saved: Math.max(0, saved), targetDate });
    if (!editing) {
      setName('');
      setPrice(null);
      setPriority('medium');
      setSaved(0);
      setTargetDate(null);
      setPhoto(null);
      setPreview(null);
    }
    setBusy(false);
  };

  return (
    <form
      className={`grid gap-3 rounded-2xl p-3 ring-1 sm:grid-cols-[7rem_1fr] ${editing ? 'bg-sky-500/[0.06] ring-sky-500/40' : 'bg-slate-950/40 ring-slate-800'}`}
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      {editing && <div className="text-xs font-semibold uppercase tracking-wide text-sky-300 sm:col-span-2">Editing “{editing.name}”</div>}
      <div className="flex flex-row gap-2 sm:flex-col">
        <div className="flex aspect-square w-24 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-slate-900 ring-1 ring-slate-800 sm:w-full">
          {shown ? <img src={shown} alt="Selected item" className="h-full w-full object-cover" /> : <CameraIcon />}
        </div>
        <div className="flex flex-1 flex-col gap-1.5">
          <button type="button" onClick={() => camRef.current?.click()} className="min-h-[40px] rounded-lg bg-slate-800 px-2 text-xs text-slate-200 hover:bg-slate-700">
            📷 Camera
          </button>
          <button type="button" onClick={() => libRef.current?.click()} className="min-h-[40px] rounded-lg bg-slate-800 px-2 text-xs text-slate-200 hover:bg-slate-700">
            🖼 Photos
          </button>
          {shown && (
            <button
              type="button"
              onClick={() => {
                setPhoto(null);
                setPreview(null);
                setRemovePhoto(true);
              }}
              className="text-[11px] text-slate-500 hover:text-slate-300"
            >
              Remove photo
            </button>
          )}
        </div>
        <input ref={camRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => (pick(e.target.files?.[0]), (e.target.value = ''))} />
        <input ref={libRef} type="file" accept="image/*" className="hidden" onChange={(e) => (pick(e.target.files?.[0]), (e.target.value = ''))} />
      </div>
      <div className="min-w-0 space-y-3">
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
        <div className="grid gap-3 sm:grid-cols-2">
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
          {fresh && <MoneyField label="Already Set Aside for This Item" value={saved} onChange={(v) => setSaved(Math.max(0, v ?? 0))} hint="Optional · separate from your main savings" />}
        </div>
        <TargetDatePicker compact plan={plan} value={targetDate} onChange={setTargetDate} />
        {goal && (
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-300">
            <ComfortBadge small rating={goal.rating} />
            <span>{setAsideText(goal)}</span>
            {goal.rating !== 'comfortable' && goal.earliestComfortable && (
              <button type="button" onClick={() => setTargetDate(toISO(goal.earliestComfortable!))} className="font-semibold text-sky-300 hover:underline">
                Use earliest comfortable date ({fmtDay(goal.earliestComfortable)})
              </button>
            )}
          </div>
        )}
        <div className="flex flex-wrap justify-end gap-2">
          {editing && (
            <button type="button" onClick={onCancel} className="min-h-[44px] rounded-xl px-4 text-sm text-slate-300 ring-1 ring-slate-700 hover:bg-slate-800">
              Cancel
            </button>
          )}
          <button type="submit" disabled={busy} className="min-h-[44px] rounded-xl bg-violet-500 px-4 text-sm font-semibold text-white hover:bg-violet-400 disabled:opacity-50">
            {busy ? 'Working…' : editing ? 'Save Changes' : '+ Add to Wishlist'}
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
