import { tendMiso } from '../data/store';
import { forgetAccess, TeaTerrace } from './SocialAccess';
import { useState, useEffect, useLayoutEffect, useRef } from 'react';
import {
  Check,
  ChevronLeft,
  Plus,
  Send,
  Copy,
  Heart,
  Hand,
  Coffee,
  Moon,
  Trash2,
  UserRound,
  ArrowUpRight,
} from 'lucide-react';
import { scarves, type Scarf } from '../lib/miso';
import { OrbitCat } from './OrbitCat';
import { Dialog } from './Dialog';
import { TeaScene } from './TeaScene';
import './circle.css';

type Cat = { name: string; scarf: Scarf };
type Moves = {
  visit: number | null;
  welcomed: boolean;
};
type Friend = Cat & {
  id: string;
  status: 'incoming' | 'outgoing' | 'friend';
  mine: Moves;
  theirs: Moves;
  turn: boolean;
  passes: number;
};
type Data = {
  device: string;
  me: Cat;
  friends: Friend[];
  feed: Moment[];
  blocked: { id: string; name: string; created: number }[];
  support?: string;
  now: number;
  invited: boolean;
  link?: string;
  recovery?: string;
  closed?: boolean;
};
const key = 'daymark:circle-device';
function device() {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
async function call(action: string, args: object = {}): Promise<Data> {
  const r = await fetch(import.meta.env.BASE_URL + 'api/circle', {
    method: 'POST',
    credentials: 'same-origin',
    cache: 'no-store',
    referrerPolicy: 'no-referrer',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      action,
      device: device(),
      ...args,
      ...(['create', 'recover'].includes(action) && { adult: true }),
    }),
    signal: AbortSignal.timeout(9000),
  });
  if (!r.ok) throw r.status;
  if (!r.headers.get('content-type')?.includes('application/json')) throw 404;
  const data = await r.json();
  if (!data.closed && (!Array.isArray(data.feed) || !Array.isArray(data.blocked))) throw 503;
  return data;
}
export function forgetCircle() {
  forgetAccess();
  if (device()) void call('logout').catch(() => {});
  try {
    localStorage.removeItem(key);
    localStorage.removeItem('miso-walk');
  } catch {}
  window.dispatchEvent(new Event('circle-clear'));
}
export function useCircle(open: boolean, connected: boolean) {
  const [data, set] = useState<Data | null>(null);
  const [busy, wait] = useState(false),
    [error, warn] = useState(''),
    [loading, load] = useState(!!device());
  const version = useRef(0),
    lock = useRef(false);
  const [epoch, reload] = useState(0);
  useEffect(() => {
    const clear = () => {
      version.current++;
      set(null);
      warn('');
      load(!!device());
      reload((i) => i + 1);
    };
    const storage = (e: StorageEvent) => {
      if (e.key === key || !e.key) clear();
    };
    window.addEventListener('circle-clear', clear);
    window.addEventListener('storage', storage);
    return () => {
      window.removeEventListener('circle-clear', clear);
      window.removeEventListener('storage', storage);
    };
  }, []);
  useEffect(() => {
    if (!connected) return;
    let stop = false,
      timer = 0;
    async function poll() {
      if (stop) return;
      if (!document.hidden && device() && !lock.current) {
        const at = version.current;
        try {
          const value = await call('list');
          if (!stop && at === version.current) {
            set(value);
            load(false);
            warn((old) => (old.startsWith('Reconnecting') ? '' : old));
          }
        } catch (e) {
          if (!stop && at === version.current) {
            if (e === 401) {
              localStorage.removeItem(key);
              set(null);
              warn('Your session ended. Use your recovery key to return.');
            } else warn('Reconnecting to your circle…');
            load(false);
          }
        }
      }
      if (!stop) timer = window.setTimeout(poll, open ? 3000 : 15000);
    }
    void poll();
    return () => {
      stop = true;
      clearTimeout(timer);
    };
  }, [open, epoch, connected]);
  async function run(action: string, args: object = {}) {
    if (lock.current) return;
    const at = ++version.current;
    lock.current = true;
    wait(true);
    warn('');
    try {
      const result = await call(action, args);
      if (at !== version.current) return;
      if (result.closed) {
        forgetAccess();
        localStorage.removeItem(key);
        set(null);
      } else {
        localStorage.setItem(key, result.device);
        set({ ...result, link: undefined, recovery: undefined });
      }
      return result;
    } catch (e) {
      if (at !== version.current) return;
      if (e === 401 && action !== 'recover') {
        localStorage.removeItem(key);
        set(null);
      }
      warn(
        e === 401
          ? 'Check your recovery key or sign in again.'
          : e === 410
            ? 'This invite was used or expired. Ask for a fresh link.'
            : e === 409
              ? action === 'post'
                ? 'A friendship changed. Check the audience and try again.'
                : 'Check your connection or ask for a fresh invite.'
              : e === 429
                ? 'Give Miso a minute before trying again.'
                : e === 400
                  ? 'Choose a different nickname. Use letters, spaces, apostrophes or hyphens.'
                  : e === 404
                    ? 'This item is no longer available.'
                    : e === 403
                      ? 'This action needs a secure connection and a confirmed friendship.'
                      : 'Couldn’t connect. Check your network and browser storage.',
      );
    } finally {
      lock.current = false;
      wait(false);
    }
  }
  const visitors = data?.friends.filter((f) => f.theirs?.visit) ?? [];
  return {
    data,
    run,
    busy,
    error,
    loading,
    visitors,
    notice: visitors.length > 0 || data?.friends.some((f) => f.status === 'incoming'),
  };
}
type CircleState = ReturnType<typeof useCircle>;
function Portrait({ cat, happy = false }: { cat: Cat; happy?: boolean }) {
  return <OrbitCat scarf={cat.scarf} awake={happy} />;
}
export function Arrival({ state }: { state: CircleState }) {
  const f = state.visitors[0];
  if (!f) return null;
  return (
    <aside className="visitor arrival">
      <Portrait cat={f} happy />
      <div>
        <strong>{f.name}’s Miso is here!</strong>
        <button
          className="text-btn"
          disabled={state.busy}
          onClick={() => void state.run('welcome', { id: f.id, at: f.theirs.visit })}
        >
          Welcome Miso
        </button>
        {state.error && <p role="alert">{state.error}</p>}
      </div>
      <a href="#/friends">Circle</a>
    </aside>
  );
}
function Secret({ value, label }: { value: string; label: string }) {
  const [message, say] = useState('');
  return (
    <div className="secret">
      <input aria-label={label} readOnly value={value} onFocus={(e) => e.target.select()} />
      <button
        aria-label={'Copy ' + label}
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(value);
            say('Copied');
          } catch {
            say('Select the text and copy it manually.');
          }
        }}
      >
        <Copy size={16} aria-hidden /> Copy
      </button>
      {label === 'invite' && navigator.share !== undefined && (
        <button
          aria-label="Share invite"
          onClick={() => void navigator.share({ title: 'Join my Miso circle', url: value }).catch(() => {})}
        >
          <Send size={18} />
        </button>
      )}
      <small role="status">{message}</small>
    </div>
  );
}
const moments = {
  hello: { label: 'Say hi', text: 'Miso says hi', Icon: Hand },
  break: { label: 'Tea break', text: 'Taking a tea break', Icon: Coffee },
  evening: { label: 'Good night', text: 'Miso says good night', Icon: Moon },
} as const;
type Reaction = 'heart' | 'wave' | null;
type Delivery = { pair: string; reaction: Reaction };
type Moment = { id: string; created: number; kind: keyof typeof moments } & (
  Delivery | { audience: Delivery[] }
);

