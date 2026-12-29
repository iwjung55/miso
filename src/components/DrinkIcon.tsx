import { memo } from 'react';
import type { DrinkKind } from '../metrics/caffeine/drinks';

import espresso from '../art/press/espresso.webp';
import drip from '../art/press/drip.webp';
import cold from '../art/press/cold.webp';
import energy from '../art/press/energy.webp';
import tea from '../art/press/tea.webp';
import latte from '../art/press/latte.webp';
import soda from '../art/press/soda.webp';
import travel from '../art/press/travel.webp';

function plate(kind: DrinkKind, id: string) {
  if (kind === 'energy' || id === 'yerba-madre-15') return energy;
  if (kind === 'soda') return soda;
  if (/cold|iced|frapp|nitro|boba/.test(id)) return cold;
  if (kind === 'tea') return tea;
  if (/latte|mocha|flat-white|macchiato|cortado|cappuccino/.test(id)) return latte;
  if (id.includes('espresso')) return espresso;
  if (/^sbux-|^dunkin-/.test(id)) return travel;
  if (kind === 'coffee' || id === 'hot-cocoa') return drip;
  if (['caffeine-pill', 'dark-chocolate', 'milk-chocolate', 'chocolate-milk'].includes(id)) return null;
  return travel;
}

// Non-drink entries have their own shapes, even at the smallest size.
function draw(id: string) {
  if (id === 'caffeine-pill')
    return (
      <>
        <path d="M9 22c-10 10 3 24 14 15L38 22C49 11 34-2 24 8Z" fill="var(--porcelain)" />
        <path d="M9 22q8 2 14 15c-12 10-24-5-14-15Z" fill="var(--glaze)" />
        <path d="M27 12q4-4 7-2M7 31l3 3m0-6 6 7M25 41l12-1" strokeWidth="1.3" />
      </>
    );
  if (id === 'dark-chocolate' || id === 'milk-chocolate')
    return (
      <g transform="rotate(17 24 24)">
        <path d="M11 6 36 5l1 35-25 2Z" fill="var(--roast)" />
        <path
          d="M15 9h7v7h-7Zm11 0h7v7h-7ZM15 20h7v7h-7Zm11 0h7v7h-7Z"
          fill="var(--glaze)"
          strokeWidth={1.2}
        />
        <path d="M8 28q13 4 31-5l-1 20-28 1Z" fill="var(--porcelain)" />
        <path d="M14 34h12m-9 4 15-1" strokeWidth="1.3" />
      </g>
    );
  if (id === 'chocolate-milk')
    return (
      <g transform="rotate(5 24 24)">
        <path d="M9 14 15 7V3l18 .5V7l6 7-.5 26-11 4-18-3Z" fill="var(--porcelain)" />
        <path d="M9 15 28 17l11-3m-11 3 5-10-18 .5" />
        <path d="M10 27q10 4 18 1l10-4v16l-10 4-18-3Z" fill="var(--glaze)" />
        <path d="M28 17v26M16 32c-6-5 6-14 6-4 0 5-4 7-6 4Z" fill="var(--roast)" strokeWidth="1.4" />
        <path d="m17 21 3 1m-8 15 11 1" strokeWidth="1.2" />
      </g>
    );
  return null;
}

export const DrinkIcon = memo(function DrinkIcon({
  kind = 'other',
  id = '',
}: {
  kind?: DrinkKind;
  id?: string;
}) {
  const art = plate(kind, id);
  if (art)
    return (
      <span className="cup-icon" aria-hidden="true">
        <span className="cup-plate" style={{ backgroundImage: 'url("' + art + '")' }} />
      </span>
    );
  return (
    <span className="cup-icon" aria-hidden="true">
      <svg
        width="48"
        height="48"
        viewBox="0 0 48 48"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {draw(id)}
      </svg>
    </span>
  );
});
