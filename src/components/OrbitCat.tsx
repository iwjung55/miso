import { useId } from 'react';
import type { Scarf } from '../lib/miso';
import { InkCat } from './Ink';

type CatProps = {
  scarf: Scarf;
  sleeping?: boolean;
  awake?: boolean;
  wired?: boolean;
  crown?: boolean;
};

export function OrbitCat({ scarf, sleeping, awake, wired, crown }: CatProps) {
  // Neighbours blink at different times, even when their scarves match.
  const id = useId();
  const offset = Array.from(id).reduce((sum, ch) => (sum * 31 + ch.charCodeAt(0)) % 701, 0) / 100;
  const pose = sleeping ? 'curled' : awake ? 'purring' : wired ? 'startled' : 'watching';
  return (
    <svg viewBox="0 0 100 100" className="orbit-cat" aria-hidden="true">
      <InkCat
        scarf={scarf}
        pose={pose}
        offset={offset}
        crown={crown}
        className={wired ? 'wired-cat' : sleeping ? 'nap-cat' : undefined}
      />
    </svg>
  );
}
