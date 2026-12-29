import { useEffect, useRef, useState, useMemo } from 'react';
import { updateHealth } from '../data/store';
import { chooseNights, parseNights, type HealthPreferences, type Source, type Night } from './model';

export const whoopBuild = import.meta.env.VITE_ENABLE_WHOOP === 'true';

type Action = 'status' | 'connect' | 'sync' | 'disconnect';
type Response = {
  connected?: boolean;
  available?: boolean;
  configured?: boolean;
  revoked?: boolean;
  nights?: unknown;
  url?: string;
  error?: string;
};
type Bridge = { postMessage: (message: { action: Action }) => Promise<Response> };
const apple = () =>
  (
    window as Window & {
      webkit?: { messageHandlers?: { daymarkHealth?: Bridge } };
    }
  ).webkit?.messageHandlers?.daymarkHealth;

async function request(source: Source, action: Action): Promise<Response> {
  if (source === 'apple') {
    const channel = apple();
    if (!channel) throw new Error('native');
    return await channel.postMessage({ action });
  }
  const res = await fetch(import.meta.env.BASE_URL + 'api/whoop', {
    method: 'POST',
    credentials: 'same-origin',
    mode: 'same-origin',
    cache: 'no-store',
    redirect: 'error',
    referrerPolicy: 'same-origin',
    signal: AbortSignal.timeout(25_000),
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action }),
  });
  if (!res.headers.get('content-type')?.includes('application/json')) throw new Error('not_configured');
  const result: Response = await res.json();
  if (!res.ok || result.error) throw new Error(result.error || 'unavailable');
  return result;
}

interface Status {
  session?: string;
  available?: boolean;
  connected?: boolean;
  error?: string;
  busy?: boolean;
  nights?: Night[];
  synced?: number;
  note?: string;
}

const emptyNights: Night[] = [];

