import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { Metrics } from './Metrics';
import type { Advice } from '../advice/engine';
import { compare, duration } from '../lib/compare';
import { approx, capitalize } from '../lib/format';
import { formatTime, MINUTE, shiftLogicalDay } from '../lib/time';
import { DRINKS, type Drink } from '../metrics/caffeine/drinks';
import { timeToPeakMs } from '../metrics/caffeine/model';
import { RecorderChart, type Forecast } from './RecorderChart';
import { Dialog } from './Dialog';

function guidance({ day, advice, settings }: Forecast) {
  const { verdict: v, profile: p, firstDrink, peakAhead } = advice;
  const bed = formatTime(day.bedtime);
  const start = formatTime(p.focusStart);
  switch (v.kind) {
    case 'outside':
      if (v.when === 'after')
        return [
          'Time to wind down',
          day.now >= day.bedtime
            ? 'Your planned bedtime has passed. Your next focus hours start at ' +
              formatTime(v.nextStart) +
              '.'
            : 'Focus hours are over. With no more drinks, expect about ' +
              Math.round(day.activeAtBedtime) +
              ' mg active at ' +
              bed +
              '.',
        ];
      if (firstDrink?.inRangeAt) {
        const { label, mg, at, usualAt, inRangeAt } = firstDrink;
        return [
          'Planning your first cup',
          capitalize(label) +
            ' (' +
            mg +
            ' mg) at ' +
            formatTime(at) +
            ' could put you in range by ' +
            formatTime(inRangeAt) +
            '.' +
            (usualAt && usualAt - at >= 20 * MINUTE
              ? ' Your usual start is ' + formatTime(usualAt) + '.'
              : ''),
        ];
      }
      return [
        'Focus starts at ' + start,
        'Compare a drink to see how it might affect your focus hours and bedtime estimate.',
      ];
    case 'have-now':
    case 'top-up': {
      const { label, mg } = v.option;
      const at = v.kind === 'have-now' ? day.now : v.at;
      const { gain, bed: residual } = compare(day, advice, settings, { at, mg });
      return [
        capitalize(label) + (v.kind === 'have-now' ? ' now' : ' at ' + formatTime(at)) + '?',
        mg +
          ' mg could add ' +
          duration(gain) +
          ' in range during focus hours, with about ' +
          Math.round(residual) +
          ' mg left at ' +
          bed +
          '.',
      ];
    }
    case 'set':
      return [
        'You’re in range',
        v.until
          ? 'The estimate drops below ' + p.floorMg + ' mg around ' + formatTime(v.until) + '.'
          : 'Another drink wouldn’t add meaningful time in range during your focus hours.',
      ];
    case 'skip-high':
      return [
        'Let this one settle',
        'Your estimated level is near or above the top of your range, or headed there.',
      ];
    case 'done':
      return v.reason === 'sleep'
        ? [
            'Keep bedtime in mind',
            'The drinks considered could exceed your ' +
              settings.bedtimeTargetMg +
              ' mg target or peak after bedtime.',
          ]
        : [
            'Daily limit reached',
            'Your current limit is ' + p.maxDailyMg + ' mg. You can still record what you drank.',
          ];
    case 'wait':
      return {
        rising: [
          'Still absorbing',
          'Your estimated level is rising toward ' +
            approx(peakAhead.mg) +
            ' mg at ' +
            formatTime(peakAhead.at) +
            '.',
        ],
        low: [
          'No clear gain right now',
          'None of the options checked adds much time in range within your limits.',
        ],
        late: ['Almost time to wrap up', 'Less than half an hour remains in your planned focus time.'],
        schedule: [
          'Check your schedule',
          'Set focus hours that start before bedtime and end within the same tracking day.',
        ],
      }[v.reason];
  }
}

const REFERENCE_PREVIEW = 'reference-dose';

// The shelf can change order, and an edited or one-off serving may have
// no matching preset. Compare the exact amount used for today's cutoff.
export function referencePreviewId({ label, mg }: Forecast['day']['referenceDose'], usual: readonly Drink[]) {
  const match = (d: Drink) =>
    d.mg === mg && (d.label.toLowerCase() === label || (label === 'coffee' && d.id === 'drip-coffee'));
  return usual.find(match)?.id ?? DRINKS.find(match)?.id ?? REFERENCE_PREVIEW;
}

