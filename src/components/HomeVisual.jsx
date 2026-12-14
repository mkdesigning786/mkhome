// Stylised smart-home illustration. Window glow reflects the live share of online devices (0..1).
export default function HomeVisual({ ratio = 0 }) {
  const lit = (i) => ratio > 0 && i / 4 < Math.max(ratio, 0.26);
  return (
    <svg className="mk-house" viewBox="0 0 320 220" role="img" aria-label="Smart home with a double front door and potted plants">
      <defs>
        <linearGradient id="hv-wall" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#14305f" /><stop offset="1" stopColor="#0b1a3a" /></linearGradient>
        <linearGradient id="hv-roof" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#1677ff" /><stop offset="1" stopColor="#8b5cff" /></linearGradient>
        <linearGradient id="hv-win" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#7df0ff" /><stop offset="1" stopColor="#00a6d6" /></linearGradient>
        <linearGradient id="hv-door" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#34547f" /><stop offset="1" stopColor="#142747" /></linearGradient>
        <linearGradient id="hv-pot" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#ffbd82" /><stop offset="1" stopColor="#b85f55" /></linearGradient>
        <radialGradient id="hv-glow" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stopColor="#00d5ff" stopOpacity="0.35" /><stop offset="1" stopColor="#00d5ff" stopOpacity="0" /></radialGradient>
      </defs>
      <ellipse cx="160" cy="196" rx="130" ry="14" fill="url(#hv-glow)" />
      <rect x="62" y="96" width="196" height="98" rx="8" fill="url(#hv-wall)" stroke="rgba(0,213,255,.35)" />
      <path d="M44 100 L160 22 L276 100 Z" fill="url(#hv-roof)" opacity="0.95" />
      <path d="M44 100 L160 22 L276 100" fill="none" stroke="#7df0ff" strokeOpacity="0.5" strokeWidth="1.5" />
      <circle cx="160" cy="68" r="9" fill="#050b18" stroke="#7df0ff" strokeWidth="1.5" />
      <path d="M155 68h10M160 63v10" stroke="#7df0ff" strokeWidth="1.5" strokeLinecap="round" />
      {[84, 126, 188, 230].map((x, i) => (
        <rect key={x} x={x} y={118} width="26" height="30" rx="5" fill={lit(i) ? 'url(#hv-win)' : '#0a1735'} stroke="rgba(0,213,255,.4)" opacity={lit(i) ? 1 : 0.8} />
      ))}
      <g>
        <path d="M138 194h44l8 8h-60z" fill="#1b3154" stroke="rgba(125,240,255,.45)" />
        <rect x="140" y="146" width="40" height="49" rx="5" fill="#071228" stroke="rgba(139,92,255,.7)" strokeWidth="2" />
        <rect x="144" y="150" width="15" height="41" rx="3" fill="url(#hv-door)" stroke="rgba(125,240,255,.45)" />
        <rect x="161" y="150" width="15" height="41" rx="3" fill="url(#hv-door)" stroke="rgba(125,240,255,.45)" />
        <path d="M147 155h9v11h-9zM164 155h9v11h-9zM147 170h9v16h-9zM164 170h9v16h-9z" fill="none" stroke="rgba(125,240,255,.2)" />
        <circle cx="157" cy="173" r="1.5" fill="#00d5ff" />
        <circle cx="163" cy="173" r="1.5" fill="#00d5ff" />
      </g>
      <g aria-hidden="true">
        <g>
          <path d="M54 181c-10-12-10-21-3-25 7 6 8 14 3 25M55 180c-3-16 1-25 10-26 3 10-1 19-10 26M54 180c-13-7-16-15-11-21 9 3 13 10 11 21" fill="#38c993" stroke="#8df3c2" strokeOpacity=".45" />
          <path d="M43 179h24l-3 19H46z" fill="url(#hv-pot)" stroke="#ffd0a5" strokeOpacity=".65" />
          <ellipse cx="55" cy="179" rx="13" ry="3" fill="#f0a36e" />
        </g>
        <g>
          <path d="M265 181c-10-12-10-21-3-25 7 6 8 14 3 25M266 180c-3-16 1-25 10-26 3 10-1 19-10 26M265 180c-13-7-16-15-11-21 9 3 13 10 11 21" fill="#38c993" stroke="#8df3c2" strokeOpacity=".45" />
          <path d="M254 179h24l-3 19h-18z" fill="url(#hv-pot)" stroke="#ffd0a5" strokeOpacity=".65" />
          <ellipse cx="266" cy="179" rx="13" ry="3" fill="#f0a36e" />
        </g>
      </g>
      <g stroke="#00d5ff" strokeOpacity="0.55" fill="none" strokeLinecap="round">
        <path d="M222 54a22 22 0 0 1 22 22" /><path d="M222 42a34 34 0 0 1 34 34" /><circle cx="222" cy="76" r="3" fill="#00d5ff" stroke="none" />
      </g>
    </svg>
  );
}
