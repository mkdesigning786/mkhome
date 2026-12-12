// Stylised smart-home illustration. Window glow reflects the live share of online devices (0..1).
export default function HomeVisual({ ratio = 0 }) {
  const lit = (i) => ratio > 0 && i / 4 < Math.max(ratio, 0.26);
  return (
    <svg className="mk-house" viewBox="0 0 320 220" role="img" aria-label="Smart home illustration">
      <defs>
        <linearGradient id="hv-wall" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#14305f" /><stop offset="1" stopColor="#0b1a3a" /></linearGradient>
        <linearGradient id="hv-roof" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#1677ff" /><stop offset="1" stopColor="#8b5cff" /></linearGradient>
        <linearGradient id="hv-win" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#7df0ff" /><stop offset="1" stopColor="#00a6d6" /></linearGradient>
        <radialGradient id="hv-glow" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stopColor="#00d5ff" stopOpacity="0.35" /><stop offset="1" stopColor="#00d5ff" stopOpacity="0" /></radialGradient>
      </defs>
      <ellipse cx="160" cy="196" rx="130" ry="14" fill="url(#hv-glow)" />
      <rect x="62" y="96" width="196" height="98" rx="8" fill="url(#hv-wall)" stroke="rgba(0,213,255,.35)" />
      <path d="M44 100 L160 22 L276 100 Z" fill="url(#hv-roof)" opacity="0.95" />
      <path d="M44 100 L160 22 L276 100" fill="none" stroke="#7df0ff" strokeOpacity="0.5" strokeWidth="1.5" />
      <circle cx="160" cy="68" r="9" fill="#050b18" stroke="#7df0ff" strokeWidth="1.5" />
      <path d="M155 68h10M160 63v10" stroke="#7df0ff" strokeWidth="1.5" strokeLinecap="round" />
      {[84, 126, 188, 230].map((x, i) => (
        <rect key={x} x={x - (i === 1 || i === 2 ? 0 : 0)} y={118} width="26" height="30" rx="5" fill={lit(i) ? 'url(#hv-win)' : '#0a1735'} stroke="rgba(0,213,255,.4)" opacity={lit(i) ? 1 : 0.8} />
      ))}
      <rect x="144" y="150" width="32" height="44" rx="6" fill="#071228" stroke="rgba(139,92,255,.6)" />
      <circle cx="170" cy="173" r="2.2" fill="#00d5ff" />
      <g stroke="#00d5ff" strokeOpacity="0.55" fill="none" strokeLinecap="round">
        <path d="M222 54a22 22 0 0 1 22 22" /><path d="M222 42a34 34 0 0 1 34 34" /><circle cx="222" cy="76" r="3" fill="#00d5ff" stroke="none" />
      </g>
    </svg>
  );
}
