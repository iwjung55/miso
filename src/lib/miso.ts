import type { CareLog } from './care';
import type { Reading, Readings } from '../health/model';
import type { Goal } from '../goals';
import type { Rest } from '../rest';

// A stable palette token travels with settings. Never accept CSS from backups.
export const furColors = { miso: '#fffaf1', guest: '#b6bcc9' };
export const scarves = {
  Poppy: '#b32d3c',
  Mint: '#378580',
  Blueberry: '#375a9b',
  Honey: '#bc8834',
  Lilac: '#87629b',
};
export type Scarf = keyof typeof scarves;
export function isScarf(value: unknown): value is Scarf {
  return typeof value === 'string' && Object.hasOwn(scarves, value);
}

const chapters = [
  { days: 0, name: 'New kitten', change: 'a sprout' },
  { days: 1, name: 'Little sprout', change: 'a flower' },
  { days: 3, name: 'In bloom', change: 'a butterfly' },
  { days: 7, name: 'Butterfly buddy', change: 'a star on his scarf' },
  { days: 14, name: 'Stargazer', change: 'a visiting bird' },
  { days: 30, name: 'Garden keeper', change: '' },
] as const;

export const nextChapter = (days: number) => chapters.find((c) => c.days > days);
export function chapter(days: number) {
  return [...chapters].reverse().find((c) => c.days <= days) ?? chapters[0];
}

export interface Memory {
  day: string;
  goal?: Goal;
  rest?: Rest;
  reading?: Reading;
  care?: CareLog[string];
}
// Rest belongs to the night described, even if it was entered much later.
// Derive the book from its sources so edits, backups and erasure can't leave
// a second copy of private writing. Care actions form a single memory per day. Skip doses and future plans.
export function notebook(
  goals: Record<string, Goal>,
  rest: Record<string, Rest>,
  today: string,
  readings: Readings = {},
  care: CareLog = {},
) {
  const pages: Memory[] = [];
  const dates = new Set([
    ...Object.keys(goals),
    ...Object.keys(rest),
    ...Object.keys(readings),
    ...Object.keys(care),
  ]);
  for (const day of [...dates].sort()) {
    if (day > today) break;
    const goal = goals[day];
    const night = day < today ? rest[day] : undefined;
    // Synced nights have already ended, even if the caffeine day has not rolled over.
    const reading = readings[day];
    if (goal || night || reading || care[day])
      pages.push({ day, goal, rest: night, reading, care: care[day] });
  }
  return pages;
}
