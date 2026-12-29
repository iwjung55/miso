/** The same little neighbourhood appears at home and behind the cats. */
export function Rooftops({ night = false }: { night?: boolean }) {
  return (
    <svg className="ridge" viewBox="0 0 800 190" preserveAspectRatio="none" aria-hidden="true">
      <path fill="var(--far)" d="M0 117Q91 77 142 105T330 89T507 60T700 74T800 32V190H0Z" />
      <path
        fill="var(--near)"
        d="M0 98h36v22h50v12h58v-16h30V98h18v18h80V88h50V68h42v17h45V51h20V32h7v19h16v40h41V55h38V35h23v18h75V17h56v68h43V46h40V24h32V190H0Z"
      />
      <g fill="var(--front)">
        {[-15, 67, 151, 235, 319, 403, 487, 571, 655, 739].map((x, i) => (
          <g key={x} transform={'translate(' + x + ' ' + (i % 3 === 0 ? 102 : i % 3 === 1 ? 123 : 112) + ')'}>
            <path d="M0 24 42 0l44 24h-6v70H5V24Z" />
            <path d="M57 12V1h11v18Z" />
            <path
              d="M16 34h12v15H16zm36 0h12v15H52zm0 24h12v16H52z"
              fill={night && i % 3 !== 2 ? '#ffe8ae' : 'var(--near)'}
            />
          </g>
        ))}
      </g>
      <path d="M0 179h800v11H0z" fill="var(--front)" />
      <g stroke="var(--front)" strokeWidth="3" fill="none" strokeLinecap="round">
        <path d="M266 58q10-2 14 5 3-8 12-8m7-15q9-2 12 4 3-7 11-7" />
      </g>
    </svg>
  );
}
