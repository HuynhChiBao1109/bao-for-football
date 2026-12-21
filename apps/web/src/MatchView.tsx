import { memo, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useNavigate, useParams } from 'react-router-dom';
import './MatchView.css';
import { useMatchMotion, type RenderedMatchSnapshot } from './hooks/useMatchMotion';
import {
  useResetMatch,
  useStartAutoMatchTick,
  useStopAutoMatchTick,
  useUpdateMatchTactics,
} from './hooks/useMatch';
import { useMatchSocket, type LiveMatchEvent } from './hooks/useMatchSocket';
import { EPlayerSkill, skillImage, skillName } from './enums/skill';
import {
  ClipboardIcon,
  CloseIcon,
  RedCardIcon,
  ResetIcon,
  StopIcon,
  WhistleIcon,
} from './components/icons';
import { ROUTES } from './routes';
import type {
  CampaignCompletion,
  GameMode,
  MatchPitchPlayer,
  MatchSnapshot,
  PlayerProgressAward,
} from './types';
import { getStageModeCopy, useStory } from './hooks/useGameModes';
import { StageResultExtras } from './components/modes/StageResultExtras';
import { StoryDialogue } from './components/modes/StoryDialogue';
import { StarIntro } from './components/modes/StarIntro';
import { useSession } from './hooks/useSession';
import { useTactics } from './hooks/useTactics';
import { TacticsControls } from './components/TacticsControls';
import { BallParts } from './components/match/BallSphere';
import { SkillCastLayer } from './components/match/SkillCast';
import { DEFAULT_TACTICS } from './lib/tactics';
import { useTutorialHoldKickoff } from './onboarding/tutorial/tutorialContext';

const MATCH_EVENT = {
  FIRST_HALF_START: 2,
  FIRST_HALF_END: 3,
  SECOND_HALF_START: 4,
  MATCH_END: 6,
  GOAL: 7,
  FREE_KICK: 8,
  PASS: 35,
  SHOOT: 36,
  BLOCK: 37,
  GOALKEEPER_SAVE: 38,
  DRIBBLE: 39,
  INTERCEPTION: 40,
  SKILL_USED: 41,
  TACKLE: 42,
  SLIDE_TACKLE: 43,
  FIRST_HALF_STOPPAGE: 44,
  HALF_TIME_TUNNEL: 45,
  SECOND_HALF_STOPPAGE: 46,
  OFFSIDE: 47,
  GOAL_RESET: 48,
  FOUL: 49,
  THROW_IN: 50,
  CORNER_KICK: 51,
  GOAL_KICK: 52,
  PENALTY: 53,
} as const;

function clampPercent(value: number) {
  return Math.min(100, Math.max(0, value));
}

function toPitchPosition(point: { x: number; y: number }, mirrorY = false) {
  const lateral = clampPercent(point.x);
  const length = clampPercent(mirrorY ? 100 - point.y : point.y);

  return {
    '--pitch-lateral': lateral,
    '--pitch-length': length,
    '--landscape-x-pos': `${length}cqw`,
    '--landscape-y-pos': `${lateral}cqh`,
    '--portrait-x-pos': `${lateral}cqw`,
    '--portrait-y-pos': `${length}cqh`,
  } as CSSProperties;
}

function formatStatus(status: string | undefined, snapshot: MatchSnapshot | null) {
  const step = snapshot?.matchStep;
  const phase = snapshot?.phase ?? status;

  if (step === 'full_time' || phase === 'full_time' || status === 'finished') return 'Hết trận';
  if (step === 'half_time' || phase === 'half_time') return 'Nghỉ giữa hiệp';
  if (step === 'goal_celebration') return 'Bàn thắng';
  if (phase === 'second_half' || step === 'second_half_start') return 'Hiệp 2';
  if (phase === 'first_half' || step === 'first_half_start') return 'Hiệp 1';
  return 'Trực tiếp';
}

function isGoalEvent(snapshot: MatchSnapshot | null) {
  return snapshot?.highlight?.event === MATCH_EVENT.GOAL;
}

function isGoalCelebration(snapshot: MatchSnapshot | null) {
  return snapshot?.matchStep === 'goal_celebration';
}

function hasBallReachedGoal(snapshot: MatchSnapshot) {
  if (isGoalCelebration(snapshot)) return true;
  if (!isGoalEvent(snapshot)) return false;

  const scoringSide = snapshot.highlight?.teamSide ?? snapshot.possession;
  const ballInsideGoalMouth = snapshot.ball.x >= 39.5 && snapshot.ball.x <= 60.5;
  const crossedGoalLine = scoringSide === 'home' ? snapshot.ball.y <= 5.6 : snapshot.ball.y >= 94.4;

  return ballInsideGoalMouth && crossedGoalLine;
}

let matchWhistleAudioContext: AudioContext | null = null;

function getMatchWhistleAudioContext() {
  if (typeof window === 'undefined') return;
  const AudioContextClass =
    window.AudioContext ??
    (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioContextClass) return null;

  if (!matchWhistleAudioContext || matchWhistleAudioContext.state === 'closed') {
    try {
      matchWhistleAudioContext = new AudioContextClass();
    } catch {
      return null;
    }
  }

  return matchWhistleAudioContext;
}

function unlockMatchWhistleAudio() {
  const context = getMatchWhistleAudioContext();
  if (!context || context.state === 'running') return;
  void context.resume().catch(() => undefined);
}

function playKickoffWhistle() {
  playWhistle(2);
}

/** One blast of the referee's whistle, `seconds` long. */
function playWhistle(seconds: number) {
  const context = getMatchWhistleAudioContext();
  if (!context) return;

  void context
    .resume()
    .then(() => {
      const startedAt = context.currentTime;
      const master = context.createGain();
      const upperGain = context.createGain();
      const primary = context.createOscillator();
      const upper = context.createOscillator();
      const vibrato = context.createOscillator();
      const vibratoDepth = context.createGain();

      primary.type = 'sine';
      primary.frequency.setValueAtTime(1880, startedAt);
      upper.type = 'sine';
      upper.frequency.setValueAtTime(2630, startedAt);
      upperGain.gain.setValueAtTime(0.18, startedAt);
      vibrato.type = 'sine';
      vibrato.frequency.setValueAtTime(18, startedAt);
      vibratoDepth.gain.setValueAtTime(55, startedAt);

      const end = startedAt + seconds;
      master.gain.setValueAtTime(0.0001, startedAt);
      master.gain.exponentialRampToValueAtTime(0.1, startedAt + 0.035);
      master.gain.setValueAtTime(0.085, Math.max(startedAt + 0.05, end - 0.28));
      master.gain.exponentialRampToValueAtTime(0.0001, end);

      vibrato.connect(vibratoDepth);
      vibratoDepth.connect(primary.frequency);
      primary.connect(master);
      upper.connect(upperGain);
      upperGain.connect(master);
      master.connect(context.destination);

      primary.start(startedAt);
      upper.start(startedAt);
      vibrato.start(startedAt);
      primary.stop(end + 0.02);
      upper.stop(end + 0.02);
      vibrato.stop(end + 0.02);
    })
    .catch(() => undefined);
}

function useKickoffWhistle(snapshot: MatchSnapshot | null) {
  const playedFrameRef = useRef<string | null>(null);

  useEffect(() => {
    if (!snapshot?.highlight?.kickoffWhistle) return;
    const frameKey = String(snapshot.frameId ?? snapshot.tick ?? 'kickoff');
    if (playedFrameRef.current === frameKey) return;
    playedFrameRef.current = frameKey;
    playKickoffWhistle();
  }, [snapshot?.frameId, snapshot?.highlight?.kickoffWhistle, snapshot?.tick]);
}

