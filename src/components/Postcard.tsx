import { useEffect, useRef, useState } from 'react';
import { Download, Share } from 'lucide-react';
import { nativeApp } from '../lib/platform';
import { printUrl, sealUrl } from '../lib/prints';
import { shareFile } from '../data/iosShare';
import { CompanionScene } from './CompanionScene';
import type { Scarf } from '../lib/miso';

const choices = [
  { name: 'Tea break', text: 'Fancy a tea break together?', paper: '#fffdf7' },
  { name: 'A cheer', text: 'I’m in your corner.', paper: '#fff9f4' },
  {
    name: 'A hello',
    text: 'Saw this little face and thought of you.',
    paper: '#fbfafa',
  },
] as const;
type Card = (typeof choices)[number];

// The illustration is built from a fixed scene. The only user text is drawn
// into a canvas as pixels and never interpolated into an SVG or a URL.
async function paint(scene: SVGElement, card: Card, message: string, moon: boolean) {
  // The pen drawing is self-contained, including the garden and the scarf.
  const svg = new XMLSerializer().serializeToString(scene);
  const img = new Image();
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  const print = new Image();
  print.src = printUrl(moon);
  const seal = new Image();
  seal.src = sealUrl;
  await Promise.all([
    img.decode(),
    print.decode(),
    seal.decode(),
    document.fonts.load('440 60px "Newsreader Variable"'),
  ]);
  const canvas = document.createElement('canvas');
  canvas.width = 1200;
  canvas.height = 960;
  const c = canvas.getContext('2d');
  if (!c) throw new Error();
  c.fillStyle = card.paper;
  c.fillRect(0, 0, 1200, 960);
  // Preserve the red sun's circular silhouette. The picture is cropped like
  // a portrait print, leaving the right third of the paper for the note.
  const edge = print.naturalWidth;
  c.drawImage(print, edge * 0.09, 0, edge * 0.82, edge, 34, 34, 731, 892);
  c.drawImage(img, 24, 414, 752, 463);
  c.drawImage(seal, 925, 114, 94, 94);
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillStyle = '#122c49';
  const words = message.trim().split(/\s+/);
  const wrap = (width: number) => {
    const lines: string[] = [];
    let line = '';
    for (const word of words) {
      if (line && c.measureText(line + ' ' + word).width > width) {
        lines.push(line);
        line = '';
      }
      line += (line ? ' ' : '') + word;
    }
    return [...lines, line];
  };
  let size = 58;
  let lines: string[];
  while (true) {
    c.font = '440 ' + size + 'px "Newsreader Variable", sans-serif';
    // Keep a short inscription on one line when a small size change will do.
    if (message.length <= 16 && size > 44 && c.measureText(message).width > 348) {
      size -= 2;
      continue;
    }
    lines = wrap(348);
    if (lines.length * size * 1.14 <= 446 && lines.every((l) => c.measureText(l).width <= 348)) break;
    if (size <= 34) {
      // Split unusually long unbroken notes without dropping their text.
      lines = [];
      let current = '';
      for (const glyph of [...message]) {
        if (c.measureText(current + glyph).width > 348) {
          lines.push(current);
          current = '';
        }
        current += glyph;
      }
      if (current) lines.push(current);
      break;
    }
    size -= 2;
  }
  // Balance the printed note like CSS text-wrap: balance, avoiding a lone last word.
  if (lines.length > 1 && size > 34) {
    let low = 0;
    let high = 348;
    while (high - low > 1) {
      const mid = Math.floor((low + high) / 2);
      const candidate = wrap(mid);
      if (candidate.length > lines.length || candidate.some((l) => c.measureText(l).width > mid)) low = mid;
      else {
        lines = candidate;
        high = mid;
      }
    }
  }
  lines.forEach((line, i) => c.fillText(line, 972, 486 + (i - (lines.length - 1) / 2) * size * 1.14, 348));
  c.font = '440 33px "Newsreader Variable", sans-serif';
  c.fillStyle = '#254d79';
  c.fillText('From Miso', 972, 813);
  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((data) => (data ? resolve(data) : reject()), 'image/png'),
  );
  return new File([blob], 'miso-postcard.png', { type: 'image/png' });
}