export function Comparison({
  day,
  settings,
  advice,
  usual,
  initialDrink,
  initialHalf = false,
  custom,
  close,
  explore,
  closed,
  invalidHours,
  onDrinkInfo,
}: {
  onDrinkInfo: (drink: Drink) => void;
  initialDrink?: string;
  initialHalf?: boolean;
  usual: Drink[];
  custom: Drink[];
  close: () => void;
  explore: () => Advice;
  closed: boolean;
  invalidHours: boolean;
} & Forecast) {
  const [details, showDetails] = useState(false);
  const scenario = details && !invalidHours ? explore() : advice;
  const [example, explanation] = guidance({ day, settings, advice: scenario });
  const choices = [...new Map([...usual, ...custom, ...DRINKS].map((d) => [d.id, d])).values()];
  const v = advice.verdict;
  const pick = v.kind === 'have-now' || v.kind === 'top-up' ? v.option : undefined;
  // The engine can propose a half serving of a historical drink no longer in the picker.
  const [initial] = useState<Drink | undefined>(() => {
    if (initialDrink === REFERENCE_PREVIEW) {
      return {
        id: REFERENCE_PREVIEW,
        label: capitalize(day.referenceDose.label),
        mg: day.referenceDose.mg,
        kind: 'other',
        serving: 'amount from your log',
        custom: true,
      };
    }
    return pick && !pick.drinkId
      ? {
          id: 'suggested-half',
          label: capitalize(pick.label),
          mg: pick.mg,
          kind: 'other' as const,
          serving: 'half serving',
        }
      : undefined;
  });
  if (initial) choices.unshift(initial);
  const [id, choose] = useState(initialDrink ?? pick?.drinkId ?? choices[0]!.id);
  const drink = choices.find((d) => d.id === id) ?? choices[0]!;
  const [size, resize] = useState(initialHalf ? 0.5 : 1);
  const [offset, setOffset] = useState(
    !initialDrink && v.kind === 'top-up' ? Math.round((v.at - day.now) / (30 * MINUTE)) : 0,
  );
  const end = shiftLogicalDay(day.dayStart, 1, settings.dayStartMin);
  const max = Math.max(0, Math.min(12, Math.floor((end - day.now - 1) / (30 * MINUTE))));
  const extra = {
    mg: Math.max(1, Math.round(drink.mg * size)),
    at: day.now + Math.min(max, offset) * 30 * MINUTE,
  };
  const { before, after, bed, block } = compare(day, advice, settings, extra);
  const past = day.now >= day.bedtime;
  const warning =
    block &&
    {
      sleep:
        extra.at + timeToPeakMs(day.params) > day.bedtime
          ? 'This drink would peak after your planned bedtime.'
          : 'Above your bedtime target of ' + settings.bedtimeTargetMg + ' mg.',
      dose: 'Above the model’s serving limit of ' + advice.profile.maxDoseMg + ' mg.',
      daily: 'Above your daily limit of ' + advice.profile.maxDailyMg + ' mg.',
      gap: 'Less than 45 minutes after your last drink.',
      jitters: 'Peak above the top of the modeled range.',
    }[block];
  return (
    <Dialog wide title="Compare a drink" onClose={close}>
      <p className="sub">Preview only. Nothing here changes your log.</p>
      <div className="compare-fields">
        <label>
          Drink
          <select value={drink.id} onChange={(e) => choose(e.target.value)}>
            {choices.map((d) => (
              <option key={d.id} value={d.id}>
                {d.label} · {d.mg} mg
              </option>
            ))}
          </select>
        </label>
        <label>
          Serving
          <select value={size} onChange={(e) => resize(Number(e.target.value))}>
            <option value="0.5">Half</option>
            <option value="1">Regular</option>
            <option value="2">Double</option>
          </select>
        </label>
        <label>
          When
          <select value={Math.min(max, offset)} onChange={(e) => setOffset(Number(e.target.value))}>
            {Array.from({ length: max + 1 }, (_, i) => (
              <option key={i} value={i}>
                {i ? formatTime(day.now + i * 30 * MINUTE) : 'Now'}
              </option>
            ))}
          </select>
        </label>
      </div>
      <button type="button" className="text-link" onClick={() => onDrinkInfo(drink)}>
        About {drink.label}
      </button>
      <RecorderChart
        day={day}
        settings={settings}
        advice={advice}
        extra={extra}
        range={details && !invalidHours}
      />
      <div aria-live="polite">
        <table>
          <thead>
            <tr>
              <th>Estimate</th>
              <th>No more</th>
              <th>+{extra.mg} mg</th>
            </tr>
          </thead>
          <tbody>
            {details && !invalidHours && (
              <tr>
                <th>Time in the modeled range during remaining focus hours</th>
                <td>{duration(before)}</td>
                <td>{duration(after)}</td>
              </tr>
            )}
            <tr>
              <th>Daily total</th>
              <td>{day.todayTotal} mg</td>
              <td>{day.todayTotal + extra.mg} mg</td>
            </tr>
            {!past && (
              <tr>
                <th>At {formatTime(day.bedtime)}</th>
                <td>{Math.round(day.activeAtBedtime)} mg</td>
                <td>{Math.round(bed)} mg</td>
              </tr>
            )}
          </tbody>
        </table>
        <p className={warning ? 'error' : 'sub'}>
          {warning || 'Within the model’s limits. Individual responses vary.'}
        </p>
      </div>
      {invalidHours ? (
        <p className="sub">Review today’s goal hours before exploring timing. Your schedule has changed.</p>
      ) : (
        <details className="explore" onToggle={(e) => showDetails(e.currentTarget.open)}>
          <summary>
            Explore timing <ChevronDown size={17} />
          </summary>
          {details && !invalidHours && (
            <>
              <p>
                Your planned hours run from {formatTime(advice.profile.focusStart)} to{' '}
                {formatTime(advice.profile.focusEnd)}. The shaded band ({advice.profile.floorMg}–
                {advice.profile.ceilingMg} mg) is an illustration. It can’t tell you how productive you’ll
                feel.
              </p>
              <Metrics day={day} settings={settings} advice={advice} />
              {!closed && (
                <p>
                  <strong>
                    {scenario.firstDrink?.inRangeAt || ['have-now', 'top-up'].includes(scenario.verdict.kind)
                      ? 'One example from your usual drinks'
                      : 'With what you’ve logged'}
                  </strong>
                  <br />
                  {example} · {explanation}
                </p>
              )}
              <a href="#/calibrate/evidence">How the model works</a>
            </>
          )}
        </details>
      )}
    </Dialog>
  );
}
