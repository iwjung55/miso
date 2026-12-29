import type { Scarf } from '../lib/miso';
import { Brush, InkCat } from './Ink';
import { cup } from '../lib/garden';
export function StoryArt({
  scene = 2,
  scarf = 'Poppy',
  label,
  className,
}: {
  scene?: number;
  scarf?: Scarf;
  label?: string;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 480 354"
      className={className}
      data-scarf={scarf}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={!label}
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {scene === 0 ? (
        <>
          <path
            d="M29 318Q148 315 450 318M63 323L166 323M304 324L404 322"
            stroke="#344558"
            strokeWidth="1.3"
          />
          <InkCat pose="waving" x={13} y={-1} size={348} scarf={scarf} />
          <g transform="translate(306 196) scale(1.12)">
            <Brush strokes={cup} scarf={scarf} />
          </g>
          <path
            d="M374 201C350 182 391 167 369 146M389 198Q377 187 394 169"
            stroke="#535f6d"
            strokeWidth="2"
          />
        </>
      ) : scene === 1 ? (
        <>
          <path
            d="M329 33C297 78 346 117 382 91A44 44 0 1 1 329 33M125 66L130 84L145 89L130 93L125 110L121 93L105 89L120 85Z"
            fill="#192942"
          />
          <path
            d="M80 121L87 135L98 140L86 144L81 158L77 144L64 140L77 135ZM233 19L237 30L249 35L237 39L233 51L230 39L219 35L230 30Z"
            fill="#b32d3c"
          />
          <path
            d="M62 278Q37 294 56 318Q244 353 425 315Q442 298 417 276Q221 248 62 278Z"
            fill="#eee5d5"
            stroke="#192942"
            strokeWidth="2.5"
          />
          <path
            d="M55 289Q180 321 423 284M56 298Q180 332 427 294M55 309Q187 342 426 305"
            stroke="#b32d3c"
            strokeWidth="2.5"
          />
          <InkCat pose="curled" x={77} y={-48} size={372} scarf={scarf} />
        </>
      ) : (
        <>
          <path d="M20 299Q166 297 459 300M57 304L165 304M340 304H441" stroke="#192942" strokeWidth="1.3" />
          <InkCat pose="purring" x={1} y={77} size={241} scarf={scarf} target={{ x: 260, y: 112 }} />
          <g transform="translate(480 0) scale(-1 1)">
            <InkCat
              pose="sitting"
              x={1}
              y={77}
              size={241}
              scarf={scarf === 'Blueberry' ? 'Honey' : 'Blueberry'}
              target={{ x: 260, y: 112 }}
              offset={3}
            />
          </g>
          <path d="M240 99C167 51 223 13 240 51C260 16 310 52 240 99Z" fill="#af293c" />
          <g transform="translate(184 222) scale(.95)">
            <Brush strokes={cup} scarf={scarf} />
          </g>
        </>
      )}
    </svg>
  );
}
