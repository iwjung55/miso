import { markCare, type CareLog, type CareAction } from '../lib/care';
import { onErase, type HealthPreferences } from '../health/model';
import { dayBounds, validFreeDay, withoutConflicts, type FreeDay, type FreeDays } from '../freeDays';
import { useSyncExternalStore } from 'react';
import * as db from './db';
import { MAX_SHARE_BYTES, shareFile } from './iosShare';
import { readBackup, readDrinks } from './backup';
import { samePins, validPins } from '../lib/shelf';
import { sameGoal, editGoal, goalError, validDay, type Goal, type GoalPatch } from '../goals';
import { ratings, type Rating, type Rest } from '../rest';
import type { Entry, Settings } from './types';
import { caffeine, type CaffeineEntry, sameDrink, isCaffeineEntry } from '../metrics/caffeine';
import type { Drink } from '../metrics/caffeine/drinks';
import { validateEntry } from '../metrics/registry';
import {
  DEFAULT_BEDTIME_TARGET_MG,
  DEFAULT_DAILY_LIMIT_MG,
  DEFAULT_HALF_LIFE_HOURS,
} from '../metrics/caffeine/constants';
import { currentTimeZone, logicalDayKey } from '../lib/time';

/**
 * App state shared by the browser and iPhone storage adapters. Volumes are small
 * (a few thousand entries a year), so everything loads into memory and
 * every derived number is computed on read.
 */

export const DEFAULT_SETTINGS: Settings = {
  v: 1,
  halfLifeHours: DEFAULT_HALF_LIFE_HOURS,
  bedtimeMin: 23 * 60,
  dayStartMin: 4 * 60,
  dailyLimitMg: DEFAULT_DAILY_LIMIT_MG,
  // Resetting via a partial settings update must clear optional overrides too.
  fixedPicks: undefined,
  misoScarf: undefined,
  pinnedDrinks: undefined,
  focusStartMin: undefined,
  focusEndMin: undefined,
  weightUnit: undefined,
  bodyWeightKg: undefined,
  bedtimeTargetMg: DEFAULT_BEDTIME_TARGET_MG,
};

export interface AppState {
  status: 'loading' | 'ready' | 'error';
  error?: string;
  entries: CaffeineEntry[];
  goals: Record<string, Goal>;
  rest: Record<string, Rest>;
  freeDays: FreeDays;
  dismissedMorning?: string;
  care: CareLog;
  /** Invalidate active forms and any UI-held undo actions across tabs on erase. */
  eraseGeneration: number;
  health: HealthPreferences;
  settings: Settings;
  customDrinks: Drink[];
  /** null until the browser answers. */
  persisted: boolean | null;
  /** Most recently deleted entry, kept for one undo. */
  lastRemoved?: { entry: CaffeineEntry; ticket: string };
}

let state: AppState = {
  status: 'loading',
  entries: [],
  goals: {},
  rest: {},
  freeDays: {},
  care: {},
  eraseGeneration: 0,
  health: {},
  settings: DEFAULT_SETTINGS,
  customDrinks: [],
  persisted: null,
};

const listeners = new Set<() => void>();

