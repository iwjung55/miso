import 'fake-indexeddb/auto';
import { beforeEach, expect, it } from 'vitest';
import * as db from './db';
import { DEFAULT_SETTINGS, eraseEverything, init, prepareImport, updateSettings } from './store';

const day = '2026-01-02';
const goal = { day, updatedAt: 5, motivation: '', title: 'Finish revision', reflection: '' };
const item = { id: 'custom-8', label: 'House tea', mg: 45, serving: 'cup', kind: 'tea', custom: true };
const file = (changes: object = {}) =>
  new File(
    [
      JSON.stringify({
        app: 'caffeine-tracker',
        format: 1,
        exportedAt: '2026-02-01T10:20:00Z',
        entries: [],
        goals: [goal],
        customDrinks: [item],
        settings: DEFAULT_SETTINGS,
        ...changes,
      }),
    ],
    'backup.json',
  );

beforeEach(async () => {
  await eraseEverything();
  await init();
  await updateSettings({ fixedPicks: true, bodyWeightKg: 75, acknowledgedAt: 5, lastExportAt: 8 });
});

it('reviews counts without committing, and merges the menu and log independently of preferences', async () => {
  const before = await db.exportAll();
  const review = await prepareImport(file());
  expect(review).toMatchObject({
    total: 2,
    counts: { goals: 1, customDrinks: 1 },
    exportedAt: Date.parse('2026-02-01T10:20:00Z'),
    preferences: { weight: false, personalized: true },
  });
  expect(JSON.stringify(review)).not.toContain(goal.title);
  expect(await db.exportAll()).toMatchObject({ goals: [], customDrinks: [], settings: before.settings });
  expect(await review.apply(false)).toEqual({ imported: 2, unchanged: 0, skipped: 0 });
  expect(await db.exportAll()).toMatchObject({ goals: [goal], customDrinks: [item], settings: before.settings });
  expect(await (await prepareImport(file())).apply(false)).toEqual({ imported: 0, unchanged: 2, skipped: 0 });
});

it('refuses the entire restore when preferences change, but a records-only restore still works', async () => {
  const review = await prepareImport(file());
  await updateSettings({ bedtimeMin: 1100 });
  await expect(review.apply(true)).rejects.toThrow(/Settings changed/);
  expect(await db.exportAll()).toMatchObject({ goals: [], customDrinks: [], settings: { bedtimeMin: 1100 } });
  expect((await review.apply(false)).imported).toBe(2);
  expect((await db.exportAll()).settings?.bedtimeMin).toBe(1100);
});

it('preserves this browser’s export date and notice during a deliberate settings restore', async () => {
  const review = await prepareImport(file({ customDrinks: [], goals: [] }));
  expect(review.total).toBe(0);
  await updateSettings({ acknowledgedAt: 222, lastExportAt: 223 });
  await review.apply(true);
  expect((await db.exportAll()).settings).toEqual({ ...DEFAULT_SETTINGS, acknowledgedAt: 222, lastExportAt: 223 });
});

it('invalidates an open review if another tab erases the log', async () => {
  const review = await prepareImport(file());
  await db.eraseAll();
  await expect(review.apply(false)).rejects.toThrow(db.ResetError);
  expect(await db.exportAll()).toMatchObject({ goals: [], customDrinks: [], settings: undefined });
});

it('counts duplicate dates once, takes the latest edit and rejects a malformed preference', async () => {
  const newest = { ...goal, title: 'Edited title', updatedAt: 9 };
  const review = await prepareImport(
    file({
      goals: [goal, newest, goal],
      customDrinks: [],
      settings: { ...DEFAULT_SETTINGS, fixedPicks: 'true' },
    }),
  );
  expect(review).toMatchObject({ total: 1, preferences: undefined, skipped: 3 });
  expect(await review.apply(true)).toEqual({ imported: 1, unchanged: 0, skipped: 3 });
  expect(await db.exportAll()).toMatchObject({ goals: [newest], settings: { fixedPicks: true, bodyWeightKg: 75 } });
});
