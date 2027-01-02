import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Defs, LinearGradient, Path, Polygon, Rect, Stop } from 'react-native-svg';
import { color, gradeTint, type GradeTint } from '@/theme';

/** Room around the plate for its light. */
const HALO = 8;

/**
 * The metal plate behind a player in the list and behind his portrait: dark where the words are,
 * lit on the side of the picture, two corners cut off. `over` draws only the frame and the veil,
 * for on top of a picture.
 */
export const CardMetal = memo(function CardMetal({
  width,
  height,
  tint,
  cut = 10,
  lit,
  over,
}: {
  width: number;
  height: number;
  tint: GradeTint;
  cut?: number;
  lit?: boolean;
  over?: boolean;
}) {
  const metal = gradeTint[tint];
  const shape = `${cut},0 ${width},0 ${width},${height - cut} ${width - cut},${height} 0,${height} 0,${cut}`;
  const id = `${tint}${Math.round(width)}x${Math.round(height)}`;
  const light = lit ? color.cyan : metal.edge;
  return (
    <View style={styles.plate}>
      <Svg width={width + HALO * 2} height={height + HALO * 2} viewBox={`${-HALO} ${-HALO} ${width + HALO * 2} ${height + HALO * 2}`}>
        <Defs>
          <LinearGradient id={`metal${id}`} x1="0" y1="0" x2="1" y2="0.35">
            <Stop offset="0" stopColor={metal.dark} />
            <Stop offset="0.45" stopColor={metal.dark} />
            <Stop offset="1" stopColor={metal.base} />
          </LinearGradient>
          <LinearGradient id={`veil${id}`} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={metal.dark} stopOpacity={0} />
            <Stop offset="0.5" stopColor={metal.dark} stopOpacity={0.85} />
            <Stop offset="1" stopColor={metal.dark} stopOpacity={1} />
          </LinearGradient>
        </Defs>
        {over ? (
          <Rect x={0} y={height * 0.5} width={width - cut} height={height * 0.5} fill={`url(#veil${id})`} />
        ) : (
          <>
            {[12, 7, 3].map((ring, index) => (
              <Polygon
                key={ring}
                points={shape}
                fill="none"
                stroke={light}
                strokeWidth={ring}
                strokeOpacity={(lit ? 0.22 : 0.05) + index * (lit ? 0.15 : 0.05)}
              />
            ))}
            <Polygon points={shape} fill={`url(#metal${id})`} />
            {/* Speed lines on the lit side. */}
            {[0.5, 0.64, 0.78, 0.92].map((at) => (
              <Path
                key={at}
                d={`M${width * at} ${height - 1} L${Math.min(width - 1, width * at + height * 0.5)} ${Math.max(1, height - Math.min(height * 0.5, (width - 1 - width * at) ) * 2)}`}
                stroke={metal.edge}
                strokeOpacity={0.22}
                strokeWidth={2}
              />
            ))}
          </>
        )}
        <Polygon points={shape} fill="none" stroke={lit ? color.cyanInk : metal.edge} strokeWidth={lit ? 2.5 : 1.5} />
      </Svg>
    </View>
  );
});

const styles = StyleSheet.create({
  plate: { position: 'absolute', left: -HALO, top: -HALO, pointerEvents: 'none' },
});
