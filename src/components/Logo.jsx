// MK Designing brand mark (inline SVG, no external assets).
export default function Logo({ size = 40, showText = true }) {
  return (
    <div className="mk-logo">
      <svg width={size} height={size} viewBox="0 0 48 48" role="img" aria-label="MK Designing">
        <defs>
          <linearGradient id="mkg" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#22d3ee" />
            <stop offset="0.55" stopColor="#3b82f6" />
            <stop offset="1" stopColor="#a855f7" />
          </linearGradient>
        </defs>
        <rect x="2" y="2" width="44" height="44" rx="12" fill="#0b1530" stroke="url(#mkg)" strokeWidth="2" />
        <path
          d="M11 34V14l8 11 8-11v20M31 14v20M31 25l8-11M31 25l8 9"
          fill="none"
          stroke="url(#mkg)"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      {showText && (
        <div className="mk-logo-text">
          <strong>MK Designing</strong>
          <span>Home Service</span>
        </div>
      )}
    </div>
  );
}
