import { memo, useEffect, useRef, type ReactNode } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import Svg, { Circle, G, Path, Polygon, Polyline } from 'react-native-svg';
import { EPlayerSkill } from '@/enums/skill';
import type { BallTrail, SkillCast } from '@/hooks/useMatchMotion';
import { color } from '@/theme';
import { clampPercent } from './matchEvents';
import { EASE_IN_OUT, EASE_OUT, NATIVE, turn, useLoop, useOnce } from './motion';
import { skillCastTone, type SkillTone } from './skills';

/*
 * Presentation of a skill on the pitch, in two beats (see useMatchMotion):
 * - charge: the pitch freezes under a dark veil, the player powers up (aura
 *   around body and ball), Eagle Eye drops a scope on the landing spot;
 * - release: the veil lifts, play resumes, the ball carries the skill's stream.
 * Decoration only; the skill's name is announced by the skill banner.
 */

type Point = { x: number; y: number };

const VIEW_BOX = '-50 -50 100 100';
const RETICLE_DROP = Easing.bezier(0.2, 0.8, 0.2, 1);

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

const THUNDER_BOLTS = [-100, -28, 38, 118, 196].map((angle, index) => radialBolt(angle, 16, 47, index + 1));
const LIGHTNING_BOLTS = [-140, -40, 60, 150].map((angle, index) => radialBolt(angle, 14, 34, index + 11));

function hexagon(radius: number) {
  return Array.from({ length: 6 }, (_, index) => {
    const angle = ((60 * index - 90) * Math.PI) / 180;
    return `${(Math.cos(angle) * radius).toFixed(1)},${(Math.sin(angle) * radius).toFixed(1)}`;
  }).join(' ');
}

const TANK_SHIELD = hexagon(30);
const SPARK = 'M0,-31 L2,-27 L6,-25 L2,-23 L0,-19 L-2,-23 L-6,-25 L-2,-27 Z';

function tintOf(tone: SkillTone) {
  return tone === 'white' ? color.white : color.cyan;
}

/** A drawing in the aura's own units (100 across, centred on the player). */
function Still({ size, children }: { size: number; children: ReactNode }) {
  return (
    <View style={styles.cover}>
      <Svg width={size} height={size} viewBox={VIEW_BOX}>
        {children}
      </Svg>
    </View>
  );
}

function Spin({ size, ms, reverse, children }: { size: number; ms: number; reverse?: boolean; children: ReactNode }) {
  const spin = useLoop(true, ms);
  return (
    <Animated.View style={[styles.cover, { transform: [{ rotate: turn(spin, reverse) }] }]}>
      <Svg width={size} height={size} viewBox={VIEW_BOX}>
        {children}
      </Svg>
    </Animated.View>
  );
}

/** Bolts crackle: on, nearly off, on again. */
function Flicker({ size, children }: { size: number; children: ReactNode }) {
  const beat = useLoop(true, 240);
  return (
    <Animated.View
      style={[
        styles.cover,
        { opacity: beat.interpolate({ inputRange: [0, 0.2, 0.35, 0.6, 0.75, 1], outputRange: [1, 0.2, 0.95, 0.35, 1, 1] }) },
      ]}
    >
      <Svg width={size} height={size} viewBox={VIEW_BOX}>
        {children}
      </Svg>
    </Animated.View>
  );
}

/** Swells and settles, like something holding power. */
function Swell({ size, from, to, children }: { size: number; from: number; to: number; children: ReactNode }) {
  const beat = useLoop(true, 300, { yoyo: true, easing: EASE_IN_OUT });
  return (
    <Animated.View
      style={[styles.cover, { transform: [{ scale: beat.interpolate({ inputRange: [0, 1], outputRange: [from, to] }) }] }]}
    >
      <Svg width={size} height={size} viewBox={VIEW_BOX}>
        {children}
      </Svg>
    </Animated.View>
  );
}

/** Arrives once: fades in while it settles from `from` times its size. */
function Arrive({ size, ms, from, children }: { size: number; ms: number; from: number; children: ReactNode }) {
  const run = useOnce(ms);
  return (
    <Animated.View
      style={[
        styles.cover,
        { opacity: run, transform: [{ scale: run.interpolate({ inputRange: [0, 1], outputRange: [from, 1] }) }] },
      ]}
    >
      <Svg width={size} height={size} viewBox={VIEW_BOX}>
        {children}
      </Svg>
    </Animated.View>
  );
}