/** logic.md 25.9 T9 / T11: frames the referee stops play for, and restarts he whistles. */
const STOPPAGE_EVENTS: ReadonlySet<number> = new Set([
  MATCH_EVENT.FOUL,
  MATCH_EVENT.OFFSIDE,
  MATCH_EVENT.CORNER_KICK,
  MATCH_EVENT.PENALTY,
  MATCH_EVENT.FREE_KICK,
]);
const WHISTLED_RESTARTS: ReadonlySet<number> = new Set([
  MATCH_EVENT.FREE_KICK,
  MATCH_EVENT.PENALTY,
  MATCH_EVENT.CORNER_KICK,
]);
const STOPPAGE_WHISTLE_SECONDS = 0.55;
const RESTART_WHISTLE_SECONDS = 0.3;
/**
 * T11: the restart whistle sounds this long before the set-up frame ends:
 * players stand still, the whistle, a short gap, then the kick.
 */
const RESTART_WHISTLE_LEAD_MS = 700;

function useRefereeWhistles(snapshot: MatchSnapshot | null) {
  const previousRef = useRef<MatchSnapshot | null>(null);
  const restartTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!snapshot) return;
    const previous = previousRef.current;
    if (previous && (previous.frameId ?? previous.tick) === (snapshot.frameId ?? snapshot.tick)) return;
    previousRef.current = snapshot;
    // The set-up frame ended before its timer: the whistle still comes before the kick.
    if (restartTimerRef.current !== null) {
      window.clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
      playWhistle(RESTART_WHISTLE_SECONDS);
    }
    if (!previous) return;
    const event = Number(snapshot.highlight?.event ?? -1);
    const previousEvent = Number(previous.highlight?.event ?? -1);
    // T9: play stops. A free kick or penalty given for a foul has had its whistle already.
    const followsStoppage =
      previousEvent === MATCH_EVENT.FOUL || previousEvent === MATCH_EVENT.OFFSIDE;
    if (STOPPAGE_EVENTS.has(event) && !(followsStoppage && event !== MATCH_EVENT.FOUL)) {
      playWhistle(STOPPAGE_WHISTLE_SECONDS);
    }
    // T11: players are in place and still; the referee whistles, then the kick.
    const holdMs = Number(snapshot.highlight?.restartHoldMs ?? 0);
    if (WHISTLED_RESTARTS.has(event) && holdMs > 0) {
      const frameMs = Number(snapshot.durationMs ?? 0);
      restartTimerRef.current = window.setTimeout(
        () => {
          restartTimerRef.current = null;
          playWhistle(RESTART_WHISTLE_SECONDS);
        },
        Math.max(0, frameMs - Math.min(holdMs, RESTART_WHISTLE_LEAD_MS)),
      );
    }
  }, [snapshot]);

  useEffect(
    () => () => {
      if (restartTimerRef.current !== null) window.clearTimeout(restartTimerRef.current);
    },
    [],
  );
}

/** T9: what the referee has given, shown for the length of the frame. */
function getStoppageInfo(snapshot: MatchSnapshot): { title: string; detail: string } | null {
  const event = Number(snapshot.highlight?.event ?? -1);
  const side =
    snapshot.highlight?.teamSide === 'home'
      ? 'đội nhà'
      : snapshot.highlight?.teamSide === 'away'
        ? 'đội khách'
        : '';
  const detail = String(snapshot.highlight?.label ?? '').replace(/^Tick \d+:\s*/, '');
  switch (event) {
    case MATCH_EVENT.FOUL:
      return { title: 'Phạm lỗi', detail };
    case MATCH_EVENT.OFFSIDE:
      return { title: 'Việt vị', detail };
    case MATCH_EVENT.FREE_KICK:
      return { title: 'Đá phạt', detail: side ? `Đá phạt cho ${side}` : detail };
    case MATCH_EVENT.CORNER_KICK:
      return { title: 'Phạt góc', detail: side ? `Phạt góc cho ${side}` : detail };
    case MATCH_EVENT.PENALTY:
      return { title: 'Penalty!', detail: side ? `Phạt đền cho ${side}` : detail };
    default:
      return null;
  }
}

function isShotEvent(snapshot: MatchSnapshot | null) {
  return (
    snapshot?.highlight?.event === MATCH_EVENT.SHOOT ||
    snapshot?.highlight?.event === MATCH_EVENT.GOALKEEPER_SAVE ||
    isGoalEvent(snapshot)
  );
}

function isPassEvent(snapshot: MatchSnapshot | null) {
  return snapshot?.highlight?.event === MATCH_EVENT.PASS;
}

function isTackleEvent(snapshot: MatchSnapshot | null) {
  return (
    (snapshot?.highlight?.event === MATCH_EVENT.TACKLE && !snapshot.highlight.outcome) ||
    snapshot?.highlight?.event === MATCH_EVENT.SLIDE_TACKLE
  );
}

function isThunderShot(snapshot: MatchSnapshot | null) {
  return (
    snapshot?.ball?.skillTrajectory === EPlayerSkill.SHOOT_THUNDER ||
    snapshot?.highlight?.skill === EPlayerSkill.SHOOT_THUNDER
  );
}

function isMagicDribble(snapshot: MatchSnapshot | null) {
  return (
    snapshot?.ball?.skillTrajectory === EPlayerSkill.DRIBBLE_MAGIC ||
    snapshot?.highlight?.skill === EPlayerSkill.DRIBBLE_MAGIC
  );
}

function isTankTackle(snapshot: MatchSnapshot | null) {
  return (
    snapshot?.ball?.skillTrajectory === EPlayerSkill.TANK_TACKLE ||
    snapshot?.highlight?.skill === EPlayerSkill.TANK_TACKLE
  );
}

function isLightningDribble(snapshot: MatchSnapshot | null) {
  return (
    snapshot?.ball?.skillTrajectory === EPlayerSkill.LIGHTNING_DRIBBLE ||
    snapshot?.highlight?.skill === EPlayerSkill.LIGHTNING_DRIBBLE
  );
}

function isKaiserShot(snapshot: MatchSnapshot | null) {
  return (
    snapshot?.ball?.skillTrajectory === EPlayerSkill.KAISER_SHOT ||
    snapshot?.highlight?.skill === EPlayerSkill.KAISER_SHOT
  );
}

function isEagleEye(snapshot: MatchSnapshot | null) {
  return (
    snapshot?.ball?.skillTrajectory === EPlayerSkill.EAGLE_EYE ||
    snapshot?.highlight?.skill === EPlayerSkill.EAGLE_EYE
  );
}

/** Titles by case id of logic.md section 25; they replace the generic event title. */
const OUTCOME_VIEWS: Record<string, { title: string; className: string }> = {
  B7: { title: 'Giành bóng', className: 'match-event--defense' },
  B8: { title: 'Tranh chấp', className: 'match-event--defense' },
  B9: { title: 'Tranh bóng', className: 'match-event--standard' },
  S11: { title: 'Chặn cú sút', className: 'match-event--defense' },
  S12: { title: 'Chặn sút qua vạch', className: 'match-event--defense' },
  S13: { title: 'Chặn và giữ bóng', className: 'match-event--defense' },
  S15: { title: 'Đẩy bóng ra biên', className: 'match-event--defense' },
  S16: { title: 'Đẩy bóng qua vạch', className: 'match-event--defense' },
  S17: { title: 'Đẩy bóng trước mặt', className: 'match-event--defense' },
  S18: { title: 'Trúng khung gỗ', className: 'match-event--shot' },
  S19: { title: 'Trúng khung gỗ ra ngoài', className: 'match-event--shot' },
  P2: { title: 'Chặn đường chuyền', className: 'match-event--defense' },
  P4: { title: 'Cắt bóng bật ra', className: 'match-event--defense' },
  P5: { title: 'Chuyền hỏng', className: 'match-event--pass' },
  P6: { title: 'Chuyền ra ngoài', className: 'match-event--pass' },
  P7: { title: 'Đồng đội lấy bóng', className: 'match-event--pass' },
  P10: { title: 'Khống chế lỗi', className: 'match-event--standard' },
  D6: { title: 'Chạm bóng hỏng', className: 'match-event--standard' },
  A2: { title: 'Đánh đầu nhả bóng', className: 'match-event--pass' },
  A3: { title: 'Đánh đầu phá bóng', className: 'match-event--defense' },
  A4: { title: 'Đánh đầu ra ngoài', className: 'match-event--defense' },
  A6: { title: 'Đấm bóng', className: 'match-event--defense' },
  C1: { title: 'Phá bóng', className: 'match-event--defense' },
  C2: { title: 'Phá bóng', className: 'match-event--defense' },
  C3: { title: 'Phá bóng', className: 'match-event--defense' },
  C5: { title: 'Thủ môn phá bóng', className: 'match-event--defense' },
  C6: { title: 'Phá bóng', className: 'match-event--defense' },
  G4: { title: 'Thủ môn bắt bóng', className: 'match-event--defense' },
  G5: { title: 'Thủ môn lao ra', className: 'match-event--defense' },
  T1: { title: 'Ném biên', className: 'match-event--pass' },
  T2: { title: 'Phát bóng', className: 'match-event--pass' },
};

