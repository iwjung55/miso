import { lastNight } from '../rest';
import { shiftLogicalDay } from '../lib/time';

export const sources = ['apple', 'whoop'] as const;
export type Source = (typeof sources)[number];
export const names = { apple: 'Apple Health', whoop: 'WHOOP' };
export interface HealthPreferences {
  // Unique per opt-in. Never use a server status alone as permission to import.
  apple?: string;
  whoop?: string;
  unlink?: Partial<Record<Source, string>>;
  target?: number;
  prefer?: Source;
}
export function onErase(old: HealthPreferences = {}): HealthPreferences {
  const unlink = { ...old.unlink };
  for (const source of sources) if (old[source]) unlink[source] = old[source];
  return Object.keys(unlink).length ? { unlink } : {};
}

export interface Night {
  source: Source;
  wakeAt: number;
  asleepMin: number;
  recovery?: number;
  performance?: number;
  needMin?: number;
}
export type Reading = Night & { score: number; sleep: number; target: number };
export type Readings = Record<string, Reading>;

const between = (n: unknown, low: number, high: number): n is number =>
  typeof n === 'number' && Number.isFinite(n) && n >= low && n <= high;
const percent = (n: unknown) => (between(n, 0, 100) ? n : undefined);

// Whitelist the summary fields. No provider IDs, full records or raw sample arrays.
export function parseNights(source: Source, payload: unknown, now: number): Night[] {
  if (!Array.isArray(payload)) throw new Error('invalid');
  const out: Night[] = [];
  for (const row of payload) {
    if (!row || !between(row.wakeAt, shiftLogicalDay(now, -13, 0), now) || !between(row.asleepMin, 1, 1440))
      continue;
    const n: Night = { source, wakeAt: row.wakeAt, asleepMin: Math.round(row.asleepMin) };
    if (source === 'whoop') {
      n.recovery = percent(row.recovery);
      n.performance = percent(row.performance);
      if (between(row.needMin, 60, 1440)) n.needMin = Math.round(row.needMin);
    }
    out.push(n);
  }
  return out;
}

// A product convention, not a validated physiological or clinical measurement.
export function scoreNight(night: Night, personalGoal: number): Reading {
  const target = night.needMin ?? personalGoal;
  const sleep = night.performance ?? Math.min(100, (100 * night.asleepMin) / target);
  const score = night.recovery === undefined ? sleep : 0.6 * night.recovery + 0.4 * sleep;
  return { ...night, score: Math.round(score), sleep: Math.round(sleep), target };
}

export const firstWakeDate = (now: number) => shiftLogicalDay(now, -13, 0);

export function chooseNights(nights: Night[], now: number, prefs: HealthPreferences): Readings {
  const out: Readings = {};
  const oldest = firstWakeDate(now);
  for (const n of nights) {
    if (!prefs[n.source] || n.wakeAt > now || n.wakeAt < oldest) continue;
    // Pair each local wake date to its previous evening, including early wakes.
    const key = lastNight(n.wakeAt, 0);
    const old = out[key];
    if (
      old &&
      (old.source !== n.source
        ? old.source === (prefs.prefer ?? 'whoop')
        : old.asleepMin > n.asleepMin || (old.asleepMin === n.asleepMin && old.wakeAt >= n.wakeAt))
    )
      continue;
    out[key] = scoreNight(n, prefs.target ?? 480);
  }
  return out;
}

export function duration(minutes: number) {
  return Math.floor(minutes / 60) + 'h' + (minutes % 60 ? ' ' + (minutes % 60) + 'm' : '');
}

export function restResponse(n: Reading) {
  if (n.score < 55 || n.sleep < 70) return 'Napping';
  return n.score >= 80 ? 'Playful' : 'Cozy';
}