/** Kaiser: a ring of power falls onto the player, again and again. */
function ConvergeRing({ size, ms, delay, tint }: { size: number; ms: number; delay: number; tint: string }) {
  const fall = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const run = Animated.sequence([
      Animated.delay(delay),
      Animated.loop(Animated.timing(fall, { toValue: 1, duration: ms, easing: Easing.in(Easing.quad), useNativeDriver: NATIVE })),
    ]);
    run.start();
    return () => run.stop();
  }, [delay, fall, ms]);

  const box = size * 0.52;
  return (
    <Animated.View
      style={[
        styles.part,
        {
          left: (size - box) / 2,
          top: (size - box) / 2,
          width: box,
          height: box,
          borderRadius: box / 2,
          borderWidth: 3,
          borderColor: tint,
          opacity: fall.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0, 1, 0] }),
          transform: [{ scale: fall.interpolate({ inputRange: [0, 1], outputRange: [2.2, 0.55] }) }],
        },
      ]}
    />
  );
}

function AuraGraphic({ skill, size, chargeMs, tone }: { skill: number; size: number; chargeMs: number; tone: SkillTone }) {
  /** Stroke widths are given in points; the drawing is 100 units across. */
  const pt = 100 / size;
  const cast = tintOf(tone);
  const glow = (radius: number) => <Circle r={radius} fill={cast} fillOpacity={0.28} />;
  const ring = (radius: number) => (
    <Spin size={size} ms={900}>
      <Circle r={radius} fill="none" stroke={cast} strokeWidth={1.5 * pt} strokeDasharray={[3 * pt, 5 * pt]} />
    </Spin>
  );

  if (skill === EPlayerSkill.SHOOT_THUNDER) {
    return (
      <>
        <Still size={size}>{glow(34)}</Still>
        {ring(22)}
        <Flicker size={size}>
          {THUNDER_BOLTS.map((points) => (
            <G key={points} fill="none" strokeLinecap="round" strokeLinejoin="round">
              <Polyline points={points} stroke={color.cyan} strokeWidth={4 * pt} />
              <Polyline points={points} stroke={color.white} strokeWidth={1.4 * pt} />
            </G>
          ))}
        </Flicker>
      </>
    );
  }

  if (skill === EPlayerSkill.KAISER_SHOT) {
    return (
      <>
        <Still size={size}>{glow(32)}</Still>
        {[0, 1, 2].map((index) => (
          <ConvergeRing
            key={index}
            size={size}
            ms={Math.max(200, chargeMs * 0.45)}
            delay={index * chargeMs * 0.15}
            tint={index === 1 ? color.white : color.cyan}
          />
        ))}
        <Spin size={size} ms={360}>
          <Circle r={18} fill="none" stroke={color.cyan} strokeWidth={3 * pt} strokeDasharray={[18, 10]} />
        </Spin>
      </>
    );
  }

  if (skill === EPlayerSkill.DRIBBLE_MAGIC) {
    return (
      <>
        <Spin size={size} ms={2400} reverse>
          <Circle r={24} fill="none" stroke={color.white} strokeWidth={1.5 * pt} strokeDasharray={[2 * pt, 6 * pt]} />
        </Spin>
        <Spin size={size} ms={900}>
          {[0, 1, 2].map((index) => (
            <Path key={index} d={SPARK} fill={color.white} transform={`rotate(${index * 120})`} />
          ))}
        </Spin>
      </>
    );
  }

  if (skill === EPlayerSkill.LIGHTNING_DRIBBLE) {
    return (
      <>
        {ring(18)}
        <Flicker size={size}>
          {LIGHTNING_BOLTS.map((points) => (
            <G key={points} fill="none" strokeLinecap="round" strokeLinejoin="round">
              <Polyline points={points} stroke={color.white} strokeOpacity={0.7} strokeWidth={3 * pt} />
              <Polyline points={points} stroke={color.cyan} strokeWidth={1.4 * pt} />
            </G>
          ))}
        </Flicker>
      </>
    );
  }

  if (skill === EPlayerSkill.TANK_TACKLE) {
    return (
      <>
        <Still size={size}>{glow(30)}</Still>
        <Swell size={size} from={0.94} to={1.08}>
          <Polygon
            points={TANK_SHIELD}
            fill={color.cyan}
            fillOpacity={0.16}
            stroke={color.cyan}
            strokeWidth={3 * pt}
            strokeLinejoin="round"
          />
        </Swell>
        {/* The ground cracks under the shield. */}
        <Arrive size={size} ms={Math.max(200, chargeMs * 0.8)} from={0.7}>
          <Path
            d="M-12,20 L-22,34 L-20,42 M10,22 L18,30 L30,33 M-24,4 L-38,8 M24,-2 L40,-6"
            fill="none"
            stroke={color.cyan}
            strokeWidth={2 * pt}
            strokeLinecap="round"
          />
        </Arrive>
      </>
    );
  }

  if (skill === EPlayerSkill.IRON_GRIP) {
    // logic.md 8.5 IG6: the keeper's hands become a wall.
    return (
      <>
        <Still size={size}>{glow(32)}</Still>
        <Swell size={size} from={0.94} to={1.08}>
          <Polygon
            points={TANK_SHIELD}
            fill={color.cyan}
            fillOpacity={0.16}
            stroke={color.cyan}
            strokeWidth={3 * pt}
            strokeLinejoin="round"
          />
        </Swell>
        {ring(20)}
      </>
    );
  }

  if (skill === EPlayerSkill.ARC_CROSS || skill === EPlayerSkill.CRESCENT_SHOT) {
    // AC5 / TV4: a bending arc wrapped round the player.
    return (
      <>
        <Still size={size}>{glow(30)}</Still>
        <Spin size={size} ms={360}>
          <Path
            d={skill === EPlayerSkill.CRESCENT_SHOT ? 'M-26,18 C-10,30 30,10 14,-26' : 'M-28,20 C-24,-20 18,-30 28,-8'}
            fill="none"
            stroke={color.cyan}
            strokeWidth={3 * pt}
            strokeLinecap="round"
          />
        </Spin>
        {ring(16)}
      </>
    );
  }

  // Eagle Eye: a short focus on the passer; the scope marks the target.
  return (
    <>
      <Arrive size={size} ms={Math.max(200, chargeMs * 0.6)} from={1.8}>
        <Circle r={22} fill="none" stroke={color.white} strokeWidth={2 * pt} />
      </Arrive>
      {ring(15)}
    </>
  );
}

