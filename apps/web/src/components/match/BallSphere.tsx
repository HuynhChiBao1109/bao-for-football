import { memo } from 'react';

function pentagonPoints(cx: number, cy: number, radius: number, rotationDeg: number) {
  return Array.from({ length: 5 }, (_, index) => {
    const angle = ((rotationDeg + index * 72) * Math.PI) / 180;
    return `${(cx + Math.cos(angle) * radius).toFixed(2)},${(cy + Math.sin(angle) * radius).toFixed(2)}`;
  }).join(' ');
}

/** Classic black-and-white panels, drawn once: a centre pentagon and five cut by the rim. */
const BALL_CENTRE_PATCH = pentagonPoints(10, 10, 3.1, -90);
const BALL_EDGE_PATCHES = Array.from({ length: 5 }, (_, index) => {
  const angle = ((-54 + index * 72) * Math.PI) / 180;
  return pentagonPoints(10 + Math.cos(angle) * 8.7, 10 + Math.sin(angle) * 8.7, 3, 126 + index * 72);
});
const BALL_SEAMS = Array.from({ length: 5 }, (_, index) => {
  const angle = ((-90 + index * 72) * Math.PI) / 180;
  return {
    x1: 10 + Math.cos(angle) * 3.1,
    y1: 10 + Math.sin(angle) * 3.1,
    x2: 10 + Math.cos(angle) * 6.6,
    y2: 10 + Math.sin(angle) * 6.6,
  };
});

/** Unlit-side shading is fixed while the panels turn, which reads as a sphere. */
export const BallSphere = memo(function BallSphere() {
  return (
    <svg className="match-ball__sphere" viewBox="0 0 20 20" aria-hidden="true" focusable="false">
      <defs>
        <clipPath id="match-ball-clip">
          <circle cx="10" cy="10" r="9.6" />
        </clipPath>
        <radialGradient id="match-ball-shade" cx="34%" cy="30%" r="78%">
          <stop offset="0" stopColor="#fff" stopOpacity="0.85" />
          <stop offset="0.28" stopColor="#fff" stopOpacity="0" />
          <stop offset="0.72" stopColor="#000" stopOpacity="0.12" />
          <stop offset="1" stopColor="#000" stopOpacity="0.55" />
        </radialGradient>
      </defs>
      <circle cx="10" cy="10" r="9.6" fill="#f2f2ef" />
      <g clipPath="url(#match-ball-clip)">
        <g className="match-ball__patches">
          {BALL_SEAMS.map((seam, index) => (
            <line key={index} {...seam} stroke="#8e8a8a" strokeWidth="0.55" />
          ))}
          <polygon points={BALL_CENTRE_PATCH} fill="#141012" />
          {BALL_EDGE_PATCHES.map((points, index) => (
            <polygon key={index} points={points} fill="#141012" />
          ))}
        </g>
      </g>
      <circle cx="10" cy="10" r="9.6" fill="url(#match-ball-shade)" />
      <circle cx="10" cy="10" r="9.3" fill="none" stroke="#000" strokeOpacity="0.35" strokeWidth="0.6" />
    </svg>
  );
});

/** Ball markup shared by the live match and the training pitch (MatchView.css). */
export function BallParts() {
  return (
    <>
      <span className="match-ball__shadow" aria-hidden="true" />
      <span className="match-ball__fx" aria-hidden="true" />
      <span className="match-ball__body" aria-hidden="true">
        <BallSphere />
      </span>
    </>
  );
}
