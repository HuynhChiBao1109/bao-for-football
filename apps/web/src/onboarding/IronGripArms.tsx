import type { CSSProperties } from 'react';
import { GRIP_BOX, gripImpactPoint } from './onboardingTimeline';

/*
 * logic.md 1.9 OB4: the Iron Grip of the opening, drawn over the away goal.
 * Two giant glowing arms grow from the keeper's shoulders and spread their
 * hands across the whole goal mouth ("up"); the Thunder Shot cracks them, they
 * burst into shards with a flash and a shock ring ("shatter").
 *
 * Drawn for the portrait pitch (goal at the top, x across) in a box GRIP_BOX
 * wide and GRIP_BOX.width / 2.5 deep; the landscape pitch turns it (CSS).
 * View box -125 -50 250 100: 250 units = GRIP_BOX.width pitch units across.
 */

export type GripPhase = 'up' | 'shatter';

const VIEW_WIDTH = 250;
const VIEW_DEPTH = 100;
const GRIP_DEPTH = GRIP_BOX.width / 2.5;

/** Pitch point → view-box point. */
function toView(point: { x: number; y: number }) {
  return {
    x: ((point.x - GRIP_BOX.x) / GRIP_BOX.width) * VIEW_WIDTH,
    y: ((point.y - GRIP_BOX.y) / ((GRIP_DEPTH * 100) / 160)) * VIEW_DEPTH,
  };
}

/** Deterministic noise in [-1, 1]. */
function noise(seed: number) {
  const value = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return (value - Math.floor(value)) * 2 - 1;
}

/* One arm (the keeper's left, on the right of the drawing); the other is its mirror. */
const ARM_PATH = 'M7,25 C18,22 26,17 32,12 S46,0 52,-8';
const PALM = { x: 58, y: -15, rx: 14, ry: 11, rotate: -38 };
const FINGERS = [
  { from: [48, -12], to: [38, -26] },
  { from: [52, -22], to: [46, -42] },
  { from: [58, -24], to: [60, -46] },
  { from: [64, -22], to: [74, -42] },
  { from: [68, -16], to: [84, -30] },
] as const;

/** Points along both arms and hands where shards come from. */
const SHARD_SPOTS = [
  [10, 24],
  [20, 19],
  [30, 13],
  [40, 4],
  [50, -6],
  [56, -14],
  [64, -12],
  [44, -32],
  [60, -36],
  [74, -34],
  [40, -20],
  [70, -22],
].flatMap(([x, y]) => [
  [x, y],
  [-x, y],
]);

const IMPACT = toView(gripImpactPoint());

const SHARDS = SHARD_SPOTS.map(([x, y], index) => {
  const size = 4 + Math.abs(noise(index + 1)) * 5;
  const turn = noise(index + 40) * Math.PI;
  const points = [0, 1, 2]
    .map((corner) => {
      const angle = turn + (corner * 2 * Math.PI) / 3 + noise(index * 3 + corner) * 0.5;
      const reach = size * (0.7 + Math.abs(noise(index * 7 + corner)) * 0.5);
      return `${(x + Math.cos(angle) * reach).toFixed(1)},${(y + Math.sin(angle) * reach).toFixed(1)}`;
    })
    .join(' ');
  const away = { x: x - IMPACT.x, y: y - IMPACT.y };
  const length = Math.hypot(away.x, away.y) || 1;
  const push = 34 + Math.abs(noise(index + 90)) * 46;
  return {
    points,
    style: {
      '--dx': `${((away.x / length) * push).toFixed(1)}px`,
      '--dy': `${((away.y / length) * push).toFixed(1)}px`,
      '--rot': `${Math.round(noise(index + 120) * 260)}deg`,
      '--delay': `${Math.round(Math.abs(noise(index + 150)) * 70)}ms`,
    } as CSSProperties,
  };
});

