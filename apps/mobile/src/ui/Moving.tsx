import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Animated, Easing, StyleSheet, useWindowDimensions, View, type StyleProp, type ViewStyle } from 'react-native';
import { color, type ColorName } from '@/theme';
import { NATIVE, useLively, useLoop, useReducedMotion } from './motion';

/**
 * The moving parts of the anime look. All of them rest when the system asks for
 * less motion, and the loops rest while another screen is on top.
 */

type From = 'left' | 'right' | 'up' | 'down' | 'pop';

const TRAVEL: Record<Exclude<From, 'pop'>, { x: number; y: number }> = {
  left: { x: -70, y: 0 },
  right: { x: 70, y: 0 },
  up: { x: 0, y: 46 },
  down: { x: 0, y: -46 },
};

type EnterProps = {
  /** `up`: it comes up from below. `pop`: it grows into place. */
  from?: From;
  /** Milliseconds: what comes later in a group waits a little longer. */
  delay?: number;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
};

/** Its content flies in once, when it appears, and overshoots a little. */
export function Enter({ from = 'up', delay = 0, style, children }: EnterProps) {
  const still = useReducedMotion();
  const value = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (still === null) return undefined;
    if (still) {
      value.setValue(1);
      return undefined;
    }
    const run = Animated.timing(value, {
      toValue: 1,
      duration: 440,
      delay,
      easing: Easing.out(Easing.back(1.5)),
      useNativeDriver: NATIVE,
    });
    run.start();
    return () => run.stop();
  }, [delay, still, value]);

  const opacity = value.interpolate({ inputRange: [0, 0.5], outputRange: [0, 1], extrapolate: 'clamp' });
  const transform =
    from === 'pop'
      ? [{ scale: value.interpolate({ inputRange: [0, 1], outputRange: [0.5, 1] }) }]
      : [
          { translateX: value.interpolate({ inputRange: [0, 1], outputRange: [TRAVEL[from].x, 0] }) },
          { translateY: value.interpolate({ inputRange: [0, 1], outputRange: [TRAVEL[from].y, 0] }) },
        ];

  return <Animated.View style={[style, { opacity, transform }]}>{children}</Animated.View>;
}

const BAND = 46;

/** A band of light that crosses the plane under it, rests, and crosses again. For the one thing to press. */
export function Shine({ every = 4200, inset = 0 }: { every?: number; inset?: number }) {
  const lively = useLively();
  const [width, setWidth] = useState(0);
  const clock = useLoop(lively && width > 0, every);

  return (
    <View
      style={[styles.shine, { left: inset, right: inset, top: inset, bottom: inset }]}
      onLayout={(event) => setWidth(Math.round(event.nativeEvent.layout.width))}
    >
      {lively && width > 0 ? (
        <Animated.View
          style={[
            styles.band,
            {
              opacity: clock.interpolate({ inputRange: [0, 0.03, 0.17, 0.2, 1], outputRange: [0, 0.32, 0.32, 0, 0] }),
              transform: [
                {
                  translateX: clock.interpolate({
                    inputRange: [0, 0.2, 1],
                    outputRange: [-BAND, width, width],
                  }),
                },
                { rotate: '18deg' },
              ],
            },
          ]}
        >
          <View style={styles.bandWide} />
          <View style={styles.bandThin} />
        </Animated.View>
      ) : null}
    </View>
  );
}

/** A piece of paper: where it falls (share of the width), when, how many times per round, and its size. */
const PAPERS: { left: number; start: number; rounds: 1 | 2; size: number; tone: ColorName }[] = [
  { left: 0.04, start: 0.1, rounds: 1, size: 9, tone: 'blue' },
  { left: 0.13, start: 0.62, rounds: 2, size: 6, tone: 'white' },
  { left: 0.22, start: 0.34, rounds: 1, size: 8, tone: 'cyan' },
  { left: 0.31, start: 0.85, rounds: 1, size: 6, tone: 'white' },
  { left: 0.4, start: 0.48, rounds: 2, size: 7, tone: 'blue' },
  { left: 0.49, start: 0.05, rounds: 1, size: 6, tone: 'cyan' },
  { left: 0.57, start: 0.72, rounds: 1, size: 9, tone: 'white' },
  { left: 0.65, start: 0.26, rounds: 2, size: 6, tone: 'blue' },
  { left: 0.74, start: 0.55, rounds: 1, size: 8, tone: 'cyan' },
  { left: 0.82, start: 0.92, rounds: 1, size: 7, tone: 'blue' },
  { left: 0.9, start: 0.4, rounds: 2, size: 6, tone: 'white' },
  { left: 0.96, start: 0.18, rounds: 1, size: 8, tone: 'cyan' },
];
const ROUND_MS = 15000;

