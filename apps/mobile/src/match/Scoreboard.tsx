import { memo, useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { KitShirt } from '@/components/KitShirt';
import { useT } from '@/i18n';
import { color, LEAN, radius, space, type ColorName } from '@/theme';
import { Tut } from '@/tutorial/targets';
import type { KitDesign, MatchSnapshot } from '@/types';
import { Slab, Txt } from '@/ui';
import { formatAddedClock, getBoardMinutes } from './addedTime';
import { getMatchStatus, type MatchStatusCode } from './matchEvents';
import { EASE_IN_OUT, NATIVE, useLoop, useReducedMotion } from './motion';

const FACE_HEIGHT = 56;
/** The shirt each side wears on the pitch, next to its name. */
const SHIRT_SIZE = 30;
/** The white cut between the two sides, in points. */
const CUT = 3;

/** The display face is condensed: a letter of a team's name takes about this share of the type size. */
const NAME_LETTER = 0.45;
const NAME_SIZE = 22;

/**
 * A team's name beside its score. Where the room is too narrow for it on one
 * line (a phone 360 points wide leaves about 70), it is set smaller on two
 * lines instead of being cut; a name that fits keeps the one large line.
 */
const TeamName = memo(function TeamName({ name, tone, right }: { name: string; tone: ColorName; right?: boolean }) {
  const [room, setRoom] = useState(0);
  const tight = room > 0 && name.length * NAME_SIZE * NAME_LETTER > room;

  function handleLayout(event: LayoutChangeEvent) {
    const { width } = event.nativeEvent.layout;
    if (Math.abs(width - room) > 0.5) setRoom(width);
  }

  return (
    <Txt
      variant="h3"
      tone={tone}
      numberOfLines={tight ? 2 : 1}
      adjustsFontSizeToFit
      minimumFontScale={0.72}
      onLayout={handleLayout}
      style={[styles.name, right ? styles.awayName : null, tight ? styles.nameTight : null]}
    >
      {name}
    </Txt>
  );
});

/** The figure jumps when a goal goes in. */
function Score({ value, tone }: { value: number; tone: ColorName }) {
  const still = useReducedMotion();
  const jump = useRef(new Animated.Value(1)).current;
  const shown = useRef(value);

  useEffect(() => {
    if (shown.current === value) return undefined;
    shown.current = value;
    if (still) return undefined;
    jump.setValue(1.9);
    const run = Animated.spring(jump, { toValue: 1, friction: 4, tension: 70, useNativeDriver: NATIVE });
    run.start();
    return () => run.stop();
  }, [jump, still, value]);

  return (
    <Animated.View style={{ transform: [{ scale: jump }] }}>
      <Txt variant="h1" tone={tone} style={styles.score}>
        {value}
      </Txt>
    </Animated.View>
  );
}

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
      <Slab shape="leanRight" fill={color.blue} style={[styles.side, styles.home]}>
        {homeKit ? (
          <KitShirt kit={homeKit} size={SHIRT_SIZE} label={t('match.scoreboard.kitA11y', { team: homeTeamName })} />
        ) : null}
        <TeamName name={homeTeamName} tone="ink" />
        <Score value={homeScore} tone="ink" />
      </Slab>
      <Slab shape="leanLeft" fill={color.deep} style={[styles.side, styles.away]}>
        <Score value={awayScore} tone="white" />
        <TeamName name={awayTeamName} tone="white" right />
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
const Clock = memo(function Clock({ label, added }: { label: string; /** "+1:24" in added time, else ''. */ added: string }) {
  const t = useT();
  return (
    <View
      accessible
      accessibilityLabel={t('match.scoreboard.clockA11y', { time: added ? `${label} ${added}` : label })}
      style={styles.clockRow}
    >
      <Txt variant="figure" style={styles.clock}>
        {label}
      </Txt>
      {added ? (
        <View style={styles.added}>
          <Txt variant="figureSm" tone="white" style={styles.addedClock}>
            {added}
          </Txt>
        </View>
      ) : null}
    </View>
  );
});

/** It takes the code of the status and reads its text itself, so the scoreboard reads none per frame. */
const Status = memo(function Status({
  status,
  addedMinutes,
}: {
  status: MatchStatusCode;
  /** Minutes on the board while added time is played. */
  addedMinutes: number | null;
}) {
  const t = useT();
  const phase = t(`match.status.${status}`);
  const label = addedMinutes === null ? phase : t('match.addedTime.status', { phase, minutes: addedMinutes });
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
 * The top of the match screen: the home side on blue, the away side on the deep plane,
 * and the clock on the strip under them.
 * Also used by the scripted opening, so it needs no live match.
 *
 * `homeKit` and `awayKit` (logic.md 6.6 KT8) are the shirts the two sides wear
 * on the pitch: drawn next to the names, so the colours on the grass can be
 * told apart. The planes themselves stay blue and deep.
 */
export function Scoreboard({
  snapshot,
  status,
  homeTeamName,
  awayTeamName,
  homeKit,
  awayKit,
  extra,
}: {
  snapshot: MatchSnapshot | null;
  status: string;
  homeTeamName: string;
  awayTeamName: string;
  homeKit?: KitDesign | null;
  awayKit?: KitDesign | null;
  /** A small control of the match, between the clock and the status. Keep the same element: the strip draws on every frame. */
  extra?: ReactNode;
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
        <Clock label={snapshot?.clockLabel ?? '00:00'} added={formatAddedClock(snapshot)} />
        {extra}
        <Status status={statusCode} addedMinutes={getBoardMinutes(snapshot)} />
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
  // Two lines inside the 56 points of the face.
  nameTight: { fontSize: 16, lineHeight: 19 },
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
  clockRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  clock: { minWidth: 56, fontVariant: ['tabular-nums'] },
  added: { paddingHorizontal: space.sm, borderRadius: radius.sm, backgroundColor: color.deep },
  addedClock: { fontVariant: ['tabular-nums'] },
  status: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 7, height: 7, borderRadius: 3.5 },
});
