import { Brush, InkCat } from './Ink';
import { cup } from '../lib/garden';
import { type Scarf } from '../lib/miso';
export type Gesture = 'toast' | 'heart' | 'cookie';
export type Guest = {
  batting?: boolean;
  watching?: boolean;
  postcard?: boolean;
  cared?: boolean;
  visiting?: boolean;
  welcomed?: boolean;
  rest?: { score: number; count: number };
  name: string;
  scarf: Scarf;
  present: boolean;
  event: { kind: Gesture; at: number } | null;
};
function Seat({ person, right }: { person: Guest; right: boolean }) {
  const cheering = !!person.event || (person.present && (person.rest?.score ?? 0) >= 75);
  const sleepy = !person.present || (person.rest?.score ?? 50) < 40;
  const pose = person.postcard && right ? 'purring' : cheering ? 'waving' : sleepy ? 'dozing' : 'sitting';
  return (
    <g transform={right ? 'translate(372 0) scale(-1 1)' : 'translate(128 0)'}>
      <g className="tea-arrive">
        <InkCat
          pose={pose}
          target={person.watching ? { x: 232, y: 260 } : { x: 260, y: 116 }}
          yarn={person.batting ? { x: 168, y: 248 } : undefined}
          still={person.postcard}
          offset={right ? 2.93 : 0}
          x={-117}
          y={9}
          size={197}
          scarf={person.scarf}
          className={sleepy ? 'nap-cat' : cheering ? 'spring-cat' : 'calm-cat'}
        />
        <g className={person.event?.kind === 'toast' ? 'clink' : ''} key={person.event?.at}>
          <g className="tea-cup" transform="translate(30 120) scale(.69)">
            <Brush strokes={cup} scarf={person.scarf} />
          </g>
          <path
            className="tea-vapor"
            d="M69 137q-7-10 0-16t0-12M80 134q7-6 1-15"
            stroke="#192942"
            strokeWidth="1.25"
          />
        </g>
        {person.event && (
          <g key={'gift' + person.event.at}>
            {person.event.kind === 'heart' && (
              <g transform="translate(40 -6)">
                <path className="tea-heart" fill="#a82b3e" d="M34 58c-43-27-12-44 0-25 14-20 45 0 0 25Z" />
              </g>
            )}
            {person.event.kind === 'cookie' && (
              <g className="pass-cookie" transform="translate(18 26)">
                {/* The SVG transform above places the still and printed gift clear of the saucer. */}
                <g transform="translate(52 198) scale(.94)">
                  <path
                    fill="#edaa53"
                    strokeWidth="3.1"
                    d="M2-20C-11-22-21-12-20 1S-9 22 3 20Q21 17 20-2Q11 0 10-9Q-1-9 2-20Z"
                  />
                  <path d="M-15-2Q-14-9-7-13M-3-15h.5" stroke="#ffe3ac" strokeWidth="2.8" />
                  <path d="M-6-6l2-2M-11 3l1 2M2 0l2 1M-1 12l3-1M11 7h.5" strokeWidth="5.2" />
                </g>
              </g>
            )}
          </g>
        )}
      </g>
    </g>
  );
}
export function TeaScene({ left, right, passes }: { left: Guest; right?: Guest; passes?: number }) {
  return (
    <svg
      className="tea-scene"
      viewBox="0 0 500 254"
      aria-hidden="true"
      stroke="#192942"
      strokeWidth="2.7"
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path
        d="M22 195q126-3 223-1t233-1M66 199l85-1m157 1 146 1M26 238q146 3 420-1"
        strokeWidth="1.4"
        opacity=".46"
      />
      {!right && (
        <g>
          <g transform="translate(392 192)" strokeWidth="2.5">
            <path
              d="M-46 0L-52-68Q-53-86-38-90Q-1-102 38-90Q53-86 52-68L46 0H37L42-68Q42-77 34-79Q-1-89-34-79Q-43-77-42-68L-37 0Z"
              fill="#c58450"
            />
            <path d="M-28-81L-24-3H-17L-19-83M-5-84L-4-3H4L5-84M19-83L17-3H24L28-81" fill="#e0ac68" />
            <path d="M-51-72Q0-89 51-72L50-57Q0-73-50-57Z" fill="#eed4a4" />
            <path
              d="M-46-67Q-9-78 36-69M-34-64L-19-67M-46-53L-42-7M46-48L43-19M-22-57L-21-32M2-57L2-24M29-89L8-92"
              strokeWidth="1.4"
            />
            <path d="M-50-10Q-1-21 50-10L51 1Q1-4-51 1Z" fill="#b87345" />
            <path d="M-43-6Q-1-13 44-6" stroke="#f8dbad" strokeWidth="2.4" />
          </g>
          <g transform="translate(265 120) scale(.69)">
            <Brush strokes={cup} scarf={left.scarf} />
          </g>
        </g>
      )}
      <Seat person={left} right={false} />
      {right && <Seat person={right} right />}
      {passes !== undefined && (
        <g key={passes} transform={passes % 2 ? 'translate(395 216)' : 'translate(105 216)'}>
          <g className={passes === 0 ? '' : passes % 2 ? 'roll-right' : 'roll-left'}>
            <circle r="20" fill="#c94b54" />
            <path
              d="M-18-6q16 1 26 23M-14-13Q5-9 14 13M-11 15q3-9 8-10M2-6l13-7M9 0l9-6M-18 4q6-1 9-5"
              stroke="#fdf7e9"
              strokeWidth="2"
            />
          </g>
        </g>
      )}
    </svg>
  );
}