export function Postcard({
  scarf,
  pet,
  moon = false,
}: {
  moon?: boolean;
  scarf: Scarf;
  pet: { days: number; fed: boolean };
}) {
  const [card, choose] = useState<Card>(choices[2]);
  const { days, fed } = pet;
  const [draft, write] = useState<string>('');
  const message = draft.trim() || card.text;
  const [preview, setPreview] = useState<{
    atNight: boolean;
    days: number;
    fed: boolean;
    file: File;
    url: string;
    card: Card;
    message: string;
    scarf: Scarf;
  } | null>(null);
  const [problem, warn] = useState('');
  const [sharing, setSharing] = useState(false);
  const scene = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let expired = false;
    warn('');
    const svg = scene.current!.querySelector('svg')!.cloneNode(true) as SVGElement;
    svg.setAttribute('width', '1128');
    svg.setAttribute('height', '694');
    const timer = window.setTimeout(() => {
      paint(svg, card, message, moon)
        .then((file) => {
          if (expired) return;
          const url = URL.createObjectURL(file);
          setPreview({ atNight: moon, file, url, card, message, scarf, days, fed });
        })
        .catch(() => {
          if (!expired) warn('Couldn’t draw the postcard. Try another design or a shorter note.');
        });
    }, 120);
    return () => {
      expired = true;
      clearTimeout(timer);
    };
  }, [card, message, scarf, days, fed, moon]);
  useEffect(() => {
    if (preview) return () => URL.revokeObjectURL(preview.url);
  }, [preview]);
  const ready =
    preview?.message === message &&
    preview.atNight === moon &&
    preview.card === card &&
    preview.scarf === scarf &&
    preview.days === days &&
    preview.fed === fed
      ? preview
      : null;
  // Keep the share action in place while an edited note is being drawn.
  // Only the exact current PNG may leave the composer.
  const canShare = nativeApp || (preview && navigator.canShare?.({ files: [preview.file] }));
  const share = async () => {
    if (!ready || sharing) return;
    warn('');
    setSharing(true);
    try {
      if (nativeApp) await shareFile(ready.file);
      else await navigator.share({ files: [ready.file] });
    } catch (err) {
      if (!(err instanceof Error && err.name === 'AbortError'))
        warn(
          nativeApp
            ? 'Couldn’t open sharing. Please try again.'
            : 'Couldn’t open sharing. Save the picture and send it from your chat.',
        );
    } finally {
      setSharing(false);
    }
  };
  return (
    <div className="postcard">
      <div ref={scene} hidden>
        <CompanionScene
          still
          days={pet.days}
          fed={pet.fed}
          pose={card === choices[0] ? 'sitting' : card === choices[1] ? 'purring' : 'waving'}
          scarf={scarf}
        />
      </div>
      <div className="postcard-preview" aria-busy={!ready && !problem}>
        {preview && (ready || !problem) ? (
          <img alt={'Miso by the sea. ' + preview.message + ' Special delivery from Miso.'} src={preview.url} />
        ) : (
          <span>{problem ? 'Preview unavailable' : 'Drawing…'}</span>
        )}
      </div>
      <div className="card-choices" role="group" aria-label="Postcard design">
        {choices.map((option) => (
          <button key={option.name} aria-pressed={card === option} onClick={() => choose(option)}>
            {option.name}
          </button>
        ))}
      </div>
      <label>
        Write your own note
        <input
          value={draft}
          placeholder="Tea on Sunday?"
          maxLength={60}
          enterKeyHint="done"
          onKeyDown={(event) => {
            if (event.key === 'Enter' && !event.nativeEvent.isComposing) event.currentTarget.blur();
          }}
          onChange={(e) => write(e.target.value)}
        />
      </label>
      <p className="sub">Only this picture and note are shared.</p>
      {problem && <p role="alert">{problem}</p>}
      <div className="card-actions">
        {canShare && (
          <button className="btn btn--key" disabled={!ready || sharing} onClick={share}>
            <Share size={17} />
            {nativeApp ? 'Share picture' : 'Share…'}
          </button>
        )}
        {!nativeApp && (
          <a
            className={canShare ? 'btn' : 'btn btn--key'}
            aria-disabled={!ready}
            href={ready?.url}
            download="miso-postcard.png"
          >
            <Download size={17} />
            Save picture
          </a>
        )}
      </div>
    </div>
  );
}