function getEventView(eventCode: number | null | undefined, outcome?: string | null) {
  // The owner's side keeping a ball it was already playing is a reception.
  if (eventCode === MATCH_EVENT.DRIBBLE && outcome === 'B7') {
    return { title: 'Nhận bóng', className: 'match-event--pass' };
  }
  const outcomeView = outcome && eventCode !== MATCH_EVENT.GOAL ? OUTCOME_VIEWS[outcome] : null;
  if (outcomeView) return outcomeView;

  switch (eventCode) {
    case MATCH_EVENT.FIRST_HALF_START:
      return { title: 'Bắt đầu hiệp 1', className: 'match-event--start' };
    case MATCH_EVENT.FIRST_HALF_STOPPAGE:
      return { title: 'Bù giờ', className: 'match-event--start' };
    case MATCH_EVENT.FIRST_HALF_END:
      return { title: 'Hết hiệp 1', className: 'match-event--start' };
    case MATCH_EVENT.HALF_TIME_TUNNEL:
      return { title: 'Vào đường hầm', className: 'match-event--start' };
    case MATCH_EVENT.SECOND_HALF_START:
      return { title: 'Bắt đầu hiệp 2', className: 'match-event--start' };
    case MATCH_EVENT.SECOND_HALF_STOPPAGE:
      return { title: 'Bù giờ', className: 'match-event--start' };
    case MATCH_EVENT.MATCH_END:
      return { title: 'Hết trận', className: 'match-event--goal' };
    case MATCH_EVENT.FREE_KICK:
      return { title: 'Đá phạt', className: 'match-event--pass' };
    case MATCH_EVENT.PASS:
      return { title: 'Chuyền bóng', className: 'match-event--pass' };
    case MATCH_EVENT.SHOOT:
      return { title: 'Sút', className: 'match-event--shot' };
    case MATCH_EVENT.BLOCK:
      return { title: 'Chặn bóng', className: 'match-event--defense' };
    case MATCH_EVENT.GOALKEEPER_SAVE:
      return { title: 'Cứu thua', className: 'match-event--defense' };
    case MATCH_EVENT.DRIBBLE:
      return { title: 'Dẫn bóng', className: 'match-event--standard' };
    case MATCH_EVENT.INTERCEPTION:
      return { title: 'Cắt bóng', className: 'match-event--defense' };
    case MATCH_EVENT.SKILL_USED:
      return { title: 'Kỹ năng', className: 'match-event--skill' };
    case MATCH_EVENT.TACKLE:
      return { title: 'Tắc bóng', className: 'match-event--defense' };
    case MATCH_EVENT.SLIDE_TACKLE:
      return { title: 'Xoạc bóng', className: 'match-event--defense' };
    case MATCH_EVENT.OFFSIDE:
      return { title: 'Việt vị', className: 'match-event--defense' };
    case MATCH_EVENT.GOAL_RESET:
      return { title: 'Ăn mừng', className: 'match-event--goal' };
    case MATCH_EVENT.FOUL:
      return { title: 'Phạm lỗi', className: 'match-event--defense' };
    case MATCH_EVENT.THROW_IN:
      return { title: 'Ném biên', className: 'match-event--pass' };
    case MATCH_EVENT.CORNER_KICK:
      return { title: 'Phạt góc', className: 'match-event--shot' };
    case MATCH_EVENT.GOAL_KICK:
      return { title: 'Phát bóng', className: 'match-event--pass' };
    case MATCH_EVENT.PENALTY:
      return { title: 'Phạt đền', className: 'match-event--shot' };
    case 7:
      return { title: 'Bàn thắng', className: 'match-event--goal' };
    default:
      return {
        title: 'Tình huống',
        className: 'match-event--standard',
      };
  }
}

function getPlayerInitials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function getPlayerDisplayName(name: string) {
  const normalizedName = name.trim();
  if (normalizedName.length <= 12) return normalizedName;

  const parts = normalizedName.split(/\s+/).filter(Boolean);
  const lastName = parts.at(-1) ?? normalizedName;
  return lastName.length <= 12 ? lastName : `${lastName.slice(0, 11)}…`;
}

function skillCode(skill: number) {
  if (skill === EPlayerSkill.SHOOT_THUNDER) return 'TS';
  if (skill === EPlayerSkill.DRIBBLE_MAGIC) return 'MD';
  if (skill === EPlayerSkill.TANK_TACKLE) return 'TT';
  if (skill === EPlayerSkill.LIGHTNING_DRIBBLE) return 'LD';
  if (skill === EPlayerSkill.KAISER_SHOT) return 'KS';
  if (skill === EPlayerSkill.EAGLE_EYE) return 'EE';
  if (skill === EPlayerSkill.IRON_GRIP) return 'IG';
  if (skill === EPlayerSkill.ARC_CROSS) return 'AC';
  if (skill === EPlayerSkill.CRESCENT_SHOT) return 'CS';
  return 'SK';
}

export function Scoreboard({
  snapshot,
  status,
  homeTeamName,
  awayTeamName,
}: {
  snapshot: MatchSnapshot | null;
  status: string;
  homeTeamName: string;
  awayTeamName: string;
}) {
  return (
    <header className="match-scoreboard" data-tutorial="match-scoreboard">
      <div className="match-scoreboard__team">
        <span className="match-scoreboard__dot match-scoreboard__dot--home" aria-hidden="true" />
        <span className="match-scoreboard__team-name">{homeTeamName}</span>
      </div>
      <div className="match-scoreboard__center">
        <span className="match-scoreboard__clock">
          <small>Thời gian</small>
          {snapshot?.clockLabel ?? '00:00'}
        </span>
        <strong className="match-scoreboard__score">
          {snapshot?.homeScore ?? 0}
          <span>:</span>
          {snapshot?.awayScore ?? 0}
        </strong>
        <span className="match-scoreboard__status">
          <i className="match-scoreboard__live" aria-hidden="true" />
          {formatStatus(status, snapshot)}
        </span>
      </div>
      <div className="match-scoreboard__team match-scoreboard__team--away">
        <span className="match-scoreboard__team-name">{awayTeamName}</span>
        <span className="match-scoreboard__dot match-scoreboard__dot--away" aria-hidden="true" />
      </div>
    </header>
  );
}

const PitchLines = memo(function PitchLines() {
  return (
    <div className="match-pitch__lines" aria-hidden="true">
      <div className="pitch-line pitch-line--outer" />
      <div className="pitch-line pitch-line--mid" />
      <div className="pitch-circle pitch-circle--center" />
      <div className="pitch-spot pitch-spot--center" />
      <div className="pitch-box pitch-box--penalty pitch-box--home" />
      <div className="pitch-box pitch-box--penalty pitch-box--away" />
      <div className="pitch-box pitch-box--goal pitch-box--home" />
      <div className="pitch-box pitch-box--goal pitch-box--away" />
      <div className="pitch-spot pitch-spot--home" />
      <div className="pitch-spot pitch-spot--away" />
      <div className="pitch-goal pitch-goal--home" />
      <div className="pitch-goal pitch-goal--away" />
    </div>
  );
});

