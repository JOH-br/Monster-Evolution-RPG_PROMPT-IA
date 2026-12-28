import type { KeyValueStore } from '../core/storage';

/**
 * The player's profile (phase 22): one per device, shared by every save slot. It keeps the
 * achievements (with when and with which monster), lifetime counters, sets (cores and bases
 * hatched, villagers met) and the cosmetics chosen. The sandbox never writes here.
 */
export interface Unlock {
  /** Epoch ms. */
  at: number;
  monster: string;
}

export interface Profile {
  v: 1;
  unlocked: Record<string, Unlock>;
  counters: Record<string, number>;
  sets: Record<string, string[]>;
  title: string | null;
  frame: string | null;
  palette: string | null;
}

export const PROFILE_KEY = 'mer.profile.v1';

export const emptyProfile = (): Profile => ({ v: 1, unlocked: {}, counters: {}, sets: {}, title: null, frame: null, palette: null });

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const shortText = (v: unknown, max = 40): string | null => (typeof v === 'string' && v.length > 0 && v.length <= max ? v : null);

/** Accepts anything stored and returns a valid profile (bad parts are dropped). */
export function sanitizeProfile(raw: unknown): Profile {
  const p = emptyProfile();
  if (!isRecord(raw)) return p;
  if (isRecord(raw.unlocked))
    for (const [id, u] of Object.entries(raw.unlocked).slice(0, 200)) {
      if (!shortText(id) || !isRecord(u)) continue;
      const at = typeof u.at === 'number' && Number.isFinite(u.at) ? u.at : 0;
      p.unlocked[id] = { at, monster: shortText(u.monster, 40) ?? '' };
    }
  if (isRecord(raw.counters))
    for (const [k, n] of Object.entries(raw.counters).slice(0, 100))
      if (shortText(k) && typeof n === 'number' && Number.isFinite(n) && n >= 0) p.counters[k] = Math.min(1e9, Math.floor(n));
  if (isRecord(raw.sets))
    for (const [k, list] of Object.entries(raw.sets).slice(0, 40))
      if (shortText(k) && Array.isArray(list)) p.sets[k] = [...new Set(list.map((x) => shortText(x)).filter((x): x is string => !!x))].slice(0, 100);
  p.title = shortText(raw.title);
  p.frame = shortText(raw.frame);
  p.palette = shortText(raw.palette);
  return p;
}

export function loadProfile(store: KeyValueStore): Profile {
  const text = store.get(PROFILE_KEY);
  if (!text) return emptyProfile();
  try {
    return sanitizeProfile(JSON.parse(text));
  } catch {
    return emptyProfile();
  }
}

export function saveProfile(store: KeyValueStore, p: Profile): void {
  store.set(PROFILE_KEY, JSON.stringify(p));
}

export const counter = (p: Profile, key: string): number => p.counters[key] ?? 0;

export function bump(p: Profile, key: string, n = 1): void {
  p.counters[key] = Math.min(1e9, counter(p, key) + n);
}

/** Adds to a set; true when it was new. */
export function addToSet(p: Profile, key: string, value: string): boolean {
  const list = (p.sets[key] ??= []);
  if (list.includes(value)) return false;
  list.push(value);
  return true;
}

export const setSize = (p: Profile, key: string): number => p.sets[key]?.length ?? 0;

/** Achievements kept in old saves (before phase 22) move into the profile, dated "earlier". */
export function importLegacy(p: Profile, ids: readonly string[], monster: string): number {
  let n = 0;
  for (const id of ids)
    if (!p.unlocked[id]) {
      p.unlocked[id] = { at: 0, monster };
      n++;
    }
  return n;
}