/** The player powers up: the aura builds over the length of the charge. */
const SkillAura = memo(function SkillAura({ skill, chargeMs, size }: { skill: number; chargeMs: number; size: number }) {
  const tone = skillCastTone(skill);
  const build = useOnce(Math.max(200, chargeMs), { easing: Easing.bezier(0.3, 0, 0.6, 1) });
  const ripple = useOnce(520);
  const rippleBox = size * 0.56;

  return (
    <>
      {/* Time stops: one ripple leaves the player as the pitch freezes. */}
      <Animated.View
        style={[
          styles.part,
          {
            left: (size - rippleBox) / 2,
            top: (size - rippleBox) / 2,
            width: rippleBox,
            height: rippleBox,
            borderRadius: rippleBox / 2,
            borderWidth: 2,
            borderColor: tintOf(tone),
            opacity: ripple.interpolate({ inputRange: [0, 1], outputRange: [0.9, 0] }),
            transform: [{ scale: ripple.interpolate({ inputRange: [0, 1], outputRange: [0.6, 3.2] }) }],
          },
        ]}
      />
      <Animated.View
        style={[
          styles.cover,
          {
            opacity: build.interpolate({ inputRange: [0, 0.25, 1], outputRange: [0, 1, 1] }),
            transform: [
              { scale: build.interpolate({ inputRange: [0, 0.25, 0.85, 1], outputRange: [0.55, 0.9, 1.04, 1.18] }) },
            ],
          },
        ]}
      >
        <AuraGraphic skill={skill} size={size} chargeMs={chargeMs} tone={tone} />
      </Animated.View>
    </>
  );
});

