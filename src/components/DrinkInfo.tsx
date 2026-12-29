import { useState } from 'react';
import type { Drink } from '../metrics/caffeine/drinks';
import type { Settings } from '../data/types';
import { Dialog } from './Dialog';

const canada =
  'https://www.canada.ca/en/health-canada/services/food-nutrition/food-safety/food-additives/caffeine-foods.html';
const fda = 'https://www.fda.gov/consumers/consumer-updates/spilling-beans-how-much-caffeine-too-much';
function facts(d: Drink) {
  if (d.custom)
    return [
      'This is your saved amount. Check the serving on the package if the recipe or size has changed.',
      'FDA guide to caffeine',
      fda,
    ];
  if (d.kind === 'energy')
    return [
      'Guarana contributes caffeine. If the label lists total caffeine from all sources, count that number once. Taurine, sugar and B vitamins don’t count toward the caffeine total.',
      'NCCIH on energy drinks',
      'https://www.nccih.nih.gov/health/energy-drinks',
    ];
  if (d.kind === 'tea')
    return d.id.startsWith('yerba')
      ? [
          'For bottled mate, check the whole can. If you refill a gourd, a single serving estimate may be a poor match.',
          'FDA guide to caffeine',
          fda,
        ]
      : [
          'Tea can also contain L-theanine. Some studies find short-term attention benefits with caffeine and L-theanine, but the effect varies. Demi counts only the caffeine.',
          'Review of tea and attention',
          'https://pubmed.ncbi.nlm.nih.gov/40314930/',
        ];
  if (d.kind === 'coffee')
    return d.id.startsWith('decaf')
      ? [
          'Decaf can still contain a little caffeine. Instant and brewed coffee can have different amounts.',
          'Health Canada serving averages',
          canada,
        ]
      : [
          'Grind and extraction can change how much caffeine ends up in your cup. For a latte, check how many shots went in. More milk alone won’t add caffeine.',
          'Study of espresso preparation',
          'https://pubmed.ncbi.nlm.nih.gov/26399679/',
        ];
  if (d.kind === 'soda')
    return [
      'Check the variety and can size. Sugar-free and regular versions can have different amounts of caffeine.',
      'Health Canada serving averages',
      canada,
    ];
  if (/chocolate|cocoa/.test(d.id))
    return [
      'Cocoa contains both caffeine and a related compound called theobromine. We count only caffeine. The amount depends on the recipe and how much chocolate you had.',
      'Study of cocoa and chocolate',
      'https://pubmed.ncbi.nlm.nih.gov/6396642/',
    ];
  return [
    'Check the caffeine per serving and how many servings you had. A scoop and a serving can be different sizes. Only the caffeine goes into this log.',
    'FDA guide to caffeine',
    fda,
  ];
}
export function DrinkInfo({
  drink,
  settings,
  close,
}: {
  drink: Drink;
  settings: Settings;
  close: () => void;
}) {
  const [note, source, url] = facts(drink);
  return (
    <Dialog title={drink.label} onClose={close}>
      <div className="fact-note">
        <h3>{drink.mg} mg of caffeine</h3>
        <p className="sub">
          Regular serving · {drink.serving}
          {drink.range && (
            <>
              {' '}
              · Roughly {drink.range[0]}–{drink.range[1]} mg
            </>
          )}
        </p>
        <p>{note}</p>
        {settings.bodyWeightKg && (
          <p>
            For your saved weight, this serving works out to {(drink.mg / settings.bodyWeightKg).toFixed(2)}{' '}
            mg/kg. Weight alone can’t predict how long you’ll feel it.
          </p>
        )}
        <a href={url} target="_blank" rel="noreferrer">
          {source} ↗
        </a>
      </div>
    </Dialog>
  );
}

export function LabelCalculator({ apply, close }: { apply: (amount: string) => void; close: () => void }) {
  const [basis, choose] = useState('100');
  const [strength, enter] = useState('');
  const [size, setSize] = useState('');
  const [quantity, change] = useState('');
  const measured = basis === 'ml' || basis === 'oz';
  const unit = basis === 'oz' ? 'fl oz' : 'mL';
  const per = Number(measured ? size : basis);
  const samples =
    basis === '1' ? [0.5, 1, 1.5, 2] : basis === 'oz' ? [8, 12, 16, 20] : [250, 330, 355, 473, 500];
  const validInputs = Number(strength) > 0 && Number(quantity) > 0 && per > 0;
  const raw = (Number(strength) * Number(quantity)) / per;
  const total = Math.round(raw);
  const valid = validInputs && total >= 1 && total <= 1000;
  const ratio = basis === '1' ? quantity : `${quantity} ${unit} ÷ ${per} ${unit}`;
  return (
    <Dialog title="Calculate from label" onClose={close}>
      <form
        className="fact-note"
        onSubmit={(e) => {
          e.preventDefault();
          if (valid) {
            apply(String(total));
            close();
          }
        }}
      >
        <label>
          Label lists caffeine
          <select
            value={basis}
            onChange={(e) => {
              choose(e.target.value);
              change('');
              setSize('');
            }}
          >
            <option value="100">Per 100 mL</option>
            <option value="1">Per serving</option>
            <option value="ml">Per volume (mL)</option>
            <option value="oz">Per volume (fl oz)</option>
          </select>
        </label>
        <label>
          Caffeine on label (mg)
          <input
            type="number"
            step="any"
            inputMode="decimal"
            required
            min="0"
            placeholder={basis === '100' ? '32' : '80'}
            value={strength}
            onChange={(e) => enter(e.target.value)}
          />
        </label>
        {measured && (
          <label>
            Serving size on label ({unit})
            <input
              type="number"
              step="any"
              inputMode="decimal"
              required
              min="0"
              value={size}
              onChange={(e) => setSize(e.target.value)}
            />
          </label>
        )}
        <label>
          {basis === '1' ? 'Servings you had' : 'Amount you drank (' + unit + ')'}
          <input
            type="number"
            step="any"
            required
            min="0"
            inputMode="decimal"
            placeholder={basis === '1' ? '1.5' : basis === 'oz' ? '12' : '250'}
            value={quantity}
            onChange={(e) => change(e.target.value)}
          />
        </label>
        <div
          className="drink-choices label-quantities"
          role="group"
          aria-label={basis === '1' ? 'Servings' : 'Volume in ' + unit}
        >
          {samples.map((n) => (
            <button
              type="button"
              key={n}
              onClick={() => change(String(n))}
              aria-pressed={Number(quantity) === n}
            >
              {n}
            </button>
          ))}
        </div>
        <p className="sub" role="status">
          {valid
            ? `${strength} mg × ${ratio} ${raw === total ? '=' : '≈'} ${total} mg`
            : strength && quantity && (!measured || size)
              ? 'Enter positive amounts totaling 1 to 1,000 mg.'
              : 'Use the amount you actually had, even if you left some.'}
        </p>
        <button type="submit" disabled={!valid} className="btn btn--key">
          {valid ? 'Use ' + total + ' mg' : 'Use amount'}
        </button>
      </form>
    </Dialog>
  );
}
