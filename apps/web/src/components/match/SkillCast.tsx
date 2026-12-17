import type { CSSProperties } from 'react';
import { EPlayerSkill } from '../../enums/skill';
import type { BallTrail, SkillCast } from '../../hooks/useMatchMotion';

/*
 * Presentation of a skill on the pitch, in two beats (see useMatchMotion):
 * - charge: the pitch freezes under a dark veil, the player powers up
 *   (aura around body and ball), Eagle Eye drops a scope on the landing spot;
 * - release: the veil lifts, play resumes, the ball carries the skill's stream.
 * Everything here is aria-hidden decoration; the skill name is announced by
 * the existing skill overlay.
 */

type Point = { x: number; y: number };

/** Deterministic noise in [-1, 1], so a seed always draws the same jags. */
function noise(seed: number, index: number) {
  const value = Math.sin(seed * 12.9898 + index * 78.233) * 43758.5453;
  return (value - Math.floor(value)) * 2 - 1;
}

/** A jagged bolt from radius `inner` to `outer` along `angle` (degrees). */
function radialBolt(angle: number, inner: number, outer: number, seed: number) {
  const radians = (angle * Math.PI) / 180;
  const along = { x: Math.cos(radians), y: Math.sin(radians) };
  const across = { x: -along.y, y: along.x };
  const steps = 5;
  const points: string[] = [];
  for (let index = 0; index <= steps; index += 1) {
    const distance = inner + ((outer - inner) * index) / steps;
    const offset = index === 0 || index === steps ? 0 : noise(seed, index) * 6;
    points.push(
      `${(along.x * distance + across.x * offset).toFixed(1)},${(along.y * distance + across.y * offset).toFixed(1)}`,
    );
  }
  return points.join(' ');
}

const THUNDER_BOLTS = [-100, -28, 38, 118, 196].map((angle, index) =>
  radialBolt(angle, 16, 47, index + 1),
);
const LIGHTNING_BOLTS = [-140, -40, 60, 150].map((angle, index) =>
  radialBolt(angle, 14, 34, index + 11),
);

function hexagon(radius: number) {
  return Array.from({ length: 6 }, (_, index) => {
    const angle = ((60 * index - 90) * Math.PI) / 180;
    return `${(Math.cos(angle) * radius).toFixed(1)},${(Math.sin(angle) * radius).toFixed(1)}`;
  }).join(' ');
}

const TANK_SHIELD = hexagon(30);

