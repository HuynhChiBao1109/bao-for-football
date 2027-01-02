import { useId, useState, type ReactNode } from 'react';
import { Animated, StyleSheet, View, type LayoutChangeEvent, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { ClipPath, Defs, G, Image as SvgImage, Line, LinearGradient, Polygon, Stop } from 'react-native-svg';
import { color, LEAN } from '@/theme';
import { useOnce, useReducedMotion } from './motion';

/**
 * A plane cut at the lean of the mark. This is the one shape the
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
  /** A lit neon edge with its light around it: only for what should be seen first. */
  glow?: boolean;
  /** Speed lines behind the content, as in a manga panel. One plane per screen. */
  speed?: boolean;
  /** Picture that fills the plane (lib/uiArt), dark on the left where the words are. It takes the place of the speed lines. */
  art?: number | null;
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

/** Room around the plane for the light (points). */
const HALO = 14;
/** Many faint strokes, each a little narrower: together they fade like light, without a blur filter. */
const HALO_RINGS = [26, 22, 18, 14, 11, 8, 5].map((width, index) => ({ width, opacity: 0.035 + index * 0.012 }));

/** Speed lines: x of the top end (share of the width), thickness and strength. Uneven on purpose. */
const SPEED_LINES = [
  { x: 0.5, width: 3, opacity: 0.1 },
  { x: 0.58, width: 16, opacity: 0.07 },
  { x: 0.69, width: 2, opacity: 0.28 },
  { x: 0.76, width: 34, opacity: 0.1 },
  { x: 0.88, width: 5, opacity: 0.2 },
  { x: 0.95, width: 22, opacity: 0.14 },
  { x: 1.04, width: 3, opacity: 0.34 },
];
/** They fall faster than the edge leans, so the panel looks like it is moving. */
const SPEED_LEAN = 0.62;

/** They rush in along their own slope when the panel appears, then hold still. */
function SpeedLines({ width, height, outline }: { width: number; height: number; outline: string }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  const still = useReducedMotion();
  const rush = useOnce(620, { delay: 80 });
  const run = height * SPEED_LEAN;
  const motion = {
    opacity: rush,
    transform: [
      { translateX: rush.interpolate({ inputRange: [0, 1], outputRange: [run * 1.4, 0] }) },
      { translateY: rush.interpolate({ inputRange: [0, 1], outputRange: [-height * 1.4, 0] }) },
    ],
  };
  return (
    <View style={styles.lines}>
      <Animated.View style={still ? null : motion}>
        <Svg width={width} height={height}>
          <Defs>
            <LinearGradient id={`line${id}`} x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={color.cyan} stopOpacity={1} />
              <Stop offset="1" stopColor={color.cyan} stopOpacity={0} />
            </LinearGradient>
            <ClipPath id={`edge${id}`}>
              <Polygon points={outline} />
            </ClipPath>
          </Defs>
          <G clipPath={`url(#edge${id})`}>
            {SPEED_LINES.map((line) => {
              const top = line.x * width;
              return (
                <Polygon
                  key={line.x}
                  points={`${top},0 ${top + line.width},0 ${top - run + line.width * 0.4},${height} ${top - run},${height}`}
                  fill={`url(#line${id})`}
                  fillOpacity={line.opacity}
                />
              );
            })}
          </G>
        </Svg>
      </Animated.View>
    </View>
  );
}

export function Slab({ shape = 'skew', fill, stroke, drop = 26, glow, speed, art, style, children }: SlabProps) {
  const [size, setSize] = useState({ w: 0, h: 0 });
  // react-native-svg finds a gradient by its id: letters and digits only.
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');

  function handleLayout(event: LayoutChangeEvent) {
    const { width, height } = event.nativeEvent.layout;
    if (Math.abs(width - size.w) > 0.5 || Math.abs(height - size.h) > 0.5) {
      setSize({ w: width, h: height });
    }
  }

  const outline = points(shape, size.w, size.h, drop);

  return (
    <View style={style} onLayout={handleLayout}>
      {size.w > 0 && size.h > 0 ? (
        <View style={glow ? styles.planeLit : styles.plane}>
          <Svg
            width={size.w + (glow ? HALO * 2 : 0)}
            height={size.h + (glow ? HALO * 2 : 0)}
            viewBox={glow ? `${-HALO} ${-HALO} ${size.w + HALO * 2} ${size.h + HALO * 2}` : undefined}
          >
            {speed || art ? (
              <Defs>
                <LinearGradient id={`veil${id}`} x1="0" y1="0" x2="1" y2="0">
                  <Stop offset="0" stopColor={color.deep} stopOpacity={0.82} />
                  <Stop offset="0.5" stopColor={color.deep} stopOpacity={0.6} />
                  <Stop offset="0.85" stopColor={color.deep} stopOpacity={0} />
                </LinearGradient>
                <ClipPath id={`clip${id}`}>
                  <Polygon points={outline} />
                </ClipPath>
              </Defs>
            ) : null}
            {glow
              ? HALO_RINGS.map((ring) => (
                  <Polygon
                    key={ring.width}
                    points={outline}
                    fill="none"
                    stroke={color.cyan}
                    strokeOpacity={ring.opacity}
                    strokeWidth={ring.width}
                    strokeLinejoin="round"
                  />
                ))
              : null}
            <Polygon
              points={outline}
              fill={fill}
              stroke={glow ? color.cyan : stroke}
              strokeWidth={glow || stroke ? 1.5 : 0}
            />
            {speed || art ? (
              <G clipPath={`url(#clip${id})`}>
                {art ? (
                  <>
                    <SvgImage href={art} width={size.w} height={size.h} preserveAspectRatio="xMaxYMid slice" />
                    <Polygon points={outline} fill={`url(#veil${id})`} />
                  </>
                ) : null}
                {shape === 'drop' ? (
                  <Line x1={0} y1={size.h} x2={size.w} y2={Math.max(0, size.h - drop)} stroke={color.cyan} strokeWidth={5} />
                ) : null}
              </G>
            ) : null}
          </Svg>
          {speed && !art ? <SpeedLines width={size.w} height={size.h} outline={outline} /> : null}
        </View>
      ) : null}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  lines: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, overflow: 'hidden' },
  plane: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, pointerEvents: 'none' },
  planeLit: { position: 'absolute', left: -HALO, right: -HALO, top: -HALO, bottom: -HALO, pointerEvents: 'none' },
});
