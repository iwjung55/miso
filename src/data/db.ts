import { readIOSDiary, writeIOSDiary, type DiaryTransaction } from './iosStorage';
import type { CareLog } from '../lib/care';
import { onErase, type HealthPreferences } from '../health/model';
import { withoutConflicts, type FreeDay, type FreeDays } from '../freeDays';
import { openDB, type DBSchema, type IDBPDatabase, type IDBPTransaction } from 'idb';
import type { CaffeineEntry } from '../metrics/caffeine';
import { findDrink, type Drink } from '../metrics/caffeine/drinks';
import type { Entry, Settings } from './types';
import type { Rest } from '../rest';
import type { Goal } from '../goals';
import { readDrinks, readSettings, type Backup } from './backup';

/**
 * Local-first storage in IndexedDB or the native iPhone diary.
 * Nothing is sent anywhere. This module is the only place that touches
 * storage, so a sync layer or a server can replace it later.
 */

interface TrackerDB extends DBSchema {
  entries: {
    key: string;
    value: Entry;
    indexes: { metric_startAt: [string, number] };
  };
  kv: {
    key: string;
    value: unknown;
  };
}

const DB_NAME = 'caffeine-tracker';
const DB_VERSION = 1;

let dbPromise: Promise<IDBPDatabase<TrackerDB>> | null = null;

function db(): Promise<IDBPDatabase<TrackerDB>> {
  dbPromise ??= openDB<TrackerDB>(DB_NAME, DB_VERSION, {
    upgrade(database) {
      const entries = database.createObjectStore('entries', { keyPath: 'id' });
      entries.createIndex('metric_startAt', ['metric', 'startAt']);
      database.createObjectStore('kv');
    },
    // A newer version of the app (another tab, or the installed app after an
    // update) needs to upgrade the schema: close our connection so it isn't
    // stalled, and reopen on next use.
    blocking(_current, _next, event) {
      (event.target as IDBDatabase).close();
      dbPromise = null;
    },
    terminated() {
      dbPromise = null;
    },
  });
  return dbPromise;
}

export async function listEntries(metric: string, from = 0, to = Number.MAX_SAFE_INTEGER): Promise<Entry[]> {
  if (import.meta.env.VITE_IOS === 'true') {
    return (await (await readIOSDiary()).entries.getAll())
      .filter((row) => row.metric === metric && row.startAt >= from && row.startAt <= to)
      .sort((a, b) => a.startAt - b.startAt);
  }
  const range = IDBKeyRange.bound([metric, from], [metric, to]);
  return (await db()).getAllFromIndex('entries', 'metric_startAt', range);
}

export async function putEntry(entry: Entry): Promise<void> {
  await changeEntry(entry.id, () => true, entry);
}

type LogTransaction = IDBPTransaction<TrackerDB, ['entries', 'kv'], 'readwrite'>;

// Capture the key when the user starts the action, before any file reads.
// A suspended tab can miss a broadcast, so compare again under the write lock.
export interface ResetGuard {
  key: string | undefined;
  refresh: () => Promise<void>;
}

export class ResetError extends Error {
  constructor() {
    super('Data was erased in another window. This action was cancelled.');
  }
}

async function readDiary() {
  if (import.meta.env.VITE_IOS === 'true') return readIOSDiary();
  const tx = (await db()).transaction(['entries', 'kv']);
  return { entries: tx.objectStore('entries'), kv: tx.objectStore('kv') };
}

function webTransaction(tx: LogTransaction): DiaryTransaction {
  const entries = tx.objectStore('entries');
  return {
    entries,
    kv: tx.objectStore('kv'),
    drinkKey(start, end) {
      const range = IDBKeyRange.bound(['caffeine', start], ['caffeine', end], false, true);
      return entries.index('metric_startAt').getKey(range);
    },
  };
}

