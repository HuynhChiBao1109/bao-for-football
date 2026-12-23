/**
 * logic.md 7.8 IU6: while the coach's side is without the ball, a thin dashed
 * line from each of its man-markers to the opponent he marks. Drawn under the
 * players, in the pitch's own coordinates (the same as PlayerTokens).
 *
 * It is drawn on every animation frame like the players it follows: a handful
 * of lines at most (PI10 allows four man-marking orders).
 */
import { StyleSheet } from 'react-native';
import Svg, { Line } from 'react-native-svg';
import type { MarkingPair } from '@/lib/matchMarking';
import { color } from '@/theme';
import type { MatchPitchPlayer } from '@/types';

/** The side whose orders are shown, and its marker and target pairs. */
export type MatchMarking = { side: 'home' | 'away'; pairs: readonly MarkingPair[] };

type MarkingLinesProps = {
  marking: MatchMarking;
  homePlayers: readonly MatchPitchPlayer[];
  awayPlayers: readonly MatchPitchPlayer[];
  width: number;
  height: number;
  mirrorY: boolean;
};

function clampPercent(value: number) {
  return Math.max(0, Math.min(100, Number(value) || 0));
}

export function MarkingLines({ marking, homePlayers, awayPlayers, width, height, mirrorY }: MarkingLinesProps) {
  const own = marking.side === 'home' ? homePlayers : awayPlayers;
  const theirs = marking.side === 'home' ? awayPlayers : homePlayers;
  const px = (player: MatchPitchPlayer) => (clampPercent(player.x) / 100) * width;
  const py = (player: MatchPitchPlayer) => (clampPercent(mirrorY ? 100 - player.y : player.y) / 100) * height;

  const lines = marking.pairs.flatMap((pair) => {
    const marker = own.find((player) => String(player.id) === pair.markerId);
    const target = theirs.find((player) => String(player.id) === pair.targetId);
    return marker && target ? [{ key: pair.markerId, marker, target }] : [];
  });
  if (!lines.length) return null;

  return (
    <Svg width={width} height={height} style={styles.layer}>
      {lines.map(({ key, marker, target }) => (
        <Line
          key={key}
          x1={px(marker)}
          y1={py(marker)}
          x2={px(target)}
          y2={py(target)}
          stroke={color.white}
          strokeOpacity={0.75}
          strokeWidth={1.25}
          strokeDasharray="4 4"
          strokeLinecap="round"
        />
      ))}
    </Svg>
  );
}

const styles = StyleSheet.create({
  layer: { position: 'absolute', left: 0, top: 0, pointerEvents: 'none' },
});
