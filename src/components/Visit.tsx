import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowLeft, Coffee, Cookie, Heart, Share, X } from 'lucide-react';
import { tendMiso, updateSettings, useAppState } from '../data/store';
import { shareFile } from '../data/iosShare';
import { type Scarf } from '../lib/miso';
import { nativeApp } from '../lib/platform';
import { printUrl, sealUrl } from '../lib/prints';
import { gifts, keepVisit, readVisit, visitCode, visitNames, type Gift } from '../lib/visit';
import { TeaScene, type Guest } from './TeaScene';
import { logicalDayKey } from '../lib/time';
import { InkCat } from './Ink';
import { VisitYarn, YarnIcon, type Turn } from './VisitYarn';
import './visit.css';

const captions = {
  toast: { Icon: Coffee, label: 'Tea', line: 'poured the tea.' },
  cookie: { Icon: Cookie, label: 'Cookie', line: 'brought a cookie.' },
  heart: { Icon: Heart, label: 'Heart', line: 'sent a little love.' },
};
const spaced = (code: string) => code.slice(0, 3) + ' ' + code.slice(3);
// This drawing never uses the diary cat's pose, landscape, care or health.
async function paint(scene: SVGSVGElement, code: string, guest?: string) {
  const visitor = readVisit(code)!;
  const clone = scene.cloneNode(true) as SVGSVGElement;
  clone.setAttribute('width', '1000');
  clone.setAttribute('height', '508');
  const cats = new Image();
  cats.src =
    'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(clone));
  const sea = new Image();
  sea.src = printUrl(false);
  const seal = new Image();
  seal.src = sealUrl;
  await Promise.all([
    sea.decode(),
    cats.decode(),
    seal.decode(),
    document.fonts.load('480 68px "Newsreader Variable"'),
    document.fonts.load('500 32px "DM Sans Variable"'),
  ]);
  const sheet = document.createElement('canvas');
  sheet.width = 1080;
  sheet.height = 1350;
  const c = sheet.getContext('2d');
  if (!c) throw new Error();
  c.fillStyle = '#faf7ef';
  c.fillRect(0, 0, 1080, 1350);
  c.drawImage(sea, 32, 32, 1016, 1016);
  c.drawImage(cats, 40, 540, 1000, 508);
  c.fillStyle = '#122c49';
  c.textAlign = 'center';
  const line = visitor.name + ' ' + captions[visitor.gift].line;
  c.font = '480 68px "Newsreader Variable", Georgia, serif';
  c.fillText(guest ? visitor.name + ' & ' + guest : line, 540, 142, 920);
  c.font = '500 38px "DM Sans Variable", sans-serif';
  c.fillText(guest ? line : 'A seat for you at tea.', 540, 1112);
  c.font = '500 98px "Newsreader Variable", Georgia, serif';
  c.fillText(spaced(code), 540, 1224);
  c.font = '500 32px "DM Sans Variable", sans-serif';
  c.fillText('Enter this code in Friends on Demi', 540, 1290);
  c.drawImage(seal, 960, 1242, 58, 58);
  const blob = await new Promise<Blob | null>((done) => sheet.toBlob(done, 'image/png'));
  if (!blob) throw new Error();
  return new File([blob], 'miso-visit.png', { type: 'image/png' });
}