async function write<T>(guard: ResetGuard | undefined, edit: (tx: DiaryTransaction) => Promise<T>): Promise<T> {
  async function perform(tx: DiaryTransaction) {
    if (guard && (await tx.kv.get(KV.resetKey)) !== guard.key) {
      await guard.refresh();
      throw new ResetError();
    }
    return edit(tx);
  }
  if (import.meta.env.VITE_IOS === 'true') return writeIOSDiary(perform);
  const tx = (await db()).transaction(['entries', 'kv'], 'readwrite');
  try {
    const value = await perform(webTransaction(tx));
    await tx.done;
    return value;
  } catch (error) {
    try { tx.abort(); } catch { /* Already completed. */ }
    await tx.done.catch(() => {});
    throw error;
  }
}

function hasDrink(tx: DiaryTransaction, row: FreeDay) {
  return tx.drinkKey(row.start, row.end);
}

/** Check both the expected confirmation and the log inside the same
 * transaction. A racing backfill always takes precedence. */
export async function confirmDay(
  day: string,
  expected: FreeDay | undefined,
  next: FreeDay | null,
  guard: ResetGuard,
) {
  return write(guard, async (tx) => {
    const kv = tx.kv;
    const days = ((await kv.get(KV.freeDays)) as FreeDays | undefined) ?? {};
    const current = days[day];
    const stale =
      current?.updatedAt !== expected?.updatedAt ||
      current?.start !== expected?.start ||
      current?.end !== expected?.end;
    if (stale || (next && (await hasDrink(tx, next)) !== undefined)) {
      return null;
    }
    if (next) days[day] = next;
    else delete days[day];
    await kv.put(days, KV.freeDays);
    return days;
  });
}

async function putLogRow(tx: DiaryTransaction, entry: Entry) {
  await tx.entries.put(entry);
  if (entry.metric !== 'caffeine') return;
  const kv = tx.kv;
  const days = (await kv.get(KV.freeDays)) as FreeDays | undefined;
  if (days) {
    const kept = withoutConflicts(days, entry.startAt);
    if (kept !== days) await kv.put(kept, KV.freeDays);
  }
}

/** Save the log and optional menu shortcut together. Identical custom
 * orders made in two windows get two log rows but share one shortcut. */
export async function insertDrink(input: CaffeineEntry, saveCustom: boolean, guard: ResetGuard) {
  return write(guard, async (tx) => {
    const kv = tx.kv;
    let entry = input;
    let customDrinks: Drink[] | undefined;
    if (saveCustom) {
      customDrinks = readDrinks(await kv.get(KV.customDrinks));
      const name = input.data.label.toLowerCase();
      let drink = customDrinks.find((d) => d.label.trim().toLowerCase() === name && d.mg === input.value);
      if (!drink) {
        drink = {
          id: 'custom-' + crypto.randomUUID(),
          label: input.data.label,
          mg: input.value,
          serving: 'your own',
          kind: 'other',
          custom: true,
        };
        customDrinks.push(drink);
        await kv.put(customDrinks, KV.customDrinks);
      }
      entry = { ...input, data: { ...input.data, label: drink.label, drinkId: drink.id } };
    }
    await putLogRow(tx, entry);
    return { entry, customDrinks };
  });
}

/** Check and change the same record in one transaction across all tabs.
 * A deletion leaves only one random undo token in KV, with no personal
 * contents or entry ID. Another deletion or a full erase invalidates it. */
export async function changeEntry(
  id: string,
  matches: (saved: Entry | undefined) => boolean,
  replacement: Entry | null,
  ticket?: string,
  guard?: ResetGuard,
): Promise<boolean> {
  if (replacement && replacement.id !== id) return false;
  return write(guard, async (tx) => {
    const entries = tx.entries;
    const kv = tx.kv;
    const previous = await entries.get(id);
    if (!matches(previous) || (ticket && replacement && (await kv.get(KV.lastDeletion)) !== ticket)) {
      return false;
    }
    if (replacement) {
      await putLogRow(tx, replacement);
      if (ticket) await kv.delete(KV.lastDeletion);
    } else {
      await entries.delete(id);
      if (ticket) await kv.put(ticket, KV.lastDeletion);
    }
    return true;
  });
}

export async function getKV<T>(key: string): Promise<T | undefined> {
  return (await (await readDiary()).kv.get(key)) as T | undefined;
}

/**
 * Serialize read + edit + write in IndexedDB, including across windows.
 * Using an in-memory snapshot here could overwrite another tab's edits.
 */
