import { CupTiming, Sources } from './Timing';
import { useState } from 'react';
import { ChevronDown, ChevronRight, Moon } from 'lucide-react';
import { RecorderChart, type Forecast } from './RecorderChart';
import { formatTime, HOUR } from '../lib/time';
import { replayLast, type Replay } from '../lib/replay';
import type { GoalTime } from '../lib/goalTime';
import type { Drink } from '../metrics/caffeine/drinks';
import { activeAt } from '../metrics/caffeine/model';
import { HALF_LIFE_BAND } from '../metrics/caffeine/constants';
import './science.css';

export function DayCurve({
  onCompare,
  scheduled,
  onReplay,
  examples,
  ...forecast
}: Forecast & {
  onCompare: (drink?: string) => void;
  scheduled?: GoalTime;
  onReplay: () => void;
  examples: Drink[];
}) {
  const { day, settings } = forecast;
  const [mode, setMode] = useState<Replay | null>(null);
  const [lab, setLab] = useState<number | null>(null);
  const replay = replayLast(day, mode ?? 'half');
  const active = mode && replay ? (mode === 'earlier' && !replay.canMove ? 'half' : mode) : null;
  const past = day.now >= day.bedtime;
  const bed = formatTime(day.bedtime);
  const target = settings.bedtimeTargetMg;
  const empty = !day.todayEntries.length;
  // An example has its own dose list. Never mix it into the log or prior-day estimates.
  const sample = empty && day.activeNow < 0.5 && day.doses.every((d) => d.at < day.now - HOUR);
  const [choice, choose] = useState('');
  const example = examples.find((drink) => drink.id === choice) ?? examples[0]!;
  const [trial, setTrial] = useState<number>();
  const [graph, setGraph] = useState(true);
  const hasGraph = !!active || graph;
  const at = Math.max(day.dayStart, Math.min(trial ?? day.now, day.bedtime - HOUR));
  const doses = sample ? [{ at, mg: example.mg }] : day.doses;
  const params = { halfLifeHours: lab ?? day.params.halfLifeHours };
  const now = activeAt(doses, day.now, params);
  const level = Math.round(activeAt(doses, day.bedtime, params));
  const diff = (active && replay ? Math.round(replay.bed) : level) - target;
  const delta = replay ? Math.round(replay.bed) - level : 0;
  const peak = forecast.advice.peakAhead;
  const rising = !sample && lab === null && peak.mg - now >= 2.5;
  const plot = { ...day, params, doses, activeNow: now, activeAtBedtime: level };
  // Keep the scale of the reading fixed while a finger moves along the curve.
  // The sample starts at bedtime because it can be scheduled for later today.
  const reading = (selected: { time: number; mg: number } | null) => (
    <div className="science-reading">
      <strong aria-live={!hasGraph || (!selected && (sample || lab !== null)) ? 'polite' : undefined}>
        {Math.round(selected?.mg ?? (sample ? level : now))} <small>mg</small>
      </strong>
      <div className={selected ? 'read-cursor' : undefined}>
        <b>
          {sample ? 'Example' : lab !== null ? 'Preview' : 'Active'}{' '}
          {selected ? 'at ' + formatTime(selected.time) : sample ? 'at bedtime' : 'now'}
        </b>
        {sample ? (
          <span id="today-log-title" tabIndex={-1}>No drinks logged yet.</span>
        ) : (
          <span className="log-count">
            <span>{day.todayTotal} mg logged</span>
            {rising && <span> · Absorbing</span>}
          </span>
        )}
      </div>
    </div>
  );
  const chart = (
    <RecorderChart
      {...forecast}
      day={plot}
      sample={sample}
      illustrated
      renderReading={reading}
      scheduled={scheduled}
      alternate={active && replay ? replay.doses : undefined}
    />
  );
  const band = (by: number) =>
    Math.round(activeAt(doses, day.bedtime, { halfLifeHours: params.halfLifeHours * by }));
  return (
    <section className="curve" id="caffeine-curve" aria-label="Caffeine forecast" tabIndex={-1}>
      <h2 className="sr-only">{sample ? 'Drink preview' : 'Caffeine today'}</h2>
      <div className="science-views" role="group" aria-label="Caffeine view">
        <button aria-pressed={hasGraph} onClick={() => setGraph(true)}>
          Curve
        </button>
        <button
          aria-pressed={!hasGraph}
          onClick={() => {
            setGraph(false);
            setMode(null);
          }}
        >
          {sample ? 'Timing' : 'By drink'}
        </button>
      </div>
      {sample ? (
        <CupTiming
          chart={hasGraph ? chart : undefined}
          options={examples}
          choose={choose}
          day={day}
          drink={example}
          at={at}
          params={params}
          move={setTrial}
          reset={() => setTrial(undefined)}
        />
      ) : (
        <>
          {hasGraph ? chart : <Sources day={plot} reading={reading} />}
          <a
            className="bedtime-note"
            href="#/calibrate/schedule"
            title="Bedtime settings"
          >
            <Moon size={20} />
            <span>
              <b>
                {level} mg
                {active && replay && (
                  <span className="replayed">
                    to {Math.round(replay.bed)} mg
                  </span>
                )}{' '}
                {past ? 'at ' : 'by '}{bed}
              </b>
              {empty ? (
                <span id="today-log-title" tabIndex={-1}>
                  <span>No drinks logged yet.</span> This estimate comes from earlier days.
                </span>
              ) : lab !== null ? (
                <span>Preview only · Your saved half-life is {settings.halfLifeHours} h.</span>
              ) : rising && !active ? (
                <span>
                  Rising to about {Math.round(peak.mg)} mg by {formatTime(peak.at)}.
                  {!past && peak.at > day.bedtime ? ' That’s after bedtime.' : ''}
                </span>
              ) : (
                <span>
                  {diff === 0 ? 'Right at' : Math.abs(diff) + ' mg ' + (diff > 0 ? 'above' : 'below')} your{' '}
                  {target} mg target.
                </span>
              )}
            </span>
            <span className="sr-only">Bedtime settings</span>
            <ChevronRight size={17} />
          </a>
        </>
      )}
      {replay && (
        <button
          className="science-action"
          aria-expanded={!!active}
          onClick={() => {
            onReplay();
            setLab(null);
            setMode(active ? null : 'half');
          }}
        >
          {active ? 'Close replay' : 'Replay last drink'}
          <ChevronDown size={18} />
        </button>
      )}
      {active && replay && (
        <div className="rerun">
          <p>
            {replay.last.data.label} · {formatTime(replay.last.startAt)}
          </p>
          <div className="segments" aria-label="Change the last drink in this preview" role="group">
            {replay.canMove && (
              <button aria-pressed={active === 'earlier'} onClick={() => setMode('earlier')}>
                2h earlier
              </button>
            )}
            <button aria-pressed={active === 'half'} onClick={() => setMode('half')}>
              Half
            </button>
            <button aria-pressed={active === 'skip'} onClick={() => setMode('skip')}>
              Skip
            </button>
          </div>
          <p className="sub" role="status">
            {active === 'earlier' && replay.replacement
              ? 'At ' + formatTime(replay.replacement.at)
              : active === 'half'
                ? 'At half size'
                : 'Without it'}
            {delta
              ? ', about ' + Math.abs(delta) + ' mg ' + (delta > 0 ? 'more' : 'less')
              : ', about the same amount'}{' '}
            at {bed}. Your log stays as it was.
          </p>
        </div>
      )}
      <button
        className="science-action"
        aria-expanded={lab !== null}
        onClick={() => {
          setMode(null);
          setLab(lab === null ? settings.halfLifeHours : null);
        }}
      >
        {params.halfLifeHours} h half-life <ChevronDown size={18} />
      </button>
      {lab !== null && (
        <div className="lab">
          <label htmlFor="trial-half">
            Preview a different half-life <b>{lab} h</b>
          </label>
          <input
            id="trial-half"
            type="range"
            min="2"
            max="10"
            step=".5"
            value={lab}
            aria-valuetext={lab + ' hours'}
            onChange={(e) => setLab(+e.target.value)}
          />
          <p>
            Caffeine enters your bloodstream while your liver is already clearing it. For one drink on its
            own, the peak falls below the amount you drank. At this setting, half of the caffeine already in
            your system remains {lab} hours later.
          </p>
          <p>
            {sample ? 'For this example' : 'For your log'} at {bed}, that’s about{' '}
            <b>
              {band(HALF_LIFE_BAND.low)}–{band(HALF_LIFE_BAND.high)} mg
            </b>{' '}
            with half-lives of {(lab * HALF_LIFE_BAND.low).toFixed(1)}–
            {(lab * HALF_LIFE_BAND.high).toFixed(1)} hours.{' '}
            {hasGraph ? 'The shaded band shows that range.' : 'Choose Curve to see that range.'} Your own rate
            may fall outside this range.
          </p>
          <details>
            <summary>Does the peak mean better focus?</summary>
            <p>
              It marks the highest estimated amount in your body. In 31 trials, caffeine helped people respond
              a little faster and more accurately on attention tests, on average. Accuracy fell again at
              higher doses. The peak can’t tell you when you’ll do your best work.{' '}
              <a href="https://pubmed.ncbi.nlm.nih.gov/40335666/" rel="noreferrer" target="_blank">
                Read the review
              </a>
            </p>
          </details>
          <details>
            <summary>What about sleep?</summary>
            <p>
              In a trial of 23 men, 400 mg disrupted sleep when taken within 12 hours of bed. Researchers
              found no significant effect from 100 mg at the times tested. The results don’t establish a
              personal cutoff.{' '}
              <a href="https://pubmed.ncbi.nlm.nih.gov/39377163/" rel="noreferrer" target="_blank">
                Read the trial
              </a>
            </p>
          </details>
          <div>
            <a href="#/calibrate/evidence">Science & sources</a>
            <button className="text-btn" onClick={() => setLab(null)}>
              End preview
            </button>
          </div>
        </div>
      )}
      <button
        className="science-action"
        aria-haspopup="dialog"
        onClick={() => onCompare(sample ? example.id : undefined)}
      >
        Compare a drink
        <ChevronRight size={18} />
      </button>
    </section>
  );
}
