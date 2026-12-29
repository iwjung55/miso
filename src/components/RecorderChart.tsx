import type { GoalTime } from '../lib/goalTime';
import { useId, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { Moon } from 'lucide-react';
import type { Settings } from '../data/types';
import { HALF_LIFE_BAND } from '../metrics/caffeine/constants';
import type { CaffeineDay } from '../metrics/caffeine/derive';
import { activeAt, projectedPeak, timeToPeakMs, type Dose } from '../metrics/caffeine/model';
import { formatHour, formatTime, HOUR, MINUTE, shiftLogicalDay } from '../lib/time';
import { useSize } from '../lib/hooks';
import type { Advice } from '../advice/engine';

// Use the same precision as the two readings above the plot.
const approx = (amount: number) => (amount < 0.5 ? '0' : '≈' + Math.round(amount));

// Two interlocking rows of seigaiha. Keep the repeat in screen pixels so it
// stays fine enough to distinguish the ink from the plotted measurements.
export function WavePattern({ id }: { id: string }) {
  return (
    <pattern id={id} patternUnits="userSpaceOnUse" width="32" height="16">
      {[
        [16, 8],
        [0, 16],
        [32, 16],
        [16, 24],
        [0, 32],
        [32, 32],
      ].map(([x, y]) => (
        <g key={x + '-' + y} transform={`translate(${x} ${y})`}>
          <path d="M-16 0a16 16 0 0 1 32 0Z" fill="var(--pen-caffeine)" />
          {[15, 12, 9, 6, 3].map((r) => (
            <path
              key={r}
              d={`M${-r} 0a${r} ${r} 0 0 1 ${2 * r} 0`}
              fill="none"
              stroke="var(--paper)"
              strokeWidth=".95"
            />
          ))}
        </g>
      ))}
    </pattern>
  );
}

export interface Forecast {
  day: CaffeineDay;
  settings: Settings;
  advice: Advice;
}
export function RecorderChart({
  day,
  settings,
  advice,
  extra,
  alternate,
  scheduled,
  sample = false,
  illustrated = false,
  range = false,
  renderReading,
}: Forecast & {
  extra?: Dose;
  alternate?: Dose[];
  range?: boolean;
  sample?: boolean;
  illustrated?: boolean;
  scheduled?: GoalTime;
  renderReading?: (selection: { time: number; mg: number } | null) => ReactNode;
}) {
  const shade = useId();
  const dusk = useId();
  const waves = useId();
  const keyboardProbe = useRef(false);
  const [ref, { width: w, height: h }] = useSize<HTMLDivElement>();
  const [probe, setProbe] = useState<{ start: number; time: number } | null>(null);
  const { dayStart: start, now, params, doses, bedtime } = day;
  const { profile: p, windows } = advice;
  // A tab can stay open across a day boundary. A stale selection belongs to yesterday.
  const cursor = probe?.start === start ? probe.time : null;
  const seek = (time: number | null) => setProbe(time === null ? null : { start, time });
  const end = shiftLogicalDay(start, 1, settings.dayStartMin);
  const data = useMemo(() => {
    const times = new Set([
      start,
      now,
      end,
      bedtime,
      ...day.todayEntries.map((e) => e.startAt),
      ...windows.flatMap((i) => [i.start, i.end]),
    ]);
    const upcoming = projectedPeak(doses, now, params);
    if (upcoming.at <= end) times.add(upcoming.at);
    if (extra) times.add(extra.at);
    for (const dose of doses) {
      if (dose.at >= start && dose.at <= end) times.add(dose.at);
      const peakTime = dose.at + timeToPeakMs(params);
      if (peakTime >= start && peakTime <= end) times.add(peakTime);
    }
    alternate?.forEach((d) => {
      if (d.at >= start) times.add(d.at);
    });
    for (let t = start; t < end; t += 4 * MINUTE) times.add(t);
    const fast = { halfLifeHours: params.halfLifeHours * HALF_LIFE_BAND.low };
    const slow = { halfLifeHours: params.halfLifeHours * HALF_LIFE_BAND.high };
    const preview = alternate ?? (extra ? [...doses, extra] : doses);
    return [...times]
      .sort((a, b) => a - b)
      .map((t) => ({
        t,
        mg: activeAt(doses, t, params),
        low: activeAt(doses, t, fast),
        high: activeAt(doses, t, slow),
        whatIf: activeAt(preview, t, params),
      }));
  }, [day, windows, start, now, end, bedtime, params, doses, extra, alternate]);
  const highest = data.reduce((best, next) => (next.mg > best.mg ? next : best));
  const compact = w < 490;
  const l = compact ? 30 : 36,
    r = w - 14,
    top = 30,
    bottom = h - (range ? 51 : 31);
  const x = (t: number) => l + ((t - start) / (end - start)) * (r - l);
  const peak = Math.max(range ? p.ceilingMg : 10, ...data.map((s) => Math.max(s.high, s.whatIf)));
  const step =
    peak <= 20 ? 5 : peak <= 100 ? 25 : peak <= 250 ? 50 : peak <= 500 ? 100 : Math.ceil(peak / 500) * 100;
  const max = Math.ceil(peak / step) * step;
  const y = (mg: number) => bottom - ((bottom - top) * mg) / max;
  const points = (key: 'mg' | 'low' | 'high' | 'whatIf', from = start, to = end, reverse = false) => {
    const d = data.filter((s) => s.t >= from && s.t <= to);
    if (reverse) d.reverse();
    return d.map((s) => x(s.t).toFixed(1) + ',' + y(s[key]).toFixed(1)).join(' ');
  };
  const ticks = Array.from({ length: (end - start) / HOUR }, (_, index) => start + index * HOUR);
  const area = l + ',' + bottom + ' ' + points('mg') + ' ' + r + ',' + bottom;
  const hourLabels: number[] = [];
  for (let t = start; t < end; t += (w < 320 ? 8 : compact ? 6 : 3) * HOUR)
    if (x(t) < r - 20) hourLabels.push(t);
  const showBedtime = !!renderReading && sample;
  const pos = cursor === null ? (showBedtime ? bedtime : now) : Math.max(start, Math.min(cursor, end));
  const amount = activeAt(doses, pos, params);
  const label =
    (sample ? 'Example · ' : '') +
    formatTime(pos) +
    ' · ' +
    approx(amount) +
    ' mg' +
    (alternate || (extra && pos >= extra.at)
      ? ' → ' + approx(activeAt(alternate ?? [...doses, extra!], pos, params)) + ' mg'
      : '');
  const inGoal = scheduled && pos >= scheduled.start && pos < scheduled.end;
  const onPointer = (e: PointerEvent<SVGSVGElement>) => {
    if (e.type === 'pointermove' && e.pointerType !== 'mouse' && !e.buttons) return;
    keyboardProbe.current = false;
    const f = (e.clientX - e.currentTarget.getBoundingClientRect().left - l) / (r - l);
    seek(start + Math.round((f * (end - start)) / MINUTE) * MINUTE);
  };
  const onKey = (e: KeyboardEvent<SVGSVGElement>) => {
    if (e.key === 'Escape' && cursor === null) return;
    const by = e.shiftKey ? HOUR : 15 * MINUTE;
    const actions: Record<string, number | null> = {
      ArrowLeft: pos - by,
      ArrowDown: pos - by,
      ArrowRight: pos + by,
      ArrowUp: pos + by,
      Home: start,
      End: end,
      ...(scheduled ? { PageUp: scheduled.end, PageDown: scheduled.start } : {}),
      Escape: null,
    };
    const value = actions[e.key];
    if (value !== undefined) {
      e.preventDefault();
      keyboardProbe.current = value !== null;
      seek(value);
    }
  };
  const bandEnd = Math.min(p.focusEnd, bedtime);
  const bandW = x(bandEnd) - x(p.focusStart);
  // Omit the duplicate in-chart label when a curve would run through it.
  const titleY = y(p.ceilingMg) + 16;
  const showTitle =
    bandW > 107 &&
    titleY + 4 < y(p.floorMg) &&
    !data.some((s) => {
      const rel = x(s.t) - x(p.focusStart);
      return (
        rel >= 0 &&
        rel <= 84 &&
        [s.mg, s.whatIf].some((value) => y(value) >= titleY - 14 && y(value) <= titleY + 5)
      );
    });
  const nowX = x(now);
  const chipW = Math.min(w - 4, label.length * 7 + 24);
  const longest = windows.reduce<(typeof windows)[number] | undefined>(
    (a, b) => (a && a.end - a.start > b.end - b.start ? a : b),
    undefined,
  );
  return (
    <figure className="chart-figure">
      {renderReading?.(cursor === null ? null : { time: pos, mg: amount })}
      <div ref={ref} className="paper">
        {w > 80 && h > 100 && (
          <svg
            className="chart"
            width={w}
            height={h}
            tabIndex={0}
            role="slider"
            aria-label="Active caffeine by time"
            aria-valuemin={0}
            aria-valuemax={Math.round((end - start) / MINUTE)}
            aria-valuenow={Math.round((pos - start) / MINUTE)}
            aria-valuetext={label + (inGoal ? ' · During goal hours' : '')}
            aria-description={
              scheduled ? 'Page Down moves to the start of your goal. Page Up moves to the end.' : undefined
            }
            onPointerMove={onPointer}
            onPointerDown={onPointer}
            onPointerLeave={(e) => e.pointerType === 'mouse' && !keyboardProbe.current && seek(null)}
            onBlur={() => seek(null)}
            onKeyDown={onKey}
          >
            <rect
              x={x(bedtime)}
              y={top}
              width={Math.max(0, r - x(bedtime))}
              height={bottom - top}
              fill={illustrated ? 'url(#' + dusk + ')' : 'var(--night)'}
            />
            {scheduled && (
              <g className="goal-mark">
                <rect
                  x={x(scheduled.start)}
                  y={top}
                  width={x(scheduled.end) - x(scheduled.start)}
                  height={bottom - top}
                  fill="currentColor"
                  opacity={inGoal && cursor !== null ? 0.18 : 0.09}
                />
                <path
                  d={
                    'M' +
                    x(scheduled.start) +
                    ' ' +
                    (top + 5) +
                    'V' +
                    (top - 1) +
                    'H' +
                    x(scheduled.end) +
                    'V' +
                    (top + 5)
                  }
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={2}
                  strokeLinecap="round"
                />
              </g>
            )}
            {Array.from({ length: max / step + 1 }, (_, i) => i * step).map((mg) => (
              <g key={mg}>
                <text x={l - 8} y={y(mg) + 4} textAnchor="end">
                  {mg}
                </text>
                <line
                  x1={l}
                  x2={r}
                  y1={y(mg)}
                  y2={y(mg)}
                  stroke="var(--line)"
                  strokeDasharray={mg ? '3 4' : undefined}
                />
              </g>
            ))}
            {range && bandW > 0 && (
              <g>
                <rect
                  x={x(p.focusStart)}
                  y={y(p.ceilingMg)}
                  width={bandW}
                  height={y(p.floorMg) - y(p.ceilingMg)}
                  fill="var(--accent)"
                  opacity=".1"
                />
                {[p.ceilingMg, p.floorMg].map((v) => (
                  <line
                    key={v}
                    x1={x(p.focusStart)}
                    x2={x(bandEnd)}
                    y1={y(v)}
                    y2={y(v)}
                    stroke="var(--accent)"
                    opacity=".55"
                    strokeDasharray="4 4"
                  />
                ))}
                {showTitle && (
                  <text x={x(p.focusStart) + 7} y={titleY} className="band-title">
                    Modeled range
                  </text>
                )}
              </g>
            )}
            {illustrated &&
              ticks.map((t) => (
                <line
                  key={t}
                  x1={x(t)}
                  x2={x(t)}
                  y1={bottom}
                  y2={bottom + (hourLabels.includes(t) ? 6 : 3)}
                  stroke="var(--muted)"
                  opacity={hourLabels.includes(t) ? 0.7 : 0.35}
                />
              ))}
            {hourLabels.map((t) => (
              <text x={x(t)} y={bottom + 23} textAnchor="middle" key={t}>
                {formatHour(t)}
              </text>
            ))}
            <line
              x1={x(bedtime)}
              x2={x(bedtime)}
              y1={top}
              y2={bottom}
              stroke="var(--muted)"
              strokeDasharray="3 5"
            />
            {Math.abs(x(bedtime) - nowX) > 42 && (
              <Moon x={x(bedtime) - 7} y={7} size={15} color="var(--muted)" />
            )}
            <defs>
              {illustrated && <WavePattern id={waves} />}
              <linearGradient id={dusk} x1="0%" y1="0%" x2="0%" y2="100%">
                <stop stopColor="var(--night)" />
                <stop offset="100%" stopColor="var(--night)" stopOpacity=".25" />
              </linearGradient>
              <linearGradient id={shade} x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="var(--pen-caffeine)" stopOpacity={illustrated ? 0.34 : 0.19} />
                <stop offset="100%" stopColor="var(--pen-caffeine)" stopOpacity=".015" />
              </linearGradient>
            </defs>
            <polygon points={area} fill={'url(#' + shade + ')'} />
            {illustrated && <polygon points={area} fill={'url(#' + waves + ')'} opacity=".26" />}
            <polygon
              points={points('low') + ' ' + points('high', start, end, true)}
              fill="var(--pen-caffeine)"
              opacity={illustrated ? 0.16 : 0.12}
            />
            <polyline className="trace" points={points('mg', start, now)} />
            <polyline className="trace projected" points={points('mg', now)} />
            {extra && <polyline className="trace scenario" points={points('whatIf', extra.at)} />}
            {alternate && <polyline className="trace scenario" points={points('whatIf')} />}
            {range && (
              <>
                <line
                  x1={l}
                  x2={r}
                  y1={h - 8}
                  y2={h - 8}
                  stroke="var(--line)"
                  strokeWidth={4}
                  strokeLinecap="round"
                />
                {windows.map((i) => (
                  <g key={i.start}>
                    {[false, true].map((future) => {
                      const a = future ? Math.max(i.start, now) : i.start,
                        b = future ? i.end : Math.min(now, i.end);
                      return (
                        b > a && (
                          <g key={String(future)}>
                            <polyline
                              className={'trace emphasis' + (future ? ' projected' : '')}
                              points={points('mg', a, b)}
                            />
                            <rect
                              x={x(a)}
                              y={h - 12}
                              width={x(b) - x(a)}
                              height={8}
                              rx={2}
                              fill="var(--accent)"
                              opacity={future ? 0.55 : 1}
                            />
                          </g>
                        )
                      );
                    })}
                    <line
                      x1={x(i.peakAt)}
                      x2={x(i.peakAt)}
                      y1={h - 16}
                      y2={h - 2}
                      stroke="var(--accent)"
                      strokeWidth={2}
                    />
                  </g>
                ))}
              </>
            )}
            {day.todayEntries.map((e) => (
              <circle key={e.id} cx={x(e.startAt)} cy={bottom} r={3} fill="var(--pen-caffeine)">
                <title>
                  {e.data.label} · {e.value} mg
                </title>
              </circle>
            ))}
            {illustrated && (showBedtime || Math.abs(x(bedtime) - nowX) > 12) && (
              <circle
                className="bed-location"
                cx={x(bedtime)}
                cy={y(activeAt(doses, bedtime, params))}
                r={3.5}
                fill="var(--paper)"
                stroke="var(--pen-caffeine)"
                strokeWidth={1.8}
              />
            )}
            <line x1={nowX} x2={nowX} y1={top - 6} y2={bottom} stroke="var(--pen-caffeine)" opacity=".55" />
            <text x={Math.min(r - 2, Math.max(l + 3, nowX))} y={17} textAnchor="middle" className="now-label">
              Now
            </text>
            <circle
              className="now-pulse"
              cx={nowX}
              cy={y(day.activeNow)}
              r="9"
              fill="var(--pen-caffeine)"
              opacity=".16"
            />
            <circle
              className="now-location"
              cx={nowX}
              cy={y(day.activeNow)}
              r={5}
              fill="var(--pen-caffeine)"
              stroke="var(--surface)"
              strokeWidth={2}
            />
            {cursor !== null && (
              <g className="probe" pointerEvents="none">
                <line x1={x(pos)} x2={x(pos)} y1={top} y2={bottom} stroke="var(--ink)" />
                <circle cx={x(pos)} cy={y(amount)} r={4} fill="var(--ink)" />
                {(!renderReading || alternate) && (
                  <g
                    transform={'translate(' + Math.max(2, Math.min(w - chipW - 2, x(pos) - chipW / 2)) + ',1)'}
                  >
                    <rect width={chipW} height={25} rx={7} fill="var(--ink)" />
                    <text x={chipW / 2} y={17} textAnchor="middle" className="read-cursor">
                      {label}
                    </text>
                  </g>
                )}
              </g>
            )}
          </svg>
        )}
      </div>
      <figcaption className="legend">
        <span>
          <i />
          {sample ? 'Example' : 'Estimate'}
        </span>
        <span>
          <i className="dashed" />
          Forecast
        </span>
        {scheduled && (
          <span className="goal-caption">
            <i />
            Today’s goal
            <span className="sr-only">
              {' '}
              {formatTime(scheduled.start)} to {formatTime(scheduled.end)}
            </span>
          </span>
        )}
        {alternate ? (
          <span>
            <i className="sample" />
            Replay
          </span>
        ) : extra ? (
          <span>
            <i className="sample" />
            With drink
          </span>
        ) : (
          range && (
            <span>
              <i className="green" />{' '}
              {longest ? formatTime(longest.start) + ' – ' + formatTime(longest.end) : 'No window yet'}
            </span>
          )
        )}
        {!range && !extra && !alternate && highest.mg >= 0.5 && (
          <button
            className="peak-jump"
            aria-pressed={cursor === highest.t}
            onClick={() => seek(cursor === highest.t ? null : highest.t)}
          >
            {cursor === highest.t ? (showBedtime ? 'Back to bedtime' : 'Back to now') : 'Peak · ' + formatTime(highest.t)}
          </button>
        )}
      </figcaption>
      <span className="sr-only">
        Estimated {approx(day.activeNow)} mg now and {approx(day.activeAtBedtime)} mg at bedtime.{' '}
        {range &&
          windows.map((i) => formatTime(i.start) + ' to ' + formatTime(i.end) + ' in range. ').join('')}
        Use arrow keys to explore.
      </span>
    </figure>
  );
}
