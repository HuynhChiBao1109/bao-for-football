/**
 * logic.md 7.8 IU3: the marks that say a player has instructions. Drawn with
 * plain views, so the token of the lineup pitch and the legend show the same
 * shapes at any size.
 *
 *   man      a ring: he marks one opponent man to man
 *   forward  a triangle pointing up the pitch: he stays forward when the team defends
 *   other    a dot: he has other instructions
 *
 * Which of them a player gets is decided by `instructionMarksOf` (lib/playerInstructions).
 */
import { StyleSheet, View } from 'react-native';
import { color } from '@/theme';

export type InstructionMarkKind = 'man' | 'forward' | 'other';

type InstructionMarkProps = {
  kind: InstructionMarkKind;
  /** Width and height of the mark, in points. */
  size?: number;
  /** Any colour of the theme; cyan reads on the ink band of a token. */
  tint?: string;
};

export function InstructionMark({ kind, size = 6, tint = color.cyan }: InstructionMarkProps) {
  if (kind === 'forward') {
    const half = size / 2;
    return (
      <View
        style={[
          styles.triangle,
          { borderLeftWidth: half, borderRightWidth: half, borderBottomWidth: size, borderBottomColor: tint },
        ]}
      />
    );
  }
  if (kind === 'man') {
    return (
      <View
        style={{
          width: size,
          height: size,
          borderRadius: size / 2,
          borderWidth: Math.max(1.5, size / 4),
          borderColor: tint,
        }}
      />
    );
  }
  const dot = Math.max(3, size - 2);
  return (
    <View style={[styles.dotBox, { width: size, height: size }]}>
      <View style={{ width: dot, height: dot, borderRadius: dot / 2, backgroundColor: tint }} />
    </View>
  );
}

const styles = StyleSheet.create({
  triangle: {
    width: 0,
    height: 0,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
    borderStyle: 'solid',
  },
  dotBox: { alignItems: 'center', justifyContent: 'center' },
});
