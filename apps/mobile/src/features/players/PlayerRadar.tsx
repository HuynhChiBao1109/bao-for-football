import { useState } from 'react';
import { StyleSheet, View, type LayoutChangeEvent, type ViewStyle } from 'react-native';
import Svg, { Circle, Line, Polygon } from 'react-native-svg';
import { useT } from '@/i18n';
import { color } from '@/theme';
import { Txt } from '@/ui';
import type { RadarAxis } from './playerDisplay';

const LABEL_GUTTER = 78;
const LABEL_HEIGHT = 40;
const MAX_RADIUS = 112;
/** A value this low still draws a visible corner (same floor as the web radar). */
const FLOOR = 12;

function pointAt(index: number, total: number, radius: number, cx: number, cy: number) {
  const angle = ((-90 + (360 / total) * index) * Math.PI) / 180;
  return { x: cx + Math.cos(angle) * radius, y: cy + Math.sin(angle) * radius };
}

function ring(total: number, radius: number, cx: number, cy: number) {
  return Array.from({ length: total }, (_, index) => {
    const point = pointAt(index, total, radius, cx, cy);
    return `${point.x.toFixed(1)},${point.y.toFixed(1)}`;
  }).join(' ');
}

/** Where an axis label sits around the hexagon, so it never covers the shape. */
function labelBox(index: number, total: number, radius: number, cx: number, cy: number, width: number): ViewStyle {
  const point = pointAt(index, total, radius + 8, cx, cy);
  const dx = point.x - cx;
  if (Math.abs(dx) < 1) {
    const above = point.y < cy;
    return {
      left: cx - 60,
      width: 120,
      top: above ? point.y - LABEL_HEIGHT : point.y,
      alignItems: 'center',
    };
  }
  if (dx > 0) {
    return { left: point.x, width: width - point.x, top: point.y - LABEL_HEIGHT / 2, alignItems: 'flex-start' };
  }
  return { left: 0, width: point.x, top: point.y - LABEL_HEIGHT / 2, alignItems: 'flex-end' };
}

/**
 * Six group averages on one shape. Every corner carries its own name, value
 * and rank letter, so nothing is read from colour alone.
 */
export function PlayerRadar({ axes }: { axes: RadarAxis[] }) {
  const t = useT();
  const [width, setWidth] = useState(0);

  function handleLayout(event: LayoutChangeEvent) {
    const next = Math.round(event.nativeEvent.layout.width);
    if (next !== width) setWidth(next);
  }

  const total = axes.length;
  const radius = Math.max(48, Math.min(MAX_RADIUS, (width - LABEL_GUTTER * 2) / 1.74));
  const height = radius * 2 + LABEL_HEIGHT * 2 + 16;
  const cx = width / 2;
  const cy = height / 2;
  const shape = axes
    .map((axis, index) => {
      const share = Math.max(FLOOR, Math.min(100, axis.value)) / 100;
      const point = pointAt(index, total, radius * share, cx, cy);
      return `${point.x.toFixed(1)},${point.y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={t('players.radar.a11y', {
        axes: axes
          .map((axis) => t('players.radar.axisA11y', { label: axis.label, value: axis.value, grade: axis.rank }))
          .join('. '),
      })}
      onLayout={handleLayout}
      style={[styles.wrap, { height }]}
    >
      {width > 0 && total > 2 ? (
        <>
          <Svg width={width} height={height}>
            <Polygon points={ring(total, radius, cx, cy)} fill={color.mist} stroke={color.line} strokeWidth={1} />
            <Polygon points={ring(total, radius * 0.5, cx, cy)} fill="none" stroke={color.line} strokeWidth={1} />
            {axes.map((axis, index) => {
              const end = pointAt(index, total, radius, cx, cy);
              return (
                <Line key={axis.key} x1={cx} y1={cy} x2={end.x} y2={end.y} stroke={color.line} strokeWidth={1} />
              );
            })}
            <Polygon
              points={shape}
              fill={color.cyan}
              fillOpacity={0.3}
              stroke={color.cyanInk}
              strokeWidth={2}
              strokeLinejoin="round"
            />
            {axes.map((axis, index) => {
              const share = Math.max(FLOOR, Math.min(100, axis.value)) / 100;
              const point = pointAt(index, total, radius * share, cx, cy);
              return (
                <Circle
                  key={axis.key}
                  cx={point.x}
                  cy={point.y}
                  r={3.5}
                  fill={color.cyanInk}
                  stroke={color.paper}
                  strokeWidth={1.5}
                />
              );
            })}
          </Svg>
          {axes.map((axis, index) => (
            <View key={axis.key} style={[styles.label, labelBox(index, total, radius, cx, cy, width)]}>
              <Txt variant="micro" tone="ash" numberOfLines={1}>
                {axis.label}
              </Txt>
              <View style={styles.value}>
                <Txt variant="figure">{axis.value}</Txt>
                <Txt variant="figureSm" tone="ash">
                  {axis.rank}
                </Txt>
              </View>
            </View>
          ))}
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignSelf: 'stretch' },
  label: { position: 'absolute', height: LABEL_HEIGHT, justifyContent: 'center', pointerEvents: 'none' },
  value: { flexDirection: 'row', alignItems: 'baseline', gap: 4 },
});
