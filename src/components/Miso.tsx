import { useEffect, useState } from 'react';

import { chapter, scarves, type Scarf } from '../lib/miso';

import { Brush, InkCat } from './Ink';
import { plant, bird, cup } from '../lib/garden';

const ink = '#192942';
export interface Look {
  days: number;
  scarf: Scarf;
}
type SceneProps = Look & {
  wired?: boolean;
  restless?: boolean;
  energy?: 'resting' | 'playful' | 'calm';
  night: boolean;
  done: boolean;
  pets?: number;
  postcard?: boolean;
};

// Each memory reconstructs its own stage, without storing an image or mood.
export function MisoArt({
  wired,
  restless,
  energy,
  night,
  done,
  days,
  scarf,
  pets = 0,
  postcard = false,
}: SceneProps) {
  const stage = chapter(days).days;

  const asleep = energy === 'resting' || (night && !energy);
  const pose =
    pets || energy === 'playful' || done
      ? 'waving'
      : wired || restless
        ? 'startled'
        : asleep
          ? 'dozing'
          : 'sitting';
  const size = stage >= 7 ? 225 : stage >= 3 ? 208 : stage >= 1 ? 195 : 182;
  const color = scarves[scarf];
  return (
    <svg viewBox="0 0 470 242" fill="none" aria-hidden="true" strokeLinecap="round" strokeLinejoin="round">
      {stage > 0 && (
        <g transform="translate(17 90) scale(1.17)">
          <Brush strokes={plant(stage)} scarf={scarf} />
        </g>
      )}
      <InkCat
        pose={pose}
        crown={done}
        star={stage >= 14}
        still={postcard}
        x={231 - size / 2}
        y={235 - size}
        size={size}
        scarf={scarf}
        className={wired ? 'wired-cat' : asleep && !pets ? 'nap-cat' : pets ? 'active-cat' : 'calm-cat'}
      />
      <g transform="translate(331 113)">
        <Brush strokes={stage >= 30 ? bird : cup} scarf={scarf} />
      </g>
      <path d="M28 222q71-3 174-1t235-2M123 225q122 3 249-1" stroke={ink} strokeWidth="1.1" opacity=".48" />
      {asleep && !pets && <path d="M367 36a29 29 0 1 0 31 38q-38 0-31-38" fill={ink} />}
      {(wired || restless) && !pets && (
        <path d="M144 29 121 63h14l-9 26 32-40h-16l15-20Z" fill={color} stroke={ink} strokeWidth="1.5" />
      )}
      {!!pets && !postcard ? (
        <path key={pets} className="pet-heart" d="M303 47c-34-23-9-41 0-23 12-19 32-1 0 23Z" fill={color} />
      ) : null}
    </svg>
  );
}

export interface Mug {
  label: string;
  preview: () => void;
}
export function Miso({ mug, ...props }: SceneProps & { mug?: Mug }) {
  const [pets, setPets] = useState(0);
  useEffect(() => {
    if (!pets) return;
    const timer = window.setTimeout(() => setPets(0), 1800);
    return () => window.clearTimeout(timer);
  }, [pets]);
  return (
    <div className="scene" data-reaction={pets ? ((pets - 1) % 3) + 1 : 0}>
      <MisoArt {...props} pets={pets} />
      <button
        type="button"
        className="pet-miso"
        onClick={() => setPets((n) => n + 1)}
        aria-label="Pet Miso the cat"
        title="Pet Miso"
      >
        <span className="sr-only" role="status">
          {pets ? ['Miso purrs.', 'Miso lifts a paw.', 'Miso waves back.'][(pets - 1) % 3] : ''}
        </span>
      </button>
      {mug && (
        <button
          type="button"
          className="miso-mug"
          onClick={mug.preview}
          aria-label={'Preview ' + mug.label + ' with Miso'}
          title={'What if I had ' + mug.label + ' now?'}
        />
      )}
    </div>
  );
}