function set(patch: Partial<AppState>) {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function useAppState(): AppState {
  return useSyncExternalStore(subscribe, () => state);
}

const byTime = (a: Entry, b: Entry) => a.startAt - b.startAt;

/**
 * Keeps every open window of the app in step: a browser tab and the
 * installed home-screen app share one IndexedDB but each holds its own
 * in-memory copy. After any write we announce it; the others re-read.
 */
const channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('caffeine-tracker');
(channel as unknown as { unref?: () => void } | null)?.unref?.(); // don't keep Node (tests) alive
channel?.addEventListener('message', refresh);
const announce = () => channel?.postMessage('changed');

let resetKey: string | undefined;
// Only the last custom drink deletion is undoable in this window.
let removedPin: { id: string; before: string[]; after: string[] } | undefined;
const guard = (): db.ResetGuard => ({ key: resetKey, refresh: load });

export function refresh() {
  if (state.status === 'ready') void load().catch(() => {});
}

async function load(): Promise<void> {
  const generation = state.eraseGeneration;
  const { entries, settings, resetKey: savedKey, ...other } = await db.readSnapshot();
  if (generation !== state.eraseGeneration) return;
  const reset = state.status === 'ready' && savedKey !== resetKey;
  resetKey = savedKey;
  if (reset) removedPin = undefined;
  set({
    status: 'ready',
    entries: entries.filter(isCaffeineEntry).sort(byTime),
    settings: settings ?? DEFAULT_SETTINGS,
    ...other,
    ...(reset ? { lastRemoved: undefined, eraseGeneration: generation + 1 } : {}),
  });
}

export async function init(): Promise<void> {
  try {
    await load();
    set({ persisted: await db.requestPersistence() });
  } catch (err) {
    set({
      status: 'error',
      error:
        err instanceof Error && /indexedDB|IDB/i.test(err.message + err.name)
          ? 'This browser is blocking local storage (private mode can do this). Your entries can’t be saved here.'
          : import.meta.env.VITE_IOS === 'true'
            ? 'Couldn’t open your diary. Unlock your iPhone and try again.'
            : 'Couldn’t open your saved data. Reload the page to try again.',
    });
  }
}

export interface LogInput {
  label: string;
  mg: number;
  at: number;
  drinkId?: string;
  saveCustom?: boolean;
}

export type LogResult = { entry: CaffeineEntry; error?: undefined } | { entry?: undefined; error: string };

/** Validate and save a caffeine entry. */
export async function logCaffeine(input: LogInput): Promise<LogResult> {
  const now = Date.now();
  const candidate: CaffeineEntry = {
    id: crypto.randomUUID(),
    metric: caffeine.id,
    startAt: Math.round(input.at),
    tz: currentTimeZone(),
    value: Math.round(input.mg),
    data: { v: 1, label: input.label.trim(), ...(input.drinkId ? { drinkId: input.drinkId } : {}) },
    createdAt: now,
    updatedAt: now,
  };
  const problem =
    validateEntry(candidate) ?? (candidate.startAt > now + 60_000 ? 'That time is in the future' : null);
  if (problem) return { error: problem };
  const { entry, customDrinks } = await db.insertDrink(candidate, !!input.saveCustom, guard());
  set({
    customDrinks: customDrinks ?? state.customDrinks,
    entries: [...state.entries, entry].sort(byTime),
    freeDays: withoutConflicts(state.freeDays, entry.startAt),
  });
  announce();
  return { entry };
}

type DrinkPatch = { label?: string; mg?: number; at?: number };
const changedDrink = 'This drink changed or was removed. Your log has been refreshed.';
const expiredUndo = 'This deletion can no longer be undone. Your log has been refreshed.';

/** A correction and its undo both check the exact row being replaced. */
async function replaceDrink(original: CaffeineEntry, next: CaffeineEntry): Promise<LogResult> {
  const problem = validateEntry(next) ?? (next.startAt > Date.now() + 60_000 ? 'That time is in the future' : null);
  if (problem) return { error: problem };
  const saved = await db.changeEntry(original.id, (row) => sameDrink(original, row), next, undefined, guard());
  if (!saved) {
    await load();
    return { error: changedDrink };
  }
  const entries = state.entries.slice();
  const index = entries.findIndex((e) => e.id === next.id);
  if (index < 0) entries.push(next);
  else entries[index] = next;
  set({ entries: entries.sort(byTime), freeDays: withoutConflicts(state.freeDays, next.startAt) });
  announce();
  return { entry: next };
}

export function correctDrink(original: CaffeineEntry, patch: DrinkPatch): Promise<LogResult> {
  const label = patch.label?.trim() ?? original.data.label;
  return replaceDrink(original, {
    ...original,
    startAt: patch.at === undefined ? original.startAt : Math.round(patch.at),
    value: patch.mg === undefined ? original.value : Math.round(patch.mg),
    // A renamed drink is no longer a reliable vote for the original preset.
    data: label === original.data.label ? original.data : { v: 1, label },
    updatedAt: Math.max(Date.now(), original.updatedAt + 1),
  });
}

export async function undoCorrection(original: CaffeineEntry, corrected: CaffeineEntry): Promise<string | null> {
  if (original.id !== corrected.id) return changedDrink;
  const result = await replaceDrink(corrected, {
    ...original,
    updatedAt: Math.max(Date.now(), corrected.updatedAt + 1),
  });
  return result.error ?? null;
}

export async function updateCaffeine(id: string, patch: DrinkPatch): Promise<string | null> {
  const current = state.entries.find((e) => e.id === id);
  return current ? ((await correctDrink(current, patch)).error ?? null) : 'That entry no longer exists';
}

export async function removeCaffeine(target: string | CaffeineEntry, allowRestore = true): Promise<string | null> {
  const entry = typeof target === 'string' ? state.entries.find((e) => e.id === target) : target;
  if (!entry) return changedDrink;
  const ticket = allowRestore ? crypto.randomUUID() : undefined;
  if (!(await db.changeEntry(entry.id, (row) => sameDrink(entry, row), null, ticket, guard()))) {
    await load();
    return changedDrink;
  }
  set({
    entries: state.entries.filter((e) => e.id !== entry.id),
    lastRemoved: ticket ? { entry, ticket } : undefined,
  });
  announce();
  return null;
}

export async function undoRemove(expected?: CaffeineEntry): Promise<string | null> {
  const removed = state.lastRemoved;
  if (!removed || (expected && !sameDrink(expected, removed.entry)))
    return 'This deletion can no longer be undone.';
  const { entry, ticket } = removed;
  // Restoring a drink also retires snapshots held before its deletion.
  const restored = { ...entry, updatedAt: Math.max(Date.now(), entry.updatedAt + 1) };
  const ok = await db
    .changeEntry(entry.id, (row) => !row, restored, ticket, guard())
    .catch((error) => {
      if (error instanceof db.ResetError) return false;
      throw error;
    });
  if (state.lastRemoved === removed) set({ lastRemoved: undefined });
  if (!ok) {
    await load();
    return expiredUndo;
  }
  set({
    entries: [...state.entries.filter((e) => e.id !== entry.id), restored].sort(byTime),
    freeDays: withoutConflicts(state.freeDays, restored.startAt),
  });
  announce();
  return null;
}

/** Pass the snapshot the editor saw, or null for a new goal. Other
 * programmatic patches can omit it to merge against the current row. */
async function writeGoal(day: string, patch: GoalPatch | null, expected?: Goal | null): Promise<string | null> {
  if (!validDay(day)) return 'Choose a valid day.';
  let problem: string | null = null;
  try {
    const goals = await db.updateKV<Record<string, Goal>>(
      db.KV.goals,
      {},
      (current) => {
        if (expected !== undefined && !sameGoal(current[day], expected ?? undefined)) {
          problem = 'This day changed in another window. Review the latest version before saving.';
          return current;
        }
        const next = { ...current };
        if (patch === null) delete next[day];
        else {
          next[day] = editGoal(day, current[day], patch, Date.now());
          problem = goalError(next[day]);
        }
        return problem ? current : next;
      },
      guard(),
    );
    set({ goals });
    if (!problem) announce();
    return problem;
  } catch (error) {
    if (error instanceof db.ResetError) return error.message;
    return 'Couldn’t save this change. Check available storage and try again.';
  }
}
export function saveGoal(day: string, patch: GoalPatch, expected?: Goal | null) {
  return writeGoal(day, patch, expected);
}
export function removeGoal(day: string, expected?: Goal) {
  return writeGoal(day, null, expected);
}

export async function markCaffeineFree(day: string, reset: number, expected?: FreeDay): Promise<string | null> {
  if (!validDay(day) || reset !== state.settings.dayStartMin) return 'Check the tracking date and try again.';
  const next = expected ? null : { day, ...dayBounds(day, reset), updatedAt: Date.now() };
  if (next && !validFreeDay(next)) return 'Choose a finished tracking day.';
  const freeDays = await db.confirmDay(day, expected, next, guard());
  if (!freeDays) {
    await load();
    return 'This day changed. Check the latest log and try again.';
  }
  set({ freeDays });
  announce();
  return null;
}

export async function saveRest(day: string, rating: Rating | null, expected?: Rest | null): Promise<string | null> {
  if (!validDay(day) || (rating !== null && !ratings.includes(rating))) throw new Error('Invalid sleep check-in.');
  let changed = false;
  const rest = await db.updateKV<Record<string, Rest>>(
    db.KV.rest,
    {},
    (current) => {
      const saved = current[day];
      // A stale toggle must never clear a more recent morning answer.
      if (
        expected !== undefined &&
        (saved?.updatedAt !== expected?.updatedAt || saved?.rating !== expected?.rating)
      ) {
        changed = true;
        return current;
      }
      const next = { ...current };
      if (rating === null) delete next[day];
      else next[day] = { day, rating, updatedAt: Math.max(Date.now(), (saved?.updatedAt ?? 0) + 1) };
      return next;
    },
    guard(),
  );
  set({ rest });
  if (changed) return 'This rating changed in another window. Review it before trying again.';
  announce();
  return null;
}

// One atomic, idempotent touch per action and day across open windows.
// This device-only game state is excluded from health files and backups.
export async function tendMiso(action: CareAction) {
  const day = logicalDayKey(Date.now(),state.settings.dayStartMin);
  const care = await db.updateKV(db.KV.care, {} as CareLog, log=>markCare(log,day,action),guard());
  set({care});
  announce();
}

/** Hide this morning's prompt on this device. Never included in backups. */
export async function dismissMorning(day: string): Promise<void> {
  if (!validDay(day)) return;
  await db.updateKV(db.KV.dismissedMorning, '', () => day, guard());
  set({ dismissedMorning: day });
  announce();
}

export async function updateSettings(patch: Partial<Settings>, session = guard()): Promise<void> {
  const menu = await db.updateMenu(
    DEFAULT_SETTINGS,
    (current) => {
      const settings = { ...current.settings, ...patch };
      if (patch.pinnedDrinks !== undefined) {
        if (!validPins(patch.pinnedDrinks, current.customDrinks)) throw new Error('These pins are unavailable.');
        settings.pinnedDrinks = patch.pinnedDrinks.length ? [...patch.pinnedDrinks] : undefined;
      }
      return { ...current, settings };
    },
    session,
  );
  set(menu);
  announce();
}

/** Both Save and Undo compare the order the editor actually saw. Other
 * settings may have changed since the editor opened and must survive. */
export async function savePins(ids: string[], previous: string[]): Promise<string | null> {
  const invalid = 'Choose up to six different drinks from your current menu.';
  if (!Array.isArray(ids) || !Array.isArray(previous)) return invalid;
  const pins = [...ids];
  const expected = [...previous];
  let problem: string | null = null;
  try {
    const menu = await db.updateMenu(
      DEFAULT_SETTINGS,
      (current) => {
        if (!samePins(current.settings.pinnedDrinks, expected)) {
          problem = 'Your favorites changed in another window. Review them before saving.';
        } else if (!validPins(pins, current.customDrinks)) {
          problem = invalid;
        }
        if (problem || samePins(pins, expected)) return current;
        return { ...current, settings: { ...current.settings, pinnedDrinks: pins.length ? pins : undefined } };
      },
      guard(),
    );
    set(menu);
    if (!problem) announce();
    return problem;
  } catch (e) {
    if (e instanceof db.ResetError) return e.message;
    return 'Couldn’t save your favorites. Check available storage and try again.';
  }
}

// Reset and its undo replace all preferences. Keep this browser's notice
// and backup metadata, even if another window changed it in the meantime.
const preferenceKeys = (Object.keys(DEFAULT_SETTINGS) as (keyof Settings)[]).filter(
  (key) => key !== 'pinnedDrinks',
);

const samePreferences = (a: Settings, b: Settings) =>
  samePins(a.pinnedDrinks, b.pinnedDrinks) && preferenceKeys.every((key) => a[key] === b[key]);

// A diary restore can replace offline visits. A model reset never should.
const sameBackupPreferences = (a: Settings, b: Settings) =>
  samePreferences(a, b) && a.visitSeed === b.visitSeed && a.misoRoam === b.misoRoam && samePins(a.visitingCats, b.visitingCats);

async function replacePreferences(expected: Settings, next: Settings): Promise<string | null> {
  let conflict = false;
  const menu = await db.updateMenu(
    DEFAULT_SETTINGS,
    (current) => {
      if (
        !samePreferences(current.settings, expected) ||
        !validPins(next.pinnedDrinks ?? [], current.customDrinks)
      ) {
        conflict = true;
        return current;
      }
      return {
        ...current,
        settings: {
          ...next,
          pinnedDrinks: next.pinnedDrinks?.slice(),
          visitSeed: current.settings.visitSeed,
          visitingCats: current.settings.visitingCats,
          misoRoam: current.settings.misoRoam,
          acknowledgedAt: current.settings.acknowledgedAt,
          lastExportAt: current.settings.lastExportAt,
        },
      };
    },
    guard(),
  );
  set(menu);
  if (conflict) return 'Settings changed. Your latest choices were kept.';
  announce();
  return null;
}

export const resetPreferences = (previous: Settings) => replacePreferences(previous, DEFAULT_SETTINGS);
export const undoPreferenceReset = (previous: Settings) => replacePreferences(DEFAULT_SETTINGS, previous);

export async function saveCustomDrink(drink: Omit<Drink, 'id' | 'custom'>): Promise<Drink> {
  const saved: Drink = { ...drink, id: `custom-${crypto.randomUUID()}`, custom: true };
  await restoreCustomDrink(saved);
  return saved;
}

/** Put back a removed "usual" (undo). */
export async function restoreCustomDrink(drink: Drink): Promise<void> {
  const undo = removedPin?.id === drink.id ? removedPin : undefined;
  const menu = await db.updateMenu(
    DEFAULT_SETTINGS,
    (current) => {
      if (current.customDrinks.some((d) => d.id === drink.id)) return current;
      if (!readDrinks([drink]).length) throw new Error('Invalid custom drink.');
      const customDrinks = [...current.customDrinks, drink];
      const settings =
        undo && samePins(current.settings.pinnedDrinks, undo.after)
          ? { ...current.settings, pinnedDrinks: undo.before }
          : current.settings;
      return { customDrinks, settings };
    },
    guard(),
  );
  if (undo === removedPin) removedPin = undefined;
  set(menu);
  announce();
}

export async function removeCustomDrink(id: string): Promise<void> {
  let undo: typeof removedPin;
  const menu = await db.updateMenu(
    DEFAULT_SETTINGS,
    (current) => {
      const customDrinks = current.customDrinks.filter((d) => d.id !== id);
      if (customDrinks.length === current.customDrinks.length) return current;
      const before = current.settings.pinnedDrinks;
      if (!before?.includes(id)) return { ...current, customDrinks };
      const after = before.filter((pin) => pin !== id);
      undo = { id, before, after };
      return { customDrinks, settings: { ...current.settings, pinnedDrinks: after.length ? after : undefined } };
    },
    guard(),
  );
  removedPin = undo;
  set(menu);
  announce();
}

/** Download everything as JSON. Also the future sync/import format. */
export async function downloadExport(): Promise<boolean> {
  const session = guard();
  const data = await db.exportAll(session);
  const native = import.meta.env.VITE_IOS === 'true';
  const blob = new Blob([JSON.stringify(data, null, native ? undefined : 2)], { type: 'application/json' });
  const name = `caffeine-log-${logicalDayKey(Date.parse(data.exportedAt), 0)}.json`;
  if (native) {
    if (blob.size > MAX_SHARE_BYTES) throw new RangeError('This backup exceeds the 24 MB sharing limit. Your diary is unchanged.');
    if (!(await shareFile(new File([blob], name, { type: blob.type })))) return false;
  } else {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1_000);
  }
  await updateSettings({ lastExportAt: Date.now() }, session);
  return true;
}

