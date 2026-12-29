/** Pictorial seal. The cat is cut out of the red block, like a maker's mark. */
export function Seal() {
  return (
    <svg className="demi-seal" viewBox="0 0 32 32" width="24" height="24" aria-hidden="true">
      <path
        fill="#ae322a"
        fillRule="evenodd"
        d="M3 1 28 .8Q31 1 31 4l.1 12-.4 13q-.2 2-3 2L3 30.8Q1 31 1 28L.8 4Q1 1 3 1ZM4 3 3 4l.1 24 25 .3.5-25Z"
      />
      <path fill="#ae322a" d="m4 4.3 23.4.1L27 27 4.2 26.8Z" />
      <g stroke="#fff9e9" fill="none" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
        <path d="M7.8 17 8 8l4.7 4a10 10 0 0 1 6.5-.4L24 7.7 24 17c1.4 8-16.7 9-16.2 0Z" />
        <path d="m11 16 1.5.5M21 16l-1.5.5M15 19h1.7M6 19l3 .3M23 19l3-.5" />
      </g>
    </svg>
  );
}

const etchings = {
  today: (
    <>
      <path d="M4.4 11 4.2 3l6 4.3q3.6-1 7.2-.1l6.3-4.4-.2 8.2C32 27-4 28 4.4 11Z" />
      <path d="M9 14v1m10-1v1m-6 2h2l-1 1-1-1M1 16l5 1m-4 3 4-1m16-2 5-1m-5 3 4 1" />
    </>
  ),
  science: (
    <>
      <path d="M2 17h4.2C9 17 9 5 12 5s3 17 6 17 2-10 5-10h3" />
      <circle cx="12" cy="5" r="2" fill="var(--paper)" />
    </>
  ),
  patterns: (
    <>
      <path d="M4 23V14m6 9V6m7 17V11m7 12V3" strokeWidth="2.3" />
    </>
  ),
  friends: (
    <>
      <circle cx="10" cy="9" r="4.6" />
      <path d="M1.8 23a8 7.6 0 0 1 16.3 0M18 4.6a4.6 4.6 0 0 1 0 9M20 16.5q6 1 6 6.5" />
    </>
  ),
  bowl: (
    <>
      <path d="M3 12h22c-1 6-5 10-11 10S4 18 3 12ZM9 24h10M7 12q0-5 5-4c1-5 8-4 8 1 3 0 3 2 3 3" />
    </>
  ),
  yarn: (
    <>
      <circle cx="13" cy="13" r="9" />
      <path d="M7 7q1 7 12 12M10 5q3 7 11 11M4 11q4 5 11 10M15 10q2-2 4-2M6 16l2-2m.5 5 2.5-2.5M14 22c6 3 9-2 12 1" />
    </>
  ),
  teapot: (
    <>
      <path d="M5 14q-1-6 3-7h8q4 1 3 7c-.4 4.8-3.8 7.4-7 7.4S5.6 19 5 14ZM19 9c10-3 8 8 0 7M2 23q10 2 20 0M10 3l1 1M15 2l1 1" />
    </>
  ),
};
export function Etching({ name, size = 23 }: { name: keyof typeof etchings; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 28 28"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.65"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {etchings[name]}
    </svg>
  );
}

/** Small companion print to the hand-drawn espresso cup in the diary. */
export function MoonPrint() {
  return (
    <svg className="moon-print" width="46" height="46" viewBox="0 0 48 48" fill="none" aria-hidden="true">
      <g stroke="#193451" strokeWidth="1.1" strokeLinejoin="round" strokeLinecap="round">
        <path fill="#183756" d="M32 36Q22 42 13 35C.5 24 12 4 27 8c-11 5-10 22 5 28Z" />
        <path fill="#ffebc9" d="M26 8C13 10 15 34 34 34c-4 6-17 5-21-2C5 21 14 7 26 8Z" />
        <path
          stroke="#ac744d"
          strokeWidth=".65"
          d="m15 18 2-3m-3 6 2-3m-2 6 2-3m-1 6 1-3m0 5 1-3m0 5 1-3m1 5 1-3m1 4 1-2m1 3 1-2m1 3 1-2"
        />
        <path
          fill="#cd9c56"
          strokeWidth=".8"
          d="m34 8 1.1 4.7L39 14l-4 1-1.5 4.3-.8-4.3-4-1.3 4-1.1ZM27 19l.7 2.2L30 22l-2.3.6L27 25l-.6-2.3-2.2-.9 2.2-.6Z"
        />
        <path fill="#f9f4e8" d="M12 34H6c-2 0-2-2 0-2h4c-1-1 .4-3 3-2 2-3 6-1 7 1 4-2 6 2 3 3Z" />
        <path
          fill="#e0e8ed"
          d="M26 31h17c2 0 2-2 .3-2h-3c1-1-1-3-3-2-1-3-6-3-7 .3-3-1-5 1-3 2H26c-2 0-2 2 0 2Z"
        />
        <path strokeWidth=".65" d="M10 36h6m-1-4h6m10-3h3m-6 10h7m-22 0h10m-4 2h12" />
      </g>
    </svg>
  );
}
