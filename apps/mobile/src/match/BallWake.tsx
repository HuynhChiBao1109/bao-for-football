import { StyleSheet, View } from 'react-native';
import type { BallWakePoint } from '@/hooks/useMatchMotion';
import { color } from '@/theme';
import { ballFlight, ballPoint } from './pitchLayout';

type BallWakeProps = {
  /** Where the ball has just been, oldest first. */
  wake: readonly BallWakePoint[] | null;
  /** Where a clearance in the air comes down, in pitch units. */
  landing: { x: number; y: number } | null;
  /** Size of the pitch box, in points. */
  width: number;
  height: number;
  /** Diameter of the ball. */
  size: number;
  mirrorY: boolean;
};

/**
 * logic.md 25.51 CB10: what makes a clearance or a cut-out easy to follow. A
 * few white dots where the ball has just been, as high as it was there, and a
 * thin ring on the grass where it will come down. Plain views moved by
 * transforms: this draws on every animation frame.
 */
export function BallWake({ wake, landing, width, height, size, mirrorY }: BallWakeProps) {
  if (!wake?.length && !landing) return null;
  const box = { width, height, mirrorY };
  const ringSize = size * 2.2;
  const ringAt = landing ? ballPoint({ ...landing, ...box, size: ringSize }) : null;

  return (
    <>
      {ringAt ? (
        <View
          style={[
            styles.ring,
            {
              width: ringSize,
              height: ringSize,
              borderRadius: ringSize / 2,
              transform: [{ translateX: ringAt.x - ringSize / 2 }, { translateY: ringAt.y - ringSize / 2 }],
            },
          ]}
        />
      ) : null}
      {wake?.map((point, index) => {
        const centre = ballPoint({ x: point.x, y: point.y, ...box, size });
        const { rise } = ballFlight({ centreX: centre.x, centreY: centre.y, width, size, metres: point.height });
        const dot = size * (0.25 + 0.35 * point.fresh);
        return (
          <View
            key={index}
            style={[
              styles.dot,
              {
                width: dot,
                height: dot,
                borderRadius: dot / 2,
                opacity: 0.4 * point.fresh,
                transform: [{ translateX: centre.x - dot / 2 }, { translateY: centre.y - rise - dot / 2 }],
              },
            ]}
          />
        );
      })}
    </>
  );
}

const styles = StyleSheet.create({
  // On the grass: under the players.
  ring: {
    position: 'absolute',
    left: 0,
    top: 0,
    zIndex: 1,
    borderWidth: 1.5,
    borderColor: color.white,
    opacity: 0.4,
    pointerEvents: 'none',
  },
  // Over the players, under the ball.
  dot: {
    position: 'absolute',
    left: 0,
    top: 0,
    zIndex: 11,
    backgroundColor: color.white,
    pointerEvents: 'none',
  },
});
