import { useState } from 'react';

export const LOGO_URL = 'https://mkdesigning.in/logo-DTKZ4zfC.png';

// MKHomeServes brand mark: official logo, with an inline SVG fallback if the image cannot load.
export default function Logo({ size = 42, showText = true, subtitle = 'Smart Home • Smart Life' }) {
  const [broken, setBroken] = useState(false);
  return (
    <div className="mk-logo">
      {broken ? (
        <svg width={size} height={size} viewBox="0 0 48 48" role="img" aria-label="MKHomeServes">
          <defs>
            <linearGradient id="mkg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#00d5ff" />
              <stop offset="0.55" stopColor="#1677ff" />
              <stop offset="1" stopColor="#8b5cff" />
            </linearGradient>
          </defs>
          <rect x="2" y="2" width="44" height="44" rx="12" fill="#0b1530" stroke="url(#mkg)" strokeWidth="2" />
          <path d="M11 34V14l8 11 8-11v20M31 14v20M31 25l8-11M31 25l8 9" fill="none" stroke="url(#mkg)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      ) : (
        <img className="mk-logo-img" src={LOGO_URL} width={size} height={size} alt="MK Designing logo" onError={() => setBroken(true)} />
      )}
      {showText && (
        <div className="mk-logo-text">
          <strong>MKHomeServes</strong>
          <span>{subtitle}</span>
        </div>
      )}
    </div>
  );
}
