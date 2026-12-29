import type { Entry } from './types';

// The same domain transactions run against IndexedDB in Safari and a protected
// file in the single-scene iPhone app. File URLs don't need browser storage.
export interface DiaryTransaction {
  entries: {
    get(id: string): Promise<Entry | undefined>;
    getAll(): Promise<Entry[]>;
    put(entry: Entry): Promise<unknown>;
    delete(id: string): Promise<void>;
    clear(): Promise<void>;
  };
  kv: {
    get(key: string): Promise<unknown>;
    put(value: unknown, key: string): Promise<unknown>;
    delete(key: string): Promise<void>;
    clear(): Promise<void>;
  };
  drinkKey(start: number, end: number): Promise<string | undefined>;
}

interface DiaryBridge {
  postMessage(request: { action: 'read' }): Promise<string>;
  postMessage(request: { action: 'write'; value: string }): Promise<boolean>;
}

interface StoredDiary {
  version: 1;
  entries: Entry[];
  kv: Record<string, unknown>;
}

function channel(): DiaryBridge {
  const bridge = (window as Window & { webkit?: { messageHandlers?: { demiDiary?: DiaryBridge } } })
    .webkit?.messageHandlers?.demiDiary;
  // Never silently fall back to an empty, ephemeral diary.
  if (!bridge) throw new Error('Demi storage unavailable');
  return bridge;
}

async function openDiary() {
  const bridge = channel();
  const source = await bridge.postMessage({ action: 'read' });
  const data: StoredDiary = source === '' ? { version: 1, entries: [], kv: {} } : JSON.parse(source);
  if (data?.version !== 1 || !Array.isArray(data.entries) || !data.kv ||
      typeof data.kv !== 'object' || Array.isArray(data.kv)) throw new Error('Unsupported diary');
  const entries = new Map(data.entries.map((entry) => [entry.id, entry]));
  if (entries.size !== data.entries.length || data.entries.some((row) => typeof row.id !== 'string'))
    throw new Error('Invalid diary');
  const kv = new Map(Object.entries(data.kv));
  const tx: DiaryTransaction = {
    entries: {
      get: async (id) => entries.get(id),
      getAll: async () => Array.from(entries.values()),
      put: async (entry) => { entries.set(entry.id, entry); },
      delete: async (id) => { entries.delete(id); },
      clear: async () => entries.clear(),
    },
    kv: {
      get: async (key) => kv.get(key),
      put: async (value, key) => { kv.set(key, value); },
      delete: async (key) => { kv.delete(key); },
      clear: async () => kv.clear(),
    },
    async drinkKey(start, end) {
      for (const row of entries.values()) {
        if (row.metric === 'caffeine' && row.startAt >= start && row.startAt < end) return row.id;
      }
    },
  };
  return {
    tx,
    async commit() {
      const value = JSON.stringify({ version: 1, entries: await tx.entries.getAll(), kv: Object.fromEntries(kv) });
      if (value !== source && (await bridge.postMessage({ action: 'write', value })) !== true)
        throw new Error('Diary save failed');
    },
  };
}

export async function readIOSDiary() {
  return (await openDiary()).tx;
}

// Acquire the write lock before opening the file. A failed edit is discarded
// and a failed native commit must never be acknowledged to the UI.
let previous = Promise.resolve();
export function writeIOSDiary<T>(edit: (tx: DiaryTransaction) => Promise<T>): Promise<T> {
  const result = previous.then(async () => {
    const diary = await openDiary();
    const value = await edit(diary.tx);
    await diary.commit();
    return value;
  });
  previous = result.then(() => {}, () => {});
  return result;
}
