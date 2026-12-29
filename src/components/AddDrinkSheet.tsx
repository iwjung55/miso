import { searchDrinks } from '../lib/drinkSearch';
import { recentServing } from '../lib/servings';
import type { CaffeineEntry } from '../metrics/caffeine';
import { LabelCalculator } from './DrinkInfo';
import { useDeferredValue, useLayoutEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Heart, Calculator, Clock3, Info, Plus, Search, SlidersHorizontal } from 'lucide-react';
import type { Settings } from '../data/types';
import { type Advice, tagFor } from '../advice/engine';
import type { CaffeineDay } from '../metrics/caffeine/derive';
import { DRINKS, type Drink, type DrinkKind } from '../metrics/caffeine/drinks';
import { formatDate, formatTime, logicalDayKey, logicalDayStart, MINUTE } from '../lib/time';
import { DrinkIcon } from './DrinkIcon';
import { ServingChoices, DrinkDialog, DrinkTime, localStamp, stampTime } from './TodayLog';
import '../styles/log.css';

import { Favorites, type FavoriteProps } from './Favorites';

interface Props {
  favorites: Omit<FavoriteProps, 'notify'>;
  open: boolean;
  onClose: () => void;
  usual: Drink[];
  entries: readonly CaffeineEntry[];
  customDrinks: Drink[];
  advice: Advice;
  day: CaffeineDay;
  settings: Settings;
  onPick: (drink: Drink, at: number) => void | Promise<string | null | void>;
  onDrinkInfo?: (drink: Drink) => void;
  onAddCustom: (label: string, mg: number, at: number, save: boolean) => Promise<string | null>;
}

const GROUPS: { kind: DrinkKind; title: string }[] = [
  { kind: 'coffee', title: 'Coffee' },
  { kind: 'tea', title: 'Tea' },
  { kind: 'energy', title: 'Energy drinks' },
  { kind: 'soda', title: 'Soda' },
  { kind: 'other', title: 'Other' },
];

const WHEN = [
  [0, 'Now'],
  [15, '15m ago'],
  [30, '30m ago'],
  [60, '1h ago'],
  ['pick', 'Pick'],
] as const;

export function AddDrinkSheet(props: Props) {
  return props.open ? <Picker {...props} /> : null;
}

