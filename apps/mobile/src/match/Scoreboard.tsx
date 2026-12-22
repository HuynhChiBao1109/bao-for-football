import { memo } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { KitShirt } from '@/components/KitShirt';
import { useT } from '@/i18n';
import { color, LEAN, space } from '@/theme';
import { Tut } from '@/tutorial/targets';
import type { KitDesign, MatchSnapshot } from '@/types';
import { Slab, Txt } from '@/ui';
import { getMatchStatus, type MatchStatusCode } from './matchEvents';
import { EASE_IN_OUT, useLoop } from './motion';

const FACE_HEIGHT = 56;
/** The shirt each side wears on the pitch, next to its name. */
const SHIRT_SIZE = 30;
/** The white cut between the two sides, in points. */
const CUT = 3;

/** Names and score. It only draws again when a goal goes in. */
const ScoreFace = memo(function ScoreFace({
  homeTeamName,
  awayTeamName,
  homeScore,
  awayScore,
  homeKit,
  awayKit,
}: {
  homeTeamName: string;
  awayTeamName: string;
  homeScore: number;
  awayScore: number;
  homeKit?: KitDesign | null;
  awayKit?: KitDesign | null;
}) {
  const t = useT();
  return (
    <View
      accessible
      accessibilityLabel={`${homeTeamName} ${homeScore}, ${awayTeamName} ${awayScore}`}
      style={styles.face}
    >
      <Slab shape="leanRight" fill={color.cyan} style={[styles.side, styles.home]}>
        {homeKit ? (
          <KitShirt kit={homeKit} size={SHIRT_SIZE} label={t('match.scoreboard.kitA11y', { team: homeTeamName })} />
        ) : null}
        <Txt
          variant="h3"
          tone="ink"
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.72}
          style={styles.name}
        >
          {homeTeamName}
        </Txt>
        <Txt variant="h1" tone="ink" style={styles.score}>
          {homeScore}
        </Txt>
      </Slab>
      <Slab shape="leanLeft" fill={color.ink} style={[styles.side, styles.away]}>
        <Txt variant="h1" tone="white" style={styles.score}>
          {awayScore}
        </Txt>
        <Txt
          variant="h3"
          tone="white"
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.72}
          style={[styles.name, styles.awayName]}
        >
          {awayTeamName}
        </Txt>
        {awayKit ? (
          <KitShirt
            kit={awayKit}
            size={SHIRT_SIZE}
            outline={color.white}
            label={t('match.scoreboard.kitA11y', { team: awayTeamName })}
          />
        ) : null}
      </Slab>
    </View>
  );
});

/** The clock runs fast (a match minute is a few seconds), so it draws on its own. */
const Clock = memo(function Clock({ label }: { label: string }) {
  const t = useT();
  return (
    <Txt variant="figure" accessibilityLabel={t('match.scoreboard.clockA11y', { time: label })} style={styles.clock}>
      {label}
    </Txt>
  );
});

/** It takes the code of the status and reads its text itself, so the scoreboard reads none per frame. */
const Status = memo(function Status({ status }: { status: MatchStatusCode }) {
  const t = useT();
  const label = t(`match.status.${status}`);
  // The dot beats until the final whistle.
  const live = status !== 'full_time';
  const pulse = useLoop(live, 800, { yoyo: true, easing: EASE_IN_OUT });

  return (
    <View style={styles.status}>
      <Animated.View
        style={[
          styles.dot,
          live
            ? {
                backgroundColor: color.cyanInk,
                opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 0.35] }),
              }
            : { backgroundColor: color.smoke },
        ]}
      />
      <Txt variant="smallStrong" tone="ash" numberOfLines={1}>
        {label}
      </Txt>
    </View>
  );
});

/**
 * The cyan plane of the match screen: the home side on cyan with ink figures,
 * the away side on ink with white figures, and the clock on the white strip under them.
 * Also used by the scripted opening, so it needs no live match.
 *
 * `homeKit` and `awayKit` (logic.md 6.6 KT8) are the shirts the two sides wear
 * on the pitch: drawn next to the names, so the colours on the grass can be
 * told apart. The planes themselves stay cyan and ink.
 */
export function Scoreboard({
  snapshot,
  status,
  homeTeamName,
  awayTeamName,
  homeKit,
  awayKit,
}: {
  snapshot: MatchSnapshot | null;
  status: string;
  homeTeamName: string;
  awayTeamName: string;
  homeKit?: KitDesign | null;
  awayKit?: KitDesign | null;
}) {
  const statusCode = getMatchStatus(status, snapshot);

  return (
    <Tut id="match-scoreboard">
      <ScoreFace
        homeTeamName={homeTeamName}
        awayTeamName={awayTeamName}
        homeScore={snapshot?.homeScore ?? 0}
        awayScore={snapshot?.awayScore ?? 0}
        homeKit={homeKit}
        awayKit={awayKit}
      />
      <View style={styles.strip}>
        <Clock label={snapshot?.clockLabel ?? '00:00'} />
        <Status status={statusCode} />
      </View>
    </Tut>
  );
}

const styles = StyleSheet.create({
  face: { flexDirection: 'row', height: FACE_HEIGHT },
  side: { flex: 1, height: FACE_HEIGHT, flexDirection: 'row', alignItems: 'center', gap: space.sm },
  home: { paddingLeft: space.lg, paddingRight: space.lg + FACE_HEIGHT * LEAN },
  // The away side slides under the lean of the home side, leaving a thin white cut.
  away: {
    marginLeft: CUT - FACE_HEIGHT * LEAN,
    paddingLeft: space.lg + FACE_HEIGHT * LEAN,
    paddingRight: space.lg,
  },
  name: { flex: 1 },
  awayName: { textAlign: 'right' },
  score: { minWidth: 24, textAlign: 'center', fontVariant: ['tabular-nums'] },
  strip: {
    height: 30,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space.lg,
    borderBottomWidth: 1,
    borderBottomColor: color.line,
  },
  clock: { minWidth: 56, fontVariant: ['tabular-nums'] },
  status: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 7, height: 7, borderRadius: 3.5 },
});