export async function updateKV<T>(
  key: string,
  fallback: T,
  edit: (current: T) => T,
  guard: ResetGuard,
): Promise<T> {
  return write(guard, async (tx) => {
    const kv = tx.kv;
    const current = ((await kv.get(key)) as T | undefined) ?? fallback;
    const next = edit(current);
    if (next !== current) await kv.put(next, key);
    return next;
  });
}

// A preset might be retired in a future release. A stale local shortcut
// must not reset unrelated preferences. File imports remain strict.
function storedSettings(saved: unknown, custom: Drink[]) {
  const current = saved as Settings | undefined;
  if (!Array.isArray(current?.pinnedDrinks)) return readSettings(current, custom);
  const pinnedDrinks = current.pinnedDrinks.filter((id) => findDrink(id, custom));
  return readSettings({ ...current, pinnedDrinks }, custom);
}

interface Menu {
  settings: Settings;
  customDrinks: Drink[];
}

/** A pin may reference a custom drink. Serialize checking both records with
 * writing either of them, including a concurrent removal in another tab. */
export async function updateMenu(
  fallback: Settings,
  edit: (current: Menu) => Menu,
  guard: ResetGuard,
): Promise<Menu> {
  return write(guard, async (tx) => {
    const kv = tx.kv;
    const [saved, drinks] = await Promise.all([kv.get(KV.settings), kv.get(KV.customDrinks)]);
    const customDrinks = readDrinks(drinks);
    const settings = storedSettings(saved, customDrinks) ?? fallback;
    const next = edit({ settings, customDrinks });
    if (next.settings !== settings) await kv.put(next.settings, KV.settings);
    if (next.customDrinks !== customDrinks) await kv.put(next.customDrinks, KV.customDrinks);
    return next;
  });
}

export const KV = {
  resetKey: 'resetKey',
  health: 'health',
  lastDeletion: 'lastDeletion',
  rest: 'rest',
  freeDays: 'freeDays',
  care: 'miso-care',
  dismissedMorning: 'dismissedMorning',
  goals: 'goals',
  settings: 'settings',
  customDrinks: 'customDrinks',
} as const;

export type ExportFile = Backup;

/** A foreground refresh or backup must represent a single instant. */
export async function readSnapshot() {
  const tx = await readDiary();
  const kv = tx.kv;
  const [entries, settings, customDrinks, goals, rest, freeDays, dismissedMorning, resetKey, health, care] = await Promise.all([
    tx.entries.getAll(),
    kv.get(KV.settings),
    kv.get(KV.customDrinks),
    kv.get(KV.goals),
    kv.get(KV.rest),
    kv.get(KV.freeDays),
    kv.get(KV.dismissedMorning),
    kv.get(KV.resetKey),
    kv.get(KV.health),
    kv.get(KV.care),
  ]);
  const menu = readDrinks(customDrinks);
  return {
    entries,
    settings: storedSettings(settings, menu),
    customDrinks: menu,
    freeDays: (freeDays as FreeDays | undefined) ?? {},
    rest: (rest as Record<string, Rest> | undefined) ?? {},
    goals: (goals as Record<string, Goal> | undefined) ?? {},
    care: (care as CareLog | undefined) ?? {},
    dismissedMorning: dismissedMorning as string | undefined,
    resetKey: resetKey as string | undefined,
    health: (health as HealthPreferences | undefined) ?? {},
  };
}

export async function exportAll(guard?: ResetGuard): Promise<ExportFile> {
  const snapshot = await readSnapshot();
  if (guard && snapshot.resetKey !== guard.key) {
    await guard.refresh();
    throw new ResetError();
  }
  return {
    app: 'caffeine-tracker',
    format: 1,
    exportedAt: new Date().toISOString(),
    entries: snapshot.entries,
    settings: snapshot.settings,
    customDrinks: snapshot.customDrinks,
    freeDays: Object.values(snapshot.freeDays),
    rest: Object.values(snapshot.rest),
    goals: Object.values(snapshot.goals),
  };
}

