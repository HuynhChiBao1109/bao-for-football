import { memo } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import Svg, { Circle, ClipPath, Defs, G, Line, Polygon } from 'react-native-svg';
import { EPlayerSkill } from '@/enums/skill';
import { useT } from '@/i18n';
import { color } from '@/theme';
import { EASE_IN_OUT, EASE_OUT, turn, useLoop, useOnce } from './motion';
import { ballFlight, ballPoint } from './pitchLayout';
import type { SkillTone } from './skills';

/*
 * The ball sits on the grass at its ground position. Inside it: a shadow that
 * stays on the grass, a skill decal on the grass, and the sphere, which rises
 * and grows with the ball's height (metres, from the motion hook).
 */

function pentagonPoints(cx: number, cy: number, radius: number, rotationDeg: number) {
  return Array.from({ length: 5 }, (_, index) => {
    const angle = ((rotationDeg + index * 72) * Math.PI) / 180;
    return `${(cx + Math.cos(angle) * radius).toFixed(2)},${(cy + Math.sin(angle) * radius).toFixed(2)}`;
  }).join(' ');
}

/** Classic black-and-white panels, drawn once: a centre pentagon and five cut by the rim. */
const CENTRE_PATCH = pentagonPoints(10, 10, 3.1, -90);
const EDGE_PATCHES = Array.from({ length: 5 }, (_, index) => {
  const angle = ((-54 + index * 72) * Math.PI) / 180;
  return pentagonPoints(10 + Math.cos(angle) * 8.7, 10 + Math.sin(angle) * 8.7, 3, 126 + index * 72);
});
const SEAMS = Array.from({ length: 5 }, (_, index) => {
  const angle = ((-90 + index * 72) * Math.PI) / 180;
  return {
    x1: 10 + Math.cos(angle) * 3.1,
    y1: 10 + Math.sin(angle) * 3.1,
    x2: 10 + Math.cos(angle) * 6.6,
    y2: 10 + Math.sin(angle) * 6.6,
  };
});

/** The six skills that dress the ball: cyan for power, white for finesse. */
const GLOW_TONE: Partial<Record<number, SkillTone>> = {
  [EPlayerSkill.SHOOT_THUNDER]: 'cyan',
  [EPlayerSkill.TANK_TACKLE]: 'cyan',
  [EPlayerSkill.KAISER_SHOT]: 'cyan',
  [EPlayerSkill.DRIBBLE_MAGIC]: 'white',
  [EPlayerSkill.LIGHTNING_DRIBBLE]: 'white',
  [EPlayerSkill.EAGLE_EYE]: 'white',
};

/**
 * The panels turn while the ball travels; the shade on the unlit side stays
 * put, which is what makes it read as a sphere.
 */
const BallSphere = memo(function BallSphere({ size, spinMs }: { size: number; spinMs: number }) {
  const roll = useLoop(spinMs > 0, spinMs || 520);

  return (
    <View style={{ width: size, height: size }}>
      <Animated.View style={{ transform: [{ rotate: turn(roll) }] }}>
        <Svg width={size} height={size} viewBox="0 0 20 20">
          <Defs>
            <ClipPath id="ball">
              <Circle cx={10} cy={10} r={9.6} />
            </ClipPath>
          </Defs>
          <Circle cx={10} cy={10} r={9.6} fill={color.white} />
          <G clipPath="url(#ball)">
            {SEAMS.map((seam, index) => (
              <Line key={index} {...seam} stroke={color.smoke} strokeWidth={0.55} />
            ))}
            <Polygon points={CENTRE_PATCH} fill={color.deep} />
            {EDGE_PATCHES.map((points, index) => (
              <Polygon key={index} points={points} fill={color.deep} />
            ))}
          </G>
        </Svg>
      </Animated.View>
      <View style={styles.cover}>
        <Svg width={size} height={size} viewBox="0 0 20 20">
          <Defs>
            <ClipPath id="shade">
              <Circle cx={10} cy={10} r={9.6} />
            </ClipPath>
          </Defs>
          {/* Lit from the top-left: a flat crescent of shade on the far side. */}
          <Circle
            cx={7.6}
            cy={7.2}
            r={13.2}
            fill="none"
            stroke={color.deep}
            strokeOpacity={0.26}
            strokeWidth={6}
            clipPath="url(#shade)"
          />
          <Circle cx={10} cy={10} r={9.3} fill="none" stroke={color.deep} strokeOpacity={0.5} strokeWidth={0.8} />
        </Svg>
      </View>
    </View>
  );
});