export function Visit({ scarf }: { scarf: Scarf }) {
  const { settings, care } = useAppState();
  const saved = settings.visitingCats ?? [];
  const [input, type] = useState('');
  const [current, host] = useState('');
  const visitor = readVisit(current);
  const [initial] = useState(() => crypto.getRandomValues(new Uint16Array(1))[0]! % 1000);
  const seed = settings.visitSeed ?? initial;
  const [gift, pick] = useState<Gift>('cookie');
  const code = visitCode(scarf, gift, seed);
  const [action, play] = useState<Guest['event']>(null);
  const [answer, respond] = useState<Guest['event']>(null);
  const [turn, setTurn] = useState<Turn>(null);
  const roll = useRef<() => void>(null);
  const savingPlay = useRef(false);
  const [sending, compose] = useState(false);
  const [busy, wait] = useState(false);
  const [status, tell] = useState('');
  const [issue, warn] = useState('');
  const [file, ready] = useState<{ code: string; card: File }>();
  const print = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const focusOnOpen = useRef(false);
  const field = useRef<HTMLInputElement>(null);
  const composing = sending || !!visitor;
  const event = (kind: Gift) => ({ kind, at: performance.now() });

  useEffect(() => {
    if (!action) return;
    const reply = window.setTimeout(() => respond(event(action.kind)), 650);
    const clear = window.setTimeout(() => {
      play(null);
      respond(null);
    }, 4800);
    return () => {
      clearTimeout(reply);
      clearTimeout(clear);
    };
  }, [action]);
  useEffect(() => {
    if (!sending) return;
    let active = true;
    // Coalesce quick gift changes before allocating a full-size PNG.
    const timer = window.setTimeout(() => {
      const scene = print.current?.querySelector<SVGSVGElement>('svg.tea-scene');
      if (!scene) return;
      void paint(scene, code, visitor?.name)
        .then((card) => {
          if (active) ready({ code, card });
        })
        .catch(() => {
          if (active) warn('The picture couldn’t load. You can still send the six digits.');
        });
    }, 100);
    return () => {
      clearTimeout(timer);
      active = false;
    };
  }, [sending, code, visitor?.name]);
  useLayoutEffect(() => {
    if (!focusOnOpen.current) return;
    focusOnOpen.current = false;
    window.scrollTo(0, 0);
    heading.current?.focus({ preventScroll: true });
  }, [sending, current]);
  function open(next: string, send = false) {
    focusOnOpen.current = true;
    tell('');
    warn('');
    type('');
    host(next);
    compose(send);
    ready(undefined);
    play(null);
    setTurn(null);
    respond(next && !send ? event(readVisit(next)!.gift) : null);
  }
  async function store(next: string[], after: () => void) {
    wait(true);
    warn('');
    try {
      await updateSettings({ visitingCats: next });
      after();
    } catch {
      warn('Couldn’t save this visit. Try again.');
    } finally {
      wait(false);
    }
  }
  async function prepareVisit(next: number) {
    if (busy) return;
    if (next !== settings.visitSeed) {
      wait(true);
      try {
        await updateSettings({ visitSeed: next });
      } catch {
        warn('Couldn’t save Miso’s visiting name. Please try again.');
        return;
      } finally {
        wait(false);
      }
    }
    if (!sending) open(current, true);
    else {
      warn('');
      tell('');
    }
  }
  function bat(next: Turn) {
    if (!visitor) return;
    setTurn(next);
    if (next !== 'miso') return;
    play(null);
    respond(null);
    tell('');
    warn('');
    if (savingPlay.current || care[logicalDayKey(Date.now(), settings.dayStartMin)]?.play) return;
    savingPlay.current = true;
    void tendMiso('play')
      .catch(() => warn('Couldn’t save today’s play. Roll again to retry.'))
      .finally(() => {
        savingPlay.current = false;
      });
  }
  async function send() {
    if (file?.code !== code || busy) return;
    wait(true);
    tell('');
    warn('');
    try {
      if (nativeApp) {
        if (await shareFile(file.card)) tell('Visit shared.');
      } else if (navigator.canShare?.({ files: [file.card] })) {
        await navigator.share({ files: [file.card] });
      } else {
        const link = document.createElement('a');
        link.download = file.card.name;
        link.href = URL.createObjectURL(file.card);
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 5000);
        tell('Card downloaded. Send it to a friend.');
      }
    } catch (e) {
      if (!(e instanceof DOMException && e.name === 'AbortError'))
        warn('Couldn’t share. You can send the six digits instead.');
    } finally {
      wait(false);
    }
  }
  return (
    <section className={sending ? 'visit visit-postcard' : 'visit'} aria-label="Tea for two" aria-busy={busy}>
      <div className="visit-view" ref={print} style={{ backgroundImage: 'url("' + printUrl(false) + '")' }}>
        <TeaScene
          key={current + sending}
          left={{
            name: 'Miso',
            scarf,
            present: true,
            event: sending ? { kind: gift, at: 0 } : action,
            postcard: sending,
            batting: turn === 'miso',
            watching: !!turn && turn !== 'caught',
          }}
          right={
            visitor && {
              ...visitor,
              present: true,
              event: answer,
              postcard: sending,
              batting: turn === 'guest',
              watching: !!turn && turn !== 'caught',
            }
          }
        />
        {visitor && !sending && <VisitYarn active={!!turn} name={visitor.name} onTurn={bat} roll={roll} />}
      </div>
      <h1 ref={heading} tabIndex={-1}>
        {sending
          ? visitor
            ? 'A card for ' + visitor.name
            : 'What should Miso bring?'
          : visitor
            ? visitor.name + ' ' + captions[visitor.gift].line
            : 'Save a seat for a friend.'}
      </h1>
      {!composing && (
        <>
          <p>Send Miso on a visit or enter a friend’s six digits to bring their cat here for tea.</p>
          <button className="btn btn--key" onClick={() => void prepareVisit(seed)} disabled={busy}>
            <Share size={17} /> Send Miso
          </button>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const value = input.replace(/[\s-]/g, '');
              if (!readVisit(value)) {
                warn('Check the six digits on the card.');
                field.current?.focus();
                return;
              }
              void store(keepVisit(saved, value), () => open(value));
            }}
          >
            <label htmlFor="visit-code">Visit code</label>
            <input
              id="visit-code"
              inputMode="numeric"
              autoComplete="off"
              placeholder="000 000"
              ref={field}
              maxLength={12}
              value={input}
              onChange={(e) => {
                type(e.target.value);
                warn('');
              }}
            />
            <button className="btn" disabled={busy}>
              Invite in
            </button>
          </form>
          {saved.length > 0 && (
            <section aria-label="Recent guests">
              <h2>Recent guests</h2>
              {saved.map((id) => {
                const guest = readVisit(id)!;
                return (
                  <div key={id} className="visit-guest">
                    <button disabled={busy} onClick={() => open(id)}>
                      <svg viewBox="0 -4 260 264" width="42" height="42" aria-hidden="true">
                        <InkCat pose="sitting" still size={260} scarf={guest.scarf} />
                      </svg>
                      {guest.name} <small>{spaced(id)}</small>
                    </button>
                    <button
                      disabled={busy}
                      aria-label={'Forget ' + guest.name + ' ' + spaced(id)}
                      onClick={() =>
                        void store(
                          saved.filter((v) => v !== id),
                          () => tell('Visit forgotten.'),
                        )
                      }
                    >
                      <X size={17} />
                    </button>
                  </div>
                );
              })}
            </section>
          )}
        </>
      )}
      {composing && (
        <>
          <div className="visit-gifts" role="group" aria-label={sending ? 'Choose a gift' : 'Play together'}>
            {gifts.map((g) => {
              const { Icon, label } = captions[g];
              return (
                <button
                  key={g}
                  disabled={busy}
                  aria-pressed={sending ? g === gift : undefined}
                  onClick={() => {
                    if (sending) {
                      pick(g);
                      tell('');
                      warn('');
                    } else {
                      setTurn(null);
                      respond(null);
                      pick(g);
                      play(event(g));
                      tell('Miso ' + captions[g].line);
                    }
                  }}
                >
                  <Icon size={19} />
                  {label}
                </button>
              );
            })}
            {!sending && (
              <button onClick={() => roll.current?.()} disabled={busy}>
                <YarnIcon /> Yarn
              </button>
            )}
          </div>
          {sending ? (
            <>
              <label className="visit-name">
                Visiting as
                <select
                  aria-label="Visiting as"
                  value={seed % 10}
                  disabled={busy}
                  onChange={(e) => void prepareVisit(seed - (seed % 10) + Number(e.target.value))}
                >
                  {visitNames.map((name, i) => (
                    <option value={i} key={name}>
                      {name}
                    </option>
                  ))}
                </select>
              </label>
              <strong className="visit-number">{spaced(code)}</strong>
              <p>
                {visitor
                  ? 'The card shows both cats and their names. The code invites Miso over.'
                  : 'Your friend can enter these six digits in Friends to meet Miso.'}
              </p>
              <button
                className="btn btn--key"
                disabled={busy || file?.code !== code}
                onClick={() => void send()}
              >
                <Share size={17} />{' '}
                {nativeApp || (file && navigator.canShare?.({ files: [file.card] }))
                  ? 'Share visit'
                  : 'Save card'}
              </button>
            </>
          ) : (
            <>
              <p role="status" className="visit-reaction">
                {turn === 'miso'
                  ? 'Miso rolls it over…'
                  : turn === 'guest'
                    ? visitor?.name + ' bats it back!'
                    : turn === 'caught'
                      ? visitor?.name + ' batted it back. Miso caught it!'
                      : status || 'Roll the yarn or offer ' + visitor?.name + ' a treat.'}
              </p>
              <button className="btn btn--key" disabled={busy} onClick={() => void prepareVisit(seed)}>
                Send Miso back
              </button>
            </>
          )}
          <div className="visit-links">
            {sending && visitor && (
              <button className="visit-back" disabled={busy} onClick={() => open(current)}>
                <ArrowLeft size={16} /> Back to {visitor.name}
              </button>
            )}
            <button className="visit-back" disabled={busy} onClick={() => open('')}>
              {(!visitor || !sending) && <ArrowLeft size={16} />} All visits
            </button>
          </div>
        </>
      )}
      {issue && <p role="alert">{issue}</p>}
      {(sending || !visitor) && <span role="status">{status}</span>}
      <small className="visit-note">Visits play on this device. Your diary stays private.</small>
      {!nativeApp && (
        <a className="visit-back" href="#/friends">
          <ArrowLeft size={16} /> My circle
        </a>
      )}
    </section>
  );
}