/** Paper that drifts down over a picture or a result. `gold` adds the colour of a prize. */
export function Confetti({ gold }: { gold?: boolean }) {
  // It keeps falling while a screen slides over it, so nothing blinks away.
  const lively = useReducedMotion() === false;
  const { width, height } = useWindowDimensions();
  const clock = useLoop(lively, ROUND_MS);

  const papers = useMemo(
    () =>
      PAPERS.map((paper, index) => {
        // Every piece reads the one clock shifted, so the round closes without a jump.
        const fall = Animated.modulo(Animated.add(Animated.multiply(clock, paper.rounds), paper.start), 1);
        return {
          key: paper.left,
          box: {
            left: paper.left * width,
            width: paper.size,
            height: paper.size * 1.7,
            backgroundColor: color[gold && index % 3 === 0 ? 'gold' : paper.tone],
          },
          motion: {
            opacity: fall.interpolate({ inputRange: [0, 0.06, 0.8, 1], outputRange: [0, 0.9, 0.9, 0] }),
            transform: [
              { translateY: fall.interpolate({ inputRange: [0, 1], outputRange: [-20, height] }) },
              { translateX: fall.interpolate({ inputRange: [0, 0.25, 0.5, 0.75, 1], outputRange: [0, 16, 2, -14, 0] }) },
              { rotate: fall.interpolate({ inputRange: [0, 1], outputRange: ['20deg', '380deg'] }) },
              { rotateX: fall.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '1440deg'] }) },
            ],
          },
        };
      }),
    [clock, gold, height, width],
  );

  if (!lively) return null;
  return (
    <View style={styles.cover}>
      {papers.map((paper) => (
        <Animated.View key={paper.key} style={[styles.paper, paper.box, paper.motion]} />
      ))}
    </View>
  );
}

const SPARKS = Array.from({ length: 16 }, (_, index) => ({
  angle: (index / 16) * Math.PI * 2 + (index % 3) * 0.11,
  reach: 0.72 + ((index * 7) % 5) * 0.08,
  size: 5 + ((index * 5) % 4) * 2,
}));

/** Sparks thrown outward from the middle: `value` 0 is the blast, 1 is gone. */
export function Sparks({ value, radius: reach, gold }: { value: Animated.Value; radius: number; gold?: boolean }) {
  return (
    <View style={styles.middle}>
      {SPARKS.map((spark, index) => (
        <Animated.View
          key={spark.angle}
          style={[
            styles.spark,
            {
              width: spark.size,
              height: spark.size,
              backgroundColor: color[index % 3 === 0 ? 'white' : gold ? 'gold' : 'cyan'],
              opacity: value.interpolate({ inputRange: [0, 0.02, 0.6, 1], outputRange: [0, 1, 1, 0] }),
              transform: [
                {
                  translateX: value.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0, Math.cos(spark.angle) * reach * spark.reach],
                  }),
                },
                {
                  translateY: value.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0, Math.sin(spark.angle) * reach * spark.reach],
                  }),
                },
                { rotate: '45deg' },
                { scale: value.interpolate({ inputRange: [0, 1], outputRange: [1.4, 0.3] }) },
              ],
            },
          ]}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  cover: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, overflow: 'hidden', pointerEvents: 'none' },
  paper: { position: 'absolute', top: 0 },
  shine: { position: 'absolute', overflow: 'hidden', pointerEvents: 'none' },
  band: { position: 'absolute', left: 0, top: -40, bottom: -40, width: BAND, flexDirection: 'row', gap: 5 },
  bandWide: { flex: 1, backgroundColor: color.white },
  bandThin: { width: 5, backgroundColor: color.white },
  middle: { position: 'absolute', left: '50%', top: '50%', pointerEvents: 'none' },
  spark: { position: 'absolute' },
});