function AuraGraphic({ skill }: { skill: number }) {
  if (skill === EPlayerSkill.SHOOT_THUNDER) {
    return (
      <>
        <circle className="skill-aura__glow" r="34" />
        <circle className="skill-aura__ring" r="22" />
        {THUNDER_BOLTS.map((points, index) => (
          <g className="skill-aura__bolt" key={points} style={{ '--bolt-index': index } as CSSProperties}>
            <polyline className="skill-aura__bolt-outer" points={points} />
            <polyline className="skill-aura__bolt-core" points={points} />
          </g>
        ))}
      </>
    );
  }

  if (skill === EPlayerSkill.KAISER_SHOT) {
    return (
      <>
        <circle className="skill-aura__glow" r="32" />
        {[0, 1, 2].map((index) => (
          <circle
            className="skill-aura__converge"
            key={index}
            r="26"
            style={{ '--ring-index': index } as CSSProperties}
          />
        ))}
        <circle className="skill-aura__swirl" r="18" />
      </>
    );
  }

  if (skill === EPlayerSkill.DRIBBLE_MAGIC) {
    return (
      <>
        <circle className="skill-aura__orbit" r="24" />
        {[0, 1, 2].map((index) => (
          <g className="skill-aura__spark-arm" key={index} style={{ '--spark-index': index } as CSSProperties}>
            <path className="skill-aura__spark" d="M0,-31 L2,-27 L6,-25 L2,-23 L0,-19 L-2,-23 L-6,-25 L-2,-27 Z" />
          </g>
        ))}
      </>
    );
  }

  if (skill === EPlayerSkill.LIGHTNING_DRIBBLE) {
    return (
      <>
        <circle className="skill-aura__ring" r="18" />
        {LIGHTNING_BOLTS.map((points, index) => (
          <g className="skill-aura__bolt" key={points} style={{ '--bolt-index': index } as CSSProperties}>
            <polyline className="skill-aura__bolt-outer" points={points} />
            <polyline className="skill-aura__bolt-core" points={points} />
          </g>
        ))}
      </>
    );
  }

  if (skill === EPlayerSkill.TANK_TACKLE) {
    return (
      <>
        <circle className="skill-aura__glow" r="30" />
        <polygon className="skill-aura__shield" points={TANK_SHIELD} />
        <path className="skill-aura__cracks" d="M-12,20 L-22,34 L-20,42 M10,22 L18,30 L30,33 M-24,4 L-38,8 M24,-2 L40,-6" />
      </>
    );
  }

  if (skill === EPlayerSkill.IRON_GRIP) {
    // logic.md 8.5 IG6: the keeper's hands become a wall.
    return (
      <>
        <circle className="skill-aura__glow" r="32" />
        <polygon className="skill-aura__shield" points={TANK_SHIELD} />
        <circle className="skill-aura__ring" r="20" />
      </>
    );
  }

  if (skill === EPlayerSkill.ARC_CROSS || skill === EPlayerSkill.CRESCENT_SHOT) {
    // AC5 / TV4: a bending arc wrapped round the player.
    return (
      <>
        <circle className="skill-aura__glow" r="30" />
        <path
          className="skill-aura__swirl"
          d={skill === EPlayerSkill.CRESCENT_SHOT ? 'M-26,18 C-10,30 30,10 14,-26' : 'M-28,20 C-24,-20 18,-30 28,-8'}
          fill="none"
        />
        <circle className="skill-aura__ring" r="16" />
      </>
    );
  }

  // Eagle Eye: a short focus glint on the passer; the scope marks the target.
  return (
    <>
      <circle className="skill-aura__focus" r="22" />
      <circle className="skill-aura__ring" r="15" />
    </>
  );
}

function SkillAura({
  skill,
  chargeMs,
  style,
}: {
  skill: number;
  chargeMs: number;
  style: CSSProperties;
}) {
  return (
    <div
      className="skill-anchor skill-aura"
      data-skill={skill}
      style={{ ...style, '--charge-ms': `${chargeMs}ms` } as CSSProperties}
      aria-hidden="true"
    >
      <svg viewBox="-50 -50 100 100" className="skill-aura__svg" focusable="false">
        <AuraGraphic skill={skill} />
      </svg>
    </div>
  );
}

/** Eagle Eye's scope over the spot where the ball will come down. */
function SkillReticle({
  phase,
  chargeMs,
  style,
}: {
  phase: SkillCast['phase'];
  chargeMs: number;
  style: CSSProperties;
}) {
  return (
    <div
      className="skill-anchor skill-reticle"
      data-phase={phase}
      style={{ ...style, '--charge-ms': `${chargeMs}ms` } as CSSProperties}
      aria-hidden="true"
    >
      <svg viewBox="-50 -50 100 100" className="skill-reticle__svg" focusable="false">
        <g className="skill-reticle__outer">
          <circle r="44" className="skill-reticle__dial" />
          <path d="M0,-48 V-38 M0,38 V48 M-48,0 H-38 M38,0 H48" className="skill-reticle__ticks" />
        </g>
        <g className="skill-reticle__inner">
          <circle r="26" className="skill-reticle__lens" />
          <path d="M0,-22 V-7 M0,7 V22 M-22,0 H-7 M7,0 H22" className="skill-reticle__cross" />
          <circle r="2.4" className="skill-reticle__dot" />
        </g>
      </svg>
    </div>
  );
}

