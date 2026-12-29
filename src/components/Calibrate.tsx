import { nativeApp } from '../lib/platform';
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import {
  resetPreferences,
  undoPreferenceReset,
  downloadExport,
  eraseEverything,
  removeCustomDrink,
  restoreCustomDrink,
  updateSettings,
} from '../data/store';
import type { Settings } from '../data/types';
import { ASSUMED_WEIGHT_KG } from '../advice/profile';
import { formatWeight, weightInput } from '../advice/weight';
import type { CaffeineEntry } from '../metrics/caffeine';
import { DEFAULT_DAILY_LIMIT_MG, DEFAULT_REFERENCE_DOSE_MG, HALF_LIFE_BAND } from '../metrics/caffeine/constants';
import type { CaffeineDay } from '../metrics/caffeine/derive';
import type { Drink } from '../metrics/caffeine/drinks';
import { doseActiveAfter } from '../metrics/caffeine/model';
import { formatTime, hhmmToMin, HOUR, minToHHMM } from '../lib/time';
import type { UndoAction } from '../App';
import { approx } from '../lib/format';
import { RecorderChart } from './RecorderChart';
import { BackupImport } from './BackupImport';
import { OfflineAccess } from './OfflineAccess';

interface Props {
  override: boolean;
  advice: import('../advice/engine').Advice;
  day: CaffeineDay;
  settings: Settings;
  entries: CaffeineEntry[];
  customDrinks: Drink[];
  persisted: boolean | null;
  section?: string;
  onToast: (message: string, undo?: Omit<UndoAction, 'at'>) => void;
}

const destinations = {
  schedule: 'Schedule',
  body: 'Weight',
  data: 'Backups',
  evidence: 'Estimates',
};

function jumpTo(section: string) {
  if (!Object.hasOwn(destinations, section)) return;
  const target = document.getElementById('cal-' + section);
  // Hash navigation is asynchronous. A quick tap or keystroke can reach
  // a control before the route does. Keep its focus and the next key.
  const active = document.activeElement;
  if (active && active !== target && target?.parentElement?.contains(active)) {
    active.scrollIntoView({ block: 'nearest' });
    return;
  }
  target?.focus({ preventScroll: true });
  target?.scrollIntoView({ block: 'start' });
}

/** Hash changes are handled on navigation. Repeated links to the current
 * section also need to return keyboard focus to the heading. */
export function SettingsLink({
  to,
  children,
  className,
}: {
  to: keyof typeof destinations;
  children: ReactNode;
  className?: string;
}) {
  const href = '#/calibrate/' + to;
  return (
    <a
      className={className}
      href={href}
      onClick={(event) => {
        if (window.location.hash === href && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
          event.preventDefault();
          jumpTo(to);
        }
      }}
    >
      {children}
    </a>
  );
}

/**
 * Settings: calibrating the recorder to your body and your day. A live
 * chart sits beside the controls so every change shows its effect.
 */
