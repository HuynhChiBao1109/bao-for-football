import { memo, useEffect, useMemo, useState } from 'react';
import { Animated, Easing, Platform, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Svg, { Ellipse, G, Line, Path, Polygon, Polyline } from 'react-native-svg';
import { GRIP_BOX, gripImpactPoint } from '@/onboarding/onboardingTimeline';
import { color } from '@/theme';

/*
 * logic.md 1.9 OB4: the Iron Grip of the opening, drawn over the away goal.
 * Two giant glowing arms grow from the keeper's shoulders and spread their
 * hands across the whole goal mouth ("up"); the Thunder Shot cracks them, they
 * burst into shards with a flash and a shock ring ("shatter").
 *
 * A layer for <MatchPitch>: it fills the pitch (goal at the top, x across),
 * measures it and draws in "view units", 250 of them across GRIP_BOX.width
 * pitch units, centred on GRIP_BOX. Same shapes, phases and timing as the web
 * (apps/web/src/onboarding/IronGripArms.tsx and onboarding.css).
 */

export type GripPhase = 'up' | 'shatter';

const NATIVE = Platform.OS !== 'web';
const EASE_OUT = Easing.bezier(0.2, 0.7, 0.2, 1);
const EASE_CARD = Easing.bezier(0.3, 1.35, 0.5, 1);

const VIEW_WIDTH = 250;

/**
 * The arms' canvas in view units. It is centred on the keeper's shoulders
 * (0, 27), so scaling the canvas grows the arms out of them.
 */
const ARMS = { x: -110, y: -64, width: 220, height: 182 };
const ARMS_VIEW_BOX = `${ARMS.x} ${ARMS.y} ${ARMS.width} ${ARMS.height}`;

const FLASH_RADIUS = 46;
const RING_RADIUS = 40;
const RING_STROKE = 3;

/** Deterministic noise in [-1, 1]. */
function noise(seed: number) {
  const value = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return (value - Math.floor(value)) * 2 - 1;
}

/** Two theme colours mixed in sRGB, like the web's color-mix(). */
function mix(first: string, second: string, shareOfFirst: number) {
  const channel = (hex: string, at: number) => parseInt(hex.slice(1 + at * 2, 3 + at * 2), 16);
  const rgb = [0, 1, 2].map((at) =>
    Math.round(channel(first, at) * shareOfFirst + channel(second, at) * (1 - shareOfFirst)),
  );
  return `rgb(${rgb.join(', ')})`;
}

const LIMB_COLOR = mix(color.white, color.cyan, 0.86);
const SHARD_COLOR = mix(color.white, color.cyan, 0.8);
const FLASH_COLOR = mix(color.white, color.cyan, 0.85);

/* One arm (the keeper's left, on the right of the drawing); the other is its mirror. */
const ARM_PATH = 'M7,25 C18,22 26,17 32,12 S46,0 52,-8';
const PALM = { x: 58, y: -15, rx: 14, ry: 11, rotate: -38 };
const PALM_TURN = `rotate(${PALM.rotate} ${PALM.x} ${PALM.y})`;
const FINGERS = [
  { from: [48, -12], to: [38, -26] },
  { from: [52, -22], to: [46, -42] },
  { from: [58, -24], to: [60, -46] },
  { from: [64, -22], to: [74, -42] },
  { from: [68, -16], to: [84, -30] },
] as const;

/**
 * The web blurs one wide stroke of the glow. Two cyan strokes, wide and faint under
 * narrow and stronger, give the same soft edge without an SVG filter.
 */
const HALO = [
  { arm: 19, finger: 13, opacity: 0.28 },
  { arm: 12, finger: 8, opacity: 0.47 },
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

type Shard = {
  points: string;
  /** Bounding box, with room for the stroke: the shard turns around its centre. */
  box: { x: number; y: number; width: number; height: number };
  dx: number;
  dy: number;
  rotate: number;
};

/** Each shard leaves a little after the impact (ms). */
const SHARD_DELAYS = SHARD_SPOTS.map((_, index) => Math.round(Math.abs(noise(index + 150)) * 70));

/** Everything of the break that depends on where the shot meets the arms. */
function buildShatter(aspect: number) {
  const hit = gripImpactPoint();
  // Pitch point to view units: x and y share one scale, so y follows the pitch's proportion.
  const impact = {
    x: ((hit.x - GRIP_BOX.x) / GRIP_BOX.width) * VIEW_WIDTH,
    y: ((hit.y - GRIP_BOX.y) * aspect * VIEW_WIDTH) / GRIP_BOX.width,
  };

  const shards: Shard[] = SHARD_SPOTS.map(([x, y], index) => {
    const size = 4 + Math.abs(noise(index + 1)) * 5;
    const turn = noise(index + 40) * Math.PI;
    const corners = [0, 1, 2].map((corner) => {
      const angle = turn + (corner * 2 * Math.PI) / 3 + noise(index * 3 + corner) * 0.5;
      const reach = size * (0.7 + Math.abs(noise(index * 7 + corner)) * 0.5);
      return { x: x + Math.cos(angle) * reach, y: y + Math.sin(angle) * reach };
    });
    const xs = corners.map((corner) => corner.x);
    const ys = corners.map((corner) => corner.y);
    const left = Math.min(...xs) - 1;
    const top = Math.min(...ys) - 1;
    const away = { x: x - impact.x, y: y - impact.y };
    const length = Math.hypot(away.x, away.y) || 1;
    const push = 34 + Math.abs(noise(index + 90)) * 46;
    return {
      points: corners.map((corner) => `${corner.x.toFixed(1)},${corner.y.toFixed(1)}`).join(' '),
      box: { x: left, y: top, width: Math.max(...xs) + 1 - left, height: Math.max(...ys) + 1 - top },
      dx: (away.x / length) * push,
      dy: (away.y / length) * push,
      rotate: Math.round(noise(index + 120) * 260),
    };
  });

  /** Jagged cracks from the impact out along both arms. */
  const cracks = [
    [impact.x, impact.y, 30, 12, 46, -2, 58, -15, 62, -34],
    [impact.x, impact.y, -6, 22, -24, 18, -40, 6, -56, -12, -60, -38],
    [impact.x, impact.y, 22, 30, 34, 22],
    [impact.x, impact.y, 2, 8, -10, -2],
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

  return { impact, shards, cracks };
}

function Arm() {
  return (
    <>
      {HALO.map((halo) => (
        <G key={halo.arm} stroke={color.cyan} strokeOpacity={halo.opacity} strokeLinecap="round" strokeLinejoin="round">
          <Path d={ARM_PATH} fill="none" strokeWidth={halo.arm} />
          <Ellipse
            cx={PALM.x}
            cy={PALM.y}
            rx={PALM.rx}
            ry={PALM.ry}
            transform={PALM_TURN}
            fill={color.cyan}
            fillOpacity={0.17}
            strokeWidth={halo.arm}
          />
          {FINGERS.map((finger) => (
            <Line
              key={finger.to.join()}
              x1={finger.from[0]}
              y1={finger.from[1]}
              x2={finger.to[0]}
              y2={finger.to[1]}
              strokeWidth={halo.finger}
            />
          ))}
        </G>
      ))}
      <G stroke={LIMB_COLOR} strokeLinecap="round" strokeLinejoin="round">
        <Path d={ARM_PATH} fill="none" strokeWidth={6.5} />
        <Ellipse
          cx={PALM.x}
          cy={PALM.y}
          rx={PALM.rx}
          ry={PALM.ry}
          transform={PALM_TURN}
          fill={color.white}
          fillOpacity={0.18}
          strokeWidth={6.5}
        />
        {FINGERS.map((finger) => (
          <Line
            key={finger.to.join()}
            x1={finger.from[0]}
            y1={finger.from[1]}
            x2={finger.to[0]}
            y2={finger.to[1]}
            strokeWidth={4.5}
          />
        ))}
      </G>
      <Path d={ARM_PATH} fill="none" stroke={color.white} strokeWidth={1.6} strokeLinecap="round" opacity={0.85} />
    </>
  );
}

type Box = { x: number; y: number; width: number; height: number };

/** Hidden until its animation starts, then fading out as it goes. */
function fading(value: Animated.Value, peak: number) {
  return value.interpolate({ inputRange: [0, 0.001, 1], outputRange: [0, peak, 0] });
}

function createMotion(phase: GripPhase) {
  return {
    // Mounted already broken (it should not happen in the play): the arms start whole, then break.
    armsOpacity: new Animated.Value(phase === 'shatter' ? 1 : 0),
    armsScale: new Animated.Value(phase === 'shatter' ? 1 : 0.12),
    cracks: new Animated.Value(0),
    flash: new Animated.Value(0),
    ring: new Animated.Value(0),
    shards: SHARD_SPOTS.map(() => new Animated.Value(0)),
  };
}

/**
 * The parent re-renders on every frame of the play; this layer only when its
 * phase changes, so its animations are left alone to run.
 */
export const IronGripArms = memo(function IronGripArms({ phase }: { phase: GripPhase }) {
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const [motion] = useState(() => createMotion(phase));
  const measured = size !== null;
  /** Height of the pitch for one unit of width; null until it has been measured. */
  const aspect = size ? Math.round((size.height / size.width) * 1000) / 1000 : null;
  const art = useMemo(() => (aspect === null ? null : buildShatter(aspect)), [aspect]);

  useEffect(() => {
    if (!measured) return undefined;
    const { armsOpacity, armsScale, cracks, flash, ring, shards } = motion;

    if (phase === 'up') {
      // onbGripForm (620 ms after 280 ms), then onbGripHold for as long as the arms are up.
      const rise = Animated.parallel([
        Animated.sequence([
          Animated.delay(280),
          Animated.timing(armsScale, { toValue: 1.06, duration: 372, easing: EASE_CARD, useNativeDriver: NATIVE }),
          Animated.timing(armsScale, { toValue: 1, duration: 248, easing: EASE_CARD, useNativeDriver: NATIVE }),
        ]),
        Animated.sequence([
          Animated.delay(280),
          Animated.timing(armsOpacity, { toValue: 1, duration: 372, easing: EASE_CARD, useNativeDriver: NATIVE }),
          Animated.delay(248),
          Animated.loop(
            Animated.sequence([
              Animated.timing(armsOpacity, {
                toValue: 0.82,
                duration: 760,
                easing: Easing.inOut(Easing.ease),
                useNativeDriver: NATIVE,
              }),
              Animated.timing(armsOpacity, {
                toValue: 1,
                duration: 760,
                easing: Easing.inOut(Easing.ease),
                useNativeDriver: NATIVE,
              }),
            ]),
            // It breathes between 1 and 0.82; a reset would drop the arms back to invisible each round.
            { iterations: -1, resetBeforeIteration: false },
          ),
        ]),
      ]);
      rise.start();
      return () => rise.stop();
    }

    // Shatter: cracks run through, the arms burst, shards fly off the impact.
    const burst = Animated.parallel([
      Animated.sequence([
        Animated.delay(110),
        Animated.parallel([
          Animated.timing(armsOpacity, {
            toValue: 0,
            duration: 300,
            easing: Easing.in(Easing.ease),
            useNativeDriver: NATIVE,
          }),
          Animated.timing(armsScale, {
            toValue: 1.08,
            duration: 300,
            easing: Easing.in(Easing.ease),
            useNativeDriver: NATIVE,
          }),
        ]),
      ]),
      Animated.sequence([
        Animated.timing(cracks, { toValue: 1, duration: 63, easing: Easing.out(Easing.ease), useNativeDriver: NATIVE }),
        Animated.delay(231),
        Animated.timing(cracks, { toValue: 0, duration: 126, easing: Easing.out(Easing.ease), useNativeDriver: NATIVE }),
      ]),
      Animated.timing(flash, { toValue: 1, duration: 420, easing: Easing.out(Easing.ease), useNativeDriver: NATIVE }),
      Animated.timing(ring, { toValue: 1, duration: 560, easing: EASE_OUT, useNativeDriver: NATIVE }),
      ...shards.map((flight, index) =>
        Animated.timing(flight, {
          toValue: 1,
          delay: SHARD_DELAYS[index],
          duration: 780,
          easing: EASE_OUT,
          useNativeDriver: NATIVE,
        }),
      ),
    ]);
    burst.start();
    return () => burst.stop();
  }, [measured, motion, phase]);

  // Every placed part and its animated style, built once per pitch size: the
  // same animated nodes stay attached when the phase flips to "shatter".
  const scene = useMemo(() => {
    if (!size || !art) return null;
    /** Pixels per view unit, and the centre of the grip on the pitch. */
    const unit = (size.width * GRIP_BOX.width) / 100 / VIEW_WIDTH;
    const centerX = (size.width * GRIP_BOX.x) / 100;
    const centerY = (size.height * GRIP_BOX.y) / 100;
    const place = (box: Box) => ({
      left: centerX + box.x * unit,
      top: centerY + box.y * unit,
      width: box.width * unit,
      height: box.height * unit,
    });
    const ringOuter = RING_RADIUS + RING_STROKE / 2;

    return {
      canvas: { width: ARMS.width * unit, height: ARMS.height * unit },
      arms: [
        styles.part,
        place(ARMS),
        { opacity: motion.armsOpacity, transform: [{ scale: motion.armsScale }] },
      ],
      cracks: [styles.part, place(ARMS), { opacity: motion.cracks }],
      crackLines: art.cracks,
      flash: [
        styles.part,
        place({
          x: art.impact.x - FLASH_RADIUS,
          y: art.impact.y - FLASH_RADIUS,
          width: FLASH_RADIUS * 2,
          height: FLASH_RADIUS * 2,
        }),
        {
          borderRadius: FLASH_RADIUS * unit,
          backgroundColor: FLASH_COLOR,
          opacity: fading(motion.flash, 0.95),
          transform: [{ scale: motion.flash.interpolate({ inputRange: [0, 1], outputRange: [0.15, 1.4] }) }],
        },
      ],
      ring: [
        styles.part,
        place({
          x: art.impact.x - ringOuter,
          y: art.impact.y - ringOuter,
          width: ringOuter * 2,
          height: ringOuter * 2,
        }),
        {
          borderRadius: ringOuter * unit,
          borderWidth: RING_STROKE * unit,
          borderColor: color.cyan,
          opacity: fading(motion.ring, 0.9),
          transform: [{ scale: motion.ring.interpolate({ inputRange: [0, 1], outputRange: [0.2, 2.2] }) }],
        },
      ],
      shards: art.shards.map((shard, index) => {
        const flight = motion.shards[index];
        return {
          points: shard.points,
          width: shard.box.width * unit,
          height: shard.box.height * unit,
          viewBox: `${shard.box.x} ${shard.box.y} ${shard.box.width} ${shard.box.height}`,
          style: [
            styles.part,
            place(shard.box),
            {
              opacity: fading(flight, 1),
              transform: [
                { translateX: flight.interpolate({ inputRange: [0, 1], outputRange: [0, shard.dx * unit] }) },
                { translateY: flight.interpolate({ inputRange: [0, 1], outputRange: [0, shard.dy * unit] }) },
                { rotate: flight.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${shard.rotate}deg`] }) },
              ],
            },
          ],
        };
      }),
    };
  }, [art, motion, size]);

  function handleLayout(event: LayoutChangeEvent) {
    const { width, height } = event.nativeEvent.layout;
    if (width <= 0 || height <= 0) return;
    setSize((current) =>
      current && Math.abs(current.width - width) < 0.5 && Math.abs(current.height - height) < 0.5
        ? current
        : { width, height },
    );
  }

  return (
    <View
      style={styles.layer}
      onLayout={handleLayout}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {scene ? (
        <>
          <Animated.View style={scene.arms}>
            <Svg width={scene.canvas.width} height={scene.canvas.height} viewBox={ARMS_VIEW_BOX}>
              <Arm />
              <G transform="scale(-1 1)">
                <Arm />
              </G>
            </Svg>
          </Animated.View>

          <Animated.View style={scene.cracks}>
            <Svg width={scene.canvas.width} height={scene.canvas.height} viewBox={ARMS_VIEW_BOX}>
              {scene.crackLines.map((points) => (
                <Polyline
                  key={points}
                  points={points}
                  fill="none"
                  stroke={color.white}
                  strokeWidth={1.8}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              ))}
            </Svg>
          </Animated.View>

          <Animated.View style={scene.flash} />
          <Animated.View style={scene.ring} />

          {scene.shards.map((shard) => (
            <Animated.View key={shard.points} style={shard.style}>
              <Svg width={shard.width} height={shard.height} viewBox={shard.viewBox}>
                <Polygon points={shard.points} fill={SHARD_COLOR} stroke={color.cyan} strokeWidth={0.8} />
              </Svg>
            </Animated.View>
          ))}
        </>
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  // The web's z-index (over the players, under the ball). It counts only if MatchPitch stacks
  // its extra layers among its own; today it puts them all on top.
  layer: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, zIndex: 11, pointerEvents: 'none' },
  part: { position: 'absolute' },
});