export interface ImportReport {
  /** New or newer log rows, goals, ratings, confirmed days and menu items written. */
  imported: number;
  /** Already here in the same or a newer version. */
  unchanged: number;
  /** Unreadable rows or zero-day confirmations contradicted by drinks. */
  skipped: number;
}

export type BackupReview = Awaited<ReturnType<typeof prepareImport>>;

/** Read once. Keep the validated rows and the original erase guard together
 * until the person has decided whether to merge and replace preferences. */
export async function prepareImport(file: File) {
  if (file.size > MAX_SHARE_BYTES) {
    throw new RangeError('This file is too large. Choose a Demi JSON backup of 24 MB or less.');
  }
  const session = guard();
  const previous = state.settings;
  let parsed: unknown;
  try {
    parsed = JSON.parse(await file.text());
  } catch {
    throw new Error('That file isn’t valid JSON. Choose a file exported from this app.');
  }
  const backup = readBackup(parsed);
  const { entries, goals, rest, freeDays, customDrinks, settings, skipped, exportedAt } = backup;
  const counts = {
    entries: entries.length,
    goals: goals.length,
    rest: rest.length,
    freeDays: freeDays.length,
    customDrinks: customDrinks.length,
  };
  const total = Object.values(counts).reduce((sum, n) => sum + n, 0);
  return {
    counts,
    total,
    skipped,
    exportedAt,
    preferences: settings && { weight: settings.bodyWeightKg !== undefined, personalized: !settings.fixedPicks },
    async apply(includeSettings: boolean): Promise<ImportReport> {
      const { written, conflicts } = await db.importAll(
        includeSettings ? backup : { ...backup, settings: undefined },
        session,
        (current) => sameBackupPreferences(current ?? DEFAULT_SETTINGS, previous),
      );
      await load();
      announce();
      return {
        imported: written,
        unchanged: total - written - conflicts,
        skipped: skipped + conflicts,
      };
    },
  };
}

