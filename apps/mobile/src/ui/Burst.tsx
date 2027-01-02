import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, G, Polygon, RadialGradient, Stop } from 'react-native-svg';
import { color } from '@/theme';

/** Uneven rays (degrees, width in degrees), as a manga artist draws them: no two gaps alike. */
const RAYS = [
  [4, 5], [17, 2], [26, 7], [41, 3], [52, 2], [63, 8], [80, 3], [91, 5], [104, 2], [114, 7], [131, 3], [141, 5],
  [155, 2], [165, 8], [182, 3], [193, 5], [207, 2], [216, 7], [232, 3], [243, 5], [257, 2], [266, 8], [283, 3],
  [294, 5], [307, 2], [317, 7], [334, 3], [345, 5],
] as const;
const INNER = 24;
const OUTER = 100;

function ray(angle: number, spread: number) {
  const at = (degrees: number, radius: number) => {
    const turn = (degrees * Math.PI) / 180;
    return `${(Math.cos(turn) * radius).toFixed(2)},${(Math.sin(turn) * radius).toFixed(2)}`;
  };
  return `${at(angle, INNER)} ${at(angle - spread / 2, OUTER)} ${at(angle + spread / 2, OUTER)}`;
}

/** Focus lines around the one thing that just happened: a card turning over. */
export const Burst = memo(function Burst({ size, tone = 'cyan' }: { size: number; tone?: 'cyan' | 'gold' }) {
  const tint = color[tone];
  const id = `burst${tone}`;
  return (
    <View style={[styles.burst, { width: size, height: size, marginLeft: -size / 2, marginTop: -size / 2 }]}>
      <Svg width={size} height={size} viewBox="-100 -100 200 200">
        <Defs>
          {/* One gradient for all rays, in the space of the drawing: bright at the card, gone at the rim. */}
          <RadialGradient id={id} gradientUnits="userSpaceOnUse" cx="0" cy="0" r={OUTER}>
            <Stop offset="0" stopColor={tint} stopOpacity={0.75} />
            <Stop offset="0.45" stopColor={tint} stopOpacity={0.4} />
            <Stop offset="1" stopColor={tint} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Circle r={OUTER} fill={`url(#${id})`} fillOpacity={0.45} />
        <G fill={`url(#${id})`}>
          {RAYS.map(([angle, spread]) => (
            <Polygon key={angle} points={ray(angle, spread)} />
          ))}
        </G>
      </Svg>
    </View>
  );
});

const styles = StyleSheet.create({
  burst: { position: 'absolute', left: '50%', top: '50%', pointerEvents: 'none' },
});
