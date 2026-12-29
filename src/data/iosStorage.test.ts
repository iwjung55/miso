import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import * as db from './db';
import { writeIOSDiary } from './iosStorage';
import { visitCode } from '../lib/visit';
import { logCaffeine, init, updateHealth, eraseEverything, importFile, updateSettings, prepareImport, resetPreferences } from './store';

let saved = '';
let full = false;

beforeEach(async () => {
  saved = '';
  full = false;
  vi.stubEnv('VITE_IOS', 'true');
  const demiDiary = {
    async postMessage(request: { action: string; value?: string }) {
      if (request.action === 'read') return saved;
      if (request.action !== 'write' || !request.value) throw new Error('Unexpected request');
      if (full) throw new Error('Insufficient space');
      saved = request.value;
      return true;
    },
  };
  vi.stubGlobal('window', { webkit: { messageHandlers: { demiDiary } } });
  await init();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

const order = () => ({ label: 'Masala chai', mg: 50, at: Date.now(), saveCustom: true });
it('serializes concurrent edits and can restore after erase without restoring Health access', async () => {
  await Promise.all([logCaffeine(order()), logCaffeine(order()), updateSettings({ bodyWeightKg: 69 })]);
  await updateHealth(() => ({ apple: 'permission' }));
  const backup = await db.exportAll();
  expect(backup.entries).toHaveLength(2);
  expect(backup.customDrinks).toHaveLength(1);
  expect(backup.settings?.bodyWeightKg).toBe(69);
  expect(JSON.stringify(backup)).not.toContain('permission');
  expect((await db.readSnapshot()).health.apple).toBe('permission');
  await eraseEverything();
  expect(saved).not.toContain('Masala chai');
  expect((await db.readSnapshot()).health.unlink?.apple).toBe('permission');
  await importFile(new File([JSON.stringify(backup)], 'backup.json'));
  const restored = await db.readSnapshot();
  expect(restored.entries).toEqual(backup.entries);
  expect(restored.health.apple).toBeUndefined();
});

it('leaves the original diary intact on failed writes and stale form submissions', async () => {
  await logCaffeine(order());
  const original = saved;
  full = true;
  await expect(eraseEverything()).rejects.toThrow('Insufficient space');
  expect(saved).toBe(original);
  full = false;
  await expect(writeIOSDiary(async (tx) => {
    await tx.entries.clear();
    throw new Error('Cancelled');
  })).rejects.toThrow('Cancelled');
  expect(saved).toBe(original);
  await db.eraseAll();
  await expect(logCaffeine(order())).rejects.toThrow(db.ResetError);
  expect((await db.readSnapshot()).entries).toEqual([]);
});

it('fails closed on an unavailable bridge or a file from a newer release', async () => {
  saved = '{"version":2,"kv":{},"entries":[]}';
  await expect(db.eraseAll()).rejects.toThrow('Unsupported diary');
  expect(saved).toContain('"version":2');
  vi.stubGlobal('window', {});
  await expect(db.readSnapshot()).rejects.toThrow('Demi storage unavailable');
});

it('keeps visits on model reset and blocks replacing new visits from a stale backup preview', async () => {
  await updateSettings({ bedtimeMin: 1260 });
  const exported = await db.exportAll();
  const review = await prepareImport(new File([JSON.stringify(exported)], 'backup.json'));
  const visitingCats = [visitCode('Honey', 'heart', 33)];
  await updateSettings({ visitingCats, misoRoam: true });
  await expect(review.apply(true)).rejects.toThrow('Settings changed');
  expect(await resetPreferences(exported.settings!)).toBeNull();
  expect((await db.readSnapshot()).settings).toMatchObject({ visitingCats, misoRoam: true });
});

it('rejects an oversized backup before reading or parsing it', async () => {
  const text = vi.fn();
  const file = { size: 24 * 1024 * 1024 + 1, text } as unknown as File;
  await expect(prepareImport(file)).rejects.toThrow(/24 MB/);
  expect(text).not.toHaveBeenCalled();
  expect(saved).toBe('');
});
