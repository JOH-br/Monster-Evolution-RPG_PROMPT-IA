/** Minimal key/value persistence, so game logic never touches localStorage directly. */
export interface KeyValueStore {
  get(key: string): string | null;
  set(key: string, value: string): void;
  remove(key: string): void;
}

export function memoryStore(initial: Record<string, string> = {}): KeyValueStore {
  const data = new Map(Object.entries(initial));
  return {
    get: (key) => data.get(key) ?? null,
    set: (key, value) => void data.set(key, value),
    remove: (key) => void data.delete(key),
  };
}

/** localStorage when available (it can throw in private mode); in-memory otherwise. */
export function browserStore(): KeyValueStore {
  try {
    const probe = '__mer_probe__';
    window.localStorage.setItem(probe, '1');
    window.localStorage.removeItem(probe);
    return {
      get: (key) => window.localStorage.getItem(key),
      set: (key, value) => {
        try {
          window.localStorage.setItem(key, value);
        } catch {
          /* quota or private mode: keep playing without persistence */
        }
      },
      remove: (key) => window.localStorage.removeItem(key),
    };
  } catch {
    return memoryStore();
  }
}
