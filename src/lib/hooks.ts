import { useEffect, useRef, useState } from 'react';
import { refreshLocalClock } from './time';

/** Align ticks to the clock so a reset at 04:00 doesn't wait for an
 * arbitrary interval. Re-anchor after sleeping or restoring a cached tab. */
export function useNow(intervalMs = 30_000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    let id: number;
    const tick = () => {
      window.clearTimeout(id);
      refreshLocalClock();
      const time = Date.now();
      setNow(time);
      id = window.setTimeout(tick, intervalMs - (time % intervalMs));
    };
    const onVisible = () => {
      if (document.visibilityState === 'visible') tick();
    };
    tick();
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('pageshow', tick);
    window.addEventListener('focus', onVisible);
    return () => {
      window.clearTimeout(id);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('pageshow', tick);
      window.removeEventListener('focus', onVisible);
    };
  }, [intervalMs]);
  return now;
}

/** Track an element's content box so SVG can render at true pixel size. */
export function useSize<T extends HTMLElement>(): [React.RefObject<T | null>, { width: number; height: number }] {
  const ref = useRef<T>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    setSize({ width: el.clientWidth, height: el.clientHeight });
    const ro = new ResizeObserver(([entry]) => {
      if (entry)
        setSize({ width: Math.round(entry.contentRect.width), height: Math.round(entry.contentRect.height) });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, size];
}

export function useWidth<T extends HTMLElement>(): [React.RefObject<T | null>, number] {
  const [ref, size] = useSize<T>();
  return [ref, size.width];
}

/** Hash-based route: '' (dashboard) or 'calibrate'. */
export function useRoute(): string {
  const read = () => window.location.hash.replace(/^#\/?/, '');
  const [route, setRoute] = useState(read);
  useEffect(() => {
    const onHash = () => {
      setRoute(read());
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);
  return route;
}
