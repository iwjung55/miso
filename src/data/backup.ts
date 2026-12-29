import { validGuests } from '../lib/visit';
import { isScarf } from '../lib/miso';
import { validPins } from '../lib/shelf';
import { validFreeDay, type FreeDay } from '../freeDays';
import type { Entry, Settings } from './types';
import { caffeine, type CaffeineEntry } from '../metrics/caffeine';
import { DRINKS, type Drink } from '../metrics/caffeine/drinks';
import { validateEntry } from '../metrics/registry';
import { validRest, type Rest } from '../rest';
import { editGoal, goalError, type Goal } from '../goals';

const bounded = (n: number, min: number, max: number) => Number.isFinite(n) && n >= min && n <= max;
const clock = (n: number) => Number.isInteger(n) && bounded(n, 0, 1439);
const timestamp = (n: unknown): n is number =>
  typeof n === 'number' && Number.isSafeInteger(n) && bounded(n, 0, 8.64e15);
const text = (value: unknown, max: number): value is string =>
  typeof value === 'string' && value.trim() !== '' && value.length <= max;

/** Backup settings are a complete snapshot. Preserve local preferences if it is malformed. */
export function readSettings(s: Settings | undefined, custom: readonly Drink[] = []): Settings | undefined {
  // A retired shortcut must not invalidate an otherwise usable backup.
  if (Array.isArray(s?.pinnedDrinks) && s.pinnedDrinks.includes('caffeine-pill')) {
    s = { ...s, pinnedDrinks: s.pinnedDrinks.filter((id) => id !== 'caffeine-pill') };
  }
  if (
    !s ||
    s.v !== 1 ||
    !bounded(s.halfLifeHours, 2, 10) ||
    !clock(s.bedtimeMin) ||
    !clock(s.dayStartMin) ||
    !bounded(s.dailyLimitMg, 0, 600) ||
    !bounded(s.bedtimeTargetMg, 0, 100) ||
    (s.bodyWeightKg !== undefined && !bounded(s.bodyWeightKg, 30, 250)) ||
    (s.misoRoam !== undefined && typeof s.misoRoam !== 'boolean') ||
    (s.visitSeed !== undefined && (!Number.isInteger(s.visitSeed) || !bounded(s.visitSeed, 0, 999))) ||
    (s.visitingCats !== undefined && !validGuests(s.visitingCats)) ||
    (s.fixedPicks !== undefined && typeof s.fixedPicks !== 'boolean') ||
    (s.pinnedDrinks !== undefined && !validPins(s.pinnedDrinks, custom)) ||
    (s.weightUnit !== undefined && s.weightUnit !== 'kg' && s.weightUnit !== 'lb') ||
    (s.focusStartMin !== undefined && !clock(s.focusStartMin)) ||
    (s.focusEndMin !== undefined && !clock(s.focusEndMin))
  )
    return undefined;
  return {
    v: 1,
    halfLifeHours: s.halfLifeHours,
    bedtimeMin: s.bedtimeMin,
    dayStartMin: s.dayStartMin,
    dailyLimitMg: s.dailyLimitMg,
    bedtimeTargetMg: s.bedtimeTargetMg,
    bodyWeightKg: s.bodyWeightKg,
    weightUnit: s.weightUnit,
    fixedPicks: s.fixedPicks,
    ...(s.visitSeed !== undefined ? { visitSeed: s.visitSeed } : {}),
    ...(s.visitingCats?.length ? { visitingCats: [...s.visitingCats] } : {}),
    ...(s.misoRoam !== undefined ? { misoRoam: s.misoRoam } : {}),
    misoScarf: isScarf(s.misoScarf) ? s.misoScarf : undefined,
    pinnedDrinks: s.pinnedDrinks?.length ? [...s.pinnedDrinks] : undefined,
    focusStartMin: s.focusStartMin,
    focusEndMin: s.focusEndMin,
    acknowledgedAt: timestamp(s.acknowledgedAt) ? s.acknowledgedAt : undefined,
    lastExportAt: timestamp(s.lastExportAt) ? s.lastExportAt : undefined,
  };
}

function readEntry(e: Entry): CaffeineEntry | undefined {
  if (
    !e ||
    e.metric !== caffeine.id ||
    validateEntry(e) ||
    e.data.v !== 1 ||
    !text(e.id, 128) ||
    !text(e.tz, 128) ||
    !timestamp(e.createdAt) ||
    !timestamp(e.updatedAt) ||
    !timestamp(e.startAt) ||
    e.startAt > Date.now() + 60_000 ||
    !Number.isInteger(e.value) ||
    (e.data.drinkId !== undefined && !text(e.data.drinkId, 128))
  )
    return undefined;
  const { id, metric, startAt, tz, value, createdAt, updatedAt } = e;
  const { label, drinkId } = (e as CaffeineEntry).data;
  return { id, metric, startAt, tz, value, createdAt, updatedAt, data: { v: 1, label, drinkId } };
}

