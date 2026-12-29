import 'fake-indexeddb/auto';
import { beforeEach, expect, it } from 'vitest';
import { DEFAULT_QUICK_IDS } from '../metrics/caffeine/drinks';
import * as db from './db';
import {
  DEFAULT_SETTINGS,
  eraseEverything,
  importFile,
  init,
  prepareImport,
  removeCustomDrink,
  resetPreferences,
  restoreCustomDrink,
  saveCustomDrink,
  savePins,
  undoPreferenceReset,
  updateSettings,
} from './store';

const tea = () => saveCustomDrink({ label: 'House tea', mg: 30, serving: 'cup', kind: 'tea' });
const pins = async () => (await db.exportAll()).settings?.pinnedDrinks ?? [];
const file = (backup: object) => new File([JSON.stringify(backup)], 'pins.json');

beforeEach(async () => {
  await eraseEverything();
  await init();
});

it('persists a copied order, merges unrelated settings and undoes by expected value', async () => {
  const selected = ['black-tea', 'espresso'];
  const saving = savePins(selected, []);
  selected.reverse();
  await Promise.all([saving, updateSettings({ fixedPicks: true, bedtimeMin: 1280 })]);
  expect(await saving).toBeNull();
  const initial = ['black-tea', 'espresso'];
  expect(await pins()).toEqual(initial);
  expect(await savePins(selected, initial)).toBeNull();
  expect(await savePins(initial, selected)).toBeNull();
  expect(await savePins([], initial)).toBeNull();
  expect((await db.exportAll()).settings).toMatchObject({
    pinnedDrinks: undefined,
    fixedPicks: true,
    bedtimeMin: 1280,
  });
});

it('compares the order under the write lock and rejects a stale undo', async () => {
  const a = ['espresso', 'cold-brew'];
  const b = [...a].reverse();
  const writes = await Promise.all([savePins(a, []), savePins(b, [])]);
  expect(writes.filter((r) => r === null)).toHaveLength(1);
  const winner = writes[0] === null ? a : b;
  const loser = writes[0] === null ? b : a;
  expect(await savePins([], loser)).toMatch(/changed/);
  expect(await pins()).toEqual(winner);
});

it('rejects malformed, duplicate, missing and over-limit pins without changing the shelf', async () => {
  const selected = [...DEFAULT_QUICK_IDS];
  expect(await savePins(selected, [])).toBeNull();
  const custom = await tea();
  for (const value of [null, 'espresso', ['espresso', 'espresso'], [null], ['missing'], [...selected, custom.id]]) {
    expect(await savePins(value as string[], selected)).toBeTruthy();
    expect(await pins()).toEqual(selected);
  }
});

it('removes a shortcut and its pin together, then restores the position only if unchanged', async () => {
  const custom = await tea();
  const order = ['black-tea', custom.id, 'espresso'];
  expect(await savePins(order, [])).toBeNull();
  await removeCustomDrink(custom.id);
  const remaining = ['black-tea', 'espresso'];
  expect(await pins()).toEqual(remaining);
  expect(await savePins(order, remaining)).toBeTruthy();
  await restoreCustomDrink(custom);
  expect(await pins()).toEqual(order);
  await removeCustomDrink(custom.id);
  expect(await savePins(['cold-brew'], remaining)).toBeNull();
  await restoreCustomDrink(custom);
  expect(await pins()).toEqual(['cold-brew']);
  expect((await db.exportAll()).customDrinks).toHaveLength(1);
});

it('cannot leave orphaned pins when a deletion races a new pin', async () => {
  for (const removeFirst of [true, false]) {
    const custom = await tea();
    const pin = () => savePins([custom.id], []);
    const remove = () => removeCustomDrink(custom.id);
    await Promise.all(removeFirst ? [remove(), pin()] : [pin(), remove()]);
    expect(await pins()).toEqual([]);
    expect((await db.getKV<typeof DEFAULT_SETTINGS>(db.KV.settings))?.pinnedDrinks).toBeUndefined();
  }
});

it('resets and restores by order, protects a newer shelf and rejects restoring lost customs', async () => {
  const custom = await tea();
  const order = [custom.id, 'espresso'];
  await savePins(order, []);
  const before = (await db.exportAll()).settings!;
  expect(await resetPreferences(before)).toBeNull();
  expect(await pins()).toEqual([]);
  expect(await undoPreferenceReset(before)).toBeNull();
  expect(await pins()).toEqual(order);
  const reversed = [...order].reverse();
  await savePins(reversed, order);
  expect(await resetPreferences(before)).toMatch(/changed/);
  expect(await resetPreferences((await db.exportAll()).settings!)).toBeNull();
  await removeCustomDrink(custom.id);
  expect(await undoPreferenceReset(before)).toMatch(/changed/);
  expect(await pins()).toEqual([]);
});

it('round trips custom pins with preferences and leaves them untouched on a records-only merge', async () => {
  const custom = await tea();
  const order = ['black-tea', custom.id, 'espresso'];
  await savePins(order, []);
  const backup = file(await db.exportAll());
  await eraseEverything();
  expect((await importFile(backup)).skipped).toBe(0);
  expect(await pins()).toEqual(order);
  const review = await prepareImport(backup);
  await savePins(['cold-brew'], order);
  await expect(review.apply(true)).rejects.toThrow(/Settings changed/);
  await review.apply(false);
  expect(await pins()).toEqual(['cold-brew']);
});

it('skips invalid pin preferences while importing valid records from the same file', async () => {
  await savePins(['espresso'], []);
  const backup = await db.exportAll();
  for (const pinnedDrinks of [
    true,
    [1],
    [''],
    ['espresso', 'espresso'],
    ['custom-unknown'],
    [...DEFAULT_QUICK_IDS, 'green-tea'],
  ]) {
    const review = await prepareImport(
      file({
        ...backup,
        settings: { ...DEFAULT_SETTINGS, pinnedDrinks },
        rest: [{ day: '2026-01-01', rating: 'rested', updatedAt: 10 }],
      }),
    );
    expect(review.preferences).toBeUndefined();
    expect((await review.apply(true)).skipped).toBe(1);
    expect(await pins()).toEqual(['espresso']);
    expect((await db.exportAll()).rest).toHaveLength(1);
  }
});

it('cancels even a first pin from a suspended window when the data has been erased', async () => {
  await db.eraseAll();
  expect(await savePins(['espresso'], [])).toMatch(/erased/);
  expect((await db.exportAll()).settings).toBeUndefined();
  expect(await savePins(['black-tea'], [])).toBeNull();
  await db.eraseAll();
  expect(await savePins([], ['black-tea'])).toMatch(/erased/);
  expect((await db.exportAll()).settings).toBeUndefined();
});

it('keeps unrelated local preferences when a preset disappears from the catalog', async () => {
  const { resetKey } = await db.readSnapshot();
  await db.updateKV(
    db.KV.settings,
    DEFAULT_SETTINGS,
    (settings) => ({
      ...settings,
      bedtimeMin: 1260,
      pinnedDrinks: ['retired', 'espresso'],
    }),
    { key: resetKey, refresh: async () => {} },
  );
  expect((await db.exportAll()).settings).toMatchObject({ bedtimeMin: 1260, pinnedDrinks: ['espresso'] });
  expect(await savePins(['cold-brew'], ['espresso'])).toBeNull();
  expect((await db.exportAll()).settings).toMatchObject({ bedtimeMin: 1260, pinnedDrinks: ['cold-brew'] });
});