/**
 * Eagle Eye's scope over the spot where the ball will come down: it drops in
 * and turns while the pitch is frozen, locks cyan, then stays until the ball lands.
 */
const SkillReticle = memo(function SkillReticle({
  locked,
  released,
  chargeMs,
  size,
}: {
  locked: boolean;
  released: boolean;
  chargeMs: number;
  size: number;
}) {
  const drop = useOnce(Math.max(200, chargeMs * 0.65), { easing: RETICLE_DROP });
  const hold = useLoop(released, 500, { yoyo: true, easing: EASE_IN_OUT });
  const pt = 100 / size;
  const sight = locked ? color.cyan : color.white;

  return (
    <Animated.View
      style={[
        styles.cover,
        {
          opacity: drop,
          transform: [
            { scale: drop.interpolate({ inputRange: [0, 1], outputRange: [2.6, 1] }) },
            { rotate: drop.interpolate({ inputRange: [0, 1], outputRange: ['-70deg', '0deg'] }) },
          ],
        },
      ]}
    >
      <Spin size={size} ms={5000}>
        <Circle
          r={44}
          fill="none"
          stroke={color.white}
          strokeOpacity={0.7}
          strokeWidth={1.5 * pt}
          strokeDasharray={[10 * pt, 6 * pt]}
        />
        <Path
          d="M0,-48 V-38 M0,38 V48 M-48,0 H-38 M38,0 H48"
          fill="none"
          stroke={color.white}
          strokeWidth={2 * pt}
          strokeLinecap="round"
        />
      </Spin>
      <Animated.View
        style={[styles.cover, { transform: [{ scale: hold.interpolate({ inputRange: [0, 1], outputRange: [1, 0.9] }) }] }]}
      >
        <Svg width={size} height={size} viewBox={VIEW_BOX}>
          <Circle r={26} fill={color.white} fillOpacity={0.08} stroke={sight} strokeWidth={1.5 * pt} />
          <Path
            d="M0,-22 V-7 M0,7 V22 M-22,0 H-7 M7,0 H22"
            fill="none"
            stroke={sight}
            strokeWidth={2 * pt}
            strokeLinecap="round"
          />
          <Circle r={2.4} fill={sight} />
        </Svg>
      </Animated.View>
    </Animated.View>
  );
});

/** The pitch holds its breath: a veil over everything but the player and the ball. */
const FreezeVeil = memo(function FreezeVeil({ frozen }: { frozen: boolean }) {
  const shade = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const run = Animated.timing(shade, {
      toValue: frozen ? 1 : 0,
      duration: frozen ? 140 : 260,
      easing: EASE_OUT,
      useNativeDriver: NATIVE,
    });
    run.start();
    return () => run.stop();
  }, [frozen, shade]);

  return (
    <Animated.View
      style={[styles.veil, { opacity: shade.interpolate({ inputRange: [0, 1], outputRange: [0, 0.52] }) }]}
    />
  );
});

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

/**
 * One closed shape along the trail, thin at the tail and `widthAt(1)` wide at
 * the ball: two path elements a frame instead of a line per step.
 */
function ribbon(points: Point[], widthAt: (weight: number) => number) {
  const last = points.length - 1;
  const left: string[] = [];
  const right: string[] = [];
  for (let index = 0; index <= last; index += 1) {
    const before = points[Math.max(0, index - 1)];
    const after = points[Math.min(last, index + 1)];
    const dx = after.x - before.x;
    const dy = after.y - before.y;
    const length = Math.hypot(dx, dy) || 1;
    const half = widthAt(index / last) / 2;
    const offsetX = (-dy / length) * half;
    const offsetY = (dx / length) * half;
    left.push(`${(points[index].x + offsetX).toFixed(1)} ${(points[index].y + offsetY).toFixed(1)}`);
    right.push(`${(points[index].x - offsetX).toFixed(1)} ${(points[index].y - offsetY).toFixed(1)}`);
  }
  return `M${left.join('L')}L${right.reverse().join('L')}Z`;
}

