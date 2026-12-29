import { ArrowUpRight, RotateCcw, ArrowLeftRight } from 'lucide-react';
import { useMemo, useState } from 'react';
import notes from '../art/press/notes.webp';
import { formatTime, formatWeekday } from '../lib/time';
import { projectHorizon } from '../lib/horizon';
import type { Forecast } from './RecorderChart';

type Props = Pick<Forecast, 'day' | 'settings'> & {
  mug: { label: string; preview: () => void };
  serving: { label: string; mg: number } | null;
};

export function Horizon({ day, settings, serving, mug }: Props) {
  const [cursor, move] = useState<number | null>(null);
  const preview = serving;
  const target = settings.bedtimeTargetMg;
  const draftMg = preview?.mg;
  const { series, baseline, hours, peak, peakIndex, top, belowAt, bedtimeMg } = useMemo(
    () => projectHorizon(day, target, draftMg),
    [day, target, draftMg],
  );
  const count = series.length - 1;
  const x = (i: number) => (320 * i) / count;
  const y = (mg: number) => 106 - (94 * mg) / top;
  const path = (data: typeof series) =>
    'M' + data.map(({ mg }, i) => x(i).toFixed(2) + ',' + y(mg).toFixed(2)).join(' L');
  const line = path(series);
  const tick = Math.min(cursor ?? peakIndex, count);
  const point = cursor === null ? peak : series[tick]!;
  const reading = Math.round(point.mg);
  const laterDay = belowAt && new Date(belowAt).toDateString() !== new Date(day.now).toDateString();
  const tickLabel = tick === 0 ? 'Now' : (cursor === null ? 'Peak around ' : 'At ') + formatTime(point.t);
  const targetStatus = belowAt
    ? 'Below by ' + (laterDay ? formatWeekday(belowAt) + ' ' : '') + formatTime(belowAt)
    : peak.mg <= target
      ? 'Within target'
      : 'Above for 72h+';
  const bedIndex = ((day.bedtime - day.now) / 3600000 / hours) * 320;
  return (
    <section data-preview={!!preview} className="mini-forecast" aria-label="Caffeine forecast">
      <a href="#/science">
        <h2>Caffeine forecast</h2>
        <ArrowUpRight size={20} />
      </a>
      {serving ? (
        <p className="forecast-serving">
          Preview · {serving.label} · {serving.mg} mg now
        </p>
      ) : (
        <p>Estimate from your log</p>
      )}
      <button
        className="forecast-art"
        title={'Preview ' + mug.label}
        aria-label={'Preview ' + mug.label + ' with Miso'}
        onClick={mug.preview}
      >
        <img src={notes} alt="" />
        <ArrowLeftRight size={13} />
      </button>
      <div className="mini-forecast-readout" data-digits={Math.min(5, String(Math.round(peak.mg)).length)}>
        <b>
          {reading} <small>mg</small>
        </b>
        <span>{tickLabel}</span>
        {cursor !== null && (
          <button type="button" aria-label="Reset forecast cursor" onClick={() => move(null)}>
            <RotateCcw size={17} />
          </button>
        )}
      </div>
      <div className="mini-forecast-plot">
        <svg viewBox="0 0 320 108" preserveAspectRatio="none" fill="none" aria-hidden="true">
          <defs>
            <pattern id="hatching" width="9" height="9" patternUnits="userSpaceOnUse">
              <path
                d="M-1 10 10-1M-1 5 5-1M3.5 9.5 9.5 3.5"
                stroke="var(--ink)"
                strokeWidth=".7"
                opacity=".33"
              />
            </pattern>
            <linearGradient id="ink-wash" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop stopColor="var(--ink)" stopOpacity=".19" />
              <stop offset="1" stopColor="var(--paper)" stopOpacity=".03" />
            </linearGradient>
          </defs>
          <path d={line + ' V106 H0Z'} fill="url(#ink-wash)" />
          <path d={line + ' V106 H0Z'} fill="url(#hatching)" />
          {bedIndex > 0 && bedIndex < 320 && (
            <g>
              <path d={`M${bedIndex} 13V106`} stroke="var(--ink)" opacity=".6" strokeDasharray="2 4" />
              <path
                transform={`translate(${bedIndex},6)`}
                fill="var(--ink)"
                d="M-1-5A5 5 0 1 0 5 1A5 5 0 0 1-1-5Z"
              />
            </g>
          )}
          {target > 0 && target < top && (
            <path
              d={'M0 ' + y(target) + 'h320'}
              stroke="var(--accent)"
              strokeOpacity=".78"
              strokeDasharray="4 4"
            />
          )}
          {baseline.length > 0 && (
            <path d={path(baseline)} stroke="var(--scenario)" strokeWidth="1.6" strokeDasharray="2 4" />
          )}
          <path
            d={line}
            stroke="var(--ink)"
            strokeWidth="2"
            vectorEffect="non-scaling-stroke"
            strokeLinecap="round"
          />
          <path d={'M' + x(tick) + ' 2V106'} stroke="currentColor" strokeOpacity=".28" />
        </svg>
        <i style={{ left: x(tick) / 3.2 + '%', top: y(point.mg) / 1.08 + '%' }} />
        <input
          type="range"
          min={0}
          max={count}
          value={Math.round(tick)}
          aria-label="Explore caffeine forecast"
          aria-valuetext={(serving ? 'Preview, ' : '') + reading + ' mg at ' + formatTime(point.t)}
          onChange={(event) => move(event.currentTarget.valueAsNumber)}
        />
      </div>
      <div className="mini-forecast-axis">
        {[0, 1, 2, 3, 4].map((index) => (
          <span key={index}>
            {index
              ? formatTime(day.now + ((hours * index) / 4) * 3600000)
                  .replace(':00 ', ' ')
                  .replace(' AM', 'a')
                  .replace(' PM', 'p')
              : 'Now'}
          </span>
        ))}
      </div>
      {baseline.length > 0 && <div className="forecast-baseline">Dotted line · Without this drink</div>}
      <div className="mini-forecast-note">
        <span>{target} mg target</span>
        <b>
          {target > 0
            ? targetStatus
            : day.bedtime > day.now
              ? '≈' + Math.round(bedtimeMg) + ' mg at bedtime'
              : 'Bedtime passed'}
        </b>
      </div>
    </section>
  );
}