/** One dashed ring that turns. Lengths are shares of a full turn. */
function SpinRing({
  box,
  radius,
  stroke,
  weight,
  dash,
  gap,
  shift = 0,
  ms,
  reverse = false,
}: {
  box: number;
  radius: number;
  stroke: string;
  weight: number;
  dash: number;
  gap: number;
  shift?: number;
  ms: number;
  reverse?: boolean;
}) {
  const spin = useLoop(true, ms);
  const around = 2 * Math.PI * radius;

  return (
    <Animated.View style={[styles.cover, { transform: [{ rotate: turn(spin, reverse) }] }]}>
      <Svg width={box} height={box}>
        <Circle
          cx={box / 2}
          cy={box / 2}
          r={radius}
          fill="none"
          stroke={stroke}
          strokeWidth={weight}
          strokeDasharray={[around * dash, around * gap]}
          strokeDashoffset={-around * shift}
        />
      </Svg>
    </Animated.View>
  );
}

/** A ring that leaves the ball again and again (Tank Tackle). */
function Shockwave({ box }: { box: number }) {
  const wave = useLoop(true, 600, { easing: EASE_OUT });

  return (
    <Animated.View
      style={[
        styles.cover,
        {
          borderRadius: box / 2,
          borderWidth: 2,
          borderColor: color.cyan,
          opacity: wave.interpolate({ inputRange: [0, 1], outputRange: [0.9, 0] }),
          transform: [{ scale: wave.interpolate({ inputRange: [0, 1], outputRange: [0.35, 1] }) }],
        },
      ]}
    />
  );
}

/** What a skill paints on the grass round the ball. Cyan and white only; shape and motion tell them apart. */
const SkillDecal = memo(function SkillDecal({ skill, size }: { skill: number; size: number }) {
  const box = size * 3;
  const offset = (size - box) / 2;
  const weight = Math.max(1.5, size * 0.16);
  const scorch = (tint: string, opacity: number) => (
    <View style={[styles.cover, { borderRadius: box / 2, backgroundColor: tint, opacity, transform: [{ scale: 0.62 }] }]} />
  );

  let art = null;
  if (skill === EPlayerSkill.SHOOT_THUNDER) {
    // A cyan scorch and a crackling ring.
    art = (
      <>
        {scorch(color.cyan, 0.34)}
        <SpinRing box={box} radius={box * 0.34} stroke={color.white} weight={weight} dash={10 / 360} gap={24 / 360} ms={450} />
      </>
    );
  } else if (skill === EPlayerSkill.DRIBBLE_MAGIC) {
    // Two arcs circling the ball.
    art = (
      <>
        {scorch(color.white, 0.16)}
        <SpinRing box={box} radius={box * 0.33} stroke={color.white} weight={weight} dash={70 / 360} gap={110 / 360} ms={700} />
      </>
    );
  } else if (skill === EPlayerSkill.LIGHTNING_DRIBBLE) {
    // A fast dashed ring, white and cyan.
    art = (
      <>
        <SpinRing box={box} radius={box * 0.35} stroke={color.white} weight={weight} dash={8 / 360} gap={37 / 360} ms={300} />
        <SpinRing
          box={box}
          radius={box * 0.35}
          stroke={color.cyan}
          weight={weight}
          dash={8 / 360}
          gap={37 / 360}
          shift={22 / 360}
          ms={300}
        />
      </>
    );
  } else if (skill === EPlayerSkill.TANK_TACKLE) {
    // A cyan shockwave on the grass.
    art = (
      <>
        {scorch(color.cyan, 0.3)}
        <Shockwave box={box} />
      </>
    );
  } else if (skill === EPlayerSkill.KAISER_SHOT) {
    // Cyan and white rings turning against each other.
    art = (
      <>
        <SpinRing box={box} radius={box * 0.38} stroke={color.cyan} weight={weight} dash={120 / 360} gap={60 / 360} ms={550} />
        <SpinRing
          box={box}
          radius={box * 0.27}
          stroke={color.white}
          weight={weight}
          dash={90 / 360}
          gap={90 / 360}
          ms={550}
          reverse
        />
      </>
    );
  } else if (skill === EPlayerSkill.EAGLE_EYE) {
    // A sight locked on the ball.
    art = (
      <>
        <View style={[styles.cover, styles.sight, { borderRadius: box / 2 }]} />
        <SpinRing box={box} radius={box * 0.4} stroke={color.white} weight={weight * 2.2} dash={3 / 360} gap={87 / 360} ms={3000} />
      </>
    );
  }
  if (!art) return null;

  return <View style={[styles.decal, { left: offset, top: offset, width: box, height: box }]}>{art}</View>;
});

/** A challenge for the ball: one ring of dust on the grass, no shaking. */
const DustRing = memo(function DustRing({ size }: { size: number }) {
  const run = useOnce(500);
  const box = size * 2.4;

  return (
    <Animated.View
      style={[
        styles.decal,
        {
          left: (size - box) / 2,
          top: (size - box) / 2,
          width: box,
          height: box,
          borderRadius: box / 2,
          borderWidth: 1,
          borderColor: color.white,
          opacity: run.interpolate({ inputRange: [0, 1], outputRange: [0.7, 0] }),
          transform: [{ scale: run.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] }) }],
        },
      ]}
    />
  );
});