export function Calibrate({
  override,
  advice,
  day,
  settings: stored,
  entries,
  customDrinks,
  persisted,
  section,
  onToast,
}: Props) {
  const weightRef = useRef<HTMLInputElement>(null);
  const [weightError, setWeightError] = useState('');
  const [confirmErase, setConfirmErase] = useState(false);
  const entryCount = entries.length;

  useLayoutEffect(() => {
    if (section) jumpTo(section);
  }, [section]);

  // Keep consecutive key presses and range drags responsive while each
  // write settles. A discrete choice like opting out reflects committed data.
  const set = (patch: Partial<Settings>) =>
    updateSettings(patch).catch(() => onToast('Couldn’t save settings. Check available storage.'));
  const [pending, setPending] = useState<Partial<Settings>[]>([]);
  const settings = pending.reduce<Settings>((current, patch) => ({ ...current, ...patch }), stored);
  const setInput = (patch: Partial<Settings>) => {
    setPending((queue) => [...queue, patch]);
    void set(patch).finally(() => setPending((queue) => queue.filter((item) => item !== patch)));
  };
  const unit = settings.weightUnit ?? 'kg';
  const otherUnit = unit === 'kg' ? 'lb' : 'kg';
  const last = day.todayEntries.at(-1);
  const sampleMg = last?.value ?? DEFAULT_REFERENCE_DOSE_MG;
  const hasForecast = day.todayEntries.length > 0 || day.activeNow >= 0.5;
  const coffeeLeft = Math.round(doseActiveAfter(DEFAULT_REFERENCE_DOSE_MG, 8 * HOUR, day.params));
  const dailyLimit = Math.min(settings.dailyLimitMg, DEFAULT_DAILY_LIMIT_MG);
  const liveSummary =
    day.now < day.bedtime
      ? `About ${Math.round(day.activeAtBedtime)} mg left at ${formatTime(day.bedtime)} · ${stored.bedtimeTargetMg} mg target`
      : `${approx(day.activeNow)} mg left now · Bedtime was ${formatTime(day.bedtime)}`;

  return (
    <div className="calibrate">
      <div className="calibrate__intro">
        <h1>Settings</h1>
        <p>{nativeApp ? 'Changes save automatically on this iPhone.' : 'Changes save automatically in this browser.'}</p>
        <nav aria-label="Settings sections">
          <a href="#/health">Sleep & recovery</a>
          <a href="#/privacy">Privacy</a><a href="#/health-privacy">Consumer Health Data Privacy Policy</a>
          <a href="#/terms">Terms</a><a href="#/support">Help</a>
          {(Object.keys(destinations) as (keyof typeof destinations)[]).map((key) => (
            <SettingsLink key={key} to={key}>
              {destinations[key]}
            </SettingsLink>
          ))}
        </nav>
      </div>

      {hasForecast ? (
        <aside className="calibrate__preview" aria-label="Live preview">
          <div className="bezel bezel--compact">
            <div className="bezel__plate" aria-hidden="true">
              <span>
                <span className="pen-swatch" />
                Caffeine forecast
              </span>
            </div>
            <RecorderChart day={day} settings={stored} advice={advice} />
          </div>
          <p className="calibrate__summary" aria-live="polite">
            {liveSummary}
          </p>
        </aside>
      ) : (
        <aside className="calibrate__preview routine-preview" aria-label="Usual schedule">
          <h2>Your day</h2>
          <dl>
            <div>
              <dt>Day starts</dt>
              <dd>{formatTime(day.dayStart)}</dd>
            </div>
            <div>
              <dt>Focus</dt>
              <dd>
                {formatTime(advice.profile.focusStart)} – {formatTime(advice.profile.focusEnd)}
              </dd>
            </div>
            <div>
              <dt>Bedtime</dt>
              <dd>{formatTime(day.bedtime)}</dd>
            </div>
          </dl>
          <p className="fineprint">After you log a drink, you’ll see its forecast here.</p>
        </aside>
      )}

      <div className="calibrate__controls">
        <section className="cal-section" aria-labelledby="cal-day">
          <h2 id="cal-day">Bedtime and intake</h2>

          <div className="cal-row">
            <label className="cal-row__label" htmlFor="bedtime">
              Usual bedtime
            </label>
            <p className="cal-row__help" id="bedtime-help">
              When do you plan to go to sleep? We’ll estimate how much caffeine is left then.
            </p>
            <div className="cal-row__control">
              <input
                id="bedtime"
                aria-describedby="bedtime-help"
                className="input"
                type="time"
                value={minToHHMM(settings.bedtimeMin)}
                onChange={(e) => {
                  const v = hhmmToMin(e.target.value);
                  if (v !== null) setInput({ bedtimeMin: v });
                }}
              />
            </div>
          </div>

          <div className="cal-row">
            <label className="cal-row__label" htmlFor="target">
              Bedtime target
            </label>
            <p className="cal-row__help" id="target-help">
              How much you’d like left when you go to bed. The default of 30 mg is a starting point. No amount
              guarantees a good night’s sleep.
            </p>
            <Slider
              id="target"
              value={settings.bedtimeTargetMg}
              display={`${settings.bedtimeTargetMg} mg`}
              min={0}
              max={100}
              step={5}
              unit="mg"
              onChange={(v) => setInput({ bedtimeTargetMg: v })}
            />
          </div>

          <div className="cal-row">
            <label className="cal-row__label" htmlFor="limit">
              Daily reference
            </label>
            <p className="cal-row__help" id="limit-help">
              The most you want to have in one tracking day. Set it to zero to turn off extra drinks in the timing
              tool. You can always log what you had.
              {advice.profile.maxDailyMg < dailyLimit &&
                ` With your weight setting the tool stops at ${advice.profile.maxDailyMg} mg.`}
            </p>
            <Slider
              id="limit"
              value={dailyLimit}
              display={`${dailyLimit} mg`}
              min={0}
              max={DEFAULT_DAILY_LIMIT_MG}
              step={25}
              unit="mg"
              onChange={(v) => setInput({ dailyLimitMg: v })}
            />
          </div>

          <div className="cal-row">
            <label className="cal-row__label" htmlFor="day-start">
              Day starts at
            </label>
            <p className="cal-row__help" id="day-start-help">
              Drinks before this time count toward the previous day. Any remaining caffeine still carries over.
            </p>
            <div className="cal-row__control">
              <input
                id="day-start"
                aria-describedby="day-start-help"
                className="input"
                type="time"
                value={minToHHMM(settings.dayStartMin)}
                onChange={(e) => {
                  const v = hhmmToMin(e.target.value);
                  if (v !== null) setInput({ dayStartMin: v });
                }}
              />
            </div>
          </div>
        </section>

        <section className="cal-section" aria-labelledby="cal-schedule">
          <h2 tabIndex={-1} id="cal-schedule">
            Your schedule
          </h2>
          {override && (
            <p className="fineprint">Today’s goal has its own hours. This preview uses your usual schedule.</p>
          )}
          {advice.profile.focusStart >= Math.min(advice.profile.focusEnd, day.bedtime) && (
            <p className="error" role="alert">
              Choose hours that start before bedtime and finish within the same tracking day.
            </p>
          )}
          <div className="cal-row">
            <label className="cal-row__label" htmlFor="focus-start">
              Focus hours
            </label>
            <p className="cal-row__help" id="focus-start-help">
              {formatTime(advice.profile.focusStart)} to {formatTime(advice.profile.focusEnd)}. Leave the start blank
              to use your typical first drink time after logging on 3 of the last 14 days. Until then, it’s 9 am.
            </p>
            <div className="cal-row__control">
              <span className="field__inline">
                <input
                  id="focus-start"
                  aria-describedby="focus-start-help"
                  className="input"
                  type="time"
                  aria-label="Focus hours start"
                  value={settings.focusStartMin === undefined ? '' : minToHHMM(settings.focusStartMin)}
                  onChange={(e) =>
                    setInput({ focusStartMin: e.target.value ? (hhmmToMin(e.target.value) ?? undefined) : undefined })
                  }
                />
                to
                <input
                  className="input"
                  type="time"
                  aria-label="Focus hours end"
                  aria-describedby="focus-start-help"
                  value={minToHHMM(settings.focusEndMin ?? 18 * 60)}
                  onChange={(e) => {
                    const v = hhmmToMin(e.target.value);
                    if (v !== null) setInput({ focusEndMin: v });
                  }}
                />
              </span>
            </div>
          </div>

          <div className="cal-row">
            <label className="toggle cal-row__label">
              <input
                type="checkbox"
                checked={!settings.fixedPicks}
                aria-describedby="picks-help"
                onChange={(e) => set({ fixedPicks: !e.target.checked })}
              />
              Sort drinks by time of day
            </label>
            <p className="cal-row__help" id="picks-help">
              Move a drink up when it’s been a better match than your usual favorite on at least two days. Only
              matching names and amounts count. Sorting runs on this device. Pinned favorites stay in place.
            </p>
          </div>
        </section>

        <section className="cal-section" aria-labelledby="cal-body">
          <h2 tabIndex={-1} id="cal-body">
            Weight and half-life
          </h2>

          <div className="cal-row">
            <label className="cal-row__label" htmlFor="weight">
              Body weight
            </label>
            <p className="cal-row__help" id="weight-help">
              Optional. Pick a unit or paste a value like 155 lb. Weight adjusts the comparison range and intake
              limits. It can’t tell us how quickly you clear caffeine. Backups include this setting.
            </p>
            <div className="cal-row__control">
              <div className="weight-entry">
                <select
                  className="input"
                  aria-label="Weight unit"
                  value={unit}
                  onChange={(e) => {
                    setWeightError('');
                    set({ weightUnit: e.target.value as 'kg' | 'lb' });
                  }}
                >
                  <option value="kg">kg</option>
                  <option value="lb">lb</option>
                </select>
                <input
                  ref={weightRef}
                  id="weight"
                  aria-describedby={weightError ? 'weight-help weight-error' : 'weight-help weight-summary'}
                  aria-invalid={!!weightError}
                  className="input"
                  inputMode="decimal"
                  autoComplete="off"
                  enterKeyHint="done"
                  placeholder={formatWeight(ASSUMED_WEIGHT_KG, unit)}
                  defaultValue={settings.bodyWeightKg === undefined ? '' : formatWeight(settings.bodyWeightKg, unit)}
                  key={`${unit}-${settings.bodyWeightKg ?? ''}`}
                  onChange={() => setWeightError('')}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') e.currentTarget.blur();
                    if (e.key === 'Escape') {
                      e.currentTarget.value = e.currentTarget.defaultValue;
                      setWeightError('');
                    }
                  }}
                  onBlur={(e) => {
                    const input = e.currentTarget;
                    if (input.value === input.defaultValue) return;
                    const { bodyWeightKg, weightUnit } = weightInput(input.value, unit);
                    if (bodyWeightKg === null) {
                      setWeightError(
                        `Use ${formatWeight(30, weightUnit)}–${formatWeight(250, weightUnit)} ${weightUnit}. Your saved weight hasn’t changed.`,
                      );
                      return;
                    }
                    input.value = bodyWeightKg === undefined ? '' : formatWeight(bodyWeightKg, weightUnit);
                    if (bodyWeightKg !== settings.bodyWeightKg || unit !== weightUnit) {
                      void updateSettings({ bodyWeightKg, weightUnit }).catch(() => {
                        input.value = input.defaultValue;
                        setWeightError('Couldn’t save your weight. Check available storage.');
                      });
                    }
                  }}
                />
                {(settings.bodyWeightKg !== undefined || weightError) && (
                  <button
                    type="button"
                    className="text-btn"
                    aria-label="Clear body weight"
                    onClick={() => {
                      setWeightError('');
                      if (weightRef.current) weightRef.current.value = weightRef.current.defaultValue;
                      if (settings.bodyWeightKg !== undefined) set({ bodyWeightKg: undefined });
                    }}
                  >
                    Clear
                  </button>
                )}
              </div>
              {weightError && (
                <p id="weight-error" role="alert" className="error">
                  {weightError}
                </p>
              )}
              <p className="cal-row__help" id="weight-summary" aria-live="polite">
                {advice.profile.weightKnown
                  ? `Saved ${formatWeight(advice.profile.weightKg, unit)} ${unit} (≈ ${formatWeight(advice.profile.weightKg, otherUnit)} ${otherUnit}).`
                  : `Using the default of ${formatWeight(ASSUMED_WEIGHT_KG, unit)} ${unit}.`}{' '}
                {last ? `Your last drink (${sampleMg} mg)` : `A ${sampleMg} mg coffee`} works out to{' '}
                {(sampleMg / advice.profile.weightKg).toFixed(2)} mg/kg.
              </p>
            </div>
          </div>

          <div className="cal-row">
            <label className="cal-row__label" htmlFor="half-life">
              Caffeine half-life
            </label>
            <p className="cal-row__help" id="half-life-help">
              How long it takes to clear half the absorbed caffeine. We use 5 hours by default. With a{' '}
              {stored.halfLifeHours}-hour half-life, a {DEFAULT_REFERENCE_DOSE_MG} mg coffee at{' '}
              {formatTime(day.bedtime - 8 * HOUR)} leaves about {coffeeLeft} mg at {formatTime(day.bedtime)}, eight
              hours later.
            </p>
            <Slider
              id="half-life"
              value={settings.halfLifeHours}
              display={`${settings.halfLifeHours.toFixed(1)} h`}
              min={2}
              max={10}
              step={0.5}
              unit="h"
              onChange={(v) => setInput({ halfLifeHours: v })}
            />
          </div>

          <div className="cal-actions preferences-reset">
            <p id="reset-help" className="cal-row__help">
              Reset bedtime, intake, schedule, drink sorting and model settings. Your log, goals and custom drinks
              stay here.
            </p>
            <button
              aria-describedby="reset-help"
              className="btn btn--quiet"
              type="button"
              onClick={async () => {
                const previous = settings;
                try {
                  const problem = await resetPreferences(previous);
                  if (problem) {
                    onToast(problem);
                    return;
                  }
                } catch {
                  onToast('Couldn’t reset settings.');
                  return;
                }
                setWeightError('');
                if (weightRef.current) weightRef.current.value = '';
                onToast('Settings reset to defaults', {
                  run: () => undoPreferenceReset(previous),
                  done: 'Settings restored',
                });
              }}
            >
              Reset to defaults
            </button>
          </div>
        </section>

        <section className="cal-section" aria-labelledby="cal-usuals">
          <h2 id="cal-usuals">Custom drinks</h2>
          {customDrinks.length === 0 ? (
            <p className="fineprint">
              To save a drink here, choose Log drink, type a name and amount like “Office chai 42mg” and choose Save
              and log.
            </p>
          ) : (
            <ul className="cal-list">
              {customDrinks.map((d) => (
                <li key={d.id}>
                  <span>
                    {d.label} · <b>{d.mg} mg</b>
                  </span>
                  <button
                    className="btn btn--quiet btn--sm btn--danger"
                    type="button"
                    onClick={async () => {
                      try {
                        await removeCustomDrink(d.id);
                      } catch {
                        onToast('Couldn’t remove drink.');
                        return;
                      }
                      onToast(`Removed ${d.label}`, {
                        run: () => restoreCustomDrink(d),
                        done: `Restored ${d.label}`,
                      });
                    }}
                  >
                    Remove
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="cal-section" aria-labelledby="cal-data">
          <h2 tabIndex={-1} id="cal-data">
            Your data
          </h2>
          <div className="fineprint">
            <p>
              Your log ({entryCount} {entryCount === 1 ? 'drink' : 'drinks'}) is stored only {nativeApp ? 'on this iPhone' : 'in this browser on this device'}. Backups include your drinks, caffeine-free days, goals, private notes, sleep check-ins and
              settings.{nativeApp && ' This includes saved visit codes. Your diary is excluded from automatic device backups. The file you export is unencrypted.'} Connected sleep and recovery data are excluded. Keep the file somewhere private. You can review a backup before importing it. Nothing is
              uploaded.
              {!nativeApp && persisted === false &&
                ' This browser may clear it if storage runs low or you don’t visit for a while, so export a backup now and then. Adding the app to your home screen helps.'}
            </p>
          </div>
          <div className="cal-actions">
            <button
              className="btn"
              type="button"
              onClick={() =>
                void downloadExport()
                  .then((saved) => { if (saved !== false) onToast(nativeApp ? 'Backup shared' : 'Backup download started'); })
                  .catch((e) => onToast(e instanceof RangeError ? e.message : 'Backup failed. Try again.'))
              }
            >
              Export backup (.json)
            </button>
            <BackupImport
              onFinish={(message, replaced) => {
                setConfirmErase(false);
                if (replaced) {
                  setWeightError('');
                  if (weightRef.current) weightRef.current.value = weightRef.current.defaultValue;
                }
                onToast(message);
              }}
            />
            {!confirmErase ? (
              <button className="btn btn--quiet btn--danger" type="button" onClick={() => setConfirmErase(true)}>
                Erase personal data…
              </button>
            ) : (
              <>
                <p className="fineprint" id="erase-warning" role="alert">
                  This permanently erases drinks, caffeine-free days, goals, notes, sleep check-ins and settings from{' '}
                  {nativeApp ? 'this app, including your saved visits. This stops sleep sync. Apple Health records and copies you exported stay intact.' : 'this browser. It stops health sync. If offline, reopen online to finish disconnecting. This also signs you out of your circle. Save your recovery key first. To remove friendships, delete your profile in Friends.'}
                </p>
                <button
                  aria-describedby="erase-warning"
                  className="btn btn--danger-solid"
                  type="button"
                  onClick={async () => {
                    try {
                      await eraseEverything();
                    } catch {
                      setConfirmErase(false);
                      onToast('Couldn’t erase data. Try again.');
                    }
                  }}
                >
                  Erase all my data
                </button>
                <button className="btn btn--quiet" type="button" onClick={() => setConfirmErase(false)}>
                  Keep my data
                </button>
              </>
            )}
          </div>
          {nativeApp ? <a className="inline" href="demi://licenses">Open-source licenses</a> : import.meta.env.PROD && <OfflineAccess />}
        </section>

        <section className="cal-section" aria-labelledby="cal-evidence" id="evidence">
          <h2 tabIndex={-1} id="cal-evidence">
            How estimates work
          </h2>
          <div className="fineprint">
            <p>
              <strong>What’s left?</strong> Each drink adds caffeine gradually as you absorb it. The curve falls as
              you clear it. The shading shows what changes if half the caffeine clears in{' '}
              {(settings.halfLifeHours * HALF_LIFE_BAND.low).toFixed(1)} or{' '}
              {(settings.halfLifeHours * HALF_LIFE_BAND.high).toFixed(1)} hours. Your actual rate could fall outside
              those examples.
            </p>
            <p>
              <strong>Will I sleep well?</strong> A bedtime estimate can’t tell you. Both the amount and the timing
              can matter. Compare your sleep check-ins over several nights. A pattern alone can’t tell you what caused
              it.
            </p>
            <p>
              <strong>What about focus?</strong> The optional timing tool compares drinks against a modeled range of{' '}
              {advice.profile.floorMg}–{advice.profile.ceilingMg} mg. We chose 1–3 mg per kg for illustration. The app
              can’t measure your focus or tolerance. Drinking more won’t raise that range.
            </p>
            <details>
              <summary>How timing comparisons work</summary>
              <p>
                Before your focus hours, the tool tries your usual first drink, or {DEFAULT_REFERENCE_DOSE_MG} mg
                without a history. During focus hours, it compares servings up to your usual size at half-hour
                intervals over two hours. It shows the smallest one adding at least 15 minutes in the modeled range.
              </p>
              <p>
                We skip drinks within 45 minutes of another, above {advice.profile.maxDoseMg} mg per serving or above{' '}
                {advice.profile.maxDailyMg} mg for the day. We also skip drinks that would peak after bedtime, exceed
                your bedtime target or rise above the modeled range. These rules can’t determine a safe dose for you.
              </p>
            </details>
            <p>
              For healthy adults 18 and over. Ask a clinician about pregnancy, breastfeeding, medications or health
              conditions. These estimates are for planning only.
            </p>
            <p>
              Read about{' '}
              <a href="https://www.efsa.europa.eu/en/topics/topic/caffeine" rel="noreferrer">
                caffeine intake (EFSA)
              </a>
              ,{' '}
              <a href="https://pmc.ncbi.nlm.nih.gov/articles/PMC8914174/" rel="noreferrer">
                differences in clearance
              </a>
              ,{' '}
              <a href="https://pubmed.ncbi.nlm.nih.gov/4027137/" rel="noreferrer">
                body weight
              </a>{' '}
              and{' '}
              <a href="https://pubmed.ncbi.nlm.nih.gov/39377163/" rel="noreferrer">
                timing and sleep
              </a>
              .
            </p>
          </div>
        </section>
      </div>
    </div>
  );
}

function Slider({
  id,
  value,
  display,
  min,
  max,
  step,
  unit,
  onChange,
}: {
  id: string;
  value: number;
  display: string;
  min: number;
  max: number;
  step: number;
  unit: string;
  onChange: (v: number) => void;
}) {
  return (
    <div className="cal-row__control">
      <output htmlFor={id}>{display}</output>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-valuetext={display}
        aria-describedby={`${id}-help`}
        onChange={(e) => onChange(Number(e.target.value))}
      />
      <span className="slider__ends" aria-hidden="true">
        <span>
          {min} {unit}
        </span>
        <span>
          {max} {unit}
        </span>
      </span>
    </div>
  );
}
