import { memo } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import Svg, { Circle, G, Line, Path, Rect } from 'react-native-svg';
import { color } from '@/theme';
import { EASE_IN_OUT, useLoop } from './motion';

/*
 * The grass and its markings, drawn once per pitch size and never again: the
 * players and the ball move in layers above it.
 *
 * Geometry is the engine's (and the web's): the pitch box is 0..100 both ways,
 * the lines sit 4 units in, the goal mouth runs from x 41.5 to 58.5.
 */

const EDGE = 4;
const FAR = 100 - EDGE;
const BANDS = 10;
/**
 * The engine's penalty area (logic.md 16.4), so a foul given as a penalty is
 * also inside the lines on screen: 40.32 × 16.5 m, with x 100 = 68 m and y 100 = 105 m.
 */
const PENALTY = { left: 50 - 20.16 / 0.68, right: 50 + 20.16 / 0.68, depth: 16.5 / 1.05 };
const SIX_YARD = { left: 36, right: 64, depth: 6.4 };
/** 11 m from the goal line. */
const SPOT_Y = EDGE + 11 / 1.05;
const GOAL = { left: 41.5, right: 58.5, depth: 2.4 };
/** The centre circle and the penalty arcs: 9.15 m on a pitch 68 m across. */
const CIRCLE_SHARE = (9.15 / 68) * ((FAR - EDGE) / 100);
const CORNER_SHARE = (1.2 / 68) * ((FAR - EDGE) / 100);

/** Daylight grass is light: the lines are drawn nearly solid so they stay white on it. */
const LINE_OPACITY = 0.9;
const NET_LINES = [0.2, 0.4, 0.6, 0.8];

function Goal({ width, height, top }: { width: number; height: number; top: boolean }) {
  const left = (GOAL.left / 100) * width;
  const right = (GOAL.right / 100) * width;
  const depth = (GOAL.depth / 100) * height;
  const line = ((top ? EDGE : FAR) / 100) * height;
  const back = top ? line - depth : line + depth;
  const netTop = Math.min(line, back);

  return (
    <G>
      <Rect
        x={left}
        y={netTop}
        width={right - left}
        height={depth}
        fill={color.deep}
        fillOpacity={0.38}
        stroke={color.white}
        strokeOpacity={0.55}
        strokeWidth={1}
      />
      {NET_LINES.map((share) => {
        const x = left + (right - left) * share;
        return (
          <Line
            key={share}
            x1={x}
            y1={netTop}
            x2={x}
            y2={netTop + depth}
            stroke={color.white}
            strokeOpacity={0.28}
            strokeWidth={1}
          />
        );
      })}
      <Line
        x1={left}
        y1={(line + back) / 2}
        x2={right}
        y2={(line + back) / 2}
        stroke={color.white}
        strokeOpacity={0.28}
        strokeWidth={1}
      />
      {/* The crossbar on the goal line, with the two posts. */}
      <Line x1={left} y1={line} x2={right} y2={line} stroke={color.white} strokeWidth={2.6} strokeLinecap="round" />
      <Circle cx={left} cy={line} r={2.4} fill={color.white} />
      <Circle cx={right} cy={line} r={2.4} fill={color.white} />
    </G>
  );
}

