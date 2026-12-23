import { useState, type ReactNode } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import type { RenderedMatchSnapshot } from '@/hooks/useMatchMotion';
import { useT } from '@/i18n';
import { color, radius } from '@/theme';
import { Tut } from '@/tutorial/targets';
import type { MatchAppearance } from '@/types';
import { Ball } from './Ball';
import { MarkingLines, type MatchMarking } from './MarkingLines';
import {
  MATCH_EVENT,
  activeSkillOf,
  ballSkillOf,
  cleanEventLabel,
  getGoalCall,
  getStoppageInfo,
  hasBallReachedGoal,
  isGoalCelebration,
  isPassEvent,
  isShotEvent,
  isTackleEvent,
  isTunnelEvent,
} from './matchEvents';
import { GoalOverlay, KickoffWhistleOverlay, SkillOverlay, StoppageOverlay } from './PitchOverlays';
import { PitchSurface, Tunnel } from './PitchSurface';
import { PlayerTokens } from './PlayerToken';
import { SkillCastLayer } from './SkillCast';
import { skillCastTone } from './skills';
import { SubstitutionLayer } from './SubstitutionLayer';

/** Width over height of the pitch: 68 m across, 105 m goal to goal. */
export const PITCH_ASPECT = 68 / 105;

/**
 * The pitch from above, goal to goal, with everything that happens on it.
 *
 * It fills the width its parent gives it and takes its height from the pitch's
 * own proportion, so the caller chooses the width (see PITCH_ASPECT). It knows
 * nothing about the live match or navigation: it draws the frame it is handed.
 * `children` are drawn over the pitch, in a layer that covers it exactly.
 * `appearance` (logic.md 6.6) dresses the two sides in their kits and shirt
 * numbers; without it they wear the plain home and away colours.
 * `marking` (logic.md 7.8 IU6) are the man-marking orders of the coach's side:
 * while it is without the ball each marker is tied to his target by a dashed line.
 * `homeTeamName` / `awayTeamName` name the teams in the substitution notice
 * (logic.md 7.9 GT4); without them it says "home team" and "away team".
 *
 * This component renders on every animation frame. The grass is drawn once;
 * each player is a slot moved by a transform around a body that only renders
 * when his state changes; the announcements take plain values and are memoised.
 */