const PlayerCircle = memo(function PlayerCircle({
  player,
  activeHighlight,
  celebrating,
  slideTackleActive,
  casting,
  mirrorY,
}: {
  player: MatchPitchPlayer;
  activeHighlight: boolean;
  celebrating: boolean;
  slideTackleActive: boolean;
  /** Charging a skill: lit above the frozen pitch. */
  casting: boolean;
  mirrorY: boolean;
}) {
  const teamClass = player.teamSide === 'away' ? 'player-circle--away' : 'player-circle--home';
  const isGoalkeeper = player.position === 'GK';
  const keeperAction =
    player.aiState === 'KEEPER_DIVE'
      ? 'dive'
      : player.aiState === 'KEEPER_CATCH'
        ? 'catch'
        : player.aiState === 'KEEPER_HOLD'
          ? 'hold'
          : null;
  const skillCharges = player.skillCharges ?? [];
  // A full bar wraps the player in the skill's colour until he uses it.
  const readySkill = player.activeSkill
    ? null
    : (skillCharges.find((item) => item.charge >= 100)?.skill ?? null);
  const stamina =
    player.stamina === null || player.stamina === undefined ? null : Number(player.stamina);
  const statusLabel = [
    stamina !== null ? `thể lực ${Math.round(stamina)}%` : '',
    ...skillCharges.map(
      (item) => `nộ ${skillName(item.skill) ?? 'kỹ năng'} ${Math.round(item.charge)}%`,
    ),
  ]
    .filter(Boolean)
    .join(', ');
  const statusBars = (stamina !== null ? 1 : 0) + skillCharges.length;
  const style = {
    ...toPitchPosition(player, mirrorY),
    '--status-bars': statusBars,
    // logic.md 25.37 LB6: the save dive is timed to the ball's arrival.
    '--keeper-dive-delay': `${Math.round(player.diveDelayMs ?? 0)}ms`,
  } as CSSProperties;
  const diveDirection =
    Number(player.move?.directionX ?? player.vx ?? 0) < -0.08
      ? 'left'
      : Number(player.move?.directionX ?? player.vx ?? 0) > 0.08
        ? 'right'
        : 'center';

  return (
    <div
      className={[
        'player-node',
        isGoalkeeper ? 'player-node--goalkeeper' : '',
        keeperAction ? `player-node--keeper-${keeperAction}` : '',
        player.hasBall ? 'player-node--has-ball' : '',
        activeHighlight ? 'player-node--highlight' : '',
        celebrating ? 'player-node--celebrating' : '',
        slideTackleActive ? 'player-node--slide-tackle' : '',
        casting ? 'player-node--casting' : '',
        readySkill ? 'player-node--skill-ready' : '',
        player.activeSkill === EPlayerSkill.DRIBBLE_MAGIC ? 'player-node--magic-dribble' : '',
        player.activeSkill === EPlayerSkill.LIGHTNING_DRIBBLE
          ? 'player-node--lightning-dribble'
          : '',
        player.activeSkill === EPlayerSkill.TANK_TACKLE ? 'player-node--tank-tackle' : '',
        player.activeSkill === EPlayerSkill.KAISER_SHOT ? 'player-node--kaiser-shot' : '',
        player.activeSkill === EPlayerSkill.EAGLE_EYE ? 'player-node--eagle-eye' : '',
      ].join(' ')}
      data-dive-direction={
        keeperAction === 'dive' || keeperAction === 'catch' ? diveDirection : undefined
      }
      data-team-side={player.teamSide}
      data-position={player.position}
      data-ready-skill={readySkill ?? undefined}
      style={style}
      role="img"
      aria-label={`${player.name}, số ${player.jerseyNumber ?? player.id}, ${player.position}, ${player.teamSide === 'away' ? 'đội khách' : 'đội nhà'}${player.hasBall ? ', đang giữ bóng' : ''}${statusLabel ? `, ${statusLabel}` : ''}${readySkill ? `, sẵn sàng ${skillName(readySkill) ?? 'kỹ năng'}` : ''}`}
      title={`${player.name} - ${player.position}`}
    >
      <span className="player-ground-ring" aria-hidden="true" />
      {readySkill ? <span className="player-ready-aura" aria-hidden="true" /> : null}
      <span className="player-control-indicator" aria-hidden="true" />
      <div className={`player-circle ${teamClass}`}>
        {player.avatarUrl ? (
          <img src={player.avatarUrl} alt="" className="player-avatar" />
        ) : (
          <span className="player-avatar player-avatar--fallback">
            {getPlayerInitials(player.name)}
          </span>
        )}
        <span className="player-number">{player.jerseyNumber ?? player.id}</span>
      </div>
      {player.activeSkill ? (
        <span className="player-skill-badge" title={skillName(player.activeSkill) ?? 'Kỹ năng'}>
          {skillCode(player.activeSkill)}
        </span>
      ) : null}
      {player.card ? (
        <span
          className={`player-card player-card--${player.card}`}
          title={player.card === 'red' ? 'Thẻ đỏ' : 'Thẻ vàng'}
          aria-label={player.card === 'red' ? 'Thẻ đỏ' : 'Thẻ vàng'}
        />
      ) : null}
      <span className="player-name">{getPlayerDisplayName(player.name)}</span>
      {stamina !== null || skillCharges.length ? (
        <span className="player-status" aria-hidden="true">
          {stamina !== null ? (
            <span
              className="player-status__bar player-status__bar--stamina"
              data-level={stamina < 40 ? 'low' : stamina < 60 ? 'mid' : 'high'}
            >
              <i style={{ transform: `scaleX(${(Math.min(100, Math.max(0, stamina)) / 100).toFixed(3)})` }} />
            </span>
          ) : null}
          {skillCharges.map((item) => (
            <span
              className="player-status__bar player-status__bar--rage"
              data-skill={item.skill}
              data-ready={item.charge >= 100}
              key={`${player.id}-${item.skill}`}
            >
              <i style={{ transform: `scaleX(${(Math.min(100, Math.max(0, item.charge)) / 100).toFixed(3)})` }} />
            </span>
          ))}
        </span>
      ) : null}
    </div>
  );
});

const PlayerLayer = memo(function PlayerLayer({
  homePlayers,
  awayPlayers,
  highlightedPlayerId,
  celebratingSide,
  slideTackleActorId,
  castingPlayerId,
  mirrorY,
}: {
  homePlayers: MatchPitchPlayer[];
  awayPlayers: MatchPitchPlayer[];
  highlightedPlayerId?: string | null;
  celebratingSide?: 'home' | 'away' | null;
  slideTackleActorId?: string | null;
  castingPlayerId?: string | null;
  mirrorY: boolean;
}) {
  return (
    <>
      {[...homePlayers, ...awayPlayers].map((player) => (
        <PlayerCircle
          key={`${player.teamSide}-${player.id}`}
          player={player}
          activeHighlight={Boolean(highlightedPlayerId && player.id === highlightedPlayerId)}
          celebrating={Boolean(celebratingSide && player.teamSide === celebratingSide)}
          slideTackleActive={Boolean(slideTackleActorId && player.id === slideTackleActorId)}
          casting={Boolean(castingPlayerId && String(player.id) === castingPlayerId)}
          mirrorY={mirrorY}
        />
      ))}
    </>
  );
});