/**
 * Merge an export into this device. An entry is written only if it's new
 * here or the file's copy is newer (by updatedAt), so restoring an old
 * backup never reverts later edits. Custom drinks merge by id. Optional settings come
 * from the file, but this device keeps its own notice acknowledgment and
 * backup date. Drinks always supersede conflicting zero-day confirmations.
 */
export async function importAll(
  file: Pick<Backup, 'entries' | 'settings' | 'goals' | 'rest' | 'freeDays' | 'customDrinks'>,
  guard: ResetGuard,
  matchesPreferences: (saved: Settings | undefined) => boolean,
) {
  return write(guard, async (tx) => {
    const entries = tx.entries;
    const kv = tx.kv;
    // Resolve any conflict before the first write. The preview may have
    // been open for minutes while another tab changed the schedule.
    const currentDrinks = readDrinks(await kv.get(KV.customDrinks));
    if (file.settings) {
      const saved = storedSettings(await kv.get(KV.settings), currentDrinks);
      if (!matchesPreferences(saved)) {
        await guard.refresh();
        throw new Error(
          'Settings changed while you reviewed this file. Nothing was imported. Choose the file again.',
        );
      }
      await kv.put(
        { ...file.settings, acknowledgedAt: saved?.acknowledgedAt, lastExportAt: saved?.lastExportAt },
        KV.settings,
      );
    }
    let written = 0;
    for (const e of file.entries) {
      const existing = await entries.get(e.id);
      if (!existing || existing.updatedAt < e.updatedAt) {
        await entries.put(e);
        written++;
      }
    }
    // A morning rating and a private plan for the same day are independent.
    // An older backup should only fill gaps or replace older versions.
    async function mergeDays<T extends Goal | Rest>(key: string, rows?: T[]) {
      if (!rows?.length) return;
      const current = ((await kv.get(key)) as Record<string, T> | undefined) ?? {};
      for (const row of rows) {
        const existing = current[row.day];
        if (!existing || existing.updatedAt < row.updatedAt) {
          current[row.day] = row;
          written++;
        }
      }
      await kv.put(current, key);
    }
    await mergeDays(KV.goals, file.goals);
    await mergeDays(KV.rest, file.rest);
    // Test the final merged log, including drinks already on this device.
    const days = ((await kv.get(KV.freeDays)) as FreeDays | undefined) ?? {};
    let conflicts = 0;
    for (const day of Object.values(days)) {
      if ((await hasDrink(tx, day)) !== undefined) delete days[day.day];
    }
    for (const row of file.freeDays ?? []) {
      if ((await hasDrink(tx, row)) !== undefined) {
        conflicts++;
        continue;
      }
      const previous = days[row.day];
      if (!previous || previous.updatedAt < row.updatedAt) {
        days[row.day] = row;
        written++;
      }
    }
    await kv.put(days, KV.freeDays);
    if (file.customDrinks.length) {
      const known = new Set(currentDrinks.map((drink) => drink.id));
      const merged = [...currentDrinks, ...file.customDrinks.filter((d) => !known.has(d.id))];
      written += merged.length - currentDrinks.length;
      await kv.put(merged, KV.customDrinks);
    }
    return { written, conflicts };
  });
}

/** Erase everything this app stored on this device. */
export async function eraseAll(guard?: ResetGuard): Promise<string> {
  const key = crypto.randomUUID();
  return write(guard, async (tx) => {
    await tx.entries.clear();
    const kv = tx.kv;
    const pending = onErase(await kv.get(KV.health) as HealthPreferences | undefined);
    await kv.clear();
    // Retry provider sign-out on next launch if erased while offline.
    if (pending.unlink) await kv.put(pending, KV.health);
    // Never restore an old session. Never include this token in backups.
    await tx.kv.put(key, KV.resetKey);
    return key;
  });
}

/** Ask the browser not to evict our data under storage pressure (Safari's 7-day rule, etc.). */
export async function requestPersistence(): Promise<boolean> {
  if (import.meta.env.VITE_IOS === 'true') return true;
  try {
    if (!navigator.storage?.persist) return false;
    if (await navigator.storage.persisted()) return true;
    return await navigator.storage.persist();
  } catch {
    return false;
  }
}
