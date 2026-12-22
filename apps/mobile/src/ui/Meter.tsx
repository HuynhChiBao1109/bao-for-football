import { StyleSheet, View } from 'react-native';
import { color, type ColorName } from '@/theme';

/** A flat progress bar. value is 0 to 1. */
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
  const clamped = Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0));
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 100, now: Math.round(clamped * 100) }}
      style={[styles.track, { height, backgroundColor: color[track] }]}
    >
      <View style={{ width: `${clamped * 100}%`, height, backgroundColor: color[tone] }} />
    </View>
  );
}

const styles = StyleSheet.create({
  track: { overflow: 'hidden', alignSelf: 'stretch' },
});
