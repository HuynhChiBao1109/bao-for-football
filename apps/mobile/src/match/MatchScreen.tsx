/**
 * The live match: scoreboard, pitch, the latest event, and the controls.
 * Same data, rules and wording as the web client's MatchView.
 *
 * The frame of the match changes on every animation frame. Only <LiveStage>
 * (scoreboard and pitch) follows it; the rest of the screen renders when the
 * match itself changes: a new engine frame, a control pressed, a sheet opened.
 */
import { useQueryClient } from '@tanstack/react-query';
import { useFocusEffect, useRouter } from 'expo-router';
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BackHandler, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StoryDialogue } from '@/components/StoryDialogue';
import { TacticsControls } from '@/components/TacticsControls';
import { resultFromMargin } from '@/features/modes/league/leagueText';
import { useStory } from '@/hooks/useGameModes';
import { useMatchAppearance } from '@/hooks/useKit';
import {
  useResetMatch,
  useSetMatchSpeed,
  useStartAutoMatchTick,
  useStopAutoMatchTick,
  useUpdateMatchTactics,
} from '@/hooks/useMatch';
import { useMatchCoach } from '@/hooks/useMatchCoach';
import { useMatchMotion, type FrameProgress } from '@/hooks/useMatchMotion';
import { useMatchSocket } from '@/hooks/useMatchSocket';
import { useSession } from '@/hooks/useSession';
import { useTactics } from '@/hooks/useTactics';
import { useT } from '@/i18n';
import { DEFAULT_TACTICS } from '@/lib/tactics';
import { space } from '@/theme';
import { useTutorialHoldKickoff } from '@/tutorial/tutorialContext';
import type { CampaignCompletion, MatchAppearance, MatchPitchPlayer, MatchSnapshot } from '@/types';
import { Button, Confirm, EmptyState, Notice, Screen, Segmented, Sheet, Txt } from '@/ui';
import { getLiveRate, type PlaybackSpeed } from './frameTiming';
import { GoalReplay } from './GoalReplay';
import type { MatchMarking } from './MarkingLines';
import { MatchControls, type MatchControl } from './MatchControls';
import type { LeagueMatchOutcome } from './LeagueResult';
import { MatchCoachBar, MatchCoachPanel } from './MatchCoach';
import { MATCH_EVENT } from './matchEvents';
import { EventTicker, InsightsSheet } from './MatchInsights';
import { MatchInstructionEditor, MatchInstructionList, useMatchInstructions } from './MatchInstructions';
import { MatchPitch, PITCH_ASPECT } from './MatchPitch';
import { MatchResultOverlay } from './MatchResult';
import { MatchSubstitutionFooter, MatchSubstitutionPanel, useMatchSubstitutions } from './MatchSubstitutions';
import { Scoreboard } from './Scoreboard';
import { SpeedToggle } from './SpeedToggle';
import { StarIntro } from './StarIntro';
import { useGoalReplay } from './useGoalReplay';
import { useMatchSounds } from './useMatchSounds';

const AUTO_START_ATTEMPTS = 3;
const AUTO_START_RETRY_MS = 650;
/** How long a failed control keeps its message on screen. */
const CONTROL_ERROR_MS = 8000;
/** A socket that stays down this long is said to be lost: the first connect of a cold start says nothing. */
const CONNECTION_LOST_AFTER_MS = 1500;
/** logic.md 1.11: the final whistle can be on screen before the server has settled the round: ask again, a few times. */
const LEAGUE_RESULT_RETRY_MS = 2000;
const LEAGUE_RESULT_ATTEMPTS = 5;

