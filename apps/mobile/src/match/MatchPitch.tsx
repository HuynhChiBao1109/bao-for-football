import { useState, type ReactNode } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import type { RenderedMatchSnapshot } from '@/hooks/useMatchMotion';
import { useT } from '@/i18n';
import { color, radius } from '@/theme';
import { Tut } from '@/tutorial/targets';
import type { MatchAppearance } from '@/types';
import { Ball } from './Ball';
import { BallWake } from './BallWake';
import { useAdvantageFrame } from './useAdvantageFrame';
import { MarkingLines, type MatchMarking } from './MarkingLines';
import { getBoardTitle } from './addedTime';
import {
  MATCH_EVENT,
  activeSkillOf,
  ballSkillOf,
  getAdvantageInfo,
  getGoalCall,
  getGoalLine,
  getStoppageInfo,
  hasBallReachedGoal,
  isGoalCelebration,
  isGoalEvent,
  isPassEvent,
  isShotEvent,
  isTackleEvent,
  isTunnelEvent,
} from './matchEvents';
import { ballPoint, placeArrivingKeepers } from './pitchLayout';
import {
  GoalOverlay,
  KickoffWhistleOverlay,
  SkillOverlay,
  StoppageOverlay,
} from './PitchOverlays';
import { PitchSurface, Tunnel } from './PitchSurface';
import { PlayerTokens } from './PlayerToken';
import { PlayLabel, usePlayLabel } from './PlayLabel';
import { SkillCastLayer } from './SkillCast';
import { skillCastTone } from './skills';
import {
  SubstitutionNotice,
  SubstitutionWalkers,
  useSubstitutionShow,
} from './SubstitutionLayer';
import { useNoticePlaces, useSkillPanelTop } from './useNoticePlaces';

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
 * `roomAbove` is the empty height the caller leaves over the pitch box: a
 * notice that fits there stands there, off the pitch (noticePlace.ts).
 * `speed` (logic.md 21.4 TD4) is how fast the frames are played, for the poses
 * that run on their own clock. `replay` draws a goal shown again: the play
 * only, nothing is announced a second time.
 *
 * Nothing of the match is drawn outside the pitch box: the players and the
 * ball are kept whole inside it (pitchLayout.ts) and their layer is cut at its edge.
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
  roomAbove = 0,
  speed = 1,
  replay = false,
  children,
}: {
  snapshot: RenderedMatchSnapshot;
  appearance?: MatchAppearance | null;
  marking?: MatchMarking | null;
  homeTeamName?: string;
  awayTeamName?: string;
  /** Free points over the pitch box, on the caller's screen. */
  roomAbove?: number;
  speed?: number;
  replay?: boolean;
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
  const isOffside = highlight?.event === MATCH_EVENT.OFFSIDE;
  const actorId = snapshot.whistlePending && isOffside
    ? (highlight?.secondaryPlayerId ?? highlight?.actorPlayerId)
    : highlight?.actorPlayerId;
  const highlightedPlayerId = actorId === undefined || actorId === null ? null : String(actorId);
  // OF3, 25.55: once the whistle has gone the ball lies where he touched it, or where the man was caught.
  const ballStopped =
    (isOffside || highlight?.event === MATCH_EVENT.FOUL) &&
    Boolean(highlight?.whistleAtMs) &&
    !snapshot.whistlePending;
  // logic.md 25.40: how this frame's goal beat the keeper, when the engine says.
  const goalCall = getGoalCall(snapshot);
  // Teams change ends at half-time; the engine keeps its own coordinates.
  const mirrorY = snapshot.phase === 'second_half';
  const frameKey = snapshot.frameId ?? snapshot.tick ?? 0;
  const activeSkill = activeSkillOf(snapshot);
  const goalCelebration = isGoalCelebration(snapshot);
  const celebratingSide = goalCelebration ? (highlight?.teamSide ?? null) : null;
  const slideTackleActorId = highlight?.event === MATCH_EVENT.SLIDE_TACKLE ? highlightedPlayerId : null;

  // logic.md 7.9 TH3: a goalkeeper who has just come on for the goalkeeper is drawn in goal.
  const engineFrameId = Number(snapshot.frameId ?? snapshot.tick ?? -1);
  const homePlayers = placeArrivingKeepers(snapshot.homePlayers, snapshot.substitutions?.home.made, engineFrameId);
  const awayPlayers = placeArrivingKeepers(snapshot.awayPlayers, snapshot.substitutions?.away.made, engineFrameId);
  const substitution = useSubstitutionShow(snapshot);

  const skillCast = snapshot.skillCast ?? null;
  const charging = skillCast?.phase === 'charge';
  const castingPlayerId = charging ? (skillCast?.actorId ?? null) : null;
  const castTone = skillCastTone(skillCast?.skill ?? activeSkill);
  const castingActor = skillCast?.actorId
    ? (homePlayers.find((player) => String(player.id) === skillCast.actorId) ??
      awayPlayers.find((player) => String(player.id) === skillCast.actorId) ??
      null)
    : null;
  const stoppage = replay ? null : getStoppageInfo(snapshot);
  const advantageFrame = useAdvantageFrame(snapshot);
  // logic.md 25.43: the board with the added minutes; a goal or a skill is announced first.
  const boardTitle = goalCelebration || isGoalEvent(snapshot) || activeSkill ? '' : getBoardTitle(snapshot);
  const advantage =
    advantageFrame && !stoppage && !boardTitle && !goalCelebration && !isGoalEvent(snapshot)
      ? getAdvantageInfo(advantageFrame)
      : null;
  // One board at a time: what the referee gives, the advantage, then the added minutes.
  const board = replay
    ? null
    : stoppage
      ? { key: String(frameKey), icon: 'whistle' as const, ...stoppage }
      : advantage
        ? {
            key: `advantage-${advantageFrame?.frameId ?? ''}`,
            icon:
              advantageFrame?.highlight.advantage?.kind === 'late_card'
                ? ('card' as const)
                : ('hand-back-right' as const),
            ...advantage,
          }
        : boardTitle
          ? { key: 'added-time', icon: 'timer-outline' as const, title: boardTitle, detail: '' }
          : null;
  const isBallInNet = hasBallReachedGoal(snapshot);
  // logic.md 21.4 TD16: a label has the pitch to itself: nothing else is being announced.
  const isLabelFree = !replay && !board && !activeSkill && !goalCelebration && !isBallInNet;
  const label = usePlayLabel(snapshot, isLabelFree);
  // Where the ball is drawn: a name tag keeps out from under it.
  const ballAt = measured
    ? ballPoint({ x: snapshot.ball.x, y: snapshot.ball.y, width, height, size: ballSize, mirrorY })
    : null;
  // logic.md 21.4 TD18–TD20: clear of both penalty areas.
  const ballInTopHalf = (mirrorY ? 100 - snapshot.ball.y : snapshot.ball.y) < 50;
  const places = useNoticePlaces({
    width,
    height,
    roomAbove,
    board,
    substitution: substitution.notice,
    ballInTopHalf,
  });
  const skillPanelTop = useSkillPanelTop(activeSkill, height, ballInTopHalf);
  // The second-half kick-off is given in the frame that walks both teams out of the tunnel:
  // the stamp would be printed over an empty pitch, so that frame has the whistle only.
  const kickoffStamp = Boolean(highlight?.kickoffWhistle) && !isTunnelEvent(snapshot);
  // IU6: only in open play, and only while the other side has the ball.
  const showMarking =
    Boolean(marking?.pairs.length) &&
    snapshot.possession !== marking?.side &&
    !goalCelebration &&
    snapshot.matchStep !== 'half_time' &&
    snapshot.matchStep !== 'full_time';

  return (
    <PitchShell replay={replay}>
      <View style={styles.pitch} onLayout={handleLayout} accessibilityLabel={t('match.pitchA11y')}>
        <View style={styles.surface}>{measured ? <PitchSurface width={width} height={height} /> : null}</View>
        {measured ? (
          <View style={styles.play}>
            <Tunnel width={width} height={height} active={isTunnelEvent(snapshot)} />
            {marking && showMarking ? (
              <MarkingLines
                marking={marking}
                homePlayers={homePlayers}
                awayPlayers={awayPlayers}
                width={width}
                height={height}
                mirrorY={mirrorY}
              />
            ) : null}
            <PlayerTokens
              players={homePlayers}
              side="home"
              width={width}
              height={height}
              size={tokenSize}
              mirrorY={mirrorY}
              highlightedPlayerId={highlightedPlayerId}
              celebratingSide={celebratingSide}
              slideTackleActorId={slideTackleActorId}
              foul={snapshot.foulContact ?? null}
              foulKey={Number(frameKey)}
              castingPlayerId={castingPlayerId}
              castTone={castTone}
              kit={appearance?.kit.home}
              numbers={appearance?.shirtNumbers.home}
              ball={ballAt}
              ballSize={ballSize}
              wrongWayGoal={goalCall?.reason === 'wrong_way'}
              speed={speed}
            />
            <PlayerTokens
              players={awayPlayers}
              side="away"
              width={width}
              height={height}
              size={tokenSize}
              mirrorY={mirrorY}
              highlightedPlayerId={highlightedPlayerId}
              celebratingSide={celebratingSide}
              slideTackleActorId={slideTackleActorId}
              foul={snapshot.foulContact ?? null}
              foulKey={Number(frameKey)}
              castingPlayerId={castingPlayerId}
              castTone={castTone}
              kit={appearance?.kit.away}
              numbers={appearance?.shirtNumbers.away}
              ball={ballAt}
              ballSize={ballSize}
              wrongWayGoal={goalCall?.reason === 'wrong_way'}
              speed={speed}
            />
            {substitution.moving ? (
              <SubstitutionWalkers
                moving={substitution.moving}
                snapshot={{ homePlayers, awayPlayers }}
                appearance={appearance}
                width={width}
                height={height}
                tokenSize={tokenSize}
                mirrorY={mirrorY}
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
              speed={speed}
            />
            <BallWake
              wake={snapshot.ball.wake ?? null}
              landing={snapshot.ball.landing ?? null}
              width={width}
              height={height}
              size={ballSize}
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
            {label && isLabelFree ? (
              <PlayLabel
                label={label}
                players={[...homePlayers, ...awayPlayers]}
                width={width}
                height={height}
                size={tokenSize}
                mirrorY={mirrorY}
              />
            ) : null}
            {activeSkill && !replay ? (
              <SkillOverlay
                skill={activeSkill}
                released={skillCast?.phase === 'release'}
                panelTop={skillPanelTop}
                width={width}
                height={height}
              />
            ) : null}
            <GoalOverlay
              show={isBallInNet && !replay}
              celebrating={goalCelebration}
              // One announcement at a time: the card is gone the moment the kick-off is stamped.
              cut={kickoffStamp}
              label={getGoalLine(snapshot)}
              reason={goalCall?.reason ?? null}
              scorer={goalCall?.scorer ?? ''}
              frameKey={frameKey}
              goalKey={`${snapshot.homeScore}-${snapshot.awayScore}`}
              width={width}
              height={height}
            />
            <KickoffWhistleOverlay
              show={kickoffStamp && !replay}
              width={width}
              height={height}
              tokenSize={tokenSize}
            />
          </View>
        ) : null}
        {measured && board && places.board ? (
          <StoppageOverlay
            key={board.key}
            icon={board.icon}
            title={board.title}
            detail={board.detail}
            place={places.board}
          />
        ) : null}
        {measured && substitution.notice && places.substitution ? (
          <SubstitutionNotice
            key={substitution.notice.key}
            noticeKey={substitution.notice.key}
            lines={substitution.notice.lines}
            place={places.substitution}
            homeTeamName={homeTeamName ?? t('match.homeTeam')}
            awayTeamName={awayTeamName ?? t('match.awayTeam')}
            onDone={substitution.closeNotice}
          />
        ) : null}
        {children ? <View style={styles.extras}>{children}</View> : null}
      </View>
    </PitchShell>
  );
}

/** The guided tour points at the live pitch, not at the one a goal is shown again on. */
function PitchShell({ replay, children }: { replay: boolean; children: ReactNode }) {
  if (replay) return <View style={styles.shell}>{children}</View>;
  return (
    <Tut id="match-pitch" style={styles.shell}>
      {children}
    </Tut>
  );
}

const styles = StyleSheet.create({
  shell: { alignSelf: 'stretch', aspectRatio: PITCH_ASPECT },
  pitch: { flex: 1 },
  // The grass, cut to the rounded corners of the box.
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
  // Everything that plays on the grass, in one layer cut at the edge of the box.
  play: {
    position: 'absolute',
    left: 0,
    top: 0,
    right: 0,
    bottom: 0,
    overflow: 'hidden',
    borderRadius: radius.sm,
    pointerEvents: 'box-none',
  },
  extras: { position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, zIndex: 20, pointerEvents: 'box-none' },
});
