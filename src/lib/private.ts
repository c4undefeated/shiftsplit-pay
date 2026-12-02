/**
 * On-device-only data: savings balance, affordability drafts and the wishlist.
 * Kept in its own localStorage key (photos live in IndexedDB) and deliberately
 * NOT part of AppState, so it is never included in sync links or JSON exports.
 */
import type { BillFrequency } from './types';
import { isISODate } from './calendar';

export const PRIVATE_KEY = 'shiftsplit-pay:private:v1';

export type Priority = 'high' | 'medium' | 'low';

export interface WishItem {
  id: string;
  name: string;
  price: number;
  priority: Priority;
  createdAt: number;
  /** True when a photo is stored in IndexedDB under this item's id. */
  hasPhoto: boolean;
  /** Money set aside for this item (Save Fresh): starting amount + logged progress. */
  saved: number;
  /** ISO date the user wants it by; null = no deadline. */
  targetDate: string | null;
  /** Logged set-asides, newest last. */
  log: { date: string; amount: number }[];
}

export type FundingMode = 'fresh' | 'existing';

export interface PrivateState {
  version: 1;
  savingsBalance: number;
  hideBalance: boolean;
  affordTab: 'bill' | 'purchase';
  newBill: { name: string; amount: number; frequency: BillFrequency };
  purchase: { name: string; price: number; cushion: number | null; alreadySaved: number; targetDate: string | null; goalSavePct: number };
  /** Save Fresh (default) leaves the main savings balance untouched; Existing draws on it. */
  fundingMode: FundingMode;
  /** % of the weekly savings slice put toward a purchase (10–100). */
  savePct: number;
  wishlist: WishItem[];
}

export function defaultPrivate(): PrivateState {
  return {
    version: 1,
    savingsBalance: 0,
    hideBalance: false,
    affordTab: 'bill',
    newBill: { name: '', amount: 0, frequency: 'monthly' },
    purchase: { name: '', price: 0, cushion: null, alreadySaved: 0, targetDate: null, goalSavePct: 100 },
    fundingMode: 'fresh',
    savePct: 35,
    wishlist: [],
  };
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const num = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const text = (v: unknown, d = '') => (typeof v === 'string' ? v.slice(0, 80) : d);
const BILLF = ['weekly', 'biweekly', 'semimonthly', 'monthly', 'yearly'] as const;
const PRIO = ['high', 'medium', 'low'] as const;

export function sanitizePrivate(raw: unknown): PrivateState {
  const d = defaultPrivate();
  if (!isObj(raw)) return d;
  const nb = isObj(raw.newBill) ? raw.newBill : {};
  const pu = isObj(raw.purchase) ? raw.purchase : {};
  return {
    version: 1,
    savingsBalance: num(raw.savingsBalance, 0),
    hideBalance: raw.hideBalance === true,
    affordTab: raw.affordTab === 'purchase' ? 'purchase' : 'bill',
    newBill: {
      name: text(nb.name),
      amount: num(nb.amount, 0),
      frequency: (BILLF as readonly unknown[]).includes(nb.frequency) ? (nb.frequency as BillFrequency) : 'monthly',
    },
    purchase: {
      name: text(pu.name),
      price: num(pu.price, 0),
      cushion: typeof pu.cushion === 'number' && Number.isFinite(pu.cushion) ? pu.cushion : null,
      alreadySaved: Math.max(0, num(pu.alreadySaved, 0)),
      targetDate: isISODate(pu.targetDate) ? pu.targetDate : null,
      goalSavePct: Math.min(100, Math.max(0, Math.round(num(pu.goalSavePct, 100) / 5) * 5)),
    },
    fundingMode: raw.fundingMode === 'existing' ? 'existing' : 'fresh',
    savePct: Math.min(100, Math.max(10, num(raw.savePct, 35))),
    wishlist: Array.isArray(raw.wishlist)
      ? raw.wishlist.filter(isObj).slice(0, 200).map((w) => ({
          id: typeof w.id === 'string' ? w.id.slice(0, 64) : `w${Math.random().toString(36).slice(2)}`,
          name: text(w.name, 'Item'),
          price: num(w.price, 0),
          priority: (PRIO as readonly unknown[]).includes(w.priority) ? (w.priority as Priority) : 'medium',
          createdAt: num(w.createdAt, Date.now()),
          hasPhoto: w.hasPhoto === true,
          saved: Math.max(0, num(w.saved, 0)),
          targetDate: isISODate(w.targetDate) ? w.targetDate : null,
          log: Array.isArray(w.log)
            ? w.log
                .filter(isObj)
                .filter((l) => isISODate(l.date) && typeof l.amount === 'number' && Number.isFinite(l.amount))
                .slice(-200)
                .map((l) => ({ date: l.date as string, amount: l.amount as number }))
            : [],
        }))
      : [],
  };
}

export function loadPrivate(): PrivateState {
  try {
    const raw = localStorage.getItem(PRIVATE_KEY);
    return raw ? sanitizePrivate(JSON.parse(raw)) : defaultPrivate();
  } catch {
    return defaultPrivate();
  }
}

export function savePrivate(p: PrivateState) {
  try {
    localStorage.setItem(PRIVATE_KEY, JSON.stringify(p));
  } catch {
    /* storage blocked — keep working in memory */
  }
}

export function clearPrivate() {
  try {
    localStorage.removeItem(PRIVATE_KEY);
  } catch {
    /* ignore */
  }
}

// ---------- IndexedDB photo store ----------

const DB_NAME = 'shiftsplit-pay';
const STORE = 'wishlist-photos';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') return reject(new Error('IndexedDB unavailable'));
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDb();
  try {
    return await new Promise<T>((resolve, reject) => {
      const t = db.transaction(STORE, mode);
      const req = fn(t.objectStore(STORE));
      t.oncomplete = () => resolve(req.result);
      t.onerror = () => reject(t.error);
      t.onabort = () => reject(t.error);
    });
  } finally {
    db.close();
  }
}

