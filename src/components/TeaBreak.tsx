import { useEffect, useState, useRef } from 'react';
import { Coffee, Heart, Cookie, Link2, Share2 } from 'lucide-react';
import { Dialog } from './Dialog';
import { TeaTerrace } from './SocialAccess';
import { InkCat } from './Ink';
import { scarves, type Scarf } from '../lib/miso';
import { TeaScene, type Gesture, type Guest } from './TeaScene';

interface Table {
  passes?: number;
  role: 'host' | 'guest';
  host: Guest;
  guest?: Guest;
  remaining: number;
}
interface Seat {
  id: string;
  token: string;
}
const storage = (club = false) => (club ? 'daymark:friends' : 'daymark:tea');
const local = ['localhost', '[::1]', '127.0.0.1'].includes(location.hostname);
const gestures = {
  toast: ['Cheers', Coffee],
  heart: ['Send love', Heart],
  cookie: ['Pass a cookie', Cookie],
} as const;

async function request<T>(body: object, keepalive = false): Promise<T> {
  const response = await fetch(import.meta.env.BASE_URL + 'api/tea', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(
      'action' in body && (body.action === 'create' || body.action === 'join')
        ? { ...body, adult: true }
        : body,
    ),
    credentials: 'omit',
    cache: 'no-store',
    referrerPolicy: 'no-referrer',
    keepalive,
    signal: AbortSignal.timeout(7000),
  });
  if (!response.headers.get('content-type')?.includes('application/json')) throw 501;
  if (!response.ok) throw response.status;
  return response.json();
}
function previous(club = false): Seat | null {
  try {
    return JSON.parse(sessionStorage.getItem(storage(club)) ?? 'null');
  } catch {
    return null;
  }
}
function keep(seat: Seat | null, club = false) {
  try {
    if (seat) sessionStorage.setItem(storage(club), JSON.stringify(seat));
    else sessionStorage.removeItem(storage(club));
  } catch {
    /* Tabs with storage disabled can still join. */
  }
}
function leave(seat: Seat | null, club = false) {
  keep(null, club);
  if (seat) void request({ action: 'leave', id: seat.id, token: seat.token }, true).catch(() => {});
}
export function forgetTea(all = false) {
  if (all) leave(previous(true), true);
  leave(previous());
}

