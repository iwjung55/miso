import { expect, it } from 'vitest';
import { chapter, isScarf, nextChapter, notebook } from './miso';
import { editGoal } from '../goals';
import { readSettings } from '../data/backup';

const today = '2026-12-20',
  past = '2026-09-01',
  future = '2026-12-21';
const goal = (day: string) => editGoal(day, undefined, { title: 'Paint', outcome: 'missed' }, 123);
const rest = (day: string) => ({ day, rating: 'tired' as const, updatedAt: 123 });
it('makes one page per date, includes set-aside goals, excludes tomorrow and unfinished nights', () => {
  const goals = { [today]: goal(today), [future]: goal(future), [past]: goal(past) };
  const sleep = { [today]: rest(today), [past]: rest(past) };
  const pages = notebook(goals, sleep, today);
  expect(pages).toEqual([
    { day: past, goal: goal(past), rest: rest(past) },
    { day: today, goal: goal(today) },
  ]);
  expect(notebook(goals, sleep, future)).toHaveLength(3);
  expect(notebook({}, sleep, today)).toEqual([{ day: past, rest: rest(past) }]);
  expect(notebook({}, {}, today)).toEqual([]);
});
it('changes at each garden milestone and never expires after a gap', () => {
  for (const n of [1, 3, 7, 14, 30]) {
    expect(chapter(n).days).toBe(n);
    expect(nextChapter(n - 1)).toEqual(chapter(n));
  }
  expect(chapter(999)).toEqual(chapter(30));
  expect(chapter(0).days).toBe(0);
  expect(nextChapter(30)).toBeUndefined();
});
it('accepts only named scarf colors and keeps older settings usable', () => {
  const s = {
    v: 1 as const,
    dayStartMin: 240,
    bedtimeMin: 1320,
    halfLifeHours: 5,
    bedtimeTargetMg: 20,
    dailyLimitMg: 300,
  };
  expect(readSettings(s)?.misoScarf).toBeUndefined();
  expect(readSettings({ ...s, misoScarf: 'Mint' })?.misoScarf).toBe('Mint');
  expect(isScarf('__proto__')).toBe(false);
  expect(readSettings({ ...s, misoScarf: 'url(http://example.org)' as 'Mint' })).toMatchObject({
    bedtimeMin: 1320,
    misoScarf: undefined,
  });
});

it('uses one private notebook page per date and forgets synced pages on disconnect', () => {
  const night = { source: 'apple' as const, wakeAt: 1, asleepMin: 480, score: 100, sleep: 100, target: 480 };
  const records = { [past]: rest(past) };
  const pages = notebook({}, records, today, { [past]: night, [today]: night });
  expect(pages).toHaveLength(2);
  expect(pages[0]).toMatchObject({ rest: rest(past), reading: night });
  expect(pages[1]?.reading).toBe(night);
  expect(notebook({}, records, today)).toEqual([{ day: past, rest: rest(past) }]);
  expect(records[past]).toEqual(rest(past));
});
it('records care in one memory per day without leaking future care or creating a duplicate sleep page', () => {
  const care = {
    [past]: { feed: true, pet: true },
    [today]: { play: true },
    [future]: { feed: true },
  } as const;
  const pages = notebook({}, { [past]: rest(past) }, today, {}, care);
  expect(pages).toHaveLength(2);
  expect(pages[0]).toMatchObject({ day: past, care: care[past], rest: rest(past) });
  expect(pages[1]).toMatchObject({ day: today, care: care[today] });
});
