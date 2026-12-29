import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import * as db from './db';
import { dismissMorning, eraseEverything, importFile, init, saveGoal, saveRest } from './store';

const day = '2026-12-19';
const older = '2026-12-18';
const backup = (data: unknown) => new File([JSON.stringify(data)], 'backup.json');

describe('sleep check-in storage', () => {
  beforeEach(async () => {
    await eraseEverything();
    await init();
  });

  it('saves and removes ratings independently of drinks, goals and other days', async () => {
    await Promise.all([saveRest(day, 'rested'), saveRest(older, 'so-so'), saveGoal(day, { title: 'Write' })]);
    await init();
    await saveRest(day, null);
    const data = await db.exportAll();
    expect(data.entries).toEqual([]);
    expect(data.goals).toEqual([expect.objectContaining({ day, title: 'Write' })]);
    expect(data.rest).toEqual([expect.objectContaining({ day: older, rating: 'so-so' })]);
    await expect(saveRest('2026-02-31', 'tired')).rejects.toThrow();
  });

  it('erases dismissals and ratings, exports only ratings and merges without reverting edits', async () => {
    await dismissMorning(day);
    await saveRest(day, 'tired');
    const first = await db.exportAll();
    await saveRest(day, 'rested');
    const second = await db.exportAll();
    expect(first).not.toHaveProperty('dismissedMorning');
    expect(await db.getKV(db.KV.dismissedMorning)).toBe(day);
    await eraseEverything();
    expect(await db.getKV(db.KV.dismissedMorning)).toBeUndefined();
    expect(await db.getKV(db.KV.rest)).toBeUndefined();
    expect(await importFile(backup(first))).toEqual({ imported: 1, unchanged: 0, skipped: 0 });
    expect(await importFile(backup(second))).toEqual({ imported: 1, unchanged: 0, skipped: 0 });
    expect(await importFile(backup(first))).toEqual({ imported: 0, unchanged: 1, skipped: 0 });
    expect(await importFile(backup({ ...first, rest: undefined }))).toEqual({
      imported: 0,
      unchanged: 0,
      skipped: 0,
    });
    expect((await db.exportAll()).rest).toEqual(second.rest);
  });

  it('recognizes only valid dated reports and ignores unrelated metadata', async () => {
    const file = await db.exportAll();
    const valid = { day, rating: 'tired', updatedAt: Date.now() };
    const rest = [
      { ...valid, unrelated: true },
      null,
      5,
      { ...valid, day: '__proto__' },
      { ...valid, updatedAt: -3 },
      { ...valid, rating: 'other' },
    ];
    expect(await importFile(backup({ ...file, rest }))).toEqual({ imported: 1, unchanged: 0, skipped: 5 });
    expect(await importFile(backup({ ...file, rest: {} }))).toEqual({
      imported: 0,
      unchanged: 0,
      skipped: 1,
    });
    expect((await db.exportAll()).rest).toEqual([valid]);
  });
});

it('protects the answer a person saw against a stale removal, edit or recreation', async () => {
  await eraseEverything();
  await init();
  await saveRest(day, 'rested');
  const first = (await db.exportAll()).rest![0]!;
  expect(await saveRest(day, 'tired', first)).toBeNull();
  expect(await saveRest(day, null, first)).toMatch(/changed/);
  expect(await saveRest(day, 'so-so', null)).toMatch(/changed/);
  const second = (await db.exportAll()).rest![0]!;
  expect(second.rating).toBe('tired');
  expect(await saveRest(day, null, second)).toBeNull();
  expect(await saveRest(day, 'rested', second)).toMatch(/changed/);
  expect((await db.exportAll()).rest).toHaveLength(0);
});