export const PitchSurface = memo(function PitchSurface({ width, height }: { width: number; height: number }) {
  const x = (value: number) => (value / 100) * width;
  const y = (value: number) => (value / 100) * height;
  const band = height / BANDS;
  const circle = CIRCLE_SHARE * width;
  const corner = Math.max(4, CORNER_SHARE * width);
  const centerX = x(50);

  /** The "D": the part of the circle round the penalty spot that lies outside the box. */
  const arc = (top: boolean) => {
    const spot = y(top ? SPOT_Y : 100 - SPOT_Y);
    const boxEdge = y(top ? EDGE + PENALTY.depth : FAR - PENALTY.depth);
    const reach = Math.abs(boxEdge - spot);
    if (reach >= circle) return null;
    const half = Math.sqrt(circle * circle - reach * reach);
    return `M ${centerX - half} ${boxEdge} A ${circle} ${circle} 0 0 ${top ? 0 : 1} ${centerX + half} ${boxEdge}`;
  };
  const topArc = arc(true);
  const bottomArc = arc(false);

  return (
    <View style={styles.fill}>
      <Svg width={width} height={height}>
        <Rect x={0} y={0} width={width} height={height} fill={color.grass} />
        {Array.from({ length: BANDS / 2 }, (_, index) => (
          <Rect key={index} x={0} y={(index * 2 + 1) * band} width={width} height={band} fill={color.grassDark} />
        ))}

        <G stroke={color.white} strokeOpacity={LINE_OPACITY} strokeWidth={1.5} fill="none">
          <Rect x={x(EDGE)} y={y(EDGE)} width={x(FAR - EDGE)} height={y(FAR - EDGE)} />
          <Line x1={x(EDGE)} y1={y(50)} x2={x(FAR)} y2={y(50)} />
          <Circle cx={centerX} cy={y(50)} r={circle} />

          <Rect
            x={x(PENALTY.left)}
            y={y(EDGE)}
            width={x(PENALTY.right - PENALTY.left)}
            height={y(PENALTY.depth)}
          />
          <Rect
            x={x(PENALTY.left)}
            y={y(FAR - PENALTY.depth)}
            width={x(PENALTY.right - PENALTY.left)}
            height={y(PENALTY.depth)}
          />
          <Rect
            x={x(SIX_YARD.left)}
            y={y(EDGE)}
            width={x(SIX_YARD.right - SIX_YARD.left)}
            height={y(SIX_YARD.depth)}
          />
          <Rect
            x={x(SIX_YARD.left)}
            y={y(FAR - SIX_YARD.depth)}
            width={x(SIX_YARD.right - SIX_YARD.left)}
            height={y(SIX_YARD.depth)}
          />
          {topArc ? <Path d={topArc} /> : null}
          {bottomArc ? <Path d={bottomArc} /> : null}

          <Path d={`M ${x(EDGE) + corner} ${y(EDGE)} A ${corner} ${corner} 0 0 1 ${x(EDGE)} ${y(EDGE) + corner}`} />
          <Path d={`M ${x(FAR) - corner} ${y(EDGE)} A ${corner} ${corner} 0 0 0 ${x(FAR)} ${y(EDGE) + corner}`} />
          <Path d={`M ${x(EDGE) + corner} ${y(FAR)} A ${corner} ${corner} 0 0 0 ${x(EDGE)} ${y(FAR) - corner}`} />
          <Path d={`M ${x(FAR) - corner} ${y(FAR)} A ${corner} ${corner} 0 0 1 ${x(FAR)} ${y(FAR) - corner}`} />
        </G>

        <G fill={color.white} fillOpacity={LINE_OPACITY}>
          <Circle cx={centerX} cy={y(50)} r={2} />
          <Circle cx={centerX} cy={y(SPOT_Y)} r={1.8} />
          <Circle cx={centerX} cy={y(100 - SPOT_Y)} r={1.8} />
        </G>

        <Goal width={width} height={height} top />
        <Goal width={width} height={height} top={false} />
      </Svg>
    </View>
  );
});

/**
 * The players' tunnel, on the right touchline at halfway: that is where the
 * engine walks both teams at half-time. It lights up while they do.
 */
export const Tunnel = memo(function Tunnel({
  width,
  height,
  active,
}: {
  width: number;
  height: number;
  active: boolean;
}) {
  const glow = useLoop(active, 1100, { yoyo: true, easing: EASE_IN_OUT });
  const mouthWidth = Math.max(6, (EDGE / 100) * width - 3);
  const mouthHeight = 0.1 * height;
  const top = height / 2 - mouthHeight / 2;

  return (
    <>
      {active ? (
        <Animated.View
          style={[
            styles.tunnelGlow,
            {
              top: top - mouthHeight * 0.1,
              right: mouthWidth,
              width: mouthWidth * 2.4,
              height: mouthHeight * 1.2,
              opacity: glow.interpolate({ inputRange: [0, 1], outputRange: [0.12, 0.34] }),
            },
          ]}
        />
      ) : null}
      <View
        style={[
          styles.tunnel,
          { top, width: mouthWidth, height: mouthHeight, borderColor: active ? color.white : color.deepDown },
        ]}
      />
    </>
  );
});

const styles = StyleSheet.create({
  fill: { position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, pointerEvents: 'none' },
  tunnel: {
    position: 'absolute',
    right: 0,
    backgroundColor: color.deep,
    borderWidth: 1,
    borderRightWidth: 0,
    borderTopLeftRadius: 2,
    borderBottomLeftRadius: 2,
    pointerEvents: 'none',
  },
  tunnelGlow: { position: 'absolute', backgroundColor: color.white, pointerEvents: 'none' },
});