function elapsed(now: number, created: number) {
  const minutes = Math.floor((now - created) / 60000);
  if (minutes < 1) return 'Just now';
  return minutes < 60 ? minutes + 'm ago' : Math.floor(minutes / 60) + 'h ago';
}

type Act = (action: string, args?: object) => void;
function Highlights({
  friends,
  data,
  act,
  busy,
  choose,
  recipient,
  select,
}: {
  friends: Friend[];
  data: Data;
  act: Act;
  busy: boolean;
  choose: (id: string) => void;
  recipient: string;
  select: (id: string) => void;
}) {
  const byId = new Map(friends.map((f) => [f.id, f]));
  const labelFor = (f: Friend) =>
    friends.some((other) => other.id !== f.id && other.name === f.name)
      ? f.name + ' · ' + f.id.slice(-6)
      : f.name;
  const audience = recipient === 'all' ? friends.map((f) => f.id) : [recipient];
  const unavailable = recipient !== 'all' && !byId.has(recipient);
  const full = data.feed.filter((item) => 'audience' in item).length >= 6;
  return (
    <section className="highlights" aria-label="Circle highlights">
      <div className="post-to">
        <strong>Check in</strong>
        <select aria-label="Share with" value={recipient} onChange={(event) => select(event.target.value)}>
          <option value="all">All friends ({friends.length})</option>
          {unavailable && (
            <option value={recipient} disabled>
              Choose a friend
            </option>
          )}
          {friends.map((f) => (
            <option key={f.id} value={f.id}>
              {labelFor(f)} only
            </option>
          ))}
        </select>
      </div>
      <div className="post-choices">
        {Object.entries(moments).map(([kind, { label, Icon }]) => (
          <button
            key={kind}
            disabled={busy || unavailable || full}
            onClick={() => act('post', { kind, audience })}
          >
            <Icon size={21} aria-hidden />
            {label}
          </button>
        ))}
      </div>
      <small>
        {full
          ? 'Six check-ins are live. Remove one or wait for it to expire.'
          : 'Tap to share for 24 hours. Your diary stays private.'}
      </small>
      {data.feed.length > 0 && (
        <ol aria-label="Latest check-ins">
          {data.feed.map((item) => {
            const { text } = moments[item.kind];
            const mine = 'audience' in item;
            const author = !mine ? byId.get(item.pair) : undefined;
            if (!mine && !author) return null;
            const portrait = <Portrait cat={author || data.me} happy={item.kind !== 'evening'} />;
            return (
              <li key={item.id}>
                {author ? (
                  <button
                    className="post-author"
                    aria-label={'Visit ' + author.name}
                    onClick={() => choose(author.id)}
                  >
                    {portrait}
                  </button>
                ) : (
                  portrait
                )}
                <div>
                  <small>
                    <b>{author ? labelFor(author) : 'You'}</b> ·{' '}
                    <time dateTime={new Date(item.created).toISOString()}>
                      {elapsed(data.now, item.created)}
                    </time>
                  </small>
                  <span>{text}</span>
                  {mine && (
                    <small>
                      To{' '}
                      {item.audience
                        .map(({ pair, reaction }) => {
                          const suffix = reaction === 'heart' ? ' ♥' : reaction === 'wave' ? ' (waved)' : '';
                          const recipient = byId.get(pair);
                          return (recipient ? labelFor(recipient) : 'Friend') + suffix;
                        })
                        .join(', ')}
                    </small>
                  )}
                </div>
                {mine ? (
                  <button
                    className="retract"
                    aria-label={'Remove check-in · ' + text}
                    disabled={busy}
                    onClick={() => act('retract', { id: item.id })}
                  >
                    <Trash2 size={17} aria-hidden />
                  </button>
                ) : (
                  <div
                    className="post-reactions"
                    role="group"
                    aria-label={'Reply privately to ' + author?.name}
                  >
                    {(['heart', 'wave'] as const).map((reaction) => {
                      const active = item.reaction === reaction;
                      const Icon = reaction === 'heart' ? Heart : Hand;
                      return (
                        <button
                          key={reaction}
                          disabled={busy}
                          aria-pressed={active}
                          aria-label={reaction === 'heart' ? 'Send a heart' : 'Wave back'}
                          onClick={() => act('react', { id: item.id, reaction: active ? null : reaction })}
                        >
                          <Icon size={19} aria-hidden fill={active ? 'currentColor' : 'none'} />
                        </button>
                      );
                    })}
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      )}
      {data.feed.some((item) => 'pair' in item) && (
        <small>Only the sender sees your reaction. Tap again to undo.</small>
      )}
    </section>
  );
}

function Safety({
  friend,
  act,
  busy,
  support,
}: {
  friend: Friend;
  act: Act;
  busy: boolean;
  support?: string;
}) {
  const [reason, select] = useState('');
  return (
    <details className="circle-safety">
      <summary>Block or report {friend.name}</summary>
      <p>
        Blocking ends this connection and stops new requests between these profiles. You can unblock in
        Profile.
      </p>
      <button className="btn" disabled={busy} onClick={() => act('block', { id: friend.id })}>
        Block profile
      </button>
      <label>
        Report a concern
        <select value={reason} onChange={(event) => select(event.target.value)}>
          <option value="">Choose a reason</option>
          <option value="nickname">Offensive nickname</option>
          <option value="harassment">Harassment</option>
          <option value="spam">Spam or impersonation</option>
        </select>
      </label>
      <small>
        The service keeps the reason, both profile IDs and the reported nickname for review for up to 30 days.
      </small>
      <button
        className="btn"
        disabled={busy || !reason}
        onClick={() => act('report', { id: friend.id, reason })}
      >
        Report and block
      </button>
      {support && <small>Contact support at {support}</small>}
    </details>
  );
}

function QuickVisits() {
  return (
    <div className="quick-visits">
      <a href="#/tea">
        <Coffee size={18} aria-hidden />
        Tea for two
        <ArrowUpRight size={17} aria-hidden />
      </a>
      <a href="#/play">
        <Heart size={18} aria-hidden />
        Just play for a day
        <ArrowUpRight size={17} aria-hidden />
      </a>
    </div>
  );
}

export function Circle({
  state,
  initial,
  invite,
  close,
}: {
  state: CircleState;
  initial: Scarf;
  invite: string;
  close: () => void;
}) {
  const { data, run, error, busy, loading } = state;
  const [name, rename] = useState(''),
    [scarf, dress] = useState(initial),
    [restore, restoreMode] = useState(false),
    [code, type] = useState('');
  const [secret, save] = useState(''),
    [link, showLink] = useState(''),
    [focus, choose] = useState(''),
    [confirm, ask] = useState('');
  const [pending, setInvite] = useState(invite);
  const [settings, manage] = useState(false);
  const [notice, say] = useState('');
  const [recipient, select] = useState('all');
  useEffect(() => {
    // A different tab can end the session while a secret or invite is open.
    if (!data) {
      save('');
      showLink('');
      manage(false);
      ask('');
      choose('');
      say('');
      select('all');
    }
  }, [data?.device]);
  const friends = data?.friends ?? [];
  const accepted = friends.filter((x) => x.status === 'friend');
  const f = friends.find((x) => x.id === focus && x.status === 'friend');
  const me = data?.me;
  const panel = useRef<HTMLDivElement>(null);
  const title = !me
    ? restore
      ? 'Recover your circle'
      : pending
        ? 'A friend saved you a seat'
        : 'Your circle'
    : secret
      ? 'Save your recovery key'
      : pending
        ? 'Join your friend'
        : settings
          ? 'Your profile'
          : f
            ? f.name + ' & you'
            : 'Your circle';

  useLayoutEffect(() => {
    const dialog = panel.current?.closest('dialog');
    if (dialog) dialog.scrollTop = 0;
  }, [me?.name, restore, pending, settings, f?.id, secret]);

  const badge = (label: string) => (
    <div className="scarf-row" role="group" aria-label={label}>
      <span>Scarf</span>
      {(Object.keys(scarves) as Scarf[]).map((color) => (
        <button
          key={color}
          type="button"
          aria-label={color + ' scarf'}
          aria-pressed={scarf === color}
          onClick={() => dress(color)}
        >
          <span style={{ background: scarves[color] }}>{scarf === color && <Check size={15} />}</span>
        </button>
      ))}
    </div>
  );
  const profile = (
    <>
      <label>
        Nickname
        <input
          maxLength={20}
          value={name}
          placeholder="A name friends know"
          autoComplete="off"
          onChange={(e) => rename(e.target.value)}
        />
      </label>
      {badge('Circle scarf')}
    </>
  );
  async function submit(action: string, args: object = {}) {
    say('');
    const got = await run(action, args);
    if (!got) return;
    ask('');
    // Only a confirmed turn counts. Record the same local play action as
    // the yarn on Today. No care state or friend ID crosses the boundary.
    if (action === 'pass') {
      try {
        await tendMiso('play');
        say('Playtime with Miso counts toward today’s care.');
      } catch {
        say('Yarn sent. Couldn’t save playtime on this device.');
      }
    }
    if (got.recovery) {
      save(got.recovery);
      type('');
      restoreMode(false);
    }
    if (got.link) showLink(new URL(import.meta.env.BASE_URL, location.origin).href + '#/circle/' + got.link);
    if (action === 'cancel') showLink('');
    if (action === 'request') {
      setInvite('');
      history.replaceState(null, '', '#/friends');
    }
    if (action === 'edit' || got.closed) {
      manage(false);
      save('');
      showLink('');
    }
    if (['remove', 'block', 'report'].includes(action)) choose('');
    if (action === 'report') say('Report submitted. This profile is blocked.');
    if (action === 'block') say('Profile blocked.');
    if (action === 'erase') say('Your check-ins and reactions were erased.');
    if (action === 'unblock') say('Profile unblocked. A new invite is required to reconnect.');
  }
  const back = (
    <button
      className="circle-back"
      onClick={() => {
        choose('');
        say('');
        manage(false);
        ask('');
      }}
    >
      <ChevronLeft size={17} />
      My circle
    </button>
  );
  const act: Act = (action, args = {}) => void submit(action, { ...(f && { id: f.id }), ...args });
  const seat = (cat: Cat) => ({ name: cat.name, scarf: cat.scarf, present: true, event: null });
  return (
    <Dialog title={title} onClose={close} busy={busy}>
      <div ref={panel} className="circle tea">
        {!loading && !f && !restore && (
          <TeaTerrace>
            {!me || secret || settings || pending ? (
              <Portrait cat={!me || settings ? { name, scarf } : me} happy />
            ) : (
              <TeaScene left={seat(me)} right={accepted[0] && seat(accepted[0])} />
            )}
          </TeaTerrace>
        )}
        {loading || (!me && !!device()) ? (
          <p>Finding your circle…</p>
        ) : !me ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void submit(restore ? 'recover' : 'create', restore ? { code: code.trim() } : { name, scarf });
            }}
          >
            {restore ? (
              <>
                <label>
                  Recovery key
                  <input
                    type="password"
                    autoComplete="off"
                    value={code}
                    onChange={(e) => type(e.target.value)}
                  />
                </label>
                <p>Moving your circle signs out your previous phone. Your drink diary stays on that phone.</p>
              </>
            ) : (
              <>
                <p className="social-lead">
                  Invite friends to visit Miso. Only people you approve can see your check-ins.
                </p>
                {profile}
              </>
            )}
            <button className="btn btn--key" disabled={busy || !(restore ? code : name).trim()}>
              {restore ? 'Move my circle' : 'Create my profile'}
            </button>
            {!pending && !restore && <QuickVisits />}
            <button type="button" className="text-btn" onClick={() => restoreMode(!restore)}>
              {restore ? 'Create a new profile' : 'I have a recovery key'}
            </button>
          </form>
        ) : secret ? (
          <>
            <p className="social-lead">
              Keep this key in your password manager. You’ll need it to move your circle to another phone.
            </p>
            <p>Anyone with this key can take over your circle. All previous keys have expired.</p>
            <Secret label="recovery key" value={secret} />
            <button className="btn btn--key" onClick={() => save('')}>
              Continue
            </button>
            <small>You can make a new key in Profile while signed in.</small>
          </>
        ) : pending ? (
          <>
            <p className="social-lead">
              Send your nickname and scarf to the person who invited you. They’ll confirm before either cat
              can visit.
            </p>
            <button
              className="btn btn--key"
              disabled={busy}
              onClick={() => act('request', { code: pending })}
            >
              Ask to join
            </button>
            <button
              className="text-btn"
              onClick={() => {
                setInvite('');
                history.replaceState(null, '', '#/friends');
              }}
            >
              Skip invitation
            </button>
          </>
        ) : settings ? (
          <>
            {back}
            {profile}
            <button
              className="btn btn--key"
              disabled={!name.trim() || busy}
              onClick={() => act('edit', { name, scarf })}
            >
              Save profile
            </button>
            {notice && <p role="status">{notice}</p>}
            {data.blocked.length > 0 && (
              <details className="circle-safety">
                <summary>Blocked profiles ({data.blocked.length})</summary>
                {data.blocked.map((entry) => (
                  <div key={entry.id} className="circle-top">
                    <span>
                      {entry.name} · {new Date(entry.created).toLocaleDateString()}
                    </span>
                    <button disabled={busy} onClick={() => act('unblock', { id: entry.id })}>
                      Unblock
                    </button>
                  </div>
                ))}
              </details>
            )}
            {data.support && <small>Contact support at {data.support}</small>}
            <div className="profile-tools">
              <button className="text-btn" onClick={() => ask('erase')}>
                Erase my check-ins and reactions
              </button>
              <button className="text-btn" onClick={() => ask('backup')}>
                Replace recovery key
              </button>
              <button className="text-btn" onClick={() => ask('logout')}>
                Sign out of this circle
              </button>
              <button className="text-btn" onClick={() => ask('delete')}>
                Delete circle profile
              </button>
            </div>
            {confirm && (
              <>
                <p>
                  {confirm === 'logout'
                    ? 'You’ll need your recovery key to return. Your diary will stay on this device.'
                    : confirm === 'delete'
                      ? 'Permanently delete your profile, requests, friendships, visits, check-ins, reactions, blocks and reports? Your diary stays on this device.'
                      : confirm === 'erase'
                        ? 'Remove your check-ins and reactions for everyone? Visits and friendships stay.'
                        : 'Your previous recovery key will stop working.'}
                </p>
                <button className="btn" disabled={busy} onClick={() => act(confirm)}>
                  Confirm{' '}
                  {confirm === 'logout'
                    ? 'sign out'
                    : confirm === 'delete'
                      ? 'deletion'
                      : confirm === 'erase'
                        ? 'erasure'
                        : 'replacement'}
                </button>
              </>
            )}
          </>
        ) : f ? (
          <>
            {back}
            <TeaTerrace>
              <TeaScene
                left={seat(f.turn === (f.passes % 2 === 0) ? me : f)}
                right={seat(f.turn === (f.passes % 2 === 0) ? f : me)}
                passes={f.passes}
              />
            </TeaTerrace>
            {f.theirs.visit && (
              <button className="btn" onClick={() => act('welcome', { at: f.theirs.visit })}>
                Welcome Miso
              </button>
            )}
            <div className="circle-actions">
              <button className="btn btn--key" disabled={busy || !!f.mine.visit} onClick={() => act('visit')}>
                <Send size={17} />
                {f.mine.visit ? 'On a visit' : f.mine.welcomed ? 'Visit again' : 'Send a visit'}
              </button>
              <button
                className="btn"
                disabled={busy || !f.turn}
                onClick={() => act('pass', { passes: f.passes })}
              >
                {f.turn ? 'Bat the yarn' : f.name + '’s turn'}
              </button>
            </div>
            <small aria-live="polite">
              {f.mine.visit
                ? 'Miso will wait until your friend returns.'
                : f.mine.welcomed
                  ? f.name + ' welcomed Miso!'
                  : 'Visits wait for your friend, even offline.'}{' '}
              · {f.passes} {f.passes === 1 ? 'pass' : 'passes'}
            </small>
            {notice && <small role="status">{notice}</small>}
            <a className="tea-link" href="#/tea">
              <Coffee size={18} /> Invite for tea <ArrowUpRight size={17} />
            </a>
            <Safety key={f.id} friend={f} act={act} busy={busy} support={data.support} />
            {confirm === 'remove' ? (
              <>
                <p>Remove {f.name} and clear shared visits, check-ins and reactions?</p>
                <button className="btn" onClick={() => act('remove')}>
                  Confirm removal
                </button>
              </>
            ) : (
              <button className="text-btn" onClick={() => ask('remove')}>
                Remove friend
              </button>
            )}
          </>
        ) : (
          <>
            <div className="circle-top">
              <button
                onClick={() => {
                  rename(me.name);
                  dress(me.scarf);
                  manage(true);
                }}
              >
                <UserRound size={16} aria-hidden /> Profile
              </button>
              <span>
                {me.name} · {accepted.length} {accepted.length === 1 ? 'friend' : 'friends'}
              </span>
            </div>
            <div className="garden" data-size={accepted.length}>
              {friends.length === 0 && (
                <p className="social-lead">
                  {data.invited
                    ? 'Send your link to one friend. You’ll confirm their request before Miso can visit.'
                    : 'Invite a friend to visit Miso, bat a ball of yarn or say good night.'}
                </p>
              )}
              {accepted.map((x) => (
                <button key={x.id} onClick={() => choose(x.id)}>
                  <Portrait cat={x} happy={!!x.theirs.visit} />
                  <strong>{x.name}</strong>
                  <small>
                    {x.theirs.visit
                      ? 'Visiting you'
                      : x.mine.visit
                        ? 'Visiting'
                        : x.mine.welcomed
                          ? 'Welcomed ♥'
                          : 'Visit'}
                  </small>
                </button>
              ))}
            </div>
            {friends
              .filter((x) => x.status !== 'friend')
              .map((x) => (
                <div key={x.id}>
                  <div className="knock">
                    <Portrait cat={x} />
                    <span>
                      {x.name}
                      {x.status === 'incoming' ? ' wants to join' : ' · Waiting for approval'}
                      <small>Match · {x.id.slice(-6)}</small>
                    </span>
                    {x.status === 'incoming' && (
                      <button className="text-btn" onClick={() => act('accept', { id: x.id })}>
                        Accept
                      </button>
                    )}
                    <button onClick={() => act('remove', { id: x.id })}>
                      {x.status === 'incoming' ? 'Decline' : 'Withdraw'}
                    </button>
                  </div>
                  <Safety friend={x} act={act} busy={busy} support={data.support} />
                </div>
              ))}
            {friends.some((x) => x.status === 'incoming') && (
              <small>Check that these six characters match the ones your friend sees before accepting.</small>
            )}
            {notice && <p role="status">{notice}</p>}
            {data.invited && link && <Secret value={link} label="invite" />}
            {friends.length < 12 && (
              <button
                disabled={busy}
                className={accepted.length ? 'btn' : 'btn btn--key'}
                onClick={() => act('invite')}
              >
                <Plus size={18} />
                {data.invited ? 'Replace invite' : 'Add a friend'}
              </button>
            )}
            {data.invited && (
              <button className="text-btn" onClick={() => act('cancel')}>
                Revoke invite
              </button>
            )}
            {friends.length < 12 && (
              <small>Invite someone you know. Links work once and expire after 24 hours.</small>
            )}
            {accepted.length > 0 && !error.startsWith('Reconnecting') && (
              <Highlights
                friends={accepted}
                data={data}
                act={act}
                busy={busy}
                choose={choose}
                recipient={recipient}
                select={select}
              />
            )}
            <QuickVisits />
          </>
        )}
        {!f && !pending && !restore && !secret && !settings && (
          <a href="#/visit" className="text-btn">Have a six-digit visit code?</a>
        )}
        {error && <p role="alert">{error}</p>}
      </div>
    </Dialog>
  );
}