/** The stream behind a skill shot or Lightning Dribble. */
function SkillTrail({
  trail,
  skill,
  width,
  height,
  ballSize,
  mirrorY,
}: {
  trail: BallTrail;
  skill: number;
  width: number;
  height: number;
  ballSize: number;
  mirrorY: boolean;
}) {
  if (trail.points.length < 2) return null;

  const amplitude = skill === EPlayerSkill.SHOOT_THUNDER ? 1.6 : skill === EPlayerSkill.LIGHTNING_DRIBBLE ? 1 : 0;
  const onPitch = trail.points.map((point) => ({
    x: (clampPercent(point.x) / 100) * width,
    y: (clampPercent(mirrorY ? 100 - point.y : point.y) / 100) * height,
  }));
  const path = jaggedPoints(onPitch, trail.seed, (amplitude / 100) * ((width + height) / 2));

  // Kaiser: one smooth, heavy band of cyan. Lightning: a thin white crackle. The rest: cyan with a white core.
  const kaiser = skill === EPlayerSkill.KAISER_SHOT;
  const lightning = skill === EPlayerSkill.LIGHTNING_DRIBBLE;
  const outer = ribbon(path, (weight) =>
    ballSize * (kaiser ? 0.3 + weight * 0.75 : lightning ? 0.12 + weight * 0.3 : 0.2 + weight * 0.6),
  );
  const core = ribbon(path, (weight) => ballSize * (0.06 + weight * 0.16));

  return (
    <View style={styles.trail}>
      <Svg width={width} height={height}>
        <Path d={outer} fill={lightning ? color.white : color.cyan} fillOpacity={kaiser ? 0.6 : lightning ? 0.55 : 0.72} />
        <Path d={core} fill={lightning ? color.cyan : color.white} fillOpacity={0.9} />
      </Svg>
    </View>
  );
}

/**
 * Children of the pitch box (a fragment, no wrapper), so each layer stacks
 * against the players: the veil over them, the caster, the ball and the aura
 * above the veil.
 */
export function SkillCastLayer({
  cast,
  trail,
  actor,
  width,
  height,
  tokenSize,
  ballSize,
  mirrorY,
  speed = 1,
}: {
  cast: SkillCast | null;
  trail: BallTrail | null;
  /** The casting player's position in pitch units, when he is on the pitch. */
  actor: Point | null;
  /** Size of the pitch box, in points. */
  width: number;
  height: number;
  tokenSize: number;
  ballSize: number;
  mirrorY: boolean;
  /** logic.md 21.4 TD4: how fast the match is played. */
  speed?: number;
}) {
  if (!cast) return null;
  const chargeMs = cast.chargeMs / speed;

  const place = (point: Point, size: number) => ({
    width: size,
    height: size,
    transform: [
      { translateX: (clampPercent(point.x) / 100) * width - size / 2 },
      { translateY: (clampPercent(mirrorY ? 100 - point.y : point.y) / 100) * height - size / 2 },
    ],
  });
  const charging = cast.phase === 'charge';
  const auraSize = tokenSize * 2.9;
  const reticleSize = tokenSize * 2.6;

  return (
    <>
      <FreezeVeil frozen={charging} />
      {trail && !charging ? (
        <SkillTrail trail={trail} skill={cast.skill} width={width} height={height} ballSize={ballSize} mirrorY={mirrorY} />
      ) : null}
      {charging && actor ? (
        <View style={[styles.anchor, place(actor, auraSize)]}>
          <SkillAura skill={cast.skill} chargeMs={chargeMs} size={auraSize} />
        </View>
      ) : null}
      {cast.skill === EPlayerSkill.EAGLE_EYE ? (
        <View style={[styles.anchor, place(cast.target, reticleSize)]}>
          <SkillReticle
            locked={!charging || cast.progress >= 0.7}
            released={!charging}
            chargeMs={chargeMs}
            size={reticleSize}
          />
        </View>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  cover: { position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 },
  part: { position: 'absolute' },
  veil: {
    position: 'absolute',
    left: 0,
    top: 0,
    right: 0,
    bottom: 0,
    zIndex: 10,
    backgroundColor: color.deep,
    pointerEvents: 'none',
  },
  trail: { position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, zIndex: 11, pointerEvents: 'none' },
  anchor: { position: 'absolute', left: 0, top: 0, zIndex: 13, pointerEvents: 'none' },
});
