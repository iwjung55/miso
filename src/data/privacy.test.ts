import 'fake-indexeddb/auto';
import { beforeEach, expect, it } from 'vitest';
import * as db from './db';
import {
  eraseEverything,
  importFile,
  init,
  logCaffeine,
  saveGoal,
  updateSettings,
  restoreCustomDrink,
  saveRest,
} from './store';

const order = () => ({ label: 'Hotel chai', mg: 55, at: Date.now(), saveCustom: true });

beforeEach(async () => {
  await eraseEverything();
  await init();
});

it('keeps single orders and invalid drinks out of the menu', async () => {
  expect((await logCaffeine({ ...order(), at: Date.now() + 100000 })).error).toBeTruthy();
  expect((await logCaffeine({ ...order(), label: '  ' })).error).toBeTruthy();
  const once = await logCaffeine({ ...order(), saveCustom: false });
  expect(once.entry?.data).toEqual({ v: 1, label: 'Hotel chai' });
  expect(await db.exportAll()).toMatchObject({ entries: [once.entry], customDrinks: [] });
});

it('resolves matching shortcuts under the same write lock as the log', async () => {
  const [a, b] = await Promise.all([logCaffeine(order()), logCaffeine({ ...order(), label: ' hotel CHAI ' })]);
  expect(a.entry?.id).not.toBe(b.entry?.id);
  expect(a.entry?.data).toEqual(b.entry?.data);
  const id = a.entry?.data.drinkId;
  expect(id).toMatch(/^custom-/);
  expect((await db.exportAll()).customDrinks).toMatchObject([{ id, mg: 55 }]);
  await logCaffeine({ ...order(), mg: 25 });
  expect((await db.exportAll()).customDrinks).toHaveLength(2);
  expect((await db.exportAll()).entries).toHaveLength(3);
});

it('rejects pending data from windows that missed every erase message', async () => {
  await logCaffeine(order());
  const drink = (await db.exportAll()).customDrinks[0]!;
  await db.eraseAll();
  await expect(restoreCustomDrink(drink)).rejects.toThrow(db.ResetError);
  await db.eraseAll();
  await expect(updateSettings({ bodyWeightKg: 70 })).rejects.toThrow(db.ResetError);
  await db.eraseAll();
  await expect(logCaffeine(order())).rejects.toThrow(db.ResetError);
  await db.eraseAll();
  await expect(saveRest('2026-01-02', 'tired')).rejects.toThrow(db.ResetError);
  await db.eraseAll();
  expect(await saveGoal('2026-01-02', { title: 'Old draft' }, null)).toMatch(/erased/);
  const data = await db.exportAll();
  expect(data).toMatchObject({ goals: [], entries: [], rest: [], customDrinks: [], settings: undefined });
  expect(data).not.toHaveProperty('resetKey');
  expect((await logCaffeine(order())).entry).toBeDefined();
});

it('cancels a backup restore when data was erased during the file read', async () => {
  await logCaffeine(order());
  const raw = JSON.stringify(await db.exportAll());
  const file = new File([raw], 'backup.json');
  file.text = async () => {
    await eraseEverything();
    await updateSettings({ bedtimeMin: 1320 });
    return raw;
  };
  await expect(importFile(file)).rejects.toThrow(db.ResetError);
  expect(await db.exportAll()).toMatchObject({ entries: [], customDrinks: [], settings: { bedtimeMin: 1320 } });
});

it('a stale confirmation cannot erase the new session or download its contents', async () => {
  const old = await db.readSnapshot();
  const key = await db.eraseAll();
  expect(key).not.toBe(old.resetKey);
  const guard = { key, refresh: async () => {} };
  await db.updateKV(db.KV.dismissedMorning, '', () => '2026-06-03', guard);
  await expect(db.exportAll({ ...guard, key: old.resetKey })).rejects.toThrow(db.ResetError);
  await expect(eraseEverything()).rejects.toThrow(db.ResetError);
  expect((await db.readSnapshot()).dismissedMorning).toBe('2026-06-03');
});
