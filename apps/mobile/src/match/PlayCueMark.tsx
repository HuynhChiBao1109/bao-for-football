/** logic.md 21.4 TD11, TD12: the leg swung before a driven shot, the look up before a long pass. */
import { StyleSheet, View } from 'react-native';
import { color } from '@/theme';
import type { PlayerCue } from '@/types';
import { getCueDrawing } from './playCues';

/** Drawn in the player's slot, under his shirt, on the animation frames the cue lasts. */
export function PlayCueMark({ cue, size, mirrorY }: { cue: PlayerCue; size: number; mirrorY: boolean }) {
  const drawing = getCueDrawing(cue);
  if (drawing.opacity <= 0) return null;
  // Metre space and the drawing have the same scale both ways.
  const angle = Math.atan2(mirrorY ? -cue.y : cue.y, cue.x) + (drawing.turn * Math.PI) / 180;
  const reach = drawing.along * size;
  const isLeg = cue.kind === 'swing';
  const long = isLeg ? size * 0.66 : size * 0.4;
  const wide = isLeg ? size * 0.36 : size * 0.62;

  return (
    <View
      style={[
        styles.part,
        isLeg ? styles.leg : styles.look,
        {
          width: long,
          height: wide,
          left: size / 2 - long / 2,
          top: size / 2 - wide / 2,
          borderRadius: isLeg ? wide / 2 : 0,
          opacity: drawing.opacity,
          transform: [
            { translateX: Math.cos(angle) * reach },
            { translateY: Math.sin(angle) * reach },
            { rotate: `${angle}rad` },
          ],
        },
        isLeg
          ? null
          : {
              // A wedge that points where he looks.
              width: 0,
              height: 0,
              left: size / 2 - long / 2,
              borderLeftWidth: long,
              borderTopWidth: wide / 2,
              borderBottomWidth: wide / 2,
            },
      ]}
    />
  );
}

const styles = StyleSheet.create({
  part: { position: 'absolute', pointerEvents: 'none' },
  leg: { backgroundColor: color.white, borderWidth: 1, borderColor: color.deep },
  look: { borderLeftColor: color.white, borderTopColor: 'transparent', borderBottomColor: 'transparent' },
});
