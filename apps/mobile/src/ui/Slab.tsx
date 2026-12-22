import { useState, type ReactNode } from 'react';
import { StyleSheet, View, type LayoutChangeEvent, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Polygon } from 'react-native-svg';
import { LEAN } from '@/theme';

/**
 * A flat plane cut at the lean of the club mark. This is the one shape the
 * app uses for emphasis: buttons, tags, the matchday panel.
 *
 * skew       both sides lean (a raised card)
 * leanRight  only the right edge leans
 * leanLeft   only the left edge leans
 * drop       the bottom edge rises to the right by `drop` points
 * rect       no cut
 */
export type SlabShape = 'skew' | 'leanRight' | 'leanLeft' | 'drop' | 'rect';

type SlabProps = {
  shape?: SlabShape;
  fill: string;
  stroke?: string;
  drop?: number;
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
};

function points(shape: SlabShape, w: number, h: number, drop: number) {
  const d = Math.min(h * LEAN, w / 3);
  switch (shape) {
    case 'skew':
      return `${d},0 ${w},0 ${w - d},${h} 0,${h}`;
    case 'leanRight':
      return `0,0 ${w},0 ${w - d},${h} 0,${h}`;
    case 'leanLeft':
      return `${d},0 ${w},0 ${w},${h} 0,${h}`;
    case 'drop':
      return `0,0 ${w},0 ${w},${Math.max(0, h - drop)} 0,${h}`;
    default:
      return `0,0 ${w},0 ${w},${h} 0,${h}`;
  }
}

export function Slab({ shape = 'skew', fill, stroke, drop = 26, style, children }: SlabProps) {
  const [size, setSize] = useState({ w: 0, h: 0 });

  function handleLayout(event: LayoutChangeEvent) {
    const { width, height } = event.nativeEvent.layout;
    if (Math.abs(width - size.w) > 0.5 || Math.abs(height - size.h) > 0.5) {
      setSize({ w: width, h: height });
    }
  }

  return (
    <View style={style} onLayout={handleLayout}>
      {size.w > 0 && size.h > 0 ? (
        <View style={styles.plane}>
          <Svg width={size.w} height={size.h}>
            <Polygon
              points={points(shape, size.w, size.h, drop)}
              fill={fill}
              stroke={stroke}
              strokeWidth={stroke ? 1.5 : 0}
            />
          </Svg>
        </View>
      ) : null}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  plane: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, pointerEvents: 'none' },
});