export function TeaBreak({
  club,
  checked,
  score,
  count,
  invite,
  scarf,
  close,
}: {
  club: boolean;
  checked: boolean;
  score: number | null;
  count: number;
  invite: string;
  scarf: Scarf;
  close: () => void;
}) {
  const [seat, setSeat] = useState<Seat | null>(() => {
    const cached = previous(club);
    return cached && (!invite || cached.id === invite) ? cached : null;
  });
  const [table, update] = useState<Table>();
  const [name, rename] = useState('');
  const [color, dress] = useState(scarf);

  const [busy, wait] = useState(false);
  const [lost, warn] = useState('');
  const [ended, end] = useState('');
  const [feedback, say] = useState('');
  const [cooldown, cool] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const active = useRef(true);
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
    };
  }, []);
  const finish = () => {
    leave(seat, club);
    close();
  };
  const join = async () => {
    wait(true);
    warn('');
    try {
      const value = await request<Seat>({
        club,
        action: invite ? 'join' : 'create',
        name: name.trim(),
        scarf: color,
        ...(invite ? { id: invite } : {}),
      });
      if (!active.current) {
        void request({ action: 'leave', id: value.id, token: value.token }, true).catch(() => {});
        return;
      }
      const old = previous(club);
      if (old && old.id !== value.id) leave(old, club);
      keep(value, club);
      setSeat(value);
      if (invite) window.history.replaceState(null, '', club ? '#/play' : '#/tea');
    } catch (e) {
      if (e === 410 || e === 409) end(e === 409 ? 'Both seats are taken.' : 'This invitation has expired.');
      else
        warn(
          e === 403
            ? 'Use localhost or the configured HTTPS address to connect.'
            : e === 501
              ? 'This copy runs offline only. Open Demi on a tea server to invite a friend.'
              : e === 429
                ? 'Please wait a minute before starting another break.'
                : e === 400
                  ? 'Try a shorter nickname without special characters.'
                  : 'Couldn’t reach the tea room. Check your connection and try again.',
        );
    } finally {
      wait(false);
    }
  };
  useEffect(() => {
    if (!seat || ended) return;
    let stopped = false;
    let timer = 0;
    let lastResponse = Date.now();
    async function poll() {
      try {
        const state = await request<Table>({ action: 'poll', id: seat!.id, token: seat!.token });
        if (stopped) return;
        lastResponse = Date.now();
        update(state);
        warn('');
      } catch (e) {
        if (stopped) return;
        if (e === 410 || e === 403) {
          keep(null, club);
          warn('');
          end('The table has closed.');
          return;
        }
        if (!club && Date.now() - lastResponse > 30000) {
          leave(seat, club);
          warn('');
          end('Lost the connection. Please start a new break.');
          return;
        }
        warn('Reconnecting…');
      }
      if (!stopped) timer = window.setTimeout(poll, 1100);
    }
    void poll();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [seat, ended]);
  const signal = async (kind: Gesture) => {
    if (!seat || cooldown) return;
    cool(true);
    try {
      const snapshot = await request<Table>({ action: 'gesture', id: seat.id, token: seat.token, kind });
      update(snapshot);
    } catch {
      warn('That didn’t go through. Try again.');
    } finally {
      setTimeout(() => cool(false), 850);
    }
  };
  const url = seat
    ? new URL(import.meta.env.BASE_URL, location.origin).href + (club ? '#/play/' : '#/tea/') + seat.id
    : '';
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      say('Link copied');
    } catch {
      input.current?.select();
      say('Select and copy the link above.');
    }
  };
  const share = async () => {
    try {
      await navigator.share({
        url,
        text: club ? 'Want to play yarn with Miso?' : 'Have ten minutes for tea? Miso saved you a seat.',
      });
    } catch (e) {
      if (!(e instanceof Error && e.name === 'AbortError')) void copy();
    }
  };
  const play = async (action: 'pass' | 'share' | 'visit' | 'care', hide = false) => {
    if (!seat || busy) return;
    wait(true);
    try {
      const result = await request<Table>({
        action,
        id: seat.id,
        token: seat.token,
        ...(action === 'pass'
          ? { passes: table?.passes }
          : action === 'share'
            ? { score: hide ? null : score, count }
            : action === 'care'
              ? { checked: !mine?.cared }
              : {}),
      });
      update(result);
    } catch {
      say('Try again in a minute.');
    } finally {
      wait(false);
    }
  };
  const mine = table?.role === 'host' ? table.host : table?.guest;
  const turn = table?.role === ((table?.passes ?? 0) % 2 ? 'guest' : 'host');
  const guest = table?.guest;
  const other = table?.role === 'guest' ? table.host : guest;
  const left = table?.host ?? { name, scarf: color, present: true, event: null };
  const mins = Math.ceil((table?.remaining ?? 0) / 60000);
  const timeLeft =
    mins >= 60 ? Math.floor(mins / 60) + 'h ' + (mins % 60 ? (mins % 60) + 'm' : '') : mins + ' min';
  const friend = other?.name || 'Your friend';
  const note = other?.event?.kind;
  const invalid = !!invite && !/^[a-zA-Z0-9_-]{32}$/.test(invite);
  return (
    <Dialog
      title={
        club ? 'Miso & friends' : guest ? 'Tea for two' : invite ? 'You’re invited to tea' : 'Tea for two'
      }
      onClose={club && !ended ? close : finish}
      busy={busy}
    >
      <div className="tea">
        <TeaTerrace>
          <TeaScene left={left} right={guest} passes={club && guest ? table?.passes : undefined} />
        </TeaTerrace>
        {ended || invalid ? (
          <>
            <h3 aria-live="polite">{ended || 'This invitation is incomplete.'}</h3>
            <button className="btn" onClick={finish}>
              Back to Demi
            </button>
          </>
        ) : !seat ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!busy) void join();
            }}
          >
            <p className="social-lead">
              {club
                ? invite
                  ? 'Join your friend for a game of yarn.'
                  : 'Take turns batting yarn with a friend for 24 hours. Come back to this tab to play.'
                : invite
                  ? 'Pull up a chair for ten minutes.'
                  : 'Invite a friend for ten minutes of tea. The clock starts when they sit down.'}
            </p>
            <label>
              Nickname <span className="sub">optional</span>
              <input
                autoComplete="off"
                placeholder="What should we call you?"
                maxLength={20}
                value={name}
                onChange={(e) => rename(e.target.value)}
              />
            </label>
            <div className="scarf-row" role="group" aria-label="Scarf for this visit">
              <span>Scarf</span>
              {(Object.keys(scarves) as Scarf[]).map((key) => (
                <button
                  type="button"
                  key={key}
                  aria-label={key + ' scarf'}
                  aria-pressed={key === color}
                  onClick={() => dress(key)}
                >
                  <span style={{ background: scarves[key] }} />
                </button>
              ))}
            </div>
            <p className="sub">
              {local && !invite && 'This link only works on this computer. '}
              {club
                ? 'Anyone with the link can take the open seat. Your nickname, scarf and moves are visible. Check-ins and scores are optional. Either person can close the room.'
                : 'Only your nickname, scarf, presence and gestures are shared. Either person can end the break.'}
            </p>
            <button className="btn btn--key" disabled={busy}>
              {busy
                ? 'Setting the table…'
                : invite
                  ? club
                    ? 'Join friend'
                    : 'Join tea break'
                  : 'Create invite'}
            </button>
          </form>
        ) : table ? (
          guest ? (
            <div className="together">
              <div className="nameplates">
                <span>
                  {table.host.name || 'Host'}
                  {table.role === 'host' ? ' · You' : ''}
                </span>
                <span>
                  {guest.name || 'Guest'}
                  {table.role === 'guest' ? ' · You' : ''}
                </span>
              </div>
              {club && (
                <>
                  <div className="yarn">
                    <p aria-live="polite">
                      {table.passes} {table.passes === 1 ? 'pass' : 'passes'} ·{' '}
                      {turn ? 'Your turn' : friend + '’s turn'}
                    </p>
                    <button
                      className="btn btn--key"
                      disabled={!turn || busy}
                      onClick={() => void play('pass')}
                    >
                      {turn ? 'Bat the yarn' : 'Waiting for a return'}
                    </button>
                    <button
                      className="btn"
                      disabled={busy || mine?.visiting}
                      onClick={() => {
                        say('');
                        void play('visit');
                      }}
                    >
                      {mine?.visiting ? 'Miso is visiting' : mine?.welcomed ? 'Visit again' : 'Send a visit'}
                    </button>
                    {mine?.welcomed && <p>{friend} welcomed Miso!</p>}
                    {other?.visiting && <a href="#/">Meet your visitor on Today</a>}
                    {feedback && feedback !== 'Link copied' && <p role="status">{feedback}</p>}
                  </div>
                </>
              )}
              <h3 aria-live="polite">
                {!other?.present
                  ? friend + ' stepped away.'
                  : note === 'cookie'
                    ? friend + ' saved you a cookie.'
                    : note === 'heart'
                      ? friend + ' sent a little love.'
                      : note === 'toast'
                        ? friend + ' raised a cup.'
                        : 'A little time together.'}
              </h3>
              <p className="sub">{timeLeft.trim()} left</p>
              <div className="gestures">
                {(Object.keys(gestures) as Gesture[]).map((key) => {
                  const [label, Icon] = gestures[key];
                  return (
                    <button key={key} aria-disabled={cooldown} onClick={() => void signal(key)}>
                      <Icon size={21} />
                      {label}
                    </button>
                  );
                })}
              </div>
              {club && (
                <div className="tea-extras">
                  <div className="shared-rest">
                    {[table.host, guest].map((cat, i) => (
                      <span key={i}>
                        {cat.rest
                          ? 'Rest ' + cat.rest.score + '/100 · ' + cat.rest.count + ' rated'
                          : 'Score private'}
                      </span>
                    ))}
                  </div>
                  <section className="tandem">
                    <strong>{Number(table.host.cared) + Number(guest.cared)} of 2 · Morning check-ins</strong>
                    <p>
                      {mine?.cared && other?.cared
                        ? 'Both cats cared for today!'
                        : other?.cared
                          ? friend + ' checked in.'
                          : 'Check in together during this visit.'}
                    </p>
                    {checked || mine?.cared ? (
                      <button className="text-btn" disabled={busy} onClick={() => void play('care')}>
                        {mine?.cared ? 'Remove my check-in' : 'Share check-in only'}
                      </button>
                    ) : (
                      <a href="#/patterns">Rate your morning</a>
                    )}
                  </section>
                  <div className="share-rest">
                    {mine?.rest ? (
                      <button className="text-btn" onClick={() => void play('share', true)}>
                        Hide my score
                      </button>
                    ) : score === null ? (
                      <a href="#/patterns">Rate a morning to get a score</a>
                    ) : (
                      <button className="text-btn" disabled={busy} onClick={() => void play('share')}>
                        Share {score}/100 · {count} rated
                      </button>
                    )}
                    <p className="sub">
                      {!mine?.rest && count === 1
                        ? 'With one morning rated, sharing reveals how you felt.'
                        : 'Only manual ratings can be shared. Your drinks and device readings stay private.'}
                    </p>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <>
              <p className="social-lead">One seat saved.</p>
              <p className="sub">
                The first person to join gets the seat. Keep this tab open. Your link expires in{' '}
                {timeLeft.trim()}.
              </p>
              <input
                ref={input}
                aria-label="Invitation link"
                readOnly
                value={url}
                onFocus={(e) => e.target.select()}
              />
              <div className="invite-actions">
                <button className="btn btn--key" onClick={copy}>
                  <Link2 size={16} />
                  Copy invite
                </button>
                {typeof navigator.share === 'function' && (
                  <button className="btn" onClick={share}>
                    <Share2 size={16} />
                    Share…
                  </button>
                )}
              </div>
              {feedback && (
                <p className="sub" role="status">
                  {feedback}
                </p>
              )}
            </>
          )
        ) : (
          <p role="status">Setting the table…</p>
        )}
        {lost && <p role="alert">{lost}</p>}
        {seat && !ended && (
          <button className="text-btn end-tea" onClick={finish}>
            {guest ? (club ? 'Close room for both' : 'End break for both') : 'Cancel invite'}
          </button>
        )}
      </div>
    </Dialog>
  );
}