function Ball({
  snapshot,
  charging,
  mirrorY,
}: {
  snapshot: MatchSnapshot & { ball: MatchSnapshot['ball'] & { height?: number } };
  /** A skill is charging: the ball waits at the player's feet, lit. */
  charging: boolean;
  mirrorY: boolean;
}) {
  const height = Math.max(0, Number(snapshot.ball.height ?? 0));
  const style = {
    ...toPitchPosition(snapshot.ball, mirrorY),
    '--ball-height': height.toFixed(3),
  } as CSSProperties;
  const thunderShot = isThunderShot(snapshot);
  const magicDribble = isMagicDribble(snapshot);
  const tankTackle = isTankTackle(snapshot);
  const lightningDribble = isLightningDribble(snapshot);
  const kaiserShot = isKaiserShot(snapshot);
  const eagleEye = isEagleEye(snapshot);
  const moving = !snapshot.ball.ownerPlayerId || isShotEvent(snapshot) || isPassEvent(snapshot);

  return (
    <div
      className={[
        'match-ball',
        isShotEvent(snapshot) ? 'match-ball--shot' : '',
        isPassEvent(snapshot) ? 'match-ball--pass' : '',
        isTackleEvent(snapshot) ? 'match-ball--tackle' : '',
        moving && !charging ? 'match-ball--moving' : '',
        charging ? 'match-ball--charging' : '',
        height > 0.4 ? 'match-ball--airborne' : '',
        thunderShot ? 'match-ball--thunder' : '',
        magicDribble ? 'match-ball--magic' : '',
        lightningDribble ? 'match-ball--lightning' : '',
        tankTackle ? 'match-ball--tank' : '',
        kaiserShot ? 'match-ball--kaiser' : '',
        eagleEye ? 'match-ball--eagle' : '',
      ].join(' ')}
      style={style}
      role="img"
      aria-label={height > 0.4 ? 'Bóng đang bay' : 'Bóng'}
    >
      <BallParts />
    </div>
  );
}

const SkillOverlay = memo(function SkillOverlay({ skill }: { skill?: number | null }) {
  if (!skill) {
    return null;
  }

  return (
    <div className="skill-overlay" data-skill={skill} aria-hidden="true">
      <span className="skill-overlay__wash" />
      <span className="skill-overlay__pulse" />
      <div className="skill-overlay__label">
        <img className="skill-overlay__emblem" src={skillImage(skill)} alt="" />
        <span>Kích hoạt kỹ năng</span>
        <strong>{skillName(skill)}</strong>
      </div>
    </div>
  );
});

const GoalOverlay = memo(function GoalOverlay({
  show,
  celebrating,
  label,
}: {
  show: boolean;
  celebrating: boolean;
  label: string;
}) {
  if (!show) {
    return null;
  }

  return (
    <div
      className={`goal-overlay ${celebrating ? 'goal-overlay--celebration' : ''}`}
      role="status"
      aria-live="polite"
    >
      {celebrating ? (
        <span className="goal-confetti" aria-hidden="true">
          {Array.from({ length: 12 }, (_, index) => (
            <i key={index} />
          ))}
        </span>
      ) : null}
      <strong>Bàn thắng!</strong>
      <span>{label}</span>
    </div>
  );
});

const StoppageOverlay = memo(function StoppageOverlay({
  info,
}: {
  info: { title: string; detail: string } | null;
}) {
  if (!info) return null;

  return (
    <div className="stoppage-banner" role="status" aria-live="polite">
      <WhistleIcon className="stoppage-banner__icon" size={22} />
      <strong>{info.title}</strong>
      {info.detail ? <span>{info.detail}</span> : null}
    </div>
  );
});

const KickoffWhistleOverlay = memo(function KickoffWhistleOverlay({ show }: { show: boolean }) {
  if (!show) return null;

  return (
    <div className="kickoff-whistle" role="status" aria-live="polite">
      <WhistleIcon className="kickoff-whistle__icon" size={40} />
      <strong>Giao bóng</strong>
      <span>Trọng tài thổi còi</span>
    </div>
  );
});

