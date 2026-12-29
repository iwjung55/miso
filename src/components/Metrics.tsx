import { Moon, Timer, ArrowDownRight, Coffee } from 'lucide-react';
import { formatTime } from '../lib/time';
import { approx } from '../lib/format';
import type { Forecast } from './RecorderChart';

export function Metrics({ day, advice, settings }: Forecast) {
  const { profile: p, windows, dipAt } = advice;
  const win = windows.find((w) => w.end > day.now) ?? windows.at(-1);
  const past = day.now >= day.bedtime;
  return (
    <dl className="metrics">
      <div>
        <dt>
          <Timer />
          Modeled window
        </dt>
        <dd>
          {win
            ? (win.start <= day.now && day.now < win.end ? 'Now' : formatTime(win.start)) +
              ' – ' +
              formatTime(win.end)
            : '—'}
        </dd>
        <dd>
          {win
            ? (win.end <= day.now ? 'Ended · ' : '') +
              'Peak ' +
              approx(win.peakMg) +
              ' mg at ' +
              formatTime(win.peakAt)
            : 'Estimated time in range'}
        </dd>
      </div>
      <div data-over={day.todayTotal > p.maxDailyMg}>
        <dt>
          <Coffee />
          Total today
        </dt>
        <dd>{day.todayTotal} mg</dd>
        <dd>
          {day.todayTotal > p.maxDailyMg ? 'Over ' : 'Up to '}
          {p.maxDailyMg} mg per day
        </dd>
      </div>
      <div data-over={day.activeAtBedtime > settings.bedtimeTargetMg}>
        <dt>
          <Moon />
          At bedtime
        </dt>
        <dd>{approx(day.activeAtBedtime)} mg</dd>
        <dd>
          {past ? 'Past ' : ''}
          {formatTime(day.bedtime)} · target ≤ {settings.bedtimeTargetMg} mg
        </dd>
      </div>
      <div>
        <dt>
          <ArrowDownRight />
          Next dip
        </dt>
        <dd>{dipAt ? formatTime(dipAt) : '—'}</dd>
        <dd>
          {dipAt
            ? 'Below ' + p.floorMg + ' mg'
            : day.now >= Math.min(day.bedtime, p.focusEnd)
              ? 'Focus hours over'
              : windows.length
                ? 'No drop in focus hours'
                : 'No window yet'}
        </dd>
      </div>
    </dl>
  );
}
