import 'fake-indexeddb/auto';
import { beforeEach, expect, it } from 'vitest';
import * as db from './db';
import {
  correctDrink,
  eraseEverything,
  init,
  logCaffeine,
  removeCaffeine,
  undoCorrection,
  undoRemove,
} from './store';

const entries = () => db.listEntries('caffeine');
const espresso = async () =>
  (await logCaffeine({ label: 'Espresso', drinkId: 'espresso', mg: 64, at: Date.now() - 30000 })).entry!;
beforeEach(async () => {
  await eraseEverything();
  await init();
});

it('accepts one writer per snapshot even when corrections race', async () => {
  const original = await espresso();
  const results = await Promise.all([correctDrink(original, { mg: 32 }), correctDrink(original, { mg: 128 })]);
  expect(results.filter((r) => r.error)).toHaveLength(1);
  const winner = results.find((r) => r.entry)?.entry!;
  expect(winner.updatedAt).toBeGreaterThan(original.updatedAt);
  expect(await removeCaffeine(original, false)).toMatch(/changed/);
  expect(await entries()).toEqual([winner]);
});

it('compares content even if the last updated timestamp matches', async () => {
  const original = await espresso();
  const other = { ...original, value: 47 };
  await db.putEntry(other);
  expect((await correctDrink(original, { label: 'Tea' })).error).toMatch(/changed/);
  expect(await removeCaffeine(original)).toMatch(/changed/);
  expect(await entries()).toEqual([other]);
});

it('restores the original dose, time and preset on undo, once', async () => {
  const original = await espresso();
  const changed = (await correctDrink(original, { label: '  My tea ', mg: 35, at: original.startAt - 3600000 }))
    .entry!;
  expect(changed.data).toEqual({ label: 'My tea', v: 1 });
  expect(await undoCorrection(original, changed)).toBeNull();
  const restored = (await entries())[0]!;
  expect(restored.updatedAt).toBeGreaterThan(changed.updatedAt);
  expect(restored).toEqual({ ...original, updatedAt: restored.updatedAt });
  expect(await undoCorrection(original, changed)).toMatch(/changed/);
});

it('will not undo over a later edit or recreate a deleted drink', async () => {
  const original = await espresso();
  const changed = (await correctDrink(original, { mg: 32 })).entry!;
  const latest = (await correctDrink(changed, { mg: 90 })).entry!;
  expect(await undoCorrection(original, changed)).toMatch(/changed/);
  expect(await entries()).toEqual([latest]);
  await removeCaffeine(latest);
  expect(await undoCorrection(changed, latest)).toMatch(/removed/);
  expect(await entries()).toEqual([]);
});

it('prevents resurrection after erase even if another window missed the broadcast', async () => {
  const original = await espresso();
  await removeCaffeine(original);
  await db.eraseAll();
  expect(await undoRemove(original)).toMatch(/no longer/);
  expect(await entries()).toEqual([]);
});

it('does not overwrite an imported row with an old deletion undo', async () => {
  const original = await espresso();
  await removeCaffeine(original);
  const imported = { ...original, value: 87, updatedAt: original.updatedAt + 10 };
  await db.putEntry(imported);
  expect(await undoRemove(original)).toMatch(/no longer/);
  expect(await entries()).toEqual([imported]);
});

it('only restores the matching most recent deletion and consumes its ticket', async () => {
  const first = await espresso();
  const second = await espresso();
  await removeCaffeine(first);
  await removeCaffeine(second);
  expect(await undoRemove(first)).toMatch(/no longer/);
  expect(await entries()).toEqual([]);
  expect(await undoRemove(second)).toBeNull();
  expect(await db.getKV(db.KV.lastDeletion)).toBeUndefined();
  expect(await removeCaffeine(second, false)).toMatch(/changed/);
  const restored = (await entries())[0]!;
  expect(restored.updatedAt).toBeGreaterThan(second.updatedAt);
  expect(restored).toEqual({ ...second, updatedAt: restored.updatedAt });
});

it('rejects an expired ticket after a deletion in another window', async () => {
  const first = await espresso();
  const other = await espresso();
  await removeCaffeine(first);
  expect(await db.changeEntry(other.id, (row) => !!row, null, crypto.randomUUID())).toBe(true);
  expect(await undoRemove(first)).toMatch(/no longer/);
  expect(await entries()).toEqual([]);
});

it('leaves a saved row unchanged when corrections fail validation', async () => {
  const original = await espresso();
  for (const patch of [{ mg: 0 }, { mg: 1001 }, { label: '  ' }, { at: NaN }, { at: Date.now() + 120000 }])
    expect((await correctDrink(original, patch)).error).toBeTruthy();
  expect(await entries()).toEqual([original]);
});
