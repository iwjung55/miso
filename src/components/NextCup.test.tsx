import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { advise } from '../advice/engine';
import type { Settings } from '../data/types';
import { formatTime } from '../lib/time';
import type { CaffeineEntry } from '../metrics/caffeine';
import { deriveDay } from '../metrics/caffeine/derive';
import { findDrink } from '../metrics/caffeine/drinks';
import { NextCup } from './NextCup';
import { Comparison, referencePreviewId } from './Suggestion';

const at = (hour: number) => new Date(2026, 11, 20, hour, 0).getTime();
const serving = (startAt: number, value: number): CaffeineEntry => ({
  id: 'one',
  metric: 'caffeine',
  startAt,
  createdAt: startAt,
  updatedAt: startAt,
  tz: 'UTC',
  value,
  data: { v: 1, label: 'Espresso', drinkId: 'espresso' },
});

function forecast(now: number, entries: CaffeineEntry[] = [], limits: Partial<Settings> = {}) {
  const settings: Settings = {
    v: 1, halfLifeHours: 5, bedtimeMin: 23 * 60, dayStartMin: 240,
    bedtimeTargetMg: 30, dailyLimitMg: 400, ...limits,
  };
  const day = deriveDay(entries, settings, now);
  const advice = advise(entries, settings, day);
  return { day, settings, advice, usual: [findDrink('coca-cola-12')!], closed: false };
}

const card = (props: ReturnType<typeof forecast>) =>
  renderToStaticMarkup(<NextCup {...props} preview={() => {}} />);

describe('Today cup preview', () => {
  it('starts with the coffee example even when a soda leads the shelf', () => {
    const props = forecast(at(9));
    const html = card(props);
    expect(html).toContain('Estimated cutoff');
    expect(html).toContain('With 95 mg now');
    expect(html).not.toContain('Coca-Cola');
    expect(referencePreviewId(props.day.referenceDose, props.usual)).toBe('drip-coffee');
  });

  it('previews an edited serving without quietly replacing it with a regular shot', () => {
    const props = forecast(at(9), [serving(at(6), 43)]);
    expect(card(props)).toContain('With 43 mg now');
    const initialDrink = referencePreviewId(props.day.referenceDose, props.usual);
    const dialog = renderToStaticMarkup(
      <Comparison {...props} initialDrink={initialDrink} custom={[]} invalidHours={false}
        close={() => {}} explore={() => props.advice} onDrinkInfo={() => {}} />
    );
    expect(dialog).toContain('Espresso · 43 mg');
    expect(dialog).toContain('<th>+43 mg</th>');
    expect(props.day.todayTotal).toBe(43);
  });

  it('shows a recheck after a log and a forecast link when planning ends', () => {
    const recent = forecast(at(10), [serving(at(10), 64)]);
    expect(card(recent)).toContain('caffeine-free');
    expect(card(recent)).toContain('Recheck at');
    expect(card({ ...recent, closed: true })).toContain('href="#/science"');
    expect(card(forecast(at(23)))).toContain('Your planned bedtime was ' + formatTime(at(23)));
  });

  it('prioritizes a zero budget or an imminent bedtime over smaller servings', () => {
    const yesterday = [serving(at(-12), 250)];
    expect(card(forecast(at(10), yesterday, { dailyLimitMg: 0 }))).toContain('daily limit is set to 0 mg');
    expect(card(forecast(at(10), yesterday, { bedtimeTargetMg: 0 }))).toContain('bedtime target is set to 0 mg');
    expect(card(forecast(at(22) + 50 * 60_000, yesterday))).toContain('peak after bedtime');
    expect(card(forecast(at(10), yesterday))).toContain('Compare a smaller serving');
  });

  it('explains the binding limit instead of displaying a cutoff', () => {
    expect(card(forecast(at(12), [], { dailyLimitMg: 80 }))).toContain('80 mg daily limit');
    expect(card(forecast(at(19)))).toContain('30 mg bedtime target');
    expect(card(forecast(at(22) + 50 * 60_000))).toContain('peak after bedtime');
  });
});