type LiveStageProps = {
  snapshot: MatchSnapshot | null;
  status: string;
  homeTeamName: string;
  awayTeamName: string;
  /** logic.md 6.6: the kits and shirt numbers of this match, asked once; null until they arrive. */
  appearance: MatchAppearance | null;
  /** logic.md 7.8 IU6: the man-marking orders of the user's side; null when it has none. */
  marking: MatchMarking | null;
  isLoading: boolean;
  failed: boolean;
  /** The frame has been played to its end: the next one may come. */
  onTickComplete: (completedSnapshot: MatchSnapshot) => void;
  /** logic.md 21.4 TD21: every drawn frame is heard here. */
  onProgress: (snapshot: MatchSnapshot, progress: FrameProgress) => void;
  /** logic.md 21.4 TD1, TD6: the speed of the match, and how far this screen is behind the server (ms of match time). */
  speed: PlaybackSpeed;
  backlogMs: number;
  /** TD3: null for who may not choose the speed of a match at x1. */
  onSpeed: ((speed: PlaybackSpeed) => void) | null;
  isSpeedPending: boolean;
  onClose: () => void;
};

/**
 * What the stage says until the first frame arrives. It reads its texts
 * itself, so the stage, which draws on every animation frame, reads none.
 */
function StageEmpty({ isLoading, failed, onClose }: Pick<LiveStageProps, 'isLoading' | 'failed' | 'onClose'>) {
  const t = useT();
  return (
    <EmptyState
      title={isLoading ? t('match.loadingTitle') : t('match.noLiveDataTitle')}
      hint={failed ? t('match.loadFailedHint') : t('match.waitingKickoffHint')}
      actionLabel={failed ? t('match.closeMatch') : undefined}
      onAction={failed ? onClose : undefined}
    />
  );
}

/** Scoreboard and pitch: the only part of the screen that follows the animation. */
const LiveStage = memo(function LiveStage({
  snapshot,
  status,
  homeTeamName,
  awayTeamName,
  appearance,
  marking,
  isLoading,
  failed,
  onTickComplete,
  onProgress,
  speed,
  backlogMs,
  onSpeed,
  isSpeedPending,
  onClose,
}: LiveStageProps) {
  const replay = useGoalReplay({ snapshot, backlogMs, speed });
  const rendered = useMatchMotion(snapshot, {
    onTickComplete,
    skillCharge: true,
    onProgress,
    speed: getLiveRate({ speed, backlogMs, held: replay.held, replayDone: replay.replayDone }),
  });
  // One element for as long as it says the same: the strip it stands in draws on every frame.
  const speedToggle = useMemo(
    () =>
      onSpeed ? <SpeedToggle speed={speed} disabled={isSpeedPending} onChange={onSpeed} /> : null,
    [isSpeedPending, onSpeed, speed],
  );
  const [stage, setStage] = useState({ width: 0, height: 0 });

  function handleLayout(event: LayoutChangeEvent) {
    const { width, height } = event.nativeEvent.layout;
    if (Math.abs(width - stage.width) > 0.5 || Math.abs(height - stage.height) > 0.5) {
      setStage({ width, height });
    }
  }

  // As large as the room between the scoreboard and the controls allows, in the pitch's own proportion.
  const pitchWidth = Math.max(
    0,
    Math.floor(Math.min(stage.width - space.sm * 2, (stage.height - space.md * 2) * PITCH_ASPECT)),
  );
  // The pitch is centred in the stage: half of what is left stands empty over it.
  const roomAbove = pitchWidth > 0 ? Math.max(0, (stage.height - pitchWidth / PITCH_ASPECT) / 2) : 0;

  return (
    <>
      <Scoreboard
        snapshot={rendered}
        status={status}
        homeTeamName={homeTeamName}
        awayTeamName={awayTeamName}
        homeKit={appearance?.kit.home.shirt}
        awayKit={appearance?.kit.away.shirt}
        extra={speedToggle}
      />
      <View style={styles.stage} onLayout={handleLayout}>
        {rendered ? (
          pitchWidth > 0 ? (
            <View style={{ width: pitchWidth }}>
              <MatchPitch
                snapshot={rendered}
                appearance={appearance}
                marking={marking}
                homeTeamName={homeTeamName}
                awayTeamName={awayTeamName}
                roomAbove={roomAbove}
                speed={speed}
              >
                {replay.frames ? (
                  <GoalReplay
                    frames={replay.frames}
                    speed={speed}
                    appearance={appearance}
                    width={pitchWidth}
                    onDone={replay.finish}
                  />
                ) : null}
              </MatchPitch>
            </View>
          ) : null
        ) : (
          <View style={styles.empty}>
            <StageEmpty isLoading={isLoading} failed={failed} onClose={onClose} />
          </View>
        )}
      </View>
    </>
  );
});

