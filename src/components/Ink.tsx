import { memo, useLayoutEffect, useRef, useState } from 'react';
import type { Stroke } from '../lib/pen';
import type { Scarf } from '../lib/miso';
import { art, colorOf, joints } from '../lib/catArt';
import { approach, direction, skeleton, type Direction } from '../lib/catMotion';

type Props = Direction & {
  x?: number;
  y?: number;
  size?: number;
  className?: string;
  scarf: Scarf;
  still?: boolean;
  offset?: number;
  portrait?: boolean;
};
const portraitParts = joints.slice(joints.indexOf('leftEar'), joints.indexOf('crown'));
const matrix = (v: number[]) => 'matrix(' + v.map((n) => Math.round(n * 1000) / 1000).join(' ') + ')';

// React owns the pen strokes. A visible character only updates joint matrices,
// never the component tree, when breathing or following a fingertip.
export function InkCat(props: Props) {
  const { x = 0, y = 0, size = 100, className, scarf, still, portrait, offset = 0 } = props;
  const root = useRef<SVGGElement>(null);
  const latest = useRef(props);
  const running = useRef(false);
  const [first] = useState(() => skeleton(direction(props, offset, 0.75), offset));
  const parts = portrait ? portraitParts : joints;
  useLayoutEffect(() => {
    latest.current = props;
  });
  useLayoutEffect(() => {
    if (still) return;
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const entries = Array.from(root.current!.children, (element, i) => ({ key: parts[i]!, element }));
    let frame = 0,
      visible = true,
      last = 0;
    const state = direction(latest.current, offset, 0.75);
    function update(now: number, freeze: boolean) {
      const t = freeze ? offset : now / 1000 + offset;
      const current = latest.current;
      const goal = direction(current, t, freeze ? 0.75 : (now - (current.started ?? now)) / 1000);
      if (freeze || !last) Object.assign(state, goal);
      else approach(state, goal, (now - last) / 1000);
      last = now;
      const pose = skeleton(state, t);
      for (const { key, element } of entries) {
        const next = matrix(pose[key]);
        if (element.getAttribute('transform') !== next) element.setAttribute('transform', next);
      }
    }
    function tick(now: number) {
      const { action, scratch, yarn, target } = latest.current;
      const fps = action || scratch || yarn || target ? 60 : size <= 105 ? 15 : 30;
      if (now - last >= 1000 / fps - 1.2) update(now, false);
      frame = requestAnimationFrame(tick);
    }
    function resume() {
      cancelAnimationFrame(frame);
      running.current = visible && !document.hidden && !preference.matches;
      if (!visible || document.hidden) return;
      last = 0;
      update(performance.now(), preference.matches);
      if (!preference.matches) frame = requestAnimationFrame(tick);
    }
    const observer = new IntersectionObserver(([entry]) => {
      visible = !!entry?.isIntersecting;
      resume();
    });
    observer.observe(root.current!);
    preference.addEventListener('change', resume);
    document.addEventListener('visibilitychange', resume);
    resume();
    return () => {
      running.current = false;
      observer.disconnect();
      preference.removeEventListener('change', resume);
      document.removeEventListener('visibilitychange', resume);
      cancelAnimationFrame(frame);
    };
  }, [offset, parts, still, size]);
  // Apply new poses to a paused scene as well. A goal can be completed
  // below the fold while the crown is outside the viewport.
  useLayoutEffect(() => {
    if (running.current) return;
    const pose = skeleton(direction(props, offset, 0.75), offset);
    parts.forEach((key, i) => root.current!.children[i]!.setAttribute('transform', matrix(pose[key])));
  });
  return (
    <g
      data-scarf={scarf}
      data-pose={props.pose}
      className={className}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <g ref={root} transform={'translate(' + x + ' ' + y + ') scale(' + size / 260 + ')'}>
        {parts.map((key) => (
          <g
            key={key}
            data-part={key}
            className={key === 'crown' && props.crown ? 'miso-crown' : undefined}
            transform={matrix(first[key])}
          >
            <Brush strokes={art[key]} scarf={scarf} />
          </g>
        ))}
      </g>
    </g>
  );
}

export const Brush = memo(function Brush({ strokes, scarf }: { strokes: Stroke[]; scarf: Scarf }) {
  return (
    <>
      {strokes.map(({ d, fill, stroke, width }, i) => (
        <path key={i} d={d} fill={colorOf(fill, scarf)} stroke={stroke} strokeWidth={width} />
      ))}
    </>
  );
});
