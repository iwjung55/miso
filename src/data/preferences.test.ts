import 'fake-indexeddb/auto';
import { beforeEach, expect, it } from 'vitest';
import { formatWeight, weightInput } from '../advice/weight';
import { exportAll } from './db';
import {
  DEFAULT_SETTINGS,
  eraseEverything,
  init,
  importFile,
  resetPreferences,
  undoPreferenceReset,
  updateSettings,
} from './store';

const snapshot = async () => (await exportAll()).settings!;
beforeEach(async () => {
  await eraseEverything();
  await init();
  await updateSettings({
    bodyWeightKg: 75.1,
    weightUnit: 'lb',
    bedtimeMin: 1350,
    focusStartMin: 510,
    focusEndMin: 965,
    dayStartMin: 330,
    dailyLimitMg: 100,
    halfLifeHours: 7,
    bedtimeTargetMg: 15,
    fixedPicks: true,
    misoScarf: 'Mint',
    acknowledgedAt: 1000,
    lastExportAt: 1001,
  });
});

it('restores all preferences while keeping newer backup and notice metadata across both operations', async () => {
  const before = await snapshot();
  await updateSettings({ lastExportAt: 2001, acknowledgedAt: 2000 });
  expect(await resetPreferences(before)).toBeNull();
  expect(await snapshot()).toEqual({ ...DEFAULT_SETTINGS, lastExportAt: 2001, acknowledgedAt: 2000 });
  await updateSettings({ lastExportAt: 3001, acknowledgedAt: 3000 });
  expect(await undoPreferenceReset(before)).toBeNull();
  expect(await snapshot()).toEqual({ ...before, lastExportAt: 3001, acknowledgedAt: 3000 });
});

it('does not overwrite another window’s preferences with a stale reset', async () => {
  const before = await snapshot();
  await updateSettings({ weightUnit: 'kg', fixedPicks: false });
  expect(await resetPreferences(before)).toMatch(/changed/);
  expect(await snapshot()).toEqual({ ...before, weightUnit: 'kg', fixedPicks: false });
});

it('does not restore a previous weight over a new one or undo another change', async () => {
  const before = await snapshot();
  await resetPreferences(before);
  await updateSettings({ bodyWeightKg: 70, dayStartMin: 120 });
  expect(await undoPreferenceReset(before)).toMatch(/changed/);
  expect(await snapshot()).toMatchObject({ bodyWeightKg: 70, dayStartMin: 120, halfLifeHours: 5 });
});

it('settles simultaneous reset requests against the stored preferences', async () => {
  const original = await snapshot();
  const results = await Promise.all([resetPreferences(original), resetPreferences(original)]);
  expect(results.filter((result) => result === null)).toHaveLength(1);
  expect(await snapshot()).toMatchObject(DEFAULT_SETTINGS);
});

it('retains pounds in existing backup format, including the rounded bounds', async () => {
  for (const lbs of ['66.1', '154', '165', '166.3', '551.2']) {
    const { weightUnit, bodyWeightKg } = weightInput(lbs + 'lbs', 'kg');
    await updateSettings({ weightUnit, bodyWeightKg: bodyWeightKg! });
    const backup = new File([JSON.stringify(await exportAll())], 'prefs.json');
    await eraseEverything();
    await importFile(backup);
    const settings = await snapshot();
    expect(settings.weightUnit).toBe('lb');
    expect(settings.misoScarf).toBe('Mint');
    expect(formatWeight(settings.bodyWeightKg!, settings.weightUnit)).toBe(lbs);
  }
});
