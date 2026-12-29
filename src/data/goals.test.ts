import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as db from './db';
import {
  DEFAULT_SETTINGS,
  eraseEverything,
  importFile,
  init,
  logCaffeine,
  removeCaffeine,
  removeGoal,
  saveCustomDrink,
  saveGoal,
  undoRemove,
  updateSettings,
} from './store';

const day = '2026-10-04';
const tomorrow = '2026-10-05';
const backup = (data: unknown) => new File([JSON.stringify(data)], 'backup.json');
const goals = async () => (await db.exportAll()).goals;

describe('goal storage', () => {
  beforeEach(async () => {
    await eraseEverything();
    await init();
  });
  afterEach(() => vi.unstubAllGlobals());

  it('supports checking in with no drinks, reloading, editing, clearing and deleting', async () => {
    expect(await saveGoal(day, { outcome: 'complete' })).toBeNull();
    await init();
    expect(
      await saveGoal(day, { title: 'Publish the essay', reflection: 'Published', outcome: undefined }),
    ).toBeNull();
    const data = await db.exportAll();
    expect(data.entries).toEqual([]);
    expect(data.goals).toEqual([
      {
        day,
        title: 'Publish the essay',
        reflection: 'Published',
        outcome: undefined,
        motivation: '',
        updatedAt: expect.any(Number),
      },
    ]);
    await removeGoal(day);
    expect(await goals()).toEqual([]);
  });

  it('refuses invalid changes without erasing a previous plan', async () => {
    await saveGoal(day, { title: 'Study' });
    const original = await goals();
    expect(await saveGoal('2026-02-31', { title: 'Invalid' })).toMatch(/day/);
    expect(await saveGoal(day, { title: ' ' })).toMatch(/goal/);
    expect(await saveGoal(day, { motivation: 'a'.repeat(121) })).toMatch(/motivation/);
    expect(await goals()).toEqual(original);
  });

  it('compares editor snapshots inside the write transaction including missing and deleted days', async () => {
    expect(await saveGoal(day, { title: 'First' }, null)).toBeNull();
    const original = (await goals())![0]!;
    expect(await saveGoal(day, { title: 'Other window' }, null)).toMatch(/changed/);
    const results = await Promise.all([
      saveGoal(day, { title: 'Writer one' }, original),
      saveGoal(day, { title: 'Writer two' }, original),
    ]);
    expect(results.filter((v) => v === null)).toHaveLength(1);
    expect(await removeGoal(day, original)).toMatch(/changed/);
    const current = (await goals())![0]!;
    expect(await saveGoal(day, { title: 'Collision' }, { ...current, title: 'Different text' })).toMatch(/changed/);
    expect(await removeGoal(day, current)).toBeNull();
    expect(await saveGoal(day, { outcome: 'partial' }, current)).toMatch(/changed/);
    expect(await goals()).toEqual([]);
  });

  it('merges overlapping edits and other days atomically', async () => {
    await Promise.all([
      saveGoal(day, { title: 'Write' }),
      saveGoal(tomorrow, { title: 'Revise' }),
      saveGoal(day, { outcome: 'partial' }),
      saveGoal(day, { motivation: 'Share my idea' }),
    ]);
    expect(await goals()).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ day, title: 'Write', outcome: 'partial', motivation: 'Share my idea' }),
        expect.objectContaining({ day: tomorrow, title: 'Revise' }),
      ]),
    );
    await removeGoal(day);
    expect(await goals()).toEqual([expect.objectContaining({ day: tomorrow })]);
  });

  it('merges new plans by day and timestamp, keeps newer local check-ins and accepts legacy files', async () => {
    await saveGoal(day, { title: 'Design' });
    const first = await db.exportAll();
    await saveGoal(day, { outcome: 'partial' });
    await saveGoal(tomorrow, { title: 'Publish' });
    const second = await db.exportAll();
    await eraseEverything();
    expect(await goals()).toEqual([]);
    expect(await importFile(backup(first))).toEqual({ imported: 1, unchanged: 0, skipped: 0 });
    expect(await importFile(backup(second))).toEqual({ imported: 2, unchanged: 0, skipped: 0 });
    expect(await importFile(backup(first))).toEqual({ imported: 0, unchanged: 1, skipped: 0 });
    expect(await importFile(backup({ ...first, goals: undefined }))).toEqual({
      imported: 0,
      unchanged: 0,
      skipped: 0,
    });
    expect(await goals()).toEqual(second.goals);
  });

  it('skips corrupt backup rows, preferences and custom drinks while recovering valid records', async () => {
    await saveGoal(day, { title: 'Write' });
    const { entry } = await logCaffeine({ label: 'Tea', mg: 47, at: Date.now() });
    const drink = await saveCustomDrink({ label: 'My tea', mg: 42, serving: 'cup', kind: 'tea' });
    const valid = await db.exportAll();
    const goal = valid.goals![0]!;
    await eraseEverything();
    await updateSettings({ halfLifeHours: 6.5 });
    const damaged = {
      ...valid,
      goals: [null, goal, { ...goal, day: '__proto__' }, { ...goal, title: {} }, { ...goal, outcome: 'unknown' }],
      entries: [
        null,
        entry,
        { ...entry, updatedAt: [] },
        { ...entry, startAt: 1e40 },
        { ...entry, data: { v: 2, label: 'Tea' } },
      ],
      settings: { ...DEFAULT_SETTINGS, halfLifeHours: 'oops' },
      customDrinks: [null, drink, { ...drink, mg: '500' }, { ...drink, label: {} }, { ...drink, id: 'espresso' }],
    };
    expect(await importFile(backup(damaged))).toEqual({ imported: 3, unchanged: 0, skipped: 13 });
    const restored = await db.exportAll();
    expect(restored.settings?.halfLifeHours).toBe(6.5);
    expect(restored.entries).toEqual(valid.entries);
    expect(restored.goals).toEqual(valid.goals);
    expect(restored.customDrinks).toEqual([drink]);
    expect(await importFile(backup({ ...valid, customDrinks: {}, goals: 'bad' }))).toEqual({
      imported: 0,
      unchanged: 1,
      skipped: 2,
    });
  });

  it('merges concurrent settings and clears personal details when resetting to defaults', async () => {
    await Promise.all([
      updateSettings({ bodyWeightKg: 72 }),
      updateSettings({ focusStartMin: 720, focusEndMin: 1080 }),
      updateSettings({ acknowledgedAt: 42 }),
    ]);
    expect((await db.exportAll()).settings).toMatchObject({
      bodyWeightKg: 72,
      focusStartMin: 720,
      acknowledgedAt: 42,
    });
    await updateSettings(DEFAULT_SETTINGS);
    expect((await db.exportAll()).settings).toMatchObject({ ...DEFAULT_SETTINGS, acknowledgedAt: 42 });
  });

  it('invalidates a pending undo when another window erases data', async () => {
    const { entry } = await logCaffeine({ label: 'Tea', mg: 47, at: Date.now() });
    await removeCaffeine(entry!.id);
    const other = new BroadcastChannel('caffeine-tracker');
    try {
      await db.eraseAll();
      // The channel delivers a broadcast to each recipient in order.
      const received = new Promise<void>((resolve) => {
        const probe = new BroadcastChannel('caffeine-tracker');
        probe.onmessage = () => {
          probe.close();
          resolve();
        };
      });
      other.postMessage('erased');
      await received;
      await undoRemove();
      expect((await db.exportAll()).entries).toEqual([]);
    } finally {
      other.close();
    }
  });

  it('erases records without breaking offline boot or other apps', async () => {
    const href = 'https://example.org/tracker/';
    const scope = new URL(import.meta.env.BASE_URL, href).href;
    const otherScope = scope + 'other/';
    const own = vi.fn();
    const other = vi.fn();
    const clear = vi.fn();
    vi.stubGlobal('location', { href });
    vi.stubGlobal('caches', {
      keys: async () => ['shell-legacy', `caffeine-tracker-${scope}:v2`, `caffeine-tracker-${otherScope}:v2`],
      delete: clear,
    });
    vi.stubGlobal('navigator', {
      serviceWorker: {
        getRegistrations: async () => [
          { scope, unregister: own },
          { scope: otherScope, unregister: other },
        ],
      },
    });
    await eraseEverything();
    expect(clear).not.toHaveBeenCalled();
    expect(own).not.toHaveBeenCalled();
    expect(other).not.toHaveBeenCalled();
  });
});