/** Programmatic full restore. The UI always reviews the file before applying. */
export async function importFile(file: File): Promise<ImportReport> {
  return (await prepareImport(file)).apply(true);
}

/**
 * Backup state for the header lamp. Amber only for a real risk: the
 * browser hasn't promised to keep our data, there's a log worth losing,
 * and no export in the last 14 days.
 */
export function backupStatus(s: AppState, now: number): 'persisted' | 'local' | 'needs-backup' {
  if (s.persisted) return 'persisted';
  const fresh = s.settings.lastExportAt !== undefined && now - s.settings.lastExportAt < 14 * 86_400_000;
  return s.entries.length +
    Object.keys(s.goals).length +
    Object.keys(s.rest).length +
    Object.keys(s.freeDays).length >=
    5 && !fresh
    ? 'needs-backup'
    : 'local';
}

function clearLocalState() {
  removedPin = undefined;
  set({
    health: onErase(state.health),
    entries: [],
    goals: {},
    rest: {},
    freeDays: {},
    care: {},
    dismissedMorning: undefined,
    settings: DEFAULT_SETTINGS,
    customDrinks: [],
    lastRemoved: undefined,
    eraseGeneration: state.eraseGeneration + 1,
  });
}

export async function eraseEverything(): Promise<void> {
  resetKey = await db.eraseAll(guard());
  clearLocalState();
  channel?.postMessage('erased');
  await load();
  // The service worker and static shell contain no personal data. Keep
  // them installed so a reset never strands the user offline.
}

export async function acknowledgeNotice(): Promise<void> {
  await updateSettings({ acknowledgedAt: Date.now() });
}


export async function updateHealth(edit: (current: HealthPreferences) => HealthPreferences) {
  const health = await db.updateKV(db.KV.health, {} as HealthPreferences, edit, guard());
  set({ health });
  announce();
  return health;
}
