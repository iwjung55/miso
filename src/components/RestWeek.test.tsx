import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import type { Rating, Rest } from '../rest';
import { RestWeek } from './RestWeek';

const until = new Date(2026, 11, 20, 10).getTime();

function week(recent: Rating[], prior: Rating[] = []) {
  const rest: Record<string, Rest> = {};
  for (const [index, ratings] of [recent, prior].entries()) {
    ratings.forEach((rating, i) => {
      const day = '2026-12-' + String(19 - 7 * index - i).padStart(2, '0');
      rest[day] = { day, rating, updatedAt: until };
    });
  }
  return renderToStaticMarkup(
    <RestWeek rest={rest} until={until} reset={240} selected="2026-12-19" onSelect={() => {}} current />,
  );
}

it('distinguishes unrated nights from zero and identifies the selected night', () => {
  const empty = week([]);
  expect(empty.match(/<button /g)).toHaveLength(7);
  expect(empty).toContain('0 of 7 mornings rated');
  expect(empty).not.toContain('0 points');
  const tired = week(['tired']);
  expect(tired).toContain('1 of 7 mornings rated');
  expect(tired).toMatch(/aria-label="[^"]*Tired · 0 points"[^>]*aria-current="true"/);
});

it('shows a comparison only after three ratings on both sides, including zero scores', () => {
  const high: Rating[] = ['rested', 'rested', 'rested'];
  const low: Rating[] = ['tired', 'tired', 'tired'];
  expect(week(high, low.slice(1))).not.toContain('previous week');
  expect(week(high.slice(1), low)).not.toContain('previous week');
  expect(week(high, low)).toContain('100 points above the previous week');
  expect(week(low, high)).toContain('100 points below the previous week');
  expect(week(low, low)).toContain('Same as the previous week');
});
