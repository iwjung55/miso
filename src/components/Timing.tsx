import { useId, useState, type ReactNode } from 'react';
import { formatTime, HOUR, MINUTE } from '../lib/time';
import { activeAt, timeToPeakMs, type ModelParams } from '../metrics/caffeine/model';
import type { CaffeineDay } from '../metrics/caffeine/derive';
import type { Drink } from '../metrics/caffeine/drinks';
import { WavePattern } from './RecorderChart';
import { DrinkIcon } from './DrinkIcon';
import { Moon, Sun, RotateCcw, ChevronDown } from 'lucide-react';

// The same cup outline at each time keeps the dose denominator constant.
function Cup({ fraction }: { fraction: number }) {
  const id = useId();
  const waves = useId();
  return (
    <svg className="measure" viewBox="0 0 92 69" aria-hidden="true">
      <defs>
        <WavePattern id={waves} />
        <clipPath id={id}>
          <path d="M11 10h55l-5 41q-1 5-6 5H22q-5 0-6-5Z" />
        </clipPath>
      </defs>
      <g stroke="currentColor" strokeWidth="2" fill="none">
        <path d="M65 19q17-7 16 6t-18 14" />
        <path d="M5 62q33 5 68 0" strokeLinecap="round" />
        <path d="M11 10h55l-5 41q-1 5-6 5H22q-5 0-6-5Z" fill="var(--surface)" />
      </g>
      <g clipPath={'url(#' + id + ')'}>
        <g className="liquid" style={{ transform: 'translateY(' + (55 - 41 * fraction) + 'px)' }}>
          <path d="M9 0q13-3 30 0t31 0v50H9Z" fill="var(--brew)" />
          <path d="M9 0q13-3 30 0t31 0v50H9Z" fill={'url(#' + waves + ')'} opacity=".72" />
          <path d="M10 0q13-3 30 0t31 0" stroke="var(--pen-caffeine)" fill="none" strokeWidth="2" />
        </g>
      </g>
      <path d="M18 16h7m-5 9h4m-3 10h7m-6 10h4" stroke="currentColor" strokeWidth="1.6" opacity=".58" />
    </svg>
  );
}
export function CupTiming({
  chart,
  options,
  choose,
  drink,
  at,
  day,
  params,
  move,
  reset,
}: {
  chart?: ReactNode;
  options: Drink[];
  choose: (id: string) => void;
  drink: Drink;
  at: number;
  day: CaffeineDay;
  params: ModelParams;
  move: (at: number) => void;
  reset: () => void;
}) {
  const peak = at + timeToPeakMs(params);
  const bed = day.bedtime;
  const dose = [{ at, mg: drink.mg }];
  const amount = (t: number) => activeAt(dose, t, params);
  const earlier = at - day.dayStart >= 2 * HOUR;
  const shift = earlier ? -2 : 2;
  const other = at + shift * HOUR;
  const change = Math.round(amount(bed)) - Math.round(activeAt([{ mg: drink.mg, at: other }], bed, params));
  const max = Math.floor((bed - day.dayStart - HOUR) / MINUTE);
  const cups = [
    { label: 'In your cup', at, mg: drink.mg },
    { label: 'Peak estimate', at: peak, mg: amount(peak) },
    { label: 'At bedtime', at: bed, mg: amount(bed) },
  ];
  return (
    <div className="timing">
      {chart ?? (
        <>
          <div className="example-heading">Drink preview</div>
          <div className="cups">
            {cups.map((c) => (
              <div key={c.label}>
                <span>{c.label}</span>
                <Cup fraction={drink.mg ? c.mg / drink.mg : 0} />
                <strong>
                  {Math.round(c.mg)} <small>mg</small>
                </strong>
                <span>{formatTime(c.at)}</span>
              </div>
            ))}
          </div>
        </>
      )}
      <div className="try-dose">
        <DrinkIcon kind={drink.kind} id={drink.id} />
        <label className="choose-example">
          <b>{drink.label}</b>
          {chart && <strong>{drink.mg} mg</strong>}
          <ChevronDown size={16} />
          <select aria-label="Preview drink" value={drink.id} onChange={(e) => choose(e.target.value)}>
            {options.map((d) => (
              <option key={d.id} value={d.id}>
                {d.label} · {d.mg} mg
              </option>
            ))}
          </select>
        </label>
        {max > 0 && (
          <div className="scrub">
            <Sun size={16} />
            <input
              type="range"
              min={0}
              max={max}
              step="1"
              value={Math.round((at - day.dayStart) / MINUTE)}
              aria-label="Try a different drink time"
              aria-valuetext={formatTime(at)}
              onChange={(e) => move(day.dayStart + +e.target.value * MINUTE)}
            />
            <Moon size={16} />
          </div>
        )}
        <button
          className="text-btn"
          onClick={reset}
          aria-label={formatTime(at) + ', reset example time'}
          title="Reset example time"
        >
          <RotateCcw size={14} />
          {formatTime(at)}
        </button>
      </div>
      {!chart && (
        <p className="timing-result" aria-live="polite">
          {peak > bed ? (
            'This drink would still be absorbing at bedtime and peak later.'
          ) : other <= bed - HOUR && change ? (
            <>
              At <b>{formatTime(other)}</b>, about{' '}
              <b>
                {Math.abs(change)} mg {change > 0 ? 'less' : 'more'}
              </b>{' '}
              would remain by bedtime.
            </>
          ) : !drink.mg ? (
            'This serving adds no caffeine.'
          ) : max > 0 ? (
            'Slide to change the drink time. The bedtime estimate is rounded to the nearest mg.'
          ) : (
            'Your tracking day starts close to bedtime.'
          )}
        </p>
      )}
      {!chart && (
        <p className="sample-status" id="today-log-title" tabIndex={-1}>
          No drinks logged yet.
        </p>
      )}
    </div>
  );
}

