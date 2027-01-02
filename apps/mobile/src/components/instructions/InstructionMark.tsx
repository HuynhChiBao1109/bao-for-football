/**
 * logic.md 7.8 IU3: the marks that say a player has instructions. Drawn with
 * plain views, so the token of the lineup pitch and the legend show the same
 * shapes at any size. Three shapes, so one is not taken for another:
 *
 *   man      a ring, hollow: he marks one opponent man to man
 *   forward  a triangle pointing up the pitch: he stays forward when the team defends
 *   other    a dot, solid and smaller than the ring: he has other instructions
 *
 * Each is drawn inside a circle `size` wide, so one round pad holds any of them.
 * Which of them a player gets is decided by `instructionMarksOf` (lib/playerInstructions).
 */
import { StyleSheet, View } from 'react-native';
import { color } from '@/theme';

export type InstructionMarkKind = 'man' | 'forward' | 'other';

type InstructionMarkProps = {
  kind: InstructionMarkKind;
  /** The circle the mark is drawn in: its width, in points. */
  size?: number;
  /** Any colour of the theme. Cyan reads on ink, and is not taken for a figure of the shirt number. */
  tint?: string;
  /**
   * The width of a round ink pad under the mark: its dark edge, where the ground is
   * not ink (the cyan of a disc). Left out: the mark alone, for an ink ground.
   */
  pad?: number;
};

export function InstructionMark({ kind, size = 8, tint = color.cyan, pad }: InstructionMarkProps) {
  const mark = (
    <View style={[styles.box, kind === 'forward' ? styles.boxTop : null, { width: size, height: size }]}>
      <MarkShape kind={kind} size={size} tint={tint} />
    </View>
  );
  if (!pad) return mark;
  return <View style={[styles.box, styles.pad, { width: pad, height: pad, borderRadius: pad / 2 }]}>{mark}</View>;
}

function MarkShape({ kind, size, tint }: { kind: InstructionMarkKind; size: number; tint: string }) {
  if (kind === 'forward') {
    // Its three corners lie on the circle: the point at the top, the base a quarter under the middle.
    const half = size * 0.4375;
    return (
      <View
        style={[
          styles.triangle,
          { borderLeftWidth: half, borderRightWidth: half, borderBottomWidth: size * 0.75, borderBottomColor: tint },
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
  // Solid, and smaller than the ring: the two round marks differ by more than the hole.
  const dot = size * 0.75;
  return <View style={{ width: dot, height: dot, borderRadius: dot / 2, backgroundColor: tint }} />;
}

const styles = StyleSheet.create({
  box: { alignItems: 'center', justifyContent: 'center' },
  boxTop: { justifyContent: 'flex-start' },
  pad: { backgroundColor: color.deep },
  triangle: {
    width: 0,
    height: 0,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
    borderStyle: 'solid',
  },
});