function readDrink(d: Drink): Drink | undefined {
  if (
    !d ||
    !text(d.id, 128) ||
    DRINKS.some((preset) => preset.id === d.id) ||
    !text(d.label, 60) ||
    !text(d.serving, 128) ||
    !Number.isInteger(d.mg) ||
    !bounded(d.mg, 1, 1000) ||
    !['coffee', 'tea', 'energy', 'soda', 'other'].includes(d.kind) ||
    (d.brand !== undefined && !text(d.brand, 128)) ||
    (d.range !== undefined &&
      (!Array.isArray(d.range) ||
        d.range.length !== 2 ||
        !bounded(d.range[0], 0, 1000) ||
        !bounded(d.range[1], d.range[0], 1000)))
  )
    return undefined;
  const { id, label, serving, mg, kind, brand, range } = d;
  return { id, label, serving, mg, kind, brand, range, custom: true };
}

export function readDrinks(rows: unknown): Drink[] {
  if (!Array.isArray(rows)) return [];
  const byId = new Map<string, Drink>();
  for (const row of rows) {
    const drink = readDrink(row);
    if (drink) byId.set(drink.id, drink);
  }
  return [...byId.values()];
}

export interface Backup {
  app: 'caffeine-tracker';
  format: 1;
  exportedAt: string;
  entries: Entry[];
  settings: Settings | undefined;
  customDrinks: Drink[];
  /** Absent on v1 backups created before the goal feature. */
  goals?: Goal[];
  rest?: Rest[];
  freeDays?: FreeDay[];
}

// A damaged file may contain several versions of one item. Compare the
// latest one with local storage once, regardless of its position in the file.
function latest<T extends { updatedAt: number }>(rows: T[], key: (row: T) => string): T[] {
  const unique = new Map<string, T>();
  for (const row of rows) {
    const id = key(row);
    const saved = unique.get(id);
    if (!saved || saved.updatedAt < row.updatedAt) unique.set(id, row);
  }
  return [...unique.values()];
}

export function readBackup(input: unknown) {
  const data = input as Partial<Backup>;
  if (data?.app !== 'caffeine-tracker' || data.format !== 1 || !Array.isArray(data.entries)) {
    throw new Error('That file wasn’t exported from this app, or it’s from a newer version.');
  }
  const entries = latest(
    data.entries.map(readEntry).filter((entry) => entry !== undefined),
    (row) => row.id,
  );
  const customDrinks = readDrinks(data.customDrinks);
  const settings = readSettings(data.settings, customDrinks);
  const goals = Array.isArray(data.goals)
    ? latest(
        data.goals.filter((g) => !goalError(g)).map((g) => editGoal(g.day, undefined, g, g.updatedAt)),
        (row) => row.day,
      )
    : [];
  const rest = Array.isArray(data.rest)
    ? latest(
        data.rest.filter(validRest).map(({ day, rating, updatedAt }) => ({ day, rating, updatedAt })),
        (row) => row.day,
      )
    : [];
  const freeDays = Array.isArray(data.freeDays)
    ? latest(
        data.freeDays
          .filter(validFreeDay)
          .map(({ day, start, end, updatedAt }) => ({ day, start, end, updatedAt })),
        (row) => row.day,
      )
    : [];
  let skipped = data.entries.length - entries.length;
  if (data.settings !== undefined && !settings) skipped++;
  if (data.freeDays !== undefined)
    skipped += Array.isArray(data.freeDays) ? data.freeDays.length - freeDays.length : 1;
  if (data.rest !== undefined) skipped += Array.isArray(data.rest) ? data.rest.length - rest.length : 1;
  if (data.goals !== undefined) skipped += Array.isArray(data.goals) ? data.goals.length - goals.length : 1;
  if (data.customDrinks !== undefined) {
    skipped += Array.isArray(data.customDrinks) ? data.customDrinks.length - customDrinks.length : 1;
  }
  const exportedAt = typeof data.exportedAt === 'string' ? Date.parse(data.exportedAt) : NaN;
  return {
    entries,
    goals,
    rest,
    freeDays,
    customDrinks,
    settings,
    skipped,
    exportedAt: timestamp(exportedAt) ? exportedAt : undefined,
  };
}
