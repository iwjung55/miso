import { useLayoutEffect, useRef } from 'react';
import { plant, bird } from '../lib/garden';
import type { Point, Pose } from '../lib/catMotion';
import { Brush, InkCat } from './Ink';
import { scarves, type Scarf } from '../lib/miso';
import type { CareAction } from '../lib/care';

const ink = '#192942';
export const heart = 'M0 14C-6 9-21 0-15-10Q-9-18 0-8Q9-18 15-10C21-1 6 10 0 14Z';

export function CompanionScene({
  scarf,
  days,
  pose,
  fed,
  done = false,
  action,
  wired = false,
  asleep = false,
  yarn,
  target,
  scratch,
  started,
  still,
}: {
  scarf: Scarf;
  days: number;
  pose: Pose;
  target?: Point;
  scratch?: boolean;
  started?: number;
  still?: boolean;
  fed: boolean;
  yarn?: { x: number; y: number };
  done?: boolean;
  action?: CareAction;
  wired?: boolean;
  asleep?: boolean;
}) {
  const color = scarves[scarf];

  const local = (p?: Point) => p && { x: ((p.x - 88) * 260) / 272, y: ((p.y - 1) * 260) / 272 };
  return (
    <svg
      className="companion-drawing"
      viewBox="0 0 460 283"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      fill="none"
    >
      <g fill="#10213e" opacity=".14">
        <ellipse cx="211" cy="248" rx="117" ry="9" />
        <ellipse cx="219" cy="249" rx="94" ry="5" />
        <ellipse cx="363" cy="251" rx="45" ry="5" />
      </g>
      {days > 0 && (
        <g className="miso-plant" transform="translate(9 148) scale(.89)">
          <Brush strokes={plant(days)} scarf={scarf} />
        </g>
      )}
      <InkCat
        pose={pose}
        action={action}
        started={started}
        still={still}
        yarn={local(yarn)}
        target={local(target)}
        scratch={scratch}
        star={days >= 14}
        crown={done}
        x={88}
        y={1}
        size={272}
        scarf={scarf}
        className={wired ? 'wired-cat' : asleep ? 'nap-cat' : 'home-cat'}
      />
      {days >= 30 && (
        <g transform="translate(372 144) scale(.69)">
          <Brush strokes={bird} scarf={scarf} />
        </g>
      )}
      <g transform="translate(365 236)" stroke={ink} strokeWidth="2.3">
        <ellipse cy="13" rx="48" ry="4" opacity=".15" fill={ink} />
        <path d="M-37-13Q-44-2-45 9Q-45 18 0 17T45 9L38-13Z" fill="#f2eee3" />
        <path
          d="M-36-10l-5 10m9-9-5 10m8-8-5 10m9-9-5 10m9-9-4 9m7-7-4 8m6-6-3 7m56-14 3 7m-7-5 4 6"
          strokeWidth=".84"
          opacity=".76"
        />
        <path d="M-43 4Q-21 12 44 6M-41-2Q-9 6 41 1" stroke={color} strokeWidth="2" />
        <ellipse cy="-13" rx="38" ry="8.5" fill="#fffdf7" />
        <ellipse cy="-13" rx="32" ry="5.2" fill="#dedaca" strokeWidth="1.5" />
        {fed && (
          <g key={started} className="supper" fill={ink} strokeWidth="1.25">
            {[
              [-24, -14],
              [-14, -13],
              [-5, -16],
              [5, -18],
              [16, -18],
              [25, -14],
              [-6, -14],
              [5, -14],
              [13, -11],
            ].map(([x, y], i) => (
              <ellipse key={i} cx={x} cy={y} rx="5.4" ry="4" fill={i % 3 ? ink : color} />
            ))}
          </g>
        )}
        <path d={heart} transform="translate(0 6) scale(.4)" stroke="none" fill={color} />
      </g>
      {asleep && !action ? (
        <g fill="#fff4de" stroke="#192942" strokeWidth="1.25">
          <path d="M330 41a23 23 0 1 0 26 30q-31-1-26-30" />
          {[0, 1, 2].map((i) => (
            <path
              className="miso-z"
              key={i}
              transform={'translate(' + (79 - i * 14) + ' ' + (115 - i * 26) + ') rotate(-12)'}
              d="M0 0h12L1 12h12"
              stroke={ink}
              strokeWidth="2.3"
              fill="none"
            />
          ))}
        </g>
      ) : (
        <Thread point={yarn} color={color} start={action === 'play' ? started : undefined} />
      )}
      {wired && !action && <path d="M61 26 40 65h19L46 95l43-50H71l9-19Z" fill={color} />}
      {(action || scratch) && (
        <g key={started} className="purr-hearts" fill={color}>
          <path d={heart} transform="translate(130 63) scale(.78) rotate(-10)" />
          <path d={heart} transform="translate(91 41) scale(.49) rotate(12)" />
          <path d={heart} transform="translate(114 18) scale(.39) rotate(4)" />
        </g>
      )}
    </svg>
  );
}

const rest = { x: 366, y: 83 };
function Thread({ point, color, start }: { point?: Point; color: string; start?: number }) {
  const string = useRef<SVGPathElement>(null);
  const ball = useRef<SVGGElement>(null);
  const last = useRef(rest);
  useLayoutEffect(() => {
    function move({ x, y }: Point) {
      last.current = { x, y };
      string.current?.setAttribute(
        'd',
        'M278 8 Q' + (x + 35) + ' ' + Math.min(8, y * 0.25) + ' ' + x + ' ' + y,
      );
      ball.current?.setAttribute('transform', 'translate(' + x + ' ' + y + ') rotate(' + (x - 366) * 1.9 + ')');
    }
    if (
      point ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
      (!start && last.current === rest)
    ) {
      move(point ?? rest);
      return;
    }
    // Continue from the fingertip on release. The first and second strikes
    // coincide with the two paw extensions in the cat's play sequence.
    const origin = last.current;
    const since = start ?? performance.now();
    let frame = 0;
    function swing(now: number) {
      const elapsed = Math.max(0, now - since) / 1000;
      if (elapsed >= 1.72) {
        move(rest);
        return;
      }
      const mix = (1 - Math.cos(Math.PI * Math.min(1, elapsed / 0.33))) / 2;
      const phase = Math.max(0, elapsed - 0.33);
      const sway = start ? -Math.cos(phase * 8.85) * 36 * Math.exp(-1.35 * phase) : 0;
      move({
        x: origin.x + (rest.x + sway - origin.x) * mix,
        y: origin.y + (rest.y - sway * 0.68 - origin.y) * mix,
      });
      frame = requestAnimationFrame(swing);
    }
    frame = requestAnimationFrame(swing);
    return () => cancelAnimationFrame(frame);
  }, [point, start]);
  return (
    <g className={point ? 'held-thread' : 'thread'} stroke={color} strokeWidth="2">
      <path ref={string} d="M278 8 Q401 8 366 83" />
      <g ref={ball} transform="translate(366 83)">
        <circle r="23" fill={color} />
        <path d="M-23-2A23 23 0 0 0 22 6Q-2 20-23-2" stroke="none" fill="#131c3538" />
        <path
          d="M-20-7Q-15 5 10 18M-18-13Q-8 2 16 13M-13-17Q-4-5 19 7M-7-19Q4-7 19 0M-2-10Q-10-4-11 2M7-4Q1 3 0 10M13 1L9 8M1-18L-6-13M10-15L2-9M-19 2l14 15"
          stroke="#fffbef"
          strokeWidth="1.6"
        />
      </g>
    </g>
  );
}