type Visit = { at: number; name: string; scarf: Scarf };
export function Visitor({ scarf }: { scarf: Scarf }) {
  const [seat] = useState(() => previous(true));
  const [visitor, show] = useState<Visit | null>(null);
  const [error, warn] = useState(false);
  const [pending, setPending] = useState(false);
  const handled = useRef(0);
  useEffect(() => {
    if (!seat) return;
    let stop = false,
      timer = 0;
    async function check() {
      if (stop) return;
      if (!document.hidden)
        try {
          const res = await request<{ visit: Visit | null }>({
            action: 'inbox',
            id: seat!.id,
            token: seat!.token,
          });
          if (stop) return;
          show(res.visit && res.visit.at !== handled.current ? res.visit : null);
        } catch (e) {
          if (stop) return;
          if (e === 410 || e === 403) {
            keep(null, true);
            show(null);
            return;
          }
        }
      if (!stop) timer = window.setTimeout(check, 5000);
    }
    void check();
    return () => {
      stop = true;
      clearTimeout(timer);
    };
  }, [seat]);
  if (!visitor || !seat) return null;
  async function welcome() {
    if (!visitor || !seat || pending) return;
    setPending(true);
    try {
      await request({ action: 'welcome', at: visitor.at, id: seat.id, token: seat.token });
      handled.current = visitor.at;
      show(null);
      warn(false);
    } catch {
      warn(true);
    } finally {
      setPending(false);
    }
  }
  return (
    <aside className="visitor" aria-label="Cat visit">
      <svg viewBox="0 0 204 108" width="108" aria-hidden="true">
        <InkCat scarf={scarf} pose="purring" y={8} />
        <g className="drop-in">
          <g transform="translate(204 8) scale(-1 1)">
            <InkCat scarf={visitor.scarf} pose="waving" offset={2.4} />
          </g>
        </g>
        <path fill="#a82b3e" d="M102 30C65 6 98-5 102 10C107-5 138 7 102 30Z" />
      </svg>
      <div>
        <strong>{visitor.name || 'Your friend'}’s Miso came over!</strong>
        <button className="text-btn" disabled={pending} onClick={() => void welcome()}>
          Welcome Miso
        </button>
        {error && <p>Couldn’t connect. Try again.</p>}
      </div>
    </aside>
  );
}