function useSource(source: Source, prefs: HealthPreferences, inspect: boolean) {
  const session = prefs[source];
  const pending = prefs.unlink?.[source];
  const [status, set] = useState<Status>({});
  const [action, attempt] = useState(0);
  const [working, wait] = useState(false);
  const disabled = source === 'apple' ? !apple() : !whoopBuild;
  const live = useRef(true);
  const lock = useRef(false);
  const inFlight = useRef(0);
  const refresh = () => attempt((i) => i + 1);
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
    };
  }, []);

  useEffect(() => {
    if (disabled || (!inspect && !session && !pending)) return;
    let active = true;
    let busy = false;
    let last = 0;
    let again = false;
    const current = (ticket: number) => active && ticket === inFlight.current;
    async function run(force = false) {
      if (lock.current || !active) return;
      if (busy) {
        again ||= force;
        return;
      }
      if (!force && Date.now() - last < 30_000) return;
      const ticket = ++inFlight.current;
      busy = true;
      last = Date.now();
      set((old) => ({ ...old, busy: true }));
      try {
        if (pending) {
          const response = await request(source, 'disconnect');
          if (!current(ticket)) return;
          if (response.connected !== false) throw new Error('unavailable');
          const note =
            response.revoked === false
              ? 'Also revoke Demi in WHOOP to finish removing access.'
              : source === 'apple'
                ? 'Sync stopped. You can also revoke access in the Health app.'
                : 'Disconnected.';
          set({ note, available: true });
          await updateHealth((h) =>
            h.unlink?.[source] !== pending ? h : { ...h, unlink: { ...h.unlink, [source]: undefined } },
          );
          return;
        }
        const info = await request(source, 'status');
        if (!current(ticket)) return;
        const available = (source === 'apple' ? info.available : info.configured) === true;
        if (!available || !session || !info.connected) {
          set((old) => ({
            session,
            available,
            connected: info.connected,
            note: old.note,
            error: session && available ? 'reconnect' : undefined,
          }));
          return;
        }
        const result = await request(source, 'sync');
        if (!current(ticket)) return;
        const synced = Date.now();
        set({
          session,
          available,
          connected: true,
          nights: parseNights(source, result.nights, synced),
          synced,
        });
      } catch (err) {
        if (!current(ticket)) return;
        const error = err instanceof Error ? err.message : 'unavailable';
        set({
          session,
          error,
          available:
            error === 'not_configured'
              ? false
              : error === 'not_connected' || error === 'reconnect'
                ? true
                : undefined,
        });
      } finally {
        busy = false;
        if (again && current(ticket)) {
          again = false;
          void run(true);
        }
      }
    }
    const foreground = () => {
      if (!document.hidden) void run();
    };
    const restored = (event: PageTransitionEvent) => {
      if (event.persisted) void run(true);
      else foreground();
    };
    const changed = () => void run(true);
    const interval = window.setInterval(foreground, 15 * 60_000);
    window.addEventListener('online', changed);
    window.addEventListener('pageshow', restored);
    window.addEventListener('focus', foreground);
    document.addEventListener('visibilitychange', foreground);
    if (source === 'apple') window.addEventListener('daymark-health-changed', changed);
    queueMicrotask(() => void run(true));
    return () => {
      active = false;
      clearInterval(interval);
      window.removeEventListener('online', changed);
      window.removeEventListener('pageshow', restored);
      window.removeEventListener('focus', foreground);
      document.removeEventListener('visibilitychange', foreground);
      window.removeEventListener('daymark-health-changed', changed);
    };
    // Opening settings should only trigger discovery for unlinked providers.
  }, [source, session, pending, disabled, !session && !pending && inspect, action]);

  async function change(connect: boolean) {
    if (lock.current || pending) return;
    const ticket = ++inFlight.current;
    lock.current = true;
    wait(true);
    set({});
    try {
      const next = crypto.randomUUID();
      // Persist the local opt-in before leaving for OAuth. It is never part of a backup.
      if (connect) {
        const result = await request(source, status.connected ? 'status' : 'connect');
        if (!live.current || ticket !== inFlight.current) return;
        const url =
          source === 'whoop' && !result.connected && typeof result.url === 'string'
            ? new URL(result.url)
            : undefined;
        if (
          !result.connected &&
          (source !== 'whoop' ||
            !url ||
            url.origin !== 'https://api.prod.whoop.com' ||
            url.pathname !== '/oauth/oauth2/auth' ||
            url.username ||
            url.password)
        )
          throw new Error('reconnect');
        lock.current = false;
        const saved = await updateHealth((old) =>
          old[source] !== session || old.unlink?.[source] ? old : { ...old, [source]: next },
        );
        if (live.current && saved[source] === next && url) location.assign(url.href);
      } else {
        lock.current = false;
        await updateHealth((old) =>
          old[source] !== session
            ? old
            : {
                ...old,
                [source]: undefined,
                unlink: { ...old.unlink, [source]: next },
              },
        );
      }
    } catch (err) {
      if (live.current)
        set({ session, available: true, error: err instanceof Error ? err.message : 'unavailable' });
    } finally {
      lock.current = false;
      if (live.current) wait(false);
    }
  }
  return {
    ...status,
    available: disabled ? false : status.available,
    enabled: !!session,
    pending: !!pending,
    busy: working || !!status.busy,
    refresh,
    nights: session && session === status.session && !pending ? (status.nights ?? emptyNights) : emptyNights,
    connect: () => void change(true),
    disconnect: () => void change(false),
  };
}

export function useHealth(prefs: HealthPreferences, inspect: boolean, now: number) {
  const apple = useSource('apple', prefs, inspect);
  const whoop = useSource('whoop', prefs, inspect);
  // Imported sleep has no persisted permission and can never initiate provider sync.
  const [imported, setFiles] = useState<Partial<Record<Source, Night[]>>>({});
  function clear(source: Source) {
    setFiles((prev) => ({ ...prev, [source]: undefined }));
  }
  function onImport(source: Source, nights: Night[]) {
    if (source === 'apple') setFiles({ apple: nights });
  }
  const files = { imported, clear, onImport };
  const readings = useMemo(() => {
    const fromFile = chooseNights(imported.apple ?? [], now, { target: prefs.target, apple: 'file' });
    const synced = chooseNights([...apple.nights, ...whoop.nights], now, prefs);
    return { ...fromFile, ...synced };
  }, [imported, apple.nights, whoop.nights, now, prefs]);
  const fromFile = (n: Night) => !!imported.apple?.some((v) => n.source === 'apple' && v.wakeAt === n.wakeAt) &&
    !apple.nights.some((v) => v.wakeAt === n.wakeAt);
  const providers: Source[] = whoopBuild ? ['apple', 'whoop'] : ['apple'];
  const enabled = !!imported.apple?.length || providers.some((provider) => {
    const s = provider === 'apple' ? apple : whoop;
    return s.enabled && s.error !== 'reconnect' && s.error !== 'not_connected';
  });
  return { apple, whoop, prefs, readings, enabled, files, fromFile, providers };
}
export type Health = ReturnType<typeof useHealth>;