function Picker({
  favorites,
  onClose,
  usual,
  entries,
  customDrinks,
  advice,
  day,
  settings,
  onPick,
  onAddCustom,
  onDrinkInfo,
}: Props) {
  const searchRef = useRef<HTMLInputElement>(null);
  const resultsRef = useRef<HTMLDivElement>(null);
  const [calculator, setCalculator] = useState(false);
  const outerPosition = useRef(0);
  const listPosition = useRef(0);
  const formRef = useRef<HTMLFormElement>(null);
  // Show the short list immediately. The rest of the illustrated menu can render in the background.
  const fullMenu = useDeferredValue(true, false);
  const [category, setCategory] = useState('All');
  const [query, setQuery] = useState('');
  const [half, setHalf] = useState(false);
  const q = query.trim();
  const { matches, draft, portion } = useMemo(() => searchDrinks(q, customDrinks), [q, customDrinks]);
  const factor = portion?.factor ?? (half ? 0.5 : 1);
  const mark = portion?.mark ?? (half ? '½' : '');
  const servingMg = (d: Drink) => Math.round(d.mg * factor);
  const [opened] = useState(Date.now);
  const last = useMemo(() => recentServing(entries, customDrinks, opened), [entries, customDrinks, opened]);
  const [when, setWhen] = useState<(typeof WHEN)[number][0]>(0);
  const [stamp, setStamp] = useState(() => localStamp(Date.now()));
  const [pickedDate, setPickedDate] = useState(false);
  const [choice, setChoice] = useState<Drink | 'custom' | null>(null);
  const [save, setSave] = useState(true);
  const [name, setName] = useState('');
  const [mg, setMg] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const preset = choice && choice !== 'custom' ? choice : null;
  const now = Date.now();
  const at = when === 'pick' ? stampTime(stamp) : now - when * MINUTE;
  const timeError =
    at === null
      ? 'Enter a valid local date and time.'
      : at > now
        ? 'Choose a time that has already passed.'
        : '';
  const canSave = !pending && !timeError;
  const pastBedtime = when === 0 && day.now >= day.bedtime;
  const priorLog = at !== null && at < day.dayStart ? logicalDayStart(at, settings.dayStartMin) : null;
  const differentDay = at !== null && logicalDayKey(at, 0) !== logicalDayKey(now, 0);

  useLayoutEffect(() => {
    const keyboard = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    if (!choice) {
      resultsRef.current?.scrollTo(0, listPosition.current);
      if (keyboard) searchRef.current?.focus({ preventScroll: true });
      resultsRef.current?.closest('.drink-dialog__inner')?.scrollTo(0, outerPosition.current);
    } else if (choice === 'custom') {
      const form = formRef.current!;
      const label = form.querySelector<HTMLInputElement>('input[type=text]')!;
      (label.value ? form.querySelector<HTMLInputElement>('input[type=number]') : label)?.focus();
    } else if (keyboard) {
      const dose = formRef.current?.querySelector<HTMLInputElement>('input[type=number]');
      dose?.focus();
      dose?.select();
    } else formRef.current?.focus();
  }, [choice]);

  const notQuick = (d: Drink) => !usual.some((u) => u.id === d.id);
  const groups = q
    ? [{ title: matches.length === 1 ? '1 result' : `${matches.length} results`, drinks: matches }]
    : category !== 'All'
      ? [
          {
            title: category,
            drinks: [...customDrinks, ...DRINKS].filter((d) =>
              category === '≤ 50 mg' ? d.mg <= 50 : GROUPS.find((g) => g.title === category)?.kind === d.kind,
            ),
          },
        ]
      : [
          { title: 'Suggested', drinks: usual },
          { title: 'Your drinks', drinks: customDrinks.filter(notQuick) },
          ...GROUPS.map(({ kind, title }) => ({
            title,
            drinks: DRINKS.filter((d) => d.kind === kind && notQuick(d)),
          })),
        ];

  const customize = (selected: Drink | 'custom') => {
    setError('');
    outerPosition.current = resultsRef.current?.closest('.drink-dialog__inner')?.scrollTop ?? 0;
    listPosition.current = resultsRef.current?.scrollTop ?? 0;
    setChoice(selected);
    setName(selected === 'custom' ? (draft?.label ?? q.slice(0, 60)) : selected.label);
    setMg(selected === 'custom' ? (draft ? String(draft.mg) : '') : String(servingMg(selected)));
  };

  const commit = async (drink: Drink | 'custom') => {
    if (!canSave || at === null) return;
    setPending(true);
    setError('');
    try {
      // Relative shortcuts count back from the tap, even when the sheet stayed open.
      const time = when === 'pick' ? at : Date.now() - when * MINUTE;
      const problem =
        drink === 'custom'
          ? await onAddCustom(name.trim(), Number(mg), time, save)
          : await onPick(drink, time);
      if (problem) setError(problem);
      else onClose();
    } catch {
      setError('Couldn’t save the drink. Check your storage and try again.');
    } finally {
      setPending(false);
    }
  };

  const pick = (d: Drink) => commit({ ...d, mg: servingMg(d) });
  const resultButtons = () => [
    ...(resultsRef.current?.querySelectorAll<HTMLButtonElement>('.drink-pick:enabled') ?? []),
  ];
  const focusResult = (index: number, buttons = resultButtons()) => {
    if (!buttons.length) return;
    if (index < 0) searchRef.current?.focus();
    else buttons[Math.min(index, buttons.length - 1)]?.focus();
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return setError('Give the drink a name.');
    const amount = Number(mg);
    if (!Number.isInteger(amount) || amount < 1 || amount > 1000)
      return setError('Use a whole number between 1 and 1000 mg.');
    void commit(preset ? { ...preset, mg: amount } : 'custom');
  };

  const note = (amount: number) => {
    if (when !== 0 || amount < 1 || amount > 1000) return null;
    // After bedtime the timing warning is shared by every drink. Show it once above the list.
    if (
      pastBedtime &&
      amount <= advice.profile.maxDoseMg &&
      day.todayTotal + amount <= advice.profile.maxDailyMg
    )
      return null;
    const tag = tagFor(amount, advice, day, settings);
    return (
      <span className="drink-tag" data-tone={tag.tone}>
        {tag.text}
      </span>
    );
  };

  const [pinNote, setPinNote] = useState<Parameters<FavoriteProps['notify']>>();
  const [editingPins, setEditingPins] = useState(false);
  const title = preset ? 'Adjust serving' : choice ? 'Custom drink' : 'Add a drink';

  return (
    <>
      <DrinkDialog
        title={title}
        pending={pending}
        picker={!choice}
        onClose={onClose}
        onBack={
          choice
            ? () => {
                setChoice(null);
                setError('');
              }
            : undefined
        }
      >
        <div className="drink-when">
          <div className="drink-summary">
            <p aria-live="polite">
              <Clock3 size={15} />
              {at === null
                ? 'Choose a time'
                : `Logging for ${differentDay ? formatDate(at) + ' · ' : ''}${formatTime(at)}`}
              {pastBedtime && (
                <span className="drink-tag" data-tone="warn">
                  Past bedtime
                </span>
              )}
            </p>
            {!choice &&
              (portion || draft ? (
                <span className="drink-portion">
                  {draft ? 'Total entered' : mark + (factor > 1 ? ' servings' : ' serving')}
                </span>
              ) : (
                <button
                  type="button"
                  className="drink-half"
                  role="switch"
                  aria-checked={half}
                  onClick={() => setHalf(!half)}
                >
                  <svg
                    aria-hidden="true"
                    width="20"
                    height="20"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="1.8"
                  >
                    <path d="M3 4Q11 2 20 4l1 16q-8 2-17 1Z" />
                    <path className="drink-tick" pathLength="1" d="m7 12 4 5Q17 5 22 3" strokeWidth="2.6" />
                  </svg>
                  Half servings
                </button>
              ))}
          </div>
          <div className="drink-choices" role="group" aria-label="When">
            {WHEN.map(([value, label]) => (
              <button key={value} type="button" aria-pressed={when === value} onClick={() => setWhen(value)}>
                {label}
              </button>
            ))}
          </div>
          {when === 'pick' && (
            <DrinkTime
              stamp={stamp}
              max={now}
              onChange={(next) => {
                // A later clock time defaults to yesterday, with the date visible and editable.
                if (next.date !== stamp.date) setPickedDate(true);
                else if (!pickedDate && next.time) {
                  const date = new Date(now);
                  if (next.time > localStamp(now).time) date.setDate(date.getDate() - 1);
                  next.date = logicalDayKey(date.getTime(), 0);
                }
                setStamp(next);
              }}
            />
          )}
          {timeError && (
            <p className="drink-error" role="alert">
              {timeError}
            </p>
          )}
          {priorLog !== null && <p role="status">Counts toward {formatDate(priorLog)} in Patterns.</p>}
        </div>
        {error && (
          <p className="drink-error" role="alert">
            {error}
          </p>
        )}
        {!choice ? (
          <>
            <div className="drink-search">
              <label>
                <Search size={18} />
                <span className="sr-only">Find a drink</span>
                <input
                  ref={searchRef}
                  type="search"
                  placeholder={`Search ${DRINKS.length + customDrinks.length} drinks`}
                  enterKeyHint="search"
                  value={query}
                  maxLength={80}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    resultsRef.current?.scrollTo(0, 0);
                  }}
                  onKeyDown={(e) => {
                    if (e.nativeEvent.isComposing || pending) return;
                    if (e.key === 'ArrowDown') {
                      e.preventDefault();
                      focusResult(0);
                    }
                    if (e.key !== 'Enter' || !q) return;
                    e.preventDefault();
                    const first = matches[0];
                    if (!first) customize('custom');
                    else if (matches.length > 1) focusResult(0);
                    else if (portion || servingMg(first) < 1 || servingMg(first) > 1000) customize(first);
                    else void pick(first);
                  }}
                />
              </label>
              <button
                type="button"
                className="btn btn--sm"
                disabled={pending}
                onClick={() => customize('custom')}
              >
                <Plus size={16} /> Custom
              </button>
            </div>
            {!q && (
              <div className="brew-filters" aria-label="Browse drinks" role="group">
                {['All', '≤ 50 mg', ...GROUPS.map((g) => g.title)].map((title) => (
                  <button
                    key={title}
                    type="button"
                    aria-pressed={category === title}
                    onClick={() => {
                      setCategory(title);
                      resultsRef.current?.scrollTo(0, 0);
                    }}
                  >
                    {title}
                  </button>
                ))}
              </div>
            )}
            <div
              className="drink-results"
              ref={resultsRef}
              onKeyDown={(e) => {
                if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
                const buttons = resultButtons();
                const index = buttons.findIndex((b) => b === e.target);
                if (index < 0) return;
                e.preventDefault();
                focusResult(index + (e.key === 'ArrowDown' ? 1 : -1), buttons);
              }}
            >
              <span className="sr-only" role="status">
                {draft
                  ? 'Using the typed total'
                  : mark
                    ? 'Showing ' + mark + ' servings'
                    : 'Showing regular servings'}
              </span>
              <span className="sr-only" role="status">
                {q &&
                  (draft ? 'Review ' + draft.label + ', ' + draft.mg + ' mg' : `${matches.length} results`)}
              </span>
              {!q && category === 'All' && !half && last && (
                <button
                  type="button"
                  className="drink-pick drink-repeat"
                  disabled={!canSave}
                  onClick={() => void commit({ ...last.item, mg: last.mg })}
                >
                  <DrinkIcon kind={last.item.kind} id={last.item.id} />
                  <span className="drink-name">
                    <span className="sr-only">Repeat </span>
                    {last.item.label}
                    <small title={formatDate(last.at) + ' · ' + formatTime(last.at)}>
                      Last serving{note(last.mg)}
                    </small>
                  </span>
                  <span className="drink-mg">
                    {last.mg} <small>mg</small>
                  </span>
                  <Plus size={17} />
                </button>
              )}
              {q && !matches.length && (
                <div className="drink-no-results">
                  <p>{draft ? draft.label + ' · ' + draft.mg + ' mg' : 'No drinks match “' + q + '”.'}</p>
                  {!draft && (
                    <p className="drink-note">
                      If you know the total, type it after the name, like “Chai 42mg”.
                    </p>
                  )}
                  <button type="button" className="btn" onClick={() => customize('custom')}>
                    {draft ? 'Review custom drink' : 'Add your own'}
                  </button>
                </div>
              )}
              {(fullMenu || q || !usual.length ? groups : groups.slice(0, 1)).map(
                ({ title, drinks }) =>
                  drinks.length > 0 && (
                    <section key={title}>
                      <div className="drink-results__heading">
                        <h3>{title}</h3>
                        {q && canSave && (
                          <span className="drink-shortcut">
                            {matches.length > 1 ? (
                              <>
                                <kbd>↓</kbd> to choose
                              </>
                            ) : (
                              <>
                                <kbd>Enter</kbd> to {portion ? 'review' : 'log'}
                              </>
                            )}
                          </span>
                        )}
                        {!q && title === 'Suggested' && (
                          <button
                            type="button"
                            className="choose-pins"
                            onClick={() => setEditingPins(true)}
                            disabled={pending}
                          >
                            <Heart size={15} fill={favorites.pins.length ? 'currentColor' : 'none'} />{' '}
                            Favorites
                          </button>
                        )}
                      </div>
                      {title === 'Suggested' && pinNote && (
                        <div className="pin-notice" role="status">
                          {pinNote[0]}
                          {pinNote[1] && (
                            <button
                              type="button"
                              onClick={async () => {
                                const undo = pinNote[1];
                                if (!undo) return;
                                setPinNote(undefined);
                                const problem = await undo.run().catch(() => 'Couldn’t undo this change.');
                                setPinNote([problem || undo.done]);
                              }}
                            >
                              Undo
                            </button>
                          )}
                        </div>
                      )}
                      <ul>
                        {drinks.map((d) => {
                          const amount = servingMg(d);
                          const outside = amount < 1 || amount > 1000;
                          return (
                            <li key={d.id}>
                              <button
                                type="button"
                                className="drink-pick"
                                disabled={!canSave || outside}
                                onClick={() => void pick(d)}
                              >
                                <DrinkIcon kind={d.kind} id={d.id} />
                                <span className="drink-name">
                                  <span className="sr-only">Log </span>
                                  {d.label}
                                  <small>
                                    {mark && (
                                      <b>
                                        {mark}{' '}
                                        {d.custom
                                          ? factor > 1
                                            ? 'servings'
                                            : 'serving'
                                          : factor < 1
                                            ? 'of '
                                            : ''}
                                      </b>
                                    )}
                                    {(!mark || !d.custom) && d.serving}
                                    {outside ? (
                                      <span className="drink-tag" data-tone="warn">
                                        Adjust amount
                                      </span>
                                    ) : (
                                      note(amount)
                                    )}
                                  </small>
                                </span>
                                <span className="drink-mg" data-adjusted={!!mark}>
                                  {amount} <small>mg</small>
                                </span>
                              </button>
                              <button
                                type="button"
                                className="drink-tool"
                                title="Adjust serving"
                                disabled={pending}
                                aria-label={`Adjust serving for ${d.label}`}
                                onClick={() => customize(d)}
                              >
                                <SlidersHorizontal size={17} />
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    </section>
                  ),
              )}
            </div>
          </>
        ) : (
          <form className="drink-form" tabIndex={-1} ref={formRef} onSubmit={submit}>
            {preset ? (
              <>
                <div className="drink-description">
                  <DrinkIcon kind={preset.kind} id={preset.id} />
                  <span className="drink-name">
                    {preset.label}
                    <small>
                      Regular · {preset.serving} ·{' '}
                      <span className="drink-range">
                        {preset.range ? `${preset.range[0]}–${preset.range[1]} mg` : `${preset.mg} mg`}
                      </span>
                    </small>
                  </span>
                  {onDrinkInfo && !preset.custom && (
                    <button
                      type="button"
                      className="drink-tool"
                      aria-label={`About ${preset.label}`}
                      title="Drink details"
                      onClick={() => onDrinkInfo(preset)}
                    >
                      <Info size={20} />
                    </button>
                  )}
                </div>
                <ServingChoices base={preset.mg} mg={mg} setMg={setMg} />
                {last?.item.id === preset.id && (
                  <button
                    type="button"
                    className="text-btn last-amount"
                    onClick={() => setMg(String(last.mg))}
                  >
                    Use last serving · {last.mg} mg
                  </button>
                )}
              </>
            ) : (
              <label>
                Drink name
                <input
                  required
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    setError('');
                  }}
                  type="text"
                  placeholder="Office coffee"
                  maxLength={60}
                />
              </label>
            )}
            <label>
              Caffeine (mg)
              <input
                required
                type="number"
                inputMode="numeric"
                placeholder="Check the label"
                min={1}
                max={1000}
                value={mg}
                onChange={(e) => setMg(e.target.value)}
              />
            </label>
            {note(Number(mg))}
            <button type="button" className="text-link" onClick={() => setCalculator(true)}>
              <Calculator size={16} /> Calculate from label
            </button>
            {!preset && (
              <label className="drink-save">
                <input
                  type="checkbox"
                  checked={save}
                  onChange={(e) => setSave(e.target.checked)}
                  disabled={pending}
                />
                Keep in my menu for next time
              </label>
            )}
            <button type="submit" disabled={!canSave} className="btn btn--key">
              {preset ? 'Log drink' : save ? 'Save and log' : 'Log once'}
            </button>
          </form>
        )}
      </DrinkDialog>
      {editingPins && (
        <Favorites
          {...favorites}
          notify={(...note) => setPinNote(note)}
          close={() => setEditingPins(false)}
        />
      )}
      {calculator && <LabelCalculator apply={setMg} close={() => setCalculator(false)} />}
    </>
  );
}
