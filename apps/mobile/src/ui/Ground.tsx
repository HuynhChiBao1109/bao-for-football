import { memo } from 'react';
import { Image } from 'expo-image';
import { Animated, StyleSheet, useWindowDimensions, View } from 'react-native';
import Svg, { Defs, LinearGradient, Polygon, RadialGradient, Rect, Stop } from 'react-native-svg';
import { uiArt } from '@/lib/uiArt';
import { color, LEAN } from '@/theme';
import { EASE_IN_OUT, useLoop, useReducedMotion } from './motion';

/** How far down the floodlights reach (points). */
const REACH = 420;

/**
 * The night sky behind a page: two floodlight beams that lean like the letters
 * of the mark, over a glow from the top. The beams sway slowly; the page never scrolls it. The picture
 * `page-ground` takes its place, under a veil that keeps the words readable.
 */
export const Ground = memo(function Ground() {
  const { width } = useWindowDimensions();
  const art = uiArt('page-ground');
  const sway = useLoop(useReducedMotion() === false && !art, 5200, { yoyo: true, easing: EASE_IN_OUT });
  const fall = REACH * (LEAN * 3);

  function beam(left: number, spread: number) {
    return `${left},0 ${left + spread * 0.35},0 ${left - fall + spread},${REACH} ${left - fall - spread * 0.4},${REACH}`;
  }

  if (art) {
    return (
      <View style={styles.page}>
        <Image source={art} contentFit="cover" style={styles.page} />
        <View style={[styles.page, styles.veil]} />
      </View>
    );
  }

  return (
    <View style={styles.ground}>
      <Svg width={width} height={REACH}>
        <Defs>
          <RadialGradient id="groundGlow" cx="0.72" cy="0" r="0.95">
            <Stop offset="0" stopColor={color.blue} stopOpacity={0.42} />
            <Stop offset="1" stopColor={color.blue} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect width={width} height={REACH} fill="url(#groundGlow)" />
      </Svg>
      <Animated.View
        style={[
          styles.beams,
          {
            opacity: sway.interpolate({ inputRange: [0, 1], outputRange: [1, 0.55] }),
            transform: [{ translateX: sway.interpolate({ inputRange: [0, 1], outputRange: [0, -26] }) }],
          },
        ]}
      >
        <Svg width={width + 40} height={REACH}>
          <Defs>
            <LinearGradient id="groundBeam" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={color.cyan} stopOpacity={0.12} />
              <Stop offset="1" stopColor={color.cyan} stopOpacity={0} />
            </LinearGradient>
          </Defs>
          <Polygon points={beam(width * 0.66, 90)} fill="url(#groundBeam)" />
          <Polygon points={beam(width * 0.94, 150)} fill="url(#groundBeam)" />
        </Svg>
      </Animated.View>
    </View>
  );
});

const styles = StyleSheet.create({
  page: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, pointerEvents: 'none' },
  beams: { position: 'absolute', left: 0, top: 0 },
  veil: { backgroundColor: color.paper, opacity: 0.82 },
  ground: { position: 'absolute', left: 0, right: 0, top: 0, height: REACH, pointerEvents: 'none' },
});
