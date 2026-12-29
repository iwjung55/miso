import type { Forecast } from './RecorderChart';
import { activeAt } from '../metrics/caffeine/model';
import { formatTime, shiftLogicalDay } from '../lib/time';
import { offerExample } from '../lib/horizon';
import { NextCup } from './NextCup';
import { Horizon } from './Horizon';
import { useRef, useState, type ReactNode } from 'react';
import { ArrowUpRight, ChevronDown, Plus, X } from 'lucide-react';
import { DRINKS, type Drink } from '../metrics/caffeine/drinks';

interface ShelfProps extends Forecast {
  sleep: ReactNode;
  compare: (id: string, half: boolean) => void;
  closed: boolean;
  drinks: Drink[];
  custom: Drink[];
  add: () => void;
  onPick: (drink: Drink, at: number) => Promise<string | null>;
}

export function DrinkShelf(props: ShelfProps) {
  const { drinks, custom, onPick, day } = props;
  const [preview, setPreview] = useState('');
  const [half, setHalf] = useState(false);
  const menu = [...new Map([...drinks, ...custom, ...DRINKS].map((d) => [d.id, d])).values()];
  const selected = menu.find((d) => d.id === preview) ?? drinks[0]!;
  const portion = half
    ? { ...selected, mg: Math.round(selected.mg / 2), label: '½ ' + selected.label }
    : selected;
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
  function changePreview(id: string) {
    setPreview(id);
    setHalf(false);
    requestAnimationFrame(() => {
      (id ? selector : previewButton).current?.focus({ preventScroll: true });
      page.current?.scrollIntoView({ block: 'start' });
    });
  }
  const save = async () => {
    if (lock.current || !preview || selected.id !== preview) return;
    lock.current = true;
    setPending(true);
    try {
      if (!(await onPick(portion, Date.now()))) changePreview('');
    } finally {
      setPending(false);
      lock.current = false;
    }
  };

  return (
    <>
      <section
        ref={page}
        className="daily-page"
        data-empty={empty}
        data-draft={!!preview}
        aria-label="Caffeine and sleep"
      >
        {!empty && (
          <div className="day-progress">
            <Horizon
              key={preview + (half ? '-half' : '')}
              day={day}
              settings={props.settings}
              serving={preview ? portion : null}
              mug={{ label: selected.label, preview: () => props.compare(selected.id, !!preview && half) }}
            />
          </div>
        )}
        <div className="daily-story">
          {empty ? (
            <>
              <div className="diary-label">
                <h2>Caffeine &amp; sleep</h2>
                <a className="reading" href="#/science">
                  No drinks logged yet.
                </a>
              </div>
            </>
          ) : preview ? (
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
                    {portion.label} now would take your {formatTime(bedtime)} estimate from{' '}
                    <b>{baseline} mg</b> to <b>{estimate} mg</b>.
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
          ) : (
            <div className="bed-estimate">
              <h2>By {formatTime(bedtime)}</h2>
              <p>
                About <b>{baseline} mg</b> of caffeine {past ? 'by your next bedtime' : 'left at bedtime'}.
              </p>
            </div>
          )}
          {!empty && (
            <NextCup
              day={day}
              advice={props.advice}
              settings={props.settings}
              closed={props.closed}
              usual={drinks}
              serving={preview ? portion : undefined}
              preview={(id) => props.compare(id, !!preview && half)}
            />
          )}
          {!preview && (
            <div className="cup-actions">
              <button type="button" className="btn btn--key" onClick={props.add}>
                <Plus size={19} /> Log a drink
              </button>
              <button
                ref={previewButton}
                type="button"
                className="try-first"
                onClick={() => changePreview(drinks[0]!.id)}
              >
                Preview a drink <ArrowUpRight size={16} />
              </button>
            </div>
          )}
        </div>
      </section>
      {!empty && (
        <div className="day-margin">
          <a className="reading" href="#/science">
            {day.todayEntries.length ? (
              <>
                <span>{day.todayTotal} mg logged</span> ·{' '}
                {day.todayTotal && day.activeNow < 0.5 && props.advice.peakAhead.mg > 2.5 ? (
                  <span>Absorbing</span>
                ) : (
                  Math.round(day.activeNow) + ' mg active now'
                )}
              </>
            ) : (
              'No drinks logged yet.'
            )}
          </a>
        </div>
      )}
      <div className="sleep-check">{props.sleep}</div>
    </>
  );
}