export function MatchPitch({
  snapshot,
  appearance,
  marking,
  homeTeamName,
  awayTeamName,
  children,
}: {
  snapshot: RenderedMatchSnapshot;
  appearance?: MatchAppearance | null;
  marking?: MatchMarking | null;
  homeTeamName?: string;
  awayTeamName?: string;
  children?: ReactNode;
}) {
  // Once per render: the pitch reads one label of its own, the announcements read theirs.
  const t = useT();
  const [box, setBox] = useState({ width: 0, height: 0 });

  function handleLayout(event: LayoutChangeEvent) {
    const { width, height } = event.nativeEvent.layout;
    if (Math.abs(width - box.width) > 0.5 || Math.abs(height - box.height) > 0.5) {
      setBox({ width, height });
    }
  }

  const { width, height } = box;
  const measured = width > 0 && height > 0;
  const tokenSize = Math.max(18, Math.min(30, Math.round(width * 0.062)));
  const ballSize = Math.max(9, Math.round(tokenSize * 0.46));

  const highlight = snapshot.highlight;
  // logic.md 25.39 OF3: until the offside whistle play looks live, so the man to
  // watch is the one running onto the pass, not the one who will take the free kick.
  const actorId = snapshot.whistlePending
    ? (highlight?.secondaryPlayerId ?? highlight?.actorPlayerId)
    : highlight?.actorPlayerId;
  const highlightedPlayerId = actorId === undefined || actorId === null ? null : String(actorId);
  // OF3: once the whistle has gone the ball lies where he touched it.
  const ballStopped =
    highlight?.event === MATCH_EVENT.OFFSIDE && Boolean(highlight.whistleAtMs) && !snapshot.whistlePending;
  // logic.md 25.40: how this frame's goal beat the keeper, when the engine says.
  const goalCall = getGoalCall(snapshot);
  // Teams change ends at half-time; the engine keeps its own coordinates.
  const mirrorY = snapshot.phase === 'second_half';
  const frameKey = snapshot.frameId ?? snapshot.tick ?? 0;
  const activeSkill = activeSkillOf(snapshot);
  const goalCelebration = isGoalCelebration(snapshot);
  const celebratingSide = goalCelebration ? (highlight?.teamSide ?? null) : null;
  const slideTackleActorId = highlight?.event === MATCH_EVENT.SLIDE_TACKLE ? highlightedPlayerId : null;

  const skillCast = snapshot.skillCast ?? null;
  const charging = skillCast?.phase === 'charge';
  const castingPlayerId = charging ? (skillCast?.actorId ?? null) : null;
  const castTone = skillCastTone(skillCast?.skill ?? activeSkill);
  const castingActor = skillCast?.actorId
    ? (snapshot.homePlayers.find((player) => String(player.id) === skillCast.actorId) ??
      snapshot.awayPlayers.find((player) => String(player.id) === skillCast.actorId) ??
      null)
    : null;
  const stoppage = getStoppageInfo(snapshot);
  // IU6: only in open play, and only while the other side has the ball.
  const showMarking =
    Boolean(marking?.pairs.length) &&
    snapshot.possession !== marking?.side &&
    !goalCelebration &&
    snapshot.matchStep !== 'half_time' &&
    snapshot.matchStep !== 'full_time';

  return (
    <Tut id="match-pitch" style={styles.shell}>
      <View style={styles.pitch} onLayout={handleLayout} accessibilityLabel={t('match.pitchA11y')}>
        <View style={styles.surface}>{measured ? <PitchSurface width={width} height={height} /> : null}</View>
        {measured ? (
          <>
            <Tunnel width={width} height={height} active={isTunnelEvent(snapshot)} />
            {marking && showMarking ? (
              <MarkingLines
                marking={marking}
                homePlayers={snapshot.homePlayers}
                awayPlayers={snapshot.awayPlayers}
                width={width}
                height={height}
                mirrorY={mirrorY}
              />
            ) : null}
            <PlayerTokens
              players={snapshot.homePlayers}
              side="home"
              width={width}
              height={height}
              size={tokenSize}
              mirrorY={mirrorY}
              highlightedPlayerId={highlightedPlayerId}
              celebratingSide={celebratingSide}
              slideTackleActorId={slideTackleActorId}
              castingPlayerId={castingPlayerId}
              castTone={castTone}
              kit={appearance?.kit.home}
              numbers={appearance?.shirtNumbers.home}
            />
            <PlayerTokens
              players={snapshot.awayPlayers}
              side="away"
              width={width}
              height={height}
              size={tokenSize}
              mirrorY={mirrorY}
              highlightedPlayerId={highlightedPlayerId}
              celebratingSide={celebratingSide}
              slideTackleActorId={slideTackleActorId}
              castingPlayerId={castingPlayerId}
              castTone={castTone}
              kit={appearance?.kit.away}
              numbers={appearance?.shirtNumbers.away}
            />
            {snapshot.substitutions ? (
              <SubstitutionLayer
                snapshot={snapshot}
                appearance={appearance}
                width={width}
                height={height}
                tokenSize={tokenSize}
                mirrorY={mirrorY}
                homeTeamName={homeTeamName ?? t('match.homeTeam')}
                awayTeamName={awayTeamName ?? t('match.awayTeam')}
              />
            ) : null}
            <SkillCastLayer
              cast={skillCast}
              trail={snapshot.ball.trail ?? null}
              actor={castingActor}
              width={width}
              height={height}
              tokenSize={tokenSize}
              ballSize={ballSize}
              mirrorY={mirrorY}
            />
            <Ball
              x={snapshot.ball.x}
              y={snapshot.ball.y}
              lift={Number(snapshot.ball.height ?? 0)}
              width={width}
              height={height}
              size={ballSize}
              mirrorY={mirrorY}
              skill={ballSkillOf(snapshot)}
              shot={isShotEvent(snapshot)}
              pass={isPassEvent(snapshot)}
              tackle={isTackleEvent(snapshot)}
              owned={Boolean(snapshot.ball.ownerPlayerId) || ballStopped}
              charging={charging}
              castTone={castTone}
              frameKey={frameKey}
            />
            {activeSkill ? (
              <SkillOverlay skill={activeSkill} released={skillCast?.phase === 'release'} width={width} height={height} />
            ) : null}
            <GoalOverlay
              show={hasBallReachedGoal(snapshot)}
              celebrating={goalCelebration}
              label={cleanEventLabel(highlight?.label)}
              reason={goalCall?.reason ?? null}
              scorer={goalCall?.scorer ?? ''}
              frameKey={frameKey}
              goalKey={`${snapshot.homeScore}-${snapshot.awayScore}`}
              width={width}
              height={height}
            />
            <KickoffWhistleOverlay
              show={Boolean(highlight?.kickoffWhistle)}
              width={width}
              height={height}
              tokenSize={tokenSize}
            />
            {stoppage ? (
              <StoppageOverlay key={frameKey} title={stoppage.title} detail={stoppage.detail} height={height} />
            ) : null}
          </>
        ) : null}
        {children ? <View style={styles.extras}>{children}</View> : null}
      </View>
    </Tut>
  );
}

const styles = StyleSheet.create({
  shell: { alignSelf: 'stretch', aspectRatio: PITCH_ASPECT },
  pitch: { flex: 1 },
  // Only the grass is clipped: a name under a player on the touchline may run past it.
  surface: {
    position: 'absolute',
    left: 0,
    top: 0,
    right: 0,
    bottom: 0,
    overflow: 'hidden',
    borderRadius: radius.sm,
    backgroundColor: color.grass,
  },
  extras: { position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, zIndex: 20, pointerEvents: 'box-none' },
});