export const putPhoto = (id: string, blob: Blob) => tx('readwrite', (s) => s.put(blob, id)).then(() => undefined);
export const getPhoto = (id: string) => tx<Blob | undefined>('readonly', (s) => s.get(id) as IDBRequest<Blob | undefined>);
export const deletePhoto = (id: string) => tx('readwrite', (s) => s.delete(id)).then(() => undefined);
export const clearPhotos = () => tx('readwrite', (s) => s.clear()).then(() => undefined);

/** Downscale to max 600px wide and re-encode as JPEG @ 0.75 entirely on-device. */
export async function compressImage(file: Blob, maxWidth = 600, quality = 0.75): Promise<Blob> {
  const img = await loadImage(file);
  const scale = Math.min(1, maxWidth / img.width);
  const w = Math.max(1, Math.round(img.width * scale));
  const h = Math.max(1, Math.round(img.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');
  ctx.fillStyle = '#ffffff'; // flatten transparent PNGs onto white for JPEG
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(img.source, 0, 0, w, h);
  if ('close' in img.source && typeof img.source.close === 'function') img.source.close();
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not encode image'))), 'image/jpeg', quality));
}

async function loadImage(file: Blob): Promise<{ source: CanvasImageSource & { close?: () => void }; width: number; height: number }> {
  if (typeof createImageBitmap === 'function') {
    try {
      // Respects EXIF orientation so phone photos are not sideways.
      const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
      return { source: bmp, width: bmp.width, height: bmp.height };
    } catch {
      /* fall through to <img> */
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const el = new Image();
    el.decoding = 'async';
    el.src = url;
    await el.decode();
    return { source: el, width: el.naturalWidth, height: el.naturalHeight };
  } finally {
    URL.revokeObjectURL(url);
  }
}