/** Jagged cracks from the impact out along both arms. */
const CRACKS = [
  [IMPACT.x, IMPACT.y, 30, 12, 46, -2, 58, -15, 62, -34],
  [IMPACT.x, IMPACT.y, -6, 22, -24, 18, -40, 6, -56, -12, -60, -38],
  [IMPACT.x, IMPACT.y, 22, 30, 34, 22],
  [IMPACT.x, IMPACT.y, 2, 8, -10, -2],
  [58, -15, 76, -26],
  [-56, -12, -74, -30],
].map((values) => {
  const points: string[] = [];
  for (let index = 0; index < values.length; index += 2) {
    const jitter = index === 0 ? 0 : noise(values[index] + index) * 3;
    points.push(`${(values[index] + jitter).toFixed(1)},${(values[index + 1] - jitter).toFixed(1)}`);
  }
  return points.join(' ');
});

function Arm() {
  return (
    <>
      <path className="onb-grip__glow" d={ARM_PATH} />
      <ellipse
        className="onb-grip__glow"
        cx={PALM.x}
        cy={PALM.y}
        rx={PALM.rx}
        ry={PALM.ry}
        transform={`rotate(${PALM.rotate} ${PALM.x} ${PALM.y})`}
      />
      {FINGERS.map((finger) => (
        <line
          key={`glow-${finger.to.join()}`}
          className="onb-grip__glow onb-grip__glow--finger"
          x1={finger.from[0]}
          y1={finger.from[1]}
          x2={finger.to[0]}
          y2={finger.to[1]}
        />
      ))}
      <path className="onb-grip__limb" d={ARM_PATH} />
      <ellipse
        className="onb-grip__palm"
        cx={PALM.x}
        cy={PALM.y}
        rx={PALM.rx}
        ry={PALM.ry}
        transform={`rotate(${PALM.rotate} ${PALM.x} ${PALM.y})`}
      />
      {FINGERS.map((finger) => (
        <line
          key={finger.to.join()}
          className="onb-grip__limb onb-grip__limb--finger"
          x1={finger.from[0]}
          y1={finger.from[1]}
          x2={finger.to[0]}
          y2={finger.to[1]}
        />
      ))}
      <path className="onb-grip__core" d={ARM_PATH} />
    </>
  );
}

/** Position on the pitch, in the same CSS variables as the match tokens (MatchView toPitchPosition). */
const ANCHOR_STYLE = {
  '--pitch-lateral': GRIP_BOX.x,
  '--pitch-length': GRIP_BOX.y,
  '--landscape-x-pos': `${GRIP_BOX.y}cqw`,
  '--landscape-y-pos': `${GRIP_BOX.x}cqh`,
  '--portrait-x-pos': `${GRIP_BOX.x}cqw`,
  '--portrait-y-pos': `${GRIP_BOX.y}cqh`,
  '--grip-width': GRIP_BOX.width,
} as CSSProperties;

export function IronGripArms({ phase }: { phase: GripPhase }) {
  return (
    <div className="skill-anchor onb-grip" data-phase={phase} style={ANCHOR_STYLE} aria-hidden="true">
      <svg
        className="onb-grip__svg"
        viewBox={`${-VIEW_WIDTH / 2} ${-VIEW_DEPTH / 2} ${VIEW_WIDTH} ${VIEW_DEPTH}`}
        preserveAspectRatio="xMidYMid meet"
      >
        <g className="onb-grip__arms">
          <Arm />
          <g transform="scale(-1 1)">
            <Arm />
          </g>
        </g>
        {phase === 'shatter' ? (
          <>
            <g className="onb-grip__cracks">
              {CRACKS.map((points) => (
                <polyline key={points} points={points} />
              ))}
            </g>
            <circle className="onb-grip__flash" cx={IMPACT.x} cy={IMPACT.y} r="46" />
            <circle className="onb-grip__ring" cx={IMPACT.x} cy={IMPACT.y} r="40" />
            <g className="onb-grip__shards">
              {SHARDS.map((shard) => (
                <polygon key={shard.points} points={shard.points} style={shard.style} />
              ))}
            </g>
          </>
        ) : null}
      </svg>
    </div>
  );
}