export function MatchScreen({ matchId }: { matchId: string | undefined }) {
  const t = useT();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const [isAutoTicking, setIsAutoTicking] = useState(false);
  // The user stopped the match, or it could not be started: the stop control offers to resume.
  const [isPaused, setIsPaused] = useState(false);
  const [isTacticsOpen, setIsTacticsOpen] = useState(false);
  const [isInsightsOpen, setIsInsightsOpen] = useState(false);
  const [isResetConfirmOpen, setIsResetConfirmOpen] = useState(false);
  const [liveTactics, setLiveTactics] = useState(DEFAULT_TACTICS);
  // A fact, not its sentence: the notice is worded when it is shown.
  const [tacticsApplied, setTacticsApplied] = useState(false);
  // logic.md 7.8 IU5: the tactics sheet has the team's tactics and, beside them, each player's instructions.
  // logic.md 7.9 GT1: and, as a third view, the substitutions.
  const [tacticsTab, setTacticsTab] = useState<'team' | 'players' | 'subs'>('team');
  const [instructionPlayer, setInstructionPlayer] = useState<MatchPitchPlayer | null>(null);
  const [isInstructionOpen, setIsInstructionOpen] = useState(false);
  // Each opening starts from what the player carries then.
  const [instructionOpening, setInstructionOpening] = useState(0);
  const [autoStartCycle, setAutoStartCycle] = useState(0);
  const handledMatchEndRef = useRef(false);
  const autoStartedMatchRef = useRef<string | null>(null);
  const autoStartRetryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const {
    match,
    snapshot,
    events,
    status,
    isConnected,
    isLoading,
    error,
    backlogMs,
    playbackSpeed,
    applyPlaybackSpeed,
    ackActiveTick,
    resetLiveState,
    campaignCompletion,
    leagueCompletion,
    playerProgress,
  } = useMatchSocket(matchId);
  // The frames come over the socket: while it is down the match stands still on screen, so the
  // screen says so. The socket retries by itself and joins the match again; the notice goes
  // the moment it is back, before the next frame is drawn.
  const [connectionLost, setConnectionLost] = useState(false);
  useEffect(() => {
    if (isConnected) {
      setConnectionLost(false);
      return undefined;
    }
    const timer = setTimeout(() => setConnectionLost(true), CONNECTION_LOST_AFTER_MS);
    return () => clearTimeout(timer);
  }, [isConnected]);
  // logic.md 6.6 KT8: kits and shirt numbers come once per match, never in the frames.
  const { data: appearance } = useMatchAppearance(matchId);
  const { data: sessionData, isLoading: isSessionLoading } = useSession();
  const sessionTeamId = Number(sessionData?.team?.id ?? 0);
  const ownsMatchTeam =
    sessionTeamId > 0 &&
    [match?.homeTeamId, match?.awayTeamId].some((teamId) => Number(teamId ?? 0) === sessionTeamId);
  const tacticsTeamId = ownsMatchTeam ? `team-${sessionTeamId}` : undefined;
  const { data: savedTactics, isLoading: isTacticsLoading } = useTactics(tacticsTeamId);
  const updateMatchTactics = useUpdateMatchTactics(matchId);
  const ownSide = !ownsMatchTeam ? null : Number(match?.homeTeamId ?? 0) === sessionTeamId ? 'home' : 'away';
  const matchInstructions = useMatchInstructions({ matchId, match, snapshot, side: ownSide });
  const matchCoach = useMatchCoach({ matchId, match, snapshot, side: ownSide });
  const setMatchSpeed = useSetMatchSpeed(matchId);
  const requestSpeed = setMatchSpeed.mutate;
  // logic.md 21.4 TD5: the answer, like the socket, says the speed the server plays at.
  const changeSpeed = useCallback(
    (speed: PlaybackSpeed) => requestSpeed(speed, { onSuccess: (answer) => applyPlaybackSpeed(answer.speed) }),
    [applyPlaybackSpeed, requestSpeed],
  );
  const {
    mutate: startAutoTick,
    isPending: isStartingAutoTick,
    error: startAutoTickError,
  } = useStartAutoMatchTick(matchId);
  const stopAutoTick = useStopAutoMatchTick(matchId);
  const resetMatch = useResetMatch(matchId);
  // The frame on screen carries the event of the engine frame it plays, so the
  // engine frame tells as well as the rendered one that the final whistle has gone.
  const isMatchEnded = snapshot?.highlight?.event === MATCH_EVENT.MATCH_END;
  const playFrameSounds = useMatchSounds({ playing: isAutoTicking && !isMatchEnded, ownSide });
  const matchSubstitutions = useMatchSubstitutions({
    matchId,
    match,
    snapshot,
    side: ownSide,
    ended: isMatchEnded,
    isConnected,
  });
  const matchReward = Number(match?.campainMatch?.matchReward ?? 0);
  const matchMode = campaignCompletion?.mode ?? match?.campainMatch?.campain?.mode;
  const leagueContext = match?.league ?? null;
  const isLeagueMatch = leagueContext !== null;
  const homeTeamName = match?.homeTeam?.teamName?.trim() || t('match.homeTeam');
  const awayTeamName = match?.awayTeam?.teamName?.trim() || t('match.awayTeam');

  // logic.md 1.8 S11 / S12: a story match shows its stars before kickoff and
  // plays the "Thắng" / "Thua" dialogue after the final whistle.
  const isStoryMatch = matchMode === 'story';
  const story = useStory(isStoryMatch ? sessionTeamId : 0);
  const storyStageKey = match?.campainMatch?.stageKey ?? null;
  const storyStage =
    isStoryMatch && storyStageKey
      ? (story.data?.chapters
          .flatMap((chapter) => chapter.stages)
          .find((stage) => `story:${stage.stageKey}` === storyStageKey) ?? null)
      : null;
  const storyTeamName = sessionData?.team?.teamName ?? null;
  const starCards = storyStage?.opponent.starCards ?? [];
  const isFreshMatch =
    Boolean(match) &&
    !isMatchEnded &&
    match?.status !== 'finished' &&
    Number(match?.currentMinute ?? 0) === 0 &&
    Number(match?.clockSeconds ?? 0) === 0;
  const [starIntroDoneFor, setStarIntroDoneFor] = useState<string | null>(null);
  const awaitingStarIntro = isStoryMatch && isFreshMatch && starIntroDoneFor !== matchId;
  const showStarIntro = awaitingStarIntro && starCards.length > 0;
  // logic.md 1.9 TU2: the guided tour explains this screen before the kickoff.
  const tutorialHold = useTutorialHoldKickoff();
  // Hold the kickoff while the stars are on screen or still loading.
  const holdKickoff =
    tutorialHold || showStarIntro || (awaitingStarIntro && (isSessionLoading || story.isLoading));
  const [storyResultSeen, setStoryResultSeen] = useState<CampaignCompletion | null>(null);
  const [isStoryReplayOpen, setIsStoryReplayOpen] = useState(false);
  const storyResultSteps = isMatchEnded ? (campaignCompletion?.storySteps ?? []) : [];
  const showStoryResult =
    storyResultSteps.length > 0 && (isStoryReplayOpen || storyResultSeen !== campaignCompletion);

  const clearAutoStartRetry = () => {
    if (autoStartRetryTimerRef.current !== null) {
      clearTimeout(autoStartRetryTimerRef.current);
      autoStartRetryTimerRef.current = null;
    }
  };

  /** Back to where the match was started from: the league, the story, the tour, or the club. */
  const returnToCampaign = () => {
    // Levels, EXP and the match record (logic.md 22.2) have just grown.
    void queryClient.invalidateQueries({ queryKey: ['playerCards'] });
    void queryClient.invalidateQueries({ queryKey: ['campainMatches'] });
    void queryClient.invalidateQueries({ queryKey: ['gameModes'] });
    void queryClient.invalidateQueries({ queryKey: ['session'] });
    router.dismissTo(
      isLeagueMatch ? '/league' : matchMode === 'story' ? '/story' : matchMode === 'tour' ? '/tour' : '/home',
    );
  };

  const closeMatch = () => {
    if (isMatchEnded) {
      returnToCampaign();
      return;
    }
    void queryClient.invalidateQueries({ queryKey: ['campainMatches'] });
    void queryClient.invalidateQueries({ queryKey: ['session'] });
    if (isLeagueMatch) {
      // LG6: the match waits there to be resumed.
      void queryClient.invalidateQueries({ queryKey: ['gameModes'] });
      router.dismissTo('/league');
      return;
    }
    router.dismissTo('/home');
  };

  // The stage and the back button keep one handler for the life of the screen.
  const closeMatchRef = useRef(closeMatch);
  closeMatchRef.current = closeMatch;
  const handleClose = useCallback(() => closeMatchRef.current(), []);

  // Android back is the close button. A sheet opened later is asked first.
  useFocusEffect(
    useCallback(() => {
      const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
        closeMatchRef.current();
        return true;
      });
      return () => subscription.remove();
    }, []),
  );

  const resetCurrentMatch = () => {
    resetMatch.mutate(undefined, {
      onSuccess: (resetMatchState) => {
        clearAutoStartRetry();
        autoStartedMatchRef.current = null;
        setIsAutoTicking(false);
        setIsPaused(false);
        handledMatchEndRef.current = false;
        resetLiveState(resetMatchState);
        setAutoStartCycle((cycle) => cycle + 1);
        void queryClient.invalidateQueries({ queryKey: ['match'] });
      },
    });
  };

  const stopMatch = () => {
    clearAutoStartRetry();
    autoStartedMatchRef.current = matchId ?? null;
    stopAutoTick.mutate(undefined, {
      onSuccess: () => {
        setIsAutoTicking(false);
        setIsPaused(true);
      },
    });
  };

  const resumeMatch = () => {
    startAutoTick(undefined, {
      onSuccess: () => {
        setIsAutoTicking(true);
        setIsPaused(false);
      },
    });
  };

  const openTactics = () => {
    setTacticsApplied(false);
    updateMatchTactics.reset();
    // What the substitutions tab said about the last order has been read.
    matchSubstitutions.acknowledge();
    setLiveTactics(savedTactics ?? DEFAULT_TACTICS);
    setIsTacticsOpen(true);
  };

  useEffect(() => {
    if (!matchId || isLoading || isMatchEnded || holdKickoff || autoStartedMatchRef.current === matchId) {
      return undefined;
    }

    autoStartedMatchRef.current = matchId;
    let cancelled = false;
    let succeeded = false;

    const attemptAutoStart = (attempt: number) => {
      startAutoTick(undefined, {
        onSuccess: () => {
          succeeded = true;
          setIsAutoTicking(true);
          setIsPaused(false);
          autoStartRetryTimerRef.current = null;
        },
        onError: () => {
          if (cancelled || attempt >= AUTO_START_ATTEMPTS) {
            setIsAutoTicking(false);
            // Out of tries: the stop control now offers to start the match by hand.
            if (!cancelled) setIsPaused(true);
            return;
          }
          autoStartRetryTimerRef.current = setTimeout(
            () => attemptAutoStart(attempt + 1),
            attempt * AUTO_START_RETRY_MS,
          );
        },
      });
    };

    attemptAutoStart(1);

    return () => {
      cancelled = true;
      if (autoStartRetryTimerRef.current !== null) {
        clearTimeout(autoStartRetryTimerRef.current);
        autoStartRetryTimerRef.current = null;
      }
      if (!succeeded && autoStartedMatchRef.current === matchId) {
        autoStartedMatchRef.current = null;
      }
    };
  }, [autoStartCycle, holdKickoff, isLoading, isMatchEnded, matchId, startAutoTick]);

  useEffect(() => {
    if (!isMatchEnded || handledMatchEndRef.current) {
      return;
    }

    handledMatchEndRef.current = true;
    setIsAutoTicking(false);
    setIsPaused(false);
    void queryClient.invalidateQueries({ queryKey: ['campainMatches'] });
    void queryClient.invalidateQueries({ queryKey: ['session'] });
  }, [isMatchEnded, queryClient]);

  const awaitingLeagueResult = isLeagueMatch && isMatchEnded && !leagueCompletion;
  useEffect(() => {
    if (!awaitingLeagueResult) return undefined;
    let attempts = 0;
    const timer = setInterval(() => {
      attempts += 1;
      if (attempts >= LEAGUE_RESULT_ATTEMPTS) clearInterval(timer);
      void queryClient.invalidateQueries({ queryKey: ['match'] });
    }, LEAGUE_RESULT_RETRY_MS);
    return () => clearInterval(timer);
  }, [awaitingLeagueResult, queryClient]);

  // The user's club may be the away side: the score alone does not say who won.
  const homeMargin = Number(snapshot?.homeScore ?? 0) - Number(snapshot?.awayScore ?? 0);
  const leagueOutcome: LeagueMatchOutcome | null = leagueContext
    ? {
        result: leagueCompletion?.result ?? resultFromMargin(ownSide === 'away' ? -homeMargin : homeMargin),
        context: leagueContext,
        completion: leagueCompletion,
      }
    : null;

  const openInsights = useCallback(() => setIsInsightsOpen(true), []);

  const controlsBusy = stopAutoTick.isPending || resetMatch.isPending;
  const tacticsControl: MatchControl = {
    icon: 'clipboard-text-outline',
    label: t('match.control.tactics'),
    disabled: !tacticsTeamId || isTacticsLoading || isMatchEnded,
    onPress: openTactics,
  };
  const flowControl: MatchControl =
    isPaused && !isAutoTicking && !isMatchEnded
      ? {
          icon: 'play',
          label: isStartingAutoTick ? t('match.control.resuming') : t('match.control.resume'),
          disabled: !matchId || isStartingAutoTick || controlsBusy || holdKickoff,
          onPress: resumeMatch,
        }
      : {
          icon: 'stop',
          label: stopAutoTick.isPending ? t('match.control.pausing') : t('match.control.pause'),
          disabled: !matchId || !isAutoTicking || controlsBusy || isMatchEnded,
          onPress: stopMatch,
        };
  const resetControl: MatchControl = {
    icon: 'restart',
    label: resetMatch.isPending ? t('match.control.restarting') : t('match.control.restart'),
    disabled: !matchId || isStartingAutoTick || controlsBusy,
    onPress: () => setIsResetConfirmOpen(true),
  };
  // A control that failed says so above the bar for a few seconds; the result panel shows its own retry error.
  const controlFailure = isMatchEnded
    ? null
    : (resetMatch.error ?? stopAutoTick.error ?? setMatchSpeed.error ?? (isPaused ? startAutoTickError : null) ?? null);
  const [readFailure, setReadFailure] = useState<Error | null>(null);
  const controlError = controlFailure && controlFailure !== readFailure ? controlFailure.message : null;

  useEffect(() => {
    if (!controlFailure) return undefined;
    const timer = setTimeout(() => setReadFailure(controlFailure), CONTROL_ERROR_MS);
    return () => clearTimeout(timer);
  }, [controlFailure]);

  return (
    <View style={styles.root}>
      <Screen scroll={false} bleed contentStyle={styles.content}>
        <LiveStage
          snapshot={snapshot}
          status={status}
          homeTeamName={homeTeamName}
          awayTeamName={awayTeamName}
          appearance={appearance ?? null}
          marking={matchInstructions.marking}
          isLoading={isLoading}
          failed={Boolean(error)}
          onTickComplete={ackActiveTick}
          onProgress={playFrameSounds}
          speed={playbackSpeed}
          backlogMs={backlogMs}
          onSpeed={match?.playback?.canChange && !isMatchEnded ? changeSpeed : null}
          isSpeedPending={setMatchSpeed.isPending}
          onClose={handleClose}
        />
        {(connectionLost && !isMatchEnded) || controlError ? (
          // Laid over the foot of the stage from a row without height: the pitch does not move when a notice comes or goes.
          <View style={styles.noticeAnchor}>
            <View style={styles.notices}>
              {connectionLost && !isMatchEnded ? <Notice tone="error">{t('match.connectionLost')}</Notice> : null}
              {controlError ? <Notice tone="error">{controlError}</Notice> : null}
            </View>
          </View>
        ) : null}
        <MatchCoachBar state={matchCoach} disabled={isMatchEnded} />
        <EventTicker events={events} onOpen={openInsights} />
        <MatchControls
          tactics={tacticsControl}
          flow={flowControl}
          reset={isLeagueMatch ? undefined : resetControl}
          onClose={closeMatch}
          bottomInset={Math.max(insets.bottom, space.xs)}
        />
      </Screen>

      <InsightsSheet
        visible={isInsightsOpen}
        onClose={() => setIsInsightsOpen(false)}
        snapshot={snapshot}
        events={events}
        homeTeamName={homeTeamName}
        awayTeamName={awayTeamName}
      />

      <Sheet
        visible={isTacticsOpen}
        onClose={() => setIsTacticsOpen(false)}
        title={t('match.tactics.title')}
        // A substitution waits for a dead ball; the other two tabs apply at the next tick.
        hint={tacticsTab === 'subs' ? t('substitutions.sheetHint') : t('match.tactics.hint')}
        footer={
          tacticsTab === 'players' ? (
            <Button label={t('common.close')} variant="quiet" full onPress={() => setIsTacticsOpen(false)} />
          ) : tacticsTab === 'subs' ? (
            <MatchSubstitutionFooter state={matchSubstitutions} onClose={() => setIsTacticsOpen(false)} />
          ) : (
            <View style={styles.sheetFooter}>
              {tacticsApplied ? <Notice tone="ok">{t('match.tactics.applied')}</Notice> : null}
              {updateMatchTactics.error ? <Notice tone="error">{updateMatchTactics.error.message}</Notice> : null}
              <View style={styles.sheetActions}>
                <Button
                  label={t('common.cancel')}
                  variant="quiet"
                  full
                  style={styles.sheetAction}
                  onPress={() => setIsTacticsOpen(false)}
                />
                <Button
                  label={updateMatchTactics.isPending ? t('match.tactics.applying') : t('match.tactics.apply')}
                  full
                  style={styles.sheetAction}
                  disabled={updateMatchTactics.isPending || isMatchEnded || isTacticsLoading}
                  onPress={() => {
                    // logic.md 7.10 DO: one button for the whole tab, so a formation picked above it goes too.
                    // With nothing else changed, the tactics are not sent (and saved) again.
                    const formation = matchCoach.pickedFormation;
                    if (formation) {
                      matchCoach.changeFormation(formation);
                      if (JSON.stringify(liveTactics) === JSON.stringify(savedTactics ?? DEFAULT_TACTICS)) return;
                    }
                    updateMatchTactics.mutate(liveTactics, {
                      onSuccess: (updated) => {
                        setLiveTactics(updated);
                        setTacticsApplied(true);
                      },
                    });
                  }}
                />
              </View>
            </View>
          )
        }
      >
        <Segmented
          options={[
            { value: 'team', label: t('instructions.tabTeam') },
            { value: 'players', label: t('instructions.tabPlayers') },
            { value: 'subs', label: t('substitutions.tab') },
          ]}
          value={tacticsTab}
          onChange={setTacticsTab}
        />
        {tacticsTab === 'players' ? (
          <MatchInstructionList
            state={matchInstructions}
            onOpen={(player) => {
              // One sheet at a time: the list makes way for the player's sheet and comes back after it.
              setInstructionPlayer(player);
              setInstructionOpening((count) => count + 1);
              setIsTacticsOpen(false);
              setIsInstructionOpen(true);
            }}
          />
        ) : tacticsTab === 'subs' ? (
          <MatchSubstitutionPanel
            state={matchSubstitutions}
            shirtNumbers={ownSide ? appearance?.shirtNumbers[ownSide] : null}
            paused={isPaused && !isAutoTicking}
          />
        ) : isTacticsLoading ? (
          <Txt tone="ash">{t('match.tactics.loading')}</Txt>
        ) : (
          <>
            <MatchCoachPanel state={matchCoach} disabled={isMatchEnded} />
            <TacticsControls
              value={liveTactics}
              onChange={(value) => {
                setLiveTactics(value);
                setTacticsApplied(false);
              }}
              disabled={updateMatchTactics.isPending}
              compact
            />
          </>
        )}
      </Sheet>

      {instructionPlayer ? (
        <MatchInstructionEditor
          key={`${instructionPlayer.id}:${instructionOpening}`}
          visible={isInstructionOpen}
          onClose={() => {
            setIsInstructionOpen(false);
            if (!isMatchEnded) setIsTacticsOpen(true);
          }}
          player={instructionPlayer}
          state={matchInstructions}
          disabled={isMatchEnded}
        />
      ) : null}

      <Confirm
        // A league match is known by its data: the question must not stay open once that has arrived.
        visible={isResetConfirmOpen && !isLeagueMatch}
        title={t('match.restartConfirmTitle')}
        message={t('match.restartConfirmMessage')}
        confirmLabel={t('match.control.restart')}
        onConfirm={() => {
          setIsResetConfirmOpen(false);
          resetCurrentMatch();
        }}
        onCancel={() => setIsResetConfirmOpen(false)}
      />

      {isMatchEnded && snapshot ? (
        <MatchResultOverlay
          snapshot={snapshot}
          reward={matchReward}
          isRetrying={resetMatch.isPending}
          retryError={resetMatch.error?.message}
          onRetry={resetCurrentMatch}
          onContinue={returnToCampaign}
          campaignCompletion={campaignCompletion}
          playerProgress={playerProgress}
          mode={matchMode}
          league={leagueOutcome}
          storyTeamName={storyTeamName}
          onReplayStory={() => setIsStoryReplayOpen(true)}
          homeTeamName={homeTeamName}
          awayTeamName={awayTeamName}
        />
      ) : null}
      {showStarIntro ? (
        <StarIntro
          stars={starCards}
          opponentName={storyStage?.opponent.name ?? awayTeamName}
          onDone={() => setStarIntroDoneFor(matchId ?? null)}
        />
      ) : null}
      {showStoryResult ? (
        <StoryDialogue
          steps={storyResultSteps}
          title={campaignCompletion?.stageTitle ?? storyStage?.title}
          teamName={storyTeamName}
          finalLabel={t('match.viewResult')}
          onDone={() => {
            setStoryResultSeen(campaignCompletion ?? null);
            setIsStoryReplayOpen(false);
          }}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  // The control bar keeps the bottom inset itself.
  content: { paddingBottom: 0 },
  stage: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  empty: { alignSelf: 'stretch', paddingHorizontal: space.xl },
  noticeAnchor: { height: 0, zIndex: 2 },
  notices: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    gap: space.sm,
    paddingHorizontal: space.md,
    paddingBottom: space.sm,
  },
  sheetFooter: { gap: space.sm },
  sheetActions: { flexDirection: 'row', gap: space.sm },
  sheetAction: { flex: 1 },
});