/** Splits each step of the trail and kinks the middle, like a bolt. */
function jaggedPoints(points: Point[], seed: number, amplitude: number) {
  if (amplitude <= 0 || points.length < 2) return points;
  const result: Point[] = [points[0]];
  for (let index = 1; index < points.length; index += 1) {
    const from = points[index - 1];
    const to = points[index];
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const length = Math.hypot(dx, dy) || 1;
    const kick = noise(seed, index) * amplitude;
    result.push({
      x: from.x + dx / 2 + (-dy / length) * kick,
      y: from.y + dy / 2 + (dx / length) * kick,
    });
    result.push(to);
  }
  return result;
}

function TrailStrokes({ points }: { points: Point[] }) {
  const segments = points.slice(1).map((point, index) => ({
    from: points[index],
    to: point,
    // 0 at the tail, 1 at the ball.
    weight: (index + 1) / (points.length - 1),
  }));

  return (
    <>
      {segments.map(({ from, to, weight }, index) => (
        <line
          key={`outer-${index}`}
          className="skill-trail__outer"
          x1={from.x}
          y1={from.y}
          x2={to.x}
          y2={to.y}
          style={{ '--trail-weight': weight.toFixed(3) } as CSSProperties}
        />
      ))}
      {segments.map(({ from, to, weight }, index) => (
        <line
          key={`core-${index}`}
          className="skill-trail__core"
          x1={from.x}
          y1={from.y}
          x2={to.x}
          y2={to.y}
          style={{ '--trail-weight': weight.toFixed(3) } as CSSProperties}
        />
      ))}
    </>
  );
}

/**
 * The stream behind a skill shot or Lightning Dribble. Points are in pitch
 * percent; the pitch is drawn lengthways on wide screens and upright on
 * narrow ones, so both layouts are drawn and CSS shows the one in use.
 */
function SkillTrail({
  trail,
  skill,
  mirrorY,
}: {
  trail: BallTrail;
  skill: number;
  mirrorY: boolean;
}) {
  if (trail.points.length < 2) return null;

  const amplitude =
    skill === EPlayerSkill.SHOOT_THUNDER ? 1.6 : skill === EPlayerSkill.LIGHTNING_DRIBBLE ? 1 : 0;
  const onPitch = trail.points.map((point) => ({
    lateral: point.x,
    length: mirrorY ? 100 - point.y : point.y,
  }));
  const landscape = jaggedPoints(
    onPitch.map((point) => ({ x: point.length, y: point.lateral })),
    trail.seed,
    amplitude,
  );
  const portrait = jaggedPoints(
    onPitch.map((point) => ({ x: point.lateral, y: point.length })),
    trail.seed,
    amplitude,
  );

  return (
    <svg
      className="skill-trail"
      data-skill={skill}
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      aria-hidden="true"
      focusable="false"
    >
      <g className="skill-trail__landscape">
        <TrailStrokes points={landscape} />
      </g>
      <g className="skill-trail__portrait">
        <TrailStrokes points={portrait} />
      </g>
    </svg>
  );
}

export function SkillCastLayer({
  cast,
  trail,
  actorStyle,
  targetStyle,
  mirrorY,
}: {
  cast: SkillCast | null;
  trail: BallTrail | null;
  actorStyle: CSSProperties | null;
  targetStyle: CSSProperties | null;
  mirrorY: boolean;
}) {
  if (!cast) return null;

  return (
    <>
      <div
        className="skill-freeze"
        data-skill={cast.skill}
        data-phase={cast.phase}
        aria-hidden="true"
      />
      {trail && cast.phase === 'release' ? (
        <SkillTrail trail={trail} skill={cast.skill} mirrorY={mirrorY} />
      ) : null}
      {cast.phase === 'charge' && actorStyle ? (
        <SkillAura skill={cast.skill} chargeMs={cast.chargeMs} style={actorStyle} />
      ) : null}
      {cast.skill === EPlayerSkill.EAGLE_EYE && targetStyle ? (
        <SkillReticle phase={cast.phase} chargeMs={cast.chargeMs} style={targetStyle} />
      ) : null}
    </>
  );
}