/** logic.md 5.8: EXP each player got, level-ups first. */
function PlayerProgressList({ awards }: { awards: PlayerProgressAward[] }) {
  if (!awards.length) return null;
  const rows = [...awards]
    .filter((award) => award.expGained > 0 || award.levelAfter > award.levelBefore)
    .sort(
      (left, right) =>
        right.levelAfter - right.levelBefore - (left.levelAfter - left.levelBefore) ||
        right.expGained - left.expGained,
    )
    .slice(0, 11);
  const levelUps = awards.filter((award) => award.levelAfter > award.levelBefore).length;
  if (!rows.length) return null;
  return (
    <div className="match-result-progress">
      <div className="match-result-progress__head">
        <span>Kinh nghiệm</span>
        {levelUps > 0 ? <strong>{levelUps} cầu thủ lên cấp</strong> : null}
      </div>
      <ul>
        {rows.map((award) => {
          const levelled = award.levelAfter > award.levelBefore;
          const gained = Object.values(award.statGains ?? {}).reduce(
            (sum, value) => sum + Number(value),
            0,
          );
          return (
            <li key={award.userPlayerId} data-levelled={levelled || undefined}>
              <span>{award.name}</span>
              <b>+{award.expGained} EXP</b>
              {levelled ? (
                <em>
                  Cấp {award.levelBefore} → {award.levelAfter}
                  {gained > 0 ? ` · +${gained} chỉ số` : ''}
                </em>
              ) : null}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function MatchResultOverlay({
  snapshot,
  reward,
  isRetrying,
  retryError,
  onRetry,
  onContinue,
  campaignCompletion,
  playerProgress = [],
  mode,
  storyTeamName,
  onReplayStory,
}: {
  snapshot: MatchSnapshot;
  reward: number;
  isRetrying: boolean;
  retryError?: string;
  onRetry: () => void;
  onContinue: () => void;
  campaignCompletion?: CampaignCompletion | null;
  playerProgress?: PlayerProgressAward[];
  mode?: GameMode;
  /** logic.md 1.8 S11: fills {doi_nha}; replays the "Thắng" / "Thua" dialogue. */
  storyTeamName?: string | null;
  onReplayStory?: () => void;
}) {
  const won = campaignCompletion?.stageCleared ?? snapshot.homeScore > snapshot.awayScore;
  const draw = snapshot.homeScore === snapshot.awayScore;
  const rewardGranted = campaignCompletion?.rewardGranted ?? reward;
  // logic.md 1.7 / 1.8: the tour and the story use their own words.
  const modeCopy = getStageModeCopy(campaignCompletion?.mode ?? mode);

  return (
    <div
      className="match-result-overlay"
      data-tutorial="match-result"
      data-result={won ? 'win' : 'retry'}
      role="dialog"
      aria-modal="true"
    >
      <section className="match-result-panel">
        <span className="match-result-panel__eyebrow">{modeCopy?.eyebrow ?? 'Kết quả Campaign'}</span>
        <strong className="match-result-panel__title">
          {won ? (modeCopy?.wonTitle ?? 'Chiến thắng') : (modeCopy?.lostTitle ?? 'Chưa qua màn')}
        </strong>
        <div className="match-result-panel__score" aria-label="Tỉ số chung cuộc">
          <span>{snapshot.homeScore}</span>
          <i>:</i>
          <span>{snapshot.awayScore}</span>
        </div>
        <p className="match-result-panel__message">
          {won
            ? campaignCompletion?.campaignCompleted
              ? (modeCopy?.completed ?? 'Đã qua màn. Bạn đã hoàn thành chuỗi Campaign này.')
              : campaignCompletion?.nextStageUnlocked
                ? (modeCopy?.next ??
                  `Đã qua màn ${campaignCompletion.completedLevel}. Màn ${campaignCompletion.unlockedLevel} đã được mở khoá.`)
                : 'Đã qua màn. Trận Campaign tiếp theo đã được mở khoá.'
            : modeCopy
              ? modeCopy.notCleared
              : draw
                ? 'Trận đấu hoà. Bạn cần thắng để qua màn này.'
                : 'Màn này vẫn bị khoá. Điều chỉnh đội hình rồi đá lại.'}
        </p>
        <StageResultExtras
          completion={campaignCompletion}
          teamName={storyTeamName}
          onReplayStory={onReplayStory}
        />
        {won && rewardGranted > 0 ? (
          <div className="match-result-panel__reward">
            <span>Phần thưởng</span>
            <strong>+{rewardGranted.toLocaleString()}</strong>
          </div>
        ) : null}
        <PlayerProgressList awards={playerProgress} />
        {retryError ? <p className="match-result-panel__error">{retryError}</p> : null}
        <div className="match-result-panel__actions">
          {won ? (
            <button
              type="button"
              className="match-result-button match-result-button--primary"
              data-tutorial="match-result-continue"
              onClick={onContinue}
            >
              {modeCopy?.continueLabel ?? 'Tiếp tục Campaign'}
            </button>
          ) : (
            <>
              <button
                type="button"
                className="match-result-button match-result-button--primary"
                disabled={isRetrying}
                onClick={onRetry}
              >
                {isRetrying ? 'Đang đặt lại…' : 'Đá lại trận'}
              </button>
              <button
                type="button"
                className="match-result-button"
                data-tutorial="match-result-continue"
                onClick={onContinue}
              >
                {modeCopy?.backLabel ?? 'Về Campaign'}
              </button>
            </>
          )}
        </div>
      </section>
    </div>
  );
}

function MatchStatistics({
  snapshot,
  homeTeamName,
  awayTeamName,
}: {
  snapshot: MatchSnapshot | null;
  homeTeamName: string;
  awayTeamName: string;
}) {
  const home = snapshot?.matchStats?.home;
  const away = snapshot?.matchStats?.away;
  const homePossessionMs = Number(home?.possessionMs ?? 0);
  const awayPossessionMs = Number(away?.possessionMs ?? 0);
  const totalPossessionMs = homePossessionMs + awayPossessionMs;
  const homePossession =
    totalPossessionMs > 0 ? Math.round((homePossessionMs / totalPossessionMs) * 100) : 50;
  const awayPossession = 100 - homePossession;
  const passAccuracy = (completed = 0, attempted = 0) =>
    attempted > 0 ? `${Math.round((completed / attempted) * 100)}%` : '0%';
  const metrics = [
    {
      label: 'Kiểm soát bóng',
      home: `${homePossession}%`,
      away: `${awayPossession}%`,
    },
    {
      label: 'Sút',
      home: home?.shots ?? 0,
      away: away?.shots ?? 0,
    },
    {
      label: 'Sút trúng đích',
      home: home?.shotsOnTarget ?? 0,
      away: away?.shotsOnTarget ?? 0,
    },
    {
      label: 'Chuyền',
      home: `${home?.passesCompleted ?? 0}/${home?.passesAttempted ?? 0}`,
      away: `${away?.passesCompleted ?? 0}/${away?.passesAttempted ?? 0}`,
    },
    {
      label: 'Chuyền chính xác',
      home: passAccuracy(home?.passesCompleted, home?.passesAttempted),
      away: passAccuracy(away?.passesCompleted, away?.passesAttempted),
    },
    {
      label: 'Tắc bóng',
      home: home?.tackles ?? 0,
      away: away?.tackles ?? 0,
    },
    {
      label: 'Phạm lỗi',
      home: home?.fouls ?? 0,
      away: away?.fouls ?? 0,
    },
    {
      label: 'Việt vị',
      home: home?.offsides ?? 0,
      away: away?.offsides ?? 0,
    },
    {
      label: 'Phạt góc',
      home: home?.corners ?? 0,
      away: away?.corners ?? 0,
    },
    {
      label: 'Cứu thua',
      home: home?.saves ?? 0,
      away: away?.saves ?? 0,
    },
  ];

  return (
    <section className="match-statistics" aria-label="Thống kê trận đấu">
      <header className="match-insight-head">
        <strong>Thống kê trận đấu</strong>
      </header>
      <div className="match-statistics__teams" aria-hidden="true">
        <span>{homeTeamName}</span>
        <span>{awayTeamName}</span>
      </div>
      <div className="match-statistics__grid">
        {metrics.map((metric) => (
          <article className="match-statistic" key={metric.label}>
            <strong>{metric.home}</strong>
            <span>{metric.label}</span>
            <strong>{metric.away}</strong>
          </article>
        ))}
      </div>
    </section>
  );
}

function GoalScorers({ snapshot }: { snapshot: MatchSnapshot | null }) {
  const scorers = snapshot?.matchStats?.scorers ?? [];

  return (
    <section className="match-scorers" aria-label="Cầu thủ ghi bàn">
      <header className="match-insight-head">
        <strong>Cầu thủ ghi bàn</strong>
      </header>
      <div className="match-scorers__list">
        {scorers.length === 0 ? (
          <p className="match-scorers__empty">Chưa có bàn thắng.</p>
        ) : (
          scorers.map((scorer) => (
            <article className="match-scorer" key={`${scorer.side}-${scorer.playerId}`}>
              <span className={`match-scorer__team match-scorer__team--${scorer.side}`} />
              <div>
                <strong>{scorer.name}</strong>
                <small>{scorer.minutes.map((minute) => `${minute}'`).join(', ')}</small>
              </div>
              <b>×{scorer.goals}</b>
            </article>
          ))
        )}
      </div>
    </section>
  );
}

function EventFeed({ events }: { events: LiveMatchEvent[] }) {
  return (
    <aside className="match-events" aria-label="Diễn biến trận đấu">
      <div className="match-events__head">
        <span>Diễn biến</span>
        <strong>{events.length}</strong>
      </div>
      <div className="match-events__list">
        {events.length === 0 ? (
          <p className="match-events__empty">Diễn biến sẽ hiện ở đây khi trận đấu bắt đầu.</p>
        ) : (
          events.map((event) => {
            const view = getEventView(event.event, event.outcome);
            const minuteLabel = Number.isFinite(event.minute)
              ? `${Math.max(0, Math.floor(event.minute))}'`
              : '—';
            return (
              <article className={`match-event ${view.className}`} key={event.id}>
                <span className="match-event__minute">{minuteLabel}</span>
                <div>
                  <strong>{view.title}</strong>
                </div>
              </article>
            );
          })
        )}
      </div>
    </aside>
  );
}

const STADIUM_CROWD = Array.from({ length: 42 }, (_, index) => index);

function StadiumCrowd({ side }: { side: 'north' | 'south' }) {
  return (
    <div className={`stadium-crowd stadium-crowd--${side}`} aria-hidden="true">
      {STADIUM_CROWD.map((seat) => (
        <span key={`${side}-${seat}`} style={{ '--crowd-seat': seat } as CSSProperties} />
      ))}
    </div>
  );
}

/** Also drives the scripted opening (onboarding/OnboardingPlay.tsx); `children` are extra pitch layers. */
export function MatchPitch({
  snapshot,
  children,
}: {
  snapshot: RenderedMatchSnapshot;
  children?: ReactNode;
}) {
  const highlightedPlayerId = snapshot.highlight?.actorPlayerId;
  const mirrorY = snapshot.phase === 'second_half';
  const tunnelActive =
    snapshot.highlight?.event === MATCH_EVENT.FIRST_HALF_END ||
    snapshot.highlight?.event === MATCH_EVENT.HALF_TIME_TUNNEL ||
    snapshot.highlight?.event === MATCH_EVENT.SECOND_HALF_START;
  const slideTackleActorId =
    snapshot.highlight?.event === MATCH_EVENT.SLIDE_TACKLE ? highlightedPlayerId : null;
  const activeSkill = snapshot.highlight?.skill ?? snapshot.ball.skillTrajectory ?? undefined;
  const goalCelebration = isGoalCelebration(snapshot);
  const celebratingSide = goalCelebration ? snapshot.highlight?.teamSide : null;
  // Render the simulation coordinates directly. Physical challenges may place
  // multiple player bodies at the same point and must not be visually separated.
  const visualPlayers = [...snapshot.homePlayers, ...snapshot.awayPlayers];
  const visualHomePlayers = visualPlayers.slice(0, snapshot.homePlayers.length);
  const visualAwayPlayers = visualPlayers.slice(snapshot.homePlayers.length);
  const visualOwner = visualPlayers.find((player) => player.hasBall);
  const originalOwner = visualOwner
    ? [...snapshot.homePlayers, ...snapshot.awayPlayers].find(
        (player) => String(player.id) === String(visualOwner.id),
      )
    : null;
  const skillCast = snapshot.skillCast ?? null;
  const castingActor = skillCast?.actorId
    ? (visualPlayers.find((player) => String(player.id) === skillCast.actorId) ?? null)
    : null;
  const visualSnapshot =
    visualOwner && originalOwner
      ? {
          ...snapshot,
          ball: {
            ...snapshot.ball,
            x: clampPercent(snapshot.ball.x + visualOwner.x - originalOwner.x),
            y: clampPercent(snapshot.ball.y + visualOwner.y - originalOwner.y),
          },
        }
      : snapshot;

  return (
    <section className="match-pitch-shell" data-tutorial="match-pitch" aria-label="Sân đấu nhìn từ trên xuống">
      <div className={`match-stadium ${tunnelActive ? 'match-stadium--tunnel-active' : ''}`}>
        <StadiumCrowd side="north" />
        <div className="technical-area technical-area--home" aria-label="Khu kỹ thuật đội nhà">
          <small className="technical-area__label">Đội nhà</small>
          <span className="technical-area__bench" />
          <span className="technical-area__sub technical-area__sub--one" />
          <span className="technical-area__sub technical-area__sub--two" />
          <span className="technical-area__sub technical-area__sub--three" />
          <span className="technical-area__coach technical-area__coach--one" />
          <span className="technical-area__coach technical-area__coach--two" />
        </div>
        <div
          className="match-pitch"
          data-active-skill={activeSkill}
          data-skill-phase={skillCast?.phase}
        >
          <PitchLines />
          <PlayerLayer
            homePlayers={visualHomePlayers}
            awayPlayers={visualAwayPlayers}
            highlightedPlayerId={highlightedPlayerId}
            celebratingSide={celebratingSide}
            slideTackleActorId={slideTackleActorId}
            castingPlayerId={skillCast?.phase === 'charge' ? skillCast.actorId : null}
            mirrorY={mirrorY}
          />
          <SkillCastLayer
            cast={skillCast}
            trail={snapshot.ball.trail ?? null}
            actorStyle={castingActor ? toPitchPosition(castingActor, mirrorY) : null}
            targetStyle={skillCast ? toPitchPosition(skillCast.target, mirrorY) : null}
            mirrorY={mirrorY}
          />
          <Ball
            snapshot={visualSnapshot}
            charging={skillCast?.phase === 'charge'}
            mirrorY={mirrorY}
          />
          <SkillOverlay skill={activeSkill} />
          <GoalOverlay
            key={`${snapshot.frameId ?? snapshot.tick ?? 'goal'}-${snapshot.homeScore}-${snapshot.awayScore}`}
            show={hasBallReachedGoal(snapshot)}
            celebrating={goalCelebration}
            label={snapshot.highlight?.label ?? ''}
          />
          <KickoffWhistleOverlay show={Boolean(snapshot.highlight?.kickoffWhistle)} />
          <StoppageOverlay
            key={`stoppage-${snapshot.frameId ?? snapshot.tick ?? ''}`}
            info={getStoppageInfo(snapshot)}
          />
          {children}
        </div>
        <div className="technical-area technical-area--away" aria-label="Khu kỹ thuật đội khách">
          <small className="technical-area__label">Đội khách</small>
          <span className="technical-area__bench" />
          <span className="technical-area__sub technical-area__sub--one" />
          <span className="technical-area__sub technical-area__sub--two" />
          <span className="technical-area__sub technical-area__sub--three" />
          <span className="technical-area__coach technical-area__coach--one" />
          <span className="technical-area__coach technical-area__coach--two" />
        </div>
        <div className="stadium-tunnel" aria-hidden="true">
          <span />
        </div>
        <StadiumCrowd side="south" />
      </div>
    </section>
  );
}

export function MatchView() {
  const { matchId } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [isAutoTicking, setIsAutoTicking] = useState(false);
  const [isTacticsOpen, setIsTacticsOpen] = useState(false);
  const [liveTactics, setLiveTactics] = useState(DEFAULT_TACTICS);
  const [tacticsMessage, setTacticsMessage] = useState('');
  const [autoStartCycle, setAutoStartCycle] = useState(0);
  const handledMatchEndRef = useRef(false);
  const autoStartedMatchRef = useRef<string | null>(null);
  const autoStartRetryTimerRef = useRef<number | null>(null);
  const {
    match,
    snapshot,
    events,
    status,
    isLoading,
    error,
    ackActiveTick,
    resetLiveState,
    campaignCompletion,
    playerProgress,
  } = useMatchSocket(matchId);
  const { data: sessionData, isLoading: isSessionLoading } = useSession();
  const sessionTeamId = Number(sessionData?.team?.id ?? 0);
  const ownsMatchTeam =
    sessionTeamId > 0 &&
    [match?.homeTeamId, match?.awayTeamId].some(
      (teamId) => Number(teamId ?? 0) === sessionTeamId,
    );
  const tacticsTeamId = ownsMatchTeam ? `team-${sessionTeamId}` : undefined;
  const { data: savedTactics, isLoading: isTacticsLoading } = useTactics(tacticsTeamId);
  const updateMatchTactics = useUpdateMatchTactics(matchId);
  useKickoffWhistle(snapshot);
  useRefereeWhistles(snapshot);
  const { mutate: startAutoTick, isPending: isStartingAutoTick } =
    useStartAutoMatchTick(matchId);
  const stopAutoTick = useStopAutoMatchTick(matchId);
  const resetMatch = useResetMatch(matchId);
  const renderedSnapshot = useMatchMotion(snapshot, {
    onTickComplete: ackActiveTick,
    skillCharge: true,
  });
  const isMatchEnded = renderedSnapshot?.highlight?.event === MATCH_EVENT.MATCH_END;
  const matchReward = Number(match?.campainMatch?.matchReward ?? 0);
  const matchMode = campaignCompletion?.mode ?? match?.campainMatch?.campain?.mode;
  const homeTeamName = match?.homeTeam?.teamName?.trim() || 'Đội nhà';
  const awayTeamName = match?.awayTeam?.teamName?.trim() || 'Đội khách';

  // logic.md 1.8 S11 / S12: a story match shows its stars before kickoff and
  // plays the "Thắng" / "Thua" dialogue after the final whistle.
  const isStoryMatch = matchMode === 'story';
  const story = useStory(isStoryMatch ? sessionTeamId : 0);
  const storyStageKey = match?.campainMatch?.stageKey ?? null;
  const storyStage = isStoryMatch && storyStageKey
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

  const returnToCampaign = () => {
    void queryClient.invalidateQueries({ queryKey: ['campainMatches'] });
    void queryClient.invalidateQueries({ queryKey: ['gameModes'] });
    void queryClient.invalidateQueries({ queryKey: ['session'] });
    navigate(ROUTES.club, {
      replace: true,
      state: { openClubModal: getStageModeCopy(matchMode)?.modal ?? 'campaign' },
    });
  };

  const resetCurrentMatch = () => {
    resetMatch.mutate(undefined, {
      onSuccess: (resetMatchState) => {
        if (autoStartRetryTimerRef.current !== null) {
          window.clearTimeout(autoStartRetryTimerRef.current);
          autoStartRetryTimerRef.current = null;
        }
        autoStartedMatchRef.current = null;
        setIsAutoTicking(false);
        handledMatchEndRef.current = false;
        resetLiveState(resetMatchState);
        setAutoStartCycle((cycle) => cycle + 1);
        void queryClient.invalidateQueries({ queryKey: ['match'] });
      },
    });
  };

  useEffect(() => {
    if (
      !matchId ||
      isLoading ||
      isMatchEnded ||
      holdKickoff ||
      autoStartedMatchRef.current === matchId
    ) {
      return;
    }

    autoStartedMatchRef.current = matchId;
    let cancelled = false;
    let succeeded = false;
    const maxAttempts = 3;

    const attemptAutoStart = (attempt: number) => {
      startAutoTick(undefined, {
        onSuccess: () => {
          succeeded = true;
          setIsAutoTicking(true);
          autoStartRetryTimerRef.current = null;
        },
        onError: () => {
          if (cancelled || attempt >= maxAttempts) {
            setIsAutoTicking(false);
            return;
          }
          autoStartRetryTimerRef.current = window.setTimeout(
            () => attemptAutoStart(attempt + 1),
            attempt * 650,
          );
        },
      });
    };

    attemptAutoStart(1);

    return () => {
      cancelled = true;
      if (autoStartRetryTimerRef.current !== null) {
        window.clearTimeout(autoStartRetryTimerRef.current);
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
    void queryClient.invalidateQueries({ queryKey: ['campainMatches'] });
    void queryClient.invalidateQueries({ queryKey: ['session'] });
  }, [isMatchEnded, queryClient]);

  return (
    <main className="match-view" onPointerDown={unlockMatchWhistleAudio}>
      <div className="match-view__backdrop" aria-hidden="true" />
      <section className="match-modal" role="dialog" aria-modal="true" aria-label="Trận đấu trực tiếp">
        <header className="match-modal__head">
          <div className="match-modal__title">
            <RedCardIcon className="match-modal__mark" size={22} />
            <strong>Trận đấu trực tiếp</strong>
          </div>
          <div
            className="match-live-controls"
            data-tutorial="match-controls"
            role="group"
            aria-label="Điều khiển trận đấu"
          >
            <button
              type="button"
              className="match-live-control match-live-control--tactics"
              disabled={!tacticsTeamId || isTacticsLoading || isMatchEnded}
              onClick={() => {
                setTacticsMessage('');
                if (!isTacticsOpen) {
                  setLiveTactics(savedTactics ?? DEFAULT_TACTICS);
                }
                setIsTacticsOpen((current) => !current);
              }}
            >
              <ClipboardIcon size={16} />
              <span className="match-live-control__label">Chiến thuật</span>
            </button>
            <button
              type="button"
              className="match-live-control match-live-control--stop"
              disabled={
                !matchId ||
                !isAutoTicking ||
                stopAutoTick.isPending ||
                resetMatch.isPending ||
                isMatchEnded
              }
              onClick={() => {
                if (autoStartRetryTimerRef.current !== null) {
                  window.clearTimeout(autoStartRetryTimerRef.current);
                  autoStartRetryTimerRef.current = null;
                }
                autoStartedMatchRef.current = matchId ?? null;
                stopAutoTick.mutate(undefined, {
                  onSuccess: () => setIsAutoTicking(false),
                });
              }}
            >
              <StopIcon size={16} />
              <span className="match-live-control__label">
                {stopAutoTick.isPending ? 'Đang dừng…' : 'Dừng trận'}
              </span>
            </button>
            <button
              type="button"
              className="match-live-control match-live-control--reset"
              disabled={
                !matchId ||
                isStartingAutoTick ||
                stopAutoTick.isPending ||
                resetMatch.isPending
              }
              onClick={resetCurrentMatch}
            >
              <ResetIcon size={16} />
              <span className="match-live-control__label">
                {resetMatch.isPending ? 'Đang đặt lại…' : 'Đặt lại trận'}
              </span>
            </button>
          </div>
          <button
            type="button"
            className="match-modal__close"
            onClick={() => {
              if (isMatchEnded) {
                returnToCampaign();
                return;
              }
              void queryClient.invalidateQueries({ queryKey: ['campainMatches'] });
              void queryClient.invalidateQueries({ queryKey: ['session'] });
              navigate(ROUTES.club);
            }}
            aria-label="Đóng trận đấu"
            title="Đóng"
          >
            <CloseIcon size={20} />
          </button>
        </header>

        <Scoreboard
          snapshot={renderedSnapshot}
          status={status}
          homeTeamName={homeTeamName}
          awayTeamName={awayTeamName}
        />

        {isTacticsOpen ? (
          <aside className="match-tactics-drawer" aria-label="Điều chỉnh chiến thuật trong trận">
            <header className="match-tactics-drawer__head">
              <div>
                <strong>Chiến thuật trong trận</strong>
                <span>Thay đổi áp dụng từ nhịp mô phỏng kế tiếp.</span>
              </div>
              <button
                type="button"
                onClick={() => setIsTacticsOpen(false)}
                aria-label="Đóng bảng chiến thuật"
              >
                <CloseIcon size={18} />
              </button>
            </header>
            <div className="match-tactics-drawer__body game-scroll">
              {isTacticsLoading ? (
                <p className="match-tactics-drawer__status">Đang tải chiến thuật…</p>
              ) : (
                <TacticsControls
                  value={liveTactics}
                  onChange={(value) => {
                    setLiveTactics(value);
                    setTacticsMessage('');
                  }}
                  disabled={updateMatchTactics.isPending}
                  compact
                />
              )}
              {tacticsMessage ? (
                <p className="match-tactics-drawer__status match-tactics-drawer__status--success">
                  {tacticsMessage}
                </p>
              ) : null}
              {updateMatchTactics.error ? (
                <p className="match-tactics-drawer__status match-tactics-drawer__status--error">
                  {updateMatchTactics.error.message}
                </p>
              ) : null}
            </div>
            <footer className="match-tactics-drawer__actions">
              <button type="button" onClick={() => setIsTacticsOpen(false)}>
                Hủy
              </button>
              <button
                type="button"
                disabled={updateMatchTactics.isPending || isMatchEnded}
                onClick={() => {
                  updateMatchTactics.mutate(liveTactics, {
                    onSuccess: (updated) => {
                      setLiveTactics(updated);
                      setTacticsMessage('Đã áp dụng từ nhịp mô phỏng kế tiếp.');
                    },
                  });
                }}
              >
                {updateMatchTactics.isPending ? 'Đang áp dụng…' : 'Áp dụng ngay'}
              </button>
            </footer>
          </aside>
        ) : null}

        <div className="match-view__content">
          {renderedSnapshot ? (
            <MatchPitch snapshot={renderedSnapshot} />
          ) : (
            <section className="match-empty">
              <strong>{isLoading ? 'Đang tải trận đấu…' : 'Chưa có dữ liệu trực tiếp'}</strong>
              <span>
                {error
                  ? 'Không tải được trận đấu. Kiểm tra kết nối rồi mở lại trận.'
                  : 'Đang chờ giao bóng…'}
              </span>
            </section>
          )}
          <div className="match-view__insights" data-tutorial="match-insights">
            <MatchStatistics
              snapshot={renderedSnapshot}
              homeTeamName={homeTeamName}
              awayTeamName={awayTeamName}
            />
            <GoalScorers snapshot={renderedSnapshot} />
            <EventFeed events={events} />
          </div>
        </div>
        {isMatchEnded && renderedSnapshot ? (
          <MatchResultOverlay
            snapshot={renderedSnapshot}
            reward={matchReward}
            isRetrying={resetMatch.isPending}
            retryError={resetMatch.error?.message}
            onRetry={resetCurrentMatch}
            onContinue={returnToCampaign}
            campaignCompletion={campaignCompletion}
            playerProgress={playerProgress}
            mode={matchMode}
            storyTeamName={storyTeamName}
            onReplayStory={() => setIsStoryReplayOpen(true)}
          />
        ) : null}
      </section>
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
          finalLabel="Xem kết quả"
          onDone={() => {
            setStoryResultSeen(campaignCompletion ?? null);
            setIsStoryReplayOpen(false);
          }}
        />
      ) : null}
    </main>
  );
}