/** The ball waits at the player's feet while the skill charges, lit in its colour. */
const ChargeGlow = memo(function ChargeGlow({ size, tone }: { size: number; tone: SkillTone }) {
  const pulse = useLoop(true, 420, { yoyo: true, easing: EASE_IN_OUT });
  const box = size * 2.4;

  return (
    <Animated.View
      style={[
        styles.decal,
        {
          left: (size - box) / 2,
          top: (size - box) / 2,
          width: box,
          height: box,
          borderRadius: box / 2,
          backgroundColor: tone === 'white' ? color.white : color.cyan,
          opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.25, 0.6] }),
          transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.7, 1.05] }) }],
        },
      ]}
    />
  );
});

type BallProps = {
  /** Ground position, in pitch units. */
  x: number;
  y: number;
  /** Height above the grass, in metres. */
  lift: number;
  /** Size of the pitch box, in points. */
  width: number;
  height: number;
  /** Diameter of an ordinary ball. */
  size: number;
  mirrorY: boolean;
  /** One of the six skills that dress the ball, or 0. */
  skill: number;
  shot: boolean;
  pass: boolean;
  tackle: boolean;
  owned: boolean;
  /** A skill is charging: the ball waits at the player's feet, lit. */
  charging: boolean;
  castTone: SkillTone;
  /** Changes with every engine frame, so one-shot effects play once per frame. */
  frameKey: string | number;
};

export function Ball({
  x,
  y,
  lift,
  width,
  height,
  size: plainSize,
  mirrorY,
  skill,
  shot,
  pass,
  tackle,
  owned,
  charging,
  castTone,
  frameKey,
}: BallProps) {
  // The ball draws on every animation frame: one label is read, nothing is built.
  const t = useT();
  const glow = GLOW_TONE[skill];
  // A ball carrying a skill is drawn a little larger.
  const size = glow ? plainSize * 1.24 : plainSize;
  const up = Math.max(0, lift);
  const airborne = up > 0.4;
  const moving = !owned || shot || pass;
  const spinMs = moving && !charging ? (airborne ? 900 : shot ? 260 : 520) : 0;
  const shadowWidth = size * 1.15;
  const shadowHeight = size * 0.7;
  const ringTone = charging ? castTone : glow;
  // Whole inside the pitch box, on the grass and in the air: a ball that has gone out lies in the margin.
  const centre = ballPoint({ x, y, width, height, size, mirrorY });
  const flight = ballFlight({ centreX: centre.x, centreY: centre.y, width, size, metres: up });

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={airborne ? t('match.ballAirborneA11y') : t('match.ballA11y')}
      style={[
        styles.ball,
        {
          width: size,
          height: size,
          zIndex: glow ? 14 : 12,
          transform: [{ translateX: centre.x - size / 2 }, { translateY: centre.y - size / 2 }],
        },
      ]}
    >
      {/* The shadow shrinks and fades as the ball climbs, so a high ball reads as high. */}
      <View
        style={[
          styles.shadow,
          {
            left: (size - shadowWidth) / 2,
            top: (size - shadowHeight) / 2,
            width: shadowWidth,
            height: shadowHeight,
            borderRadius: shadowHeight / 2,
            opacity: Math.max(0.12, 0.56 - up * 0.028),
            transform: [
              { translateX: shadowWidth * (0.18 + up * 0.04) },
              { translateY: shadowHeight * (0.32 + up * 0.03) },
              { scale: Math.max(0.35, 1 - up * 0.028) },
            ],
          },
        ]}
      />
      {tackle ? <DustRing key={frameKey} size={size} /> : null}
      {glow ? <SkillDecal skill={skill} size={size} /> : null}
      {charging ? <ChargeGlow size={size} tone={castTone} /> : null}
      <View style={{ transform: [{ translateY: -flight.rise }, { scale: flight.scale }] }}>
        {ringTone ? (
          <View
            style={[
              styles.halo,
              {
                width: size + 5,
                height: size + 5,
                borderRadius: (size + 5) / 2,
                borderColor: ringTone === 'white' ? color.white : color.cyan,
              },
            ]}
          />
        ) : null}
        <BallSphere size={size} spinMs={spinMs} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  ball: { position: 'absolute', left: 0, top: 0, pointerEvents: 'none' },
  cover: { position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 },
  shadow: { position: 'absolute', backgroundColor: color.deep },
  decal: { position: 'absolute', pointerEvents: 'none' },
  sight: { borderWidth: 1, borderColor: color.white, transform: [{ scale: 0.8 }] },
  halo: { position: 'absolute', left: -2.5, top: -2.5, borderWidth: 1.5 },
});
