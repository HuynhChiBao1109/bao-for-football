import { memo } from 'react';
import { Image } from 'expo-image';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Svg, { Defs, LinearGradient, Polygon, RadialGradient, Rect, Stop } from 'react-native-svg';
import { uiArt } from '@/lib/uiArt';
import { color, LEAN } from '@/theme';

/** How far down the floodlights reach (points). */
const REACH = 420;

/**
 * The night sky behind a page: two floodlight beams that lean like the letters
 * of the mark, over a glow from the top. It never moves and never scrolls. The picture
 * `page-ground` takes its place, under a veil that keeps the words readable.
 */
export const Ground = memo(function Ground() {
  const { width } = useWindowDimensions();
  const art = uiArt('page-ground');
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
          <LinearGradient id="groundBeam" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={color.cyan} stopOpacity={0.1} />
            <Stop offset="1" stopColor={color.cyan} stopOpacity={0} />
          </LinearGradient>
        </Defs>
        <Rect width={width} height={REACH} fill="url(#groundGlow)" />
        <Polygon points={beam(width * 0.66, 90)} fill="url(#groundBeam)" />
        <Polygon points={beam(width * 0.94, 150)} fill="url(#groundBeam)" />
      </Svg>
    </View>
  );
});

const styles = StyleSheet.create({
  page: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, pointerEvents: 'none' },
  veil: { backgroundColor: color.paper, opacity: 0.82 },
  ground: { position: 'absolute', left: 0, right: 0, top: 0, height: REACH, pointerEvents: 'none' },
});
