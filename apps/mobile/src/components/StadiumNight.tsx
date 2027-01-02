import { Image } from 'expo-image';
import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { uiArt } from '@/lib/uiArt';
import { color } from '@/theme';

const LAMPS = Array.from({ length: 17 }, (_, index) => {
  const x = 10 + index * 23.1;
  const away = (x - 195) / 195;
  return { x, y: 92 - away * away * 34, r: 1.6 + Math.abs(away) * 1.6 };
});

/** The arena at night behind the lineup board: picture `lineup-stadium`, or this drawing until it is there. */
export const StadiumNight = memo(function StadiumNight() {
  const art = uiArt('lineup-stadium');
  if (art) return <Image source={art} contentFit="cover" contentPosition="top" style={styles.cover} />;
  return (
    <View style={styles.cover}>
      <Svg width="100%" height="100%" viewBox="0 0 390 844" preserveAspectRatio="xMidYMin slice">
        <Defs>
          <LinearGradient id="nightSky" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={color.deep} />
            <Stop offset="0.16" stopColor={color.blueWash} />
            <Stop offset="0.5" stopColor={color.mist} />
            <Stop offset="1" stopColor={color.paper} />
          </LinearGradient>
        </Defs>
        <Rect width={390} height={844} fill="url(#nightSky)" />
        {/* The stands, tier by tier, closing round the pitch. */}
        <Path d="M0 74 Q195 128 390 74 L390 330 L0 330 Z" fill={color.mist} />
        <Path d="M0 112 Q195 152 390 112 L390 420 L0 420 Z" fill={color.paper} />
        {[0, 1, 2, 3].map((row) => (
          <Path
            key={row}
            d={`M0 ${120 + row * 11} Q195 ${160 + row * 9} 390 ${120 + row * 11}`}
            stroke={color.line}
            strokeOpacity={0.55}
            strokeWidth={4}
            strokeDasharray="5 3"
            fill="none"
          />
        ))}
        <Path d="M0 74 Q195 128 390 74" stroke={color.frost} strokeOpacity={0.5} strokeWidth={2} fill="none" />
        {LAMPS.map((lamp) => (
          <Circle key={`glow${lamp.x}`} cx={lamp.x} cy={lamp.y} r={lamp.r * 4.5} fill={color.cyan} fillOpacity={0.14} />
        ))}
        {LAMPS.map((lamp) => (
          <Circle key={lamp.x} cx={lamp.x} cy={lamp.y} r={lamp.r} fill={color.white} />
        ))}
      </Svg>
    </View>
  );
});

const styles = StyleSheet.create({
  cover: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, pointerEvents: 'none' },
});
