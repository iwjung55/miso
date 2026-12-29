import type { Forecast } from './RecorderChart';
import { activeAt } from '../metrics/caffeine/model';
import { formatTime, shiftLogicalDay } from '../lib/time';
import { offerExample } from '../lib/horizon';
import { NextCup } from './NextCup';
import { Horizon } from './Horizon';
import { useLayoutEffect, useRef, useState } from 'react';
import { ChevronRight, ChevronDown, X } from 'lucide-react';
import { DrinkIcon } from './DrinkIcon';
import { DRINKS, type Drink } from '../metrics/caffeine/drinks';

interface ShelfProps extends Forecast {
  compare: (id: string, half: boolean) => void;
  closed: boolean;
  drinks: Drink[];
  custom: Drink[];
  onPick: (drink: Drink, at: number) => Promise<string | null>;
}

export function DrinkShelf(props: ShelfProps) {
  const { drinks, custom, onPick, day } = props;
  const [preview, setPreview] = useState('');
  const [expanded, showForecast] = useState(false);
  const [half, setHalf] = useState(false);
  const menu = [...new Map([...drinks, ...custom, ...DRINKS].map((d) => [d.id, d])).values()];
  const selected = menu.find((d) => d.id === preview) ?? drinks[0]!;
  const portion = half
    ? { ...selected, mg: Math.round(selected.mg / 2), label: '½ ' + selected.label }
    : selected;
  const { maxDoseMg, maxDailyMg } = props.advice.profile;
  const past = day.now >= day.bedtime;
  const bedtime = past
    ? shiftLogicalDay(
        day.bedtime,
        1,
        new Date(day.bedtime).getHours() * 60 + new Date(day.bedtime).getMinutes(),
      )
    : day.bedtime;
  const baseline = Math.round(activeAt(day.doses, bedtime, day.params));
  const estimate = preview
    ? Math.round(activeAt([...day.doses, { at: day.now, mg: portion.mg }], bedtime, day.params))
    : baseline;
  const blank = offerExample(day, false);
  const empty = blank && !preview;
  const lock = useRef(false);
  const page = useRef<HTMLElement>(null);
  const [pending, setPending] = useState(false);
  const previewButton = useRef<HTMLButtonElement>(null);
  const selector = useRef<HTMLSelectElement>(null);
  const focusPreview = useRef(false);
  useLayoutEffect(() => {
    if (!focusPreview.current) return;
    focusPreview.current = false;
    (preview ? selector : previewButton).current?.focus({ preventScroll: true });
    page.current?.scrollIntoView({ block: preview ? 'start' : 'nearest' });
  }, [preview]);
  function changePreview(id: string) {
    focusPreview.current = true;
    setPreview(id);
    setHalf(false);
    showForecast(false);
  }
  const save = async () => {
    if (lock.current || !preview || selected.id !== preview) return;
    lock.current = true;
    setPending(true);
    try {
      // A serving changes the dose, never the menu name. This also lets the
      // picker match the exact last serving and offer it again.
      if (!(await onPick({ ...selected, mg: portion.mg }, Date.now()))) changePreview('');
    } finally {
      setPending(false);
      lock.current = false;
    }
  };

  const absorbing = day.activeNow < 0.5 && props.advice.peakAhead.mg > 2.5;
  const dailyWarning =
    day.todayTotal > maxDailyMg
      ? 'Above your ' + maxDailyMg + ' mg daily limit'
      : !past && baseline > props.settings.bedtimeTargetMg
        ? 'Above your ' + props.settings.bedtimeTargetMg + ' mg bedtime target'
        : '';
  const reading = (
    <a className="reading" href="#/science">
      {blank ? (
        'No drinks logged yet.'
      ) : (
        <>
          <span>{day.todayEntries.length ? day.todayTotal + ' mg logged' : 'Earlier drinks'}</span> ·{' '}
          {absorbing ? 'Absorbing' : Math.round(day.activeNow) + ' mg active now'}
        </>
      )}
      {!blank && !preview && dailyWarning && <span className="limit-note">{dailyWarning}</span>}
      <span className="sr-only"> · Open Science</span>
    </a>
  );
  const forecastOpen = !!preview || (!blank && expanded);
  return (
    <section
      ref={page}
      className="daily-page"
      data-empty={empty}
      data-draft={!!preview}
      aria-label="Caffeine and sleep"
    >
      {!preview ? (
        <div className="caffeine-line">
          {empty && <DrinkIcon kind="coffee" id="espresso" />}
          <div className="caffeine-detail">
            <h2>
              {empty ? (
                'Caffeine'
              ) : (
                <button
                  type="button"
                  aria-expanded={forecastOpen}
                  aria-label={'≈' + baseline + ' mg by ' + formatTime(bedtime) + ', caffeine forecast'}
                  onClick={() => showForecast(!expanded)}
                >
                  <span>
                    ≈{baseline} mg by {formatTime(bedtime)}
                  </span>
                  <ChevronDown size={15} aria-hidden="true" />
                </button>
              )}
            </h2>
            {reading}
          </div>
          <div className="cup-actions">
            <button
              ref={previewButton}
              type="button"
              className="try-first"
              aria-label="Preview a drink"
              onClick={() => changePreview(drinks[0]!.id)}
            >
              Preview <ChevronRight size={15} aria-hidden="true" />
            </button>
          </div>
        </div>
      ) : (
        <div className="daily-story">
          <div
            className="try-cup"
            onKeyDown={(e) => {
              if (e.key === 'Escape' && !pending) changePreview('');
            }}
          >
            <div className="draft-title">
              <h2>Preview a drink</h2>
              <button
                className="icon-button"
                disabled={pending}
                aria-label="Cancel preview"
                onClick={() => changePreview('')}
              >
                <X size={20} />
              </button>
            </div>
            <div className="draft-picker">
              <label>
                <select
                  aria-label="Drink to preview"
                  ref={selector}
                  disabled={pending}
                  value={preview}
                  onChange={(e) => setPreview(e.target.value)}
                >
                  {selected.id !== preview && (
                    <option disabled value={preview}>
                      Choose another drink
                    </option>
                  )}
                  {menu.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.label} · {d.mg} mg
                    </option>
                  ))}
                </select>
                <ChevronDown size={16} />
              </label>
              <div className="toggle">
                <button disabled={pending} aria-pressed={!half} onClick={() => setHalf(false)}>
                  Full
                </button>
                <button disabled={pending} aria-pressed={half} onClick={() => setHalf(true)}>
                  Half
                </button>
              </div>
            </div>
            <p aria-live="polite">
              {selected.id === preview ? (
                <>
                  {portion.label} now would {baseline === estimate ? 'keep' : 'raise'} your{' '}
                  <time dateTime={new Date(bedtime).toISOString()}>{formatTime(bedtime)}</time> estimate{' '}
                  {baseline === estimate ? (
                    <>
                      near <b>{estimate} mg</b>.
                    </>
                  ) : (
                    <>
                      from <b>{baseline} mg</b> to <b>{estimate} mg</b>.
                    </>
                  )}
                  {portion.mg > maxDoseMg ? (
                    <strong> Over the {maxDoseMg} mg per drink limit.</strong>
                  ) : day.todayTotal + portion.mg > maxDailyMg ? (
                    <strong> This would exceed your {maxDailyMg} mg daily limit.</strong>
                  ) : null}
                </>
              ) : (
                'This drink is no longer available.'
              )}
            </p>
            <button
              className="btn btn--key"
              disabled={pending || selected.id !== preview || portion.mg < 1}
              onClick={() => void save()}
            >
              Log {portion.mg} mg now
            </button>
          </div>
        </div>
      )}
      {forecastOpen && (
        <div className="daily-story opened-forecast">
          <div className="day-progress">
            <Horizon
              key={preview + (half ? '-half' : '')}
              day={day}
              settings={props.settings}
              serving={preview ? portion : null}
              mug={{ label: selected.label, preview: () => props.compare(selected.id, !!preview && half) }}
            />
          </div>
          <NextCup
            day={day}
            advice={props.advice}
            settings={props.settings}
            closed={props.closed}
            usual={drinks}
            serving={preview ? portion : undefined}
            preview={(id) => props.compare(id, !!preview && half)}
          />

          {preview && <div className="day-margin">{reading}</div>}
        </div>
      )}
    </section>
  );
}
