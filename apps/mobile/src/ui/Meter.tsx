import { useState } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { color, type ColorName } from '@/theme';
import { EASE_OUT, useOnce, useReducedMotion } from './motion';

function Fill({ width, height, tone }: { width: number; height: number; tone: ColorName }) {
  const run = useOnce(700, { delay: 120, easing: EASE_OUT });
  const still = useReducedMotion();
  return (
    <Animated.View
      style={{
        width,
        height,
        backgroundColor: color[tone],
        transform: [{ translateX: still ? 0 : run.interpolate({ inputRange: [0, 1], outputRange: [-width, 0] }) }],
      }}
    />
  );
}

/** A flat progress bar that fills up when it appears. value is 0 to 1. */
export function Meter({
  value,
  tone = 'cyan',
  track = 'line',
  height = 6,
}: {
  value: number;
  tone?: ColorName;
  track?: ColorName;
  height?: number;
}) {
  const [room, setRoom] = useState(0);
  const clamped = Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0));
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 100, now: Math.round(clamped * 100) }}
      onLayout={(event) => setRoom(event.nativeEvent.layout.width)}
      style={[styles.track, { height, backgroundColor: color[track] }]}
    >
      {room > 0 ? <Fill width={room * clamped} height={height} tone={tone} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  track: { overflow: 'hidden', alignSelf: 'stretch' },
});
