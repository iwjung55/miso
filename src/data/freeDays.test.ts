import 'fake-indexeddb/auto';
import { beforeEach, it, expect } from 'vitest';
import * as db from './db';
import { dayBounds, matchesDay, validFreeDay, withoutConflicts } from '../freeDays';
import {
  correctDrink,
  eraseEverything,
  importFile,
  init,
  logCaffeine,
  markCaffeineFree,
  removeCaffeine,
  saveRest,
  undoCorrection,
  undoRemove,
  updateSettings,
} from './store';
import { logicalDayKey } from '../lib/time';

const day = '2025-10-31';
const reset = 240;
const { start, end } = dayBounds(day, reset);
const rows = async () => (await db.exportAll()).freeDays!;
const log = async (at: number) => (await logCaffeine({ at, label: 'Tea', mg: 40 })).entry!;
const backup = (value: unknown) => new File([JSON.stringify(value)], 'daymark.json');

beforeEach(async () => {
  await eraseEverything();
  await init();
});

it('only confirms a finished day, never creates an artificial drink, and can be cleared independently', async () => {
  expect(await markCaffeineFree(logicalDayKey(Date.now(), reset), reset)).toMatch(/finished/);
  expect(await markCaffeineFree('2025-02-31', reset)).toBeTruthy();
  expect(await markCaffeineFree(day, reset)).toBeNull();
  await saveRest(day, 'tired');
  const result = await db.exportAll();
  expect(result.entries).toEqual([]);
  expect(result.freeDays).toEqual([{ day, start, end, updatedAt: expect.any(Number) }]);
  expect(await markCaffeineFree(day, reset)).toMatch(/changed/);
  expect(await markCaffeineFree(day, reset, result.freeDays![0])).toBeNull();
  expect(await rows()).toEqual([]);
  expect((await db.exportAll()).rest?.[0]?.rating).toBe('tired');
});

it('respects the half-open interval and refuses to infer a zero after a deletion', async () => {
  await log(start - 1);
  await log(end);
  expect(await markCaffeineFree(day, reset)).toBeNull();
  const drink = await log(start);
  expect(await rows()).toEqual([]);
  expect(await markCaffeineFree(day, reset)).toMatch(/changed/);
  await removeCaffeine(drink);
  expect(await rows()).toEqual([]);
  expect(await markCaffeineFree(day, reset)).toBeNull();
  await undoRemove(drink);
  expect(await rows()).toEqual([]);
});

it('backfilling via correction or undo invalidates any overlapping mark', async () => {
  const original = await log(end);
  await markCaffeineFree(day, reset);
  const moved = (await correctDrink(original, { at: end - 1 })).entry!;
  expect(await rows()).toEqual([]);
  const next = logicalDayKey(end, reset);
  await markCaffeineFree(next, reset);
  expect(await rows()).toHaveLength(1);
  await undoCorrection(original, moved);
  expect(await rows()).toEqual([]);
});

it('a simultaneous confirmation and new drink cannot leave incompatible records', async () => {
  await Promise.all([markCaffeineFree(day, reset), log(start + 1000)]);
  expect(await rows()).toEqual([]);
  expect((await db.exportAll()).entries).toHaveLength(1);
});

it('changing the reset excludes a previous confirmation until the day matches again', async () => {
  await markCaffeineFree(day, reset);
  const saved = (await rows())[0]!;
  await updateSettings({ dayStartMin: 300 });
  expect(matchesDay(saved, day, 300)).toBe(false);
  expect(matchesDay(saved, day, reset)).toBe(true);
  expect(await markCaffeineFree(day, reset, saved)).toBeTruthy();
  expect(await markCaffeineFree(day, 300, saved)).toBeNull();
  expect(await rows()).toEqual([]);
});

it('exports and merges confirmations with v1 backups, erases them and excludes imported conflicts', async () => {
  await markCaffeineFree(day, reset);
  const file = await db.exportAll();
  await eraseEverything();
  expect(await rows()).toEqual([]);
  expect(await importFile(backup(file))).toEqual({ imported: 1, unchanged: 0, skipped: 0 });
  expect(await importFile(backup(file))).toEqual({ imported: 0, unchanged: 1, skipped: 0 });
  await importFile(backup({ ...file, freeDays: undefined }));
  expect(await rows()).toEqual(file.freeDays);
  const drink = await log(end);
  expect(
    await importFile(backup({ ...file, entries: [{ ...drink, startAt: start, updatedAt: drink.updatedAt + 1 }] })),
  ).toEqual({ imported: 1, unchanged: 0, skipped: 1 });
  expect(await rows()).toEqual([]);
  expect(await importFile(backup(file))).toEqual({ imported: 0, unchanged: 0, skipped: 1 });
});

it('rejects malformed, unfinished, impossible or misdated confirmations and strips unknown fields', async () => {
  const file = await db.exportAll();
  const row = { day, start, end, updatedAt: Date.now() };
  const freeDays = [
    null,
    { ...row, day: '__proto__' },
    { ...row, day: '2020-11-10' },
    { ...row, start: end },
    { ...row, updatedAt: start },
    { ...row, extra: 'private' },
  ];
  expect(await importFile(backup({ ...file, freeDays }))).toEqual({ imported: 1, unchanged: 0, skipped: 5 });
  expect(await rows()).toEqual([row]);
});

it('preserves clock changes and each end boundary without assuming a 24 hour day', () => {
  for (const key of ['2025-03-08', '2025-11-01', '2025-03-29', '2025-10-25', '2025-10-04']) {
    const row = { day: key, ...dayBounds(key, reset), updatedAt: Date.now() };
    expect(validFreeDay(row)).toBe(true);
    const days = { [key]: row };
    expect(withoutConflicts(days, row.end)).toBe(days);
    expect(withoutConflicts(days, row.end - 1)).toEqual({});
  }
});