export function Sources({
  day,
  reading,
}: {
  day: CaffeineDay;
  reading: (selection: { time: number; mg: number }) => ReactNode;
}) {
  const [time, setTime] = useState<number | 'now' | null>(null);
  const at = time === 'now' ? day.now : (time ?? day.bedtime);
  const total = activeAt(day.doses, at, day.params);
  const items = day.todayEntries.map((e) => ({
    id: e.id,
    label: e.data.label,
    time: formatTime(e.startAt),
    mg: activeAt([{ mg: e.value, at: e.startAt }], at, day.params),
  }));
  const carry = activeAt(
    day.doses.filter((d) => d.at < day.dayStart),
    at,
    day.params,
  );
  if (carry >= 0.5 || (!items.length && day.doses.length))
    items.push({ id: 'carryover', label: 'Earlier days', time: '', mg: carry });
  return (
    <div className="sources">
      {reading({ time: at, mg: total })}
      <div className="contributions">
        {items
          .sort((a, b) => b.mg - a.mg)
          .map((item) => (
            <div key={item.id}>
              <span>
                {item.label} <small>{item.time}</small>
              </span>
              <div>
                <i
                  style={{
                    width:
                      (total >= 0.5
                        ? item.mg / (items.length === 1 && day.todayTotal > 0 ? day.todayTotal : total)
                        : 0) *
                        100 +
                      '%',
                  }}
                />
              </div>
              <b>{Math.round(item.mg)} mg</b>
            </div>
          ))}
      </div>
      <div className="scrub">
        <Sun size={16} />
        <input
          type="range"
          min={0}
          max={Math.ceil((Math.max(day.now, day.bedtime) - day.dayStart) / MINUTE)}
          step={1}
          value={Math.round((at - day.dayStart) / MINUTE)}
          aria-valuetext={formatTime(at)}
          aria-label="Explore contributions by time"
          onChange={(e) => setTime(day.dayStart + +e.target.value * MINUTE)}
        />
        <button className="text-btn" onClick={() => setTime(time === null ? 'now' : null)}>
          {time === null ? 'Now' : 'Bedtime'}
        </button>
      </div>
      <p className="sub">
        {total < 0.5
          ? 'Less than 1 mg is estimated to be active at this time.'
          : items.length === 1 && day.todayTotal > 0
            ? 'About ' +
              Math.round((total / day.todayTotal) * 100) +
              '% of the serving is active at this time.'
            : 'Each bar shows one drink’s share of the active caffeine at that time.'}
      </p>
    </div>
  );
}
