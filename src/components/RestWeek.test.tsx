import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import type { Rating, Rest } from '../rest';
import { RestWeek } from './RestWeek';
import { scoreNight, type Reading, type Readings } from '../health/model';
import { RestScore } from './RestScore';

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

it('distinguishes Apple sleep goal progress, WHOOP scores and personal ratings', () => {
  const apple = scoreNight({ source: 'apple', wakeAt: until, asleepMin: 420 }, 480);
  const whoop = scoreNight({ source: 'whoop', wakeAt: until, asleepMin: 420, recovery: 60 }, 480);
  const badge = (night?: Reading) =>
    renderToStaticMarkup(<RestScore enabled={!!night} night={night} score={50} count={1} />);
  expect(badge()).toContain('Your ratings');
  expect(badge(apple)).toContain('Sleep goal progress');
  expect(badge(apple)).toContain('88<small>/100');
  expect(badge(whoop)).toContain('Rest score');
  const synced = (readings: Readings) =>
    renderToStaticMarkup(
      <RestWeek
        readings={readings}
        rest={{}}
        until={until}
        reset={240}
        selected="2026-12-19"
        onSelect={() => {}}
        current
      />,
    );
  expect(week(['rested'])).toContain('Your morning ratings');
  const progress = synced({ '2026-12-19': apple });
  expect(progress).toContain('Sleep goal progress');
  expect(progress).toContain('88% of sleep goal');
  expect(progress).toContain('7h asleep · 8h goal');
  expect(progress).not.toContain('WHOOP');
  expect(synced({ '2026-12-19': whoop })).toContain('Average rest score');
  expect(synced({ '2026-12-19': apple, '2026-12-18': whoop })).toContain('Device readings');
});

it('shows weekly changes only when both weeks use the same measure', () => {
  const previous = (source: Reading['source']) => {
    const readings: Readings = {};
    for (const date of [19, 18, 17, 12, 11, 10]) {
      readings['2026-12-' + date] = scoreNight(
        {
          source: date > 12 ? 'apple' : source,
          wakeAt: new Date(2026, 11, date + 1, 8).getTime(),
          asleepMin: date > 12 ? 480 : 360,
        },
        480,
      );
    }
    return renderToStaticMarkup(
      <RestWeek
        readings={readings}
        rest={{}}
        until={until}
        reset={240}
        selected="2026-12-19"
        onSelect={() => {}}
        current
      />,
    );
  };
  expect(previous('apple')).toContain('25 points above the previous week');
  expect(previous('whoop')).not.toContain('previous week');
});
