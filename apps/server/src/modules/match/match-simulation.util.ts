import { toCoreMatchRole } from "./match-roles.util";
import { EPlayerSkill, getPlayerSkillSlug } from "src/modules/player/enum/player-skill.enum";
import {
  DEFAULT_PLAYER_AI_PROFILE,
  type PlayerAiProfile,
  type PlayerAiTendencies,
} from "src/modules/player/player-ai.types";
import { ETeamFormation } from "src/modules/team/enums/team-formation.enum";
import {
  normalizeTeamTactics,
  type TeamMentality,
  type TeamPlayStyle,
  type TeamTactics,
} from "src/modules/team/team-tactics";
import { EMatchEvent } from "./enums";
import { getNextFrameId, type MatchHistoryFrame } from "./match-history.util";
import { isLoftedPassStyle, resolvePassInterception } from "./match-pass-interception.util";
import { getShotRangeMeters } from "./match-shot-range.util";
import {
  buildLightningDribbleTrajectory,
  buildEagleEyePassTrajectory,
  buildMagicDribbleTrajectory,
  buildThunderShotTrajectory,
  getSkillLabel,
  resolveSkillActivation,
  TrajectoryPoint,
  tryActivateSkill,
} from "./match-skills.util";
import {
  getTacticalTarget,
  MOVEMENT,
  Player as MovementPlayer,
  PlayerAIState,
  TacticalPhase,
  predictBallIntercept,
  SIM_TICK_MS,
  SIM_TICK_SECONDS,
  SIM_TICKS_PER_SECOND,
  updatePlayerMovement,
} from "./match-movement.util";
import {
  advanceTackleState,
  createApproachTackleState,
  createCommittedTackleState,
  evaluateTackleDecision,
  PlayerTackleState,
  resolveTackleOutcome,
  TackleCard,
  TackleEvaluation,
  TackleOutcome,
  TackleResolution,
  TackleStyle,
} from "./match-tackle.util";
import {
  type AttackingActionMemory,
  type AttackingAiPlayer,
  type AttackingDecision,
  type AttackingIntent,
  type AttackingPassStyle,
  type AttackingShotStyle,
  type AttackingTactics,
  runAttackingUtilityAi,
} from "./match-attacking-ai.util";
import {
  type AttackingRunDecision,
  type AttackingRunTimingEvaluation,
  type OffsidePositionStatus,
  type RunTimingState as AttackingRunTimingState,
} from "./match-attacking-runs.util";
import {
  type DefensiveAiPlayer,
  type DefensiveAssignment,
  type DefensiveAttacker,
  type DefensivePlan,
  type DefensiveState,
  type DefensiveTactics,
  runDefensiveUtilityAi,
} from "./match-defensive-ai.util";
import {
  applyMatchAttackingFlow,
  applyMatchDefensiveFlow,
  getDifficultPassDistancePenalty,
  getMatchActionDurationMs,
  getMatchClockAdvanceSeconds,
  getMatchMovementDeltaSeconds,
  getMatchMovementIntensity,
  getMatchPassPresentation,
  getShotMovementAccuracyPenalty,
  MATCH_ACTIVE_DURATION_MS,
  retargetMatchTrajectory,
  resolveMatchFlow,
  updateMatchStamina,
} from "./match-flow.util";

export const MATCH_REAL_DURATION_MS = MATCH_ACTIVE_DURATION_MS;
export const MATCH_CLOCK_SECONDS = MATCH_REAL_DURATION_MS / 1000;
export const MATCH_TICK_MS = SIM_TICK_MS;
export const TICKS_PER_SECOND = SIM_TICKS_PER_SECOND;
export const TICKS_PER_MINUTE = 60 * TICKS_PER_SECOND;
export const MATCH_DURATION_TICKS = MATCH_CLOCK_SECONDS * TICKS_PER_SECOND;
export const DEBUG_TICK_STEP = 1;
export const FRAME_DURATION_MS = MATCH_TICK_MS;
export const AUTO_TICK_INTERVAL_MS = MATCH_TICK_MS;
const PITCH_LENGTH_METERS = 105;
const PITCH_WIDTH_METERS = 68;
const PITCH_COORDINATE_MAX = 100;
const SKILL_FRAME_DURATION_MS = 650;
const SKILL_SHOT_FRAME_DURATION_MS = 720;
const SKILL_PASS_FRAME_DURATION_MS = 650;
const SKILL_DRIBBLE_FRAME_DURATION_MS = 620;
const LIGHTNING_DRIBBLE_FRAME_DURATION_MS = 520;
const SKILL_TACKLE_FRAME_DURATION_MS = 720;
const PASS_FRAME_DURATION_MS = 560;
const SHOT_FRAME_DURATION_MS = 650;
const TACKLE_FRAME_DURATION_MS = 680;
const DEAD_BALL_FRAME_DURATION_MS = 450;
const KEEPER_HOLD_FRAME_DURATION_MS = 1_500;
const CORNER_SETUP_DELAY_MS = 560;
const CORNER_DELIVERY_FRAME_DURATION_MS = 500;
const CORNER_FINISH_FRAME_DURATION_MS = 460;
const THROW_IN_SETUP_DELAY_MS = 420;
const THROW_IN_FRAME_DURATION_MS = 440;
const PENALTY_SETUP_DELAY_MS = 600;
const PENALTY_KICK_FRAME_DURATION_MS = 520;
const FREE_KICK_QUICK_SETUP_DELAY_MS = 620;
const FREE_KICK_SETUP_MIN_DELAY_MS = 1_500;
const FREE_KICK_SETUP_MAX_DELAY_MS = 2_800;
const QUICK_FREE_KICK_MIN_GOAL_DISTANCE_METERS = 42;
const QUICK_FREE_KICK_MAX_TAKER_DISTANCE_METERS = 12;
const HALF_TIME_WHISTLE_DURATION_MS = 600;
const HALF_TIME_TUNNEL_DURATION_MS = 1_200;
const SECOND_HALF_KICKOFF_DURATION_MS = 1_400;
const GOAL_CELEBRATION_DURATION_MS = 3_000;
const KICKOFF_WHISTLE_DURATION_MS = 1_000;
const MIN_OWNER_POSSESSION_TICKS = Math.max(2, Math.round(0.8 * TICKS_PER_SECOND));
const MIN_TEAM_POSSESSION_TICKS = Math.max(1, Math.round(0.4 * TICKS_PER_SECOND));
export const POST_CHALLENGE_CONTROL_MS = 1_600;
const PASS_CADENCE_TICKS = Math.max(4, Math.round(2.2 * TICKS_PER_SECOND));
const SHOT_CADENCE_TICKS = Math.max(1, Math.round(0.8 * TICKS_PER_SECOND));
const TRANSITION_PHASE_TICKS = Math.max(4, Math.round(2.2 * TICKS_PER_SECOND));
const BALL_CONTROL_DISTANCE = 2.4;
const PLAYER_SPEED_UNITS_PER_TICK: Record<PlayerMoveIntent, number> = {
  anchor: 1.25,
  kickoff: 2.6,
  cover: 2.8,
  cover_space: 2.95,
  hold_depth: 1.7,
  hold_line: 1.7,
  hold_width: 2.15,
  mark: 3.1,
  track: 3.7,
  recover: 3.45,
  support: 3.6,
  pass_support: 3.6,
  chase: 4.1,
  run: 4.6,
  attack_space: 4.8,
  overlap: 4.85,
  underlap: 4.75,
  cut_inside: 4.7,
  press: 4.75,
};
const PASS_SPEED_UNITS_PER_TICK = MOVEMENT.passSpeed * SIM_TICK_SECONDS * 0.78;
const SHOT_SPEED_UNITS_PER_TICK = MOVEMENT.shotSpeed * SIM_TICK_SECONDS * 1.18;
const PLAYER_MOVEMENT_TEMPO_MULTIPLIER = 1.3;
const LOOSE_BALL_CHASE_MULTIPLIER = 1.5;
const PASS_RECEIVE_WINDOW_SECONDS = PASS_FRAME_DURATION_MS / 1000;
export const FRAMES_PER_ACTION = 7;
export const ACTIONS_PER_HALF = 14;

type Side = "home" | "away";
type MatchStep =
  | "first_half_start"
  | "play"
  | "goal_celebration"
  | "goal_reset"
  | "half_time"
  | "second_half_start"
  | "full_time";
type PlayActionType = "pass" | "shoot" | "block" | "goal" | "save";
type PossessionTempoKind = "pass" | "hold" | "carry" | "reposition";
type PassStyle = AttackingPassStyle | "lob";
type MatchCombination = {
  kind: "one_two" | "triangle";
  step: 1 | 2;
  initiatorPlayerId: number;
  wallPlayerId: number;
  thirdRunnerPlayerId: number | null;
  expiresAtTick: number;
};
type PassTargetIntent = "feet" | "through" | "lead";
type PassingPhase =
  | "pressure_escape"
  | "build_up"
  | "combination"
  | "transition"
  | "chance_creation";
type RunTimingState =
  | "STAY_ONSIDE"
  | "CHECK_BACK_ONSIDE"
  | "CURVED_RUN"
  | "DELAY_RUN"
  | "ATTACK_SPACE_BEHIND"
  | "RUN_ON_SHOULDER"
  | "DIAGONAL_RUN"
  | "THIRD_MAN_RUN"
  | "BACK_POST_RUN"
  | "DROP_SHORT";
type OffsideLineInfo = {
  secondLastDefenderY: number;
  ballY: number;
  effectiveOffsideLineY: number;
  safeLineY: number;
  direction: number;
  defendingGoalY: number;
};
type OffsideDebug = {
  isOffsidePosition: boolean;
  offsideLineY: number;
  safeLineY: number;
  distanceToOffsideLine: number;
  runTimingState: RunTimingState;
  isRequestingThroughBall: boolean;
  isCheckingBack: boolean;
  isLegalReceiver: boolean;
  status?: OffsidePositionStatus;
  predictedStatus?: OffsidePositionStatus;
  predictedRunnerPosition?: TrajectoryPoint;
  predictedOffsideLineY?: number;
  runTarget?: TrajectoryPoint;
  runPath?: TrajectoryPoint[];
  timingState?: AttackingRunTimingState;
  runSignals?: AttackingRunDecision["signals"];
};
type OffsideSnapshot = {
  passerId: number;
  receiverId: number;
  passStartTick: number;
  ballStartPosition: TrajectoryPoint;
  receiverPositionAtPass: TrajectoryPoint;
  offsideLineAtPass: OffsideLineInfo;
  wasReceiverOffsideAtPass: boolean;
  involvedPlayers: number[];
  passReleaseTimeSeconds?: number;
  predictedBallPosition?: TrajectoryPoint;
  predictedDefenderLineY?: number;
};
type ShotType =
  | "POWER_SHOT"
  | "KAISER_SHOT"
  | "PLACED_SHOT"
  | "LOW_DRIVEN_SHOT"
  | "CHIP_SHOT"
  | "NEAR_POST_SHOT"
  | "FAR_POST_SHOT"
  | "FIRST_TIME_SHOT"
  | "HEADER_SHOT"
  | "DESPERATE_SHOT";
type ShotTrajectoryStyle = "straight" | "curve" | "chip";
type ShotTargetZone =
  | "top-left corner"
  | "top-right corner"
  | "bottom-left corner"
  | "bottom-right corner"
  | "center-low"
  | "center-high"
  | "near post"
  | "far post"
  | "across-goal finish"
  | "low driven shot"
  | "high powerful shot";
type ShotHeightProfile = "low" | "mid" | "high" | "chip";
type ShotMetadata = {
  shooterId: number;
  shotType: ShotType;
  targetZone: ShotTargetZone;
  originalTarget: TrajectoryPoint;
  finalTargetAfterError: TrajectoryPoint;
  shotSpeed: number;
  accuracy: number;
  difficulty: number;
  expectedGoalValue: number;
  isOnTarget: boolean;
  isSaveable: boolean;
  saveDifficulty: number;
  missReason: string | null;
  goalkeeperPosition: TrajectoryPoint;
  goalkeeperReactionDifficulty: number;
  goalkeeperAction: "none" | "dive" | "parry" | "catch";
  goalkeeperTarget: TrajectoryPoint | null;
};

export type PlayerMoveIntent =
  | "run"
  | "press"
  | "support"
  | "pass_support"
  | "attack_space"
  | "anchor"
  | "chase"
  | "kickoff"
  | "cover"
  | "cover_space"
  | "mark"
  | "track"
  | "recover"
  | "overlap"
  | "underlap"
  | "cut_inside"
  | "hold_width"
  | "hold_depth"
  | "hold_line";

export type PlayerMotion = {
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  intent: PlayerMoveIntent;
  directionX: number;
  directionY: number;
  targetX: number;
  targetY: number;
};

type KeeperReactionAction = {
  playerId: number;
  state: Extract<PlayerAIState, "KEEPER_DIVE" | "KEEPER_CATCH" | "KEEPER_HOLD">;
  target: TrajectoryPoint;
  outcome: "dive" | "parry" | "catch" | "hold";
};

type SetPiecePlayerTarget = {
  target: TrajectoryPoint;
  intent: PlayerMoveIntent;
  aiState: PlayerAIState;
};

type MatchRestart = {
  kind: "direct_free_kick" | "indirect_free_kick";
  source: "foul" | "offside";
  spot: TrajectoryPoint;
  takerPlayerId: number;
  wallPlayerIds: number[];
  distanceToGoal: number;
  quick: boolean;
};

type CornerDeliveryResult = {
  event: EMatchEvent;
  label: string;
  actor: InternalLineupPlayer;
  secondaryPlayerId: number | null;
  possession: Side;
  target: TrajectoryPoint;
  ballPath: TrajectoryPoint[];
  nextOwner: InternalLineupPlayer;
  isGoal: boolean;
  keeperAction: KeeperReactionAction | null;
  forceAttachBall?: boolean;
  durationMsOverride?: number;
  payload: Record<string, unknown>;
};

export type SimulationRosterPlayer = {
  userPlayerId: number;
  playerId: number;
  teamId: number;
  name: string;
  slug: string | null;
  aiProfile: PlayerAiProfile;
  savedSlotId: string | null;
  savedPosition: string | null;
  savedX: number | null;
  savedY: number | null;
  positions: Array<{ position: string; effect: number }>;
  skills: EPlayerSkill[];
  skillSlugs: string[];
  stats: {
    pass: number;
    longPass: number;
    vision: number;
    shoot: number;
    tackle: number;
    balance: number;
    dribbling: number;
    acceleration: number;
    speed: number;
    stamina: number;
    gkKeeping: number;
    gkReflex: number;
    gkDiving: number;
    gkReach: number;
  };
};

export type SimulationTeamInput = {
  id: number;
  name: string;
  formation: ETeamFormation | null;
  passRatio: number;
  shotRatio: number;
  pressure: number;
  mentality?: TeamMentality;
  defensiveWidth?: number;
  defensiveDepth?: number;
  buildUpPlay?: TeamPlayStyle;
  chanceCreation?: TeamPlayStyle;
  attackingWidth?: number;
  playersInBox?: number;
  corners?: number;
  freeKicks?: number;
  players: SimulationRosterPlayer[];
};

export type MatchRenderPlayer = {
  userPlayerId: number;
  playerId: number;
  teamId: number;
  side: Side;
  role: string;
  displayRole: string;
  name: string;
  shortName: string;
  slug: string | null;
  aiProfile?: PlayerAiProfile;
  stats?: SimulationRosterPlayer["stats"];
  teamTactics?: AttackingTactics;
  defensiveTactics?: DefensiveTactics;
  skills?: EPlayerSkill[];
  skillSlugs: string[];
  skillCharges?: Array<{ skill: EPlayerSkill; charge: number }>;
  x: number;
  y: number;
  homeX?: number;
  homeY?: number;
  vx?: number;
  vy?: number;
  targetX?: number;
  targetY?: number;
  aiState?: PlayerAIState;
  stamina: number;
  card?: TackleCard;
  tackleState?: PlayerTackleState;
  activeSkill: EPlayerSkill | null;
  hasBall: boolean;
  move?: PlayerMotion;
  offside?: OffsideDebug;
  attackingIntent?: AttackingIntent | null;
  runTiming?: AttackingRunDecision | null;
  defensiveAssignment?: DefensiveAssignment | null;
};

export type MatchTeamSummary = {
  shots: number;
  shotsOnTarget: number;
  passesAttempted: number;
  passesCompleted: number;
  possessionMs: number;
  tackles: number;
  fouls: number;
  offsides: number;
  corners: number;
  saves: number;
};

export type MatchGoalScorer = {
  playerId: number;
  name: string;
  side: Side;
  goals: number;
  minutes: number[];
};

export type MatchSummary = {
  home: MatchTeamSummary;
  away: MatchTeamSummary;
  scorers: MatchGoalScorer[];
};

export type MatchSnapshot = {
  /** Identifies one reset-to-full-time simulation run for a match. */
  simulationRunId?: string;
  frameId: number;
  tick: number;
  durationMs: number;
  matchStep: MatchStep;
  minute: number;
  second: number;
  displaySecond?: number;
  clockLabel: string;
  phase: "first_half" | "half_time" | "second_half" | "full_time";
  homeScore: number;
  awayScore: number;
  possession: Side;
  ball: {
    x: number;
    y: number;
    fromX?: number;
    fromY?: number;
    ownerPlayerId: number | null;
    speed: number;
    trajectory?: TrajectoryPoint[];
    skillTrajectory?: EPlayerSkill | null;
  };
  homePlayers: MatchRenderPlayer[];
  awayPlayers: MatchRenderPlayer[];
  tactical?: {
    phase: TacticalPhase;
    possessionTicks: number;
    attackingDecision?: {
      actorPlayerId: number;
      kind: AttackingDecision["selected"]["kind"];
      passStyle?: AttackingPassStyle;
      shotStyle?: AttackingShotStyle;
      receiverId?: number;
      utility: number;
      executionError: number;
      actionMemory: AttackingActionMemory;
      scores: AttackingDecision["scoreLog"];
      runTiming: AttackingRunTimingEvaluation;
      attackingStructure: AttackingDecision["attackingStructure"];
      debugLog: string[];
    };
    defensiveDecision?: {
      side: Side;
      phase: DefensivePlan["phase"];
      primaryPresserId: number | null;
      secondaryPresserIds: number[];
      coverPlayerId: number | null;
      pressTriggers: DefensivePlan["pressTriggers"];
      threats: DefensivePlan["threats"];
      assignments: DefensivePlan["assignments"];
    };
  };
  matchStats?: MatchSummary;
  restart?: MatchRestart | null;
  highlight: {
    event: EMatchEvent | null;
    label: string;
    teamSide: Side | null;
    actorPlayerId: number | null;
    secondaryPlayerId: number | null;
    skill: EPlayerSkill | null;
    skillSlug: string | null;
    kickoffWhistle?: boolean;
    passStyle?: PassStyle;
    combination?: MatchCombination | null;
  };
};

export type SimulationEventDraft = {
  event: EMatchEvent;
  minute: number;
  teamId: number | null;
  actorPlayerId: number | null;
  secondaryPlayerId: number | null;
  payload: Record<string, unknown> | null;
};

export type SimulationPlayerStatsDraft = {
  playerId: number;
  goals: number;
  assists: number;
  yellowCards: number;
  redCards: number;
  passes: number;
  passAccuracy: number;
  tackles: number;
  tackleAccuracy: number;
  interceptions: number;
  minutesPlayed: number;
  shots: number;
  shotAccuracy: number;
  dribbles: number;
  dribbleAccuracy: number;
  foulsCommitted: number;
  foulsSuffered: number;
  offsides: number;
  rating: number;
};

export type MatchSimulationResult = {
  timeline: MatchSnapshot[];
  events: SimulationEventDraft[];
  playerStats: SimulationPlayerStatsDraft[];
  homeLineup: MatchRenderPlayer[];
  awayLineup: MatchRenderPlayer[];
  homeScore: number;
  awayScore: number;
};

export type MatchNextTickResult = {
  snapshot: MatchSnapshot;
  event: SimulationEventDraft;
};

export type MatchKickoffLineups = {
  homeLineup: MatchRenderPlayer[];
  awayLineup: MatchRenderPlayer[];
};

type FormationSlot = { slotId: string; role: string; label: string; x: number; y: number };
type InternalLineupPlayer = MatchRenderPlayer & {
  anchors: { x: number; y: number };
  raw: SimulationRosterPlayer;
};
type PositionState = {
  players: Map<
    number,
    {
      x: number;
      y: number;
      vx: number;
      vy: number;
      targetX: number;
      targetY: number;
      aiState: PlayerAIState;
    }
  >;
  ball: { x: number; y: number };
  possession?: Side;
  possessionTicks?: number;
  tacticalPhase?: TacticalPhase;
  matchStats?: MatchSummary;
};

function createEmptyTeamSummary(): MatchTeamSummary {
  return {
    shots: 0,
    shotsOnTarget: 0,
    passesAttempted: 0,
    passesCompleted: 0,
    possessionMs: 0,
    tackles: 0,
    fouls: 0,
    offsides: 0,
    corners: 0,
    saves: 0,
  };
}

function cloneMatchSummary(summary?: MatchSummary): MatchSummary {
  return {
    home: { ...(summary?.home ?? createEmptyTeamSummary()) },
    away: { ...(summary?.away ?? createEmptyTeamSummary()) },
    scorers: (summary?.scorers ?? []).map((scorer) => ({
      ...scorer,
      minutes: [...scorer.minutes],
    })),
  };
}

function oppositeSide(side: Side): Side {
  return side === "home" ? "away" : "home";
}

export function resolveMatchPossessionCreditSide(
  event: EMatchEvent | null,
  possession: Side,
  eventSide: Side,
): Side {
  return event === EMatchEvent.OFFSIDE ? oppositeSide(eventSide) : possession;
}

function updateMatchSummary(input: {
  previous?: MatchSummary;
  durationMs: number;
  matchStep: MatchStep;
  phase: MatchSnapshot["phase"];
  possession: Side;
  highlight: MatchSnapshot["highlight"];
  second: number;
  homeLineup: InternalLineupPlayer[];
  awayLineup: InternalLineupPlayer[];
}): MatchSummary {
  const summary = cloneMatchSummary(input.previous);
  const event = input.highlight.event;
  const eventSide = input.highlight.teamSide ?? input.possession;

  if (
    input.matchStep === "play" &&
    (input.phase === "first_half" || input.phase === "second_half") &&
    !shouldFreezeMatchClock(event)
  ) {
    const possessionCreditSide = resolveMatchPossessionCreditSide(
      event,
      input.possession,
      eventSide,
    );
    summary[possessionCreditSide].possessionMs += Math.max(0, input.durationMs);
  }

  if (event === EMatchEvent.PASS) {
    summary[eventSide].passesAttempted += 1;
    summary[eventSide].passesCompleted += 1;
  } else if (event === EMatchEvent.INTERCEPTION || event === EMatchEvent.OFFSIDE) {
    summary[oppositeSide(eventSide)].passesAttempted += 1;
  }

  if (
    event === EMatchEvent.SHOOT ||
    event === EMatchEvent.GOALKEEPER_SAVE ||
    event === EMatchEvent.GOAL ||
    event === EMatchEvent.BLOCK
  ) {
    // Blocked shots are attempts too (plan.md 1.3); they are never on target.
    summary[eventSide].shots += 1;
    if (event === EMatchEvent.GOALKEEPER_SAVE || event === EMatchEvent.GOAL) {
      summary[eventSide].shotsOnTarget += 1;
    }
    if (event === EMatchEvent.GOALKEEPER_SAVE) {
      summary[oppositeSide(eventSide)].saves += 1;
    }
  }

  if (event === EMatchEvent.TACKLE || event === EMatchEvent.SLIDE_TACKLE) {
    summary[eventSide].tackles += 1;
  }

  if (event === EMatchEvent.FOUL) {
    summary[oppositeSide(eventSide)].fouls += 1;
  }

  if (event === EMatchEvent.OFFSIDE) {
    summary[oppositeSide(eventSide)].offsides += 1;
  }

  if (event === EMatchEvent.CORNER_KICK) {
    summary[eventSide].corners += 1;
  }

  if (event === EMatchEvent.GOAL && input.highlight.actorPlayerId != null) {
    const lineup = eventSide === "home" ? input.homeLineup : input.awayLineup;
    const scorer = lineup.find((player) => player.userPlayerId === input.highlight.actorPlayerId);
    const scorerId = input.highlight.actorPlayerId;
    const existingScorer = summary.scorers.find(
      (item) => item.playerId === scorerId && item.side === eventSide,
    );
    const minute = Math.max(1, getDisplayMatchMinute(input.second));

    if (existingScorer) {
      existingScorer.goals += 1;
      existingScorer.minutes.push(minute);
    } else {
      summary.scorers.push({
        playerId: scorerId,
        name: scorer?.name ?? scorer?.shortName ?? "Player",
        side: eventSide,
        goals: 1,
        minutes: [minute],
      });
    }
  }

  return summary;
}

type ResolvedAction = {
  type: PlayActionType;
  event: EMatchEvent;
  label: string;
  possession: Side;
  actor: InternalLineupPlayer;
  partner: InternalLineupPlayer | null;
  defender: InternalLineupPlayer;
  keeper: InternalLineupPlayer;
  isGoal: boolean;
  skill: EPlayerSkill | null;
  skillLabel: string | null;
};

const FORMATION_LAYOUTS: Record<number, FormationSlot[]> = {
  [ETeamFormation.F433]: [
    { slotId: "gk", role: "GK", label: "GK", x: 50, y: 92 },
    { slotId: "lb", role: "LB", label: "LB", x: 18, y: 77 },
    { slotId: "lcb", role: "CB", label: "CB", x: 38, y: 79 },
    { slotId: "rcb", role: "CB", label: "CB", x: 62, y: 79 },
    { slotId: "rb", role: "RB", label: "RB", x: 82, y: 77 },
    { slotId: "lcm", role: "LCM", label: "CM", x: 31, y: 57 },
    { slotId: "cm", role: "CM", label: "CM", x: 50, y: 53 },
    { slotId: "rcm", role: "RCM", label: "CM", x: 69, y: 57 },
    { slotId: "lw", role: "LW", label: "LW", x: 20, y: 30 },
    { slotId: "st", role: "ST", label: "ST", x: 50, y: 22 },
    { slotId: "rw", role: "RW", label: "RW", x: 80, y: 30 },
  ],
  [ETeamFormation.F442]: [
    { slotId: "gk", role: "GK", label: "GK", x: 50, y: 92 },
    { slotId: "lb", role: "LB", label: "LB", x: 18, y: 77 },
    { slotId: "lcb", role: "CB", label: "CB", x: 38, y: 79 },
    { slotId: "rcb", role: "CB", label: "CB", x: 62, y: 79 },
    { slotId: "rb", role: "RB", label: "RB", x: 82, y: 77 },
    { slotId: "lm", role: "LM", label: "LM", x: 18, y: 56 },
    { slotId: "lcm", role: "LCM", label: "CM", x: 40, y: 58 },
    { slotId: "rcm", role: "RCM", label: "CM", x: 60, y: 58 },
    { slotId: "rm", role: "RM", label: "RM", x: 82, y: 56 },
    { slotId: "st", role: "LST", label: "ST", x: 42, y: 25 },
    { slotId: "st2", role: "RST", label: "ST", x: 58, y: 25 },
  ],
  [ETeamFormation.F352]: [
    { slotId: "gk", role: "GK", label: "GK", x: 50, y: 92 },
    { slotId: "lcb", role: "CB", label: "CB", x: 28, y: 78 },
    { slotId: "cb", role: "CB", label: "CB", x: 50, y: 80 },
    { slotId: "rcb", role: "CB", label: "CB", x: 72, y: 78 },
    { slotId: "lm", role: "LM", label: "LM", x: 14, y: 56 },
    { slotId: "lcm", role: "LCM", label: "CM", x: 34, y: 58 },
    { slotId: "cm", role: "CM", label: "CM", x: 50, y: 53 },
    { slotId: "rcm", role: "RCM", label: "CM", x: 66, y: 58 },
    { slotId: "rm", role: "RM", label: "RM", x: 86, y: 56 },
    { slotId: "st", role: "LST", label: "ST", x: 42, y: 24 },
    { slotId: "st2", role: "RST", label: "ST", x: 58, y: 24 },
  ],
  [ETeamFormation.F343]: [
    { slotId: "gk", role: "GK", label: "GK", x: 50, y: 92 },
    { slotId: "lcb", role: "CB", label: "CB", x: 28, y: 78 },
    { slotId: "cb", role: "CB", label: "CB", x: 50, y: 80 },
    { slotId: "rcb", role: "CB", label: "CB", x: 72, y: 78 },
    { slotId: "lm", role: "LM", label: "LM", x: 17, y: 56 },
    { slotId: "lcm", role: "LCM", label: "CM", x: 40, y: 58 },
    { slotId: "rcm", role: "RCM", label: "CM", x: 60, y: 58 },
    { slotId: "rm", role: "RM", label: "RM", x: 83, y: 56 },
    { slotId: "lw", role: "LW", label: "LW", x: 20, y: 28 },
    { slotId: "st", role: "ST", label: "ST", x: 50, y: 22 },
    { slotId: "rw", role: "RW", label: "RW", x: 80, y: 28 },
  ],
  [ETeamFormation.F451]: [
    { slotId: "gk", role: "GK", label: "GK", x: 50, y: 92 },
    { slotId: "lb", role: "LB", label: "LB", x: 17, y: 76 },
    { slotId: "lcb", role: "CB", label: "CB", x: 38, y: 78 },
    { slotId: "rcb", role: "CB", label: "CB", x: 62, y: 78 },
    { slotId: "rb", role: "RB", label: "RB", x: 83, y: 76 },
    { slotId: "lm", role: "LM", label: "LM", x: 15, y: 48 },
    { slotId: "lcm", role: "LCM", label: "CM", x: 33, y: 57 },
    { slotId: "cm", role: "CM", label: "CM", x: 50, y: 53 },
    { slotId: "rcm", role: "RCM", label: "CM", x: 67, y: 57 },
    { slotId: "rm", role: "RM", label: "RM", x: 85, y: 48 },
    { slotId: "st", role: "ST", label: "ST", x: 50, y: 23 },
  ],
  [ETeamFormation.F541]: [
    { slotId: "gk", role: "GK", label: "GK", x: 50, y: 92 },
    { slotId: "lb", role: "LB", label: "LB", x: 10, y: 69 },
    { slotId: "lcb", role: "CB", label: "CB", x: 30, y: 79 },
    { slotId: "cb", role: "CB", label: "CB", x: 50, y: 81 },
    { slotId: "rcb", role: "CB", label: "CB", x: 70, y: 79 },
    { slotId: "rb", role: "RB", label: "RB", x: 90, y: 69 },
    { slotId: "lm", role: "LM", label: "LM", x: 17, y: 50 },
    { slotId: "lcm", role: "LCM", label: "CM", x: 40, y: 57 },
    { slotId: "rcm", role: "RCM", label: "CM", x: 60, y: 57 },
    { slotId: "rm", role: "RM", label: "RM", x: 83, y: 50 },
    { slotId: "st", role: "ST", label: "ST", x: 50, y: 22 },
  ],
};

const SLOT_POSITION_MAP: Record<string, string[]> = {
  GK: ["GK"],
  LB: ["LB"],
  RB: ["RB"],
  CB: ["CB"],
  LCM: ["CM", "CDM", "AM"],
  CM: ["CM", "CDM", "AM"],
  RCM: ["CM", "CDM", "AM"],
  LM: ["LM", "LW"],
  RM: ["RM", "RW"],
  LW: ["LW", "LM", "ST"],
  RW: ["RW", "RM", "ST"],
  ST: ["ST", "SS", "AM"],
  LST: ["ST", "SS", "AM"],
  RST: ["ST", "SS", "AM"],
};

export function prepareMatchKickoffLineups(
  homeTeam: SimulationTeamInput,
  awayTeam: SimulationTeamInput,
): MatchKickoffLineups {
  const homeLineup = selectLineup(homeTeam, "home");
  const awayLineup = selectLineup(awayTeam, "away");

  applyKickoffShape(homeLineup, awayLineup);
  applyHomeKickoffPair(homeLineup);

  return {
    homeLineup: stripInternalLineup(homeLineup),
    awayLineup: stripInternalLineup(awayLineup),
  };
}

export function simulateMatch(
  homeTeam: SimulationTeamInput,
  awayTeam: SimulationTeamInput,
  _seedValue: number,
): MatchSimulationResult {
  const homeLineup = selectLineup(homeTeam, "home");
  const awayLineup = selectLineup(awayTeam, "away");
  const statsMap = new Map<number, SimulationPlayerStatsDraft>();

  [...homeLineup, ...awayLineup].forEach((player) => {
    statsMap.set(player.userPlayerId, createEmptyStats(player.userPlayerId));
  });

  const timeline: MatchSnapshot[] = [];
  const events: SimulationEventDraft[] = [];
  const homeScore = 0;
  const awayScore = 0;
  let frameId = 0;
  let positionState = createInitialPositionState(homeLineup, awayLineup);

  const pushFrames = (input: {
    count: number;
    tick?: number;
    minute: number;
    matchStep: MatchStep;
    phase: MatchSnapshot["phase"];
    possession: Side;
    ballOwner: InternalLineupPlayer;
    ballPath: TrajectoryPoint[];
    highlight: MatchSnapshot["highlight"];
    activeSkill?: EPlayerSkill | null;
    focusId?: number | null;
    pressId?: number | null;
  }) => {
    for (let tick = 0; tick < input.count; tick += 1) {
      const renderTick = (input.tick ?? frameId) + tick;
      const ball = input.ballPath[Math.min(tick, input.ballPath.length - 1)] ?? {
        x: input.ballOwner.x,
        y: input.ballOwner.y,
      };
      const snapshot = buildSnapshot({
        frameId,
        minute: input.minute,
        second: input.minute * 60 + Math.floor(renderTick / TICKS_PER_SECOND),
        tick: renderTick,
        matchStep: input.matchStep,
        phase: input.phase,
        homeScore,
        awayScore,
        possession: input.possession,
        homeLineup,
        awayLineup,
        ballOwner: input.ballOwner,
        ball,
        ballPath: input.ballPath,
        highlight: input.highlight,
        activeSkill: input.activeSkill ?? null,
        focusId: input.focusId ?? input.ballOwner.userPlayerId,
        pressId: input.pressId ?? null,
        positionState,
      });
      positionState = extractPositionState(snapshot);
      timeline.push(snapshot);
      frameId += 1;
    }
  };

  applyKickoffShape(homeLineup, awayLineup);
  const { homeKickoff, homeKickoffPartner } = applyHomeKickoffPair(homeLineup);
  positionState = createInitialPositionState(homeLineup, awayLineup);

  pushEvent(events, EMatchEvent.FIRST_HALF_START, 0, homeTeam.id, homeKickoff.userPlayerId, null, {
    label: "Tick 0: start hiep 1",
  });
  pushFrames({
    count: 1,
    tick: 0,
    minute: 0,
    matchStep: "first_half_start",
    phase: "first_half",
    possession: "home",
    ballOwner: homeKickoff,
    ballPath: fixedBallPath(homeKickoff.x, homeKickoff.y),
    highlight: createHighlight(
      EMatchEvent.FIRST_HALF_START,
      "Tick 0: start hiep 1",
      "home",
      homeKickoff.userPlayerId,
      homeKickoffPartner.userPlayerId,
      null,
    ),
  });

  addPass(statsMap, homeKickoff.userPlayerId, true);
  pushEvent(
    events,
    EMatchEvent.PASS,
    0,
    homeTeam.id,
    homeKickoff.userPlayerId,
    homeKickoffPartner.userPlayerId,
    {
      label: "Tick 2: pass giao bong",
    },
  );
  pushFrames({
    count: 1,
    tick: DEBUG_TICK_STEP,
    minute: 0,
    matchStep: "play",
    phase: "first_half",
    possession: "home",
    ballOwner: homeKickoffPartner,
    ballPath: fixedBallPath(homeKickoffPartner.anchors.x, homeKickoffPartner.anchors.y),
    highlight: createHighlight(
      EMatchEvent.PASS,
      "Tick 2: pass giao bong",
      "home",
      homeKickoff.userPlayerId,
      homeKickoffPartner.userPlayerId,
      null,
    ),
  });

  finalizeRatings(statsMap);
  return {
    timeline,
    events,
    playerStats: Array.from(statsMap.values()),
    homeLineup: stripInternalLineup(homeLineup),
    awayLineup: stripInternalLineup(awayLineup),
    homeScore,
    awayScore,
  };
}

export function generateNextMatchTick(input: {
  /**
   * Frames generated so far, in any order. The latest one must be a full
   * snapshot; older ones may be light history frames (see match-history.util).
   */
  previousTicks: ReadonlyArray<MatchSnapshot | MatchHistoryFrame>;
  homeLineup: MatchRenderPlayer[];
  awayLineup: MatchRenderPlayer[];
  homeTeamId: number | null;
  simulationSeed?: number;
}): MatchNextTickResult | null {
  const previousTicks = [...input.previousTicks].sort(
    (left, right) => left.frameId - right.frameId,
  );
  const latestTick = previousTicks.at(-1) as MatchSnapshot | undefined;
  if (latestTick && !Array.isArray(latestTick.homePlayers)) {
    throw new Error("generateNextMatchTick: the latest previous tick must be a full snapshot");
  }
  // Frame ids are consecutive from 0, so this equals the number of frames so
  // far without requiring the whole history.
  const frameId = getNextFrameId(latestTick ?? null);
  // plan.md 1.1: a player shown a red card in the previous frame leaves the
  // pitch here, so no AI, pressing or contest sees him again.
  const homeLineup = applySendOffs(input.homeLineup.map(toInternalLineupPlayer));
  const awayLineup = applySendOffs(input.awayLineup.map(toInternalLineupPlayer));
  addTickSkillCharge([...homeLineup, ...awayLineup]);

  if (!homeLineup.length || !awayLineup.length) {
    return null;
  }

  const { kickoff: fallbackHomeKickoff } = selectKickoffPair(homeLineup, "home");
  const previousPositionState = latestTick
    ? extractPositionState(latestTick)
    : createInitialPositionState(homeLineup, awayLineup);

  if (!latestTick) {
    const { homeKickoff, homeKickoffPartner } = applyHomeKickoffPair(homeLineup);
    const snapshot = buildSnapshot({
      frameId,
      minute: 0,
      second: 0,
      tick: 0,
      matchStep: "first_half_start",
      phase: "first_half",
      homeScore: 0,
      awayScore: 0,
      possession: "home",
      homeLineup,
      awayLineup,
      ballOwner: homeKickoff,
      ball: { x: homeKickoff.x, y: homeKickoff.y },
      ballPath: fixedBallPath(homeKickoff.x, homeKickoff.y),
      highlight: createHighlight(
        EMatchEvent.FIRST_HALF_START,
        "Tick 0: start hiep 1",
        "home",
        homeKickoff.userPlayerId,
        homeKickoffPartner.userPlayerId,
        null,
      ),
      activeSkill: null,
      focusId: homeKickoff.userPlayerId,
      pressId: null,
      durationMsOverride: KICKOFF_WHISTLE_DURATION_MS,
      positionState: previousPositionState,
    });
    snapshot.highlight.kickoffWhistle = true;

    return {
      snapshot,
      event: {
        event: EMatchEvent.FIRST_HALF_START,
        minute: 0,
        teamId: input.homeTeamId,
        actorPlayerId: homeKickoff.userPlayerId,
        secondaryPlayerId: homeKickoffPartner.userPlayerId,
        payload: { label: snapshot.highlight.label },
      },
    };
  }

  const nextTickValue = latestTick.tick + DEBUG_TICK_STEP;
  const actionTick = nextTickValue + Math.abs(Math.floor(input.simulationSeed ?? 0) % 997);
  const currentCarrierId = Number(latestTick.ball.ownerPlayerId) || null;
  [...homeLineup, ...awayLineup].forEach((player) => {
    player.tackleState = advanceTackleState(player.tackleState, actionTick, currentCarrierId);
  });
  const second = getNextMatchClockSecond(latestTick);
  const minute = getDisplayMatchMinute(second);
  const lifecycleAction =
    latestTick.highlight?.event === EMatchEvent.GOAL ||
    latestTick.highlight?.event === EMatchEvent.GOAL_RESET
      ? null
      : resolveMatchLifecycleAction(latestTick, nextTickValue, second);
  if (lifecycleAction) {
    const isHalfTimeWhistle = lifecycleAction.event === EMatchEvent.FIRST_HALF_END;
    const isHalfTimeTunnel = lifecycleAction.event === EMatchEvent.HALF_TIME_TUNNEL;
    const isSecondHalfStart = lifecycleAction.event === EMatchEvent.SECOND_HALF_START;
    const lifecycleSecond =
      isHalfTimeWhistle || isHalfTimeTunnel || isSecondHalfStart ? MATCH_CLOCK_SECONDS / 2 : second;
    if (isSecondHalfStart) {
      resetLineupsToOwnHalf(homeLineup, awayLineup);
    }
    const allPlayers = [...homeLineup, ...awayLineup];
    const currentOwnerId = Number(
      latestTick.ball.ownerPlayerId ?? latestTick.highlight?.actorPlayerId,
    );
    const currentOwner =
      allPlayers.find((player) => player.userPlayerId === currentOwnerId) ??
      (isSecondHalfStart
        ? (awayLineup.find((player) => player.role !== "GK") ?? awayLineup[0])
        : fallbackHomeKickoff);
    const secondHalfKickoff = isSecondHalfStart ? applyAwayKickoffPair(awayLineup) : null;
    const lifecycleOwner = secondHalfKickoff?.awayKickoff ?? currentOwner;
    const lifecyclePartner = secondHalfKickoff?.awayKickoffPartner ?? null;
    const lifecyclePositionState = previousPositionState;
    const ball = isSecondHalfStart
      ? { x: lifecycleOwner.x, y: lifecycleOwner.y }
      : isHalfTimeTunnel
        ? getTunnelBallSpot()
        : { x: latestTick.ball.x, y: latestTick.ball.y };
    const snapshot = buildSnapshot({
      frameId,
      minute,
      second: lifecycleSecond,
      tick: nextTickValue,
      matchStep: lifecycleAction.matchStep,
      phase: lifecycleAction.phase,
      homeScore: Number(latestTick.homeScore ?? 0),
      awayScore: Number(latestTick.awayScore ?? 0),
      possession: lifecycleAction.possession ?? latestTick.possession ?? "home",
      homeLineup,
      awayLineup,
      ballOwner: lifecycleOwner,
      ball,
      ballPath: pathBetween({ x: latestTick.ball.x, y: latestTick.ball.y }, ball),
      highlight: createHighlight(
        lifecycleAction.event,
        lifecycleAction.label,
        lifecycleAction.possession ?? latestTick.possession ?? "home",
        lifecycleOwner.userPlayerId,
        lifecyclePartner?.userPlayerId ?? null,
        null,
      ),
      activeSkill: null,
      focusId: lifecycleOwner.userPlayerId,
      pressId: null,
      forceLooseBall: isHalfTimeWhistle || isHalfTimeTunnel,
      durationMsOverride: isHalfTimeWhistle
        ? HALF_TIME_WHISTLE_DURATION_MS
        : isHalfTimeTunnel
          ? HALF_TIME_TUNNEL_DURATION_MS
          : isSecondHalfStart
            ? SECOND_HALF_KICKOFF_DURATION_MS
            : undefined,
      positionState: lifecyclePositionState,
    });
    if (isSecondHalfStart) {
      snapshot.durationMs = Math.max(SECOND_HALF_KICKOFF_DURATION_MS, KICKOFF_WHISTLE_DURATION_MS);
      snapshot.highlight.kickoffWhistle = true;
    }

    return {
      snapshot,
      event: {
        event: lifecycleAction.event,
        minute,
        teamId: lifecycleOwner.teamId,
        actorPlayerId: lifecycleOwner.userPlayerId,
        secondaryPlayerId: lifecyclePartner?.userPlayerId ?? null,
        payload: { label: snapshot.highlight.label },
      },
    };
  }

  if (latestTick.highlight?.event === EMatchEvent.GOAL) {
    const scoringSide = latestTick.highlight.teamSide ?? latestTick.possession ?? "home";
    const scoringLineup = scoringSide === "home" ? homeLineup : awayLineup;
    const scorer =
      scoringLineup.find((player) => player.userPlayerId === latestTick.highlight?.actorPlayerId) ??
      scoringLineup.find((player) => player.role !== "GK") ??
      scoringLineup[0];
    const celebrationBall = { x: latestTick.ball.x, y: latestTick.ball.y };
    const snapshot = buildSnapshot({
      frameId,
      minute,
      second,
      tick: nextTickValue,
      matchStep: "goal_celebration",
      phase: latestTick.phase === "second_half" ? "second_half" : "first_half",
      homeScore: Number(latestTick.homeScore ?? 0),
      awayScore: Number(latestTick.awayScore ?? 0),
      possession: scoringSide,
      homeLineup,
      awayLineup,
      ballOwner: scorer,
      ball: celebrationBall,
      ballPath: fixedBallPath(celebrationBall.x, celebrationBall.y),
      highlight: createHighlight(
        EMatchEvent.GOAL_RESET,
        `Tick ${nextTickValue}: ${scorer.shortName} an mung ban thang`,
        scoringSide,
        scorer.userPlayerId,
        null,
        null,
      ),
      activeSkill: null,
      focusId: scorer.userPlayerId,
      pressId: null,
      forceLooseBall: true,
      durationMsOverride: GOAL_CELEBRATION_DURATION_MS,
      positionState: previousPositionState,
    });

    return {
      snapshot,
      event: {
        event: EMatchEvent.GOAL_RESET,
        minute,
        teamId: scorer.teamId,
        actorPlayerId: scorer.userPlayerId,
        secondaryPlayerId: null,
        payload: {
          label: snapshot.highlight.label,
          clockFrozen: true,
          goalCelebration: true,
          celebrationDurationMs: GOAL_CELEBRATION_DURATION_MS,
          scoringSide,
          ball: celebrationBall,
        },
      },
    };
  }

  if (latestTick.highlight?.event === EMatchEvent.GOAL_RESET) {
    const celebrationSide = latestTick.highlight.teamSide ?? latestTick.possession ?? "home";
    const losingSide: Side =
      latestTick.matchStep === "goal_celebration"
        ? celebrationSide === "home"
          ? "away"
          : "home"
        : (latestTick.possession ?? "home");
    resetLineupsToOwnHalf(homeLineup, awayLineup);
    const kickoffLineup = losingSide === "home" ? homeLineup : awayLineup;
    const { kickoff: kickoffPlayer, partner: kickoffPartner } =
      losingSide === "home"
        ? applyHomeKickoffPair(kickoffLineup)
        : applyAwayKickoffPair(kickoffLineup);
    const kickoffSpot = { x: kickoffPlayer.x, y: kickoffPlayer.y };
    const ball = { x: kickoffPartner.x, y: kickoffPartner.y };
    const kickoffPositionState = createInitialPositionState(
      homeLineup,
      awayLineup,
      losingSide,
      previousPositionState.matchStats,
    );
    const snapshot = buildSnapshot({
      frameId,
      minute,
      second,
      tick: nextTickValue,
      matchStep: "play",
      phase: latestTick.phase === "second_half" ? "second_half" : "first_half",
      homeScore: Number(latestTick.homeScore ?? 0),
      awayScore: Number(latestTick.awayScore ?? 0),
      possession: losingSide,
      homeLineup,
      awayLineup,
      ballOwner: kickoffPartner,
      ball,
      ballPath: pathBetween(kickoffSpot, ball),
      highlight: createHighlight(
        EMatchEvent.PASS,
        `Tick ${nextTickValue}: ${losingSide === "home" ? "Home" : "Away"} giao bong lai`,
        losingSide,
        kickoffPlayer.userPlayerId,
        kickoffPartner.userPlayerId,
        null,
      ),
      activeSkill: null,
      focusId: kickoffPartner.userPlayerId,
      pressId: null,
      durationMsOverride: KICKOFF_WHISTLE_DURATION_MS,
      positionState: kickoffPositionState,
    });
    snapshot.highlight.kickoffWhistle = true;

    return {
      snapshot,
      event: {
        event: EMatchEvent.PASS,
        minute,
        teamId: kickoffPlayer.teamId,
        actorPlayerId: kickoffPlayer.userPlayerId,
        secondaryPlayerId: kickoffPartner.userPlayerId,
        payload: {
          label: snapshot.highlight.label,
          kickoffAfterGoal: true,
          kickoffWhistle: true,
          whistleDurationMs: KICKOFF_WHISTLE_DURATION_MS,
          clockFrozen: true,
          from: kickoffSpot,
          to: ball,
        },
      },
    };
  }

  if (latestTick.highlight?.event === EMatchEvent.OFFSIDE) {
    const freeKickSide = latestTick.possession ?? "home";
    const attackingLineup = freeKickSide === "home" ? homeLineup : awayLineup;
    const defendingLineup = freeKickSide === "home" ? awayLineup : homeLineup;
    const spot = { x: latestTick.ball.x, y: latestTick.ball.y };
    const quickTaker = findNearestOutfieldPlayer(attackingLineup, spot, previousPositionState);
    const quick = shouldTakeQuickFreeKick({
      possession: freeKickSide,
      spot,
      taker: quickTaker,
      positionState: previousPositionState,
    });
    const taker =
      (quick ? quickTaker : null) ??
      chooseFreeKickTaker(attackingLineup, spot, previousPositionState);
    const wallPlayerIds = quick
      ? []
      : selectFreeKickWall({
          defending: defendingLineup,
          ball: spot,
          possession: freeKickSide,
          previousPositionState,
        }).wallPlayerIds;
    const restart: MatchRestart = {
      kind: "indirect_free_kick",
      source: "offside",
      spot,
      takerPlayerId: taker.userPlayerId,
      wallPlayerIds,
      distanceToGoal: distanceToAttackingGoal(freeKickSide, spot),
      quick,
    };
    const setupTargets = getFreeKickSetupTargetsForRestart({
      attacking: attackingLineup,
      defending: defendingLineup,
      possession: freeKickSide,
      restart,
      positionState: previousPositionState,
    });
    const snapshot = buildSnapshot({
      frameId,
      minute,
      second,
      tick: nextTickValue,
      matchStep: "play",
      phase: latestTick.phase === "second_half" ? "second_half" : "first_half",
      homeScore: Number(latestTick.homeScore ?? 0),
      awayScore: Number(latestTick.awayScore ?? 0),
      possession: freeKickSide,
      homeLineup,
      awayLineup,
      ballOwner: taker,
      ball: spot,
      ballPath: pathBetween(spot, spot),
      highlight: createHighlight(
        EMatchEvent.FREE_KICK,
        `Tick ${nextTickValue}: ${taker.shortName} ${
          quick ? "da phat nhanh sau loi viet vi" : "chuan bi da phat gian tiep sau loi viet vi"
        }`,
        freeKickSide,
        taker.userPlayerId,
        wallPlayerIds[0] ?? null,
        null,
      ),
      activeSkill: null,
      focusId: taker.userPlayerId,
      pressId: wallPlayerIds[0] ?? null,
      durationMsOverride: getFreeKickSetupDurationMs(setupTargets, previousPositionState, quick),
      setPieceTargetsOverride: setupTargets,
      instantSetPiece: true,
      restart,
      positionState: previousPositionState,
    });

    return {
      snapshot,
      event: {
        event: EMatchEvent.FREE_KICK,
        minute,
        teamId: taker.teamId,
        actorPlayerId: taker.userPlayerId,
        secondaryPlayerId: wallPlayerIds[0] ?? null,
        payload: {
          label: snapshot.highlight.label,
          freeKickSetup: true,
          freeKickKind: restart.kind,
          source: restart.source,
          clockFrozen: true,
          wallCount: wallPlayerIds.length,
          wallPlayerIds,
          distanceToGoal: restart.distanceToGoal,
          quickFreeKick: restart.quick,
          spot,
        },
      },
    };
  }

  if (latestTick.highlight?.event === EMatchEvent.FREE_KICK) {
    const freeKickSide = latestTick.possession ?? "home";
    const attackingLineup = freeKickSide === "home" ? homeLineup : awayLineup;
    const defendingLineup = freeKickSide === "home" ? awayLineup : homeLineup;
    const restart: MatchRestart = latestTick.restart ?? {
      kind: "direct_free_kick",
      source: "foul",
      spot: { x: latestTick.ball.x, y: latestTick.ball.y },
      takerPlayerId: latestTick.highlight.actorPlayerId ?? attackingLineup[0].userPlayerId,
      wallPlayerIds: [],
      distanceToGoal: distanceToAttackingGoal(freeKickSide, latestTick.ball),
      quick: false,
    };
    const taker =
      attackingLineup.find((player) => player.userPlayerId === restart.takerPlayerId) ??
      chooseFreeKickTaker(attackingLineup, restart.spot, previousPositionState);
    const freeKick = resolveFreeKickAction({
      taker,
      attacking: attackingLineup,
      defending: defendingLineup,
      ball: restart.spot,
      possession: freeKickSide,
      previousPositionState,
      nextTick: actionTick,
      kind: restart.kind,
      wallPlayerIds: restart.wallPlayerIds,
    });
    const homeScore =
      Number(latestTick.homeScore ?? 0) + (freeKick.isGoal && freeKickSide === "home" ? 1 : 0);
    const awayScore =
      Number(latestTick.awayScore ?? 0) + (freeKick.isGoal && freeKickSide === "away" ? 1 : 0);
    const snapshot = buildSnapshot({
      frameId,
      minute,
      second,
      tick: nextTickValue,
      matchStep: "play",
      phase: latestTick.phase === "second_half" ? "second_half" : "first_half",
      homeScore,
      awayScore,
      possession: freeKick.isGoal ? freeKickSide : freeKick.nextPossession,
      homeLineup,
      awayLineup,
      ballOwner: freeKick.nextOwner,
      ball: freeKick.target,
      ballPath: freeKick.ballPath,
      highlight: createHighlight(
        freeKick.event,
        `Tick ${nextTickValue}: ${taker.shortName} ${freeKick.label}`,
        freeKickSide,
        taker.userPlayerId,
        freeKick.secondaryPlayerId,
        null,
      ),
      activeSkill: null,
      focusId: taker.userPlayerId,
      pressId: freeKick.wallPlayerIds[0] ?? null,
      positionState: previousPositionState,
    });

    return {
      snapshot,
      event: {
        event: freeKick.event,
        minute,
        teamId: taker.teamId,
        actorPlayerId: taker.userPlayerId,
        secondaryPlayerId: freeKick.secondaryPlayerId,
        payload: {
          label: snapshot.highlight.label,
          freeKick: true,
          freeKickKind: restart.kind,
          source: restart.source,
          freeKickDecision: freeKick.decision,
          wallCount: freeKick.wallPlayerIds.length,
          wallPlayerIds: freeKick.wallPlayerIds,
          distanceToGoal: freeKick.distanceToGoal,
          quickFreeKick: restart.quick,
          from: restart.spot,
          to: freeKick.target,
          isGoal: freeKick.isGoal,
          homeScore,
          awayScore,
        },
      },
    };
  }

  if (latestTick.highlight?.event === EMatchEvent.PENALTY) {
    const penaltySide = latestTick.possession ?? "home";
    const attackingLineup = penaltySide === "home" ? homeLineup : awayLineup;
    const defendingLineup = penaltySide === "home" ? awayLineup : homeLineup;
    const taker =
      attackingLineup.find(
        (player) => player.userPlayerId === latestTick.highlight?.actorPlayerId,
      ) ??
      choosePenaltyTaker(attackingLineup) ??
      attackingLineup[0];
    const penalty = resolvePenaltyKickAction({
      taker,
      defending: defendingLineup,
      possession: penaltySide,
      nextTick: actionTick,
    });
    const homeScore =
      Number(latestTick.homeScore ?? 0) + (penalty.isGoal && penaltySide === "home" ? 1 : 0);
    const awayScore =
      Number(latestTick.awayScore ?? 0) + (penalty.isGoal && penaltySide === "away" ? 1 : 0);
    const snapshot = buildSnapshot({
      frameId,
      minute,
      second,
      tick: nextTickValue,
      matchStep: "play",
      phase: latestTick.phase === "second_half" ? "second_half" : "first_half",
      homeScore,
      awayScore,
      possession: penalty.nextPossession,
      homeLineup,
      awayLineup,
      ballOwner: penalty.nextOwner,
      ball: penalty.target,
      ballPath: penalty.ballPath,
      highlight: createHighlight(
        penalty.event,
        `Tick ${nextTickValue}: ${taker.shortName} ${penalty.label}`,
        penalty.highlightSide,
        taker.userPlayerId,
        penalty.secondaryPlayerId,
        null,
      ),
      activeSkill: null,
      focusId: taker.userPlayerId,
      pressId: penalty.keeper.userPlayerId,
      durationMsOverride: PENALTY_KICK_FRAME_DURATION_MS,
      positionState: previousPositionState,
    });

    return {
      snapshot,
      event: {
        event: penalty.event,
        minute,
        teamId: taker.teamId,
        actorPlayerId: taker.userPlayerId,
        secondaryPlayerId: penalty.secondaryPlayerId,
        payload: {
          label: snapshot.highlight.label,
          penaltyKick: true,
          from: getPenaltySpot(penaltySide),
          to: penalty.target,
          isGoal: penalty.isGoal,
          homeScore,
          awayScore,
        },
      },
    };
  }

  if (latestTick.highlight?.event === EMatchEvent.FOUL) {
    const freeKickSide = latestTick.possession ?? "home";
    const attackingLineup = freeKickSide === "home" ? homeLineup : awayLineup;
    const defendingLineup = freeKickSide === "home" ? awayLineup : homeLineup;
    const taker =
      attackingLineup.find(
        (player) => player.userPlayerId === latestTick.highlight?.actorPlayerId,
      ) ??
      findNearestPlayer(attackingLineup, latestTick.ball, (player) => player.role !== "GK") ??
      attackingLineup[0];

    if (isPenaltyFoul(freeKickSide, latestTick.ball)) {
      const penaltySpot = getPenaltySpot(freeKickSide);
      const penaltyTaker = choosePenaltyTaker(attackingLineup) ?? taker;
      const keeper = defendingLineup.find((player) => player.role === "GK") ?? defendingLineup[0];
      const snapshot = buildSnapshot({
        frameId,
        minute,
        second,
        tick: nextTickValue,
        matchStep: "play",
        phase: latestTick.phase === "second_half" ? "second_half" : "first_half",
        homeScore: Number(latestTick.homeScore ?? 0),
        awayScore: Number(latestTick.awayScore ?? 0),
        possession: freeKickSide,
        homeLineup,
        awayLineup,
        ballOwner: penaltyTaker,
        ball: penaltySpot,
        ballPath: pathBetween({ x: latestTick.ball.x, y: latestTick.ball.y }, penaltySpot),
        highlight: createHighlight(
          EMatchEvent.PENALTY,
          `Tick ${nextTickValue}: ${penaltyTaker.shortName} dung truoc cham penalty`,
          freeKickSide,
          penaltyTaker.userPlayerId,
          keeper.userPlayerId,
          null,
        ),
        activeSkill: null,
        focusId: penaltyTaker.userPlayerId,
        pressId: keeper.userPlayerId,
        durationMsOverride: PENALTY_SETUP_DELAY_MS,
        positionState: previousPositionState,
      });

      return {
        snapshot,
        event: {
          event: EMatchEvent.PENALTY,
          minute,
          teamId: penaltyTaker.teamId,
          actorPlayerId: penaltyTaker.userPlayerId,
          secondaryPlayerId: keeper.userPlayerId,
          payload: {
            label: snapshot.highlight.label,
            penaltySetup: true,
            foulSpot: { x: latestTick.ball.x, y: latestTick.ball.y },
            penaltySpot,
          },
        },
      };
    }

    const spot = { x: latestTick.ball.x, y: latestTick.ball.y };
    const quickTaker =
      findNearestOutfieldPlayer(attackingLineup, spot, previousPositionState) ?? taker;
    const quick = shouldTakeQuickFreeKick({
      possession: freeKickSide,
      spot,
      taker: quickTaker,
      positionState: previousPositionState,
    });
    const freeKickTaker =
      (quick ? quickTaker : null) ??
      chooseFreeKickTaker(attackingLineup, spot, previousPositionState) ??
      taker;
    const wallPlayerIds = quick
      ? []
      : selectFreeKickWall({
          defending: defendingLineup,
          ball: spot,
          possession: freeKickSide,
          previousPositionState,
        }).wallPlayerIds;
    const restart: MatchRestart = {
      kind: "direct_free_kick",
      source: "foul",
      spot,
      takerPlayerId: freeKickTaker.userPlayerId,
      wallPlayerIds,
      distanceToGoal: distanceToAttackingGoal(freeKickSide, spot),
      quick,
    };
    const setupTargets = getFreeKickSetupTargetsForRestart({
      attacking: attackingLineup,
      defending: defendingLineup,
      possession: freeKickSide,
      restart,
      positionState: previousPositionState,
    });
    const snapshot = buildSnapshot({
      frameId,
      minute,
      second,
      tick: nextTickValue,
      matchStep: "play",
      phase: latestTick.phase === "second_half" ? "second_half" : "first_half",
      homeScore: Number(latestTick.homeScore ?? 0),
      awayScore: Number(latestTick.awayScore ?? 0),
      possession: freeKickSide,
      homeLineup,
      awayLineup,
      ballOwner: freeKickTaker,
      ball: spot,
      ballPath: pathBetween(spot, spot),
      highlight: createHighlight(
        EMatchEvent.FREE_KICK,
        `Tick ${nextTickValue}: ${freeKickTaker.shortName} ${
          quick ? "thuc hien da phat nhanh" : "chuan bi da phat truc tiep"
        }`,
        freeKickSide,
        freeKickTaker.userPlayerId,
        wallPlayerIds[0] ?? null,
        null,
      ),
      activeSkill: null,
      focusId: freeKickTaker.userPlayerId,
      pressId: wallPlayerIds[0] ?? null,
      durationMsOverride: getFreeKickSetupDurationMs(setupTargets, previousPositionState, quick),
      setPieceTargetsOverride: setupTargets,
      instantSetPiece: true,
      restart,
      positionState: previousPositionState,
    });

    return {
      snapshot,
      event: {
        event: EMatchEvent.FREE_KICK,
        minute,
        teamId: freeKickTaker.teamId,
        actorPlayerId: freeKickTaker.userPlayerId,
        secondaryPlayerId: wallPlayerIds[0] ?? null,
        payload: {
          label: snapshot.highlight.label,
          freeKickSetup: true,
          freeKickKind: restart.kind,
          source: restart.source,
          clockFrozen: true,
          wallCount: wallPlayerIds.length,
          wallPlayerIds,
          distanceToGoal: restart.distanceToGoal,
          quickFreeKick: restart.quick,
          spot,
        },
      },
    };
  }

  if (isOutOfPlayRestartEvent(latestTick.highlight?.event ?? null)) {
    const restart = resolveOutOfPlayRestart({
      latestTick,
      homeLineup,
      awayLineup,
      previousPositionState,
      nextTick: actionTick,
    });
    const snapshot = buildSnapshot({
      frameId,
      minute,
      second,
      tick: nextTickValue,
      matchStep: "play",
      phase: latestTick.phase === "second_half" ? "second_half" : "first_half",
      homeScore: Number(latestTick.homeScore ?? 0),
      awayScore: Number(latestTick.awayScore ?? 0),
      possession: restart.possession,
      homeLineup,
      awayLineup,
      ballOwner: restart.receiver,
      ball: restart.target,
      ballPath:
        restart.deadBallEvent === EMatchEvent.CORNER_KICK
          ? buildCornerCrossPath({
              from: { x: latestTick.ball.x, y: latestTick.ball.y },
              to: restart.target,
              possession: restart.possession,
              nextTick: actionTick,
            })
          : pathBetween({ x: latestTick.ball.x, y: latestTick.ball.y }, restart.target),
      highlight: createHighlight(
        restart.event,
        `Tick ${nextTickValue}: ${restart.label}`,
        restart.possession,
        restart.taker.userPlayerId,
        restart.receiver.userPlayerId,
        null,
      ),
      activeSkill: null,
      focusId: restart.receiver.userPlayerId,
      pressId: null,
      durationMsOverride:
        restart.deadBallEvent === EMatchEvent.CORNER_KICK
          ? CORNER_DELIVERY_FRAME_DURATION_MS
          : restart.deadBallEvent === EMatchEvent.THROW_IN
            ? THROW_IN_FRAME_DURATION_MS
            : undefined,
      setPieceTargetsOverride:
        restart.deadBallEvent === EMatchEvent.CORNER_KICK
          ? getCornerKickAttackTargets({
              attacking: restart.possession === "home" ? homeLineup : awayLineup,
              defending: restart.possession === "home" ? awayLineup : homeLineup,
              possession: restart.possession,
              ball: latestTick.ball,
              target: restart.target,
              takerId: restart.taker.userPlayerId,
              receiverId: restart.receiver.userPlayerId,
            })
          : restart.deadBallEvent === EMatchEvent.THROW_IN
            ? getThrowInSetupTargets({
                attacking: restart.possession === "home" ? homeLineup : awayLineup,
                defending: restart.possession === "home" ? awayLineup : homeLineup,
                possession: restart.possession,
                ball: latestTick.ball,
                takerId: restart.taker.userPlayerId,
                receiverId: restart.receiver.userPlayerId,
                target: restart.target,
              })
            : undefined,
      positionState: previousPositionState,
    });

    return {
      snapshot,
      event: {
        event: restart.event,
        minute,
        teamId: restart.taker.teamId,
        actorPlayerId: restart.taker.userPlayerId,
        secondaryPlayerId: restart.receiver.userPlayerId,
        payload: {
          label: snapshot.highlight.label,
          restart: true,
          restartEvent: restart.deadBallEvent,
          from: { x: latestTick.ball.x, y: latestTick.ball.y },
          to: restart.target,
        },
      },
    };
  }

  const cornerDelivery = resolveCornerDeliveryResult({
    latestTick,
    homeLineup,
    awayLineup,
    previousPositionState,
    nextTick: actionTick,
  });
  if (cornerDelivery) {
    const isCornerKeeperSave = cornerDelivery.event === EMatchEvent.GOALKEEPER_SAVE;
    const cornerAttackingSide: Side = cornerDelivery.actor.side === "home" ? "away" : "home";
    const homeScore =
      Number(latestTick.homeScore ?? 0) +
      (cornerDelivery.isGoal && cornerDelivery.possession === "home" ? 1 : 0);
    const awayScore =
      Number(latestTick.awayScore ?? 0) +
      (cornerDelivery.isGoal && cornerDelivery.possession === "away" ? 1 : 0);
    const snapshot = buildSnapshot({
      frameId,
      minute,
      second,
      tick: nextTickValue,
      matchStep: "play",
      phase: latestTick.phase === "second_half" ? "second_half" : "first_half",
      homeScore,
      awayScore,
      possession: cornerDelivery.possession,
      homeLineup,
      awayLineup,
      ballOwner: cornerDelivery.nextOwner,
      ball: cornerDelivery.target,
      ballPath: cornerDelivery.ballPath,
      highlight: createHighlight(
        cornerDelivery.event,
        `Tick ${nextTickValue}: ${cornerDelivery.label}`,
        // A keeper save is still the attacking side's shot: credit it to them,
        // with the header taker as actor, like open-play saves (plan.md 1.3).
        isCornerKeeperSave ? cornerAttackingSide : cornerDelivery.possession,
        isCornerKeeperSave ? cornerDelivery.secondaryPlayerId : cornerDelivery.actor.userPlayerId,
        isCornerKeeperSave ? cornerDelivery.actor.userPlayerId : cornerDelivery.secondaryPlayerId,
        null,
      ),
      activeSkill: null,
      focusId: cornerDelivery.actor.userPlayerId,
      pressId: cornerDelivery.secondaryPlayerId,
      keeperAction: cornerDelivery.keeperAction,
      forceLooseBall:
        cornerDelivery.event === EMatchEvent.GOALKEEPER_SAVE &&
        cornerDelivery.payload.cornerOutcome === "keeper_save",
      forceAttachBall: cornerDelivery.forceAttachBall,
      durationMsOverride: cornerDelivery.durationMsOverride,
      positionState: previousPositionState,
    });

    return {
      snapshot,
      event: {
        event: cornerDelivery.event,
        minute,
        teamId: cornerDelivery.actor.teamId,
        actorPlayerId: cornerDelivery.actor.userPlayerId,
        secondaryPlayerId: cornerDelivery.secondaryPlayerId,
        payload: {
          label: snapshot.highlight.label,
          cornerDelivery: true,
          from: { x: latestTick.ball.x, y: latestTick.ball.y },
          to: cornerDelivery.target,
          isGoal: cornerDelivery.isGoal,
          homeScore,
          awayScore,
          ...cornerDelivery.payload,
        },
      },
    };
  }

  if (
    latestTick.highlight?.event === EMatchEvent.GOALKEEPER_SAVE &&
    latestTick.ball.ownerPlayerId != null
  ) {
    const keeper = [...homeLineup, ...awayLineup].find(
      (player) =>
        player.userPlayerId === Number(latestTick.ball.ownerPlayerId) &&
        normalizeRole(player.role) === "GK",
    );

    if (keeper) {
      const keeperPosition = previousPositionState.players.get(keeper.userPlayerId) ?? {
        x: latestTick.ball.x,
        y: latestTick.ball.y,
      };
      const snapshot = buildSnapshot({
        frameId,
        minute,
        second,
        tick: nextTickValue,
        matchStep: "play",
        phase: latestTick.phase === "second_half" ? "second_half" : "first_half",
        homeScore: Number(latestTick.homeScore ?? 0),
        awayScore: Number(latestTick.awayScore ?? 0),
        possession: keeper.side,
        homeLineup,
        awayLineup,
        ballOwner: keeper,
        ball: { x: latestTick.ball.x, y: latestTick.ball.y },
        ballPath: fixedBallPath(latestTick.ball.x, latestTick.ball.y),
        highlight: createHighlight(
          EMatchEvent.DRIBBLE,
          `Tick ${nextTickValue}: ${keeper.shortName} om bong sau pha bat dinh`,
          keeper.side,
          keeper.userPlayerId,
          null,
          null,
        ),
        activeSkill: null,
        focusId: keeper.userPlayerId,
        pressId: null,
        keeperAction: {
          playerId: keeper.userPlayerId,
          state: "KEEPER_HOLD",
          target: keeperPosition,
          outcome: "hold",
        },
        forceAttachBall: true,
        durationMsOverride: KEEPER_HOLD_FRAME_DURATION_MS,
        positionState: previousPositionState,
      });

      return {
        snapshot,
        event: {
          event: EMatchEvent.DRIBBLE,
          minute,
          teamId: keeper.teamId,
          actorPlayerId: keeper.userPlayerId,
          secondaryPlayerId: null,
          payload: {
            label: snapshot.highlight.label,
            goalkeeperHold: true,
            from: { x: latestTick.ball.x, y: latestTick.ball.y },
            to: { x: snapshot.ball.x, y: snapshot.ball.y },
          },
        },
      };
    }
  }

  const outOfPlay = resolveOutOfPlayEvent({
    latestTick,
    homeLineup,
    awayLineup,
  });
  if (outOfPlay) {
    const snapshot = buildSnapshot({
      frameId,
      minute,
      second,
      tick: nextTickValue,
      matchStep: "play",
      phase: latestTick.phase === "second_half" ? "second_half" : "first_half",
      homeScore: Number(latestTick.homeScore ?? 0),
      awayScore: Number(latestTick.awayScore ?? 0),
      possession: outOfPlay.restartSide,
      homeLineup,
      awayLineup,
      ballOwner: outOfPlay.taker,
      ball: outOfPlay.spot,
      ballPath: pathBetween({ x: latestTick.ball.x, y: latestTick.ball.y }, outOfPlay.spot),
      highlight: createHighlight(
        outOfPlay.event,
        `Tick ${nextTickValue}: ${outOfPlay.label}`,
        outOfPlay.restartSide,
        outOfPlay.taker.userPlayerId,
        null,
        null,
      ),
      activeSkill: null,
      focusId: outOfPlay.taker.userPlayerId,
      pressId: null,
      durationMsOverride:
        outOfPlay.event === EMatchEvent.CORNER_KICK
          ? CORNER_SETUP_DELAY_MS
          : outOfPlay.event === EMatchEvent.THROW_IN
            ? THROW_IN_SETUP_DELAY_MS
            : undefined,
      positionState: previousPositionState,
    });

    return {
      snapshot,
      event: {
        event: outOfPlay.event,
        minute,
        teamId: outOfPlay.taker.teamId,
        actorPlayerId: outOfPlay.taker.userPlayerId,
        secondaryPlayerId: null,
        payload: {
          label: snapshot.highlight.label,
          outOfPlay: true,
          restartSide: outOfPlay.restartSide,
          from: { x: latestTick.ball.x, y: latestTick.ball.y },
          to: outOfPlay.spot,
        },
      },
    };
  }

  const looseBallContest = resolveLooseBallContest({
    latestTick,
    homeLineup,
    awayLineup,
    previousPositionState,
  });
  if (looseBallContest) {
    if (looseBallContest.winner) {
      const newPossession = looseBallContest.winner.side;
      const isRecoveryByOpponent =
        looseBallContest.winner.userPlayerId !== looseBallContest.receiver.userPlayerId;
      const controlledEvent = isRecoveryByOpponent ? EMatchEvent.INTERCEPTION : EMatchEvent.DRIBBLE;
      const snapshot = buildSnapshot({
        frameId,
        minute,
        second,
        tick: nextTickValue,
        matchStep: "play",
        phase: latestTick.phase === "second_half" ? "second_half" : "first_half",
        homeScore: Number(latestTick.homeScore ?? 0),
        awayScore: Number(latestTick.awayScore ?? 0),
        possession: newPossession,
        homeLineup,
        awayLineup,
        ballOwner: looseBallContest.winner,
        ball: looseBallContest.ball,
        ballPath: pathBetween(
          { x: latestTick.ball.x, y: latestTick.ball.y },
          looseBallContest.ball,
        ),
        highlight: createHighlight(
          controlledEvent,
          isRecoveryByOpponent
            ? `Tick ${nextTickValue}: ${looseBallContest.winner.shortName} lao vao cuop bong loi`
            : `Tick ${nextTickValue}: ${looseBallContest.winner.shortName} nhan bong`,
          newPossession,
          looseBallContest.winner.userPlayerId,
          looseBallContest.receiver.userPlayerId,
          null,
          isRecoveryByOpponent
            ? undefined
            : {
                passStyle: latestTick.highlight?.passStyle,
                combination: latestTick.highlight?.combination ?? null,
              },
        ),
        activeSkill: null,
        focusId: looseBallContest.winner.userPlayerId,
        pressId: isRecoveryByOpponent
          ? looseBallContest.receiver.userPlayerId
          : (looseBallContest.challenger?.userPlayerId ?? null),
        positionState: previousPositionState,
      });

      return {
        snapshot,
        event: {
          event: controlledEvent,
          minute,
          teamId: looseBallContest.winner.teamId,
          actorPlayerId: looseBallContest.winner.userPlayerId,
          secondaryPlayerId: looseBallContest.receiver.userPlayerId,
          payload: {
            label: snapshot.highlight.label,
            looseBallRecovery: true,
            contestedByPlayerId: looseBallContest.challenger?.userPlayerId ?? null,
            from: { x: latestTick.ball.x, y: latestTick.ball.y },
            to: looseBallContest.ball,
            recoveredPossession: newPossession,
          },
        },
      };
    }

    const isGoalkeeperParryLooseBall = looseBallContest.event === EMatchEvent.GOALKEEPER_SAVE;
    const isSlideTackleLooseBall = looseBallContest.event === EMatchEvent.SLIDE_TACKLE;
    // A blocked shot is counted once, on the shot frame; the scramble after it
    // is a contest like a parry rebound (plan.md 1.3).
    const isBlockedShotLooseBall = looseBallContest.event === EMatchEvent.BLOCK;
    const looseEvent =
      isGoalkeeperParryLooseBall || isSlideTackleLooseBall || isBlockedShotLooseBall
        ? EMatchEvent.TACKLE
        : looseBallContest.event;
    const looseActorId = isGoalkeeperParryLooseBall
      ? looseBallContest.receiver.userPlayerId
      : looseBallContest.actorId;
    const looseLabel = isGoalkeeperParryLooseBall
      ? `Tick ${nextTickValue}: bong bat ra sau pha can pha, ${looseBallContest.receiver.shortName} va ${looseBallContest.challenger?.shortName ?? "doi thu"} lao vao`
      : isSlideTackleLooseBall
        ? `Tick ${nextTickValue}: bong bat ra sau cu xoac, ${looseBallContest.receiver.shortName} va ${looseBallContest.challenger?.shortName ?? "doi thu"} lao vao`
        : isBlockedShotLooseBall
          ? `Tick ${nextTickValue}: bong bat ra sau cu chan, ${looseBallContest.receiver.shortName} va ${looseBallContest.challenger?.shortName ?? "doi thu"} lao vao`
          : `Tick ${nextTickValue}: ${looseBallContest.receiver.shortName} va ${looseBallContest.challenger?.shortName ?? "doi thu"} lao vao bong loi`;
    const snapshot = buildSnapshot({
      frameId,
      minute,
      second,
      tick: nextTickValue,
      matchStep: "play",
      phase: latestTick.phase === "second_half" ? "second_half" : "first_half",
      homeScore: Number(latestTick.homeScore ?? 0),
      awayScore: Number(latestTick.awayScore ?? 0),
      possession: latestTick.possession ?? looseBallContest.receiver.side,
      homeLineup,
      awayLineup,
      ballOwner: looseBallContest.receiver,
      ball: looseBallContest.ball,
      ballPath: pathBetween({ x: latestTick.ball.x, y: latestTick.ball.y }, looseBallContest.ball),
      highlight: createHighlight(
        looseEvent,
        looseLabel,
        latestTick.possession ?? looseBallContest.receiver.side,
        looseActorId,
        looseBallContest.receiver.userPlayerId,
        null,
      ),
      activeSkill: null,
      focusId: looseBallContest.receiver.userPlayerId,
      pressId: looseBallContest.challenger?.userPlayerId ?? null,
      forceLooseBall: true,
      positionState: previousPositionState,
    });

    return {
      snapshot,
      event: {
        event: looseEvent,
        minute,
        teamId: looseBallContest.receiver.teamId,
        actorPlayerId: looseActorId,
        secondaryPlayerId: looseBallContest.receiver.userPlayerId,
        payload: {
          label: snapshot.highlight.label,
          looseBallContest: true,
          sourceEvent: looseBallContest.event,
          goalkeeperParryLooseBall: isGoalkeeperParryLooseBall,
          challengerPlayerId: looseBallContest.challenger?.userPlayerId ?? null,
          receiverDistanceToBall: looseBallContest.receiverDistanceToBall,
          challengerDistanceToBall: looseBallContest.challengerDistanceToBall,
          from: { x: latestTick.ball.x, y: latestTick.ball.y },
          to: looseBallContest.ball,
        },
      },
    };
  }

  const latestOwnerId = Number(
    latestTick.ball.ownerPlayerId ?? latestTick.highlight?.secondaryPlayerId,
  );
  const latestOwner = [...homeLineup, ...awayLineup].find(
    (player) => player.userPlayerId === latestOwnerId,
  );
  const possession = latestOwner?.side ?? latestTick.possession ?? "home";
  const attacking = possession === "home" ? homeLineup : awayLineup;
  const defending = possession === "home" ? awayLineup : homeLineup;
  const actor =
    (latestOwner?.side === possession ? latestOwner : null) ??
    findNearestPlayer(
      attacking,
      latestTick.ball,
      (player) => player.role !== "GK",
      previousPositionState,
    ) ??
    attacking[0];
  const phase = latestTick.phase === "second_half" ? "second_half" : "first_half";
  const activeCombination = getActiveMatchCombination(latestTick, actor, nextTickValue);
  const preActionDefensivePlan = resolveDefensiveUtilityPlan({
    attacking,
    defending,
    carrier: actor,
    ball: latestTick.ball,
    ballVelocity: { x: 0, y: 0 },
    ballOwnerId: actor.userPlayerId,
    intendedReceiverId: null,
    isLoose: false,
    possession,
    previousPossession: previousPositionState.possession ?? possession,
    possessionTicks: countConsecutivePossessionTicks(previousTicks, possession),
    tick: actionTick,
    latestEvent: latestTick.highlight?.event ?? null,
    matchMinute: minute,
    homeScore: Number(latestTick.homeScore ?? 0),
    awayScore: Number(latestTick.awayScore ?? 0),
    positionState: previousPositionState,
  });
  const previousAttackingDecision = latestTick.tactical?.attackingDecision;
  const attackingDecision = resolveAttackingUtilityDecision({
    actor,
    attacking,
    defending,
    previousPositionState,
    ball: latestTick.ball,
    possession,
    possessionTicks: countConsecutivePossessionTicks(previousTicks, possession),
    nextTick: actionTick,
    latestEvent: latestTick.highlight?.event ?? null,
    matchMinute: minute,
    homeScore: Number(latestTick.homeScore ?? 0),
    awayScore: Number(latestTick.awayScore ?? 0),
    lastPassStyle: latestTick.highlight?.passStyle,
    activeCombination,
    actionMemory:
      previousAttackingDecision?.actorPlayerId === actor.userPlayerId
        ? previousAttackingDecision.actionMemory
        : null,
  });
  const tempoDecision = toPossessionTempoDecision({
    decision: attackingDecision,
    actor,
    defending,
    previousPositionState,
    ball: latestTick.ball,
    preferredPressDefenderId: preActionDefensivePlan.primaryPresserId,
  });
  const shotAction =
    attackingDecision.selected.kind === "shoot"
      ? resolveDebugShotAction(
          {
            shooter: actor,
            attacking,
            defending,
            possession,
            ball: latestTick.ball,
            previousPositionState,
            nextTick: actionTick,
            latestEvent: latestTick.highlight?.event ?? null,
            forcedShotStyle: attackingDecision.selected.shotStyle,
            forcedExpectedGoal: attackingDecision.selected.shot?.expectedGoalValue,
          },
          true,
        )
      : null;

  if (shotAction) {
    const homeScore =
      Number(latestTick.homeScore ?? 0) + (shotAction.isGoal && possession === "home" ? 1 : 0);
    const awayScore =
      Number(latestTick.awayScore ?? 0) + (shotAction.isGoal && possession === "away" ? 1 : 0);
    const keeper = shotAction.keeper;
    const nextOwner = shotAction.isGoal ? actor : keeper;
    consumeSkillCharge(actor, shotAction.skill);
    const snapshot = buildSnapshot({
      frameId,
      minute,
      second,
      tick: nextTickValue,
      matchStep: "play",
      phase,
      homeScore,
      awayScore,
      possession: shotAction.isGoal ? possession : possession === "home" ? "away" : "home",
      homeLineup,
      awayLineup,
      ballOwner: nextOwner,
      ball: shotAction.target,
      ballPath: shotAction.ballPath,
      highlight: createHighlight(
        shotAction.event,
        `Tick ${nextTickValue}: ${actor.shortName} ${
          shotAction.skillLabel ? `dung ${shotAction.skillLabel}` : shotAction.label
        }`,
        possession,
        actor.userPlayerId,
        keeper.userPlayerId,
        shotAction.skill,
      ),
      activeSkill: shotAction.skill,
      focusId: actor.userPlayerId,
      pressId: keeper.userPlayerId,
      keeperAction: shotAction.keeperAction,
      forceLooseBall:
        Boolean(shotAction.forceLooseBall) ||
        (shotAction.event === EMatchEvent.GOALKEEPER_SAVE &&
          shotAction.shotMetadata.goalkeeperAction === "parry"),
      forceAttachBall: shotAction.forceAttachBall,
      durationMsOverride: shotAction.durationMsOverride,
      setPieceTargetsOverride: mergeAttackingTargets(
        attackingDecision.intentions,
        getCarrierActionTargets(attackingDecision, actor),
      ),
      attackingDecision,
      positionState: previousPositionState,
    });

    return {
      snapshot,
      event: {
        event: shotAction.event,
        minute,
        teamId: actor.teamId,
        actorPlayerId: actor.userPlayerId,
        secondaryPlayerId: keeper.userPlayerId,
        payload: {
          label: snapshot.highlight.label,
          from: { x: latestTick.ball.x, y: latestTick.ball.y },
          to: shotAction.target,
          ballPath: shotAction.ballPath,
          shotQuality: shotAction.shotQuality,
          distanceToGoal: shotAction.distanceToGoal,
          isGoal: shotAction.isGoal,
          shotMetadata: shotAction.shotMetadata,
          shotStyle: attackingDecision.selected.shotStyle ?? null,
          attackingDecision: serializeAttackingDecision(attackingDecision),
          goalkeeperAction: shotAction.shotMetadata.goalkeeperAction,
          goalkeeperTarget: shotAction.shotMetadata.goalkeeperTarget,
          skill: shotAction.skill,
          skillLabel: shotAction.skillLabel,
          homeScore,
          awayScore,
        },
      },
    };
  }

  // plan.md 1.6: a presser tight on a passer sometimes gets to the ball (or
  // fouls) before the release. A beaten challenge lets the pass go normally.
  const releaseChallenge = (() => {
    const presser = tempoDecision.pressDefender;
    if (tempoDecision.kind !== "pass" || !presser) return null;
    if (hasPostChallengeControlProtection(previousTicks, actor.userPlayerId)) return null;
    const presserPosition = getPlayerPosition(previousPositionState, presser);
    if (distance(presserPosition, latestTick.ball) > TAKE_ON_BALANCE.releaseChallengeDistanceUnits) {
      return null;
    }
    const roll = createDeterministicSkillRandom(
      actionTick * 7 + 5,
      actor.userPlayerId * 31 + presser.userPlayerId,
    )();
    if (roll >= TAKE_ON_BALANCE.releaseChallengeChance) return null;
    const decision = resolveDebugDefensiveAction({
      defender: presser,
      actor,
      ball: latestTick.ball,
      ballTarget: tempoDecision.ballTarget,
      previousPositionState,
      nextTick: actionTick,
      forceChallenge: true,
    });
    return decision && decision.outcome !== "beaten" ? decision : null;
  })();

  if (tempoDecision.kind !== "pass" || releaseChallenge) {
    const dribbleDuel = evaluateDribbleDuelContext({
      actor,
      defending,
      ball: latestTick.ball,
      target: tempoDecision.ballTarget,
      possession,
      previousPositionState,
      pressDefender: tempoDecision.pressDefender,
    });
    // plan.md 1.6: a take-on, or a carry straight into a facing defender at
    // close range, is a real duel. The facing defender must contest it; the
    // tackle model decides won / beaten / loose ball / foul.
    const duelDefender = dribbleDuel.defender;
    const duelDefenderPosition = duelDefender
      ? getPlayerPosition(previousPositionState, duelDefender)
      : null;
    const forceChallenge = Boolean(
      duelDefender &&
        duelDefenderPosition &&
        distance(duelDefenderPosition, latestTick.ball) <= TAKE_ON_BALANCE.duelDistanceUnits &&
        (attackingDecision.selected.kind === "dribble" ||
          (attackingDecision.selected.kind === "carry_ball" &&
            (duelDefenderPosition.y - latestTick.ball.y) * attackDirection(possession) >= -1)),
    );
    // A ready dribble skill fires in a take-on or in a forced duel (plan.md 1.2).
    const dribbleSkill =
      attackingDecision.selected.kind === "dribble" || forceChallenge
        ? resolveDribbleSkill(actor, {
            canUseSkill: dribbleDuel.canUseSkill,
          })
        : null;
    const takeOn = resolveTakeOnOutcome({
      actor,
      defender: dribbleDuel.defender,
      skill: dribbleSkill,
      duel: dribbleDuel,
      random: createDeterministicSkillRandom(actionTick + 3, actor.userPlayerId),
    });
    const magicEvadeRoll =
      ((actionTick * 13 +
        actor.userPlayerId * 5 +
        (tempoDecision.pressDefender?.userPlayerId ?? 0)) %
        100) /
      100;
    const magicEvadesPressure = Boolean(
      dribbleSkill &&
      takeOn.success &&
      ((dribbleSkill === EPlayerSkill.DRIBBLE_MAGIC && magicEvadeRoll < 0.72) ||
        (dribbleSkill === EPlayerSkill.LIGHTNING_DRIBBLE && magicEvadeRoll < 0.84)),
    );
    const hasProtectedControl = hasPostChallengeControlProtection(
      previousTicks,
      actor.userPlayerId,
    );
    // A presser already at the carrier (any angle) also has to make a
    // challenge; challenges from behind carry the higher foul risk.
    const presserPosition = tempoDecision.pressDefender
      ? getPlayerPosition(previousPositionState, tempoDecision.pressDefender)
      : null;
    const presserChallenge = Boolean(
      !forceChallenge &&
        presserPosition &&
        distance(presserPosition, latestTick.ball) <= TAKE_ON_BALANCE.presserDuelDistanceUnits,
    );
    const challenger = forceChallenge ? duelDefender : tempoDecision.pressDefender;
    const tackleDecision = releaseChallenge
      ? releaseChallenge
      : challenger != null && !magicEvadesPressure && !hasProtectedControl
        ? resolveDebugDefensiveAction({
            defender: challenger,
            actor,
            ball: latestTick.ball,
            ballTarget: tempoDecision.ballTarget,
            previousPositionState,
            nextTick: actionTick,
            forceChallenge: forceChallenge || presserChallenge,
          })
        : null;

    if (tackleDecision) {
      const tackleDurationMs = getMatchActionDurationMs({
        kind: "tackle",
        distance: tackleDecision.distanceToCarrierMeters,
        hasSkill: tackleDecision.skill != null,
      });
      const tacklePlayerTargets = getTacklePlayerTargets({
        defender: challenger,
        actor,
        ball: latestTick.ball,
        positionState: previousPositionState,
        resolution: tackleDecision,
      });
      if (tackleDecision.isFoul) {
        const snapshot = buildSnapshot({
          frameId,
          minute,
          second,
          tick: nextTickValue,
          matchStep: "play",
          phase,
          homeScore: Number(latestTick.homeScore ?? 0),
          awayScore: Number(latestTick.awayScore ?? 0),
          possession,
          homeLineup,
          awayLineup,
          ballOwner: actor,
          ball: tackleDecision.target,
          ballPath: pathBetween(
            { x: latestTick.ball.x, y: latestTick.ball.y },
            tackleDecision.target,
          ),
          highlight: createHighlight(
            EMatchEvent.FOUL,
            `Tick ${nextTickValue}: ${challenger.shortName} ${tackleDecision.label} voi ${actor.shortName}`,
            possession,
            actor.userPlayerId,
            challenger.userPlayerId,
            null,
          ),
          activeSkill: null,
          focusId: actor.userPlayerId,
          pressId: challenger.userPlayerId,
          durationMsOverride: tackleDurationMs,
          forceLooseBall: true,
          setPieceTargetsOverride: tacklePlayerTargets,
          attackingDecision,
          positionState: previousPositionState,
        });

        return {
          snapshot,
          event: {
            event: EMatchEvent.FOUL,
            minute,
            teamId: actor.teamId,
            actorPlayerId: actor.userPlayerId,
            secondaryPlayerId: challenger.userPlayerId,
            payload: {
              label: snapshot.highlight.label,
              foulByPlayerId: challenger.userPlayerId,
              fouledPlayerId: actor.userPlayerId,
              freeKickSide: possession,
              from: { x: latestTick.ball.x, y: latestTick.ball.y },
              to: tackleDecision.target,
              tackleStyle: tackleDecision.style,
              tackleOutcome: tackleDecision.outcome,
              card: tackleDecision.card,
              distanceToCarrierMeters: tackleDecision.distanceToCarrierMeters,
              ballDistanceAtChallenge: tackleDecision.ballDistanceAtChallenge,
              approachDot: tackleDecision.approachDot,
              closingSpeedMetersPerSecond: tackleDecision.closingSpeedMetersPerSecond,
              successChance: tackleDecision.successChance,
              foulChance: tackleDecision.foulChance,
              attackingDecision: serializeAttackingDecision(attackingDecision),
            },
          },
        };
      }

      if (tackleDecision.outcome === "beaten") {
        const snapshot = buildSnapshot({
          frameId,
          minute,
          second,
          tick: nextTickValue,
          matchStep: "play",
          phase,
          homeScore: Number(latestTick.homeScore ?? 0),
          awayScore: Number(latestTick.awayScore ?? 0),
          possession,
          homeLineup,
          awayLineup,
          ballOwner: actor,
          ball: tackleDecision.target,
          ballPath: pathBetween(
            { x: latestTick.ball.x, y: latestTick.ball.y },
            tackleDecision.target,
          ),
          highlight: createHighlight(
            EMatchEvent.DRIBBLE,
            `Tick ${nextTickValue}: ${actor.shortName} vuot qua pha ${
              tackleDecision.style === "sliding" ? "xoac bong" : "tac bong"
            } cua ${challenger.shortName}`,
            possession,
            actor.userPlayerId,
            challenger.userPlayerId,
            null,
          ),
          activeSkill: null,
          focusId: actor.userPlayerId,
          pressId: null,
          durationMsOverride: tackleDurationMs,
          forceAttachBall: true,
          setPieceTargetsOverride: tacklePlayerTargets,
          attackingDecision,
          positionState: previousPositionState,
        });

        return {
          snapshot,
          event: {
            event: EMatchEvent.DRIBBLE,
            minute,
            teamId: actor.teamId,
            actorPlayerId: actor.userPlayerId,
            secondaryPlayerId: challenger.userPlayerId,
            payload: {
              label: snapshot.highlight.label,
              from: { x: latestTick.ball.x, y: latestTick.ball.y },
              to: tackleDecision.target,
              tackleStyle: tackleDecision.style,
              tackleOutcome: tackleDecision.outcome,
              defenderRecoveryUntilTick:
                challenger.tackleState?.recoveryUntilTick ?? null,
              distanceToCarrierMeters: tackleDecision.distanceToCarrierMeters,
              ballDistanceAtChallenge: tackleDecision.ballDistanceAtChallenge,
              approachDot: tackleDecision.approachDot,
              closingSpeedMetersPerSecond: tackleDecision.closingSpeedMetersPerSecond,
              successChance: tackleDecision.successChance,
              foulChance: tackleDecision.foulChance,
              attackingDecision: serializeAttackingDecision(attackingDecision),
            },
          },
        };
      }

      const newPossession: Side = possession === "home" ? "away" : "home";
      const snapshot = buildSnapshot({
        frameId,
        minute,
        second,
        tick: nextTickValue,
        matchStep: "play",
        phase,
        homeScore: Number(latestTick.homeScore ?? 0),
        awayScore: Number(latestTick.awayScore ?? 0),
        possession: newPossession,
        homeLineup,
        awayLineup,
        ballOwner: challenger,
        ball: tackleDecision.target,
        ballPath: pathBetween(
          { x: latestTick.ball.x, y: latestTick.ball.y },
          tackleDecision.target,
        ),
        highlight: createHighlight(
          tackleDecision.event,
          `Tick ${nextTickValue}: ${challenger.shortName} ${tackleDecision.label}`,
          newPossession,
          challenger.userPlayerId,
          actor.userPlayerId,
          tackleDecision.skill ?? null,
        ),
        activeSkill: tackleDecision.skill ?? null,
        focusId: challenger.userPlayerId,
        pressId: actor.userPlayerId,
        durationMsOverride: tackleDurationMs,
        forceLooseBall: tackleDecision.outcome === "loose_ball",
        forceAttachBall: tackleDecision.outcome === "won",
        setPieceTargetsOverride: tacklePlayerTargets,
        attackingDecision,
        positionState: previousPositionState,
      });

      return {
        snapshot,
        event: {
          event: tackleDecision.event,
          minute,
          teamId: challenger.teamId,
          actorPlayerId: challenger.userPlayerId,
          secondaryPlayerId: actor.userPlayerId,
          payload: {
            label: snapshot.highlight.label,
            from: { x: latestTick.ball.x, y: latestTick.ball.y },
            to: tackleDecision.target,
            recoveredPossession: newPossession,
            skill: tackleDecision.skill ?? null,
            skillLabel: tackleDecision.skillLabel ?? null,
            isDeflection: tackleDecision.outcome === "loose_ball",
            tackleStyle: tackleDecision.style,
            tackleOutcome: tackleDecision.outcome,
            distanceToCarrierMeters: tackleDecision.distanceToCarrierMeters,
            ballDistanceAtChallenge: tackleDecision.ballDistanceAtChallenge,
            approachDot: tackleDecision.approachDot,
            closingSpeedMetersPerSecond: tackleDecision.closingSpeedMetersPerSecond,
            successChance: tackleDecision.successChance,
            foulChance: tackleDecision.foulChance,
            attackingDecision: serializeAttackingDecision(attackingDecision),
          },
        },
      };
    }

    const skill = dribbleSkill;
    const ballPath = buildDribbleBallPath({
      skill,
      from: { x: latestTick.ball.x, y: latestTick.ball.y },
      to: tempoDecision.ballTarget,
      random: createDeterministicSkillRandom(actionTick, actor.userPlayerId),
    });
    const carryDurationMs = getMatchActionDurationMs({
      kind: "carry",
      distance: distance({ x: latestTick.ball.x, y: latestTick.ball.y }, tempoDecision.ballTarget),
      hasSkill: skill != null,
    });
    consumeSkillCharge(actor, skill);
    const snapshot = buildSnapshot({
      frameId,
      minute,
      second,
      tick: nextTickValue,
      matchStep: "play",
      phase,
      homeScore: Number(latestTick.homeScore ?? 0),
      awayScore: Number(latestTick.awayScore ?? 0),
      possession,
      homeLineup,
      awayLineup,
      ballOwner: actor,
      ball: tempoDecision.ballTarget,
      ballPath,
      highlight: createHighlight(
        skill ? EMatchEvent.SKILL_USED : EMatchEvent.DRIBBLE,
        `Tick ${nextTickValue}: ${actor.shortName} ${
          skill
            ? `dung ${getSkillLabel(skill)} ${
                dribbleDuel.isOneOnMany ? "vuot vong vay" : "qua nguoi"
              }`
            : tempoDecision.label
        }`,
        possession,
        actor.userPlayerId,
        dribbleDuel.defender?.userPlayerId ?? null,
        skill,
      ),
      activeSkill: skill,
      focusId: actor.userPlayerId,
      pressId:
        dribbleDuel.defender?.userPlayerId ?? tempoDecision.pressDefender?.userPlayerId ?? null,
      setPieceTargetsOverride: mergeAttackingTargets(
        attackingDecision.intentions,
        getCarrierActionTargets(attackingDecision, actor),
      ),
      attackingDecision,
      durationMsOverride: carryDurationMs,
      positionState: previousPositionState,
    });

    return {
      snapshot,
      event: {
        event: skill ? EMatchEvent.SKILL_USED : EMatchEvent.DRIBBLE,
        minute,
        teamId: actor.teamId,
        actorPlayerId: actor.userPlayerId,
        secondaryPlayerId: dribbleDuel.defender?.userPlayerId ?? null,
        payload: {
          label: snapshot.highlight.label,
          action: dribbleDuel.canUseSkill ? "take_on" : tempoDecision.kind,
          success: true,
          from: { x: latestTick.ball.x, y: latestTick.ball.y },
          to: tempoDecision.ballTarget,
          skill,
          skillLabel: skill ? getSkillLabel(skill) : null,
          dribbleChance: takeOn.chance,
          duelType: dribbleDuel.isOneOnMany ? "1-n" : dribbleDuel.canUseSkill ? "1-1" : "carry",
          attackingDecision: serializeAttackingDecision(attackingDecision),
        },
      },
    };
  }

  const passDecision = resolveDebugPassingAction({
    lineup: attacking,
    defending,
    actor,
    previousPositionState,
    ball: latestTick.ball,
    tick: latestTick.tick,
    nextTick: actionTick,
    possession,
    preferProgressive:
      countConsecutivePossessionTicks(previousTicks, possession) <=
      Math.max(5, Math.round(4 * TICKS_PER_SECOND)),
    preferredReceiverIds: activeCombination
      ? getCombinationReceiverPriority(activeCombination)
      : undefined,
    forcedPassStyle: activeCombination ? "one_two" : undefined,
    forcedSelection:
      attackingDecision.selected.kind === "pass" && attackingDecision.selected.receiverId != null
        ? {
            receiverId: attackingDecision.selected.receiverId,
            passStyle: attackingDecision.selected.passStyle ?? "short",
            target: applyControlledPassError({
              target: attackingDecision.selected.target,
              decision: attackingDecision,
              nextTick: actionTick,
              playerId: actor.userPlayerId,
            }),
            estimatedCompletion:
              (attackingDecision.selected.pass?.completionProbability ?? 0.5) *
              (1 - attackingDecision.selected.executionError * 0.24),
            runTiming: attackingDecision.selected.runTiming,
          }
        : undefined,
  });
  const {
    receiver,
    ballTarget,
    pressDefender,
    passStyle,
    targetIntent: passTargetIntent,
    skill: passSkill,
    skillLabel: passSkillLabel,
    selectionPhase: passSelectionPhase,
    estimatedCompletion: passEstimatedCompletion,
    offside,
    offsideSnapshot,
    triangleRunner,
  } = passDecision;
  const passOrigin = { x: latestTick.ball.x, y: latestTick.ball.y };
  const passPresentation = getMatchPassPresentation({
    from: passOrigin,
    intendedTarget: ballTarget,
    style: passStyle,
    frames: FRAMES_PER_ACTION,
    curveSign: ((actionTick + actor.userPlayerId + receiver.userPlayerId) % 2) * 2 - 1,
    hasSkill: passSkill != null,
  });
  const intendedPassBallPath =
    passSkill === EPlayerSkill.EAGLE_EYE
      ? buildEagleEyePassTrajectory(
          passOrigin.x,
          passOrigin.y,
          ballTarget.x,
          ballTarget.y,
          possession,
          FRAMES_PER_ACTION,
        )
      : passPresentation.trajectory;
  const defensiveAction = passDecision.interception;
  const offsideReceive = checkOffsideOnReceive(receiver, offsideSnapshot);

  if (offsideReceive.offsideCalledOnReceive) {
    const newPossession: Side = possession === "home" ? "away" : "home";
    const freeKickTaker =
      pressDefender ??
      findNearestPlayer(defending, ballTarget, (player) => player.role !== "GK") ??
      defending[0];
    const receiverPositionAtPass =
      offsideSnapshot?.receiverPositionAtPass ?? getPlayerPosition(previousPositionState, receiver);
    const offsideSpot = {
      x: clamp(receiverPositionAtPass.x, 6, 94),
      y: clamp(receiverPositionAtPass.y, 6, 94),
    };
    const snapshot = buildSnapshot({
      frameId,
      minute,
      second,
      tick: nextTickValue,
      matchStep: "play",
      phase,
      homeScore: Number(latestTick.homeScore ?? 0),
      awayScore: Number(latestTick.awayScore ?? 0),
      possession: newPossession,
      homeLineup,
      awayLineup,
      ballOwner: freeKickTaker,
      ball: offsideSpot,
      ballPath: retargetMatchTrajectory(intendedPassBallPath, offsideSpot),
      highlight: createHighlight(
        EMatchEvent.OFFSIDE,
        `Tick ${nextTickValue}: ${receiver.shortName} viet vi khi nhan ${getPassStyleLabel(passStyle)}`,
        newPossession,
        freeKickTaker.userPlayerId,
        null,
        null,
      ),
      activeSkill: null,
      durationMsOverride: passPresentation.durationMs,
      focusId: freeKickTaker.userPlayerId,
      pressId: null,
      forceLooseBall: true,
      attackingDecision,
      positionState: previousPositionState,
    });

    return {
      snapshot,
      event: {
        event: EMatchEvent.OFFSIDE,
        minute,
        teamId: freeKickTaker.teamId,
        actorPlayerId: freeKickTaker.userPlayerId,
        secondaryPlayerId: receiver.userPlayerId,
        payload: {
          label: snapshot.highlight.label,
          reason: "offside",
          offenderPlayerId: receiver.userPlayerId,
          passStyle,
          passTargetIntent,
          passSelectionPhase,
          passEstimatedCompletion,
          lineY: offside.lineY,
          offsideSnapshot,
          receiverWasOffsideAtPass: offsideReceive.receiverWasOffsideAtPass,
          passWasLegal: false,
          offsideCalledOnReceive: true,
          from: { x: latestTick.ball.x, y: latestTick.ball.y },
          to: offsideSpot,
          recoveredPossession: newPossession,
          attackingDecision: serializeAttackingDecision(attackingDecision),
        },
      },
    };
  }

  const interceptor = defensiveAction?.defender ?? null;
  if (defensiveAction && interceptor) {
    const newPossession: Side = possession === "home" ? "away" : "home";
    const recoveredBall = {
      x: defensiveAction.target.x,
      y: defensiveAction.target.y,
    };
    const snapshot = buildSnapshot({
      frameId,
      minute,
      second,
      tick: nextTickValue,
      matchStep: "play",
      phase,
      homeScore: Number(latestTick.homeScore ?? 0),
      awayScore: Number(latestTick.awayScore ?? 0),
      possession: newPossession,
      homeLineup,
      awayLineup,
      ballOwner: interceptor,
      ball: recoveredBall,
      ballPath: retargetMatchTrajectory(intendedPassBallPath, recoveredBall),
      highlight: createHighlight(
        EMatchEvent.INTERCEPTION,
        `Tick ${nextTickValue}: ${interceptor.shortName} ${defensiveAction.label}`,
        newPossession,
        interceptor.userPlayerId,
        actor.userPlayerId,
        null,
      ),
      activeSkill: null,
      durationMsOverride: passPresentation.durationMs,
      focusId: interceptor.userPlayerId,
      pressId: actor.userPlayerId,
      attackingDecision,
      positionState: previousPositionState,
    });

    return {
      snapshot,
      event: {
        event: EMatchEvent.INTERCEPTION,
        minute,
        teamId: interceptor.teamId,
        actorPlayerId: interceptor.userPlayerId,
        secondaryPlayerId: actor.userPlayerId,
        payload: {
          label: snapshot.highlight.label,
          from: { x: latestTick.ball.x, y: latestTick.ball.y },
          to: recoveredBall,
          recoveredPossession: newPossession,
          passStyle,
          passTargetIntent,
          passSelectionPhase,
          passEstimatedCompletion,
          offsideSnapshot,
          receiverWasOffsideAtPass: passDecision.receiverWasOffsideAtPass,
          passWasLegal: passDecision.passWasLegal,
          offsideCalledOnReceive: false,
          attackingDecision: serializeAttackingDecision(attackingDecision),
        },
      },
    };
  }

  const combination: MatchCombination | null = activeCombination
    ? {
        ...activeCombination,
        step: 2,
        expiresAtTick: nextTickValue + Math.max(2, Math.round(1.2 * TICKS_PER_SECOND)),
      }
    : passStyle === "one_two"
      ? {
          kind: triangleRunner ? "triangle" : "one_two",
          step: 1,
          initiatorPlayerId: actor.userPlayerId,
          wallPlayerId: receiver.userPlayerId,
          thirdRunnerPlayerId: triangleRunner?.userPlayerId ?? null,
          expiresAtTick: nextTickValue + Math.max(3, Math.round(1.8 * TICKS_PER_SECOND)),
        }
      : null;
  const passLabel =
    combination?.kind === "triangle"
      ? combination.step === 1
        ? "phoi hop tam giac"
        : "chuyen cho nguoi thu ba"
      : getPassStyleLabel(passStyle);
  consumeSkillCharge(actor, passSkill);
  const snapshot = buildSnapshot({
    frameId,
    minute,
    second,
    tick: nextTickValue,
    matchStep: "play",
    phase,
    homeScore: Number(latestTick.homeScore ?? 0),
    awayScore: Number(latestTick.awayScore ?? 0),
    possession,
    homeLineup,
    awayLineup,
    ballOwner: receiver,
    ball: ballTarget,
    ballPath: intendedPassBallPath,
    highlight: createHighlight(
      EMatchEvent.PASS,
      `Tick ${nextTickValue}: ${actor.shortName} ${
        passSkill ? `dung ${passSkillLabel} mo duong vuot tuyen cho` : `${passLabel} cho`
      } ${receiver.shortName}`,
      possession,
      actor.userPlayerId,
      receiver.userPlayerId,
      passSkill,
      {
        passStyle,
        combination,
      },
    ),
    activeSkill: passSkill,
    passTargetIntent,
    focusId: receiver.userPlayerId,
    pressId: pressDefender?.userPlayerId ?? null,
    setPieceTargetsOverride: mergeAttackingTargets(
      attackingDecision.intentions,
      combination
        ? getCombinationRunTargets({
            attacking,
            defending,
            possession,
            actor,
            receiver,
            combination,
            positionState: previousPositionState,
          })
        : undefined,
      [receiver.userPlayerId],
    ),
    attackingDecision,
    instantSetPiece: false,
    durationMsOverride: passPresentation.durationMs,
    positionState: previousPositionState,
  });

  return {
    snapshot,
    event: {
      event: EMatchEvent.PASS,
      minute,
      teamId: actor.teamId,
      actorPlayerId: actor.userPlayerId,
      secondaryPlayerId: receiver.userPlayerId,
      payload: {
        label: snapshot.highlight.label,
        from: { x: latestTick.ball.x, y: latestTick.ball.y },
        to: ballTarget,
        passStyle,
        passTargetIntent,
        passSelectionPhase,
        passEstimatedCompletion,
        combination,
        skill: passSkill,
        skillLabel: passSkillLabel,
        receiverPositionAtPass: offsideSnapshot?.receiverPositionAtPass ?? ballTarget,
        receiverRunTarget: passTargetIntent === "through" ? ballTarget : null,
        offsideSnapshot,
        receiverWasOffsideAtPass: passDecision.receiverWasOffsideAtPass,
        passWasLegal: passDecision.passWasLegal,
        offsideCalledOnReceive: false,
        attackingDecision: serializeAttackingDecision(attackingDecision),
      },
    },
  };
}

function pushActionFrames(
  pushFrames: (input: {
    count: number;
    minute: number;
    matchStep: MatchStep;
    phase: MatchSnapshot["phase"];
    possession: Side;
    ballOwner: InternalLineupPlayer;
    ballPath: TrajectoryPoint[];
    highlight: MatchSnapshot["highlight"];
    activeSkill?: EPlayerSkill | null;
    focusId?: number | null;
    pressId?: number | null;
  }) => void,
  result: { action: ResolvedAction; ballPath: TrajectoryPoint[] },
  phase: MatchSnapshot["phase"],
  minute: number,
) {
  pushFrames({
    count: FRAMES_PER_ACTION,
    minute,
    matchStep: "play",
    phase,
    possession: result.action.possession,
    ballOwner: result.action.actor,
    ballPath: result.ballPath,
    highlight: createHighlight(
      result.action.event,
      result.action.label,
      result.action.possession,
      result.action.actor.userPlayerId,
      result.action.partner?.userPlayerId ?? result.action.defender.userPlayerId,
      result.action.skill,
    ),
    activeSkill: result.action.skill,
    focusId: result.action.actor.userPlayerId,
    pressId: result.action.defender.userPlayerId,
  });
}

function playSimpleAction(input: {
  minute: number;
  homeTeam: SimulationTeamInput;
  awayTeam: SimulationTeamInput;
  homeLineup: InternalLineupPlayer[];
  awayLineup: InternalLineupPlayer[];
  homeScore: number;
  awayScore: number;
  statsMap: Map<number, SimulationPlayerStatsDraft>;
  events: SimulationEventDraft[];
  random: () => number;
}) {
  const possession: Side = input.random() > 0.5 ? "home" : "away";
  const attacking = possession === "home" ? input.homeLineup : input.awayLineup;
  const defending = possession === "home" ? input.awayLineup : input.homeLineup;
  const attackingTeam = possession === "home" ? input.homeTeam : input.awayTeam;
  const defendingTeam = possession === "home" ? input.awayTeam : input.homeTeam;
  const actor = pickAttacker(attacking, input.random);
  const partner = pickPartner(attacking, actor.userPlayerId, input.random);
  const defender = pickDefender(defending, input.random);
  const keeper = defending.find((p) => p.role === "GK") ?? defending[0];
  const passBias = clamp((attackingTeam.passRatio ?? 50) / 100, 0.2, 0.85);
  const shotBias = clamp((attackingTeam.shotRatio ?? 50) / 100, 0.2, 0.85);
  const roll = input.random();
  let homeScore = input.homeScore;
  let awayScore = input.awayScore;
  let action: ResolvedAction;

  if (roll < 0.22 + passBias * 0.1) {
    const receiver = partner ?? actor;
    const completed =
      actor.raw.stats.pass + actor.raw.stats.vision * 0.35 + input.random() * 25 >=
      (defender.raw.stats.tackle + defender.raw.stats.speed * 0.2) * 0.72;
    addPass(input.statsMap, actor.userPlayerId, completed);
    if (!completed) {
      addInterception(input.statsMap, defender.userPlayerId);
      action = makeAction(
        "block",
        EMatchEvent.INTERCEPTION,
        `${defender.shortName} cat duong chuyen`,
        possession,
        actor,
        receiver,
        defender,
        keeper,
        null,
      );
      pushEvent(
        input.events,
        EMatchEvent.INTERCEPTION,
        input.minute,
        defendingTeam.id,
        defender.userPlayerId,
        actor.userPlayerId,
        { label: action.label },
      );
      return finishAction(input, action, homeScore, awayScore);
    }
    action = makeAction(
      "pass",
      EMatchEvent.PASS,
      `${actor.shortName} chuyen bong`,
      possession,
      actor,
      receiver,
      defender,
      keeper,
      null,
    );
    pushEvent(
      input.events,
      EMatchEvent.PASS,
      input.minute,
      attackingTeam.id,
      actor.userPlayerId,
      receiver.userPlayerId,
      { label: action.label },
    );
  } else if (roll < 0.5) {
    const skill = getChargedSkill(actor, "dribble");
    const activation = skill
      ? resolveSkillActivation(skill, createSkillContext(actor, defender, keeper, input.random))
      : null;
    const success =
      activation?.dribbleSuccess ??
      actor.raw.stats.dribbling +
        actor.raw.stats.balance * 0.25 +
        (activation?.attackBonus ?? 0) +
        input.random() * 24 >
        defender.raw.stats.tackle +
          defender.raw.stats.speed * 0.2 -
          (activation?.defensePenalty ?? 0) +
          4;

    addDribble(input.statsMap, actor.userPlayerId, success);
    if (!success) addTackle(input.statsMap, defender.userPlayerId);
    action = makeAction(
      success ? "pass" : "block",
      skill ? EMatchEvent.SKILL_USED : EMatchEvent.DRIBBLE,
      skill ? `${actor.shortName} dung ${getSkillLabel(skill)}` : `${actor.shortName} qua nguoi`,
      possession,
      actor,
      success ? partner : null,
      defender,
      keeper,
      skill,
    );
    if (skill)
      pushSkillEvent(
        input.events,
        input.minute,
        attackingTeam.id,
        actor.userPlayerId,
        defender.userPlayerId,
        action,
      );
    consumeSkillCharge(actor, skill);
    pushEvent(
      input.events,
      EMatchEvent.DRIBBLE,
      input.minute,
      attackingTeam.id,
      actor.userPlayerId,
      defender.userPlayerId,
      {
        label: action.label,
        success,
        skill,
        skillLabel: action.skillLabel,
      },
    );
  } else if (roll < 0.9 + shotBias * 0.08) {
    addSkillCharge(actor, EPlayerSkill.SHOOT_THUNDER, 25);
    addSkillCharge(actor, EPlayerSkill.KAISER_SHOT, 22);
    const skill = getChargedSkill(actor, "shoot");
    const activation = skill
      ? resolveSkillActivation(skill, createSkillContext(actor, defender, keeper, input.random))
      : null;
    const shotSuccess =
      actor.raw.stats.shoot +
        actor.raw.stats.dribbling * 0.3 +
        (activation?.attackBonus ?? 0) +
        input.random() * 30 >
      defender.raw.stats.tackle * 0.45 +
        keeper.raw.stats.gkKeeping +
        keeper.raw.stats.gkReflex * 0.35 -
        (activation?.defensePenalty ?? 0) +
        10;

    addShot(input.statsMap, actor.userPlayerId, shotSuccess);
    if (skill)
      pushSkillEvent(
        input.events,
        input.minute,
        attackingTeam.id,
        actor.userPlayerId,
        keeper.userPlayerId,
        makeAction(
          "shoot",
          EMatchEvent.SKILL_USED,
          `${actor.shortName} dung ${getSkillLabel(skill)}`,
          possession,
          actor,
          partner,
          defender,
          keeper,
          skill,
        ),
      );
    consumeSkillCharge(actor, skill);

    if (
      shotSuccess &&
      input.random() >
        (skill === EPlayerSkill.SHOOT_THUNDER || skill === EPlayerSkill.KAISER_SHOT ? 0.42 : 0.55)
    ) {
      if (possession === "home") homeScore += 1;
      else awayScore += 1;
      addGoal(input.statsMap, actor.userPlayerId, partner?.userPlayerId ?? null);
      action = makeAction(
        "goal",
        EMatchEvent.GOAL,
        `${actor.shortName} ghi ban!`,
        possession,
        actor,
        partner,
        defender,
        keeper,
        skill,
      );
      pushEvent(
        input.events,
        EMatchEvent.GOAL,
        input.minute,
        attackingTeam.id,
        actor.userPlayerId,
        partner?.userPlayerId ?? null,
        {
          label: action.label,
          homeScore,
          awayScore,
          skill,
          skillLabel: action.skillLabel,
        },
      );
    } else if (input.random() > 0.5) {
      action = makeAction(
        "save",
        EMatchEvent.GOALKEEPER_SAVE,
        `${keeper.shortName} cuu thua`,
        possession,
        actor,
        partner,
        defender,
        keeper,
        skill,
      );
      pushEvent(
        input.events,
        EMatchEvent.GOALKEEPER_SAVE,
        input.minute,
        defendingTeam.id,
        keeper.userPlayerId,
        actor.userPlayerId,
        {
          label: action.label,
          skill,
          skillLabel: action.skillLabel,
        },
      );
    } else {
      addTackle(input.statsMap, defender.userPlayerId);
      action = makeAction(
        "block",
        EMatchEvent.BLOCK,
        `${defender.shortName} chan bong`,
        possession,
        actor,
        partner,
        defender,
        keeper,
        skill,
      );
      pushEvent(
        input.events,
        EMatchEvent.BLOCK,
        input.minute,
        defendingTeam.id,
        defender.userPlayerId,
        actor.userPlayerId,
        {
          label: action.label,
          skill,
          skillLabel: action.skillLabel,
        },
      );
    }
    pushEvent(
      input.events,
      EMatchEvent.SHOOT,
      input.minute,
      attackingTeam.id,
      actor.userPlayerId,
      null,
      {
        label: `${actor.shortName} sut`,
        skill,
        skillLabel: action.skillLabel,
      },
    );
  } else {
    const receiver = partner ?? actor;
    addPass(input.statsMap, actor.userPlayerId, true);
    action = makeAction(
      "pass",
      EMatchEvent.PASS,
      `${actor.shortName} giu nhip va chuyen bong`,
      possession,
      actor,
      receiver,
      defender,
      keeper,
      null,
    );
    pushEvent(
      input.events,
      EMatchEvent.PASS,
      input.minute,
      attackingTeam.id,
      actor.userPlayerId,
      receiver.userPlayerId,
      { label: action.label },
    );
  }

  return finishAction(input, action, homeScore, awayScore);
}

function makeAction(
  type: PlayActionType,
  event: EMatchEvent,
  label: string,
  possession: Side,
  actor: InternalLineupPlayer,
  partner: InternalLineupPlayer | null,
  defender: InternalLineupPlayer,
  keeper: InternalLineupPlayer,
  skill: EPlayerSkill | null,
): ResolvedAction {
  return {
    type,
    event,
    label,
    possession,
    actor,
    partner,
    defender,
    keeper,
    isGoal: type === "goal",
    skill,
    skillLabel: skill ? getSkillLabel(skill) : null,
  };
}

function finishAction(
  input: {
    homeLineup: InternalLineupPlayer[];
    awayLineup: InternalLineupPlayer[];
    statsMap: Map<number, SimulationPlayerStatsDraft>;
    random: () => number;
  },
  action: ResolvedAction,
  homeScore: number,
  awayScore: number,
) {
  [...input.homeLineup, ...input.awayLineup].forEach((player) => {
    const row = input.statsMap.get(player.userPlayerId);
    if (row) row.minutesPlayed += 3;
  });
  return { action, ballPath: buildBallPath(action, input.random), homeScore, awayScore };
}

/**
 * Removes red-carded players and patches the shape (plan.md 1.1):
 * - keeper sent off: the centre back nearest the goal takes the gloves, and a
 *   midfielder drops into his place;
 * - defender sent off: the nearest DM / CM drops into the back line;
 * - midfielder or forward sent off: the team plays one short in that line.
 */
function applySendOffs<T extends InternalLineupPlayer>(lineup: T[]): T[] {
  const sentOff = lineup.filter((player) => player.card === "red");
  if (!sentOff.length) return lineup;
  const active = lineup.filter((player) => player.card !== "red");
  sentOff.forEach((player) => fillVacatedSlot(active, player));
  return active;
}

function fillVacatedSlot(active: InternalLineupPlayer[], removed: InternalLineupPlayer) {
  const role = normalizeRole(removed.role);
  const nearestTo = (candidates: InternalLineupPlayer[]) =>
    [...candidates].sort(
      (left, right) =>
        distance(left.anchors, removed.anchors) - distance(right.anchors, removed.anchors) ||
        left.userPlayerId - right.userPlayerId,
    )[0] ?? null;

  if (role === "GK") {
    const stand =
      nearestTo(active.filter((player) => normalizeRole(player.role) === "CB")) ??
      nearestTo(active.filter((player) => normalizeRole(player.role) !== "GK"));
    if (!stand) return;
    const vacated = { ...stand, anchors: { ...stand.anchors } };
    takeOverSlot(stand, removed);
    fillVacatedSlot(active, vacated);
    return;
  }
  if (role === "CB" || role === "FB") {
    const filler = nearestTo(
      active.filter((player) => ["DM", "CM"].includes(normalizeRole(player.role))),
    );
    if (filler) takeOverSlot(filler, removed);
  }
}

function takeOverSlot(player: InternalLineupPlayer, slotOwner: InternalLineupPlayer) {
  player.role = slotOwner.role;
  player.displayRole = slotOwner.displayRole;
  player.anchors = { ...slotOwner.anchors };
  player.homeX = slotOwner.anchors.x;
  player.homeY = slotOwner.anchors.y;
}

function toInternalLineupPlayer(player: MatchRenderPlayer): InternalLineupPlayer {
  const skills = Array.isArray(player.skills) ? player.skills : [];
  return {
    ...player,
    skills,
    skillCharges: normalizeSkillCharges(skills, player.skillCharges),
    anchors: {
      x: Number(player.homeX ?? player.x ?? 50),
      y: Number(player.homeY ?? player.y ?? 50),
    },
    raw: {
      userPlayerId: player.userPlayerId,
      playerId: player.playerId,
      teamId: player.teamId,
      name: player.name,
      slug: player.slug,
      aiProfile: player.aiProfile ?? DEFAULT_PLAYER_AI_PROFILE,
      savedSlotId: null,
      savedPosition: null,
      savedX: null,
      savedY: null,
      positions: [{ position: player.displayRole || player.role, effect: 1 }],
      skills,
      skillSlugs: player.skillSlugs,
      stats: player.stats ?? {
        pass: 70,
        longPass: 70,
        vision: 70,
        shoot: 70,
        tackle: 70,
        balance: 70,
        dribbling: 70,
        acceleration: 70,
        speed: 70,
        stamina: Number(player.stamina ?? 70),
        gkKeeping: 70,
        gkReflex: 70,
        gkDiving: 70,
        gkReach: 70,
      },
    },
  };
}

function getPlayerAiTendency(
  player: InternalLineupPlayer,
  key: keyof PlayerAiTendencies,
  fallback: number,
) {
  const value = Number(player.raw.aiProfile?.tendencies?.[key] ?? fallback);
  return Number.isFinite(value) ? value : fallback;
}

function getClampedPlayerAiTendency(
  player: InternalLineupPlayer,
  key: keyof PlayerAiTendencies,
  fallback: number,
  min: number,
  max: number,
) {
  return clamp(getPlayerAiTendency(player, key, fallback), min, max);
}

function resolveAttackingUtilityDecision(input: {
  actor: InternalLineupPlayer;
  attacking: InternalLineupPlayer[];
  defending: InternalLineupPlayer[];
  previousPositionState: PositionState;
  ball: TrajectoryPoint;
  possession: Side;
  possessionTicks: number;
  nextTick: number;
  latestEvent: EMatchEvent | null;
  matchMinute: number;
  homeScore: number;
  awayScore: number;
  lastPassStyle?: PassStyle;
  activeCombination?: MatchCombination | null;
  actionMemory?: AttackingActionMemory | null;
}): AttackingDecision {
  const direction = attackDirection(input.possession) as -1 | 1;
  const toUtilityPlayer = (player: InternalLineupPlayer): AttackingAiPlayer => {
    const state = input.previousPositionState.players.get(player.userPlayerId);
    const position = getPlayerPosition(input.previousPositionState, player);
    const velocity = { x: Number(state?.vx ?? 0), y: Number(state?.vy ?? 0) };
    return {
      id: player.userPlayerId,
      teamId: player.teamId,
      role: player.role,
      position,
      velocity,
      formationAnchor: { ...player.anchors },
      facing: Math.hypot(velocity.x, velocity.y) > 0.15 ? velocity : { x: 0, y: direction },
      preferredFoot: inferPreferredFoot(player),
      isOffside:
        player.userPlayerId !== input.actor.userPlayerId && player.side === input.possession
          ? evaluateOffside({
              receiver: player,
              receiverPosition: position,
              ball: input.ball,
              defending: input.defending,
              possession: input.possession,
              previousPositionState: input.previousPositionState,
            }).isOffside
          : false,
      stamina: player.stamina,
      stats: {
        ...player.raw.stats,
        ballControl:
          player.raw.stats.dribbling * 0.5 +
          player.raw.stats.balance * 0.28 +
          player.raw.stats.pass * 0.22,
        agility:
          player.raw.stats.acceleration * 0.42 +
          player.raw.stats.balance * 0.34 +
          player.raw.stats.dribbling * 0.24,
        confidence:
          (player.raw.stats.vision * 0.38 +
            player.raw.stats.balance * 0.27 +
            player.raw.stats.dribbling * 0.2 +
            player.raw.stats.shoot * 0.15) *
          clamp(
            0.9 +
              getClampedPlayerAiTendency(player, "flairBias", 0, 0, 1) * 0.08 +
              (getClampedPlayerAiTendency(player, "riskTaking", 0.5, 0, 1) - 0.5) * 0.08,
            0.82,
            1.1,
          ),
        composure:
          player.raw.stats.vision * 0.44 +
          player.raw.stats.balance * 0.32 +
          player.raw.stats.shoot * 0.24,
        anticipation:
          player.raw.stats.vision * 0.5 +
          player.raw.stats.acceleration * 0.28 +
          player.raw.stats.balance * 0.12 +
          getClampedPlayerAiTendency(player, "offBallRunBias", 1, 0.6, 2) * 5,
        offTheBall:
          player.raw.stats.acceleration * 0.36 +
          player.raw.stats.speed * 0.28 +
          player.raw.stats.vision * 0.22 +
          getClampedPlayerAiTendency(player, "offBallRunBias", 1, 0.6, 2) * 7,
        longShots:
          player.raw.stats.shoot * 0.56 +
          player.raw.stats.longPass * 0.18 +
          player.raw.stats.dribbling * 0.12 +
          player.raw.stats.balance * 0.14,
        shotPower:
          player.raw.stats.shoot * 0.68 +
          player.raw.stats.balance * 0.18 +
          player.raw.stats.acceleration * 0.14,
      },
      personality: {
        passBias: getClampedPlayerAiTendency(player, "passBias", 1, 0.45, 1.4),
        dribbleBias: getClampedPlayerAiTendency(player, "dribbleBias", 1, 0.65, 1.75),
        flair: getClampedPlayerAiTendency(player, "flairBias", 0, 0, 1),
        riskTaking: getClampedPlayerAiTendency(player, "riskTaking", 0.5, 0, 1),
      },
      runMemory: player.runTiming?.nextMemory ?? null,
    };
  };
  const actorTactics = input.actor.teamTactics;
  const baseTactics: AttackingTactics = actorTactics ?? {
    risk: getClampedPlayerAiTendency(input.actor, "riskTaking", 0.5, 0, 1),
    tempo: clamp(
      0.46 + getClampedPlayerAiTendency(input.actor, "offBallRunBias", 1, 0.6, 2) * 0.16,
      0,
      1,
    ),
    directness: clamp(
      0.38 + getClampedPlayerAiTendency(input.actor, "dribbleBias", 1, 0.65, 1.75) * 0.18,
      0,
      1,
    ),
    compactness: 0.5,
    shootingPriority: clamp(
      getClampedPlayerAiTendency(input.actor, "shootBias", 1, 0.65, 1.8) / 1.8,
      0,
      1,
    ),
    dribbleFrequency: clamp(
      getClampedPlayerAiTendency(input.actor, "dribbleBias", 1, 0.65, 1.75) / 1.55,
      0,
      1,
    ),
    carryDirectness: 0.58,
    riskTolerance: getClampedPlayerAiTendency(input.actor, "riskTaking", 0.5, 0, 1),
  };
  const flow = resolveMatchFlow({
    side: input.possession,
    minute: input.matchMinute,
    homeScore: input.homeScore,
    awayScore: input.awayScore,
    possessionTicks: input.possessionTicks,
    ball: input.ball,
    playerDeficit: input.defending.length - input.attacking.length,
  });
  const tactics: AttackingTactics = applyMatchAttackingFlow(baseTactics, flow);

  return runAttackingUtilityAi(
    {
      carrier: toUtilityPlayer(input.actor),
      teammates: input.attacking.map(toUtilityPlayer),
      opponents: input.defending.map(toUtilityPlayer),
      ball: input.ball,
      side: input.possession,
      tick: input.nextTick,
      possessionTicks: input.possessionTicks,
      latestEvent:
        input.latestEvent === EMatchEvent.PASS
          ? "PASS"
          : input.latestEvent == null
            ? null
            : String(input.latestEvent),
      lastPassStyle: normalizeUtilityPassStyle(input.lastPassStyle),
      tactics,
      activeCombination: input.activeCombination
        ? {
            kind: input.activeCombination.kind,
            step: input.activeCombination.step,
            initiatorPlayerId: input.activeCombination.initiatorPlayerId,
            wallPlayerId: input.activeCombination.wallPlayerId,
            thirdRunnerPlayerId: input.activeCombination.thirdRunnerPlayerId,
          }
        : null,
      actionMemory: input.actionMemory ?? null,
    },
    createDeterministicSkillRandom(input.nextTick + 79, input.actor.userPlayerId),
  );
}

function normalizeUtilityPassStyle(style: PassStyle | undefined): AttackingPassStyle | null {
  if (!style) return null;
  return style === "lob" ? "long" : style;
}

function inferPreferredFoot(player: InternalLineupPlayer): "left" | "right" {
  const savedPosition = String(player.raw.savedPosition ?? player.role).toUpperCase();
  if (/^(L|LCB|LWB)/.test(savedPosition)) return "left";
  if (/^(R|RCB|RWB)/.test(savedPosition)) return "right";
  return player.playerId % 2 === 0 ? "left" : "right";
}

function resolveDefensiveUtilityPlan(input: {
  attacking: InternalLineupPlayer[];
  defending: InternalLineupPlayer[];
  carrier: InternalLineupPlayer | null;
  ball: TrajectoryPoint;
  ballVelocity: TrajectoryPoint;
  ballOwnerId: number | null;
  intendedReceiverId?: number | null;
  isLoose: boolean;
  possession: Side;
  previousPossession: Side;
  possessionTicks: number;
  tick: number;
  latestEvent: EMatchEvent | null;
  matchMinute: number;
  homeScore: number;
  awayScore: number;
  positionState: PositionState;
}): DefensivePlan {
  const defendingSide = oppositeSide(input.possession);
  const getPositionAndVelocity = (player: InternalLineupPlayer) => {
    const state = input.positionState.players.get(player.userPlayerId);
    return {
      position: getPlayerPosition(input.positionState, player),
      velocity: { x: Number(state?.vx ?? 0), y: Number(state?.vy ?? 0) },
    };
  };
  const toDefender = (player: InternalLineupPlayer): DefensiveAiPlayer => {
    const { position, velocity } = getPositionAndVelocity(player);
    const tackle = player.raw.stats.tackle;
    const vision = player.raw.stats.vision;
    const balance = player.raw.stats.balance;
    const stamina = player.raw.stats.stamina;
    const workRate = clamp(
      getClampedPlayerAiTendency(player, "defensiveWorkRate", 1, 0.45, 1.8) * 58,
      25,
      100,
    );
    return {
      id: player.userPlayerId,
      side: player.side,
      role: player.role,
      position,
      velocity,
      homePosition: player.anchors,
      stamina: player.stamina,
      currentState: toDefensiveState(
        input.positionState.players.get(player.userPlayerId)?.aiState ?? null,
      ),
      stats: {
        awareness: vision * 0.42 + tackle * 0.34 + balance * 0.12 + workRate * 0.12,
        positioning: tackle * 0.42 + vision * 0.27 + stamina * 0.16 + workRate * 0.15,
        marking: tackle * 0.58 + balance * 0.18 + vision * 0.12 + workRate * 0.12,
        tackling: tackle,
        aggression:
          tackle * 0.48 +
          workRate * 0.32 +
          getClampedPlayerAiTendency(player, "riskTaking", 0.5, 0, 1) * 20,
        stamina,
        teamwork: vision * 0.34 + player.raw.stats.pass * 0.24 + stamina * 0.2 + workRate * 0.22,
        speed: player.raw.stats.speed,
        acceleration: player.raw.stats.acceleration,
      },
    };
  };
  const toAttacker = (player: InternalLineupPlayer): DefensiveAttacker => {
    const { position, velocity } = getPositionAndVelocity(player);
    return {
      id: player.userPlayerId,
      side: player.side,
      role: player.role,
      position,
      velocity,
      speed: player.raw.stats.speed,
      ballControl:
        player.raw.stats.dribbling * 0.52 +
        player.raw.stats.balance * 0.3 +
        player.raw.stats.pass * 0.18,
      vision: player.raw.stats.vision,
    };
  };
  const baseTactics =
    input.defending[0]?.defensiveTactics ??
    getSimulationTeamDefensiveTacticsFromPlayers(input.defending);
  const flow = resolveMatchFlow({
    side: defendingSide,
    minute: input.matchMinute,
    homeScore: input.homeScore,
    awayScore: input.awayScore,
    possessionTicks: input.possessionTicks,
    ball: input.ball,
    playerDeficit: input.attacking.length - input.defending.length,
  });
  const tactics: DefensiveTactics = applyMatchDefensiveFlow(baseTactics, flow);

  return runDefensiveUtilityAi(
    {
      tick: input.tick,
      defendingSide,
      previousPossession: input.previousPossession,
      possessionSide: input.possession,
      possessionTicks: input.possessionTicks,
      ball: {
        position: input.ball,
        velocity: input.ballVelocity,
        ownerPlayerId: input.ballOwnerId,
        intendedReceiverId: input.intendedReceiverId,
        isLoose: input.isLoose,
      },
      carrier: input.carrier ? toAttacker(input.carrier) : null,
      defenders: input.defending.map(toDefender),
      attackers: input.attacking.map(toAttacker),
      tactics,
      latestEvent: input.latestEvent == null ? null : String(input.latestEvent),
    },
    createDeterministicSkillRandom(input.tick + 211, input.defending[0]?.teamId ?? 1),
  );
}

function toDefensiveState(state: PlayerAIState | null): DefensiveState | null {
  switch (state) {
    case "HOLD_POSITION":
    case "HOLD_LINE":
      return "HoldShape";
    case "TRACK_RUNNER":
      return "TrackRunner";
    case "MARK_OPPONENT":
    case "MARK_MAN":
      return "MarkOpponent";
    case "PRESS_BALL":
      return "PressBall";
    case "COVER_SPACE":
      return "Cover";
    case "BLOCK_LANE":
      return "BlockLane";
    case "TACKLE_APPROACH":
    case "TACKLE_COMMIT":
      return "Tackle";
    case "INTERCEPT":
      return "Intercept";
    case "RETREAT":
    case "RECOVER_DEFENSE":
    case "RECOVER_SHAPE":
      return "Retreat";
    default:
      return null;
  }
}

function toPlayerAiState(assignment: DefensiveAssignment, role: string): PlayerAIState {
  switch (assignment.state) {
    case "HoldShape":
      return normalizeRole(role) === "CB" || normalizeRole(role) === "FB"
        ? "HOLD_LINE"
        : "HOLD_POSITION";
    case "TrackRunner":
      return "TRACK_RUNNER";
    case "MarkOpponent":
      return "MARK_MAN";
    case "PressBall":
      return "PRESS_BALL";
    case "Cover":
      return "COVER_SPACE";
    case "BlockLane":
      return "BLOCK_LANE";
    case "Tackle":
      return "TACKLE_APPROACH";
    case "Intercept":
      return "INTERCEPT";
    case "Retreat":
      return "RETREAT";
  }
}

function toPossessionTempoDecision(input: {
  decision: AttackingDecision;
  actor: InternalLineupPlayer;
  defending: InternalLineupPlayer[];
  previousPositionState: PositionState;
  ball: TrajectoryPoint;
  preferredPressDefenderId?: number | null;
}): {
  kind: PossessionTempoKind;
  label: string;
  ballTarget: TrajectoryPoint;
  pressDefender: InternalLineupPlayer | null;
} {
  const selected = input.decision.selected;
  const pressDefender =
    input.defending.find((player) => player.userPlayerId === input.preferredPressDefenderId) ??
    findNearestPlayer(
      input.defending,
      input.ball,
      (player) => player.role !== "GK",
      input.previousPositionState,
    ) ??
    input.defending[0] ??
    null;
  if (selected.kind === "pass") {
    return {
      kind: "pass",
      label: `chon ${getPassStyleLabel(selected.passStyle ?? "short")} theo utility AI`,
      ballTarget: selected.target,
      pressDefender,
    };
  }
  if (selected.kind === "carry_ball" || selected.kind === "dribble") {
    return {
      kind: "carry",
      label:
        selected.kind === "carry_ball"
          ? "dan bong vao hanh lang trong de keo doi hinh len"
          : "doi huong va vuot qua doi thu truc tiep",
      ballTarget: selected.target,
      pressDefender,
    };
  }
  if (selected.kind === "wait") {
    return {
      kind: "reposition",
      label: "cho dong doi di chuyen va doi goc tan cong",
      ballTarget: selected.target,
      pressDefender,
    };
  }
  return {
    kind: "hold",
    label: selected.kind === "shoot" ? "giu bong sau khi huy cu sut" : "giu bong cho doi hinh len",
    ballTarget: settleBallNearOwner(input.actor, input.ball, 0.18),
    pressDefender,
  };
}

function getAttackingIntentTargets(
  intentions: AttackingIntent[],
): Map<number, SetPiecePlayerTarget> {
  return new Map(
    intentions.map((intention) => {
      const state: PlayerAIState = intention.timingState
        ? toRunTimingPlayerState(intention.timingState, intention.runTiming?.runType)
        : intention.runType === "OVERLAP"
          ? "OVERLAP"
          : intention.runType === "UNDERLAP"
            ? "UNDERLAP"
            : intention.runType === "THIRD_MAN_RUN"
              ? "THIRD_MAN_RUN"
              : intention.runType === "RECEIVE"
                ? "RECEIVE_PASS"
                : intention.runType === "ONE_TWO_RETURN" || intention.runType === "BOX_RUN"
                  ? "ATTACK_SPACE"
                  : intention.runType === "STRETCH"
                    ? "HOLD_WIDTH"
                    : intention.runType === "SUPPORT"
                      ? "PASS_SUPPORT"
                      : "HOLD_POSITION";
      return [
        intention.playerId,
        {
          target: intention.target,
          intent: getIntentForState(state),
          aiState: state,
        },
      ];
    }),
  );
}

function toRunTimingPlayerState(
  state: AttackingRunTimingState,
  runType?: AttackingRunDecision["runType"],
): PlayerAIState {
  switch (state) {
    case "HoldPosition":
      return "HOLD_POSITION";
    case "OfferSupport":
      return "PASS_SUPPORT";
    case "PrepareRun":
      return "DELAY_RUN";
    case "TriggerRun":
      return runType === "Diagonal"
        ? "DIAGONAL_RUN"
        : runType === "ThirdMan"
          ? "THIRD_MAN_RUN"
          : "ATTACK_SPACE_BEHIND";
    case "CurveRun":
      return "CURVED_RUN";
    case "CheckBack":
      return "CHECK_BACK_ONSIDE";
    case "ReceivePass":
      return "RECEIVE_PASS";
    case "AbortRun":
      return "DROP_SHORT";
  }
}

function mergeAttackingTargets(
  intentions: AttackingIntent[],
  priorityTargets?: Map<number, SetPiecePlayerTarget>,
  excludedPlayerIds: number[] = [],
): Map<number, SetPiecePlayerTarget> {
  const targets = getAttackingIntentTargets(intentions);
  priorityTargets?.forEach((target, playerId) => targets.set(playerId, target));
  excludedPlayerIds.forEach((playerId) => targets.delete(playerId));
  return targets;
}

function getCarrierActionTargets(
  decision: AttackingDecision,
  actor: InternalLineupPlayer,
): Map<number, SetPiecePlayerTarget> | undefined {
  if (decision.selected.kind !== "carry_ball" && decision.selected.kind !== "dribble") {
    return undefined;
  }
  return new Map([
    [
      actor.userPlayerId,
      {
        target: decision.selected.target,
        intent: "run" as PlayerMoveIntent,
        aiState: "DRIBBLE" as PlayerAIState,
      },
    ],
  ]);
}

function applyControlledPassError(input: {
  target: TrajectoryPoint;
  decision: AttackingDecision;
  nextTick: number;
  playerId: number;
}): TrajectoryPoint {
  const error = input.decision.selected.executionError;
  const passDistance = input.decision.selected.pass?.distance ?? 14;
  const random = createDeterministicSkillRandom(input.nextTick + 131, input.playerId);
  const missRadius = error * (1.1 + Math.min(3.2, passDistance * 0.065));
  const angle = random() * Math.PI * 2;
  const magnitude = missRadius * (0.3 + random() * 0.7);
  return {
    x: clamp(input.target.x + Math.cos(angle) * magnitude, 3, 97),
    y: clamp(input.target.y + Math.sin(angle) * magnitude, 3, 97),
  };
}

function serializeAttackingDecision(decision: AttackingDecision) {
  return {
    kind: decision.selected.kind,
    passStyle: decision.selected.passStyle ?? null,
    shotStyle: decision.selected.shotStyle ?? null,
    receiverId: decision.selected.receiverId ?? null,
    target: decision.selected.target,
    utility: Number(decision.selected.finalScore.toFixed(3)),
    executionError: Number(decision.selected.executionError.toFixed(3)),
    pressure: Number(decision.situation.pressure.toFixed(3)),
    scoreLog: {
      ...decision.scoreLog,
      carryBall:
        decision.scoreLog.carryBall == null ? null : Number(decision.scoreLog.carryBall.toFixed(3)),
      dribble:
        decision.scoreLog.dribble == null ? null : Number(decision.scoreLog.dribble.toFixed(3)),
      pass: decision.scoreLog.pass == null ? null : Number(decision.scoreLog.pass.toFixed(3)),
      shoot: decision.scoreLog.shoot == null ? null : Number(decision.scoreLog.shoot.toFixed(3)),
      hold: decision.scoreLog.hold == null ? null : Number(decision.scoreLog.hold.toFixed(3)),
    },
    actionMemory: decision.nextActionMemory,
    runTiming: decision.runTiming,
    attackingStructure: decision.attackingStructure,
    debugLog: decision.debugLog,
    alternatives: decision.options.slice(0, 5).map((option) => ({
      kind: option.kind,
      passStyle: option.passStyle ?? null,
      shotStyle: option.shotStyle ?? null,
      receiverId: option.receiverId ?? null,
      utility: Number(option.finalScore.toFixed(3)),
    })),
    intentions: decision.intentions,
  };
}

function resolveDebugPossessionTempoAction(input: {
  previousTicks: ReadonlyArray<MatchHistoryFrame>;
  latestEvent: EMatchEvent | null;
  actor: InternalLineupPlayer;
  attacking: InternalLineupPlayer[];
  defending: InternalLineupPlayer[];
  previousPositionState: PositionState;
  ball: TrajectoryPoint;
  nextTick: number;
  possession: Side;
  forceCombinationPass?: boolean;
}): {
  kind: PossessionTempoKind;
  label: string;
  ballTarget: TrajectoryPoint;
  pressDefender: InternalLineupPlayer | null;
} {
  const teamTicks = countConsecutivePossessionTicks(input.previousTicks, input.possession);
  const ownerTicks = countConsecutiveOwnerTicks(input.previousTicks, input.actor.userPlayerId);
  const restartPass =
    input.latestEvent === EMatchEvent.FIRST_HALF_START ||
    input.latestEvent === EMatchEvent.SECOND_HALF_START;
  const latestWasPass = input.latestEvent === EMatchEvent.PASS;
  const pressure = evaluateBallPressure({
    actor: input.actor,
    defending: input.defending,
    ball: input.ball,
    possession: input.possession,
    previousPositionState: input.previousPositionState,
  });
  const forwardSpace = evaluateForwardCarrySpace({
    actor: input.actor,
    defending: input.defending,
    ball: input.ball,
    possession: input.possession,
    previousPositionState: input.previousPositionState,
  });
  const goalDistance = distanceToAttackingGoal(input.possession, input.ball);
  const role = normalizeRole(input.actor.role);
  const combinationWindow = evaluateAttackingCombinationWindow({
    actor: input.actor,
    attacking: input.attacking,
    defending: input.defending,
    ball: input.ball,
    possession: input.possession,
    previousPositionState: input.previousPositionState,
  });
  const passBias = getClampedPlayerAiTendency(input.actor, "passBias", 1, 0.45, 1.4);
  const dribbleBias = getClampedPlayerAiTendency(input.actor, "dribbleBias", 1, 0.65, 1.75);
  const flairBias = getClampedPlayerAiTendency(input.actor, "flairBias", 0, 0, 1);
  const riskTaking = getClampedPlayerAiTendency(input.actor, "riskTaking", 0.5, 0, 1);
  if (role === "GK") {
    return {
      kind: "pass",
      label: "thu mon phat bong nhanh",
      ballTarget: input.ball,
      pressDefender: null,
    };
  }

  const releaseRoll =
    ((input.nextTick * 19 + input.actor.userPlayerId * 11 + teamTicks * 7) % 100) / 100;
  const hasChargedShootSkill = Boolean(getChargedSkill(input.actor, "shoot"));
  const inShotZone = goalDistance <= getRoleMaxShotDistance(role, hasChargedShootSkill) + 1.5;
  const preferredFinishingDistance =
    (role === "ST" ? 13.5 : role === "W" ? 15 : 14.5) + (hasChargedShootSkill ? 2.5 : 0);
  const openGoalApproach =
    !restartPass &&
    goalDistance > preferredFinishingDistance + 1.5 &&
    forwardSpace >= 0.46 &&
    pressure.frontDistance >= 6 &&
    pressure.frontNearbyCount <= 1;
  const counterAttackWindow = teamTicks <= Math.max(5, Math.round(4 * TICKS_PER_SECOND));
  const openForwardLane = forwardSpace >= 0.62 && pressure.frontDistance >= 9;
  const openCarryWindowTicks = Math.max(3, Math.round(1.45 * TICKS_PER_SECOND));
  const shouldKeepDrivingIntoSpace =
    openForwardLane &&
    ownerTicks < openCarryWindowTicks &&
    goalDistance > preferredFinishingDistance + 4;
  const chasedFromBehind = pressure.rearDistance <= 7 && pressure.frontDistance >= 8;
  const counterAttackCarry =
    !restartPass &&
    ownerTicks >= 1 &&
    pressure.frontNearbyCount <= 1 &&
    ((!inShotZone && openForwardLane) ||
      openGoalApproach ||
      (counterAttackWindow && forwardSpace >= 0.48 && pressure.frontDistance >= 7.5));
  const dribbleTrait = getDribbleTrait(input.actor);
  const hasTakeOnSkill =
    input.actor.raw.skills.includes(EPlayerSkill.DRIBBLE_MAGIC) ||
    input.actor.raw.skills.includes(EPlayerSkill.LIGHTNING_DRIBBLE);
  const takeOnRoleBonus = role === "W" || role === "ST" ? 0.13 : role === "CM" ? 0.08 : 0;
  const pressureTakeOnWindow = pressure.distance >= 1.4 && pressure.distance <= 7.2;
  const takeOnBias = clamp(
    (dribbleTrait - 0.72) * 0.42 +
      (hasTakeOnSkill ? 0.16 : 0) +
      takeOnRoleBonus +
      (dribbleBias - 1) * 0.2 +
      flairBias * 0.12 +
      (riskTaking - 0.5) * 0.08,
    0,
    0.56,
  );
  const mustSettle =
    !restartPass &&
    (teamTicks < MIN_TEAM_POSSESSION_TICKS ||
      (latestWasPass && ownerTicks < MIN_OWNER_POSSESSION_TICKS && pressure.distance > 4.5));
  const passScore = clamp(
    (pressure.score * (inShotZone ? 0.24 : 0.42) +
      clamp((ownerTicks - 1) / PASS_CADENCE_TICKS, 0, 0.32) +
      clamp((goalDistance - 18) / 42, 0, inShotZone ? 0.06 : 0.18) +
      (role === "CB" || role === "FB" ? 0.08 : 0) +
      releaseRoll * (inShotZone ? 0.06 : 0.14) -
      (inShotZone ? 0.18 : 0) -
      (counterAttackCarry ? 0.28 : 0) -
      (openGoalApproach ? 0.34 : 0) -
      (chasedFromBehind ? 0.14 : 0) -
      takeOnBias) *
      passBias -
      (dribbleBias - 1) * 0.08 -
      flairBias * 0.05,
    0,
    1,
  );
  const carryScore = clamp(
    (forwardSpace * 0.5 +
      clamp((pressure.distance - 5) / 18, 0, 0.26) +
      dribbleTrait * 0.18 +
      (pressureTakeOnWindow ? 0.12 + takeOnBias : 0) +
      (role === "W" || role === "ST" ? 0.12 : role === "CM" ? 0.08 : 0) +
      (counterAttackCarry ? 0.28 : 0) +
      (openGoalApproach ? 0.36 : 0) +
      (chasedFromBehind ? 0.16 : 0) +
      (latestWasPass ? 0.08 : 0)) *
      dribbleBias +
      flairBias * 0.07 +
      (riskTaking - 0.5) * 0.06,
    0,
    1,
  );
  const forceTakeOn =
    !restartPass &&
    pressureTakeOnWindow &&
    forwardSpace >= 0.2 &&
    ownerTicks >= 1 &&
    (hasTakeOnSkill || dribbleTrait >= 0.82 || dribbleBias >= 1.25) &&
    (role === "W" || role === "ST" || role === "CM");
  const pressureReleaseDistance = passBias < 0.8 && dribbleBias > 1.2 ? 2.8 : 3.8;
  const passReleaseMargin = 0.12 + clamp((dribbleBias - 1) * 0.08, 0, 0.08);
  const tightPassReleaseMargin = 0.2 + clamp((dribbleBias - 1) * 0.1, 0, 0.12);
  const combinationRoll =
    ((input.nextTick * 29 +
      input.actor.userPlayerId * 13 +
      Math.round(input.ball.x * 5) +
      ownerTicks * 7) %
      100) /
    100;
  const shouldCombineInAttack =
    combinationWindow.score >= 0.54 &&
    ownerTicks >= MIN_OWNER_POSSESSION_TICKS &&
    !shouldKeepDrivingIntoSpace &&
    (pressure.frontDistance <= 8.5 ||
      ownerTicks >= Math.max(4, Math.round(1.75 * TICKS_PER_SECOND)) ||
      combinationRoll <= combinationWindow.score * 0.72);
  const shouldRelease =
    restartPass ||
    Boolean(input.forceCombinationPass) ||
    shouldCombineInAttack ||
    (!mustSettle &&
      !forceTakeOn &&
      !counterAttackCarry &&
      !openGoalApproach &&
      (pressure.frontDistance <= pressureReleaseDistance ||
        (ownerTicks >= PASS_CADENCE_TICKS && !openForwardLane) ||
        (!inShotZone && goalDistance <= 22 && pressure.frontDistance <= 7) ||
        (!inShotZone && passScore > carryScore + passReleaseMargin) ||
        (inShotZone &&
          pressure.frontDistance <= 2.8 &&
          passScore > carryScore + tightPassReleaseMargin)));

  if (shouldRelease) {
    return {
      kind: "pass",
      label: input.forceCombinationPass
        ? "tiep tuc pha phoi hop nhanh"
        : shouldCombineInAttack
          ? combinationWindow.hasTriangle
            ? "mo pha phoi hop tam giac"
            : "bat tuong voi dong doi phia tren"
          : pressure.frontDistance <= 3.8
            ? "xa ap luc phia truoc bang duong chuyen"
            : "tim duong chuyen",
      ballTarget: input.ball,
      pressDefender: null,
    };
  }

  const pressDefender =
    findNearestPlayer(
      input.defending,
      input.ball,
      (player) => player.role !== "GK",
      input.previousPositionState,
    ) ??
    input.defending[0] ??
    null;
  const roll = (input.nextTick + input.actor.userPlayerId + teamTicks + ownerTicks) % 4;

  if (openGoalApproach) {
    return {
      kind: "carry",
      label: "dan bong vao khoang trong de tien gan khung thanh",
      ballTarget: carryBallTarget({
        actor: input.actor,
        defending: input.defending,
        previousPositionState: input.previousPositionState,
        ball: input.ball,
        possession: input.possession,
        nextTick: input.nextTick,
      }),
      pressDefender,
    };
  }

  if (forceTakeOn || counterAttackCarry) {
    return {
      kind: "carry",
      label: counterAttackCarry
        ? chasedFromBehind
          ? "thoat nguoi bam duoi va tang toc phan cong"
          : "day bong vao khoang trong phia truoc"
        : pressure.distance <= 3.2
          ? "doi mat pressing va qua nguoi"
          : "keo bong tan cong 1v1",
      ballTarget: carryBallTarget({
        actor: input.actor,
        defending: input.defending,
        previousPositionState: input.previousPositionState,
        ball: input.ball,
        possession: input.possession,
        nextTick: input.nextTick,
      }),
      pressDefender,
    };
  }

  if (pressure.distance < 6 && forwardSpace < 0.42 && !forceTakeOn) {
    return {
      kind: "reposition",
      label: "che bong doi goc thoat pressing",
      ballTarget: repositionBallTarget({
        actor: input.actor,
        ball: input.ball,
        possession: input.possession,
        nextTick: input.nextTick,
      }),
      pressDefender,
    };
  }

  if (forwardSpace >= 0.36 || roll <= 1) {
    return {
      kind: "carry",
      label: forwardSpace >= 0.58 ? "tang toc dan bong len" : "keo bong giu nhip",
      ballTarget: carryBallTarget({
        actor: input.actor,
        defending: input.defending,
        previousPositionState: input.previousPositionState,
        ball: input.ball,
        possession: input.possession,
        nextTick: input.nextTick,
      }),
      pressDefender,
    };
  }

  if (roll === 2) {
    return {
      kind: "hold",
      label: "giu bong cho doi hinh len",
      ballTarget: settleBallNearOwner(input.actor, input.ball, 0.18),
      pressDefender,
    };
  }

  return {
    kind: "reposition",
    label: "doi nhip va tim goc chuyen",
    ballTarget: repositionBallTarget({
      actor: input.actor,
      ball: input.ball,
      possession: input.possession,
      nextTick: input.nextTick,
    }),
    pressDefender,
  };
}

function evaluateAttackingCombinationWindow(input: {
  actor: InternalLineupPlayer;
  attacking: InternalLineupPlayer[];
  defending: InternalLineupPlayer[];
  ball: TrajectoryPoint;
  possession: Side;
  previousPositionState: PositionState;
}) {
  const actorRole = normalizeRole(input.actor.role);
  const finalThird = isFinalThird(input.possession, input.ball.y);
  const attackProgress = getAttackingProgress(input.possession, input.ball);
  if (attackProgress < 54 || (actorRole !== "ST" && actorRole !== "W" && actorRole !== "CM")) {
    return { score: 0, hasTriangle: false };
  }

  const direction = attackDirection(input.possession);
  const candidates = input.attacking
    .filter((player) => {
      if (player.userPlayerId === input.actor.userPlayerId) return false;
      const role = normalizeRole(player.role);
      return role === "ST" || role === "W" || role === "CM";
    })
    .map((player) => {
      const role = normalizeRole(player.role);
      const position = getPlayerPosition(input.previousPositionState, player);
      const passDistance = distance(input.ball, position);
      const forwardProgress = (position.y - input.ball.y) * direction;
      const lane = evaluatePassLane({
        from: input.ball,
        to: position,
        defending: input.defending,
        previousPositionState: input.previousPositionState,
      });
      const offside = evaluateOffside({
        receiver: player,
        receiverPosition: position,
        ball: input.ball,
        defending: input.defending,
        possession: input.possession,
        previousPositionState: input.previousPositionState,
      });
      const frontPair =
        (actorRole === "ST" || actorRole === "W") && (role === "ST" || role === "W");
      const distanceFit = clamp(1 - Math.abs(passDistance - 12) / 16, 0, 1);
      const forwardFit = clamp((forwardProgress + 8) / 18, 0, 1);

      return {
        player,
        position,
        passDistance,
        offside,
        score: offside.isOffside
          ? 0
          : clamp(
              lane.score * 0.32 +
                distanceFit * 0.28 +
                forwardFit * 0.14 +
                (frontPair ? 0.2 : 0.08) +
                (finalThird ? 0.12 : 0),
              0,
              1,
            ),
      };
    })
    .filter((item) => item.passDistance >= 4.5 && item.passDistance <= 27)
    .sort((left, right) => right.score - left.score);
  const wallOption = candidates[0] ?? null;
  if (!wallOption) {
    return { score: 0, hasTriangle: false };
  }

  const thirdRunner = candidates.find((item) => {
    if (item.player.userPlayerId === wallOption.player.userPlayerId) return false;
    const wallToThird = distance(wallOption.position, item.position);
    const triangleArea = Math.abs(
      (wallOption.position.x - input.ball.x) * (item.position.y - input.ball.y) -
        (wallOption.position.y - input.ball.y) * (item.position.x - input.ball.x),
    );
    return wallToThird >= 7 && wallToThird <= 29 && triangleArea >= 22 && !item.offside.isOffside;
  });

  return {
    score: clamp(wallOption.score + (thirdRunner ? 0.16 : 0), 0, 1),
    hasTriangle: Boolean(thirdRunner),
  };
}

function getActiveMatchCombination(
  latestTick: MatchSnapshot,
  actor: InternalLineupPlayer,
  nextTick: number,
): MatchCombination | null {
  const combination = latestTick.highlight?.combination;
  if (
    !combination ||
    combination.step !== 1 ||
    combination.wallPlayerId !== actor.userPlayerId ||
    combination.expiresAtTick < nextTick
  ) {
    return null;
  }

  return combination;
}

function getCombinationReceiverPriority(combination: MatchCombination): number[] {
  const priority =
    combination.kind === "triangle"
      ? [combination.thirdRunnerPlayerId, combination.initiatorPlayerId]
      : [combination.initiatorPlayerId, combination.thirdRunnerPlayerId];

  return priority.filter(
    (playerId): playerId is number => playerId != null && playerId !== combination.wallPlayerId,
  );
}

function getCombinationRunTargets(input: {
  attacking: InternalLineupPlayer[];
  defending: InternalLineupPlayer[];
  possession: Side;
  actor: InternalLineupPlayer;
  receiver: InternalLineupPlayer;
  combination: MatchCombination;
  positionState: PositionState;
}) {
  const targets = new Map<number, SetPiecePlayerTarget>();
  const direction = attackDirection(input.possession);
  const actorPosition = getPlayerPosition(input.positionState, input.actor);
  const receiverPosition = getPlayerPosition(input.positionState, input.receiver);
  const offsideLine = getOffsideLine(
    input.possession,
    input.defending,
    actorPosition,
    input.positionState,
  );
  const runnerIds = [
    input.combination.initiatorPlayerId,
    input.combination.thirdRunnerPlayerId,
    input.combination.wallPlayerId,
  ].filter(
    (playerId): playerId is number => playerId != null && playerId !== input.receiver.userPlayerId,
  );

  runnerIds.forEach((playerId, index) => {
    const player = input.attacking.find((item) => item.userPlayerId === playerId);
    if (!player) return;
    const current = getPlayerPosition(input.positionState, player);
    const sideFromReceiver =
      Math.abs(current.x - receiverPosition.x) >= 2
        ? Math.sign(current.x - receiverPosition.x)
        : index % 2 === 0
          ? -1
          : 1;
    const isThirdRunner = playerId === input.combination.thirdRunnerPlayerId;
    const isInitiator = playerId === input.combination.initiatorPlayerId;
    const rawY =
      current.y +
      direction * (isThirdRunner ? 13 : isInitiator ? 11 : input.combination.step === 2 ? 9 : 7);
    const onsideY =
      direction < 0
        ? Math.max(rawY, offsideLine.effectiveOffsideLineY + 1.25)
        : Math.min(rawY, offsideLine.effectiveOffsideLineY - 1.25);
    const target = {
      x: clamp(
        lerp(current.x, receiverPosition.x + sideFromReceiver * (isThirdRunner ? 13 : 9), 0.72),
        9,
        91,
      ),
      y: clamp(onsideY, 6, 94),
    };

    targets.set(playerId, {
      target,
      intent: "attack_space",
      aiState: isThirdRunner
        ? "THIRD_MAN_RUN"
        : isInitiator
          ? "ATTACK_SPACE_BEHIND"
          : "DIAGONAL_RUN",
    });
  });

  return targets;
}

function countConsecutivePossessionTicks(
  previousTicks: ReadonlyArray<MatchHistoryFrame>,
  possession: Side,
) {
  let count = 0;
  for (let index = previousTicks.length - 1; index >= 0; index -= 1) {
    if ((previousTicks[index]?.possession ?? possession) !== possession) break;
    count += 1;
  }
  return count;
}

function countConsecutiveOwnerTicks(
  previousTicks: ReadonlyArray<MatchHistoryFrame>,
  ownerId: number,
) {
  let count = 0;
  for (let index = previousTicks.length - 1; index >= 0; index -= 1) {
    if (Number(previousTicks[index]?.ball?.ownerPlayerId) !== ownerId) break;
    count += 1;
  }
  return count;
}

function settleBallNearOwner(
  actor: InternalLineupPlayer,
  ball: TrajectoryPoint,
  ownerPull: number,
): TrajectoryPoint {
  return {
    x: clamp(lerp(ball.x, actor.anchors.x, ownerPull), 5, 95),
    y: clamp(lerp(ball.y, actor.anchors.y, ownerPull), 5, 95),
  };
}

function getActionIntentVariant(
  tick: number,
  playerId: number,
  variants: number,
  holdSeconds: number,
) {
  const ticksPerIntent = Math.max(1, Math.round(holdSeconds * TICKS_PER_SECOND));
  const stagger = Math.abs(playerId * 11) % ticksPerIntent;
  const intentEpoch = Math.floor((Math.max(0, tick) + stagger) / ticksPerIntent);
  return Math.abs(intentEpoch + playerId * 13) % Math.max(1, variants);
}

function carryBallTarget(input: {
  actor: InternalLineupPlayer;
  defending: InternalLineupPlayer[];
  previousPositionState: PositionState;
  ball: TrajectoryPoint;
  possession: Side;
  nextTick: number;
}): TrajectoryPoint {
  const direction = attackDirection(input.possession);
  const role = normalizeRole(input.actor.role);
  const wideLaneX = getWideLaneX(input.actor);
  const halfSpaceX = wideLaneX < 50 ? 30 : 70;
  const nearTouchline = input.ball.x <= 12 || input.ball.x >= 88;
  const finalThird = isFinalThird(input.possession, input.ball.y);
  const openLane = evaluateForwardCarryLane({
    actor: input.actor,
    defending: input.defending,
    ball: input.ball,
    possession: input.possession,
    previousPositionState: input.previousPositionState,
  });
  const wobble =
    (getActionIntentVariant(input.nextTick, input.actor.userPlayerId, 5, 1.2) - 2) * 0.5;

  if (openLane.score >= 0.58) {
    return moveToward(
      input.ball,
      {
        x: clamp(openLane.target.x + wobble * 0.35, 6, 94),
        y: openLane.target.y,
      },
      PLAYER_SPEED_UNITS_PER_TICK.run * (openLane.score >= 0.78 ? 1.12 : 1),
    );
  }

  if (role === "FB" || role === "W") {
    const variant = getActionIntentVariant(input.nextTick, input.actor.userPlayerId, 4, 1.6);
    const touchlineOverrun =
      nearTouchline &&
      getActionIntentVariant(input.nextTick, input.actor.userPlayerId, 7, 2.2) === 0;
    const shouldCutInside = nearTouchline || role === "W" || variant <= 1;
    const desiredX = shouldCutInside
      ? touchlineOverrun
        ? input.ball.x < 50
          ? -2.5
          : 102.5
        : lerp(input.ball.x, halfSpaceX, finalThird ? 0.55 : 0.72)
      : lerp(input.ball.x, wideLaneX, 0.2);
    const desired = {
      x: clamp(desiredX + wobble, touchlineOverrun ? -4 : 7, touchlineOverrun ? 104 : 93),
      y: clamp(input.ball.y + direction * (finalThird ? 4.5 : 7), 6, 94),
    };

    return touchlineOverrun
      ? moveTowardLoose(input.ball, desired, PLAYER_SPEED_UNITS_PER_TICK.run * 1.2)
      : moveToward(input.ball, desired, PLAYER_SPEED_UNITS_PER_TICK.run);
  }

  const desired = {
    x: clamp(input.ball.x + clamp((50 - input.ball.x) * 0.08, -2.5, 2.5) + wobble, 6, 94),
    y: clamp(input.ball.y + direction * 7, 6, 94),
  };

  return moveToward(input.ball, desired, PLAYER_SPEED_UNITS_PER_TICK.run);
}

function repositionBallTarget(input: {
  actor: InternalLineupPlayer;
  ball: TrajectoryPoint;
  possession: Side;
  nextTick: number;
}): TrajectoryPoint {
  const direction = attackDirection(input.possession);
  const sideStep =
    getActionIntentVariant(input.nextTick, input.actor.userPlayerId, 2, 1.4) === 0 ? -3 : 3;
  const desired = {
    x: clamp(lerp(input.ball.x, input.actor.anchors.x, 0.24) + sideStep, 7, 93),
    y: clamp(lerp(input.ball.y, input.actor.anchors.y + direction * 4, 0.2), 7, 93),
  };

  return moveToward(input.ball, desired, PLAYER_SPEED_UNITS_PER_TICK.support);
}

function getAttackingProgress(possession: Side, ball: TrajectoryPoint) {
  return clamp(possession === "home" ? 100 - ball.y : ball.y, 0, 100);
}

function resolvePassingPhase(input: {
  possession: Side;
  ball: TrajectoryPoint;
  preferProgressive: boolean;
  carrierPressure: ReturnType<typeof evaluateBallPressure>;
}): PassingPhase {
  const progress = getAttackingProgress(input.possession, input.ball);

  if (input.carrierPressure.frontDistance <= 4.2 || input.carrierPressure.score >= 0.72) {
    return "pressure_escape";
  }
  if (
    input.preferProgressive &&
    progress >= 34 &&
    progress <= 76 &&
    input.carrierPressure.frontDistance >= 6
  ) {
    return "transition";
  }
  if (progress < 58) return "build_up";
  if (progress < 73) return "combination";
  return "chance_creation";
}

function evaluatePassDistanceSuitability(
  passDistance: number,
  phase: PassingPhase,
  passStyle: PassStyle,
) {
  if (passStyle === "one_two") {
    return clamp(1 - Math.abs(passDistance - 11) / 14, 0, 1);
  }

  const idealDistance =
    phase === "pressure_escape"
      ? 9
      : phase === "build_up"
        ? 14
        : phase === "combination"
          ? 16
          : phase === "transition"
            ? 22
            : 18;
  const tolerance = phase === "transition" ? 24 : phase === "chance_creation" ? 20 : 18;

  return clamp(1 - Math.abs(passDistance - idealDistance) / tolerance, 0, 1);
}

function evaluatePassCompletionProbability(input: {
  actor: InternalLineupPlayer;
  passDistance: number;
  passStyle: PassStyle;
  targetIntent: PassTargetIntent;
  laneScore: number;
  availability: number;
  receiverPressure: number;
}) {
  const isLongPass =
    input.passStyle === "lob" ||
    input.passStyle === "long" ||
    input.passStyle === "switch" ||
    input.passStyle === "cross" ||
    input.passDistance >= 27;
  const technique = isLongPass
    ? input.actor.raw.stats.longPass * 0.44 +
      input.actor.raw.stats.pass * 0.31 +
      input.actor.raw.stats.vision * 0.25
    : input.actor.raw.stats.pass * 0.58 +
      input.actor.raw.stats.vision * 0.27 +
      input.actor.raw.stats.longPass * 0.15;
  const distancePenalty =
    clamp((input.passDistance - 18) / 52, 0, 0.4) *
    (input.passStyle === "lob" ||
    input.passStyle === "long" ||
    input.passStyle === "switch" ||
    input.passStyle === "cross"
      ? 0.72
      : 1);
  const stylePenalty =
    input.targetIntent === "through"
      ? 0.08
      : input.passStyle === "one_two"
        ? -0.04
        : input.passStyle === "short" || input.passStyle === "one_touch"
          ? -0.02
          : input.passStyle === "cross" || input.passStyle === "cut_back"
            ? 0.05
            : 0.03;
  const difficultDeliveryPenalty =
    input.passStyle === "cross"
      ? 0.025 +
        getDifficultPassDistancePenalty(input.passStyle, input.passDistance) +
        input.receiverPressure * 0.055 +
        (1 - input.laneScore) * 0.04
      : input.passStyle === "long" || input.passStyle === "switch" || input.passStyle === "lob"
        ? getDifficultPassDistancePenalty(input.passStyle, input.passDistance)
        : 0;

  return clamp(
    0.3 +
      (technique / 100) * 0.38 +
      input.laneScore * 0.22 +
      input.availability * 0.12 -
      input.receiverPressure * 0.14 -
      distancePenalty -
      stylePenalty -
      difficultDeliveryPenalty,
    0.05,
    0.98,
  );
}

function resolveDebugPassingAction(input: {
  lineup: InternalLineupPlayer[];
  defending: InternalLineupPlayer[];
  actor: InternalLineupPlayer;
  previousPositionState: PositionState;
  ball: TrajectoryPoint;
  tick: number;
  nextTick: number;
  possession: Side;
  preferProgressive: boolean;
  preferredReceiverIds?: number[];
  forcedPassStyle?: PassStyle;
  forcedSelection?: {
    receiverId: number;
    passStyle: AttackingPassStyle;
    target: TrajectoryPoint;
    estimatedCompletion: number;
    runTiming?: AttackingRunDecision;
  };
}) {
  const candidates = input.lineup.filter(
    (player) => player.userPlayerId !== input.actor.userPlayerId && player.role !== "GK",
  );

  if (!candidates.length) {
    return {
      receiver: input.actor,
      ballTarget: moveToward(input.ball, input.actor.anchors, PASS_SPEED_UNITS_PER_TICK),
      pressDefender: input.defending[0],
      passStyle: "short" as PassStyle,
      targetIntent: "feet" as PassTargetIntent,
      skill: null,
      skillLabel: null,
      interception: null,
    };
  }

  addSkillCharge(input.actor, EPlayerSkill.EAGLE_EYE, 18);
  const buildUpSkill = getChargedSkill(input.actor, "build_up");
  const carrierPressure = evaluateBallPressure({
    actor: input.actor,
    defending: input.defending,
    ball: input.ball,
    possession: input.possession,
    previousPositionState: input.previousPositionState,
  });
  const passingPhase = resolvePassingPhase({
    possession: input.possession,
    ball: input.ball,
    preferProgressive: input.preferProgressive,
    carrierPressure,
  });

  const ranked = candidates
    .map((player) => {
      const previous =
        input.previousPositionState.players.get(player.userPlayerId) ?? player.anchors;
      const passTarget = getDebugPassTarget({
        receiver: player,
        receiverPreviousPosition: previous,
        ball: input.ball,
        tick: input.tick,
        possession: input.possession,
        preferProgressive: input.preferProgressive,
        defending: input.defending,
        previousPositionState: input.previousPositionState,
      });
      const ballTarget = passTarget.target;
      const lane = evaluatePassLane({
        from: input.ball,
        to: ballTarget,
        defending: input.defending,
        previousPositionState: input.previousPositionState,
      });
      const availability = evaluateTeammateAvailability({
        receiver: player,
        target: ballTarget,
        defending: input.defending,
        previousPositionState: input.previousPositionState,
      });
      const tacticalAdvantage = evaluateTacticalAdvantage({
        receiver: player,
        from: input.ball,
        to: ballTarget,
        possession: input.possession,
      });
      const pressureProfile = evaluateReceiverPressureProfile({
        receiver: player,
        receiverPosition: previous,
        target: ballTarget,
        defending: input.defending,
        previousPositionState: input.previousPositionState,
      });
      const chanceCreation = evaluatePassChanceCreation({
        actor: input.actor,
        receiver: player,
        receiverPosition: previous,
        from: input.ball,
        to: ballTarget,
        possession: input.possession,
        defending: input.defending,
        previousPositionState: input.previousPositionState,
      });
      const supportGeometry = evaluateSupportGeometry({
        actor: input.actor,
        receiver: player,
        receiverPosition: previous,
        from: input.ball,
        to: ballTarget,
        possession: input.possession,
      });
      const combinationValue = evaluateCombinationPattern({
        actor: input.actor,
        receiver: player,
        receiverPosition: previous,
        from: input.ball,
        to: ballTarget,
        possession: input.possession,
      });
      const oneTwoValue = evaluateOneTwoPattern({
        actor: input.actor,
        receiver: player,
        receiverPosition: previous,
        from: input.ball,
        to: ballTarget,
        possession: input.possession,
        defending: input.defending,
        previousPositionState: input.previousPositionState,
      });
      const trianglePattern = evaluateTrianglePattern({
        lineup: input.lineup,
        actor: input.actor,
        receiver: player,
        actorPosition: input.ball,
        receiverPosition: previous,
        possession: input.possession,
        defending: input.defending,
        previousPositionState: input.previousPositionState,
      });
      const preferredReceiverIndex =
        input.preferredReceiverIds?.findIndex((playerId) => playerId === player.userPlayerId) ?? -1;
      const passStyle =
        preferredReceiverIndex >= 0 && input.forcedPassStyle
          ? input.forcedPassStyle
          : resolvePassStyle({
              actor: input.actor,
              receiver: player,
              receiverPosition: previous,
              from: input.ball,
              to: ballTarget,
              possession: input.possession,
              laneScore: lane.score,
              oneTwoValue,
              targetIntent: passTarget.intent,
              defending: input.defending,
              previousPositionState: input.previousPositionState,
            });
      const offside = evaluateOffside({
        receiver: player,
        receiverPosition: previous,
        ball: input.ball,
        defending: input.defending,
        possession: input.possession,
        previousPositionState: input.previousPositionState,
      });
      const receiverPositionAtPass = projectReceiverPositionAtPass(
        previous,
        passTarget.intent,
        ballTarget,
      );
      const passReleaseTimeSeconds = getPassReleaseProjectionSeconds(previous, passTarget.intent);
      const passerPosition =
        input.previousPositionState.players.get(input.actor.userPlayerId) ?? input.actor.anchors;
      const offsideSnapshot = captureOffsideSnapshot({
        passer: input.actor,
        receiver: player,
        receiverPosition: receiverPositionAtPass,
        passStartTick: input.nextTick,
        ball: input.ball,
        defending: input.defending,
        possession: input.possession,
        previousPositionState: input.previousPositionState,
        passReleaseTimeSeconds,
        predictedBallPosition: projectBallPositionAtPass(
          input.ball,
          passerPosition,
          passReleaseTimeSeconds,
        ),
      });
      const throughRunScore = evaluateThroughRun({
        receiver: player,
        receiverPosition: previous,
        ball: input.ball,
        target: ballTarget,
        possession: input.possession,
        defending: input.defending,
        previousPositionState: input.previousPositionState,
      });
      const role = normalizeRole(player.role);
      const offBallRunBias = getClampedPlayerAiTendency(player, "offBallRunBias", 1, 0.6, 2);
      const infiltrationBias = getClampedPlayerAiTendency(player, "boxInfiltrationBias", 0, 0, 1);
      const infiltratingReceiverBonus = clamp(
        (offBallRunBias - 1) * 0.18 + infiltrationBias * 0.22,
        0,
        0.38,
      );
      const forwardProgress = (ballTarget.y - input.ball.y) * attackDirection(input.possession);
      const passDistance = distance(input.ball, ballTarget);
      const distanceSuitability = evaluatePassDistanceSuitability(
        passDistance,
        passingPhase,
        passStyle,
      );
      const completionProbability = evaluatePassCompletionProbability({
        actor: input.actor,
        passDistance,
        passStyle,
        targetIntent: passTarget.intent,
        laneScore: lane.score,
        availability,
        receiverPressure: pressureProfile.pressureScore,
      });
      const localSupportValue = clamp(1 - Math.max(0, passDistance - 8) / 22, 0, 1);
      const lineBreakValue = clamp(forwardProgress / 25, 0, 1);
      const impactValue = clamp(
        chanceCreation * 0.48 + tacticalAdvantage * 0.3 + lineBreakValue * 0.22,
        0,
        1,
      );
      const roleFit =
        passingPhase === "build_up" || passingPhase === "pressure_escape"
          ? role === "CM" || role === "DM"
            ? 0.16
            : role === "FB" || role === "CB"
              ? 0.1
              : role === "W"
                ? 0.04
                : 0
          : role === "ST"
            ? 0.12
            : role === "W"
              ? 0.1
              : role === "CM"
                ? 0.08
                : 0.03;
      const styleWeight =
        passStyle === "switch"
          ? 0.04
          : passStyle === "lob"
            ? 0.06
            : passStyle === "through"
              ? 0.1 + throughRunScore * 0.14
              : passStyle === "one_two"
                ? 0.32 + oneTwoValue * 0.32
                : 0;
      const offsidePenalty = offside.isOffside ? 2.2 : offside.warning ? 0.24 : 0;
      const legalRunBonus =
        !offside.isOffside && (passStyle === "through" || passStyle === "lob")
          ? throughRunScore * 0.12
          : 0;
      const pressurePenalty =
        pressureProfile.nearbyCount >= 3
          ? 0.38
          : pressureProfile.nearestDistance <= 3.2
            ? 0.22
            : pressureProfile.nearestDistance <= 5
              ? 0.1
              : 0;
      const pressureEscapeBonus =
        pressureProfile.nearestDistance <= 5 && (passStyle === "one_two" || passStyle === "short")
          ? oneTwoValue * 0.16 + supportGeometry * 0.06
          : 0;
      const trapBreakBonus =
        passStyle === "through" && !offside.isOffside && offside.warning
          ? throughRunScore * 0.24
          : 0;
      const progressiveTransitionBonus =
        passingPhase === "transition" ? clamp((forwardProgress + 2) / 24, 0, 1) * 0.3 : 0;
      const backwardPassPenalty =
        forwardProgress < -2
          ? input.preferProgressive
            ? carrierPressure.frontDistance <= 4
              ? 0.12
              : 0.46
            : carrierPressure.frontDistance <= 4
              ? 0.04
              : 0.16
          : 0;
      const longDistance = clamp((passDistance - 24) / 22, 0, 1);
      const longPassIsJustified =
        impactValue >= 0.62 && completionProbability >= 0.62 && lane.score >= 0.5;
      const longPassPenalty = longPassIsJustified
        ? longDistance * 0.08
        : longDistance *
          (passingPhase === "build_up" || passingPhase === "pressure_escape" ? 0.72 : 0.48);
      const excessiveDistancePenalty = clamp((passDistance - 40) / 16, 0, 1) * 0.6;
      const phaseBonus =
        passingPhase === "pressure_escape"
          ? distanceSuitability * 0.24 +
            localSupportValue * 0.18 +
            oneTwoValue * 0.26 +
            supportGeometry * 0.14
          : passingPhase === "build_up"
            ? distanceSuitability * 0.3 +
              localSupportValue * 0.16 +
              oneTwoValue * 0.2 +
              combinationValue * 0.12
            : passingPhase === "combination"
              ? distanceSuitability * 0.18 +
                oneTwoValue * 0.3 +
                combinationValue * 0.18 +
                chanceCreation * 0.12
              : passingPhase === "transition"
                ? impactValue * 0.28 +
                  progressiveTransitionBonus +
                  throughRunScore * 0.16 +
                  distanceSuitability * 0.08
                : impactValue * 0.34 +
                  chanceCreation * 0.2 +
                  throughRunScore * 0.12 +
                  distanceSuitability * 0.08;

      return {
        player,
        ballTarget,
        lane,
        passStyle,
        targetIntent: passTarget.intent,
        offside,
        offsideSnapshot,
        triangleRunner: trianglePattern.thirdRunner,
        completionProbability,
        passingPhase,
        score:
          completionProbability * 0.42 +
          lane.score * 0.18 +
          availability * 0.12 +
          tacticalAdvantage * 0.08 +
          chanceCreation * 0.08 +
          supportGeometry * 0.08 +
          combinationValue * 0.06 +
          oneTwoValue * 0.08 +
          trianglePattern.score * 0.2 +
          phaseBonus +
          styleWeight +
          legalRunBonus +
          pressureEscapeBonus +
          trapBreakBonus +
          infiltratingReceiverBonus *
            (passingPhase === "transition" || passingPhase === "chance_creation" ? 1 : 0.25) +
          (preferredReceiverIndex >= 0 ? 1.35 - preferredReceiverIndex * 0.12 : 0) +
          roleFit -
          pressurePenalty -
          backwardPassPenalty -
          longPassPenalty -
          excessiveDistancePenalty -
          offsidePenalty,
      };
    })
    .sort((left, right) => right.score - left.score);

  const eagleEyePass =
    !input.forcedPassStyle && !input.forcedSelection && buildUpSkill === EPlayerSkill.EAGLE_EYE
      ? resolveEagleEyePassAction({
          lineup: input.lineup,
          defending: input.defending,
          actor: input.actor,
          previousPositionState: input.previousPositionState,
          ball: input.ball,
          nextTick: input.nextTick,
          possession: input.possession,
        })
      : null;
  const onsideRanked = ranked.filter((item) => !item.offside.isOffside);
  const forcedBase = input.forcedSelection
    ? ranked.find((item) => item.player.userPlayerId === input.forcedSelection?.receiverId)
    : null;
  const forcedTargetIntent: PassTargetIntent =
    input.forcedSelection?.passStyle === "through" ? "through" : "lead";
  const forcedPrevious = forcedBase
    ? (input.previousPositionState.players.get(forcedBase.player.userPlayerId) ??
      forcedBase.player.anchors)
    : null;
  const forcedPassReleaseTime =
    input.forcedSelection?.runTiming?.passReleaseTime ??
    (forcedPrevious ? getPassReleaseProjectionSeconds(forcedPrevious, forcedTargetIntent) : 0);
  const carrierAtRelease = input.previousPositionState.players.get(input.actor.userPlayerId);
  const forcedPredictedBallPosition = projectBallPositionAtPass(
    input.ball,
    carrierAtRelease ?? input.actor.anchors,
    forcedPassReleaseTime,
  );
  const forcedOffsideSnapshot =
    forcedBase && forcedPrevious && input.forcedSelection
      ? captureOffsideSnapshot({
          passer: input.actor,
          receiver: forcedBase.player,
          receiverPosition:
            input.forcedSelection.runTiming?.predictedRunnerPosition ??
            projectReceiverPositionAtPass(
              forcedPrevious,
              forcedTargetIntent,
              input.forcedSelection.target,
            ),
          passStartTick: input.nextTick,
          ball: input.ball,
          defending: input.defending,
          possession: input.possession,
          previousPositionState: input.previousPositionState,
          passReleaseTimeSeconds: forcedPassReleaseTime,
          predictedBallPosition: forcedPredictedBallPosition,
        })
      : null;
  const forcedSelected =
    forcedBase && input.forcedSelection && !forcedOffsideSnapshot?.wasReceiverOffsideAtPass
      ? {
          ...forcedBase,
          ballTarget: input.forcedSelection.target,
          lane: evaluatePassLane({
            from: input.ball,
            to: input.forcedSelection.target,
            defending: input.defending,
            previousPositionState: input.previousPositionState,
          }),
          passStyle: input.forcedSelection.passStyle as PassStyle,
          targetIntent: forcedTargetIntent,
          completionProbability: input.forcedSelection.estimatedCompletion,
          offsideSnapshot: forcedOffsideSnapshot,
        }
      : null;
  const selected = forcedSelected ??
    eagleEyePass ??
    onsideRanked[0] ??
    ranked[0] ?? {
      player: candidates[0],
      ballTarget: getDebugPassTarget({
        receiver: candidates[0],
        receiverPreviousPosition:
          input.previousPositionState.players.get(candidates[0].userPlayerId) ??
          candidates[0].anchors,
        ball: input.ball,
        tick: input.tick,
        possession: input.possession,
        preferProgressive: false,
        defending: input.defending,
        previousPositionState: input.previousPositionState,
      }).target,
      lane: evaluatePassLane({
        from: input.ball,
        to: candidates[0].anchors,
        defending: input.defending,
        previousPositionState: input.previousPositionState,
      }),
      passStyle: "short" as PassStyle,
      targetIntent: "feet" as PassTargetIntent,
      offside: { isOffside: false, warning: false, lineY: 50 },
      offsideSnapshot: null as OffsideSnapshot | null,
      triangleRunner: null as InternalLineupPlayer | null,
      score: 0,
    };
  const pressDefender = selected.lane.defender ?? input.defending[0];
  // plan.md 1.2: with the utility AI choosing every pass, Eagle Eye upgrades
  // the chosen pass when it is worth it (a line-breaking, long or switching
  // ball): it cannot be intercepted and uses the skill trajectory.
  const eagleEyeUpgradesChosenPass = Boolean(
    forcedSelected &&
      buildUpSkill === EPlayerSkill.EAGLE_EYE &&
      isEagleEyeWorthyPass({
        passStyle: forcedSelected.passStyle,
        from: input.ball,
        to: forcedSelected.ballTarget,
        possession: input.possession,
      }),
  );
  const eagleEyeActive = Boolean(eagleEyePass) || eagleEyeUpgradesChosenPass;
  const activeSkill = eagleEyeActive ? EPlayerSkill.EAGLE_EYE : null;
  const estimatedCompletion = eagleEyeUpgradesChosenPass
    ? Math.max(0.95, Number(forcedSelected.completionProbability))
    : "completionProbability" in selected
      ? Number(selected.completionProbability)
      : eagleEyePass
        ? 0.98
        : 0.5;

  return {
    receiver: selected.player,
    ballTarget: selected.ballTarget,
    pressDefender,
    passStyle: selected.passStyle,
    targetIntent: selected.targetIntent,
    skill: activeSkill,
    skillLabel: activeSkill ? getSkillLabel(activeSkill) : null,
    selectionPhase: passingPhase,
    estimatedCompletion,
    offside: selected.offside,
    offsideSnapshot: selected.offsideSnapshot,
    receiverWasOffsideAtPass: Boolean(selected.offsideSnapshot?.wasReceiverOffsideAtPass),
    passWasLegal: !Boolean(selected.offsideSnapshot?.wasReceiverOffsideAtPass),
    triangleRunner:
      "triangleRunner" in selected
        ? (selected.triangleRunner as InternalLineupPlayer | null)
        : null,
    interception: eagleEyeActive
      ? null
      : resolveDebugPassInterception({
          actor: input.actor,
          receiver: selected.player,
          defending: input.defending,
          previousPositionState: input.previousPositionState,
          ball: input.ball,
          ballTarget: selected.ballTarget,
          passStyle: selected.passStyle,
          nextTick: input.nextTick,
        }),
  };
}

function resolveEagleEyePassAction(input: {
  lineup: InternalLineupPlayer[];
  defending: InternalLineupPlayer[];
  actor: InternalLineupPlayer;
  previousPositionState: PositionState;
  ball: TrajectoryPoint;
  nextTick: number;
  possession: Side;
}) {
  const direction = attackDirection(input.possession);
  type EagleEyePassCandidate = {
    player: InternalLineupPlayer;
    ballTarget: TrajectoryPoint;
    lane: ReturnType<typeof evaluatePassLane>;
    passStyle: PassStyle;
    targetIntent: PassTargetIntent;
    offside: ReturnType<typeof evaluateOffside>;
    offsideSnapshot: OffsideSnapshot | null;
    score: number;
  };
  const candidates: EagleEyePassCandidate[] = input.lineup
    .filter((player) => {
      if (player.userPlayerId === input.actor.userPlayerId || normalizeRole(player.role) === "GK") {
        return false;
      }
      const role = normalizeRole(player.role);
      return role === "ST" || role === "W";
    })
    .map((player): EagleEyePassCandidate | null => {
      const previous =
        input.previousPositionState.players.get(player.userPlayerId) ?? player.anchors;
      const offside = evaluateOffside({
        receiver: player,
        receiverPosition: previous,
        ball: input.ball,
        defending: input.defending,
        possession: input.possession,
        previousPositionState: input.previousPositionState,
      });
      if (offside.isOffside) return null;

      const role = normalizeRole(player.role);
      const laneShift =
        role === "W"
          ? getWideLaneDirection(player) * 4
          : (((input.nextTick + player.userPlayerId) % 3) - 1) * 3.5;
      const lineSafety = direction < 0 ? offside.lineY + 0.9 : offside.lineY - 0.9;
      const target = {
        x: clamp(lerp(previous.x, player.anchors.x, 0.18) + laneShift, 8, 92),
        y: clamp(lineSafety + direction * (role === "ST" ? 12 : 10), 6, 94),
      };
      const lane = evaluatePassLane({
        from: input.ball,
        to: target,
        defending: input.defending,
        previousPositionState: input.previousPositionState,
      });
      const passReleaseTimeSeconds = getPassReleaseProjectionSeconds(previous, "through");
      const passerPosition =
        input.previousPositionState.players.get(input.actor.userPlayerId) ?? input.actor.anchors;
      const offsideSnapshot = captureOffsideSnapshot({
        passer: input.actor,
        receiver: player,
        receiverPosition: projectReceiverPositionAtPass(previous, "through", target),
        passStartTick: input.nextTick,
        ball: input.ball,
        defending: input.defending,
        possession: input.possession,
        previousPositionState: input.previousPositionState,
        passReleaseTimeSeconds,
        predictedBallPosition: projectBallPositionAtPass(
          input.ball,
          passerPosition,
          passReleaseTimeSeconds,
        ),
      });
      const forwardProgress = (target.y - input.ball.y) * direction;
      const goalY = input.possession === "home" ? 4 : 96;
      const goalThreat = clamp((42 - Math.abs(target.y - goalY)) / 38, 0, 1);
      const lineBreak = clamp(forwardProgress / 34, 0, 1);
      const roleBonus = role === "ST" ? 0.18 : 0.1;

      return {
        player,
        ballTarget: target,
        lane: {
          ...lane,
          score: clamp(lane.score + 0.34, 0, 1),
          distance: lane.distance + 5,
        },
        passStyle: "lob" as PassStyle,
        targetIntent: "through" as PassTargetIntent,
        offside,
        offsideSnapshot,
        score: lineBreak * 0.42 + goalThreat * 0.3 + lane.score * 0.12 + roleBonus,
      };
    })
    .filter((item): item is EagleEyePassCandidate => item !== null)
    .sort((left, right) => right.score - left.score);

  return candidates[0] ?? null;
}

function resolvePassStyle(input: {
  actor: InternalLineupPlayer;
  receiver: InternalLineupPlayer;
  receiverPosition: TrajectoryPoint;
  from: TrajectoryPoint;
  to: TrajectoryPoint;
  possession: Side;
  laneScore: number;
  oneTwoValue: number;
  targetIntent: PassTargetIntent;
  defending: InternalLineupPlayer[];
  previousPositionState: PositionState;
}): PassStyle {
  const anchorDistance = distance(input.actor.anchors, input.receiver.anchors);
  const offside = evaluateOffside({
    receiver: input.receiver,
    receiverPosition: input.receiverPosition,
    ball: input.from,
    defending: input.defending,
    possession: input.possession,
    previousPositionState: input.previousPositionState,
  });
  const switchFlank =
    Math.abs(input.actor.anchors.x - input.receiver.anchors.x) >= 34 &&
    anchorDistance >= 24 &&
    input.laneScore >= 0.45;
  const oneTwoThreshold = isFinalThird(input.possession, input.from.y) ? 0.16 : 0.23;

  if (input.targetIntent === "through" && !offside.isOffside) {
    return input.laneScore < 0.48 || anchorDistance >= 28 ? "lob" : "through";
  }
  if (switchFlank) return "switch";
  if (input.oneTwoValue >= oneTwoThreshold && input.laneScore >= 0.08) return "one_two";
  return "short";
}

function getPassStyleLabel(style: PassStyle) {
  switch (style) {
    case "one_two":
      return "bat tuong";
    case "one_touch":
      return "chuyen mot cham";
    case "lob":
      return "chuyen bong bong";
    case "long":
      return "chuyen dai";
    case "switch":
      return "phat bong doi canh";
    case "through":
      return "choc khe";
    case "cross":
      return "cang ngang";
    case "cut_back":
      return "tra nguoc cut-back";
    case "back":
      return "chuyen ve";
    default:
      return "chuyen ngan";
  }
}

function evaluatePassLane(input: {
  from: TrajectoryPoint;
  to: TrajectoryPoint;
  defending: InternalLineupPlayer[];
  previousPositionState: PositionState;
}) {
  const defenders = input.defending.filter((player) => player.role !== "GK");
  const ranked = defenders
    .map((defender) => {
      const position =
        input.previousPositionState.players.get(defender.userPlayerId) ?? defender.anchors;
      return {
        defender,
        distance: distanceToSegment(position, input.from, input.to),
        ballDistance: distance(position, input.from),
      };
    })
    .sort(
      (left, right) => left.distance - right.distance || left.ballDistance - right.ballDistance,
    );
  const closest = ranked[0];

  if (!closest) {
    return { score: 1, distance: Number.POSITIVE_INFINITY, defender: null };
  }

  const score = clamp((closest.distance - 4) / 22, 0, 1);
  return { score, distance: closest.distance, defender: closest.defender };
}

function evaluateTeammateAvailability(input: {
  receiver: InternalLineupPlayer;
  target: TrajectoryPoint;
  defending: InternalLineupPlayer[];
  previousPositionState: PositionState;
}) {
  const receiverPosition =
    input.previousPositionState.players.get(input.receiver.userPlayerId) ?? input.receiver.anchors;
  const nearestMarker = input.defending
    .filter((player) => player.role !== "GK")
    .map((defender) => {
      const defenderPosition =
        input.previousPositionState.players.get(defender.userPlayerId) ?? defender.anchors;
      return Math.min(
        distance(defenderPosition, receiverPosition),
        distance(defenderPosition, input.target),
      );
    })
    .sort((left, right) => left - right)[0];
  const markerDistance = nearestMarker ?? 28;
  const role = normalizeRole(input.receiver.role);
  const roleAvailability = role === "CM" ? 0.08 : role === "W" || role === "ST" ? 0.04 : 0;

  return clamp((markerDistance - 5) / 24 + roleAvailability, 0, 1);
}

function evaluateReceiverPressureProfile(input: {
  receiver: InternalLineupPlayer;
  receiverPosition: TrajectoryPoint;
  target: TrajectoryPoint;
  defending: InternalLineupPlayer[];
  previousPositionState: PositionState;
}) {
  const defenders = input.defending
    .filter((player) => player.role !== "GK")
    .map((defender) => {
      const defenderPosition =
        input.previousPositionState.players.get(defender.userPlayerId) ?? defender.anchors;
      return {
        defender,
        distanceToReceiver: distance(defenderPosition, input.receiverPosition),
        distanceToTarget: distance(defenderPosition, input.target),
      };
    });
  const nearestDistance =
    defenders
      .map((item) => Math.min(item.distanceToReceiver, item.distanceToTarget))
      .sort((left, right) => left - right)[0] ?? 99;
  const nearbyCount = defenders.filter(
    (item) => item.distanceToReceiver <= 8 || item.distanceToTarget <= 7,
  ).length;
  const receiverRole = normalizeRole(input.receiver.role);
  const canReceiveUnderPressure =
    receiverRole === "ST" || receiverRole === "CM" || receiverRole === "DM";

  return {
    nearestDistance,
    nearbyCount,
    pressureScore: clamp((9 - nearestDistance) / 8 + nearbyCount * 0.18, 0, 1),
    canReceiveUnderPressure,
  };
}

function getNearestDefenderDistance(
  point: TrajectoryPoint,
  defending: InternalLineupPlayer[],
  previousPositionState: PositionState,
) {
  return (
    defending
      .filter((player) => player.role !== "GK")
      .map((defender) => {
        const defenderPosition =
          previousPositionState.players.get(defender.userPlayerId) ?? defender.anchors;
        return distance(defenderPosition, point);
      })
      .sort((left, right) => left - right)[0] ?? 99
  );
}

function evaluateTacticalAdvantage(input: {
  receiver: InternalLineupPlayer;
  from: TrajectoryPoint;
  to: TrajectoryPoint;
  possession: Side;
}) {
  const direction = attackDirection(input.possession);
  const forwardProgress = (input.to.y - input.from.y) * direction;
  const goalY = input.possession === "home" ? 4 : 96;
  const goalDistance = Math.abs(input.to.y - goalY);
  const role = normalizeRole(input.receiver.role);
  const forwardScore = clamp((forwardProgress + 8) / 28, 0, 1);
  const goalThreat = clamp((62 - goalDistance) / 54, 0, 1);
  const widthValue = role === "W" ? clamp(Math.abs(input.to.x - 50) / 38, 0, 1) : 0.5;

  return clamp(forwardScore * 0.5 + goalThreat * 0.32 + widthValue * 0.18, 0, 1);
}

function evaluatePassChanceCreation(input: {
  actor: InternalLineupPlayer;
  receiver: InternalLineupPlayer;
  receiverPosition: TrajectoryPoint;
  from: TrajectoryPoint;
  to: TrajectoryPoint;
  possession: Side;
  defending: InternalLineupPlayer[];
  previousPositionState: PositionState;
}) {
  const direction = attackDirection(input.possession);
  const role = normalizeRole(input.receiver.role);
  const goalY = input.possession === "home" ? 4 : 96;
  const goal = { x: 50, y: goalY };
  const forwardProgress = (input.to.y - input.from.y) * direction;
  const receiveDistanceToGoal = pitchDistanceMeters(input.to, goal);
  const centrality = clamp((24 - Math.abs(input.to.x - 50)) / 24, 0, 1);
  const finalThird = isFinalThird(input.possession, input.to.y);
  const laneToGoal = evaluateShotLane({
    from: input.to,
    to: goal,
    defending: input.defending,
    previousPositionState: input.previousPositionState,
  });
  const nearestDefenderDistance = getNearestDefenderDistance(
    input.to,
    input.defending,
    input.previousPositionState,
  );
  const cutbackLane =
    finalThird && Math.abs(input.to.x - 50) >= 18
      ? clamp((input.possession === "home" ? input.to.y : 100 - input.to.y) / 35, 0, 1)
      : 0;
  const betweenLines =
    role === "CM" || role === "DM" || role === "ST"
      ? clamp((18 - nearestDefenderDistance) / 18, 0, 1)
      : 0;
  const receiverShotWindow =
    receiveDistanceToGoal <= getRoleMaxShotDistance(role, false) + 2.5
      ? clamp((getRoleMaxShotDistance(role, false) + 4 - receiveDistanceToGoal) / 18, 0, 1)
      : 0;

  return clamp(
    clamp(forwardProgress / 26, 0, 1) * 0.28 +
      centrality * 0.14 +
      laneToGoal.score * 0.2 +
      receiverShotWindow * 0.22 +
      cutbackLane * 0.12 +
      betweenLines * 0.1,
    0,
    1,
  );
}

function evaluateSupportGeometry(input: {
  actor: InternalLineupPlayer;
  receiver: InternalLineupPlayer;
  receiverPosition: TrajectoryPoint;
  from: TrajectoryPoint;
  to: TrajectoryPoint;
  possession: Side;
}) {
  const direction = attackDirection(input.possession);
  const passDistance = distance(input.from, input.to);
  const forwardProgress = (input.to.y - input.from.y) * direction;
  const lateralSeparation = Math.abs(input.to.x - input.from.x);
  const receiverReach = distance(input.receiverPosition, input.to);
  const actorRole = normalizeRole(input.actor.role);
  const receiverRole = normalizeRole(input.receiver.role);
  const triangleDistance = clamp(1 - Math.abs(passDistance - 22) / 30, 0, 1);
  const diagonalLane =
    clamp(lateralSeparation / 28, 0, 1) * clamp((forwardProgress + 8) / 24, 0, 1);
  const reachableSpace = clamp(
    (getReceiverReachForTick(input.receiver) * 1.6 - receiverReach) / 10,
    0,
    1,
  );
  const safetyOutlet =
    forwardProgress < -2 && (actorRole === "CB" || actorRole === "FB" || receiverRole === "CM")
      ? 0.18
      : 0;
  const widthRelief =
    receiverRole === "W" || receiverRole === "FB"
      ? clamp(Math.abs(input.to.x - 50) / 42, 0, 1) * 0.14
      : 0;

  return clamp(
    triangleDistance * 0.3 +
      diagonalLane * 0.26 +
      reachableSpace * 0.24 +
      clamp(forwardProgress / 28, 0, 1) * 0.18 +
      safetyOutlet +
      widthRelief,
    0,
    1,
  );
}

function evaluateCombinationPattern(input: {
  actor: InternalLineupPlayer;
  receiver: InternalLineupPlayer;
  receiverPosition: TrajectoryPoint;
  from: TrajectoryPoint;
  to: TrajectoryPoint;
  possession: Side;
}) {
  const actorRole = normalizeRole(input.actor.role);
  const receiverRole = normalizeRole(input.receiver.role);
  const direction = attackDirection(input.possession);
  const forwardProgress = (input.to.y - input.from.y) * direction;
  const sameFlank = isSameFlank(input.actor.anchors.x, input.receiver.anchors.x);
  const lateralGap = Math.abs(input.actor.anchors.x - input.receiver.anchors.x);
  const receiverHalfSpace = input.to.x >= 24 && input.to.x <= 76;
  const receiverWide = Math.abs(input.to.x - 50) >= 28;
  const finalThird = isFinalThird(input.possession, input.from.y);
  const actorIsForward = actorRole === "ST" || actorRole === "W";
  const receiverIsForward = receiverRole === "ST" || receiverRole === "W";
  let score = 0;

  if (actorIsForward && receiverIsForward) {
    score += finalThird ? 0.42 : 0.28;
    if (forwardProgress >= -5 && forwardProgress <= 12) score += 0.14;
    if (lateralGap >= 6 && lateralGap <= 28) score += 0.12;
  }

  if (
    ((actorRole === "W" && receiverRole === "FB") ||
      (actorRole === "FB" && receiverRole === "W")) &&
    sameFlank
  ) {
    score += receiverWide ? 0.34 : 0.26;
    if (forwardProgress >= -2) score += 0.12;
  }

  if (
    ((actorRole === "CM" || actorRole === "DM") && receiverRole === "W") ||
    (actorRole === "W" && (receiverRole === "CM" || receiverRole === "DM"))
  ) {
    score += receiverHalfSpace || lateralGap >= 16 ? 0.28 : 0.16;
  }

  if (
    actorRole === "ST" &&
    (receiverRole === "CM" || receiverRole === "DM") &&
    forwardProgress < 2
  ) {
    score += 0.3;
  }

  if (actorRole === "DM" && lateralGap >= 34) {
    score += 0.32;
  }

  if (actorRole === "FB" && (receiverRole === "CM" || receiverRole === "DM") && receiverHalfSpace) {
    score += 0.26;
  }

  return clamp(score, 0, 1);
}

function evaluateTrianglePattern(input: {
  lineup: InternalLineupPlayer[];
  actor: InternalLineupPlayer;
  receiver: InternalLineupPlayer;
  actorPosition: TrajectoryPoint;
  receiverPosition: TrajectoryPoint;
  possession: Side;
  defending: InternalLineupPlayer[];
  previousPositionState: PositionState;
}) {
  const direction = attackDirection(input.possession);
  const actorRole = normalizeRole(input.actor.role);
  const receiverRole = normalizeRole(input.receiver.role);
  const frontPair =
    (actorRole === "ST" || actorRole === "W") && (receiverRole === "ST" || receiverRole === "W");
  const candidates = input.lineup
    .filter((player) => {
      if (
        player.userPlayerId === input.actor.userPlayerId ||
        player.userPlayerId === input.receiver.userPlayerId
      ) {
        return false;
      }
      const role = normalizeRole(player.role);
      return role === "ST" || role === "W" || role === "CM";
    })
    .map((player) => {
      const position = getPlayerPosition(input.previousPositionState, player);
      const receiverToThird = distance(input.receiverPosition, position);
      const actorToThird = distance(input.actorPosition, position);
      const triangleArea = Math.abs(
        (input.receiverPosition.x - input.actorPosition.x) * (position.y - input.actorPosition.y) -
          (input.receiverPosition.y - input.actorPosition.y) * (position.x - input.actorPosition.x),
      );
      const returnLane = evaluatePassLane({
        from: input.receiverPosition,
        to: position,
        defending: input.defending,
        previousPositionState: input.previousPositionState,
      });
      const offside = evaluateOffside({
        receiver: player,
        receiverPosition: position,
        ball: input.actorPosition,
        defending: input.defending,
        possession: input.possession,
        previousPositionState: input.previousPositionState,
      });
      const forwardProgress = (position.y - input.actorPosition.y) * direction;
      const geometry = clamp(triangleArea / 150, 0, 1);
      const distanceFit =
        clamp(1 - Math.abs(receiverToThird - 14) / 18, 0, 1) *
        clamp(1 - Math.abs(actorToThird - 19) / 24, 0, 1);
      const role = normalizeRole(player.role);
      const forwardUnit = role === "ST" || role === "W";
      const score = offside.isOffside
        ? 0
        : clamp(
            geometry * 0.3 +
              distanceFit * 0.24 +
              returnLane.score * 0.24 +
              clamp((forwardProgress + 7) / 22, 0, 1) * 0.1 +
              (frontPair && forwardUnit ? 0.18 : forwardUnit ? 0.1 : 0.05) +
              (isFinalThird(input.possession, input.actorPosition.y) ? 0.08 : 0),
            0,
            1,
          );

      return { player, receiverToThird, triangleArea, score };
    })
    .filter(
      (item) => item.receiverToThird >= 6 && item.receiverToThird <= 30 && item.triangleArea >= 18,
    )
    .sort((left, right) => right.score - left.score);
  const selected = candidates[0] ?? null;

  return {
    score: selected?.score ?? 0,
    thirdRunner: selected && selected.score >= 0.42 ? selected.player : null,
  };
}

function evaluateOneTwoPattern(input: {
  actor: InternalLineupPlayer;
  receiver: InternalLineupPlayer;
  receiverPosition: TrajectoryPoint;
  from: TrajectoryPoint;
  to: TrajectoryPoint;
  possession: Side;
  defending: InternalLineupPlayer[];
  previousPositionState: PositionState;
}) {
  const actorRole = normalizeRole(input.actor.role);
  const receiverRole = normalizeRole(input.receiver.role);
  const passDistance = distance(input.from, input.to);
  const lateralGap = Math.abs(input.from.x - input.to.x);
  const direction = attackDirection(input.possession);
  const forwardProgress = (input.to.y - input.from.y) * direction;
  const actorPressure = getNearestDefenderDistance(
    input.from,
    input.defending,
    input.previousPositionState,
  );
  const returnLaneTarget = {
    x: clamp(input.from.x + (input.from.x < 50 ? 5 : -5), 8, 92),
    y: clamp(input.from.y + direction * 8, 6, 94),
  };
  const returnLane = evaluatePassLane({
    from: input.to,
    to: returnLaneTarget,
    defending: input.defending,
    previousPositionState: input.previousPositionState,
  });
  const wallPlayer =
    receiverRole === "ST" || receiverRole === "CM" || receiverRole === "DM" || receiverRole === "W";
  const naturalPair =
    (actorRole === "FB" && receiverRole === "W") ||
    (actorRole === "W" && (receiverRole === "FB" || receiverRole === "CM")) ||
    (actorRole === "CM" && (receiverRole === "ST" || receiverRole === "W")) ||
    (actorRole === "ST" &&
      (receiverRole === "CM" || receiverRole === "W" || receiverRole === "ST")) ||
    (actorRole === "W" && (receiverRole === "ST" || receiverRole === "W"));

  if (!wallPlayer || passDistance > 24 || passDistance < 5) return 0;

  return clamp(
    (actorPressure <= 7 ? 0.24 : 0) +
      clamp((24 - passDistance) / 24, 0, 1) * 0.22 +
      clamp(lateralGap / 18, 0, 1) * 0.12 +
      clamp((forwardProgress + 5) / 16, 0, 1) * 0.1 +
      returnLane.score * 0.22 +
      (naturalPair ? (isFinalThird(input.possession, input.from.y) ? 0.24 : 0.16) : 0),
    0,
    1,
  );
}

function resolveDebugPassInterception(input: {
  actor: InternalLineupPlayer;
  receiver: InternalLineupPlayer;
  defending: InternalLineupPlayer[];
  previousPositionState: PositionState;
  ball: TrajectoryPoint;
  ballTarget: TrajectoryPoint;
  passStyle: PassStyle;
  nextTick: number;
}): { label: string; target: TrajectoryPoint; defender: InternalLineupPlayer } | null {
  // Real positions and velocities, ball travel time vs defender reach; see
  // match-pass-interception.util.ts (plan.md 1.5).
  const lofted = isLoftedPassStyle(input.passStyle);
  const stats = input.actor.raw.stats;
  const passerAccuracy = lofted
    ? stats.longPass * 0.6 + stats.vision * 0.4
    : stats.pass * 0.6 + stats.vision * 0.4;
  const defenders = input.defending
    .filter((player) => normalizeRole(player.role) !== "GK")
    .map((player) => {
      const state = input.previousPositionState.players.get(player.userPlayerId);
      return {
        id: player.userPlayerId,
        position: state ? { x: state.x, y: state.y } : player.anchors,
        velocity: { x: Number(state?.vx ?? 0), y: Number(state?.vy ?? 0) },
        speed: player.raw.stats.speed,
        acceleration: player.raw.stats.acceleration,
        tackle: player.raw.stats.tackle,
      };
    });
  const result = resolvePassInterception({
    from: input.ball,
    to: input.ballTarget,
    receiverPosition: getPlayerPosition(input.previousPositionState, input.receiver),
    passStyle: input.passStyle,
    passerAccuracy,
    defenders,
    random: createDeterministicSkillRandom(
      input.nextTick * 31 + 7,
      input.actor.userPlayerId * 101 + input.receiver.userPlayerId,
    ),
  });
  const defender = result
    ? input.defending.find((player) => player.userPlayerId === result.defenderId)
    : null;
  if (!result || !defender) return null;

  return {
    label:
      result.kind === "aerial"
        ? "doc duoc diem roi bong"
        : result.kind === "reception"
          ? "doc truoc nguoi nhan"
          : "cat duong chuyen",
    target: { x: clamp(result.point.x, 3, 97), y: clamp(result.point.y, 3, 97) },
    defender,
  };
}

function getDebugPassTarget(input: {
  receiver: InternalLineupPlayer;
  receiverPreviousPosition: TrajectoryPoint;
  ball: TrajectoryPoint;
  tick: number;
  possession: Side;
  preferProgressive: boolean;
  defending: InternalLineupPlayer[];
  previousPositionState: PositionState;
}): { target: TrajectoryPoint; intent: PassTargetIntent } {
  const direction = attackDirection(input.possession);
  const role = normalizeRole(input.receiver.role);
  const receiverState = input.previousPositionState.players.get(input.receiver.userPlayerId);
  const receiverVelocity = {
    x: Number(receiverState?.vx ?? 0),
    y: Number(receiverState?.vy ?? 0),
  };
  const forwardRunSpeed = receiverVelocity.y * direction;
  const passDistance = distance(input.ball, input.receiverPreviousPosition);
  const nearestMarkerDistance =
    input.defending
      .filter((player) => normalizeRole(player.role) !== "GK")
      .map((defender) => {
        const position =
          input.previousPositionState.players.get(defender.userPlayerId) ?? defender.anchors;
        return distance(position, input.receiverPreviousPosition);
      })
      .sort((left, right) => left - right)[0] ?? 99;
  const offside = evaluateOffside({
    receiver: input.receiver,
    receiverPosition: input.receiverPreviousPosition,
    ball: input.ball,
    defending: input.defending,
    possession: input.possession,
    previousPositionState: input.previousPositionState,
  });
  const isForwardRunner =
    forwardRunSpeed >= 0.65 ||
    receiverState?.aiState === "ATTACK_SPACE" ||
    receiverState?.aiState === "RUN_ON_SHOULDER" ||
    receiverState?.aiState === "CURVED_RUN" ||
    receiverState?.aiState === "DIAGONAL_RUN";
  const throughPoint = getThroughPassTarget({
    receiver: input.receiver,
    receiverPreviousPosition: input.receiverPreviousPosition,
    ball: input.ball,
    tick: input.tick,
    possession: input.possession,
    defending: input.defending,
    previousPositionState: input.previousPositionState,
  });
  const canPlayThrough =
    Boolean(throughPoint) &&
    input.preferProgressive &&
    !offside.isOffside &&
    (role === "ST" || role === "W") &&
    isForwardRunner &&
    nearestMarkerDistance >= 4.5 &&
    passDistance >= 10;

  if (throughPoint && canPlayThrough) {
    return { target: throughPoint, intent: "through" };
  }

  return {
    target: {
      x: input.receiverPreviousPosition.x,
      y: input.receiverPreviousPosition.y,
    },
    intent: "feet",
  };
}

function getThroughPassTarget(input: {
  receiver: InternalLineupPlayer;
  receiverPreviousPosition: TrajectoryPoint;
  ball: TrajectoryPoint;
  tick: number;
  possession: Side;
  defending: InternalLineupPlayer[];
  previousPositionState: PositionState;
}): TrajectoryPoint | null {
  const role = normalizeRole(input.receiver.role);
  const infiltrationBias = getClampedPlayerAiTendency(
    input.receiver,
    "boxInfiltrationBias",
    0,
    0,
    1,
  );
  const isInfiltratingMidfielder = role === "CM" && infiltrationBias >= 0.5;
  if (role !== "ST" && role !== "W" && !isInfiltratingMidfielder) return null;

  const direction = attackDirection(input.possession);
  const offside = evaluateOffside({
    receiver: input.receiver,
    receiverPosition: input.receiverPreviousPosition,
    ball: input.ball,
    defending: input.defending,
    possession: input.possession,
    previousPositionState: input.previousPositionState,
  });
  if (offside.isOffside) return null;

  const lineGap = Math.abs(input.receiverPreviousPosition.y - offside.lineY);
  const forwardFromBall = (input.receiverPreviousPosition.y - input.ball.y) * direction;
  const canBreakLine =
    (role === "ST" || role === "W" || isInfiltratingMidfielder) &&
    forwardFromBall > -8 &&
    lineGap <= 18 &&
    distance(input.ball, input.receiverPreviousPosition) <= 38;

  if (!canBreakLine) return null;

  const laneShift =
    role === "W"
      ? getWideLaneDirection(input.receiver) *
        (input.receiverPreviousPosition.x <= 13 || input.receiverPreviousPosition.x >= 87 ? -3 : 4)
      : (((input.tick + input.receiver.userPlayerId) % 3) - 1) * 3;
  const lineSafety = direction < 0 ? offside.lineY + 1.2 : offside.lineY - 1.2;
  const breakDepth = role === "ST" ? 9.5 : isInfiltratingMidfielder ? 10.5 : 8;
  const desiredY = clamp(Math.min(94, Math.max(6, lineSafety + direction * breakDepth)), 6, 94);
  const desired = {
    x: clamp(
      role === "W"
        ? lerp(
            input.receiverPreviousPosition.x,
            input.receiverPreviousPosition.x <= 13 || input.receiverPreviousPosition.x >= 87
              ? getWideLaneX(input.receiver) < 50
                ? 32
                : 68
              : getWideLaneX(input.receiver),
            0.48,
          ) + laneShift
        : lerp(input.receiverPreviousPosition.x, input.receiver.anchors.x, 0.25) + laneShift,
      8,
      92,
    ),
    y: desiredY,
  };
  const offBallRunBias = getClampedPlayerAiTendency(input.receiver, "offBallRunBias", 1, 0.6, 2);
  const receiverReach =
    getReceiverReachForTick(input.receiver) * (1.38 + (offBallRunBias - 1) * 0.22);

  return moveToward(input.receiverPreviousPosition, desired, receiverReach);
}

function evaluateThroughRun(input: {
  receiver: InternalLineupPlayer;
  receiverPosition: TrajectoryPoint;
  ball: TrajectoryPoint;
  target: TrajectoryPoint;
  possession: Side;
  defending: InternalLineupPlayer[];
  previousPositionState: PositionState;
}) {
  const role = normalizeRole(input.receiver.role);
  const infiltrationBias = getClampedPlayerAiTendency(
    input.receiver,
    "boxInfiltrationBias",
    0,
    0,
    1,
  );
  const isInfiltratingMidfielder = role === "CM" && infiltrationBias >= 0.5;
  if (role !== "ST" && role !== "W" && !isInfiltratingMidfielder) return 0;

  const direction = attackDirection(input.possession);
  const offside = evaluateOffside({
    receiver: input.receiver,
    receiverPosition: input.receiverPosition,
    ball: input.ball,
    defending: input.defending,
    possession: input.possession,
    previousPositionState: input.previousPositionState,
  });
  const breakProgress = (input.target.y - input.receiverPosition.y) * direction;
  const ballProgress = (input.target.y - input.ball.y) * direction;
  const lineGap = Math.abs(input.receiverPosition.y - offside.lineY);

  return clamp(
    clamp(breakProgress / 11, 0, 1) * 0.4 +
      clamp(ballProgress / 22, 0, 1) * 0.32 +
      clamp((18 - lineGap) / 18, 0, 1) * 0.28,
    0,
    isInfiltratingMidfielder ? 1.18 : 1,
  );
}

function evaluateOffside(input: {
  receiver: InternalLineupPlayer;
  receiverPosition: TrajectoryPoint;
  ball: TrajectoryPoint;
  defending: InternalLineupPlayer[];
  possession: Side;
  previousPositionState: PositionState;
}): {
  isOffside: boolean;
  warning: boolean;
  lineY: number;
  safeLineY: number;
  distanceToLine: number;
  lineInfo: OffsideLineInfo;
} {
  const direction = attackDirection(input.possession);
  const lineInfo = getOffsideLine(
    input.possession,
    input.defending,
    input.ball,
    input.previousPositionState,
  );
  const isOffside = isInOffsidePosition({
    attacker: input.receiver,
    attackerPosition: input.receiverPosition,
    attackingSide: input.possession,
    defenders: input.defending,
    ball: input.ball,
    previousPositionState: input.previousPositionState,
  });
  const distanceToLine = getDistanceToOffsideLine(input.receiverPosition, lineInfo);
  const warning =
    !isOffside &&
    distanceToLine <= 3.2 &&
    isInOpponentHalf(input.receiverPosition, input.possession);

  return {
    isOffside,
    warning,
    lineY: lineInfo.effectiveOffsideLineY,
    safeLineY: lineInfo.safeLineY,
    distanceToLine,
    lineInfo,
  };
}

function getOffsideLine(
  attackingSide: Side,
  defenders: InternalLineupPlayer[],
  ball: TrajectoryPoint,
  previousPositionState: PositionState,
  predictionSeconds = 0,
): OffsideLineInfo {
  const direction = attackDirection(attackingSide);
  const defendingGoalY = attackingSide === "home" ? 0 : 100;
  const defenderYs = defenders
    .map((defender) => {
      const position = previousPositionState.players.get(defender.userPlayerId);
      return position
        ? {
            x: position.x + Number(position.vx ?? 0) * predictionSeconds,
            y: position.y + Number(position.vy ?? 0) * predictionSeconds,
          }
        : defender.anchors;
    })
    .map((position) => position.y)
    .sort((left, right) => (attackingSide === "home" ? left - right : right - left));
  const fallback = attackingSide === "home" ? 18 : 82;
  const secondLastDefenderY = defenderYs[1] ?? defenderYs[0] ?? fallback;
  const effectiveOffsideLineY =
    attackingSide === "home"
      ? Math.min(secondLastDefenderY, ball.y)
      : Math.max(secondLastDefenderY, ball.y);
  const offsideBuffer = 1.6;
  const safeLineY =
    attackingSide === "home"
      ? effectiveOffsideLineY + offsideBuffer
      : effectiveOffsideLineY - offsideBuffer;

  return {
    secondLastDefenderY,
    ballY: ball.y,
    effectiveOffsideLineY,
    safeLineY: clamp(safeLineY, 4, 96),
    direction,
    defendingGoalY,
  };
}

function isInOffsidePosition(input: {
  attacker: InternalLineupPlayer;
  attackerPosition: TrajectoryPoint;
  attackingSide: Side;
  defenders: InternalLineupPlayer[];
  ball: TrajectoryPoint;
  previousPositionState: PositionState;
}) {
  const line = getOffsideLine(
    input.attackingSide,
    input.defenders,
    input.ball,
    input.previousPositionState,
  );
  const attackingHalf = isInOpponentHalf(input.attackerPosition, input.attackingSide);
  const aheadOfBall =
    input.attackingSide === "home"
      ? input.attackerPosition.y < input.ball.y - 0.1
      : input.attackerPosition.y > input.ball.y + 0.1;
  const beyondSecondLast =
    input.attackingSide === "home"
      ? input.attackerPosition.y < line.secondLastDefenderY - 0.1
      : input.attackerPosition.y > line.secondLastDefenderY + 0.1;

  return attackingHalf && aheadOfBall && beyondSecondLast;
}

function captureOffsideSnapshot(input: {
  passer: InternalLineupPlayer;
  receiver: InternalLineupPlayer;
  receiverPosition: TrajectoryPoint;
  passStartTick: number;
  ball: TrajectoryPoint;
  defending: InternalLineupPlayer[];
  possession: Side;
  previousPositionState: PositionState;
  passReleaseTimeSeconds?: number;
  predictedBallPosition?: TrajectoryPoint;
}): OffsideSnapshot {
  const passReleaseTimeSeconds = Math.max(0, input.passReleaseTimeSeconds ?? 0);
  const predictedBallPosition = input.predictedBallPosition ?? input.ball;
  const offsideLineAtPass = getOffsideLine(
    input.possession,
    input.defending,
    predictedBallPosition,
    input.previousPositionState,
    passReleaseTimeSeconds,
  );
  const inOpponentHalf = isInOpponentHalf(input.receiverPosition, input.possession);
  const aheadOfBall =
    input.possession === "home"
      ? input.receiverPosition.y < predictedBallPosition.y - 0.1
      : input.receiverPosition.y > predictedBallPosition.y + 0.1;
  const beyondSecondLast =
    input.possession === "home"
      ? input.receiverPosition.y < offsideLineAtPass.secondLastDefenderY - 0.1
      : input.receiverPosition.y > offsideLineAtPass.secondLastDefenderY + 0.1;
  const wasReceiverOffsideAtPass = inOpponentHalf && aheadOfBall && beyondSecondLast;

  return {
    passerId: input.passer.userPlayerId,
    receiverId: input.receiver.userPlayerId,
    passStartTick: input.passStartTick,
    ballStartPosition: { x: input.ball.x, y: input.ball.y },
    receiverPositionAtPass: { x: input.receiverPosition.x, y: input.receiverPosition.y },
    offsideLineAtPass,
    wasReceiverOffsideAtPass,
    involvedPlayers: [input.passer.userPlayerId, input.receiver.userPlayerId],
    passReleaseTimeSeconds,
    predictedBallPosition,
    predictedDefenderLineY: offsideLineAtPass.secondLastDefenderY,
  };
}

function projectReceiverPositionAtPass(
  position: TrajectoryPoint & { vx?: number; vy?: number; aiState?: PlayerAIState },
  intent: PassTargetIntent,
  target?: TrajectoryPoint,
): TrajectoryPoint {
  const leadSeconds = getPassReleaseProjectionSeconds(position, intent);
  const velocityProjection = {
    x: position.x + Number(position.vx ?? 0) * leadSeconds,
    y: position.y + Number(position.vy ?? 0) * leadSeconds,
  };
  const projected =
    intent === "through" && target
      ? moveToward(position, target, MOVEMENT.sprintSpeed * leadSeconds)
      : velocityProjection;

  return {
    x: clamp(projected.x, 0, 100),
    y: clamp(projected.y, 0, 100),
  };
}

function getPassReleaseProjectionSeconds(
  position: TrajectoryPoint & { aiState?: PlayerAIState },
  intent: PassTargetIntent,
) {
  const isCommittedForwardRun =
    position.aiState === "RUN_ON_SHOULDER" ||
    position.aiState === "ATTACK_SPACE_BEHIND" ||
    position.aiState === "CURVED_RUN" ||
    position.aiState === "DIAGONAL_RUN" ||
    position.aiState === "ATTACK_SPACE";
  const leadSeconds =
    intent === "through" ? (isCommittedForwardRun ? 0.38 : 0.3) : SIM_TICK_SECONDS * 0.35;
  return leadSeconds;
}

function projectBallPositionAtPass(
  ball: TrajectoryPoint,
  passer: TrajectoryPoint & { vx?: number; vy?: number },
  releaseSeconds: number,
): TrajectoryPoint {
  return {
    x: clamp(ball.x + Number(passer.vx ?? 0) * releaseSeconds, 0, 100),
    y: clamp(ball.y + Number(passer.vy ?? 0) * releaseSeconds, 0, 100),
  };
}

function checkOffsideOnReceive(receiver: InternalLineupPlayer, snapshot: OffsideSnapshot | null) {
  const receiverWasOffsideAtPass = Boolean(
    snapshot?.receiverId === receiver.userPlayerId && snapshot.wasReceiverOffsideAtPass,
  );

  return {
    receiverWasOffsideAtPass,
    offsideCalledOnReceive: receiverWasOffsideAtPass,
  };
}

function getDistanceToOffsideLine(position: TrajectoryPoint, line: OffsideLineInfo) {
  return line.direction < 0
    ? position.y - line.effectiveOffsideLineY
    : line.effectiveOffsideLineY - position.y;
}

function isInOpponentHalf(position: TrajectoryPoint, attackingSide: Side) {
  return attackingSide === "home" ? position.y < 50 : position.y > 50;
}

function getReceiverReachForTick(receiver: InternalLineupPlayer) {
  const role = normalizeRole(receiver.role);
  const athletic = clamp(
    (receiver.raw.stats.speed + receiver.raw.stats.acceleration) / 200,
    0.72,
    1.1,
  );
  const roleSpeed =
    role === "W" || role === "ST" ? 10.2 : role === "CM" ? 9 : role === "FB" ? 8.8 : 7.6;

  return roleSpeed * athletic * PASS_RECEIVE_WINDOW_SECONDS * PLAYER_MOVEMENT_TEMPO_MULTIPLIER;
}

function resolveDebugDefensiveAction(input: {
  defender: InternalLineupPlayer;
  actor: InternalLineupPlayer;
  ball: TrajectoryPoint;
  ballTarget: TrajectoryPoint;
  previousPositionState: PositionState;
  nextTick: number;
  /** Duel forced by a take-on or a carry into the defender (plan.md 1.6). */
  forceChallenge?: boolean;
}): {
  event: EMatchEvent;
  label: string;
  target: TrajectoryPoint;
  outcome: TackleOutcome;
  style: TackleStyle;
  card: TackleCard;
  isFoul: boolean;
  skill?: EPlayerSkill | null;
  skillLabel?: string | null;
  distanceToCarrierMeters: number;
  ballDistanceAtChallenge: number;
  approachDot: number;
  closingSpeedMetersPerSecond: number;
  successChance: number;
  foulChance: number;
} | null {
  const defenderPosition =
    input.previousPositionState.players.get(input.defender.userPlayerId) ?? input.defender.anchors;
  const actorPosition =
    input.previousPositionState.players.get(input.actor.userPlayerId) ?? input.actor.anchors;
  const defenderVelocity = input.previousPositionState.players.get(input.defender.userPlayerId) ?? {
    vx: input.defender.vx ?? 0,
    vy: input.defender.vy ?? 0,
  };
  const actorVelocity = input.previousPositionState.players.get(input.actor.userPlayerId) ?? {
    vx: input.actor.vx ?? 0,
    vy: input.actor.vy ?? 0,
  };
  const skill = getChargedSkill(input.defender, "tackle");
  const random = createDeterministicSkillRandom(
    input.nextTick * 17 + input.actor.userPlayerId,
    input.defender.userPlayerId * 13 + input.actor.userPlayerId,
  );
  const riskTaking = getClampedPlayerAiTendency(input.defender, "riskTaking", 0.5, 0, 1);
  const evaluation = evaluateTackleDecision({
    tick: input.nextTick,
    defenderId: input.defender.userPlayerId,
    carrierId: input.actor.userPlayerId,
    defenderSide: input.defender.side,
    defenderPosition,
    defenderVelocity: { x: Number(defenderVelocity.vx ?? 0), y: Number(defenderVelocity.vy ?? 0) },
    carrierPosition: actorPosition,
    carrierVelocity: { x: Number(actorVelocity.vx ?? 0), y: Number(actorVelocity.vy ?? 0) },
    ballPosition: input.ball,
    ballTarget: input.ballTarget,
    defenderStats: {
      tackle: input.defender.raw.stats.tackle,
      balance: input.defender.raw.stats.balance,
      speed: input.defender.raw.stats.speed,
      acceleration: input.defender.raw.stats.acceleration,
      stamina: input.defender.raw.stats.stamina,
    },
    carrierStats: {
      dribbling: input.actor.raw.stats.dribbling,
      balance: input.actor.raw.stats.balance,
      speed: input.actor.raw.stats.speed,
      acceleration: input.actor.raw.stats.acceleration,
    },
    riskTaking,
    hasTankTackle: skill === EPlayerSkill.TANK_TACKLE,
    state: input.defender.tackleState,
    decisionRoll: random(),
    forceChallenge: input.forceChallenge,
  });

  if (evaluation.action === "approach") {
    input.defender.tackleState = createApproachTackleState(
      input.defender.tackleState,
      evaluation,
      input.actor.userPlayerId,
      input.nextTick,
    );
    return null;
  }
  if (evaluation.action !== "commit" || !evaluation.style) return null;

  const committedEvaluation = evaluation as TackleEvaluation & {
    action: "commit";
    style: TackleStyle;
  };
  const resolution = resolveTackleOutcome({
    evaluation: committedEvaluation,
    tick: input.nextTick,
    ballPosition: input.ball,
    ballTarget: input.ballTarget,
    defenderPosition,
    carrierPosition: actorPosition,
    defenderTackle: input.defender.raw.stats.tackle,
    riskTaking,
    hasTankTackle: skill === EPlayerSkill.TANK_TACKLE,
    currentCard: input.defender.card ?? null,
    foulRoll: random(),
    successRoll: random(),
    controlRoll: random(),
    cardRoll: random(),
    deflectionSideRoll: random(),
  });

  input.defender.tackleState = createCommittedTackleState(
    input.defender.tackleState,
    resolution,
    input.actor.userPlayerId,
    input.nextTick,
  );
  if (resolution.card) input.defender.card = resolution.card;
  addSkillCharge(input.defender, EPlayerSkill.TANK_TACKLE, 25);
  consumeSkillCharge(input.defender, skill);

  return toResolvedTackleAction(resolution, evaluation, skill);
}

function getTacklePlayerTargets(input: {
  defender: InternalLineupPlayer;
  actor: InternalLineupPlayer;
  ball: TrajectoryPoint;
  positionState: PositionState;
  resolution: {
    outcome: TackleOutcome;
    style: TackleStyle;
    target: TrajectoryPoint;
  };
}) {
  const targets = new Map<number, SetPiecePlayerTarget>();
  const defenderPosition = getPlayerPosition(input.positionState, input.defender);
  const actorPosition = getPlayerPosition(input.positionState, input.actor);
  const contactPoint = input.resolution.outcome === "beaten" ? actorPosition : input.ball;
  const defenderTravel = input.resolution.style === "sliding" ? 5.4 : 2.8;
  const separationX = actorPosition.x - defenderPosition.x;
  const separationY = actorPosition.y - defenderPosition.y;
  const separationLength = Math.hypot(separationX, separationY);
  const fallbackDirection = attackDirection(input.actor.side);
  const staggerDistance =
    input.resolution.outcome === "won"
      ? 2.6
      : input.resolution.outcome === "loose_ball"
        ? 2.2
        : input.resolution.outcome === "foul"
          ? 1.4
          : 0;
  const actorRecoveryTarget = {
    x: clamp(
      actorPosition.x +
        (separationLength > 0.01 ? separationX / separationLength : 0) * staggerDistance,
      0,
      100,
    ),
    y: clamp(
      actorPosition.y +
        (separationLength > 0.01 ? separationY / separationLength : fallbackDirection) *
          staggerDistance,
      0,
      100,
    ),
  };

  targets.set(input.defender.userPlayerId, {
    // Do not separate the bodies at contact: a defender may overlap or travel
    // through the carrier during a physical challenge.
    target: moveToward(defenderPosition, contactPoint, defenderTravel),
    intent: "press",
    aiState: "TACKLE_COMMIT",
  });
  targets.set(input.actor.userPlayerId, {
    target:
      input.resolution.outcome === "beaten"
        ? moveToward(actorPosition, input.resolution.target, 4.2)
        : actorRecoveryTarget,
    intent: input.resolution.outcome === "beaten" ? "run" : "recover",
    aiState: input.resolution.outcome === "beaten" ? "DRIBBLE" : "TACKLE_RECOVERY",
  });

  return targets;
}

function toResolvedTackleAction(
  resolution: TackleResolution,
  evaluation: TackleEvaluation,
  skill: EPlayerSkill | null,
) {
  const styleLabel = resolution.style === "sliding" ? "xoac bong" : "tac bong";
  const outcomeLabel: Record<TackleOutcome, string> = {
    won: `${styleLabel} va doat bong`,
    loose_ball: `${styleLabel} lam bong bat ra`,
    foul: `${styleLabel} pham loi${resolution.card ? `, nhan the ${resolution.card}` : ""}`,
    beaten: `${styleLabel} hut va bi vuot qua`,
  };

  return {
    event:
      resolution.outcome === "foul"
        ? EMatchEvent.FOUL
        : resolution.style === "sliding"
          ? EMatchEvent.SLIDE_TACKLE
          : EMatchEvent.TACKLE,
    label:
      skill === EPlayerSkill.TANK_TACKLE && resolution.outcome !== "foul"
        ? `dung ${getSkillLabel(skill)} ${outcomeLabel[resolution.outcome]}`
        : outcomeLabel[resolution.outcome],
    target: resolution.target,
    outcome: resolution.outcome,
    style: resolution.style,
    card: resolution.card,
    isFoul: resolution.outcome === "foul",
    skill,
    skillLabel: skill ? getSkillLabel(skill) : null,
    distanceToCarrierMeters: evaluation.distanceToCarrierMeters,
    ballDistanceAtChallenge: evaluation.distanceToBallMeters,
    approachDot: evaluation.approachDot,
    closingSpeedMetersPerSecond: evaluation.closingSpeedMetersPerSecond,
    successChance: resolution.successChance,
    foulChance: resolution.foulChance,
  };
}

function resolveDebugShotAction(
  input: {
    shooter: InternalLineupPlayer;
    attacking: InternalLineupPlayer[];
    defending: InternalLineupPlayer[];
    possession: Side;
    ball: TrajectoryPoint;
    previousPositionState: PositionState;
    nextTick: number;
    latestEvent: EMatchEvent | null;
    forcedShotStyle?: AttackingShotStyle;
    /** xG the utility AI estimated for this shot; anchors the goal chance (plan.md 1.3). */
    forcedExpectedGoal?: number;
  },
  canReleaseBall = true,
): {
  event: EMatchEvent;
  label: string;
  target: TrajectoryPoint;
  ballPath: TrajectoryPoint[];
  shotQuality: number;
  distanceToGoal: number;
  isGoal: boolean;
  keeper: InternalLineupPlayer;
  skill: EPlayerSkill | null;
  skillLabel: string | null;
  shotMetadata: ShotMetadata;
  keeperAction: KeeperReactionAction | null;
  forceAttachBall?: boolean;
  forceLooseBall?: boolean;
  durationMsOverride?: number;
} | null {
  if (!canReleaseBall) {
    return null;
  }

  if (normalizeRole(input.shooter.role) === "GK") {
    return null;
  }

  const keeper = input.defending.find((player) => player.role === "GK") ?? input.defending[0];
  const attackDirectionValue = attackDirection(input.possession);
  const goalY = input.possession === "home" ? 4 : 96;
  const role = normalizeRole(input.shooter.role);
  const shootBias = getClampedPlayerAiTendency(input.shooter, "shootBias", 1, 0.65, 1.8);
  const passBias = getClampedPlayerAiTendency(input.shooter, "passBias", 1, 0.45, 1.4);
  const riskTaking = getClampedPlayerAiTendency(input.shooter, "riskTaking", 0.5, 0, 1);
  const goalCenter = { x: 50, y: goalY };
  const distanceToGoal = pitchDistanceMeters(input.ball, goalCenter);
  const keeperPosition = getPlayerPosition(input.previousPositionState, keeper);
  const pressure = evaluateBallPressure({
    actor: input.shooter,
    defending: input.defending,
    ball: input.ball,
    possession: input.possession,
    previousPositionState: input.previousPositionState,
  });
  const forwardCarrySpace = evaluateForwardCarrySpace({
    actor: input.shooter,
    defending: input.defending,
    ball: input.ball,
    possession: input.possession,
    previousPositionState: input.previousPositionState,
  });
  const angleScore = evaluateShotAngle(input.ball, input.possession);
  const baseMaxShotDistance = getRoleMaxShotDistance(role, false);
  const centralPenalty = clamp(Math.abs(input.ball.x - goalCenter.x) / 40, 0, 0.22);
  const composurePenalty = pressure.distance <= 2.5 ? 0.18 : pressure.score * 0.08;
  const pressureUrgency = pressure.distance <= 3.2 && distanceToGoal <= 24 ? 0.08 : 0;
  const roleConfidence = role === "ST" ? 0.16 : role === "W" ? 0.1 : role === "CM" ? 0.05 : 0;
  const aiShotConfidence = clamp((shootBias - 1) * 0.12 + (riskTaking - 0.5) * 0.06, -0.05, 0.14);
  const closeRangeBonus = distanceToGoal <= 18 ? 0.22 : distanceToGoal <= 26 ? 0.14 : 0;
  const decisionRoll =
    ((input.nextTick * 23 + input.shooter.userPlayerId * 17 + Math.round(input.ball.x * 3)) % 100) /
    100;
  const skillRandom = createDeterministicSkillRandom(input.nextTick, input.shooter.userPlayerId);
  const shootSkillChargeMultiplier = getClampedPlayerAiTendency(
    input.shooter,
    "shootSkillChargeMultiplier",
    1,
    0.6,
    2,
  );
  const skill = getChargedSkill(input.shooter, "shoot");
  const hasThunderShot = skill === EPlayerSkill.SHOOT_THUNDER;
  const hasKaiserShot = skill === EPlayerSkill.KAISER_SHOT;
  const hasPowerShotSkill = hasThunderShot || hasKaiserShot;
  const unmarkedSpace = clamp((pressure.distance - 6) / 12, 0, 1);
  const tightMarkPenalty = clamp((3.2 - pressure.distance) / 3.2, 0, 1);
  const crowdPenalty = clamp((pressure.nearbyCount - 1) * 0.05, 0, 0.16);
  const effectivePressure = {
    ...pressure,
    distance: pressure.distance + (hasThunderShot ? 1.8 : hasKaiserShot ? 1.2 : 0),
    score: clamp(
      pressure.score * (hasThunderShot ? 0.68 : hasKaiserShot ? 0.76 : 1) -
        unmarkedSpace * 0.1 +
        crowdPenalty,
      0,
      1,
    ),
  };
  const technicalRangeAdjustment = clamp((input.shooter.raw.stats.shoot - 72) / 14, -2, 2);
  const tendencyRangeAdjustment = clamp((shootBias - 1) * 1.8 + (riskTaking - 0.5) * 0.8, -1, 2);
  const maxShotDistance = clamp(
    getRoleMaxShotDistance(role, hasPowerShotSkill) +
      technicalRangeAdjustment +
      tendencyRangeAdjustment,
    10,
    hasPowerShotSkill ? 30 : 27,
  );
  const distanceScore = getShotDistanceDecisionScore(distanceToGoal, maxShotDistance);
  const locationScore = clamp(distanceScore * 0.78 + angleScore * 0.22, 0, 1);
  const shotType = input.forcedShotStyle
    ? mapUtilityShotType(input.forcedShotStyle, hasThunderShot, hasKaiserShot)
    : chooseShotType({
        shooter: input.shooter,
        role,
        ball: input.ball,
        possession: input.possession,
        keeperPosition,
        pressure: effectivePressure,
        distanceToGoal,
        angleScore,
        latestEvent: input.latestEvent,
        hasThunderShot,
        hasKaiserShot,
        random: skillRandom,
      });
  const targetSelection = chooseShotTargetPlan({
    shooter: input.shooter,
    defending: input.defending,
    possession: input.possession,
    ball: input.ball,
    previousPositionState: input.previousPositionState,
    keeperPosition,
    shotType,
    pressure: effectivePressure,
    distanceToGoal,
    angleScore,
    random: skillRandom,
  });
  const lane = targetSelection.lane;
  const targetScoreBonus = clamp((targetSelection.score - 0.45) * 0.16, -0.04, 0.08);
  const unmarkedShotBonus = clamp(unmarkedSpace * (distanceToGoal <= 24 ? 0.16 : 0.1), 0, 0.16);
  const closePressureShotPenalty = clamp(tightMarkPenalty * 0.14 + crowdPenalty * 0.7, 0, 0.22);
  const rawShotQuality = clamp(
    distanceScore * 0.38 +
      angleScore * 0.28 +
      lane.score * 0.22 +
      targetScoreBonus +
      roleConfidence +
      aiShotConfidence +
      closeRangeBonus -
      centralPenalty -
      closePressureShotPenalty -
      composurePenalty * (hasPowerShotSkill ? 0.62 : 1) +
      unmarkedShotBonus +
      (hasThunderShot ? 0.07 : hasKaiserShot ? 0.06 : 0) +
      pressureUrgency,
    0,
    1,
  );
  const shotQuality = clamp(rawShotQuality * (0.28 + locationScore * 0.72), 0, 1);
  const betterChance = evaluateBetterShotPass({
    shooter: input.shooter,
    attacking: input.attacking,
    defending: input.defending,
    ball: input.ball,
    possession: input.possession,
    previousPositionState: input.previousPositionState,
    currentShotQuality: shotQuality,
  });
  const betterPassMargin = 0.2 + clamp((shootBias - passBias) * 0.12, -0.08, 0.16);
  const betterPassAvailable = betterChance.score > shotQuality + betterPassMargin;
  const blockedLane =
    lane.distance < (hasThunderShot ? 3.1 : 4.1) &&
    lane.blockerDistanceToBall < (hasThunderShot ? 13 : 17);
  const emergencyShot =
    pressure.distance <= 2.6 && distanceToGoal <= 18 && lane.score >= 0.2 && angleScore >= 0.3;
  const cadenceWindow = input.nextTick % SHOT_CADENCE_TICKS === 0;
  const closeRangeShot =
    distanceToGoal <= 17 &&
    locationScore >= 0.5 &&
    (shotQuality >= 0.3 || decisionRoll < shotQuality * 0.9 * shootBias);
  const standardShot =
    distanceToGoal <= 20.5 &&
    locationScore >= 0.48 &&
    lane.score >= 0.28 &&
    (shotQuality >= 0.54 || decisionRoll < shotQuality * 0.42 * shootBias);
  const selectiveLongShot =
    distanceToGoal > 20.5 &&
    distanceToGoal <= Math.min(maxShotDistance, 24) &&
    locationScore >= 0.5 &&
    angleScore >= 0.58 &&
    lane.score >= 0.62 &&
    pressure.distance >= 5 &&
    shotQuality >= 0.65 &&
    decisionRoll < shotQuality * 0.08 * shootBias;
  const powerSkillLongShot =
    hasPowerShotSkill &&
    distanceToGoal > 21 &&
    distanceToGoal <= maxShotDistance &&
    locationScore >= 0.42 &&
    angleScore >= 0.52 &&
    lane.score >= 0.5 &&
    pressure.distance >= 4 &&
    shotQuality >= 0.58 &&
    decisionRoll < shotQuality * (distanceToGoal <= 24 ? 0.18 : 0.08) * shootBias;
  const positionAllowsShot =
    emergencyShot ||
    closeRangeShot ||
    (cadenceWindow && (standardShot || selectiveLongShot || powerSkillLongShot));
  const preferredFinishingDistance =
    (role === "ST" ? 13.5 : role === "W" ? 15 : 14.5) + (hasPowerShotSkill ? 2.5 : 0);
  const openPathToBetterShot =
    !emergencyShot &&
    distanceToGoal > preferredFinishingDistance + 1.5 &&
    forwardCarrySpace >= 0.46 &&
    pressure.frontDistance >= 6 &&
    pressure.frontNearbyCount <= 1;
  // The utility AI decides when to shoot; the resolver only re-checks the
  // shared role range (match-shot-range.util.ts) with a small margin for
  // ratings the AI derives differently.
  const sharedShotRange = getShotRangeMeters({
    role: input.shooter.role,
    longShots: input.shooter.raw.stats.shoot * 0.7 + input.shooter.raw.stats.longPass * 0.3,
    hasPowerShotSkill,
  });
  const shouldShoot = input.forcedShotStyle
    ? distanceToGoal <= sharedShotRange + 3 && (!blockedLane || lane.score >= 0.12)
    : distanceToGoal <= maxShotDistance &&
      positionAllowsShot &&
      !openPathToBetterShot &&
      (!blockedLane || hasThunderShot) &&
      (!betterPassAvailable ||
        emergencyShot ||
        shotQuality >= betterChance.score + 0.08 - clamp((shootBias - 1) * 0.08, 0, 0.1));

  const blockedInRange =
    Boolean(input.forcedShotStyle) &&
    distanceToGoal <= sharedShotRange + 3 &&
    blockedLane &&
    lane.score < 0.12;
  if (blockedInRange) {
    // A shot into a defender is a blocked shot, not a cancelled one: it counts
    // as an attempt and the deflection becomes a loose ball (plan.md 1.3).
    addSkillCharge(input.shooter, EPlayerSkill.SHOOT_THUNDER, Math.round(12 * shootSkillChargeMultiplier));
    addSkillCharge(input.shooter, EPlayerSkill.KAISER_SHOT, Math.round(10 * shootSkillChargeMultiplier));
    const blocker = findShotBlocker({
      defending: input.defending,
      previousPositionState: input.previousPositionState,
      from: input.ball,
      to: targetSelection.metadata.finalTargetAfterError,
    });
    const blockerPosition = blocker
      ? getPlayerPosition(input.previousPositionState, blocker)
      : moveToward(input.ball, targetSelection.metadata.finalTargetAfterError, 4);
    const deflection = {
      x: clamp(blockerPosition.x + (skillRandom() - 0.5) * 6, 5, 95),
      y: clamp(blockerPosition.y - attackDirectionValue * (0.8 + skillRandom() * 2.5), 5, 95),
    };
    return {
      event: EMatchEvent.BLOCK,
      label: blocker ? `bi ${blocker.shortName} chan` : "bi chan",
      target: deflection,
      ballPath: buildShotBallPath({
        from: input.ball,
        aimTarget: targetSelection.metadata.finalTargetAfterError,
        impactTarget: blockerPosition,
        endTarget: deflection,
        possession: input.possession,
        outcome: "save",
        shotType,
        skill: null,
        random: skillRandom,
      }),
      shotQuality,
      distanceToGoal,
      isGoal: false,
      keeper,
      skill: null,
      skillLabel: null,
      shotMetadata: {
        ...targetSelection.metadata,
        isOnTarget: false,
        isSaveable: false,
        missReason: "blocked",
        goalkeeperAction: "none",
        goalkeeperTarget: null,
      },
      keeperAction: null,
      forceLooseBall: true,
    };
  }

  if (!shouldShoot) {
    return null;
  }

  addSkillCharge(
    input.shooter,
    EPlayerSkill.SHOOT_THUNDER,
    Math.round(25 * shootSkillChargeMultiplier),
  );
  addSkillCharge(
    input.shooter,
    EPlayerSkill.KAISER_SHOT,
    Math.round(22 * shootSkillChargeMultiplier),
  );

  const shooterQuality =
    input.shooter.raw.stats.shoot * 0.5 +
    input.shooter.raw.stats.dribbling * 0.16 +
    input.shooter.raw.stats.vision * 0.08;
  const keeperQuality =
    keeper.raw.stats.gkKeeping * 0.44 +
    keeper.raw.stats.gkReflex * 0.34 +
    keeper.raw.stats.gkDiving * 0.22;
  const activation = skill
    ? resolveSkillActivation(skill, createSkillContext(input.shooter, keeper, keeper, skillRandom))
    : null;
  const longShotPenalty = clamp((distanceToGoal - baseMaxShotDistance + 4) / 18, 0, 0.42);
  const blockedPenalty = clamp((8 - lane.distance) / 14, 0, 0.18);
  const unmarkedGoalBonus =
    clamp(
      unmarkedSpace * (distanceToGoal <= 18 ? 0.18 : distanceToGoal <= 26 ? 0.12 : 0.06),
      0,
      0.18,
    ) + (pressure.nearbyCount === 0 && distanceToGoal <= 24 ? 0.05 : 0);
  const pressureGoalPenalty = clamp(tightMarkPenalty * 0.12 + crowdPenalty * 0.85, 0, 0.24);
  const skillGoalBonus =
    skill === EPlayerSkill.SHOOT_THUNDER
      ? 0.16 + clamp((activation?.attackBonus ?? 0) / 260, 0, 0.08)
      : skill === EPlayerSkill.KAISER_SHOT
        ? 0.14 + clamp((activation?.attackBonus ?? 0) / 280, 0, 0.08)
        : 0;
  const qualityEdge = clamp(
    (shooterQuality + (activation?.attackBonus ?? 0) - keeperQuality + 20) / 140,
    0,
    hasPowerShotSkill ? 0.38 : 0.24,
  );
  const goalChance = clamp(
    targetSelection.metadata.expectedGoalValue +
      shotQuality * 0.18 +
      qualityEdge +
      unmarkedGoalBonus +
      skillGoalBonus -
      pressureGoalPenalty -
      composurePenalty * (hasPowerShotSkill ? 0.24 : 0.42) -
      longShotPenalty * (hasPowerShotSkill ? 0.5 : 0.9) -
      blockedPenalty * (hasThunderShot ? 0.72 : hasKaiserShot ? 0.65 : 1.12),
    targetSelection.metadata.isOnTarget ? 0.02 : 0,
    hasThunderShot
      ? distanceToGoal > 38
        ? 0.22
        : distanceToGoal > 28
          ? 0.42
          : 0.72
      : hasKaiserShot
        ? distanceToGoal > 36
          ? 0.2
          : distanceToGoal > 28
            ? 0.38
            : 0.68
        : distanceToGoal > 30
          ? 0.08
          : distanceToGoal > 24
            ? 0.18 + unmarkedGoalBonus * 0.35
            : 0.46 + unmarkedGoalBonus * 0.45,
  );
  const goalRoll =
    ((input.nextTick * 31 + input.shooter.userPlayerId * 29 + keeper.userPlayerId * 13) % 100) /
    100;
  // When the utility AI chose the shot, the goal chance comes from its xG so
  // decisions and outcomes agree: P(goal) ≈ xG over many shots. Only on-target
  // shots can score, hence the division by the expected on-target share.
  const anchoredGoalChance =
    input.forcedExpectedGoal != null
      ? clamp(
          (input.forcedExpectedGoal / SHOT_CONVERSION_BALANCE.expectedOnTargetShare) *
            clamp(
              1 + (shooterQuality - keeperQuality) / SHOT_CONVERSION_BALANCE.qualityScale,
              0.75,
              1.3,
            ) +
            skillGoalBonus * SHOT_CONVERSION_BALANCE.skillBonusShare,
          0.02,
          SHOT_CONVERSION_BALANCE.maxGoalChance,
        )
      : goalChance;
  const effectiveGoalChance = targetSelection.metadata.isOnTarget ? anchoredGoalChance : 0;
  const kaiserFreezeChance =
    hasKaiserShot && targetSelection.metadata.isOnTarget
      ? clamp(
          0.08 +
            targetSelection.metadata.saveDifficulty * 0.18 +
            clamp((shooterQuality - keeperQuality + 12) / 240, 0, 0.1),
          0.08,
          0.34,
        )
      : 0;
  const kaiserFreezeRoll =
    ((input.nextTick * 47 + input.shooter.userPlayerId * 19 + keeper.userPlayerId * 17) % 100) /
    100;
  const keeperFrozenByKaiser =
    hasKaiserShot && goalRoll >= effectiveGoalChance && kaiserFreezeRoll < kaiserFreezeChance;
  const isGoal = goalRoll < effectiveGoalChance || keeperFrozenByKaiser;
  const goalKeeperAction = buildKeeperReactionAction({
    keeper,
    keeperPosition,
    shotTarget: targetSelection.metadata.finalTargetAfterError,
    possession: input.possession,
    outcome: "dive",
  });

  if (isGoal) {
    return {
      event: EMatchEvent.GOAL,
      label: getShotLabel(shotType, "goal", distanceToGoal),
      target: targetSelection.metadata.finalTargetAfterError,
      ballPath: buildShotBallPath({
        from: input.ball,
        aimTarget: targetSelection.metadata.finalTargetAfterError,
        endTarget: targetSelection.metadata.finalTargetAfterError,
        possession: input.possession,
        outcome: "goal",
        shotType,
        skill,
        random: skillRandom,
      }),
      shotQuality,
      distanceToGoal,
      isGoal: true,
      keeper,
      skill,
      skillLabel: skill ? getSkillLabel(skill) : null,
      keeperAction: keeperFrozenByKaiser ? null : goalKeeperAction,
      durationMsOverride: getMatchActionDurationMs({
        kind: "shot",
        distance: distanceToGoal,
        style: shotType,
        hasSkill: skill != null,
        outcome: "goal",
      }),
      shotMetadata: {
        ...targetSelection.metadata,
        expectedGoalValue: effectiveGoalChance,
        difficulty: clamp(targetSelection.metadata.difficulty + qualityEdge * 0.35, 0, 1),
        goalkeeperAction: keeperFrozenByKaiser ? "none" : "dive",
        goalkeeperTarget: keeperFrozenByKaiser ? keeperPosition : goalKeeperAction.target,
      },
    };
  }

  const savePoint = {
    x: clamp(
      lerp(targetSelection.metadata.finalTargetAfterError.x, keeperPosition.x, 0.22),
      36,
      64,
    ),
    y: clamp(goalY - attackDirectionValue * 4.8, 5, 95),
  };
  const parryPoint = getKeeperParryTarget({
    savePoint,
    ball: input.ball,
    possession: input.possession,
    nextTick: input.nextTick,
  });
  const isKeeperSave = targetSelection.metadata.isOnTarget;
  const catchRoll =
    ((input.nextTick * 43 + input.shooter.userPlayerId * 7 + keeper.userPlayerId * 31) % 100) / 100;
  const keeperCatchChance =
    calculateKeeperCatchChance({
      keeper,
      shooterQuality,
      keeperQuality,
      saveDifficulty: targetSelection.metadata.saveDifficulty,
      shotType,
      shotSpeed: targetSelection.metadata.shotSpeed,
      finalTarget: targetSelection.metadata.finalTargetAfterError,
    }) * (hasThunderShot ? 0.55 : hasKaiserShot ? 0.45 : 1);
  const isCaught = isKeeperSave && catchRoll < keeperCatchChance;
  const target = isKeeperSave
    ? isCaught
      ? savePoint
      : parryPoint
    : targetSelection.metadata.finalTargetAfterError;
  const keeperAction = isKeeperSave
    ? buildKeeperReactionAction({
        keeper,
        keeperPosition,
        shotTarget: savePoint,
        possession: input.possession,
        outcome: isCaught ? "catch" : "parry",
      })
    : goalKeeperAction;

  return {
    event: isKeeperSave ? EMatchEvent.GOALKEEPER_SAVE : EMatchEvent.SHOOT,
    label: isCaught
      ? getShotLabel(shotType, "catch", distanceToGoal)
      : getShotLabel(shotType, isKeeperSave ? "save" : "miss", distanceToGoal),
    target,
    ballPath: buildShotBallPath({
      from: input.ball,
      aimTarget: targetSelection.metadata.finalTargetAfterError,
      impactTarget: isKeeperSave ? savePoint : undefined,
      endTarget: target,
      possession: input.possession,
      outcome: isKeeperSave ? "save" : "miss",
      shotType,
      skill,
      random: skillRandom,
    }),
    shotQuality,
    distanceToGoal,
    isGoal: false,
    keeper,
    skill,
    skillLabel: skill ? getSkillLabel(skill) : null,
    keeperAction,
    forceAttachBall: isCaught,
    durationMsOverride: getMatchActionDurationMs({
      kind: "shot",
      distance: distanceToGoal,
      style: shotType,
      hasSkill: skill != null,
      outcome: isCaught ? "catch" : isKeeperSave ? "save" : "miss",
    }),
    shotMetadata: {
      ...targetSelection.metadata,
      expectedGoalValue: effectiveGoalChance,
      isSaveable: isKeeperSave,
      goalkeeperAction: isCaught ? "catch" : isKeeperSave ? "parry" : "dive",
      goalkeeperTarget: keeperAction.target,
    },
  };
}

export const SKILL_CHARGE_BALANCE = Object.freeze({
  /** Passive build-up of shooting skills (charge points per second, ≈ a third of a match to fill). */
  passiveShootChargePerSecond: 1.2,
  /** Passive build-up of Tank Tackle; committed tackles add 25 more each. */
  passiveTackleChargePerSecond: 0.8,
  /** Forward progress (pitch units) that makes a short pass worth an Eagle Eye. */
  eagleEyeMinProgress: 12,
});

function isEagleEyeWorthyPass(input: {
  passStyle: PassStyle;
  from: TrajectoryPoint;
  to: TrajectoryPoint;
  possession: Side;
}) {
  if (["through", "long", "switch", "lob", "cross"].includes(input.passStyle)) return true;
  const progress = (input.to.y - input.from.y) * attackDirection(input.possession);
  return progress >= SKILL_CHARGE_BALANCE.eagleEyeMinProgress;
}

export const TAKE_ON_BALANCE = Object.freeze({
  /** A facing defender this close to the ball (pitch units, ≈ 4–6 m) must contest it. */
  duelDistanceUnits: 6,
  /** A pressing defender this close to the ball (≈ 2–3 m) must challenge, from any angle. */
  presserDuelDistanceUnits: 3.2,
  /** A presser this close to a passer may challenge before the release… */
  releaseChallengeDistanceUnits: 3,
  /** …with this probability (the release is usually quicker). */
  releaseChallengeChance: 0.5,
});

export const SHOT_CONVERSION_BALANCE = Object.freeze({
  /** Expected share of non-blocked shots on target; P(goal | on target) = xG / share. */
  expectedOnTargetShare: 0.47,
  /** Shooter-vs-keeper rating gap (points) that moves the chance by 100 %. */
  qualityScale: 120,
  /** Share of the old power-shot skill bonus kept on top of xG. */
  skillBonusShare: 0.6,
  maxGoalChance: 0.92,
  /** Aim error added per metre of distance (pitch units). */
  errorPerMeter: 0.1,
});

function findShotBlocker(input: {
  defending: InternalLineupPlayer[];
  previousPositionState: PositionState;
  from: TrajectoryPoint;
  to: TrajectoryPoint;
}): InternalLineupPlayer | null {
  return (
    input.defending
      .filter((player) => player.role !== "GK")
      .map((player) => {
        const position = getPlayerPosition(input.previousPositionState, player);
        return {
          player,
          lane: distanceToSegment(position, input.from, input.to),
          ball: distance(position, input.from),
        };
      })
      .filter((item) => item.ball < 17)
      .sort((left, right) => left.lane - right.lane || left.ball - right.ball)[0]?.player ?? null
  );
}

function getRoleMaxShotDistance(
  role: ReturnType<typeof normalizeRole>,
  hasPowerShotSkill: boolean,
) {
  const normal =
    role === "ST"
      ? 25
      : role === "W"
        ? 23
        : role === "CM"
          ? 22
          : role === "DM"
            ? 20
            : role === "FB"
              ? 19
              : role === "CB"
                ? 18
                : 10;

  return hasPowerShotSkill ? Math.min(29.5, normal + 4.5) : normal;
}

function getShotDistanceDecisionScore(distanceToGoal: number, maxShotDistance: number) {
  const closeRangeMeters = 14;
  const range = Math.max(8, maxShotDistance - closeRangeMeters + 3);
  const rangeProgress = clamp((distanceToGoal - closeRangeMeters) / range, 0, 1);

  return clamp(1 - Math.pow(rangeProgress, 1.15), 0, 1);
}

function evaluateBetterShotPass(input: {
  shooter: InternalLineupPlayer;
  attacking: InternalLineupPlayer[];
  defending: InternalLineupPlayer[];
  ball: TrajectoryPoint;
  possession: Side;
  previousPositionState: PositionState;
  currentShotQuality: number;
}) {
  const goalY = input.possession === "home" ? 4 : 96;
  const goalCenter = { x: 50, y: goalY };
  const candidates = input.attacking.filter(
    (player) =>
      player.userPlayerId !== input.shooter.userPlayerId && normalizeRole(player.role) !== "GK",
  );

  return candidates.reduce(
    (best, teammate) => {
      const teammatePosition =
        input.previousPositionState.players.get(teammate.userPlayerId) ?? teammate.anchors;
      const role = normalizeRole(teammate.role);
      const teammateDistance = pitchDistanceMeters(teammatePosition, goalCenter);
      const maxDistance = getRoleMaxShotDistance(role, false) + 1.5;
      if (teammateDistance > maxDistance) return best;

      const passLane = evaluatePassLane({
        from: input.ball,
        to: teammatePosition,
        defending: input.defending,
        previousPositionState: input.previousPositionState,
      });
      const shotLane = evaluateShotLane({
        from: teammatePosition,
        to: goalCenter,
        defending: input.defending,
        previousPositionState: input.previousPositionState,
      });
      const availability = evaluateTeammateAvailability({
        receiver: teammate,
        target: teammatePosition,
        defending: input.defending,
        previousPositionState: input.previousPositionState,
      });
      const angle = evaluateShotAngle(teammatePosition, input.possession);
      const distanceValue = clamp((maxDistance + 4 - teammateDistance) / maxDistance, 0, 1);
      const centralBonus = clamp((18 - Math.abs(teammatePosition.x - 50)) / 18, 0, 0.16);
      const value = clamp(
        distanceValue * 0.34 +
          angle * 0.24 +
          shotLane.score * 0.18 +
          passLane.score * 0.14 +
          availability * 0.16 +
          centralBonus,
        0,
        1,
      );

      return value > best.score ? { score: value, receiver: teammate } : best;
    },
    { score: 0, receiver: null as InternalLineupPlayer | null },
  );
}

function createDeterministicSkillRandom(tick: number, playerId: number) {
  let seed = Math.max(1, Math.floor(tick * 1103515245 + playerId * 12345));
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

function isPenaltyFoul(possession: Side, spot: TrajectoryPoint) {
  const inPenaltyWidth = spot.x >= 20 && spot.x <= 80;
  const inPenaltyDepth = possession === "home" ? spot.y <= 22 : spot.y >= 78;
  return inPenaltyWidth && inPenaltyDepth;
}

function getPenaltySpot(possession: Side): TrajectoryPoint {
  return { x: 50, y: possession === "home" ? 12 : 88 };
}

function choosePenaltyTaker(lineup: InternalLineupPlayer[]) {
  return (
    lineup
      .filter((player) => player.role !== "GK")
      .map((player) => ({
        player,
        score:
          player.raw.stats.shoot * 0.52 +
          player.raw.stats.balance * 0.18 +
          player.raw.stats.dribbling * 0.16 +
          player.raw.stats.vision * 0.08 +
          (normalizeRole(player.role) === "ST" ? 10 : normalizeRole(player.role) === "W" ? 5 : 0),
      }))
      .sort((left, right) => right.score - left.score)[0]?.player ?? null
  );
}

function chooseFreeKickTaker(
  lineup: InternalLineupPlayer[],
  spot: TrajectoryPoint,
  positionState: PositionState,
) {
  const side = lineup[0]?.side ?? "home";
  const shootingRange = distanceToAttackingGoal(side, spot) <= 34;

  return (
    lineup
      .filter((player) => player.role !== "GK")
      .map((player) => {
        const playerPosition = getPlayerPosition(positionState, player);
        const technique = shootingRange
          ? player.raw.stats.shoot * 0.52 +
            player.raw.stats.vision * 0.2 +
            player.raw.stats.balance * 0.14 +
            player.raw.stats.dribbling * 0.14
          : player.raw.stats.longPass * 0.42 +
            player.raw.stats.pass * 0.34 +
            player.raw.stats.vision * 0.24;
        const proximity = clamp(18 - pitchDistanceMeters(playerPosition, spot), -10, 18);

        return { player, score: technique + proximity * 0.7 };
      })
      .sort((left, right) => right.score - left.score)[0]?.player ?? lineup[0]
  );
}

function findNearestOutfieldPlayer(
  lineup: InternalLineupPlayer[],
  spot: TrajectoryPoint,
  positionState: PositionState,
) {
  return (
    lineup
      .filter((player) => player.role !== "GK")
      .map((player) => ({
        player,
        distance: pitchDistanceMeters(getPlayerPosition(positionState, player), spot),
      }))
      .sort((left, right) => left.distance - right.distance)[0]?.player ?? null
  );
}

function shouldTakeQuickFreeKick(input: {
  possession: Side;
  spot: TrajectoryPoint;
  taker: InternalLineupPlayer | null;
  positionState: PositionState;
}) {
  if (!input.taker) return false;

  return (
    distanceToAttackingGoal(input.possession, input.spot) >=
      QUICK_FREE_KICK_MIN_GOAL_DISTANCE_METERS &&
    pitchDistanceMeters(getPlayerPosition(input.positionState, input.taker), input.spot) <=
      QUICK_FREE_KICK_MAX_TAKER_DISTANCE_METERS
  );
}

function resolvePenaltyKickAction(input: {
  taker: InternalLineupPlayer;
  defending: InternalLineupPlayer[];
  possession: Side;
  nextTick: number;
}): {
  event: EMatchEvent.GOAL | EMatchEvent.GOALKEEPER_SAVE | EMatchEvent.SHOOT;
  label: string;
  target: TrajectoryPoint;
  ballPath: TrajectoryPoint[];
  nextOwner: InternalLineupPlayer;
  nextPossession: Side;
  highlightSide: Side;
  secondaryPlayerId: number | null;
  keeper: InternalLineupPlayer;
  isGoal: boolean;
} {
  const keeper = input.defending.find((player) => player.role === "GK") ?? input.defending[0];
  const spot = getPenaltySpot(input.possession);
  const goalY = input.possession === "home" ? 4 : 96;
  const random = createDeterministicSkillRandom(input.nextTick, input.taker.userPlayerId);
  const keeperRandom = createDeterministicSkillRandom(input.nextTick + 7, keeper.userPlayerId);
  const shooterQuality =
    input.taker.raw.stats.shoot * 0.58 +
    input.taker.raw.stats.balance * 0.18 +
    input.taker.raw.stats.dribbling * 0.14 +
    input.taker.raw.stats.vision * 0.1;
  const keeperQuality =
    keeper.raw.stats.gkKeeping * 0.42 +
    keeper.raw.stats.gkReflex * 0.32 +
    keeper.raw.stats.gkDiving * 0.18 +
    keeper.raw.stats.gkReach * 0.08;
  const sideTargets = [42.6, 46.8, 53.2, 57.4];
  const targetX = sideTargets[Math.floor(random() * sideTargets.length)] ?? 50;
  const target = { x: targetX, y: goalY };
  const missChance = clamp(0.18 - shooterQuality / 520, 0.04, 0.14);
  const saveChance = clamp(0.15 + (keeperQuality - shooterQuality + 10) / 360, 0.08, 0.34);
  const roll = random();

  if (roll < missChance) {
    const missSide = targetX < 50 ? -1 : 1;
    const missTarget = {
      x: clamp(targetX + missSide * (5 + random() * 4), -3, 103),
      y: goalY + attackDirection(input.possession) * (2.5 + random() * 3),
    };

    return {
      event: EMatchEvent.SHOOT,
      label: "sut penalty ra ngoai",
      target: missTarget,
      ballPath: buildPenaltyBallPath(spot, missTarget, input.possession),
      nextOwner: keeper,
      nextPossession: input.possession === "home" ? "away" : "home",
      highlightSide: input.possession,
      secondaryPlayerId: keeper.userPlayerId,
      keeper,
      isGoal: false,
    };
  }

  if (roll < missChance + saveChance) {
    const keeperSide = keeperRandom() > 0.5 ? 1 : -1;
    const saveTarget = {
      x: clamp(50 + keeperSide * (12 + keeperRandom() * 18), -3, 103),
      y: clamp(goalY + attackDirection(input.possession) * (4 + keeperRandom() * 9), -3, 103),
    };

    return {
      event: EMatchEvent.GOALKEEPER_SAVE,
      label: "sut penalty bi thu mon can pha",
      target: saveTarget,
      ballPath: buildPenaltyBallPath(spot, saveTarget, input.possession),
      nextOwner: keeper,
      nextPossession: input.possession === "home" ? "away" : "home",
      highlightSide: input.possession,
      secondaryPlayerId: keeper.userPlayerId,
      keeper,
      isGoal: false,
    };
  }

  return {
    event: EMatchEvent.GOAL,
    label: "sut penalty ghi ban",
    target,
    ballPath: buildPenaltyBallPath(spot, target, input.possession),
    nextOwner: input.taker,
    nextPossession: input.possession,
    highlightSide: input.possession,
    secondaryPlayerId: keeper.userPlayerId,
    keeper,
    isGoal: true,
  };
}

function buildPenaltyBallPath(
  from: TrajectoryPoint,
  to: TrajectoryPoint,
  possession: Side,
): TrajectoryPoint[] {
  const direction = attackDirection(possession);
  return Array.from({ length: FRAMES_PER_ACTION }, (_, index) => {
    const t = (index + 1) / FRAMES_PER_ACTION;
    const dip = Math.sin(Math.PI * t) * 0.7;
    return {
      x: clamp(lerp(from.x, to.x, t), -4, 104),
      y: clamp(lerp(from.y, to.y, t) - direction * dip, -4, 104),
    };
  });
}

function resolveFreeKickAction(input: {
  taker: InternalLineupPlayer;
  attacking: InternalLineupPlayer[];
  defending: InternalLineupPlayer[];
  ball: TrajectoryPoint;
  possession: Side;
  previousPositionState: PositionState;
  nextTick: number;
  kind?: MatchRestart["kind"];
  wallPlayerIds?: number[];
}): {
  event: EMatchEvent;
  label: string;
  decision: "shoot" | "pass";
  target: TrajectoryPoint;
  ballPath: TrajectoryPoint[];
  nextOwner: InternalLineupPlayer;
  nextPossession: Side;
  secondaryPlayerId: number | null;
  wallPlayerIds: number[];
  distanceToGoal: number;
  isGoal: boolean;
} {
  const goalY = input.possession === "home" ? 4 : 96;
  const distanceToGoal = distanceToAttackingGoal(input.possession, input.ball);
  const keeper = input.defending.find((player) => player.role === "GK") ?? input.defending[0];
  const wall = {
    wallPlayerIds:
      input.wallPlayerIds ??
      selectFreeKickWall({
        defending: input.defending,
        ball: input.ball,
        possession: input.possession,
        previousPositionState: input.previousPositionState,
      }).wallPlayerIds,
  };
  const shotLane = evaluateShotLane({
    from: input.ball,
    to: { x: 50, y: goalY },
    defending: input.defending.filter(
      (player) => !wall.wallPlayerIds.includes(player.userPlayerId),
    ),
    previousPositionState: input.previousPositionState,
  });
  const canShoot =
    input.kind !== "indirect_free_kick" && distanceToGoal <= 34 && distanceToGoal >= 10;
  const shotScore = clamp(
    (34 - distanceToGoal) / 30 +
      input.taker.raw.stats.shoot / 260 +
      input.taker.raw.stats.vision / 360 +
      shotLane.score * 0.18 -
      wall.wallPlayerIds.length * 0.035,
    0,
    1,
  );
  const roll =
    ((input.nextTick * 41 + input.taker.userPlayerId * 23 + wall.wallPlayerIds.length * 7) % 100) /
    100;
  const shouldShoot = canShoot && (distanceToGoal <= 22 || roll < shotScore * 0.72);

  if (shouldShoot) {
    const goalTarget = chooseShotTarget(input.ball, input.possession, input.nextTick);
    const shouldCurveFreeKick =
      wall.wallPlayerIds.length >= 3 &&
      distanceToGoal <= 26 &&
      Math.abs(goalTarget.x - input.ball.x) >= 4;
    const freeKickShotType: ShotType = shouldCurveFreeKick ? "PLACED_SHOT" : "POWER_SHOT";
    const goalChance = clamp(
      0.04 + shotScore * 0.26 - wall.wallPlayerIds.length * 0.025,
      0.02,
      distanceToGoal <= 22 ? 0.32 : 0.18,
    );
    const isGoal = roll < goalChance;
    const saveTarget = {
      x: clamp(lerp(goalTarget.x, keeper.anchors.x, 0.2), 38, 62),
      y: clamp(goalY - attackDirection(input.possession) * 4.5, 5, 95),
    };
    const target = isGoal ? goalTarget : saveTarget;

    return {
      event: isGoal ? EMatchEvent.GOAL : EMatchEvent.GOALKEEPER_SAVE,
      label: isGoal
        ? shouldCurveFreeKick
          ? "sut phat xoay ghi ban"
          : "sut phat cang ghi ban"
        : shouldCurveFreeKick
          ? "sut phat xoay qua hang rao"
          : "sut phat cang qua hang rao",
      decision: "shoot",
      target,
      ballPath: buildShotBallPath({
        from: input.ball,
        aimTarget: goalTarget,
        endTarget: target,
        possession: input.possession,
        outcome: isGoal ? "goal" : "save",
        shotType: freeKickShotType,
        skill: null,
        random: createDeterministicSkillRandom(input.nextTick, input.taker.userPlayerId),
      }),
      nextOwner: isGoal ? input.taker : keeper,
      nextPossession: isGoal ? input.possession : input.possession === "home" ? "away" : "home",
      secondaryPlayerId: keeper.userPlayerId,
      wallPlayerIds: wall.wallPlayerIds,
      distanceToGoal,
      isGoal,
    };
  }

  const receiver =
    input.attacking
      .filter((player) => player.userPlayerId !== input.taker.userPlayerId && player.role !== "GK")
      .map((player) => ({
        player,
        score:
          evaluateTacticalAdvantage({
            receiver: player,
            from: input.ball,
            to: player.anchors,
            possession: input.possession,
          }) + clamp((35 - distance(player.anchors, input.ball)) / 40, 0, 0.4),
      }))
      .sort((left, right) => right.score - left.score)[0]?.player ?? input.taker;
  const passTarget = getDebugPassTarget({
    receiver,
    receiverPreviousPosition:
      input.previousPositionState.players.get(receiver.userPlayerId) ?? receiver.anchors,
    ball: input.ball,
    tick: input.nextTick,
    possession: input.possession,
    preferProgressive: false,
    defending: input.defending,
    previousPositionState: input.previousPositionState,
  });

  return {
    event: EMatchEvent.PASS,
    label:
      input.kind === "indirect_free_kick"
        ? "da phat gian tiep phoi hop"
        : distanceToGoal > 34
          ? "da phat xa trien khai bong"
          : "da phat phoi hop",
    decision: "pass",
    target: passTarget.target,
    ballPath: pathBetween(input.ball, passTarget.target),
    nextOwner: receiver,
    nextPossession: input.possession,
    secondaryPlayerId: receiver.userPlayerId,
    wallPlayerIds: wall.wallPlayerIds,
    distanceToGoal,
    isGoal: false,
  };
}

function getKeeperParryTarget(input: {
  savePoint: TrajectoryPoint;
  ball: TrajectoryPoint;
  possession: Side;
  nextTick: number;
}) {
  const goalY = input.possession === "home" ? 4 : 96;
  const directionFromGoal = input.possession === "home" ? 1 : -1;
  const variant = (input.nextTick + Math.round(input.ball.x * 2)) % 4;

  if (variant === 0) {
    return {
      x: clamp(input.savePoint.x + (input.ball.x < 50 ? -15 : 15), 4.1, 95.9),
      y: clamp(goalY + directionFromGoal * 8, 4.1, 95.9),
    };
  }

  if (variant === 1) {
    return {
      x: clamp(input.savePoint.x + (input.ball.x < 50 ? -24 : 24), 4.1, 95.9),
      y: clamp(input.savePoint.y + directionFromGoal * 3, 4.1, 95.9),
    };
  }

  if (variant === 2) {
    return {
      x: clamp(input.savePoint.x + (input.ball.x < 50 ? -10 : 10), 4.1, 95.9),
      y: clamp(goalY - directionFromGoal * 2.2, 4.1, 95.9),
    };
  }

  return {
    x: clamp(lerp(input.savePoint.x, 50, 0.35), 4.1, 95.9),
    y: clamp(goalY + directionFromGoal * 15, 4.1, 95.9),
  };
}

function selectFreeKickWall(input: {
  defending: InternalLineupPlayer[];
  ball: TrajectoryPoint;
  possession: Side;
  previousPositionState: PositionState;
}) {
  const distanceToGoal = distanceToAttackingGoal(input.possession, input.ball);
  const wallCount =
    distanceToGoal <= 18
      ? 5
      : distanceToGoal <= 24
        ? 4
        : distanceToGoal <= 31
          ? 3
          : distanceToGoal <= 38
            ? 2
            : 0;

  if (wallCount <= 0) return { wallPlayerIds: [] };

  const wallPlayerIds = input.defending
    .filter((player) => player.role !== "GK")
    .map((player) => ({
      player,
      distance: distance(
        input.previousPositionState.players.get(player.userPlayerId) ?? player.anchors,
        input.ball,
      ),
    }))
    .sort((left, right) => left.distance - right.distance)
    .slice(0, wallCount)
    .map((item) => item.player.userPlayerId);

  return { wallPlayerIds };
}

function getFreeKickWallTargets(input: {
  defending: InternalLineupPlayer[];
  ball: TrajectoryPoint;
  possession: Side;
  positionState: PositionState;
  wallPlayerIds?: number[];
}) {
  const selected =
    input.wallPlayerIds ??
    selectFreeKickWall({
      defending: input.defending,
      ball: input.ball,
      possession: input.possession,
      previousPositionState: input.positionState,
    }).wallPlayerIds;
  const targets = new Map<number, TrajectoryPoint>();
  if (!selected.length) return targets;

  const goalY = input.possession === "home" ? 4 : 96;
  const goalVector = {
    x: ((50 - input.ball.x) / PITCH_COORDINATE_MAX) * PITCH_WIDTH_METERS,
    y: ((goalY - input.ball.y) / PITCH_COORDINATE_MAX) * PITCH_LENGTH_METERS,
  };
  const goalVectorLength = Math.max(0.001, Math.hypot(goalVector.x, goalVector.y));
  const directionToGoal = {
    x: goalVector.x / goalVectorLength,
    y: goalVector.y / goalVectorLength,
  };
  const wallCenter = {
    x: input.ball.x + ((directionToGoal.x * 9.15) / PITCH_WIDTH_METERS) * PITCH_COORDINATE_MAX,
    y: input.ball.y + ((directionToGoal.y * 9.15) / PITCH_LENGTH_METERS) * PITCH_COORDINATE_MAX,
  };
  const perpendicular = { x: -directionToGoal.y, y: directionToGoal.x };
  const spacing = 1.75;
  const start = -((selected.length - 1) * spacing) / 2;

  selected.forEach((playerId, index) => {
    const offset = start + index * spacing;
    targets.set(playerId, {
      x: clamp(
        wallCenter.x + ((perpendicular.x * offset) / PITCH_WIDTH_METERS) * PITCH_COORDINATE_MAX,
        8,
        92,
      ),
      y: clamp(
        wallCenter.y + ((perpendicular.y * offset) / PITCH_LENGTH_METERS) * PITCH_COORDINATE_MAX,
        7,
        93,
      ),
    });
  });

  return targets;
}

function getFreeKickSetupTargets(input: {
  attacking: InternalLineupPlayer[];
  defending: InternalLineupPlayer[];
  possession: Side;
  spot: TrajectoryPoint;
  takerId: number;
  wallPlayerIds: number[];
  positionState: PositionState;
}) {
  const targets = new Map<number, SetPiecePlayerTarget>();
  const direction = attackDirection(input.possession);
  const goalY = input.possession === "home" ? 4 : 96;
  const wallTargets = getFreeKickWallTargets({
    defending: input.defending,
    ball: input.spot,
    possession: input.possession,
    positionState: input.positionState,
    wallPlayerIds: input.wallPlayerIds,
  });
  const supportSlots = [
    { x: input.spot.x - 9, y: input.spot.y - direction * 5 },
    { x: input.spot.x + 9, y: input.spot.y - direction * 5 },
    { x: input.spot.x - 15, y: input.spot.y + direction * 8 },
    { x: input.spot.x + 15, y: input.spot.y + direction * 8 },
    { x: 50, y: input.spot.y + direction * 14 },
    { x: 24, y: input.spot.y + direction * 4 },
    { x: 76, y: input.spot.y + direction * 4 },
    { x: 34, y: input.spot.y - direction * 12 },
    { x: 66, y: input.spot.y - direction * 12 },
    { x: 50, y: input.spot.y - direction * 18 },
  ].map((point) => ({ x: clamp(point.x, 7, 93), y: clamp(point.y, 7, 93) }));
  const coverSlots = [
    { x: input.spot.x - 13, y: input.spot.y + direction * 12 },
    { x: input.spot.x + 13, y: input.spot.y + direction * 12 },
    { x: 38, y: input.spot.y + direction * 18 },
    { x: 62, y: input.spot.y + direction * 18 },
    { x: 50, y: input.spot.y + direction * 24 },
    { x: 22, y: input.spot.y + direction * 18 },
    { x: 78, y: input.spot.y + direction * 18 },
    { x: 30, y: input.spot.y + direction * 28 },
    { x: 70, y: input.spot.y + direction * 28 },
    { x: 50, y: input.spot.y + direction * 34 },
  ].map((point) => ({ x: clamp(point.x, 8, 92), y: clamp(point.y, 7, 93) }));
  const attackingRank = input.attacking
    .filter(
      (player) => player.userPlayerId !== input.takerId && normalizeRole(player.role) !== "GK",
    )
    .sort((left, right) => getSetPieceAttackingPriority(right) - getSetPieceAttackingPriority(left));
  const committedCount = getSetPieceRunnerCount(input.attacking, "freeKickCommitment");

  let attackingIndex = 0;
  input.attacking.forEach((player) => {
    const role = normalizeRole(player.role);
    if (player.userPlayerId === input.takerId) {
      targets.set(player.userPlayerId, {
        target: input.spot,
        intent: "anchor",
        aiState: "HOLD_POSITION",
      });
      return;
    }
    if (role === "GK") {
      targets.set(player.userPlayerId, {
        target: {
          x: clamp(lerp(player.anchors.x, 50, 0.2), 38, 62),
          y: ownGoalY(player.side) - attackDirection(player.side) * 5,
        },
        intent: "hold_depth",
        aiState: "HOLD_DEPTH",
      });
      return;
    }

    const rankIndex = attackingRank.findIndex(
      (candidate) => candidate.userPlayerId === player.userPlayerId,
    );
    const isCommitted = rankIndex >= 0 && rankIndex < committedCount;
    const target = isCommitted
      ? supportSlots[attackingIndex % supportSlots.length]
      : coverSlots[Math.max(0, rankIndex - committedCount) % coverSlots.length];
    attackingIndex += 1;
    targets.set(player.userPlayerId, {
      target,
      intent: !isCommitted ? "hold_depth" : attackingIndex <= 2 ? "pass_support" : "attack_space",
      aiState: !isCommitted ? "HOLD_DEPTH" : attackingIndex <= 2 ? "PASS_SUPPORT" : "ATTACK_SPACE",
    });
  });

  let defendingIndex = 0;
  input.defending.forEach((player) => {
    const role = normalizeRole(player.role);
    const wallTarget = wallTargets.get(player.userPlayerId);
    if (wallTarget) {
      targets.set(player.userPlayerId, {
        target: wallTarget,
        intent: "cover",
        aiState: "HOLD_POSITION",
      });
      return;
    }
    if (role === "GK") {
      targets.set(player.userPlayerId, {
        target: {
          x: clamp(lerp(50, input.spot.x, 0.14), 42, 58),
          y: clamp(goalY - direction * 2.8, 5, 95),
        },
        intent: "anchor",
        aiState: "KEEPER_HOLD",
      });
      return;
    }

    const target = coverSlots[defendingIndex % coverSlots.length];
    defendingIndex += 1;
    targets.set(player.userPlayerId, {
      target,
      intent: role === "CB" || role === "FB" ? "mark" : "cover",
      aiState: role === "CB" || role === "FB" ? "MARK_MAN" : "COVER_SPACE",
    });
  });

  return targets;
}

function getFreeKickSetupTargetsForRestart(input: {
  attacking: InternalLineupPlayer[];
  defending: InternalLineupPlayer[];
  possession: Side;
  restart: MatchRestart;
  positionState: PositionState;
}) {
  if (input.restart.quick) {
    return new Map<number, SetPiecePlayerTarget>([
      [
        input.restart.takerPlayerId,
        {
          target: input.restart.spot,
          intent: "anchor",
          aiState: "HOLD_POSITION",
        },
      ],
    ]);
  }

  return getFreeKickSetupTargets({
    attacking: input.attacking,
    defending: input.defending,
    possession: input.possession,
    spot: input.restart.spot,
    takerId: input.restart.takerPlayerId,
    wallPlayerIds: input.restart.wallPlayerIds,
    positionState: input.positionState,
  });
}

function getFreeKickSetupDurationMs(
  targets: Map<number, SetPiecePlayerTarget>,
  positionState: PositionState,
  quick: boolean,
) {
  if (quick) return FREE_KICK_QUICK_SETUP_DELAY_MS;

  const longestTravelMeters = Array.from(targets.entries()).reduce(
    (longest, [playerId, target]) => {
      const current = positionState.players.get(playerId);
      if (!current) return longest;
      return Math.max(longest, pitchDistanceMeters(current, target.target));
    },
    0,
  );

  return Math.round(
    clamp(
      FREE_KICK_SETUP_MIN_DELAY_MS + longestTravelMeters * 18,
      FREE_KICK_SETUP_MIN_DELAY_MS,
      FREE_KICK_SETUP_MAX_DELAY_MS,
    ),
  );
}

function chooseShotTarget(ball: TrajectoryPoint, possession: Side, nextTick: number) {
  const random = createDeterministicSkillRandom(nextTick, Math.round(ball.x * 100 + ball.y));
  const goalY = possession === "home" ? 4 : 96;
  const isLeft = ball.x < 50;
  const zones = getShotTargetZones(ball, possession, isLeft ? "FAR_POST_SHOT" : "PLACED_SHOT");
  const picked = weightedPickTopTargets(
    zones.map((zone) => ({
      ...zone,
      score:
        (zone.zone.includes("corner") ? 0.72 : 0.48) +
        (zone.zone === "far post" || zone.zone === "across-goal finish" ? 0.24 : 0) +
        random() * 0.08,
    })),
    random,
  );

  return {
    x: clamp(picked.point.x + (random() - 0.5) * 1.8, 36, 64),
    y: goalY,
  };
}

function mapUtilityShotType(
  style: AttackingShotStyle,
  hasThunderShot: boolean,
  hasKaiserShot: boolean,
): ShotType {
  if (style === "placed") return "PLACED_SHOT";
  if (style === "first_time") return "FIRST_TIME_SHOT";
  if (style === "header") return "HEADER_SHOT";
  if (style === "long_range" || style === "power") {
    if (hasKaiserShot) return "KAISER_SHOT";
    return hasThunderShot ? "POWER_SHOT" : "POWER_SHOT";
  }
  return "LOW_DRIVEN_SHOT";
}

function chooseShotType(input: {
  shooter: InternalLineupPlayer;
  role: ReturnType<typeof normalizeRole>;
  ball: TrajectoryPoint;
  possession: Side;
  keeperPosition: TrajectoryPoint;
  pressure: { distance: number; score: number };
  distanceToGoal: number;
  angleScore: number;
  latestEvent: EMatchEvent | null;
  hasThunderShot: boolean;
  hasKaiserShot: boolean;
  random: () => number;
}): ShotType {
  if (input.hasKaiserShot) return "KAISER_SHOT";
  if (input.hasThunderShot) return "POWER_SHOT";

  const goalY = input.possession === "home" ? 4 : 96;
  const wide = Math.abs(input.ball.x - 50) > 18;
  const veryWide = Math.abs(input.ball.x - 50) > 28;
  const close = input.distanceToGoal <= 14;
  const keeperAdvanced = Math.abs(input.keeperPosition.y - goalY) > 12;
  const firstTimeWindow =
    input.latestEvent === EMatchEvent.PASS || input.latestEvent === EMatchEvent.CORNER_KICK;
  const scores: Array<{ type: ShotType; score: number }> = [
    {
      type: "POWER_SHOT",
      score:
        0.28 +
        clamp((input.distanceToGoal - 16) / 18, 0, 0.28) +
        (input.role === "CM" || input.role === "ST" ? 0.1 : 0),
    },
    {
      type: "PLACED_SHOT",
      score:
        0.42 +
        input.angleScore * 0.24 +
        clamp((24 - input.distanceToGoal) / 22, 0, 0.18) +
        (input.role === "ST" || input.role === "W" ? 0.06 : 0),
    },
    {
      type: "LOW_DRIVEN_SHOT",
      score: 0.22 + (close ? 0.34 : 0) + input.angleScore * 0.12 - input.pressure.score * 0.04,
    },
    {
      type: "CHIP_SHOT",
      score:
        (keeperAdvanced && input.distanceToGoal <= 22 ? 0.5 : 0.04) -
        (input.pressure.score > 0.65 ? 0.16 : 0),
    },
    {
      type: "NEAR_POST_SHOT",
      score: 0.18 + (wide ? 0.18 : 0) + (veryWide ? 0.08 : 0) + input.pressure.score * 0.05,
    },
    {
      type: "FAR_POST_SHOT",
      score: 0.26 + (wide ? 0.34 : 0) + input.angleScore * 0.08,
    },
    {
      type: "FIRST_TIME_SHOT",
      score: (firstTimeWindow ? 0.34 : 0.06) + (close ? 0.16 : 0) + input.pressure.score * 0.08,
    },
    {
      type: "DESPERATE_SHOT",
      score:
        0.08 +
        input.pressure.score * 0.26 +
        clamp((0.42 - input.angleScore) * 0.45, 0, 0.18) +
        clamp((input.distanceToGoal - 24) / 16, 0, 0.14),
    },
  ];

  return weightedPickTopTargets(scores, input.random, 3).type;
}

function chooseShotTargetPlan(input: {
  shooter: InternalLineupPlayer;
  defending: InternalLineupPlayer[];
  possession: Side;
  ball: TrajectoryPoint;
  previousPositionState: PositionState;
  keeperPosition: TrajectoryPoint;
  shotType: ShotType;
  pressure: { distance: number; score: number };
  distanceToGoal: number;
  angleScore: number;
  random: () => number;
}): {
  zone: ShotTargetZone;
  score: number;
  lane: ReturnType<typeof evaluateShotLane>;
  metadata: ShotMetadata;
} {
  const candidates = getShotTargetZones(input.ball, input.possession, input.shotType).map(
    (candidate) => {
      const lane = evaluateShotLane({
        from: input.ball,
        to: candidate.point,
        defending: input.defending,
        previousPositionState: input.previousPositionState,
      });
      const score =
        candidate.baseScore +
        scoreTargetForShooterPosition(candidate.zone, input.ball) +
        scoreTargetForShotType(candidate.zone, input.shotType) +
        scoreTargetAgainstKeeper({
          zone: candidate.zone,
          point: candidate.point,
          ball: input.ball,
          possession: input.possession,
          keeperPosition: input.keeperPosition,
          shotType: input.shotType,
        }) +
        lane.score * 0.22 +
        input.angleScore * candidate.angleWeight -
        input.pressure.score * candidate.pressurePenalty -
        clamp((input.distanceToGoal - 24) / 22, 0, 0.2) * candidate.longRangePenalty;

      return { ...candidate, lane, score: clamp(score, 0.01, 1.5) };
    },
  );
  const selected = weightedPickTopTargets(candidates, input.random, 3);
  const shooterMotion = input.previousPositionState.players.get(input.shooter.userPlayerId);
  const accuracy = calculateShotAccuracy({
    shooter: input.shooter,
    ball: input.ball,
    possession: input.possession,
    distanceToGoal: input.distanceToGoal,
    pressure: input.pressure,
    shotType: input.shotType,
    angleScore: input.angleScore,
    shooterVelocity: {
      x: Number(shooterMotion?.vx ?? 0),
      y: Number(shooterMotion?.vy ?? 0),
    },
  });
  const finalTarget = applyShotError({
    originalTarget: selected.point,
    ball: input.ball,
    possession: input.possession,
    distanceToGoal: input.distanceToGoal,
    pressure: input.pressure,
    shotType: input.shotType,
    accuracy,
    random: input.random,
  });
  const shotSpeed = calculateShotSpeed(input.shotType, input.distanceToGoal);
  const saveDifficulty = calculateSaveDifficulty({
    finalTarget,
    ball: input.ball,
    possession: input.possession,
    keeperPosition: input.keeperPosition,
    shotType: input.shotType,
    shotSpeed,
    distanceToGoal: input.distanceToGoal,
    keeper: input.defending.find((player) => player.role === "GK") ?? input.defending[0],
  });
  const isOnTarget = isShotOnTarget(finalTarget, input.possession);
  const expectedGoalValue = calculateExpectedGoalValue({
    isOnTarget,
    saveDifficulty,
    shotType: input.shotType,
    distanceToGoal: input.distanceToGoal,
    angleScore: input.angleScore,
    pressure: input.pressure,
  });

  return {
    zone: selected.zone,
    score: selected.score,
    lane: selected.lane,
    metadata: {
      shooterId: input.shooter.userPlayerId,
      shotType: input.shotType,
      targetZone: selected.zone,
      originalTarget: selected.point,
      finalTargetAfterError: finalTarget,
      shotSpeed,
      accuracy,
      difficulty: clamp(saveDifficulty * 0.72 + (1 - accuracy) * 0.28, 0, 1),
      expectedGoalValue,
      isOnTarget,
      isSaveable: isOnTarget,
      saveDifficulty,
      missReason: isOnTarget ? null : getShotMissReason(finalTarget, input.possession),
      goalkeeperPosition: input.keeperPosition,
      goalkeeperReactionDifficulty: saveDifficulty,
      goalkeeperAction: "none",
      goalkeeperTarget: null,
    },
  };
}

function getShotTargetZones(
  ball: TrajectoryPoint,
  possession: Side,
  shotType: ShotType,
): Array<{
  zone: ShotTargetZone;
  point: TrajectoryPoint;
  height: ShotHeightProfile;
  baseScore: number;
  angleWeight: number;
  pressurePenalty: number;
  longRangePenalty: number;
}> {
  const goalY = possession === "home" ? 4 : 96;
  const leftPostX = 41.5;
  const rightPostX = 58.5;
  const nearPostX = ball.x < 50 ? leftPostX : rightPostX;
  const farPostX = ball.x < 50 ? rightPostX : leftPostX;
  const farCornerX = ball.x < 50 ? 57.8 : 42.2;
  const nearCornerX = ball.x < 50 ? 42.2 : 57.8;
  const highY = clamp(goalY - attackDirection(possession) * 0.9, 2, 98);
  const lowY = clamp(goalY + attackDirection(possession) * 0.4, 2, 98);
  const chipY = clamp(goalY - attackDirection(possession) * 1.5, 1, 99);
  const zones: Array<{
    zone: ShotTargetZone;
    point: TrajectoryPoint;
    height: ShotHeightProfile;
    baseScore: number;
    angleWeight: number;
    pressurePenalty: number;
    longRangePenalty: number;
  }> = [
    {
      zone: "top-left corner",
      point: { x: leftPostX + 1.2, y: highY },
      height: "high",
      baseScore: 0.42,
      angleWeight: 0.16,
      pressurePenalty: 0.18,
      longRangePenalty: 0.35,
    },
    {
      zone: "top-right corner",
      point: { x: rightPostX - 1.2, y: highY },
      height: "high",
      baseScore: 0.42,
      angleWeight: 0.16,
      pressurePenalty: 0.18,
      longRangePenalty: 0.35,
    },
    {
      zone: "bottom-left corner",
      point: { x: leftPostX + 0.9, y: lowY },
      height: "low",
      baseScore: 0.48,
      angleWeight: 0.18,
      pressurePenalty: 0.12,
      longRangePenalty: 0.24,
    },
    {
      zone: "bottom-right corner",
      point: { x: rightPostX - 0.9, y: lowY },
      height: "low",
      baseScore: 0.48,
      angleWeight: 0.18,
      pressurePenalty: 0.12,
      longRangePenalty: 0.24,
    },
    {
      zone: "center-low",
      point: { x: 50, y: lowY },
      height: "low",
      baseScore: 0.16,
      angleWeight: 0.08,
      pressurePenalty: -0.04,
      longRangePenalty: 0.08,
    },
    {
      zone: "center-high",
      point: { x: 50, y: highY },
      height: "high",
      baseScore: 0.12,
      angleWeight: 0.06,
      pressurePenalty: -0.02,
      longRangePenalty: 0.18,
    },
    {
      zone: "near post",
      point: { x: nearPostX, y: lowY },
      height: "mid",
      baseScore: 0.24,
      angleWeight: 0.1,
      pressurePenalty: 0.06,
      longRangePenalty: 0.22,
    },
    {
      zone: "far post",
      point: { x: farPostX, y: lowY },
      height: "mid",
      baseScore: 0.36,
      angleWeight: 0.12,
      pressurePenalty: 0.08,
      longRangePenalty: 0.18,
    },
    {
      zone: "across-goal finish",
      point: { x: farCornerX, y: lowY },
      height: "low",
      baseScore: 0.34,
      angleWeight: 0.14,
      pressurePenalty: 0.08,
      longRangePenalty: 0.22,
    },
    {
      zone: "low driven shot",
      point: { x: farCornerX, y: lowY },
      height: "low",
      baseScore: shotType === "LOW_DRIVEN_SHOT" ? 0.52 : 0.22,
      angleWeight: 0.12,
      pressurePenalty: 0.06,
      longRangePenalty: 0.32,
    },
    {
      zone: "high powerful shot",
      point: { x: Math.abs(ball.x - 50) > 12 ? nearCornerX : farCornerX, y: chipY },
      height: shotType === "CHIP_SHOT" ? "chip" : "high",
      baseScore:
        shotType === "POWER_SHOT" || shotType === "KAISER_SHOT" || shotType === "CHIP_SHOT"
          ? 0.5
          : 0.2,
      angleWeight: 0.08,
      pressurePenalty: 0.2,
      longRangePenalty: shotType === "POWER_SHOT" || shotType === "KAISER_SHOT" ? 0.12 : 0.3,
    },
  ];

  return zones;
}

function weightedPickTopTargets<T extends { score: number }>(
  candidates: T[],
  random: () => number,
  topCount = 3,
): T {
  const ranked = [...candidates]
    .filter((candidate) => Number.isFinite(candidate.score) && candidate.score > 0)
    .sort((left, right) => right.score - left.score)
    .slice(0, Math.max(1, topCount));
  const total = ranked.reduce((sum, candidate) => sum + candidate.score, 0);
  let roll = random() * total;

  for (const candidate of ranked) {
    roll -= candidate.score;
    if (roll <= 0) return candidate;
  }

  return ranked[0] ?? candidates[0];
}

function scoreTargetForShooterPosition(zone: ShotTargetZone, ball: TrajectoryPoint) {
  const lateral = Math.abs(ball.x - 50);
  const wide = lateral > 18;
  const central = lateral <= 12;

  if (wide && (zone === "far post" || zone === "across-goal finish")) return 0.3;
  if (wide && zone === "near post") return 0.14;
  if (wide && zone === "low driven shot") return 0.12;
  if (central && zone.includes("corner")) return 0.26;
  if (central && (zone === "center-low" || zone === "center-high")) return -0.12;
  if (lateral > 28 && zone.includes("top")) return -0.08;
  return 0;
}

function scoreTargetForShotType(zone: ShotTargetZone, shotType: ShotType) {
  if (shotType === "POWER_SHOT") {
    return zone === "high powerful shot" ? 0.34 : zone.includes("top") ? 0.12 : -0.02;
  }
  if (shotType === "KAISER_SHOT") {
    return zone === "high powerful shot"
      ? 0.42
      : zone.includes("top")
        ? 0.18
        : zone === "center-high"
          ? 0.12
          : -0.08;
  }
  if (shotType === "PLACED_SHOT") {
    return zone.includes("corner") ? 0.22 : zone.includes("center") ? -0.18 : 0.04;
  }
  if (shotType === "LOW_DRIVEN_SHOT") {
    return zone === "low driven shot" || zone.includes("bottom")
      ? 0.28
      : zone.includes("top")
        ? -0.2
        : 0;
  }
  if (shotType === "CHIP_SHOT") {
    return zone === "high powerful shot" || zone === "center-high" ? 0.28 : -0.16;
  }
  if (shotType === "NEAR_POST_SHOT") {
    return zone === "near post" ? 0.32 : zone === "far post" ? -0.08 : 0;
  }
  if (shotType === "FAR_POST_SHOT") {
    return zone === "far post" || zone === "across-goal finish"
      ? 0.34
      : zone === "near post"
        ? -0.04
        : 0;
  }
  if (shotType === "FIRST_TIME_SHOT") {
    return zone.includes("bottom") || zone === "center-low"
      ? 0.12
      : zone.includes("top")
        ? -0.08
        : 0;
  }
  if (shotType === "HEADER_SHOT") {
    return zone.includes("top") || zone === "far post" || zone === "across-goal finish"
      ? 0.2
      : zone.includes("center")
        ? 0.08
        : -0.04;
  }
  return zone.includes("center") || zone === "near post" ? 0.12 : -0.06;
}

function scoreTargetAgainstKeeper(input: {
  zone: ShotTargetZone;
  point: TrajectoryPoint;
  ball: TrajectoryPoint;
  possession: Side;
  keeperPosition: TrajectoryPoint;
  shotType: ShotType;
}) {
  const goalY = input.possession === "home" ? 4 : 96;
  const keeperOffLine = clamp(Math.abs(input.keeperPosition.y - goalY) / 16, 0, 1);
  const openSide = clamp(Math.abs(input.point.x - input.keeperPosition.x) / 17, 0, 0.34);
  const centralPenalty = Math.abs(input.point.x - 50) < 4 ? -0.18 : 0;
  const shotFromLeft = input.ball.x < 50;
  const targetFarSide =
    (shotFromLeft && input.point.x > input.keeperPosition.x + 4) ||
    (!shotFromLeft && input.point.x < input.keeperPosition.x - 4);
  const farSideBonus = targetFarSide ? 0.11 : 0;
  const keeperCoversNearPost =
    Math.sign(input.ball.x - 50) === Math.sign(input.keeperPosition.x - 50) &&
    Math.abs(input.keeperPosition.x - input.ball.x) <= 18;
  const nearPostPenalty = keeperCoversNearPost && input.zone === "near post" ? -0.1 : 0;
  const chipBonus =
    input.shotType === "CHIP_SHOT" || input.zone === "center-high" ? keeperOffLine * 0.2 : 0;
  const cornerBonus = input.zone.includes("corner") ? openSide * 0.35 : 0;

  return openSide + farSideBonus + chipBonus + cornerBonus + centralPenalty + nearPostPenalty;
}

function calculateShotAccuracy(input: {
  shooter: InternalLineupPlayer;
  ball: TrajectoryPoint;
  possession: Side;
  distanceToGoal: number;
  pressure: { distance: number; score: number };
  shotType: ShotType;
  angleScore: number;
  shooterVelocity: TrajectoryPoint;
}) {
  const stat = clamp(input.shooter.raw.stats.shoot / 100, 0.35, 1.15);
  const widePenalty = clamp(Math.abs(input.ball.x - 50) / 42, 0, 0.32);
  const distancePenalty = clamp((input.distanceToGoal - 16) / 30, 0, 0.38);
  const typeModifier =
    input.shotType === "PLACED_SHOT"
      ? 0.14
      : input.shotType === "LOW_DRIVEN_SHOT"
        ? 0.08
        : input.shotType === "POWER_SHOT"
          ? -0.12
          : input.shotType === "KAISER_SHOT"
            ? -0.08
            : input.shotType === "FIRST_TIME_SHOT"
              ? -0.16
              : input.shotType === "HEADER_SHOT"
                ? -0.12
                : input.shotType === "DESPERATE_SHOT"
                  ? -0.22
                  : input.shotType === "CHIP_SHOT"
                    ? -0.1
                    : 0;
  const movementPenalty = getShotMovementAccuracyPenalty({
    velocity: input.shooterVelocity,
    balance: input.shooter.raw.stats.balance,
    shotType: input.shotType,
  });

  return clamp(
    0.54 +
      stat * 0.34 +
      input.angleScore * 0.12 +
      typeModifier -
      input.pressure.score * 0.24 -
      widePenalty -
      distancePenalty -
      movementPenalty,
    0.18,
    0.96,
  );
}

function applyShotError(input: {
  originalTarget: TrajectoryPoint;
  ball: TrajectoryPoint;
  possession: Side;
  distanceToGoal: number;
  pressure: { distance: number; score: number };
  shotType: ShotType;
  accuracy: number;
  random: () => number;
}) {
  const goalY = input.possession === "home" ? 4 : 96;
  const direction = attackDirection(input.possession);
  const wideFactor = clamp(Math.abs(input.ball.x - 50) / 42, 0, 1);
  const typeError =
    input.shotType === "PLACED_SHOT"
      ? 0.72
      : input.shotType === "LOW_DRIVEN_SHOT"
        ? 0.82
        : input.shotType === "POWER_SHOT"
          ? 1.22
          : input.shotType === "KAISER_SHOT"
            ? 0.92
            : input.shotType === "FIRST_TIME_SHOT"
              ? 1.35
              : input.shotType === "HEADER_SHOT"
                ? 1.2
                : input.shotType === "DESPERATE_SHOT"
                  ? 1.55
                  : input.shotType === "CHIP_SHOT"
                    ? 1.18
                    : 1;
  const errorRadius =
    (0.8 +
      input.distanceToGoal * SHOT_CONVERSION_BALANCE.errorPerMeter +
      wideFactor * 1.6 +
      input.pressure.score * 2.2 +
      (1 - input.accuracy) * 4.2) *
    typeError;
  const lateralSign = input.ball.x < 50 ? -1 : 1;
  const xError = (input.random() - 0.5) * errorRadius * 2.1 + lateralSign * wideFactor * 0.45;
  const yError = (input.random() - 0.5) * errorRadius * 0.9;
  const overHit =
    input.shotType === "POWER_SHOT" ||
    input.shotType === "KAISER_SHOT" ||
    input.shotType === "DESPERATE_SHOT"
      ? input.random() < clamp((1 - input.accuracy) * 0.45, 0, 0.28)
      : false;

  return {
    x: clamp(input.originalTarget.x + xError, 28, 72),
    y: clamp(
      input.originalTarget.y + yError + (overHit ? direction * -3 : 0),
      goalY - 8,
      goalY + 8,
    ),
  };
}

function calculateShotSpeed(shotType: ShotType, distanceToGoal: number) {
  const base =
    shotType === "POWER_SHOT"
      ? 1.28
      : shotType === "KAISER_SHOT"
        ? 1.34
        : shotType === "LOW_DRIVEN_SHOT"
          ? 1.22
          : shotType === "NEAR_POST_SHOT"
            ? 1.12
            : shotType === "FAR_POST_SHOT"
              ? 1.06
              : shotType === "FIRST_TIME_SHOT"
                ? 1.14
                : shotType === "HEADER_SHOT"
                  ? 0.94
                  : shotType === "CHIP_SHOT"
                    ? 0.72
                    : shotType === "DESPERATE_SHOT"
                      ? 1.05
                      : 0.96;
  const rangeBoost = clamp(distanceToGoal / 34, 0, 0.16);
  return Number((SHOT_SPEED_UNITS_PER_TICK * (base + rangeBoost)).toFixed(2));
}

function calculateSaveDifficulty(input: {
  finalTarget: TrajectoryPoint;
  ball: TrajectoryPoint;
  possession: Side;
  keeperPosition: TrajectoryPoint;
  shotType: ShotType;
  shotSpeed: number;
  distanceToGoal: number;
  keeper: InternalLineupPlayer;
}) {
  const keeperStat =
    input.keeper.raw.stats.gkKeeping * 0.36 +
    input.keeper.raw.stats.gkReflex * 0.34 +
    input.keeper.raw.stats.gkDiving * 0.2 +
    input.keeper.raw.stats.gkReach * 0.1;
  const cornerDistance = clamp(Math.abs(input.finalTarget.x - 50) / 9, 0, 1);
  const keeperTravel = clamp(distance(input.keeperPosition, input.finalTarget) / 18, 0, 1);
  const closeReaction = clamp((20 - input.distanceToGoal) / 18, 0, 1);
  const speedFactor = clamp(input.shotSpeed / (SHOT_SPEED_UNITS_PER_TICK * 1.45), 0, 1);
  const typeDifficulty =
    input.shotType === "LOW_DRIVEN_SHOT"
      ? 0.14
      : input.shotType === "POWER_SHOT"
        ? 0.12
        : input.shotType === "KAISER_SHOT"
          ? 0.2
          : input.shotType === "CHIP_SHOT"
            ? Math.abs(input.keeperPosition.y - (input.possession === "home" ? 4 : 96)) > 12
              ? 0.18
              : -0.18
            : input.shotType === "PLACED_SHOT"
              ? 0.08
              : 0;

  return clamp(
    0.18 +
      cornerDistance * 0.26 +
      keeperTravel * 0.22 +
      closeReaction * 0.2 +
      speedFactor * 0.18 +
      typeDifficulty -
      clamp((keeperStat - 58) / 220, -0.08, 0.18),
    0.04,
    0.96,
  );
}

function calculateKeeperCatchChance(input: {
  keeper: InternalLineupPlayer;
  shooterQuality: number;
  keeperQuality: number;
  saveDifficulty: number;
  shotType: ShotType;
  shotSpeed: number;
  finalTarget: TrajectoryPoint;
}) {
  const handling =
    input.keeper.raw.stats.gkKeeping * 0.46 +
    input.keeper.raw.stats.gkReflex * 0.24 +
    input.keeper.raw.stats.gkReach * 0.16 +
    input.keeper.raw.stats.gkDiving * 0.14;
  const centrality = clamp((10 - Math.abs(input.finalTarget.x - 50)) / 10, 0, 1);
  const speedPenalty = clamp(input.shotSpeed / (SHOT_SPEED_UNITS_PER_TICK * 1.58), 0, 1) * 0.22;
  const typePenalty =
    input.shotType === "POWER_SHOT"
      ? 0.18
      : input.shotType === "KAISER_SHOT"
        ? 0.24
        : input.shotType === "LOW_DRIVEN_SHOT"
          ? 0.1
          : input.shotType === "CHIP_SHOT"
            ? -0.08
            : input.shotType === "PLACED_SHOT"
              ? -0.02
              : 0.04;

  return clamp(
    0.22 +
      centrality * 0.24 +
      clamp((handling - input.shooterQuality + 12) / 190, -0.08, 0.22) +
      clamp((input.keeperQuality - 62) / 210, -0.05, 0.12) -
      input.saveDifficulty * 0.36 -
      speedPenalty -
      typePenalty,
    0.04,
    0.62,
  );
}

function buildKeeperReactionAction(input: {
  keeper: InternalLineupPlayer;
  keeperPosition: TrajectoryPoint;
  shotTarget: TrajectoryPoint;
  possession: Side;
  outcome: KeeperReactionAction["outcome"];
}): KeeperReactionAction {
  const goalY = input.possession === "home" ? 4 : 96;
  const direction = attackDirection(input.possession);
  const targetX = clamp(
    lerp(input.keeperPosition.x, input.shotTarget.x, input.outcome === "catch" ? 0.82 : 0.68),
    34,
    66,
  );
  const fieldSideY = goalY - direction * (input.outcome === "catch" ? 5.2 : 4.4);

  return {
    playerId: input.keeper.userPlayerId,
    state: input.outcome === "catch" ? "KEEPER_CATCH" : "KEEPER_DIVE",
    target: {
      x: targetX,
      y: clamp(lerp(input.keeperPosition.y, fieldSideY, 0.78), 4, 96),
    },
    outcome: input.outcome,
  };
}

function calculateExpectedGoalValue(input: {
  isOnTarget: boolean;
  saveDifficulty: number;
  shotType: ShotType;
  distanceToGoal: number;
  angleScore: number;
  pressure: { distance: number; score: number };
}) {
  if (!input.isOnTarget) return 0;

  const closeBonus = clamp((22 - input.distanceToGoal) / 24, 0, 0.22);
  const typeBonus =
    input.shotType === "LOW_DRIVEN_SHOT"
      ? 0.06
      : input.shotType === "PLACED_SHOT"
        ? 0.04
        : input.shotType === "KAISER_SHOT"
          ? 0.08
          : input.shotType === "CHIP_SHOT"
            ? 0.03
            : input.shotType === "DESPERATE_SHOT"
              ? -0.08
              : 0;
  return clamp(
    0.04 +
      input.saveDifficulty * 0.36 +
      input.angleScore * 0.08 +
      closeBonus +
      typeBonus -
      input.pressure.score * 0.08,
    0.01,
    input.distanceToGoal <= 12 ? 0.52 : input.distanceToGoal <= 22 ? 0.38 : 0.2,
  );
}

function isShotOnTarget(target: TrajectoryPoint, possession: Side) {
  const goalY = possession === "home" ? 4 : 96;
  const reachesGoalLine = possession === "home" ? target.y <= goalY + 3.6 : target.y >= goalY - 3.6;
  return target.x >= 40.5 && target.x <= 59.5 && reachesGoalLine;
}

function getShotMissReason(target: TrajectoryPoint, possession: Side) {
  if (target.x < 40.5) return "wide-left";
  if (target.x > 59.5) return "wide-right";
  const goalY = possession === "home" ? 4 : 96;
  if (possession === "home" ? target.y > goalY + 3.6 : target.y < goalY - 3.6) return "under-hit";
  return "off-target";
}

function buildShotBallPath(input: {
  from: TrajectoryPoint;
  aimTarget: TrajectoryPoint;
  impactTarget?: TrajectoryPoint;
  endTarget: TrajectoryPoint;
  possession: Side;
  outcome: "goal" | "save" | "miss";
  shotType: ShotType;
  skill: EPlayerSkill | null;
  random: () => number;
}): TrajectoryPoint[] {
  const direction = attackDirection(input.possession);
  const isThunder = input.skill === EPlayerSkill.SHOOT_THUNDER;
  const isKaiser = input.skill === EPlayerSkill.KAISER_SHOT || input.shotType === "KAISER_SHOT";
  const trajectory = resolveShotTrajectory({
    from: input.from,
    aimTarget: input.aimTarget,
    shotType: input.shotType,
    isThunder,
    isKaiser,
  });

  if (input.outcome === "save") {
    const impactTarget = input.impactTarget ?? input.aimTarget;
    const impactFrames = Math.max(2, FRAMES_PER_ACTION - 2);
    const reboundFrames = Math.max(1, FRAMES_PER_ACTION - impactFrames);

    return Array.from({ length: FRAMES_PER_ACTION }, (_, index) => {
      if (index < impactFrames) {
        const progress = (index + 1) / impactFrames;
        const arc = Math.sin(Math.PI * progress);
        return {
          x: clamp(
            lerp(input.from.x, impactTarget.x, progress) +
              trajectory.curveSide * arc * trajectory.curveStrength,
            3.2,
            96.8,
          ),
          y: clamp(
            lerp(input.from.y, impactTarget.y, progress) -
              direction * arc * trajectory.longitudinalArc,
            3.2,
            96.8,
          ),
        };
      }

      const reboundProgress = (index - impactFrames + 1) / reboundFrames;
      return {
        x: clamp(lerp(impactTarget.x, input.endTarget.x, reboundProgress), 4.1, 95.9),
        y: clamp(lerp(impactTarget.y, input.endTarget.y, reboundProgress), 4.1, 95.9),
      };
    });
  }

  return Array.from({ length: FRAMES_PER_ACTION }, (_, index) => {
    const progress = (index + 1) / FRAMES_PER_ACTION;
    const arc = Math.sin(Math.PI * progress);
    return {
      x: clamp(
        lerp(input.from.x, input.aimTarget.x, progress) +
          trajectory.curveSide * arc * trajectory.curveStrength,
        3.2,
        96.8,
      ),
      y: clamp(
        lerp(input.from.y, input.aimTarget.y, progress) -
          direction * arc * trajectory.longitudinalArc,
        3.2,
        96.8,
      ),
    };
  });
}

function resolveShotTrajectory(input: {
  from: TrajectoryPoint;
  aimTarget: TrajectoryPoint;
  shotType: ShotType;
  isThunder: boolean;
  isKaiser: boolean;
}): {
  style: ShotTrajectoryStyle;
  curveSide: number;
  curveStrength: number;
  longitudinalArc: number;
} {
  const shotDistance = distance(input.from, input.aimTarget);
  const lateralTravel = Math.abs(input.aimTarget.x - input.from.x);
  const shooterWidth = Math.abs(input.from.x - 50);

  if (input.shotType === "CHIP_SHOT") {
    return {
      style: "chip",
      curveSide: 0,
      curveStrength: 0,
      longitudinalArc: clamp(shotDistance * 0.2, 3.8, 7.2),
    };
  }

  const shouldCurve =
    !input.isThunder &&
    !input.isKaiser &&
    (input.shotType === "FAR_POST_SHOT" ||
      (input.shotType === "PLACED_SHOT" &&
        shotDistance >= 10 &&
        (lateralTravel >= 4 || shooterWidth >= 10)));

  if (!shouldCurve) {
    return {
      style: "straight",
      curveSide: 0,
      curveStrength: 0,
      longitudinalArc: 0,
    };
  }

  const lateralDirection = Math.sign(input.aimTarget.x - input.from.x);
  const curveSide = lateralDirection === 0 ? (input.from.x <= 50 ? 1 : -1) : -lateralDirection;
  const baseCurve = input.shotType === "FAR_POST_SHOT" ? 2.2 : 1.4;
  const maximumCurve = input.shotType === "FAR_POST_SHOT" ? 4.8 : 3.8;

  return {
    style: "curve",
    curveSide,
    curveStrength: clamp(
      baseCurve + lateralTravel * 0.08 + shooterWidth * 0.035 + shotDistance * 0.018,
      baseCurve,
      maximumCurve,
    ),
    longitudinalArc: 0,
  };
}

function getShotLabel(
  shotType: ShotType,
  outcome: "goal" | "save" | "catch" | "miss",
  distanceToGoal: number,
) {
  const prefix =
    shotType === "POWER_SHOT"
      ? "sut cang"
      : shotType === "KAISER_SHOT"
        ? "cu sut Kaiser"
        : shotType === "PLACED_SHOT"
          ? "sut dat long"
          : shotType === "LOW_DRIVEN_SHOT"
            ? "sut sam"
            : shotType === "CHIP_SHOT"
              ? "lob bong"
              : shotType === "NEAR_POST_SHOT"
                ? "sut goc gan"
                : shotType === "FAR_POST_SHOT"
                  ? "sut cheo goc xa"
                  : shotType === "FIRST_TIME_SHOT"
                    ? "dut diem mot cham"
                    : shotType === "HEADER_SHOT"
                      ? "danh dau"
                      : "sut voi";

  if (outcome === "goal")
    return distanceToGoal > 28 ? `${prefix} tu xa ghi ban` : `${prefix} ghi ban`;
  if (outcome === "catch") return `${prefix}, thu mon bat gon`;
  if (outcome === "save") return `${prefix}, thu mon cuu thua`;
  return `${prefix} ra ngoai`;
}

function evaluateShotLane(input: {
  from: TrajectoryPoint;
  to: TrajectoryPoint;
  defending: InternalLineupPlayer[];
  previousPositionState: PositionState;
}) {
  const blockers = input.defending
    .filter((player) => player.role !== "GK")
    .map((defender) => {
      const position =
        input.previousPositionState.players.get(defender.userPlayerId) ?? defender.anchors;
      return {
        distance: distanceToSegment(position, input.from, input.to),
        blockerDistanceToBall: distance(position, input.from),
      };
    })
    .sort(
      (left, right) =>
        left.distance - right.distance || left.blockerDistanceToBall - right.blockerDistanceToBall,
    );
  const closest = blockers[0];

  if (!closest) {
    return { score: 1, distance: Number.POSITIVE_INFINITY, blockerDistanceToBall: 99 };
  }

  return {
    score: clamp((closest.distance - 3) / 15, 0, 1),
    distance: closest.distance,
    blockerDistanceToBall: closest.blockerDistanceToBall,
  };
}

function getPlayerPosition(
  positionState: PositionState,
  player: InternalLineupPlayer,
): TrajectoryPoint {
  const position = positionState.players.get(player.userPlayerId);
  return position ? { x: position.x, y: position.y } : player.anchors;
}

function evaluateShotAngle(ball: TrajectoryPoint, possession: Side) {
  const goalY = possession === "home" ? 4 : 96;
  const distanceY =
    (Math.max(1, Math.abs(ball.y - goalY)) / PITCH_COORDINATE_MAX) * PITCH_LENGTH_METERS;
  const lateral = (Math.abs(ball.x - 50) / PITCH_COORDINATE_MAX) * PITCH_WIDTH_METERS;

  return clamp(1 - lateral / (distanceY * 0.8 + 12), 0, 1);
}

function getNextMatchClockSecond(latestTick: MatchSnapshot) {
  const clockFrozen = shouldFreezeMatchClock(latestTick.highlight?.event ?? null);
  const elapsedSeconds = getMatchClockAdvanceSeconds(latestTick.durationMs, clockFrozen);
  return Number(
    Math.min(MATCH_CLOCK_SECONDS, Number(latestTick.second ?? 0) + elapsedSeconds).toFixed(3),
  );
}

export function hasPostChallengeControlProtection(
  previousTicks: ReadonlyArray<MatchHistoryFrame>,
  ownerId: number,
) {
  let firstOwnerTickIndex = previousTicks.length;
  let controlledDurationMs = 0;

  for (let index = previousTicks.length - 1; index >= 0; index -= 1) {
    if (Number(previousTicks[index]?.ball?.ownerPlayerId) !== ownerId) break;
    firstOwnerTickIndex = index;
    controlledDurationMs += Math.max(0, Number(previousTicks[index]?.durationMs ?? MATCH_TICK_MS));
  }

  if (
    firstOwnerTickIndex === previousTicks.length ||
    controlledDurationMs > POST_CHALLENGE_CONTROL_MS
  ) {
    return false;
  }

  const acquisitionTick = previousTicks[firstOwnerTickIndex];
  const acquisitionEvent = acquisitionTick?.highlight?.event ?? null;
  if (
    acquisitionEvent === EMatchEvent.TACKLE ||
    acquisitionEvent === EMatchEvent.SLIDE_TACKLE ||
    acquisitionEvent === EMatchEvent.INTERCEPTION
  ) {
    return true;
  }

  const sourceTick = previousTicks[firstOwnerTickIndex - 1];
  const sourceEvent = sourceTick?.highlight?.event ?? null;
  return (
    acquisitionEvent === EMatchEvent.DRIBBLE &&
    sourceTick?.ball?.ownerPlayerId == null &&
    (sourceEvent === EMatchEvent.TACKLE || sourceEvent === EMatchEvent.SLIDE_TACKLE)
  );
}

export function shouldFreezeMatchClock(event: EMatchEvent | null) {
  return (
    event === EMatchEvent.FIRST_HALF_START ||
    event === EMatchEvent.SECOND_HALF_START ||
    event === EMatchEvent.FOUL ||
    event === EMatchEvent.FREE_KICK ||
    event === EMatchEvent.PENALTY ||
    event === EMatchEvent.CORNER_KICK ||
    event === EMatchEvent.THROW_IN ||
    event === EMatchEvent.GOAL_KICK ||
    event === EMatchEvent.GOAL_RESET ||
    event === EMatchEvent.FIRST_HALF_END ||
    event === EMatchEvent.HALF_TIME_TUNNEL
  );
}

function getDisplayMatchMinute(clockSecond: number) {
  return Math.min(90, Math.floor(getDisplayMatchClockSecond(clockSecond) / 60));
}

function getDisplayMatchClockSecond(clockSecond: number) {
  return Math.min(90 * 60, (clockSecond / MATCH_CLOCK_SECONDS) * 90 * 60);
}

function getDisplayMatchClock(clockSecond: number) {
  const totalGameSeconds = getDisplayMatchClockSecond(clockSecond);
  const minute = Math.floor(totalGameSeconds / 60);
  const second = Math.floor(totalGameSeconds % 60);
  return `${String(minute).padStart(2, "0")}:${String(second).padStart(2, "0")}`;
}

function resolveMatchLifecycleAction(
  latestTick: MatchSnapshot,
  nextTick: number,
  nextSecond: number,
): {
  event: EMatchEvent;
  label: string;
  matchStep: MatchStep;
  phase: MatchSnapshot["phase"];
  possession?: Side;
} | null {
  const latestEvent = latestTick.highlight?.event;
  const halfTimeSecond = MATCH_CLOCK_SECONDS / 2;

  if (latestEvent === EMatchEvent.FIRST_HALF_END) {
    return {
      event: EMatchEvent.HALF_TIME_TUNNEL,
      label: "Hai doi vao duong ham",
      matchStep: "half_time",
      phase: "half_time",
    };
  }

  if (latestEvent === EMatchEvent.HALF_TIME_TUNNEL) {
    return {
      event: EMatchEvent.SECOND_HALF_START,
      label: "Hai doi ra san bat dau hiep 2",
      matchStep: "second_half_start",
      phase: "second_half",
      possession: "away",
    };
  }

  if (latestTick.phase === "first_half" && nextSecond >= halfTimeSecond) {
    return {
      event: EMatchEvent.FIRST_HALF_END,
      label: "Ket thuc hiep 1",
      matchStep: "half_time",
      phase: "half_time",
    };
  }

  if (latestTick.phase === "second_half" && nextSecond >= MATCH_CLOCK_SECONDS) {
    return {
      event: EMatchEvent.MATCH_END,
      label: "Het gio",
      matchStep: "full_time",
      phase: "full_time",
    };
  }

  return null;
}

function findNearestPlayer(
  lineup: InternalLineupPlayer[],
  point: TrajectoryPoint,
  predicate: (player: InternalLineupPlayer) => boolean = () => true,
  positionState?: PositionState,
) {
  return (
    lineup
      .filter(predicate)
      .map((player) => ({
        player,
        value: distance(positionState?.players.get(player.userPlayerId) ?? player.anchors, point),
      }))
      .sort((left, right) => left.value - right.value)[0]?.player ?? null
  );
}

function distance(left: TrajectoryPoint, right: TrajectoryPoint) {
  return Math.hypot(left.x - right.x, left.y - right.y);
}

function distanceToSegment(point: TrajectoryPoint, start: TrajectoryPoint, end: TrajectoryPoint) {
  return distance(point, closestPointOnSegment(point, start, end));
}

function closestPointOnSegment(
  point: TrajectoryPoint,
  start: TrajectoryPoint,
  end: TrajectoryPoint,
): TrajectoryPoint {
  const segmentX = end.x - start.x;
  const segmentY = end.y - start.y;
  const lengthSquared = segmentX * segmentX + segmentY * segmentY;

  if (lengthSquared <= 0) {
    return { x: start.x, y: start.y };
  }

  const t = clamp(
    ((point.x - start.x) * segmentX + (point.y - start.y) * segmentY) / lengthSquared,
    0,
    1,
  );
  return {
    x: clamp(start.x + segmentX * t, 0, 100),
    y: clamp(start.y + segmentY * t, 0, 100),
  };
}

function moveToward(
  from: TrajectoryPoint,
  to: TrajectoryPoint,
  maxDistance: number,
): TrajectoryPoint {
  const totalDistance = distance(from, to);
  if (totalDistance <= maxDistance || totalDistance <= 0) {
    return { x: clamp(to.x, 0, 100), y: clamp(to.y, 0, 100) };
  }

  const ratio = maxDistance / totalDistance;
  return {
    x: clamp(lerp(from.x, to.x, ratio), 0, 100),
    y: clamp(lerp(from.y, to.y, ratio), 0, 100),
  };
}

function moveTowardLoose(
  from: TrajectoryPoint,
  to: TrajectoryPoint,
  maxDistance: number,
): TrajectoryPoint {
  const totalDistance = distance(from, to);
  if (totalDistance <= maxDistance || totalDistance <= 0) {
    return { x: clamp(to.x, -6, 106), y: clamp(to.y, -6, 106) };
  }

  const ratio = maxDistance / totalDistance;
  return {
    x: clamp(lerp(from.x, to.x, ratio), -6, 106),
    y: clamp(lerp(from.y, to.y, ratio), -6, 106),
  };
}

function movePlayerForTick(input: {
  current: TrajectoryPoint;
  target: TrajectoryPoint;
  maxDistance: number;
  intent: PlayerMoveIntent;
}): { x: number; y: number; move: PlayerMotion } {
  const target = {
    x: clamp(input.target.x, 0, 100),
    y: clamp(input.target.y, 0, 100),
  };
  const current = {
    x: clamp(input.current.x, 0, 100),
    y: clamp(input.current.y, 0, 100),
  };
  const next = moveToward(current, target, Math.max(0, input.maxDistance));
  const dx = target.x - current.x;
  const dy = target.y - current.y;
  const length = Math.hypot(dx, dy);
  const directionX = length > 0 ? Number((dx / length).toFixed(4)) : 0;
  const directionY = length > 0 ? Number((dy / length).toFixed(4)) : 0;

  return {
    x: next.x,
    y: next.y,
    move: {
      fromX: current.x,
      fromY: current.y,
      toX: next.x,
      toY: next.y,
      intent: input.intent,
      directionX,
      directionY,
      targetX: target.x,
      targetY: target.y,
    },
  };
}

function createPlayerMotion(input: {
  current: TrajectoryPoint;
  next: TrajectoryPoint;
  target: TrajectoryPoint;
  intent: PlayerMoveIntent;
}): PlayerMotion {
  const dx = input.target.x - input.current.x;
  const dy = input.target.y - input.current.y;
  const length = Math.hypot(dx, dy);

  return {
    fromX: clamp(input.current.x, 0, 100),
    fromY: clamp(input.current.y, 0, 100),
    toX: clamp(input.next.x, 0, 100),
    toY: clamp(input.next.y, 0, 100),
    intent: input.intent,
    directionX: length > 0 ? Number((dx / length).toFixed(4)) : 0,
    directionY: length > 0 ? Number((dy / length).toFixed(4)) : 0,
    targetX: clamp(input.target.x, 0, 100),
    targetY: clamp(input.target.y, 0, 100),
  };
}

function evaluateBallPressure(input: {
  actor: InternalLineupPlayer;
  defending: InternalLineupPlayer[];
  ball: TrajectoryPoint;
  possession: Side;
  previousPositionState: PositionState;
}) {
  const direction = attackDirection(input.possession);
  const actorPosition =
    input.previousPositionState.players.get(input.actor.userPlayerId) ?? input.actor.anchors;
  const pressurePoints = input.defending
    .filter((player) => player.role !== "GK")
    .map((defender) => {
      const position =
        input.previousPositionState.players.get(defender.userPlayerId) ?? defender.anchors;
      const defenderDistance = Math.min(
        distance(position, input.ball),
        distance(position, actorPosition),
      );
      const forwardGap = (position.y - input.ball.y) * direction;
      const lateralGap = Math.abs(position.x - input.ball.x);
      return {
        distance: defenderDistance,
        isFront: forwardGap >= -1.5 && lateralGap <= 15,
        isRear: forwardGap < -1.5 && lateralGap <= 12,
      };
    });
  const distances = pressurePoints.map((item) => item.distance);
  const nearestDistance = distances.sort((left, right) => left - right)[0] ?? 30;
  const nearbyCount = distances.filter((value) => value <= 8).length;
  const frontDistances = pressurePoints
    .filter((item) => item.isFront)
    .map((item) => item.distance)
    .sort((left, right) => left - right);
  const rearDistances = pressurePoints
    .filter((item) => item.isRear)
    .map((item) => item.distance)
    .sort((left, right) => left - right);
  const frontDistance = frontDistances[0] ?? 30;
  const rearDistance = rearDistances[0] ?? 30;
  const frontNearbyCount = frontDistances.filter((value) => value <= 9).length;

  return {
    distance: nearestDistance,
    nearbyCount,
    frontDistance,
    rearDistance,
    frontNearbyCount,
    score: clamp(
      (12 - frontDistance) / 10 + frontNearbyCount * 0.09 + (rearDistance <= 3 ? 0.08 : 0),
      0,
      1,
    ),
  };
}

function evaluateForwardCarrySpace(input: {
  actor: InternalLineupPlayer;
  defending: InternalLineupPlayer[];
  ball: TrajectoryPoint;
  possession: Side;
  previousPositionState: PositionState;
}) {
  return evaluateForwardCarryLane(input).score;
}

function evaluateForwardCarryLane(input: {
  actor: InternalLineupPlayer;
  defending: InternalLineupPlayer[];
  ball: TrajectoryPoint;
  possession: Side;
  previousPositionState: PositionState;
}) {
  const direction = attackDirection(input.possession);
  const role = normalizeRole(input.actor.role);
  const roleBonus = role === "W" || role === "ST" ? 0.12 : role === "CM" ? 0.08 : 0;
  const finalThird = isFinalThird(input.possession, input.ball.y);
  const probeDepth = finalThird ? 9 : 13;
  const centerPull = clamp((50 - input.ball.x) * (finalThird ? 0.2 : 0.12), -4.5, 4.5);
  const defenders = input.defending
    .filter((player) => normalizeRole(player.role) !== "GK")
    .map((player) => ({
      player,
      position: getPlayerPosition(input.previousPositionState, player),
    }));
  const lateralOffsets = [-8, -4, 0, 4, 8];
  const candidates = lateralOffsets.map((offset) => {
    const target = {
      x: clamp(input.ball.x + centerPull + offset, 7, 93),
      y: clamp(input.ball.y + direction * probeDepth, 6, 94),
    };
    const laneClearance =
      defenders
        .map(({ position }) => distanceToSegment(position, input.ball, target))
        .sort((left, right) => left - right)[0] ?? 24;
    const targetClearance =
      defenders
        .map(({ position }) => distance(position, target))
        .sort((left, right) => left - right)[0] ?? 28;
    const nearestAhead =
      defenders
        .map(({ position }) => {
          const forwardGap = (position.y - input.ball.y) * direction;
          const lateralGap = Math.abs(position.x - target.x);
          return forwardGap >= -1.5 && lateralGap <= 11 ? Math.max(0, forwardGap) : 28;
        })
        .sort((left, right) => left - right)[0] ?? 28;
    const routeCentrality = clamp(1 - Math.abs(target.x - 50) / 48, 0, 1);
    const score = clamp(
      clamp((laneClearance - 2) / 10, 0, 1) * 0.46 +
        clamp((nearestAhead - 3) / 16, 0, 1) * 0.3 +
        clamp((targetClearance - 3) / 14, 0, 1) * 0.14 +
        routeCentrality * (finalThird ? 0.08 : 0.03) +
        roleBonus,
      0,
      1,
    );

    return { target, score };
  });

  return (
    candidates.sort(
      (left, right) =>
        right.score - left.score ||
        Math.abs(left.target.x - input.ball.x) - Math.abs(right.target.x - input.ball.x),
    )[0] ?? {
      target: {
        x: input.ball.x,
        y: clamp(input.ball.y + direction * probeDepth, 6, 94),
      },
      score: 0,
    }
  );
}

function getDribbleTrait(player: InternalLineupPlayer) {
  const dribbleBias = getClampedPlayerAiTendency(player, "dribbleBias", 1, 0.65, 1.75);
  const flairBias = getClampedPlayerAiTendency(player, "flairBias", 0, 0, 1);
  const base =
    (player.raw.stats.dribbling * 0.42 +
      player.raw.stats.speed * 0.26 +
      player.raw.stats.acceleration * 0.22 +
      player.raw.stats.balance * 0.1) /
    100;

  return clamp(base * dribbleBias + flairBias * 0.08, 0, 1.35);
}

function evaluateDribbleDuelContext(input: {
  actor: InternalLineupPlayer;
  defending: InternalLineupPlayer[];
  ball: TrajectoryPoint;
  target: TrajectoryPoint;
  possession: Side;
  previousPositionState: PositionState;
  pressDefender?: InternalLineupPlayer | null;
}) {
  const direction = attackDirection(input.possession);
  const pressDefenderId = input.pressDefender?.userPlayerId ?? null;
  const candidates = input.defending
    .filter((player) => player.role !== "GK")
    .map((defender) => {
      const position =
        input.previousPositionState.players.get(defender.userPlayerId) ?? defender.anchors;
      const distanceToBall = Math.min(
        distance(position, input.ball),
        distance(position, input.actor.anchors),
      );
      const distanceToLane = distanceToSegment(position, input.ball, input.target);
      const forwardGap = (position.y - input.ball.y) * direction;
      const lateralGap = Math.abs(position.x - input.ball.x);
      const isFacing = forwardGap >= -1.8 && forwardGap <= 16 && lateralGap <= 13;
      const isOnLane = distanceToLane <= 6.2 && distanceToBall <= 18;
      const isPressing = defender.userPlayerId === pressDefenderId && distanceToBall <= 11.5;

      return {
        player: defender,
        position,
        distanceToBall,
        distanceToLane,
        isFacing,
        isOnLane,
        isPressing,
        score: distanceToBall - (isPressing ? 5 : 0) - (isOnLane ? 3.5 : 0) - (isFacing ? 2.5 : 0),
      };
    })
    .sort((left, right) => left.score - right.score);
  const nearest = candidates[0] ?? null;
  const nearbyCount = candidates.filter((item) => item.distanceToBall <= 8.5).length;
  const laneCount = candidates.filter((item) => item.isOnLane).length;
  const facingCount = candidates.filter(
    (item) => item.isFacing && item.distanceToBall <= 14,
  ).length;
  const pressCandidate = candidates.find((item) => item.isPressing) ?? null;
  const duel = pressCandidate ?? nearest;
  const canUseSkill = Boolean(
    duel &&
    (duel.distanceToBall <= 8.5 ||
      duel.isOnLane ||
      duel.isFacing ||
      duel.isPressing ||
      laneCount > 0 ||
      facingCount > 0),
  );

  return {
    defender: duel?.player ?? null,
    nearestDistance: nearest?.distanceToBall ?? 30,
    nearbyCount,
    laneCount,
    facingCount,
    isPressed: Boolean(pressCandidate),
    isOneOnOne: canUseSkill && nearbyCount <= 1 && laneCount <= 1,
    isOneOnMany: canUseSkill && (nearbyCount >= 2 || laneCount >= 2 || facingCount >= 2),
    canUseSkill,
  };
}

function resolveDribbleSkill(player: InternalLineupPlayer, context: { canUseSkill: boolean }) {
  return context.canUseSkill ? getChargedSkill(player, "dribble") : null;
}

function buildDribbleBallPath(input: {
  skill: EPlayerSkill | null;
  from: TrajectoryPoint;
  to: TrajectoryPoint;
  random: () => number;
}) {
  if (input.skill === EPlayerSkill.LIGHTNING_DRIBBLE) {
    return buildLightningDribbleTrajectory(
      input.from.x,
      input.from.y,
      input.to.x,
      input.to.y,
      FRAMES_PER_ACTION,
      input.random,
    );
  }

  if (input.skill === EPlayerSkill.DRIBBLE_MAGIC) {
    return buildMagicDribbleTrajectory(
      input.from.x,
      input.from.y,
      input.to.x,
      input.to.y,
      FRAMES_PER_ACTION,
      input.random,
    );
  }

  return pathBetween(input.from, input.to);
}

function resolveTakeOnOutcome(input: {
  actor: InternalLineupPlayer;
  defender: InternalLineupPlayer | null;
  skill: EPlayerSkill | null;
  duel: ReturnType<typeof evaluateDribbleDuelContext>;
  random: () => number;
}) {
  if (!input.defender || !input.duel.canUseSkill) {
    return { success: true, chance: 1, defender: input.defender };
  }

  const activation = input.skill
    ? resolveSkillActivation(
        input.skill,
        createSkillContext(input.actor, input.defender, input.defender, input.random),
      )
    : null;
  const dribbleBias = getClampedPlayerAiTendency(input.actor, "dribbleBias", 1, 0.65, 1.75);
  const flairBias = getClampedPlayerAiTendency(input.actor, "flairBias", 0, 0, 1);
  const attackerScore =
    input.actor.raw.stats.dribbling * 0.44 +
    input.actor.raw.stats.speed * 0.24 +
    input.actor.raw.stats.acceleration * 0.2 +
    input.actor.raw.stats.balance * 0.12 +
    (activation?.attackBonus ?? 0) +
    (dribbleBias - 1) * 18 +
    flairBias * 8;
  const defenderScore =
    input.defender.raw.stats.tackle * 0.5 +
    input.defender.raw.stats.speed * 0.22 +
    input.defender.raw.stats.acceleration * 0.16 +
    input.defender.raw.stats.balance * 0.12 -
    (activation?.defensePenalty ?? 0);
  const crowdPenalty = input.duel.isOneOnMany ? 0.1 : 0;
  const skillFloor =
    input.skill === EPlayerSkill.LIGHTNING_DRIBBLE
      ? 0.58
      : input.skill === EPlayerSkill.DRIBBLE_MAGIC
        ? 0.48
        : 0.28;
  const chance = clamp(
    0.48 + (attackerScore - defenderScore) / 150 - crowdPenalty,
    skillFloor,
    input.skill === EPlayerSkill.LIGHTNING_DRIBBLE
      ? 0.92
      : input.skill
        ? 0.84 + flairBias * 0.04
        : 0.76 + flairBias * 0.03,
  );
  const roll = input.random();

  return {
    success: Boolean(activation?.dribbleSuccess ?? roll < chance),
    chance,
    defender: input.defender,
  };
}

function pitchDistanceMeters(from: TrajectoryPoint, to: TrajectoryPoint) {
  const lateralMeters = ((from.x - to.x) / PITCH_COORDINATE_MAX) * PITCH_WIDTH_METERS;
  const lengthMeters = ((from.y - to.y) / PITCH_COORDINATE_MAX) * PITCH_LENGTH_METERS;

  return Math.hypot(lateralMeters, lengthMeters);
}

function distanceToAttackingGoal(possession: Side, point: TrajectoryPoint) {
  const goalY = possession === "home" ? 4 : 96;
  return pitchDistanceMeters(point, { x: 50, y: goalY });
}

function isFinalThird(possession: Side, y: number) {
  return possession === "home" ? y <= 35 : y >= 65;
}

function resolveLooseBallContest(input: {
  latestTick: MatchSnapshot;
  homeLineup: InternalLineupPlayer[];
  awayLineup: InternalLineupPlayer[];
  previousPositionState: PositionState;
}): {
  event:
    | EMatchEvent.PASS
    | EMatchEvent.FREE_KICK
    | EMatchEvent.THROW_IN
    | EMatchEvent.CORNER_KICK
    | EMatchEvent.GOAL_KICK
    | EMatchEvent.GOALKEEPER_SAVE
    | EMatchEvent.BLOCK
    | EMatchEvent.SKILL_USED
    | EMatchEvent.TACKLE
    | EMatchEvent.SLIDE_TACKLE;
  receiver: InternalLineupPlayer;
  challenger: InternalLineupPlayer | null;
  winner: InternalLineupPlayer | null;
  actorId: number;
  ball: TrajectoryPoint;
  receiverDistanceToBall: number;
  challengerDistanceToBall: number | null;
} | null {
  const event = input.latestTick.highlight?.event;
  if (
    event !== EMatchEvent.PASS &&
    event !== EMatchEvent.FREE_KICK &&
    event !== EMatchEvent.THROW_IN &&
    event !== EMatchEvent.CORNER_KICK &&
    event !== EMatchEvent.GOAL_KICK &&
    event !== EMatchEvent.GOALKEEPER_SAVE &&
    event !== EMatchEvent.BLOCK &&
    event !== EMatchEvent.SKILL_USED &&
    event !== EMatchEvent.TACKLE &&
    event !== EMatchEvent.SLIDE_TACKLE
  ) {
    return null;
  }
  if (input.latestTick.ball.ownerPlayerId != null) return null;

  const allPlayers = [...input.homeLineup, ...input.awayLineup];
  const receiverId = input.latestTick.highlight?.secondaryPlayerId;
  const isImpactLooseBall =
    event === EMatchEvent.TACKLE ||
    event === EMatchEvent.SLIDE_TACKLE ||
    event === EMatchEvent.BLOCK ||
    event === EMatchEvent.SKILL_USED;
  const receiver =
    (event === EMatchEvent.GOALKEEPER_SAVE || isImpactLooseBall
      ? allPlayers
          .map((player) => {
            const position =
              input.previousPositionState.players.get(player.userPlayerId) ?? player.anchors;
            return { player, distance: distance(position, input.latestTick.ball) };
          })
          .sort((left, right) => left.distance - right.distance)[0]?.player
      : allPlayers.find((player) => player.userPlayerId === receiverId)) ?? null;
  if (!receiver) return null;

  const possession = input.latestTick.possession ?? receiver.side;
  const challengingLineup = receiver.side === "home" ? input.awayLineup : input.homeLineup;
  const ball = advanceLooseBall(input.latestTick);
  const receiverPosition =
    input.previousPositionState.players.get(receiver.userPlayerId) ?? receiver.anchors;
  const receiverDistanceToBall = distance(receiverPosition, ball);
  const challenger =
    challengingLineup
      .filter((player) => player.role !== "GK" || distance(player.anchors, ball) <= 24)
      .map((player) => {
        const position =
          input.previousPositionState.players.get(player.userPlayerId) ?? player.anchors;
        return { player, distance: distance(position, ball) };
      })
      .sort((left, right) => left.distance - right.distance)[0] ?? null;
  const teammateSupport =
    allPlayers
      .filter(
        (player) =>
          player.side === possession &&
          player.userPlayerId !== receiver.userPlayerId &&
          player.role !== "GK",
      )
      .map((player) => {
        const position =
          input.previousPositionState.players.get(player.userPlayerId) ?? player.anchors;
        return { player, distance: distance(position, ball) };
      })
      .sort((left, right) => left.distance - right.distance)[0] ?? null;
  const challengerDistanceToBall = challenger?.distance ?? null;

  let winner: InternalLineupPlayer | null = null;
  if (
    challenger &&
    challenger.distance <= BALL_CONTROL_DISTANCE &&
    challenger.distance + 0.35 < receiverDistanceToBall
  ) {
    winner = challenger.player;
  } else if (receiverDistanceToBall <= BALL_CONTROL_DISTANCE) {
    winner = receiver;
  } else if (
    teammateSupport &&
    teammateSupport.distance <= BALL_CONTROL_DISTANCE &&
    teammateSupport.distance + 0.2 < receiverDistanceToBall
  ) {
    winner = teammateSupport.player;
  }

  if (winner) {
    return {
      event,
      receiver,
      challenger: challenger?.player ?? null,
      winner,
      actorId: input.latestTick.highlight?.actorPlayerId ?? receiver.userPlayerId,
      ball,
      receiverDistanceToBall,
      challengerDistanceToBall,
    };
  }

  if (receiverDistanceToBall <= BALL_CONTROL_DISTANCE && !challenger) {
    return null;
  }

  return {
    event,
    receiver,
    challenger: challenger?.player ?? null,
    winner: null,
    actorId: input.latestTick.highlight?.actorPlayerId ?? receiver.userPlayerId,
    ball,
    receiverDistanceToBall,
    challengerDistanceToBall,
  };
}

function isOutOfPlayRestartEvent(event: EMatchEvent | null) {
  return (
    event === EMatchEvent.THROW_IN ||
    event === EMatchEvent.CORNER_KICK ||
    event === EMatchEvent.GOAL_KICK
  );
}

function isOutOfPlayBall(ball: TrajectoryPoint) {
  return ball.y <= 4.2 || ball.y >= 95.8 || ball.x <= 4.2 || ball.x >= 95.8;
}

function getOutOfPlayProbeBall(snapshot: MatchSnapshot): TrajectoryPoint {
  const current = { x: snapshot.ball.x, y: snapshot.ball.y };
  if (isOutOfPlayBall(current) || snapshot.ball.ownerPlayerId != null) return current;

  const event = snapshot.highlight?.event ?? null;
  const canRollOut =
    event === EMatchEvent.GOALKEEPER_SAVE ||
    event === EMatchEvent.BLOCK ||
    event === EMatchEvent.SKILL_USED ||
    event === EMatchEvent.TACKLE ||
    event === EMatchEvent.SLIDE_TACKLE ||
    event === EMatchEvent.SHOOT;
  if (!canRollOut) return current;

  const projected = advanceLooseBall(snapshot);
  return isOutOfPlayBall(projected) ? projected : current;
}

function resolveOutOfPlayEvent(input: {
  latestTick: MatchSnapshot;
  homeLineup: InternalLineupPlayer[];
  awayLineup: InternalLineupPlayer[];
}): {
  event: EMatchEvent.THROW_IN | EMatchEvent.CORNER_KICK | EMatchEvent.GOAL_KICK;
  label: string;
  restartSide: Side;
  taker: InternalLineupPlayer;
  spot: TrajectoryPoint;
} | null {
  const ball = getOutOfPlayProbeBall(input.latestTick);
  const allLineups = { home: input.homeLineup, away: input.awayLineup };
  const allPlayers = [...input.homeLineup, ...input.awayLineup];
  const keeperTouchSide =
    input.latestTick.highlight?.event === EMatchEvent.GOALKEEPER_SAVE
      ? (input.latestTick.possession ??
        allPlayers.find(
          (player) =>
            (player.userPlayerId === input.latestTick.highlight?.actorPlayerId ||
              player.userPlayerId === input.latestTick.highlight?.secondaryPlayerId) &&
            normalizeRole(player.role) === "GK",
        )?.side ??
        null)
      : null;
  const lastTouchSide =
    keeperTouchSide ??
    input.latestTick.highlight?.teamSide ??
    input.latestTick.possession ??
    "home";

  if (ball.y <= 4.2 || ball.y >= 95.8) {
    const defendingGoalSide: Side = ball.y <= 4.2 ? "away" : "home";
    const attackingSide: Side = defendingGoalSide === "home" ? "away" : "home";
    const isKeeperParry = input.latestTick.highlight?.event === EMatchEvent.GOALKEEPER_SAVE;
    const isCorner = isKeeperParry || lastTouchSide === defendingGoalSide;
    const restartSide = isCorner ? attackingSide : defendingGoalSide;
    const spot = isCorner
      ? { x: ball.x < 50 ? 4 : 96, y: defendingGoalSide === "away" ? 4 : 96 }
      : { x: 50, y: defendingGoalSide === "away" ? 9 : 91 };
    const taker = isCorner
      ? (findNearestPlayer(allLineups[restartSide], spot, (player) => player.role !== "GK") ??
        allLineups[restartSide][0])
      : (allLineups[restartSide].find((player) => player.role === "GK") ??
        allLineups[restartSide][0]);

    return {
      event: isCorner ? EMatchEvent.CORNER_KICK : EMatchEvent.GOAL_KICK,
      label: isCorner
        ? `${restartSide === "home" ? "Home" : "Away"} duoc phat goc`
        : `${restartSide === "home" ? "Home" : "Away"} phat bong len`,
      restartSide,
      taker,
      spot,
    };
  }

  if (ball.x <= 4.2 || ball.x >= 95.8) {
    const restartSide: Side = lastTouchSide === "home" ? "away" : "home";
    const spot = { x: ball.x <= 4.2 ? 4 : 96, y: clamp(ball.y, 6, 94) };
    const taker =
      findNearestPlayer(allLineups[restartSide], spot, (player) => player.role !== "GK") ??
      allLineups[restartSide][0];
    return {
      event: EMatchEvent.THROW_IN,
      label: `${restartSide === "home" ? "Home" : "Away"} duoc nem bien`,
      restartSide,
      taker,
      spot,
    };
  }

  return null;
}

function resolveOutOfPlayRestart(input: {
  latestTick: MatchSnapshot;
  homeLineup: InternalLineupPlayer[];
  awayLineup: InternalLineupPlayer[];
  previousPositionState: PositionState;
  nextTick: number;
}): {
  event: EMatchEvent.PASS;
  deadBallEvent: EMatchEvent.THROW_IN | EMatchEvent.CORNER_KICK | EMatchEvent.GOAL_KICK;
  label: string;
  possession: Side;
  taker: InternalLineupPlayer;
  receiver: InternalLineupPlayer;
  target: TrajectoryPoint;
} {
  const deadBallEvent =
    input.latestTick.highlight?.event === EMatchEvent.CORNER_KICK ||
    input.latestTick.highlight?.event === EMatchEvent.GOAL_KICK
      ? input.latestTick.highlight.event
      : EMatchEvent.THROW_IN;
  const possession = input.latestTick.possession ?? "home";
  const lineup = possession === "home" ? input.homeLineup : input.awayLineup;
  const opponentLineup = possession === "home" ? input.awayLineup : input.homeLineup;
  const taker =
    lineup.find((player) => player.userPlayerId === input.latestTick.highlight?.actorPlayerId) ??
    findNearestPlayer(
      lineup,
      input.latestTick.ball,
      (player) => deadBallEvent === EMatchEvent.GOAL_KICK || player.role !== "GK",
    ) ??
    lineup[0];
  const direction = attackDirection(possession);

  if (deadBallEvent === EMatchEvent.CORNER_KICK) {
    const boxTarget = getCornerDeliveryTarget({
      cornerSpot: input.latestTick.ball,
      possession,
      nextTick: input.nextTick,
    });
    const cornerRunnerCount = getSetPieceRunnerCount(lineup, "cornerCommitment");
    const eligibleReceiverIds = new Set(
      lineup
        .filter((player) => player.userPlayerId !== taker.userPlayerId && player.role !== "GK")
        .sort((left, right) => getCornerAerialRating(right) - getCornerAerialRating(left))
        .slice(0, cornerRunnerCount)
        .map((player) => player.userPlayerId),
    );
    const receiver =
      lineup
        .filter((player) => player.userPlayerId !== taker.userPlayerId && player.role !== "GK")
        .filter((player) => eligibleReceiverIds.has(player.userPlayerId))
        .map((player) => ({
          player,
          score:
            distance(getPlayerPosition(input.previousPositionState, player), boxTarget) -
            getCornerAerialRating(player) * 0.08,
        }))
        .sort((left, right) => left.score - right.score)[0]?.player ?? taker;

    return {
      event: EMatchEvent.PASS,
      deadBallEvent,
      label: `${taker.shortName} treo bong phat goc cho ${receiver.shortName}`,
      possession,
      taker,
      receiver,
      target: boxTarget,
    };
  }

  if (deadBallEvent === EMatchEvent.GOAL_KICK) {
    const receiver =
      lineup
        .filter((player) => player.userPlayerId !== taker.userPlayerId && player.role !== "GK")
        .map((player) => ({
          player,
          score:
            Math.abs(player.anchors.y - (possession === "home" ? 58 : 42)) +
            Math.abs(player.anchors.x - 50) * 0.3,
        }))
        .sort((left, right) => left.score - right.score)[0]?.player ?? taker;
    const target = moveToward(
      input.latestTick.ball,
      { x: receiver.anchors.x, y: clamp(receiver.anchors.y + direction * 10, 8, 92) },
      PASS_SPEED_UNITS_PER_TICK,
    );

    return {
      event: EMatchEvent.PASS,
      deadBallEvent,
      label: `${taker.shortName} phat bong len`,
      possession,
      taker,
      receiver,
      target,
    };
  }

  const receiver =
    lineup
      .filter((player) => player.userPlayerId !== taker.userPlayerId && player.role !== "GK")
      .map((player) => {
        const marker =
          findNearestPlayer(opponentLineup, player.anchors, (opponent) => opponent.role !== "GK") ??
          opponentLineup[0];
        return {
          player,
          score:
            distance(player.anchors, input.latestTick.ball) +
            (marker ? Math.max(0, 10 - distance(marker.anchors, player.anchors)) : 0),
        };
      })
      .sort((left, right) => left.score - right.score)[0]?.player ?? taker;
  const target = moveToward(
    input.latestTick.ball,
    receiver.anchors,
    PASS_SPEED_UNITS_PER_TICK * 0.75,
  );

  return {
    event: EMatchEvent.PASS,
    deadBallEvent,
    label: `${taker.shortName} nem bien cho ${receiver.shortName}`,
    possession,
    taker,
    receiver,
    target,
  };
}

function isCornerDeliverySnapshot(snapshot: MatchSnapshot) {
  return (
    snapshot.highlight?.event === EMatchEvent.PASS &&
    snapshot.highlight.label.toLowerCase().includes("phat goc")
  );
}

function resolveCornerDeliveryResult(input: {
  latestTick: MatchSnapshot;
  homeLineup: InternalLineupPlayer[];
  awayLineup: InternalLineupPlayer[];
  previousPositionState: PositionState;
  nextTick: number;
}): CornerDeliveryResult | null {
  if (!isCornerDeliverySnapshot(input.latestTick)) return null;

  const possession = input.latestTick.possession ?? input.latestTick.highlight.teamSide ?? "home";
  const attacking = possession === "home" ? input.homeLineup : input.awayLineup;
  const defending = possession === "home" ? input.awayLineup : input.homeLineup;
  const deliveryPoint = { x: input.latestTick.ball.x, y: input.latestTick.ball.y };
  const keeper = defending.find((player) => normalizeRole(player.role) === "GK") ?? defending[0];
  const intendedReceiver =
    attacking.find(
      (player) => player.userPlayerId === input.latestTick.highlight.secondaryPlayerId,
    ) ?? null;
  const attacker =
    intendedReceiver ??
    attacking
      .filter((player) => normalizeRole(player.role) !== "GK")
      .map((player) => {
        const position = getPlayerPosition(input.previousPositionState, player);
        return {
          player,
          score: distance(position, deliveryPoint) * 6.5 - getCornerAerialRating(player) * 0.1,
        };
      })
      .sort((left, right) => left.score - right.score)[0]?.player ??
    attacking[0];
  const nearestDefender =
    defending
      .filter((player) => normalizeRole(player.role) !== "GK")
      .map((player) => {
        const position = getPlayerPosition(input.previousPositionState, player);
        return {
          player,
          position,
          distanceToDelivery: distance(position, deliveryPoint),
        };
      })
      .sort((left, right) => left.distanceToDelivery - right.distanceToDelivery)[0] ?? null;
  const attackerPosition = getPlayerPosition(input.previousPositionState, attacker);
  const attackerScore =
    getCornerAerialRating(attacker) -
    distance(attackerPosition, deliveryPoint) * 5.5 +
    (intendedReceiver?.userPlayerId === attacker.userPlayerId ? 12 : 0);
  const defenderScore = nearestDefender
    ? getCornerDefensiveAerialRating(nearestDefender.player) -
      nearestDefender.distanceToDelivery * 5.3 +
      5
    : 0;
  const duelRoll =
    ((input.nextTick * 29 +
      attacker.userPlayerId * 17 +
      (nearestDefender?.player.userPlayerId ?? 3)) %
      100) /
    100;

  if (nearestDefender && defenderScore + duelRoll * 18 > attackerScore + 8) {
    const clearTarget = getCornerClearanceTarget({
      ball: deliveryPoint,
      possession,
      defender: nearestDefender.player,
      nextTick: input.nextTick,
    });

    return {
      event: EMatchEvent.INTERCEPTION,
      label: `${nearestDefender.player.shortName} pha bong tu phat goc`,
      actor: nearestDefender.player,
      secondaryPlayerId: attacker.userPlayerId,
      possession: nearestDefender.player.side,
      target: clearTarget,
      ballPath: pathBetween(deliveryPoint, clearTarget),
      nextOwner: nearestDefender.player,
      isGoal: false,
      keeperAction: null,
      durationMsOverride: CORNER_FINISH_FRAME_DURATION_MS,
      payload: {
        cornerOutcome: "clearance",
        aerialWinnerPlayerId: nearestDefender.player.userPlayerId,
        aerialLoserPlayerId: attacker.userPlayerId,
      },
    };
  }

  const random = createDeterministicSkillRandom(input.nextTick, attacker.userPlayerId);
  const keeperPosition = getPlayerPosition(input.previousPositionState, keeper);
  const pressureDistance = nearestDefender?.distanceToDelivery ?? 9;
  const pressure = {
    distance: pressureDistance,
    score: clamp((8 - pressureDistance) / 7, 0, 1),
  };
  const distanceToGoal = distanceToAttackingGoal(possession, deliveryPoint);
  const angleScore = evaluateShotAngle(deliveryPoint, possession);
  const shotType: ShotType = "FIRST_TIME_SHOT";
  const targetSelection = chooseShotTargetPlan({
    shooter: attacker,
    defending,
    possession,
    ball: deliveryPoint,
    previousPositionState: input.previousPositionState,
    keeperPosition,
    shotType,
    pressure,
    distanceToGoal,
    angleScore,
    random,
  });
  const attackerQuality =
    attacker.raw.stats.shoot * 0.42 +
    attacker.raw.stats.balance * 0.28 +
    attacker.raw.stats.speed * 0.12 +
    attacker.raw.stats.acceleration * 0.08 +
    getCornerAerialRating(attacker) * 0.1;
  const keeperQuality =
    keeper.raw.stats.gkKeeping * 0.44 +
    keeper.raw.stats.gkReflex * 0.34 +
    keeper.raw.stats.gkDiving * 0.22;
  const aerialEdge = clamp((attackerScore - defenderScore) / 90, -0.08, 0.16);
  const goalChance = clamp(
    targetSelection.metadata.expectedGoalValue +
      aerialEdge +
      clamp((attackerQuality - keeperQuality + 12) / 180, -0.04, 0.14) +
      (distanceToGoal <= 13 ? 0.08 : 0.02) -
      pressure.score * 0.07,
    targetSelection.metadata.isOnTarget ? 0.03 : 0,
    distanceToGoal <= 10 ? 0.5 : 0.36,
  );
  const goalRoll =
    ((input.nextTick * 37 + attacker.userPlayerId * 23 + keeper.userPlayerId * 11) % 100) / 100;
  const isGoal = targetSelection.metadata.isOnTarget && goalRoll < goalChance;
  const keeperDive = buildKeeperReactionAction({
    keeper,
    keeperPosition,
    shotTarget: targetSelection.metadata.finalTargetAfterError,
    possession,
    outcome: "dive",
  });

  if (isGoal) {
    return {
      event: EMatchEvent.GOAL,
      label: `${attacker.shortName} danh dau tu phat goc ghi ban`,
      actor: attacker,
      secondaryPlayerId: keeper.userPlayerId,
      possession,
      target: targetSelection.metadata.finalTargetAfterError,
      ballPath: buildShotBallPath({
        from: deliveryPoint,
        aimTarget: targetSelection.metadata.finalTargetAfterError,
        endTarget: targetSelection.metadata.finalTargetAfterError,
        possession,
        outcome: "goal",
        shotType,
        skill: null,
        random,
      }),
      nextOwner: attacker,
      isGoal: true,
      keeperAction: keeperDive,
      durationMsOverride: CORNER_FINISH_FRAME_DURATION_MS,
      payload: {
        cornerOutcome: "header_goal",
        shotMetadata: {
          ...targetSelection.metadata,
          expectedGoalValue: goalChance,
          goalkeeperAction: "dive",
          goalkeeperTarget: keeperDive.target,
        },
      },
    };
  }

  const isKeeperSave = targetSelection.metadata.isOnTarget;
  const savePoint = {
    x: clamp(lerp(targetSelection.metadata.finalTargetAfterError.x, keeperPosition.x, 0.2), 36, 64),
    y: clamp((possession === "home" ? 4 : 96) - attackDirection(possession) * 4.6, 5, 95),
  };
  const catchChance = isKeeperSave
    ? calculateKeeperCatchChance({
        keeper,
        shooterQuality: attackerQuality,
        keeperQuality,
        saveDifficulty: targetSelection.metadata.saveDifficulty,
        shotType,
        shotSpeed: targetSelection.metadata.shotSpeed,
        finalTarget: targetSelection.metadata.finalTargetAfterError,
      })
    : 0;
  const catchRoll =
    ((input.nextTick * 47 + attacker.userPlayerId * 13 + keeper.userPlayerId * 19) % 100) / 100;
  const isCaught = isKeeperSave && catchRoll < catchChance;
  const keeperAction = isKeeperSave
    ? buildKeeperReactionAction({
        keeper,
        keeperPosition,
        shotTarget: savePoint,
        possession,
        outcome: isCaught ? "catch" : "parry",
      })
    : keeperDive;
  const target = isKeeperSave
    ? isCaught
      ? savePoint
      : getKeeperParryTarget({
          savePoint,
          ball: deliveryPoint,
          possession,
          nextTick: input.nextTick,
        })
    : targetSelection.metadata.finalTargetAfterError;

  return {
    event: isKeeperSave ? EMatchEvent.GOALKEEPER_SAVE : EMatchEvent.SHOOT,
    label: isCaught
      ? `${keeper.shortName} bat gon cu danh dau tu phat goc`
      : isKeeperSave
        ? `${keeper.shortName} bay nguoi can pha cu danh dau tu phat goc`
        : `${attacker.shortName} danh dau tu phat goc ra ngoai`,
    actor: isKeeperSave ? keeper : attacker,
    secondaryPlayerId: isKeeperSave ? attacker.userPlayerId : keeper.userPlayerId,
    possession: isKeeperSave ? keeper.side : possession,
    target,
    ballPath: buildShotBallPath({
      from: deliveryPoint,
      aimTarget: targetSelection.metadata.finalTargetAfterError,
      impactTarget: isKeeperSave ? savePoint : undefined,
      endTarget: target,
      possession,
      outcome: isKeeperSave ? "save" : "miss",
      shotType,
      skill: null,
      random,
    }),
    nextOwner: isKeeperSave ? keeper : keeper,
    isGoal: false,
    keeperAction,
    forceAttachBall: isCaught,
    durationMsOverride: isCaught ? FRAME_DURATION_MS : CORNER_FINISH_FRAME_DURATION_MS,
    payload: {
      cornerOutcome: isCaught ? "keeper_catch" : isKeeperSave ? "keeper_save" : "header_miss",
      shooterPlayerId: attacker.userPlayerId,
      keeperPlayerId: keeper.userPlayerId,
      shotMetadata: {
        ...targetSelection.metadata,
        expectedGoalValue: goalChance,
        goalkeeperAction: isCaught ? "catch" : isKeeperSave ? "parry" : "dive",
        goalkeeperTarget: keeperAction.target,
      },
    },
  };
}

function getCornerDeliveryTarget(input: {
  cornerSpot: TrajectoryPoint;
  possession: Side;
  nextTick: number;
}) {
  const direction = attackDirection(input.possession);
  const goalY = input.possession === "home" ? 4 : 96;
  const variant = input.nextTick % 4;
  const farPost = input.cornerSpot.x < 50 ? 57 : 43;
  const nearPost = input.cornerSpot.x < 50 ? 43 : 57;
  return {
    x: clamp(variant === 0 ? nearPost : variant === 1 ? farPost : 50 + (variant - 2) * 6, 39, 61),
    y: clamp(goalY - direction * (variant <= 1 ? 9.5 : 13.5), 7, 93),
  };
}

function getCornerAerialRating(player: InternalLineupPlayer) {
  const role = normalizeRole(player.role);
  return (
    player.raw.stats.balance * 0.36 +
    player.raw.stats.shoot * 0.26 +
    player.raw.stats.speed * 0.14 +
    player.raw.stats.acceleration * 0.12 +
    player.raw.stats.stamina * 0.08 +
    (role === "ST" ? 16 : role === "CB" ? 12 : role === "CM" ? 5 : 0)
  );
}

function getCornerDefensiveAerialRating(player: InternalLineupPlayer) {
  const role = normalizeRole(player.role);
  return (
    player.raw.stats.balance * 0.3 +
    player.raw.stats.tackle * 0.3 +
    player.raw.stats.speed * 0.12 +
    player.raw.stats.acceleration * 0.1 +
    player.raw.stats.stamina * 0.08 +
    (role === "CB" ? 18 : role === "FB" ? 8 : role === "DM" ? 6 : 0)
  );
}

function getCornerClearanceTarget(input: {
  ball: TrajectoryPoint;
  possession: Side;
  defender: InternalLineupPlayer;
  nextTick: number;
}) {
  const direction = attackDirection(input.possession);
  const side = input.nextTick % 2 === 0 ? -1 : 1;
  return {
    x: clamp(input.ball.x + side * (10 + (input.defender.userPlayerId % 5)), 6, 94),
    y: clamp(input.ball.y - direction * 24, 8, 92),
  };
}

function buildCornerCrossPath(input: {
  from: TrajectoryPoint;
  to: TrajectoryPoint;
  possession: Side;
  nextTick: number;
}): TrajectoryPoint[] {
  const direction = attackDirection(input.possession);
  const curveSide = input.from.x < 50 ? 1 : -1;
  return Array.from({ length: FRAMES_PER_ACTION }, (_, index) => {
    const t = (index + 1) / FRAMES_PER_ACTION;
    const eased = t * t * (3 - 2 * t);
    const arc = Math.sin(Math.PI * t);
    return {
      x: clamp(lerp(input.from.x, input.to.x, eased) + curveSide * arc * 7.2, 0, 100),
      y: clamp(lerp(input.from.y, input.to.y, eased) - direction * arc * 5.6, 0, 100),
    };
  });
}

function getCornerKickAttackTargets(input: {
  attacking: InternalLineupPlayer[];
  defending: InternalLineupPlayer[];
  possession: Side;
  ball: TrajectoryPoint;
  target: TrajectoryPoint;
  takerId: number;
  receiverId: number;
}) {
  const setupTargets = getCornerKickSetupTargets({
    attacking: input.attacking,
    defending: input.defending,
    possession: input.possession,
    ball: input.ball,
    takerId: input.takerId,
  });
  const targets = new Map<number, SetPiecePlayerTarget>(setupTargets);
  const direction = attackDirection(input.possession);
  const runnerOffsets = [
    { x: 0, y: 0 },
    { x: -6, y: -direction * 2 },
    { x: 6, y: -direction * 2.5 },
    { x: -10, y: -direction * 6 },
    { x: 10, y: -direction * 6 },
  ];
  const runners = input.attacking
    .filter(
      (player) => player.userPlayerId !== input.takerId && normalizeRole(player.role) !== "GK",
    )
    .sort((left, right) => getCornerAerialRating(right) - getCornerAerialRating(left));
  const cornerRunnerCount = getSetPieceRunnerCount(input.attacking, "cornerCommitment");

  runners.forEach((player, index) => {
    if (index >= cornerRunnerCount) return;
    const offset = runnerOffsets[index % runnerOffsets.length];
    targets.set(player.userPlayerId, {
      target:
        player.userPlayerId === input.receiverId
          ? input.target
          : {
              x: clamp(input.target.x + offset.x, 34, 68),
              y: clamp(input.target.y + offset.y, 6, 94),
            },
      intent: player.userPlayerId === input.receiverId ? "attack_space" : "run",
      aiState: player.userPlayerId === input.receiverId ? "RECEIVE_PASS" : "ATTACK_SPACE",
    });
  });

  input.defending.forEach((player, index) => {
    const role = normalizeRole(player.role);
    if (role === "GK") {
      const goalY = input.possession === "home" ? 4 : 96;
      targets.set(player.userPlayerId, {
        target: {
          x: clamp(lerp(50, input.target.x, 0.22), 42, 58),
          y: clamp(goalY - direction * 3.2, 5, 95),
        },
        intent: "anchor",
        aiState: "KEEPER_HOLD",
      });
      return;
    }

    const offset = runnerOffsets[index % runnerOffsets.length];
    targets.set(player.userPlayerId, {
      target: {
        x: clamp(input.target.x + offset.x * 0.82, 32, 70),
        y: clamp(input.target.y + offset.y * 0.82 - direction * 1.3, 6, 94),
      },
      intent: role === "CB" || role === "FB" ? "mark" : "cover",
      aiState: role === "CB" || role === "FB" ? "MARK_MAN" : "COVER_SPACE",
    });
  });

  return targets;
}

function getPenaltyKickSetupTargets(input: {
  attacking: InternalLineupPlayer[];
  defending: InternalLineupPlayer[];
  possession: Side;
  spot: TrajectoryPoint;
  takerId: number;
  keeperId: number | null;
}) {
  const targets = new Map<number, SetPiecePlayerTarget>();
  const direction = attackDirection(input.possession);
  const goalY = input.possession === "home" ? 4 : 96;
  const boxEdgeY = input.possession === "home" ? 22.5 : 77.5;
  const waitingY = clamp(boxEdgeY - direction * 5.2, 7, 93);
  const secondLineY = clamp(boxEdgeY - direction * 9.2, 7, 93);
  const keeper =
    input.defending.find((player) => player.userPlayerId === input.keeperId) ??
    input.defending.find((player) => normalizeRole(player.role) === "GK") ??
    input.defending[0];
  const attackingSlots = [
    { x: 34, y: waitingY },
    { x: 42, y: secondLineY },
    { x: 58, y: secondLineY },
    { x: 66, y: waitingY },
    { x: 48, y: clamp(waitingY - direction * 3.4, 7, 93) },
    { x: 52, y: clamp(waitingY - direction * 3.4, 7, 93) },
  ];
  const defendingSlots = [
    { x: 30, y: clamp(waitingY - direction * 1.4, 7, 93) },
    { x: 39, y: waitingY },
    { x: 47, y: secondLineY },
    { x: 53, y: secondLineY },
    { x: 61, y: waitingY },
    { x: 70, y: clamp(waitingY - direction * 1.4, 7, 93) },
  ];
  const attackingRank = input.attacking
    .filter(
      (player) => player.userPlayerId !== input.takerId && normalizeRole(player.role) !== "GK",
    )
    .sort((left, right) => {
      const leftRole = normalizeRole(left.role);
      const rightRole = normalizeRole(right.role);
      const leftScore =
        left.raw.stats.speed + left.raw.stats.acceleration + (leftRole === "ST" ? 12 : 0);
      const rightScore =
        right.raw.stats.speed + right.raw.stats.acceleration + (rightRole === "ST" ? 12 : 0);
      return rightScore - leftScore;
    });
  const defendingRank = input.defending
    .filter((player) => player.userPlayerId !== keeper.userPlayerId)
    .sort((left, right) => {
      const leftRole = normalizeRole(left.role);
      const rightRole = normalizeRole(right.role);
      const leftScore =
        left.raw.stats.tackle + (leftRole === "CB" ? 15 : leftRole === "FB" ? 8 : 0);
      const rightScore =
        right.raw.stats.tackle + (rightRole === "CB" ? 15 : rightRole === "FB" ? 8 : 0);
      return rightScore - leftScore;
    });

  input.attacking.forEach((player) => {
    const role = normalizeRole(player.role);
    if (player.userPlayerId === input.takerId) {
      targets.set(player.userPlayerId, {
        target: input.spot,
        intent: "anchor",
        aiState: "HOLD_POSITION",
      });
      return;
    }

    if (role === "GK") {
      targets.set(player.userPlayerId, {
        target: {
          x: clamp(lerp(player.anchors.x, 50, 0.22), 35, 65),
          y: ownGoalY(player.side) - attackDirection(player.side) * 5,
        },
        intent: "hold_depth",
        aiState: "HOLD_DEPTH",
      });
      return;
    }

    const rankIndex = Math.max(
      0,
      attackingRank.findIndex((item) => item.userPlayerId === player.userPlayerId),
    );
    const slot = attackingSlots[rankIndex % attackingSlots.length];
    targets.set(player.userPlayerId, {
      target: slot,
      intent: role === "ST" || role === "W" ? "attack_space" : "support",
      aiState: role === "ST" || role === "W" ? "ATTACK_SPACE" : "PASS_SUPPORT",
    });
  });

  input.defending.forEach((player) => {
    const role = normalizeRole(player.role);
    if (player.userPlayerId === keeper.userPlayerId || role === "GK") {
      targets.set(player.userPlayerId, {
        target: { x: 50, y: clamp(goalY - direction * 1.25, 5, 95) },
        intent: "anchor",
        aiState: "KEEPER_HOLD",
      });
      return;
    }

    const rankIndex = Math.max(
      0,
      defendingRank.findIndex((item) => item.userPlayerId === player.userPlayerId),
    );
    const slot = defendingSlots[rankIndex % defendingSlots.length];
    targets.set(player.userPlayerId, {
      target: slot,
      intent: role === "CB" || role === "FB" ? "mark" : "cover",
      aiState: role === "CB" || role === "FB" ? "MARK_MAN" : "COVER_SPACE",
    });
  });

  return targets;
}

function getCornerKickSetupTargets(input: {
  attacking: InternalLineupPlayer[];
  defending: InternalLineupPlayer[];
  possession: Side;
  ball: TrajectoryPoint;
  takerId: number;
}) {
  const targets = new Map<number, SetPiecePlayerTarget>();
  const direction = attackDirection(input.possession);
  const goalY = input.possession === "home" ? 4 : 96;
  const nearCornerLeft = input.ball.x < 50;
  const shortOption = {
    x: nearCornerLeft ? 18 : 82,
    y: clamp(goalY - direction * 9, 7, 93),
  };
  const boxSlots = [
    { x: 44, y: goalY - direction * 10 },
    { x: 52, y: goalY - direction * 9 },
    { x: 60, y: goalY - direction * 12 },
    { x: 48, y: goalY - direction * 16 },
    { x: 56, y: goalY - direction * 18 },
    { x: 38, y: goalY - direction * 14 },
  ].map((slot) => ({ x: clamp(slot.x, 8, 92), y: clamp(slot.y, 7, 93) }));
  const safetySlots = [
    { x: 35, y: goalY + direction * 34 },
    { x: 65, y: goalY + direction * 34 },
    { x: 50, y: goalY + direction * 42 },
    { x: 24, y: goalY + direction * 38 },
    { x: 76, y: goalY + direction * 38 },
  ].map((slot) => ({ x: clamp(slot.x, 8, 92), y: clamp(slot.y, 7, 93) }));
  const attackingRank = input.attacking
    .filter(
      (player) => player.userPlayerId !== input.takerId && normalizeRole(player.role) !== "GK",
    )
    .map((player) => {
      const role = normalizeRole(player.role);
      const aerial =
        player.raw.stats.balance * 0.34 +
        player.raw.stats.shoot * 0.28 +
        player.raw.stats.speed * 0.18 +
        player.raw.stats.acceleration * 0.12 +
        (role === "ST" ? 14 : role === "CB" ? 9 : role === "CM" ? 4 : 0);
      return { player, aerial };
    })
    .sort((left, right) => right.aerial - left.aerial);
  const committedCount = getSetPieceRunnerCount(input.attacking, "cornerCommitment");
  const defenders = input.defending
    .filter((player) => normalizeRole(player.role) !== "GK")
    .sort((left, right) => {
      const leftRole = normalizeRole(left.role);
      const rightRole = normalizeRole(right.role);
      const leftScore =
        left.raw.stats.tackle + (leftRole === "CB" ? 18 : leftRole === "FB" ? 8 : 0);
      const rightScore =
        right.raw.stats.tackle + (rightRole === "CB" ? 18 : rightRole === "FB" ? 8 : 0);
      return rightScore - leftScore;
    });

  input.attacking.forEach((player) => {
    const role = normalizeRole(player.role);
    if (player.userPlayerId === input.takerId) {
      targets.set(player.userPlayerId, {
        target: { x: input.ball.x, y: input.ball.y },
        intent: "anchor",
        aiState: "HOLD_POSITION",
      });
      return;
    }

    if (role === "GK") {
      targets.set(player.userPlayerId, {
        target: {
          x: clamp(lerp(player.anchors.x, 50, 0.18), 35, 65),
          y: ownGoalY(player.side) - attackDirection(player.side) * 5,
        },
        intent: "hold_depth",
        aiState: "HOLD_DEPTH",
      });
      return;
    }

    const rankIndex = attackingRank.findIndex(
      (item) => item.player.userPlayerId === player.userPlayerId,
    );
    const isCommitted = rankIndex >= 0 && rankIndex < committedCount;
    const slot =
      rankIndex === 0 && role !== "CB" ? boxSlots[1] : boxSlots[rankIndex % boxSlots.length];
    const isShortOption =
      isCommitted &&
      (rankIndex === Math.min(4, committedCount - 1) ||
        (role === "W" && isSameFlank(player.anchors.x, input.ball.x)));
    targets.set(player.userPlayerId, {
      target: !isCommitted
        ? safetySlots[Math.max(0, rankIndex - committedCount) % safetySlots.length]
        : isShortOption
          ? shortOption
          : slot,
      intent: !isCommitted
        ? "hold_depth"
        : isShortOption
          ? "support"
          : role === "CB" || role === "ST"
            ? "attack_space"
            : "run",
      aiState: !isCommitted
        ? "HOLD_DEPTH"
        : isShortOption
          ? "PASS_SUPPORT"
          : role === "CB" || role === "ST"
            ? "ATTACK_SPACE"
            : "THIRD_MAN_RUN",
    });
  });

  defenders.forEach((player, index) => {
    const role = normalizeRole(player.role);
    if (role === "GK") {
      targets.set(player.userPlayerId, {
        target: { x: 50, y: clamp(goalY - direction * 2.7, 5, 95) },
        intent: "anchor",
        aiState: "KEEPER_HOLD",
      });
      return;
    }

    const markerSlot = boxSlots[index % boxSlots.length];
    const markerOffset = index % 2 === 0 ? -2.2 : 2.2;
    targets.set(player.userPlayerId, {
      target: {
        x: clamp(markerSlot.x + markerOffset, 8, 92),
        y: clamp(markerSlot.y - direction * 1.6, 6, 94),
      },
      intent: role === "CB" || role === "FB" ? "mark" : "cover",
      aiState: role === "CB" || role === "FB" ? "MARK_MAN" : "COVER_SPACE",
    });
  });

  return targets;
}

function getSetPieceRunnerCount(
  lineup: InternalLineupPlayer[],
  key: "cornerCommitment" | "freeKickCommitment",
) {
  const commitment = clamp(
    Number(lineup.find((player) => player.teamTactics)?.teamTactics?.[key] ?? 0.5),
    0,
    1,
  );
  const available = lineup.filter((player) => normalizeRole(player.role) !== "GK").length - 1;
  return Math.min(Math.max(1, available), Math.round(2 + commitment * 5));
}

function getSetPieceAttackingPriority(player: InternalLineupPlayer) {
  const role = normalizeRole(player.role);
  return (
    player.raw.stats.shoot * 0.34 +
    player.raw.stats.balance * 0.22 +
    player.raw.stats.speed * 0.14 +
    player.raw.stats.acceleration * 0.12 +
    player.raw.stats.vision * 0.1 +
    (role === "ST" ? 16 : role === "W" ? 10 : role === "CM" ? 6 : role === "CB" ? 3 : 0)
  );
}

function getThrowInSetupTargets(input: {
  attacking: InternalLineupPlayer[];
  defending: InternalLineupPlayer[];
  possession: Side;
  ball: TrajectoryPoint;
  takerId: number;
  receiverId?: number;
  target?: TrajectoryPoint;
}) {
  const targets = new Map<number, SetPiecePlayerTarget>();
  const direction = attackDirection(input.possession);
  const touchlineX = input.ball.x <= 50 ? 4 : 96;
  const inward = touchlineX < 50 ? 1 : -1;
  const throwY = clamp(input.ball.y, 7, 93);
  const supportSlots = [
    { x: touchlineX + inward * 10, y: throwY - direction * 7 },
    { x: touchlineX + inward * 14, y: throwY + direction * 5 },
    { x: touchlineX + inward * 23, y: throwY - direction * 1.5 },
    { x: touchlineX + inward * 18, y: throwY - direction * 13 },
    { x: touchlineX + inward * 27, y: throwY + direction * 10 },
  ].map((slot) => ({ x: clamp(slot.x, 7, 93), y: clamp(slot.y, 7, 93) }));
  const nearbyAttackers = input.attacking
    .filter(
      (player) => player.userPlayerId !== input.takerId && normalizeRole(player.role) !== "GK",
    )
    .sort(
      (left, right) => distance(left.anchors, input.ball) - distance(right.anchors, input.ball),
    );
  const nearbyDefenders = input.defending
    .filter((player) => normalizeRole(player.role) !== "GK")
    .sort(
      (left, right) => distance(left.anchors, input.ball) - distance(right.anchors, input.ball),
    );

  input.attacking.forEach((player) => {
    const role = normalizeRole(player.role);
    if (player.userPlayerId === input.takerId) {
      targets.set(player.userPlayerId, {
        target: { x: touchlineX, y: throwY },
        intent: "anchor",
        aiState: "HOLD_POSITION",
      });
      return;
    }

    if (role === "GK") {
      targets.set(player.userPlayerId, {
        target: {
          x: clamp(lerp(player.anchors.x, 50, 0.2), 35, 65),
          y: ownGoalY(player.side) - attackDirection(player.side) * 5,
        },
        intent: "hold_depth",
        aiState: "HOLD_DEPTH",
      });
      return;
    }

    const rankIndex = Math.max(
      0,
      nearbyAttackers.findIndex((item) => item.userPlayerId === player.userPlayerId),
    );
    const isReceiver = player.userPlayerId === input.receiverId;
    const slot = supportSlots[rankIndex % supportSlots.length];
    targets.set(player.userPlayerId, {
      target: isReceiver && input.target ? input.target : slot,
      intent: isReceiver ? "chase" : role === "W" || role === "FB" ? "support" : "pass_support",
      aiState: isReceiver ? "RECEIVE_PASS" : "PASS_SUPPORT",
    });
  });

  input.defending.forEach((player) => {
    const role = normalizeRole(player.role);
    if (role === "GK") {
      targets.set(player.userPlayerId, {
        target: {
          x: clamp(lerp(player.anchors.x, 50, 0.18), 35, 65),
          y: ownGoalY(player.side) - attackDirection(player.side) * 4,
        },
        intent: "hold_depth",
        aiState: "HOLD_DEPTH",
      });
      return;
    }

    const rankIndex = Math.max(
      0,
      nearbyDefenders.findIndex((item) => item.userPlayerId === player.userPlayerId),
    );
    const slot = supportSlots[rankIndex % supportSlots.length];
    targets.set(player.userPlayerId, {
      target: {
        x: clamp(slot.x + inward * 2.4, 7, 93),
        y: clamp(slot.y + (rankIndex % 2 === 0 ? 1.8 : -1.8), 7, 93),
      },
      intent: role === "CB" || role === "FB" ? "mark" : "cover",
      aiState: role === "CB" || role === "FB" ? "MARK_MAN" : "COVER_SPACE",
    });
  });

  return targets;
}

function advanceLooseBall(snapshot: MatchSnapshot): TrajectoryPoint {
  const current = { x: snapshot.ball.x, y: snapshot.ball.y };
  const previousTrajectoryPoint = [...(snapshot.ball.trajectory ?? [])]
    .reverse()
    .find(
      (point) =>
        Number.isFinite(point.x) && Number.isFinite(point.y) && distance(point, current) >= 0.04,
    );
  const from = previousTrajectoryPoint ?? {
    x: Number(snapshot.ball.fromX ?? current.x),
    y: Number(snapshot.ball.fromY ?? current.y),
  };
  const vx = current.x - from.x;
  const vy = current.y - from.y;
  const speed = Math.hypot(vx, vy);

  if (speed < 0.08) return current;

  const rollDistance = clamp(speed * 0.32, 0.15, 2.6);
  return {
    x: clamp(current.x + (vx / speed) * rollDistance, 4.1, 95.9),
    y: clamp(current.y + (vy / speed) * rollDistance, 4.1, 95.9),
  };
}

export function shouldAttachBallToOwner(event: EMatchEvent | null) {
  return ![
    EMatchEvent.PASS,
    EMatchEvent.OFFSIDE,
    EMatchEvent.FREE_KICK,
    EMatchEvent.THROW_IN,
    EMatchEvent.CORNER_KICK,
    EMatchEvent.GOAL_KICK,
    EMatchEvent.PENALTY,
    EMatchEvent.BLOCK,
    EMatchEvent.SHOOT,
    EMatchEvent.GOALKEEPER_SAVE,
    EMatchEvent.GOAL,
  ].includes(event as EMatchEvent);
}

function getBallCarryPosition(player: MatchRenderPlayer): TrajectoryPoint {
  const vx = Number(player.vx ?? player.move?.directionX ?? 0);
  const vy = Number(player.vy ?? player.move?.directionY ?? 0);
  const speed = Math.hypot(vx, vy);
  const direction =
    speed > 0.02
      ? { x: vx / speed, y: vy / speed }
      : {
          x: Number(player.move?.directionX ?? 0),
          y: Number(player.move?.directionY ?? (player.side === "home" ? -1 : 1)),
        };

  return {
    x: clamp(player.x + direction.x * 0.65, 0, 100),
    y: clamp(player.y + direction.y * 0.65, 0, 100),
  };
}

function getIntentForState(state: PlayerAIState): PlayerMoveIntent {
  switch (state) {
    case "PRESS_BALL":
      return "press";
    case "SUPPORT_ATTACK":
      return "support";
    case "PASS_SUPPORT":
      return "pass_support";
    case "ATTACK_SPACE":
    case "ATTACK_SPACE_BEHIND":
    case "RUN_ON_SHOULDER":
    case "DIAGONAL_RUN":
    case "THIRD_MAN_RUN":
    case "BACK_POST_RUN":
      return "attack_space";
    case "CHECK_BACK_ONSIDE":
    case "CURVED_RUN":
    case "DELAY_RUN":
    case "STAY_ONSIDE":
    case "DROP_SHORT":
      return "support";
    case "MARK_OPPONENT":
    case "MARK_MAN":
      return "mark";
    case "TRACK_RUNNER":
      return "track";
    case "RECEIVE_PASS":
    case "MOVE_TO_SPACE":
    case "DRIBBLE":
      return "run";
    case "OVERLAP":
      return "overlap";
    case "UNDERLAP":
      return "underlap";
    case "CUT_INSIDE":
      return "cut_inside";
    case "HOLD_WIDTH":
      return "hold_width";
    case "HOLD_DEPTH":
      return "hold_depth";
    case "HOLD_LINE":
      return "hold_line";
    case "COVER_SPACE":
    case "BLOCK_LANE":
      return "cover_space";
    case "INTERCEPT":
      return "chase";
    case "RETREAT":
    case "RECOVER_SHAPE":
      return "recover";
    case "RECOVER_DEFENSE":
      return "cover";
    case "TACKLE_APPROACH":
    case "TACKLE_COMMIT":
      return "press";
    case "TACKLE_RECOVERY":
      return "recover";
    case "KEEPER_DIVE":
    case "KEEPER_CATCH":
      return "chase";
    case "KEEPER_HOLD":
      return "anchor";
    case "IDLE":
    case "HOLD_POSITION":
    default:
      return "anchor";
  }
}

function createSkillContext(
  actor: InternalLineupPlayer,
  defender: InternalLineupPlayer,
  keeper: InternalLineupPlayer,
  random: () => number,
) {
  return {
    actorShoot: actor.raw.stats.shoot,
    actorDribbling: actor.raw.stats.dribbling,
    actorSpeed: actor.raw.stats.speed,
    keeperReflex: keeper.raw.stats.gkReflex,
    keeperDiving: keeper.raw.stats.gkDiving,
    keeperReach: keeper.raw.stats.gkReach,
    defenderTackle: defender.raw.stats.tackle,
    attackScore: actor.raw.stats.shoot + actor.raw.stats.dribbling,
    defenseScore: defender.raw.stats.tackle + keeper.raw.stats.gkKeeping,
    random,
  };
}

function buildBallPath(action: ResolvedAction, random: () => number): TrajectoryPoint[] {
  const actorPos = { x: action.actor.anchors.x, y: action.actor.anchors.y };
  const goalY = action.possession === "home" ? 14 : 86;

  if (action.skill === EPlayerSkill.SHOOT_THUNDER) {
    return buildThunderShotTrajectory(
      actorPos.x,
      actorPos.y,
      goalY,
      action.possession,
      FRAMES_PER_ACTION,
      random,
    ).slice(1);
  }
  if (action.skill === EPlayerSkill.KAISER_SHOT) {
    return pathBetween(actorPos, {
      x: 50,
      y: action.possession === "home" ? 8 : 92,
    });
  }
  if (action.skill === EPlayerSkill.DRIBBLE_MAGIC) {
    const target = action.partner?.anchors ?? {
      x: clamp(actorPos.x + (random() > 0.5 ? 12 : -12), 8, 92),
      y: clamp(actorPos.y + (action.possession === "home" ? -12 : 12), 8, 92),
    };
    return buildMagicDribbleTrajectory(
      actorPos.x,
      actorPos.y,
      target.x,
      target.y,
      FRAMES_PER_ACTION,
      random,
    ).slice(1);
  }
  if (action.skill === EPlayerSkill.LIGHTNING_DRIBBLE) {
    const target = action.partner?.anchors ?? {
      x: clamp(actorPos.x + (random() > 0.5 ? 14 : -14), 8, 92),
      y: clamp(actorPos.y + (action.possession === "home" ? -15 : 15), 8, 92),
    };
    return buildLightningDribbleTrajectory(
      actorPos.x,
      actorPos.y,
      target.x,
      target.y,
      FRAMES_PER_ACTION,
      random,
    ).slice(1);
  }
  if (action.type === "pass" && action.partner) {
    return pathBetween(actorPos, action.partner.anchors);
  }
  if (
    action.type === "goal" ||
    action.type === "save" ||
    action.type === "block" ||
    action.type === "shoot"
  ) {
    const stopY = action.type === "goal" ? goalY : lerp(actorPos.y, goalY, 0.72);
    const stopX =
      action.type === "block"
        ? lerp(actorPos.x, action.defender.anchors.x, 0.75)
        : action.type === "save"
          ? lerp(actorPos.x, 50, 0.7)
          : lerp(actorPos.x, 50, 0.88);
    return pathBetween(actorPos, { x: stopX, y: stopY });
  }
  return pathBetween(actorPos, {
    x: actorPos.x,
    y: actorPos.y + (action.possession === "home" ? -7 : 7),
  });
}

function pathBetween(from: TrajectoryPoint, to: TrajectoryPoint): TrajectoryPoint[] {
  return Array.from({ length: FRAMES_PER_ACTION }, (_, index) => {
    const progress = (index + 1) / FRAMES_PER_ACTION;
    const t = progress * progress * (3 - 2 * progress);
    return { x: clamp(lerp(from.x, to.x, t), 4, 96), y: clamp(lerp(from.y, to.y, t), 4, 96) };
  });
}

function buildKickoffPath(player: InternalLineupPlayer): TrajectoryPoint[] {
  return pathBetween({ x: 50, y: 50 }, { x: player.anchors.x, y: player.anchors.y });
}

function fixedBallPath(x: number, y: number): TrajectoryPoint[] {
  return Array.from({ length: FRAMES_PER_ACTION }, () => ({ x, y }));
}

function normalizeSkillCharges(
  skills: EPlayerSkill[],
  charges: Array<{ skill: EPlayerSkill; charge: number }> | undefined,
) {
  const chargeMap = new Map(
    (charges ?? []).map((item) => [Number(item.skill) as EPlayerSkill, Number(item.charge ?? 0)]),
  );

  return skills.map((skill) => ({
    skill,
    charge: clamp(chargeMap.get(skill) ?? 0, 0, 100),
  }));
}

function addSkillCharge(player: InternalLineupPlayer, skill: EPlayerSkill, amount: number) {
  if (!player.raw.skills.includes(skill)) {
    return;
  }

  const charges = normalizeSkillCharges(player.raw.skills, player.skillCharges);
  const current = charges.find((item) => item.skill === skill);
  if (!current) {
    charges.push({ skill, charge: clamp(amount, 0, 100) });
  } else {
    current.charge = clamp(Math.round((current.charge + amount) * 100) / 100, 0, 100);
  }
  player.skillCharges = charges;
}

function addTickSkillCharge(lineups: InternalLineupPlayer[]) {
  lineups.forEach((player) => {
    const multiplier = getClampedPlayerAiTendency(
      player,
      "dribbleSkillChargeMultiplier",
      1,
      0.6,
      2,
    );
    addSkillCharge(
      player,
      EPlayerSkill.DRIBBLE_MAGIC,
      Math.round(20 * SIM_TICK_SECONDS * multiplier),
    );
    addSkillCharge(
      player,
      EPlayerSkill.LIGHTNING_DRIBBLE,
      Math.round(24 * SIM_TICK_SECONDS * multiplier),
    );
    // Shooting skills also build up over time, so a striker who shoots two or
    // three times a match can still use one (plan.md 1.2).
    const shootMultiplier = getClampedPlayerAiTendency(
      player,
      "shootSkillChargeMultiplier",
      1,
      0.6,
      2,
    );
    addSkillCharge(
      player,
      EPlayerSkill.SHOOT_THUNDER,
      SKILL_CHARGE_BALANCE.passiveShootChargePerSecond * SIM_TICK_SECONDS * shootMultiplier,
    );
    addSkillCharge(
      player,
      EPlayerSkill.KAISER_SHOT,
      SKILL_CHARGE_BALANCE.passiveShootChargePerSecond * SIM_TICK_SECONDS * shootMultiplier,
    );
    addSkillCharge(
      player,
      EPlayerSkill.TANK_TACKLE,
      SKILL_CHARGE_BALANCE.passiveTackleChargePerSecond * SIM_TICK_SECONDS,
    );
  });
}

function consumeSkillCharge(player: InternalLineupPlayer, skill: EPlayerSkill | null) {
  if (!skill) {
    return;
  }

  player.skillCharges = normalizeSkillCharges(player.raw.skills, player.skillCharges).map((item) =>
    item.skill === skill ? { ...item, charge: 0 } : item,
  );
}

function resetUsedSkillChargeForSnapshot(
  lineups: InternalLineupPlayer[],
  userPlayerId: number,
  skill: EPlayerSkill | null,
) {
  if (!skill) {
    return;
  }

  const player = lineups.find((item) => item.userPlayerId === userPlayerId);
  if (player) {
    consumeSkillCharge(player, skill);
  }
}

/** Every skill check goes through the single gate in match-skills.util (plan.md 1.2). */
function getChargedSkill(
  player: InternalLineupPlayer,
  phase: "shoot" | "dribble" | "tackle" | "build_up",
) {
  return tryActivateSkill({
    skills: player.raw.skills,
    charges: normalizeSkillCharges(player.raw.skills, player.skillCharges),
    role: player.role,
    phase,
  });
}

function buildSnapshot(input: {
  frameId: number;
  minute: number;
  second: number;
  tick: number;
  matchStep: MatchStep;
  phase: MatchSnapshot["phase"];
  homeScore: number;
  awayScore: number;
  possession: Side;
  homeLineup: InternalLineupPlayer[];
  awayLineup: InternalLineupPlayer[];
  ballOwner: InternalLineupPlayer;
  ball: TrajectoryPoint;
  ballPath: TrajectoryPoint[];
  highlight: MatchSnapshot["highlight"];
  activeSkill: EPlayerSkill | null;
  passTargetIntent?: PassTargetIntent;
  focusId: number;
  pressId: number | null;
  forceLooseBall?: boolean;
  forceAttachBall?: boolean;
  durationMsOverride?: number;
  keeperAction?: KeeperReactionAction | null;
  setPieceTargetsOverride?: Map<number, SetPiecePlayerTarget>;
  instantSetPiece?: boolean;
  restart?: MatchRestart | null;
  attackingDecision?: AttackingDecision;
  positionState: PositionState;
}): MatchSnapshot {
  const prevBall = input.positionState.ball;
  const ball = { x: clamp(input.ball.x, 0, 100), y: clamp(input.ball.y, 0, 100) };
  const durationMs =
    input.durationMsOverride ?? getSnapshotFrameDuration(input.highlight.event, input.activeSkill);
  const actionDeltaSeconds = getMatchMovementDeltaSeconds({
    durationMs,
    isOpenPlay: input.matchStep === "play",
    baseTickSeconds: SIM_TICK_SECONDS,
  });
  const ballVelocity = {
    x: (ball.x - prevBall.x) / actionDeltaSeconds,
    y: (ball.y - prevBall.y) / actionDeltaSeconds,
  };
  const previousPossession = input.positionState.possession ?? input.possession;
  const possessionTicks =
    previousPossession === input.possession
      ? Math.max(1, Number(input.positionState.possessionTicks ?? 0) + 1)
      : 1;
  const tacticalPhase = resolveSnapshotTacticalPhase({
    possession: input.possession,
    previousPossession,
    possessionTicks,
    ball,
    owner: input.ballOwner,
  });
  resetUsedSkillChargeForSnapshot(
    [...input.homeLineup, ...input.awayLineup],
    input.focusId,
    input.activeSkill,
  );
  const ownerId = input.ballOwner.userPlayerId;
  const ballIsControlled = !input.forceLooseBall && shouldAttachBallToOwner(input.highlight.event);
  const controlledOwnerId = input.forceAttachBall ? ownerId : ballIsControlled ? ownerId : null;
  const secondaryPlayer =
    input.highlight.secondaryPlayerId == null
      ? null
      : ([...input.homeLineup, ...input.awayLineup].find(
          (player) => player.userPlayerId === input.highlight.secondaryPlayerId,
        ) ?? null);
  const intendedReceiverId =
    input.highlight.event === EMatchEvent.PASS ||
    ((input.highlight.event === EMatchEvent.FREE_KICK ||
      input.highlight.event === EMatchEvent.THROW_IN ||
      input.highlight.event === EMatchEvent.CORNER_KICK ||
      input.highlight.event === EMatchEvent.GOAL_KICK) &&
      secondaryPlayer?.side === input.possession)
      ? (input.highlight.secondaryPlayerId ?? null)
      : null;
  const attackingLineup = input.possession === "home" ? input.homeLineup : input.awayLineup;
  const defendingLineup = input.possession === "home" ? input.awayLineup : input.homeLineup;
  const defensiveCarrier =
    controlledOwnerId == null
      ? null
      : (attackingLineup.find((player) => player.userPlayerId === controlledOwnerId) ?? null);
  const defensivePlan = resolveDefensiveUtilityPlan({
    attacking: attackingLineup,
    defending: defendingLineup,
    carrier: defensiveCarrier,
    ball,
    ballVelocity,
    ballOwnerId: controlledOwnerId,
    intendedReceiverId,
    isLoose: controlledOwnerId == null,
    possession: input.possession,
    previousPossession,
    possessionTicks,
    tick: input.tick,
    latestEvent: input.highlight.event,
    matchMinute: getDisplayMatchMinute(input.second),
    homeScore: input.homeScore,
    awayScore: input.awayScore,
    positionState: input.positionState,
  });
  const freeKickWallTargets =
    input.highlight.event === EMatchEvent.FREE_KICK
      ? getFreeKickWallTargets({
          defending: input.possession === "home" ? input.awayLineup : input.homeLineup,
          ball,
          possession: input.possession,
          positionState: input.positionState,
          wallPlayerIds: input.restart?.wallPlayerIds,
        })
      : new Map<number, TrajectoryPoint>();
  const setPieceTargets =
    input.setPieceTargetsOverride ??
    (input.highlight.event === EMatchEvent.FREE_KICK && input.restart
      ? getFreeKickSetupTargetsForRestart({
          attacking: input.possession === "home" ? input.homeLineup : input.awayLineup,
          defending: input.possession === "home" ? input.awayLineup : input.homeLineup,
          possession: input.possession,
          restart: input.restart,
          positionState: input.positionState,
        })
      : input.highlight.event === EMatchEvent.CORNER_KICK
        ? getCornerKickSetupTargets({
            attacking: input.possession === "home" ? input.homeLineup : input.awayLineup,
            defending: input.possession === "home" ? input.awayLineup : input.homeLineup,
            possession: input.possession,
            ball,
            takerId: input.highlight.actorPlayerId ?? ownerId,
          })
        : input.highlight.event === EMatchEvent.THROW_IN
          ? getThrowInSetupTargets({
              attacking: input.possession === "home" ? input.homeLineup : input.awayLineup,
              defending: input.possession === "home" ? input.awayLineup : input.homeLineup,
              possession: input.possession,
              ball,
              takerId: input.highlight.actorPlayerId ?? ownerId,
            })
          : input.highlight.event === EMatchEvent.PENALTY
            ? getPenaltyKickSetupTargets({
                attacking: input.possession === "home" ? input.homeLineup : input.awayLineup,
                defending: input.possession === "home" ? input.awayLineup : input.homeLineup,
                possession: input.possession,
                spot: ball,
                takerId: input.highlight.actorPlayerId ?? ownerId,
                keeperId: input.highlight.secondaryPlayerId ?? null,
              })
            : new Map<number, SetPiecePlayerTarget>());
  const instantSetPiece =
    input.instantSetPiece ??
    (input.highlight.event === EMatchEvent.FREE_KICK ||
      input.highlight.event === EMatchEvent.CORNER_KICK ||
      input.highlight.event === EMatchEvent.THROW_IN ||
      input.highlight.event === EMatchEvent.PENALTY);
  const homePlayers = projectPlayers({
    lineup: input.homeLineup,
    teammateLineup: input.homeLineup,
    opponentLineup: input.awayLineup,
    possession: input.possession,
    ball,
    ballVelocity,
    ballOwnerId: controlledOwnerId,
    intendedReceiverId,
    passTargetIntent: input.passTargetIntent,
    focusId: input.focusId,
    pressId: input.pressId,
    freeKickWallTargets,
    setPieceTargets,
    instantSetPiece,
    forceLooseBall: Boolean(input.forceLooseBall),
    highlightEvent: input.highlight.event,
    activeSkill: input.activeSkill,
    keeperAction: input.keeperAction ?? null,
    matchStep: input.matchStep,
    tick: input.tick,
    previousPossession,
    possessionTicks,
    tacticalPhase,
    actionDeltaSeconds,
    matchMinute: getDisplayMatchMinute(input.second),
    homeScore: input.homeScore,
    awayScore: input.awayScore,
    attackingIntentions: input.attackingDecision?.intentions ?? [],
    defensivePlan,
    positionState: input.positionState,
  });
  const awayPlayers = projectPlayers({
    lineup: input.awayLineup,
    teammateLineup: input.awayLineup,
    opponentLineup: input.homeLineup,
    possession: input.possession,
    ball,
    ballVelocity,
    ballOwnerId: controlledOwnerId,
    intendedReceiverId,
    passTargetIntent: input.passTargetIntent,
    focusId: input.focusId,
    pressId: input.pressId,
    freeKickWallTargets,
    setPieceTargets,
    instantSetPiece,
    forceLooseBall: Boolean(input.forceLooseBall),
    highlightEvent: input.highlight.event,
    activeSkill: input.activeSkill,
    keeperAction: input.keeperAction ?? null,
    matchStep: input.matchStep,
    tick: input.tick,
    previousPossession,
    possessionTicks,
    tacticalPhase,
    actionDeltaSeconds,
    matchMinute: getDisplayMatchMinute(input.second),
    homeScore: input.homeScore,
    awayScore: input.awayScore,
    attackingIntentions: input.attackingDecision?.intentions ?? [],
    defensivePlan,
    positionState: input.positionState,
  });

  const allRenderPlayers = [...homePlayers, ...awayPlayers];
  allRenderPlayers.forEach((player) => {
    player.hasBall = controlledOwnerId != null && player.userPlayerId === controlledOwnerId;
    if (input.activeSkill && player.userPlayerId === input.focusId) {
      player.activeSkill = input.activeSkill;
    }
  });
  const ownerRenderPlayer =
    controlledOwnerId == null
      ? null
      : allRenderPlayers.find((player) => player.userPlayerId === controlledOwnerId);
  const feetReceiverRenderPlayer =
    input.passTargetIntent === "feet" && intendedReceiverId != null
      ? allRenderPlayers.find((player) => player.userPlayerId === intendedReceiverId)
      : null;
  const finalBall = ownerRenderPlayer
    ? getBallCarryPosition(ownerRenderPlayer)
    : feetReceiverRenderPlayer
      ? { x: feetReceiverRenderPlayer.x, y: feetReceiverRenderPlayer.y }
      : ball;
  const matchStats = updateMatchSummary({
    previous: input.positionState.matchStats,
    durationMs,
    matchStep: input.matchStep,
    phase: input.phase,
    possession: input.possession,
    highlight: input.highlight,
    second: input.second,
    homeLineup: input.homeLineup,
    awayLineup: input.awayLineup,
  });

  return {
    frameId: input.frameId,
    tick: input.tick,
    durationMs,
    matchStep: input.matchStep,
    minute: getDisplayMatchMinute(input.second),
    second: input.second,
    displaySecond: getDisplayMatchClockSecond(input.second),
    clockLabel: getDisplayMatchClock(input.second),
    phase: input.phase,
    homeScore: input.homeScore,
    awayScore: input.awayScore,
    possession: input.possession,
    ball: {
      x: finalBall.x,
      y: finalBall.y,
      fromX: clamp(prevBall.x, 0, 100),
      fromY: clamp(prevBall.y, 0, 100),
      ownerPlayerId: controlledOwnerId,
      speed: getBallVisualSpeed(
        input.highlight.event,
        input.activeSkill,
        prevBall,
        finalBall,
        durationMs,
      ),
      trajectory: alignBallPathEndpoint(input.ballPath, finalBall),
      skillTrajectory: input.activeSkill,
    },
    homePlayers,
    awayPlayers,
    tactical: {
      phase: tacticalPhase,
      possessionTicks,
      attackingDecision: input.attackingDecision
        ? {
            actorPlayerId: input.attackingDecision.situation.carrier.id,
            kind: input.attackingDecision.selected.kind,
            passStyle: input.attackingDecision.selected.passStyle,
            shotStyle: input.attackingDecision.selected.shotStyle,
            receiverId: input.attackingDecision.selected.receiverId,
            utility: Number(input.attackingDecision.selected.finalScore.toFixed(3)),
            executionError: Number(input.attackingDecision.selected.executionError.toFixed(3)),
            actionMemory: input.attackingDecision.nextActionMemory,
            scores: input.attackingDecision.scoreLog,
            runTiming: input.attackingDecision.runTiming,
            attackingStructure: input.attackingDecision.attackingStructure,
            debugLog: input.attackingDecision.debugLog,
          }
        : undefined,
      defensiveDecision: {
        side: defensivePlan.side,
        phase: defensivePlan.phase,
        primaryPresserId: defensivePlan.primaryPresserId,
        secondaryPresserIds: defensivePlan.secondaryPresserIds,
        coverPlayerId: defensivePlan.coverPlayerId,
        pressTriggers: defensivePlan.pressTriggers,
        threats: defensivePlan.threats,
        assignments: defensivePlan.assignments,
      },
    },
    matchStats,
    restart: input.restart ?? null,
    highlight: input.highlight,
  };
}

function alignBallPathEndpoint(
  path: TrajectoryPoint[],
  endpoint: TrajectoryPoint,
): TrajectoryPoint[] {
  if (!path.length) {
    return [{ ...endpoint }];
  }

  const sourceEnd = path[path.length - 1];
  const correction = {
    x: endpoint.x - sourceEnd.x,
    y: endpoint.y - sourceEnd.y,
  };
  const divisor = Math.max(1, path.length - 1);

  return path.map((point, index) => {
    const progress = index / divisor;
    const correctionShare = progress * progress;
    return {
      x: clamp(point.x + correction.x * correctionShare, 0, 100),
      y: clamp(point.y + correction.y * correctionShare, 0, 100),
    };
  });
}

function getSnapshotFrameDuration(event: EMatchEvent | null, activeSkill: EPlayerSkill | null) {
  if (activeSkill === EPlayerSkill.SHOOT_THUNDER || activeSkill === EPlayerSkill.KAISER_SHOT) {
    return SKILL_SHOT_FRAME_DURATION_MS;
  }
  if (activeSkill === EPlayerSkill.EAGLE_EYE) return SKILL_PASS_FRAME_DURATION_MS;
  if (activeSkill === EPlayerSkill.LIGHTNING_DRIBBLE) {
    return LIGHTNING_DRIBBLE_FRAME_DURATION_MS;
  }
  if (activeSkill === EPlayerSkill.DRIBBLE_MAGIC) {
    return SKILL_DRIBBLE_FRAME_DURATION_MS;
  }
  if (activeSkill === EPlayerSkill.TANK_TACKLE) return SKILL_TACKLE_FRAME_DURATION_MS;

  if (
    event === EMatchEvent.SHOOT ||
    event === EMatchEvent.GOAL ||
    event === EMatchEvent.GOALKEEPER_SAVE
  ) {
    return SHOT_FRAME_DURATION_MS;
  }

  if (event === EMatchEvent.TACKLE || event === EMatchEvent.SLIDE_TACKLE) {
    return TACKLE_FRAME_DURATION_MS;
  }

  if (activeSkill) return SKILL_FRAME_DURATION_MS;

  if (event === EMatchEvent.PASS) return PASS_FRAME_DURATION_MS;

  if (
    event === EMatchEvent.FREE_KICK ||
    event === EMatchEvent.THROW_IN ||
    event === EMatchEvent.CORNER_KICK ||
    event === EMatchEvent.GOAL_KICK ||
    event === EMatchEvent.GOAL_RESET ||
    event === EMatchEvent.OFFSIDE ||
    event === EMatchEvent.FOUL ||
    event === EMatchEvent.PENALTY
  ) {
    return DEAD_BALL_FRAME_DURATION_MS;
  }

  return FRAME_DURATION_MS;
}

function getBallVisualSpeed(
  event: EMatchEvent | null,
  activeSkill: EPlayerSkill | null,
  from?: TrajectoryPoint,
  to?: TrajectoryPoint,
  durationMs = FRAME_DURATION_MS,
) {
  if (activeSkill === EPlayerSkill.SHOOT_THUNDER) return 10.5;
  if (activeSkill === EPlayerSkill.KAISER_SHOT) return 11;
  if (activeSkill === EPlayerSkill.EAGLE_EYE) return 6;
  if (activeSkill === EPlayerSkill.DRIBBLE_MAGIC) {
    return 5.5;
  }
  if (activeSkill === EPlayerSkill.LIGHTNING_DRIBBLE) return 8;
  if (activeSkill === EPlayerSkill.TANK_TACKLE) return 5.5;
  if (
    event === EMatchEvent.PENALTY ||
    event === EMatchEvent.SHOOT ||
    event === EMatchEvent.GOAL ||
    event === EMatchEvent.GOALKEEPER_SAVE
  ) {
    return 10;
  }

  if (event === EMatchEvent.PASS) {
    const travelDistance = from && to ? distance(from, to) : 12;
    const presentationSeconds = Math.max(0.2, durationMs / 1000);
    return clamp(4.6 + (travelDistance / presentationSeconds) * 0.055, 5, 9.5);
  }
  if (activeSkill) return 9;
  return 5;
}

function resolveSnapshotTacticalPhase(input: {
  possession: Side;
  previousPossession: Side;
  possessionTicks: number;
  ball: TrajectoryPoint;
  owner: InternalLineupPlayer;
}): TacticalPhase {
  if (input.possessionTicks <= TRANSITION_PHASE_TICKS) {
    return "TRANSITION_WON_BALL";
  }

  const direction = attackDirection(input.possession);
  const ownerRole = normalizeRole(input.owner.role);
  const ballAdvance = direction < 0 ? 50 - input.ball.y : input.ball.y - 50;
  if (ballAdvance >= 6 && ownerRole !== "GK" && ownerRole !== "CB") {
    return "IN_POSSESSION_ATTACK";
  }

  return "IN_POSSESSION_BUILDUP";
}

function projectPlayers(input: {
  lineup: InternalLineupPlayer[];
  teammateLineup: InternalLineupPlayer[];
  opponentLineup: InternalLineupPlayer[];
  possession: Side;
  ball: TrajectoryPoint;
  ballVelocity: TrajectoryPoint;
  ballOwnerId: number | null;
  intendedReceiverId: number | null;
  passTargetIntent?: PassTargetIntent;
  focusId: number;
  pressId: number | null;
  freeKickWallTargets: Map<number, TrajectoryPoint>;
  setPieceTargets: Map<number, SetPiecePlayerTarget>;
  instantSetPiece: boolean;
  forceLooseBall: boolean;
  highlightEvent: EMatchEvent | null;
  activeSkill: EPlayerSkill | null;
  keeperAction: KeeperReactionAction | null;
  matchStep: MatchStep;
  tick: number;
  previousPossession: Side;
  possessionTicks: number;
  tacticalPhase: TacticalPhase;
  actionDeltaSeconds: number;
  matchMinute: number;
  homeScore: number;
  awayScore: number;
  attackingIntentions: AttackingIntent[];
  defensivePlan: DefensivePlan;
  positionState: PositionState;
}): MatchRenderPlayer[] {
  const createMovementPlayer = (player: InternalLineupPlayer): MovementPlayer => {
    const prev = input.positionState.players.get(player.userPlayerId);
    const hasBall = player.userPlayerId === input.ballOwnerId;
    return {
      id: player.userPlayerId,
      teamId: player.teamId,
      side: player.side,
      role: player.role,
      position: {
        x: prev?.x ?? player.x ?? player.anchors.x,
        y: prev?.y ?? player.y ?? player.anchors.y,
      },
      velocity: { x: prev?.vx ?? 0, y: prev?.vy ?? 0 },
      targetPosition: {
        x: prev?.targetX ?? player.anchors.x,
        y: prev?.targetY ?? player.anchors.y,
      },
      homePosition: player.anchors,
      state: prev?.aiState ?? "HOLD_POSITION",
      stamina: player.stamina,
      hasBall,
      aiProfile: player.raw.aiProfile,
      receivingPass: input.intendedReceiverId === player.userPlayerId,
      stats: {
        speed: player.raw.stats.speed,
        acceleration: player.raw.stats.acceleration,
        stamina: player.raw.stats.stamina,
        dribbling: player.raw.stats.dribbling,
      },
    };
  };

  const teammateMovement = input.teammateLineup.map(createMovementPlayer);
  const opponentMovement = input.opponentLineup.map(createMovementPlayer);
  const ballOrigin = {
    x: clamp(input.ball.x - input.ballVelocity.x * input.actionDeltaSeconds, 0, 100),
    y: clamp(input.ball.y - input.ballVelocity.y * input.actionDeltaSeconds, 0, 100),
  };
  const hasLooseBall =
    input.ballOwnerId == null &&
    (input.forceLooseBall ||
      input.highlightEvent === EMatchEvent.BLOCK ||
      input.highlightEvent === EMatchEvent.SKILL_USED ||
      input.highlightEvent === EMatchEvent.TACKLE ||
      input.highlightEvent === EMatchEvent.SLIDE_TACKLE);
  const gameState = {
    tick: input.tick,
    deltaTime: input.actionDeltaSeconds,
    possession: input.possession,
    previousPossession: input.previousPossession,
    possessionTicks: input.possessionTicks,
    homePlayers: input.lineup[0]?.side === "home" ? teammateMovement : opponentMovement,
    awayPlayers: input.lineup[0]?.side === "away" ? teammateMovement : opponentMovement,
    homeTactics: getMovementTeamTactics(
      input.lineup[0]?.side === "home" ? input.teammateLineup : input.opponentLineup,
    ),
    awayTactics: getMovementTeamTactics(
      input.lineup[0]?.side === "away" ? input.teammateLineup : input.opponentLineup,
    ),
    ball: {
      position: input.ball,
      velocity: input.ballVelocity,
      ownerPlayerId: input.ballOwnerId,
      intendedReceiverId: input.intendedReceiverId,
      targetPosition: input.intendedReceiverId != null ? input.ball : null,
      isLoose: hasLooseBall,
    },
  };

  return input.lineup.map((player, index) => {
    const movementPlayer = teammateMovement.find((item) => item.id === player.userPlayerId)!;
    const prev = input.positionState.players.get(player.userPlayerId) ?? {
      x: player.anchors.x,
      y: player.anchors.y,
      vx: 0,
      vy: 0,
      targetX: player.anchors.x,
      targetY: player.anchors.y,
      aiState: "HOLD_POSITION" as PlayerAIState,
    };
    const hasBall = player.userPlayerId === input.ballOwnerId;
    const isIntendedReceiver = input.intendedReceiverId === player.userPlayerId;
    const receivesToFeet = isIntendedReceiver && input.passTargetIntent === "feet";
    const keeperAction =
      input.keeperAction?.playerId === player.userPlayerId ? input.keeperAction : null;
    const setPieceTarget = input.setPieceTargets.get(player.userPlayerId) ?? null;
    const attackingIntent =
      input.attackingIntentions.find((item) => item.playerId === player.userPlayerId) ?? null;
    const runTiming = attackingIntent?.runTiming ?? null;
    const defensiveAssignment =
      input.defensivePlan.side === player.side
        ? (input.defensivePlan.assignments.find(
            (item) => item.defenderId === player.userPlayerId,
          ) ?? null)
        : null;
    const isPress = input.pressId != null && player.userPlayerId === input.pressId;
    const onAttack = player.side === input.possession;
    const flow = resolveMatchFlow({
      side: player.side,
      minute: input.matchMinute,
      homeScore: input.homeScore,
      awayScore: input.awayScore,
      possessionTicks: onAttack ? input.possessionTicks : undefined,
      ball: input.ball,
      playerDeficit: input.opponentLineup.length - input.teammateLineup.length,
    });
    const movementDeltaSeconds = input.actionDeltaSeconds;
    movementPlayer.stamina = updateMatchStamina({
      current: player.stamina,
      natural: player.raw.stats.stamina,
      intensity: "rest",
      elapsedSeconds: 0,
      halfTimeRecovery:
        input.matchStep === "second_half_start" &&
        input.highlightEvent === EMatchEvent.SECOND_HALF_START,
    });
    const passInFlight =
      input.intendedReceiverId != null && input.intendedReceiverId !== input.ballOwnerId;
    let target = player.anchors;
    let intent: PlayerMoveIntent = "anchor";
    let aiState: PlayerAIState = "HOLD_POSITION";

    if (input.matchStep === "first_half_start" || input.matchStep === "second_half_start") {
      target = hasBall ? { x: input.ball.x, y: input.ball.y } : { x: player.x, y: player.y };
      intent = hasBall ? "kickoff" : "anchor";
      aiState = hasBall ? "DRIBBLE" : "HOLD_POSITION";
    } else if (input.matchStep === "goal_reset") {
      target = { x: player.x, y: player.y };
      intent = "anchor";
      aiState = "HOLD_POSITION";
    } else if (input.matchStep === "goal_celebration") {
      const role = normalizeRole(player.role);
      if (onAttack && role !== "GK") {
        const direction = attackDirection(player.side);
        const celebrationX = input.ball.x <= 50 ? 10 : 90;
        const celebrationY = player.side === "home" ? 8 : 92;
        const isScorer = player.userPlayerId === input.focusId;
        const groupOffset = (index % 5) - 2;
        target = isScorer
          ? { x: celebrationX, y: celebrationY }
          : {
              x: clamp(celebrationX + groupOffset * 3.2, 6, 94),
              y: clamp(celebrationY - direction * (4 + Math.floor(index / 5) * 2.4), 6, 94),
            };
        intent = "run";
        aiState = isScorer ? "ATTACK_SPACE" : "SUPPORT_ATTACK";
      } else {
        target = { x: prev.x, y: prev.y };
        intent = "anchor";
        aiState = role === "GK" ? "HOLD_DEPTH" : "HOLD_POSITION";
      }
    } else if (input.matchStep === "half_time") {
      if (input.highlightEvent === EMatchEvent.HALF_TIME_TUNNEL) {
        target = getTunnelTargetForPlayer(player, index);
        intent = "recover";
        aiState = "RECOVER_SHAPE";
      } else {
        target = { x: prev.x, y: prev.y };
        intent = "anchor";
        aiState = "HOLD_POSITION";
      }
    } else if (input.matchStep === "full_time") {
      target = { x: 47 + (index % 4) * 2, y: 50 + Math.floor(index / 4) * 1.5 };
      aiState = "IDLE";
    } else if (
      !keeperAction &&
      !setPieceTarget &&
      !input.freeKickWallTargets.has(player.userPlayerId) &&
      player.tackleState?.phase === "recovery"
    ) {
      target = { x: prev.x, y: prev.y };
      intent = "recover";
      aiState = "TACKLE_RECOVERY";
    } else if (
      !keeperAction &&
      !setPieceTarget &&
      !input.freeKickWallTargets.has(player.userPlayerId) &&
      player.tackleState?.phase === "approach" &&
      player.tackleState.approachTarget
    ) {
      target = player.tackleState.approachTarget;
      intent = "press";
      aiState = "TACKLE_APPROACH";
    } else if (keeperAction) {
      target = keeperAction.target;
      intent = keeperAction.outcome === "catch" ? "chase" : "press";
      aiState = keeperAction.state;
    } else if (setPieceTarget) {
      target = setPieceTarget.target;
      intent = setPieceTarget.intent;
      aiState = setPieceTarget.aiState;
    } else if (hasBall) {
      const tactical = getTacticalTarget(movementPlayer, gameState);
      target = tactical.targetPosition;
      intent = "run";
      aiState = tactical.state;
    } else if (isIntendedReceiver && !hasLooseBall) {
      target = receivesToFeet
        ? { x: prev.x, y: prev.y }
        : predictBallIntercept(
            movementPlayer,
            {
              ...gameState.ball,
              position: ballOrigin,
              targetPosition: input.ball,
            },
            PLAYER_MOVEMENT_TEMPO_MULTIPLIER,
          );
      intent = receivesToFeet ? "anchor" : "run";
      aiState = "RECEIVE_PASS";
    } else if (input.freeKickWallTargets.has(player.userPlayerId)) {
      target = input.freeKickWallTargets.get(player.userPlayerId)!;
      intent = "cover";
      aiState = "HOLD_POSITION";
    } else if (!onAttack && defensiveAssignment) {
      target = defensiveAssignment.target;
      aiState = toPlayerAiState(defensiveAssignment, player.role);
      intent = getIntentForState(aiState);
    } else if (onAttack && runTiming) {
      target = runTiming.target;
      aiState = toRunTimingPlayerState(runTiming.state, runTiming.runType);
      intent = getIntentForState(aiState);
    } else if (isPress && !hasLooseBall) {
      if (normalizeRole(player.role) === "GK") {
        target = {
          x: clamp(input.ball.x, 35, 65),
          y: clamp(input.ball.y, player.side === "home" ? 84 : 6, player.side === "home" ? 96 : 16),
        };
        intent = "press";
        aiState = "PRESS_BALL";
      } else {
        const tactical = getTacticalTarget(movementPlayer, gameState);
        target = tactical.targetPosition;
        intent = "press";
        aiState = "PRESS_BALL";
      }
    } else if (onAttack) {
      const tactical = getTacticalTarget(movementPlayer, gameState);
      target = tactical.targetPosition;
      intent = getIntentForState(tactical.state);
      aiState = tactical.state;
      if (
        !hasLooseBall &&
        aiState !== "PRESS_BALL" &&
        normalizeRole(player.role) !== "CB" &&
        normalizeRole(player.role) !== "GK"
      ) {
        const offsideAware = getOffsideAwareTarget({
          player,
          playerPosition: { x: prev.x, y: prev.y },
          desiredTarget: target,
          possession: input.possession,
          ball: input.ball,
          defending: input.opponentLineup,
          previousPositionState: input.positionState,
          isIntendedReceiver: input.intendedReceiverId === player.userPlayerId,
          tick: input.tick,
        });
        target = offsideAware.target;
        aiState = offsideAware.aiState;
        intent = getIntentForState(aiState);
      }
    } else {
      const tactical = getTacticalTarget(movementPlayer, gameState);
      target = tactical.targetPosition;
      intent = getIntentForState(tactical.state);
      aiState = tactical.state;
    }

    movementPlayer.position = { x: prev.x, y: prev.y };
    movementPlayer.velocity = receivesToFeet ? { x: 0, y: 0 } : { x: prev.vx, y: prev.vy };
    movementPlayer.targetPosition = target;
    movementPlayer.state = aiState;
    const isCheckingBackOnside = aiState === "CHECK_BACK_ONSIDE" || aiState === "DROP_SHORT";
    if (isCheckingBackOnside && movementPlayer.velocity.y * attackDirection(player.side) > 0) {
      movementPlayer.velocity = {
        x: movementPlayer.velocity.x * 0.55,
        y: movementPlayer.velocity.y * 0.08,
      };
    }
    const isImmediateTurnoverRecovery =
      input.previousPossession !== input.possession && player.side !== input.possession;
    if (isImmediateTurnoverRecovery) {
      movementPlayer.velocity = {
        x: movementPlayer.velocity.x * 0.12,
        y: movementPlayer.velocity.y * 0.12,
      };
    }
    const forceLifecycleTarget =
      input.highlightEvent === EMatchEvent.HALF_TIME_TUNNEL ||
      input.highlightEvent === EMatchEvent.SECOND_HALF_START;
    if (forceLifecycleTarget) {
      movementPlayer.position = target;
      movementPlayer.velocity = { x: 0, y: 0 };
    } else if (setPieceTarget && input.instantSetPiece) {
      movementPlayer.position = setPieceTarget.target;
      movementPlayer.velocity = { x: 0, y: 0 };
    }
    if (!forceLifecycleTarget && !(setPieceTarget && input.instantSetPiece)) {
      const isBallPressure = isPress || aiState === "PRESS_BALL";
      const isLooseBallChase = hasLooseBall && aiState === "PRESS_BALL";
      const movementSpeedMultiplier =
        PLAYER_MOVEMENT_TEMPO_MULTIPLIER *
        (input.matchStep === "play" ? flow.movementTempo : 1) *
        (hasBall && input.activeSkill === EPlayerSkill.LIGHTNING_DRIBBLE ? 1.5 : 1) *
        (isCheckingBackOnside ? 1.3 : 1) *
        (input.matchStep === "goal_celebration" && onAttack ? 2.8 : 1) *
        getMovementDeltaScale({
          isIntendedReceiver,
          isKeeperAction: Boolean(keeperAction),
          isLooseBallChase,
          isPress: isBallPressure,
          onAttack,
          passInFlight,
        });
      updatePlayerMovement(movementPlayer, movementDeltaSeconds, movementSpeedMultiplier);
    }

    const movedDistance = distance({ x: prev.x, y: prev.y }, movementPlayer.position);
    const movementIntensity = getMatchMovementIntensity(intent, movedDistance);
    const nextStamina = updateMatchStamina({
      current: movementPlayer.stamina,
      natural: player.raw.stats.stamina,
      intensity: movementIntensity,
      elapsedSeconds: movementDeltaSeconds,
      fatigueLoad: flow.fatigueLoad,
    });

    const movement = createPlayerMotion({
      current: { x: prev.x, y: prev.y },
      next: movementPlayer.position,
      target: movementPlayer.targetPosition,
      intent,
    });

    return {
      userPlayerId: player.userPlayerId,
      playerId: player.playerId,
      teamId: player.teamId,
      side: player.side,
      role: player.role,
      displayRole: player.displayRole,
      name: player.name,
      shortName: player.shortName,
      slug: player.slug,
      aiProfile: player.raw.aiProfile,
      stats: player.raw.stats,
      teamTactics: player.teamTactics,
      defensiveTactics: player.defensiveTactics,
      skills: player.raw.skills,
      skillSlugs: player.skillSlugs,
      skillCharges: normalizeSkillCharges(player.raw.skills, player.skillCharges),
      x: clamp(movementPlayer.position.x, 0, 100),
      y: clamp(movementPlayer.position.y, 0, 100),
      homeX: player.anchors.x,
      homeY: player.anchors.y,
      vx: Number(movementPlayer.velocity.x.toFixed(4)),
      vy: Number(movementPlayer.velocity.y.toFixed(4)),
      targetX: clamp(movementPlayer.targetPosition.x, 0, 100),
      targetY: clamp(movementPlayer.targetPosition.y, 0, 100),
      aiState,
      stamina: nextStamina,
      card: player.card ?? null,
      tackleState: player.tackleState,
      activeSkill: null,
      hasBall: false,
      offside: buildOffsideDebug({
        player,
        playerPosition: movementPlayer.position,
        possession: input.possession,
        ball: input.ball,
        defending: input.opponentLineup,
        previousPositionState: input.positionState,
        runTimingState: aiState,
        isIntendedReceiver: input.intendedReceiverId === player.userPlayerId,
        runTiming,
      }),
      attackingIntent,
      runTiming,
      defensiveAssignment,
      move: movement,
    };
  });
}

function getOffsideAwareTarget(input: {
  player: InternalLineupPlayer;
  playerPosition: TrajectoryPoint;
  desiredTarget: TrajectoryPoint;
  possession: Side;
  ball: TrajectoryPoint;
  defending: InternalLineupPlayer[];
  previousPositionState: PositionState;
  isIntendedReceiver: boolean;
  tick: number;
}): { target: TrajectoryPoint; aiState: PlayerAIState } {
  const role = normalizeRole(input.player.role);
  if (role === "GK" || role === "CB" || input.player.side !== input.possession) {
    return { target: input.desiredTarget, aiState: "HOLD_POSITION" };
  }

  const currentOffside = evaluateOffside({
    receiver: input.player,
    receiverPosition: input.playerPosition,
    ball: input.ball,
    defending: input.defending,
    possession: input.possession,
    previousPositionState: input.previousPositionState,
  });
  const targetOffside = evaluateOffside({
    receiver: input.player,
    receiverPosition: input.desiredTarget,
    ball: input.ball,
    defending: input.defending,
    possession: input.possession,
    previousPositionState: input.previousPositionState,
  });
  const direction = attackDirection(input.possession);
  const runTimingBuffer = role === "ST" ? 0.9 : role === "W" ? 1.3 : 2;
  const safeY = clamp(
    currentOffside.lineInfo.effectiveOffsideLineY - direction * runTimingBuffer,
    6,
    94,
  );
  const lateralMicro =
    Math.sin(input.tick * SIM_TICK_SECONDS * 1.15 + input.player.userPlayerId * 0.73) * 2.6;
  const passReady =
    input.isIntendedReceiver &&
    !currentOffside.isOffside &&
    distance(input.playerPosition, input.ball) <= 42;

  if (currentOffside.isOffside) {
    return {
      target: {
        x: clamp(input.playerPosition.x + lateralMicro * 0.6, 8, 92),
        y: safeY,
      },
      aiState: role === "ST" || role === "W" ? "CHECK_BACK_ONSIDE" : "DROP_SHORT",
    };
  }

  if (targetOffside.isOffside && !passReady) {
    const state: PlayerAIState =
      role === "ST"
        ? "RUN_ON_SHOULDER"
        : role === "W"
          ? "CURVED_RUN"
          : role === "CM"
            ? "THIRD_MAN_RUN"
            : "STAY_ONSIDE";

    return {
      target: {
        x: clamp(input.desiredTarget.x + lateralMicro, 8, 92),
        y: safeY,
      },
      aiState: state,
    };
  }

  if (currentOffside.warning && !passReady) {
    const state: PlayerAIState =
      role === "ST" ? "DELAY_RUN" : role === "W" ? "DIAGONAL_RUN" : "STAY_ONSIDE";
    return {
      target: {
        x: clamp(input.desiredTarget.x + lateralMicro, 8, 92),
        y: lerp(input.desiredTarget.y, safeY, 0.58),
      },
      aiState: state,
    };
  }

  if (passReady && (role === "ST" || role === "W")) {
    return {
      target: input.desiredTarget,
      aiState: role === "W" ? "DIAGONAL_RUN" : "ATTACK_SPACE_BEHIND",
    };
  }

  return {
    target: input.desiredTarget,
    aiState: role === "FB" ? "OVERLAP" : role === "CM" ? "THIRD_MAN_RUN" : "ATTACK_SPACE",
  };
}

function buildOffsideDebug(input: {
  player: InternalLineupPlayer;
  playerPosition: TrajectoryPoint;
  possession: Side;
  ball: TrajectoryPoint;
  defending: InternalLineupPlayer[];
  previousPositionState: PositionState;
  runTimingState: PlayerAIState;
  isIntendedReceiver: boolean;
  runTiming?: AttackingRunDecision | null;
}): OffsideDebug {
  if (input.player.side !== input.possession) {
    return {
      isOffsidePosition: false,
      offsideLineY: 50,
      safeLineY: 50,
      distanceToOffsideLine: 99,
      runTimingState: "STAY_ONSIDE",
      isRequestingThroughBall: false,
      isCheckingBack: false,
      isLegalReceiver: false,
    };
  }

  const offside = evaluateOffside({
    receiver: input.player,
    receiverPosition: input.playerPosition,
    ball: input.ball,
    defending: input.defending,
    possession: input.possession,
    previousPositionState: input.previousPositionState,
  });

  return {
    isOffsidePosition: offside.isOffside,
    offsideLineY: Number(offside.lineY.toFixed(2)),
    safeLineY: Number(offside.safeLineY.toFixed(2)),
    distanceToOffsideLine: Number(offside.distanceToLine.toFixed(2)),
    runTimingState: normalizeRunTimingState(input.runTimingState),
    isRequestingThroughBall:
      input.isIntendedReceiver &&
      (input.runTimingState === "ATTACK_SPACE_BEHIND" ||
        input.runTimingState === "DIAGONAL_RUN" ||
        input.runTimingState === "RUN_ON_SHOULDER"),
    isCheckingBack:
      input.runTimingState === "CHECK_BACK_ONSIDE" || input.runTimingState === "DROP_SHORT",
    isLegalReceiver: !offside.isOffside && input.runTiming?.predictedStatus !== "offside",
    status: offside.isOffside ? "offside" : offside.warning ? "near_line" : "onside",
    predictedStatus: input.runTiming?.predictedStatus,
    predictedRunnerPosition: input.runTiming?.predictedRunnerPosition,
    predictedOffsideLineY: input.runTiming?.predictedOffsideLine,
    runTarget: input.runTiming?.target,
    runPath: input.runTiming?.path,
    timingState: input.runTiming?.state,
    runSignals: input.runTiming?.signals,
  };
}

function normalizeRunTimingState(state: PlayerAIState): RunTimingState {
  if (
    state === "STAY_ONSIDE" ||
    state === "CHECK_BACK_ONSIDE" ||
    state === "CURVED_RUN" ||
    state === "DELAY_RUN" ||
    state === "ATTACK_SPACE_BEHIND" ||
    state === "RUN_ON_SHOULDER" ||
    state === "DIAGONAL_RUN" ||
    state === "THIRD_MAN_RUN" ||
    state === "BACK_POST_RUN" ||
    state === "DROP_SHORT"
  ) {
    return state;
  }

  if (state === "OVERLAP" || state === "UNDERLAP") return "DELAY_RUN";
  if (state === "ATTACK_SPACE") return "ATTACK_SPACE_BEHIND";
  if (state === "PASS_SUPPORT" || state === "SUPPORT_ATTACK") return "STAY_ONSIDE";
  return "STAY_ONSIDE";
}

function getAttackingTarget(
  player: InternalLineupPlayer,
  ball: TrajectoryPoint,
): { target: TrajectoryPoint; intent: PlayerMoveIntent } {
  const role = normalizeRole(player.role);
  const direction = attackDirection(player.side);
  const sameFlank = isSameFlank(player.anchors.x, ball.x);

  if (role === "GK") {
    return {
      target: {
        x: clamp(lerp(player.anchors.x, ball.x, 0.1), 42, 58),
        y: ownGoalY(player.side) - direction * 4,
      },
      intent: "anchor",
    };
  }

  if (role === "CB") {
    return {
      target: {
        x: clamp(lerp(player.anchors.x, ball.x, 0.12), player.anchors.x - 8, player.anchors.x + 8),
        y: clamp(player.anchors.y + direction * 8, 18, 82),
      },
      intent: "cover",
    };
  }

  if (role === "FB") {
    return {
      target: {
        x: clamp(
          player.anchors.x +
            (sameFlank ? (player.anchors.x < 50 ? -2 : 2) : (50 - player.anchors.x) * 0.16),
          8,
          92,
        ),
        y: clamp(player.anchors.y + direction * (sameFlank ? 18 : 8), 14, 86),
      },
      intent: sameFlank ? "overlap" : "support",
    };
  }

  if (role === "CM") {
    return {
      target: {
        x: clamp(lerp(player.anchors.x, ball.x, 0.34), 24, 76),
        y: clamp(lerp(player.anchors.y, ball.y - direction * 8, 0.34), 22, 78),
      },
      intent: "support",
    };
  }

  if (role === "W") {
    const wideX = getWideLaneX(player);
    return {
      target: {
        x: clamp(sameFlank ? wideX : lerp(wideX, 50, 0.18), 8, 92),
        y: clamp(sameFlank ? ball.y + direction * 13 : ball.y + direction * 18, 8, 92),
      },
      intent: sameFlank ? "run" : "support",
    };
  }

  return {
    target: {
      x: clamp(lerp(player.anchors.x, ball.x, 0.28), 34, 66),
      y: clamp(
        direction < 0
          ? Math.min(player.anchors.y, ball.y + direction * 16)
          : Math.max(player.anchors.y, ball.y + direction * 16),
        7,
        93,
      ),
    },
    intent: "run",
  };
}

function getDefensiveTarget(
  player: InternalLineupPlayer,
  ball: TrajectoryPoint,
): { target: TrajectoryPoint; intent: PlayerMoveIntent } {
  const role = normalizeRole(player.role);
  const direction = attackDirection(player.side);
  const ownY = ownGoalY(player.side);
  const danger = dangerLevel(player.side, ball.y);
  const sameFlank = isSameFlank(player.anchors.x, ball.x);

  if (role === "GK") {
    return {
      target: {
        x: clamp(lerp(50, ball.x, danger > 0.55 ? 0.28 : 0.16), 37, 63),
        y: clamp(ownY - direction * (danger > 0.62 ? 4 : 2), 8, 92),
      },
      intent: "chase",
    };
  }

  if (role === "CB") {
    return {
      target: {
        x: clamp(lerp(player.anchors.x, ball.x, sameFlank ? 0.32 : 0.18), 25, 75),
        y: clamp(
          lerp(player.anchors.y, ball.y + direction * 13, danger > 0.55 ? 0.42 : 0.24),
          14,
          86,
        ),
      },
      intent: "cover",
    };
  }

  if (role === "FB") {
    return {
      target: {
        x: clamp(
          sameFlank
            ? lerp(player.anchors.x, ball.x, 0.42)
            : player.anchors.x + (50 - player.anchors.x) * 0.16,
          7,
          93,
        ),
        y: clamp(lerp(player.anchors.y, ball.y + direction * 10, sameFlank ? 0.36 : 0.18), 12, 88),
      },
      intent: sameFlank ? "mark" : "cover",
    };
  }

  if (role === "CM") {
    return {
      target: {
        x: clamp(lerp(player.anchors.x, ball.x, 0.36), 22, 78),
        y: clamp(lerp(player.anchors.y, ball.y + direction * 8, 0.34), 18, 82),
      },
      intent: "mark",
    };
  }

  if (role === "W") {
    const wideX = getWideLaneX(player);
    return {
      target: {
        x: clamp(sameFlank ? lerp(wideX, ball.x, 0.28) : lerp(wideX, 50, 0.2), 8, 92),
        y: clamp(player.anchors.y - direction * 10, 16, 84),
      },
      intent: sameFlank ? "mark" : "cover",
    };
  }

  return {
    target: {
      x: clamp(lerp(player.anchors.x, ball.x, 0.22), 32, 68),
      y: clamp(player.anchors.y - direction * 7, 16, 84),
    },
    intent: "cover",
  };
}

function getPressTarget(player: InternalLineupPlayer, ball: TrajectoryPoint): TrajectoryPoint {
  const role = normalizeRole(player.role);
  if (role === "GK") {
    return {
      x: clamp(lerp(player.anchors.x, ball.x, 0.24), 35, 65),
      y: ownGoalY(player.side) - attackDirection(player.side) * 4,
    };
  }

  const maxStep = role === "CB" ? 18 : role === "FB" ? 22 : 26;
  return {
    x: clamp(ball.x, player.anchors.x - maxStep, player.anchors.x + maxStep),
    y: clamp(ball.y, player.anchors.y - maxStep, player.anchors.y + maxStep),
  };
}

function getMovementDeltaScale(input: {
  isIntendedReceiver: boolean;
  isKeeperAction: boolean;
  isLooseBallChase: boolean;
  isPress: boolean;
  onAttack: boolean;
  passInFlight: boolean;
}) {
  if (input.isKeeperAction) return 1.15;
  if (input.isLooseBallChase) return LOOSE_BALL_CHASE_MULTIPLIER;
  if (input.isIntendedReceiver) return 1.08;
  if (input.passInFlight && !input.onAttack) return input.isPress ? 0.58 : 0.72;
  if (input.isPress) return 0.78;
  return 1;
}

function getRoleMoveFactor(player: InternalLineupPlayer, intent: PlayerMoveIntent): number {
  const role = normalizeRole(player.role);
  const athletic = clamp(
    (player.raw.stats.speed + player.raw.stats.acceleration) / 220,
    0.45,
    1.05,
  );
  const roleMultiplier =
    role === "GK"
      ? 0.52
      : role === "CB"
        ? 0.84
        : role === "FB"
          ? 1.02
          : role === "CM"
            ? 0.98
            : role === "W"
              ? 1.14
              : 1.08;
  const intentSpeed = PLAYER_SPEED_UNITS_PER_TICK[intent] ?? PLAYER_SPEED_UNITS_PER_TICK.anchor;
  return clamp(intentSpeed * roleMultiplier * athletic, 0.5, 8.2);
}

function normalizeRole(role: string): "GK" | "CB" | "FB" | "DM" | "CM" | "W" | "ST" {
  return toCoreMatchRole(role);
}

function attackDirection(side: Side) {
  return side === "home" ? -1 : 1;
}

function ownGoalY(side: Side) {
  return side === "home" ? 92 : 8;
}

function dangerLevel(side: Side, ballY: number) {
  return side === "home" ? clamp((ballY - 50) / 42, 0, 1) : clamp((50 - ballY) / 42, 0, 1);
}

function isSameFlank(playerX: number, ballX: number) {
  if (playerX < 35) return ballX < 50;
  if (playerX > 65) return ballX > 50;
  return ballX >= 35 && ballX <= 65;
}

function getWideLaneX(player: { role: string; anchors: TrajectoryPoint }) {
  const role = player.role.toUpperCase();
  if (role === "LW" || role === "LM" || role === "LB" || role === "LWB") return 10;
  if (role === "RW" || role === "RM" || role === "RB" || role === "RWB") return 90;
  return player.anchors.x < 50 ? 10 : 90;
}

function getWideLaneDirection(player: { role: string; anchors: TrajectoryPoint }) {
  return getWideLaneX(player) < 50 ? -1 : 1;
}

function createInitialPositionState(
  home: InternalLineupPlayer[],
  away: InternalLineupPlayer[],
  possession: Side = "home",
  matchStats?: MatchSummary,
): PositionState {
  const players = new Map<
    number,
    {
      x: number;
      y: number;
      vx: number;
      vy: number;
      targetX: number;
      targetY: number;
      aiState: PlayerAIState;
    }
  >();
  [...home, ...away].forEach((player) =>
    players.set(player.userPlayerId, {
      x: player.x,
      y: player.y,
      vx: 0,
      vy: 0,
      targetX: player.anchors.x,
      targetY: player.anchors.y,
      aiState: "HOLD_POSITION",
    }),
  );
  return {
    players,
    ball: { x: 50, y: 50 },
    possession,
    possessionTicks: 0,
    tacticalPhase: "IN_POSSESSION_BUILDUP",
    matchStats: cloneMatchSummary(matchStats),
  };
}

function getTunnelBallSpot(): TrajectoryPoint {
  return { x: 96, y: 50 };
}

function getTunnelTargetForPlayer(player: InternalLineupPlayer, index: number): TrajectoryPoint {
  const row = Math.floor(index / 4);
  const lane = (index % 4) - 1.5;
  const teamOffset = player.side === "home" ? -2.8 : 2.8;

  return {
    x: clamp(94.5 - row * 0.7, 90, 97.5),
    y: clamp(50 + teamOffset + lane * 1.85, 41, 59),
  };
}

function extractPositionState(snapshot: MatchSnapshot): PositionState {
  const players = new Map<
    number,
    {
      x: number;
      y: number;
      vx: number;
      vy: number;
      targetX: number;
      targetY: number;
      aiState: PlayerAIState;
    }
  >();
  [...snapshot.homePlayers, ...snapshot.awayPlayers].forEach((player) =>
    players.set(player.userPlayerId, {
      x: player.x,
      y: player.y,
      vx: player.vx ?? 0,
      vy: player.vy ?? 0,
      targetX: player.targetX ?? player.x,
      targetY: player.targetY ?? player.y,
      aiState: player.aiState ?? "HOLD_POSITION",
    }),
  );
  return {
    players,
    ball: { x: snapshot.ball.x, y: snapshot.ball.y },
    possession: snapshot.possession,
    possessionTicks: Number(snapshot.tactical?.possessionTicks ?? 1),
    tacticalPhase: snapshot.tactical?.phase,
    matchStats: cloneMatchSummary(snapshot.matchStats),
  };
}

function applyKickoffShape(homeLineup: InternalLineupPlayer[], awayLineup: InternalLineupPlayer[]) {
  homeLineup.forEach((player) => {
    const next = {
      x: player.anchors.x,
      y: clamp(52 + player.anchors.y * 0.43, 52, 94),
    };
    player.x = next.x;
    player.y = next.y;
  });

  awayLineup.forEach((player) => {
    const next = {
      x: player.anchors.x,
      y: clamp(5 + player.anchors.y * 0.43, 6, 48),
    };
    player.x = next.x;
    player.y = next.y;
  });
}

function resetLineupsToOwnHalf(
  homeLineup: InternalLineupPlayer[],
  awayLineup: InternalLineupPlayer[],
) {
  homeLineup.forEach((player) => resetPlayerToOwnHalf(player));
  awayLineup.forEach((player) => resetPlayerToOwnHalf(player));
}

function resetPlayerToOwnHalf(player: InternalLineupPlayer) {
  const next = {
    x: player.anchors.x,
    y:
      player.side === "home"
        ? clamp(52 + player.anchors.y * 0.43, 52, 94)
        : clamp(5 + player.anchors.y * 0.43, 6, 48),
  };

  player.x = next.x;
  player.y = next.y;
}

function applyHomeKickoffPair(homeLineup: InternalLineupPlayer[]) {
  const { kickoff: homeKickoff, partner: homeKickoffPartner } = selectKickoffPair(
    homeLineup,
    "home",
  );

  homeKickoff.x = 50;
  homeKickoff.y = 51;
  homeKickoffPartner.x = 54;
  homeKickoffPartner.y = 54;

  return {
    homeKickoff,
    homeKickoffPartner,
    kickoff: homeKickoff,
    partner: homeKickoffPartner,
  };
}

function applyAwayKickoffPair(awayLineup: InternalLineupPlayer[]) {
  const { kickoff: awayKickoff, partner: awayKickoffPartner } = selectKickoffPair(
    awayLineup,
    "away",
  );

  awayKickoff.x = 50;
  awayKickoff.y = 49;
  awayKickoffPartner.x = 46;
  awayKickoffPartner.y = 46;

  return {
    awayKickoff,
    awayKickoffPartner,
    kickoff: awayKickoff,
    partner: awayKickoffPartner,
  };
}

function selectKickoffPair(lineup: InternalLineupPlayer[], side: Side) {
  const candidates = lineup.filter((player) => !isGoalkeeperRole(player.role));
  const sorted = (candidates.length ? candidates : lineup).sort(
    (left, right) =>
      getKickoffRolePriority(left.role) - getKickoffRolePriority(right.role) ||
      distance(left.anchors, getKickoffSpot(side)) - distance(right.anchors, getKickoffSpot(side)),
  );
  const kickoff = sorted[0] ?? lineup[0];
  const partner =
    sorted.find(
      (player) =>
        player.userPlayerId !== kickoff.userPlayerId && getKickoffRolePriority(player.role) <= 30,
    ) ??
    sorted.find((player) => player.userPlayerId !== kickoff.userPlayerId) ??
    kickoff;

  return { kickoff, partner };
}

function getKickoffRolePriority(role: string) {
  const upperRole = role.toUpperCase();
  if (upperRole === "GK") return 999;
  if (upperRole === "ST" || upperRole === "CF" || upperRole === "SS") return 0;
  if (upperRole === "CAM") return 8;
  if (upperRole === "CM" || upperRole === "CDM" || upperRole === "DM") return 12;
  if (upperRole === "LM" || upperRole === "RM" || upperRole === "LW" || upperRole === "RW") {
    return 18;
  }
  if (upperRole === "LB" || upperRole === "RB" || upperRole.includes("WB")) return 32;
  if (upperRole.includes("CB")) return 45;
  return 24;
}

function isGoalkeeperRole(role: string) {
  return role.toUpperCase() === "GK";
}

function getKickoffSpot(side: Side) {
  return side === "home" ? { x: 50, y: 51 } : { x: 50, y: 49 };
}

function stripInternalLineup(lineup: InternalLineupPlayer[]): MatchRenderPlayer[] {
  return lineup.map(({ anchors: _a, raw: _r, ...player }) => ({
    ...player,
    hasBall: false,
    activeSkill: null,
  }));
}

function selectLineup(team: SimulationTeamInput, side: Side): InternalLineupPlayer[] {
  const formation =
    FORMATION_LAYOUTS[team.formation ?? ETeamFormation.F433] ??
    FORMATION_LAYOUTS[ETeamFormation.F433];
  const pool = [...team.players];
  return formation.map((slot, index) => {
    const savedSlotIndex = pool.findIndex((player) => player.savedSlotId === slot.slotId);
    const bestIndex =
      savedSlotIndex >= 0
        ? savedSlotIndex
        : pool.reduce(
            (best, player, playerIndex) => {
              const score = playerFitScore(player, slot);
              return score > best.score ? { index: playerIndex, score } : best;
            },
            { index: 0, score: Number.NEGATIVE_INFINITY },
          ).index;
    const picked = pool.splice(bestIndex, 1)[0] ?? team.players[index];
    const savedX =
      picked.savedX !== null && Number.isFinite(Number(picked.savedX))
        ? clamp(Number(picked.savedX), 4, 96)
        : slot.x;
    const savedY =
      picked.savedY !== null && Number.isFinite(Number(picked.savedY))
        ? clamp(Number(picked.savedY), 4, 96)
        : slot.y;
    const savedRole = String(picked.savedPosition || "")
      .trim()
      .toUpperCase();
    const anchors = side === "home" ? { x: savedX, y: savedY } : { x: savedX, y: 100 - savedY };
    return {
      userPlayerId: picked.userPlayerId,
      playerId: picked.playerId,
      teamId: team.id,
      side,
      role: savedRole || slot.role,
      displayRole: savedRole || slot.label,
      name: picked.name,
      shortName: shortenName(picked.name),
      slug: picked.slug,
      aiProfile: picked.aiProfile,
      stats: picked.stats,
      teamTactics: getSimulationTeamAttackingTactics(team),
      defensiveTactics: getSimulationTeamDefensiveTactics(team),
      skills: picked.skills,
      skillSlugs: picked.skillSlugs,
      skillCharges: normalizeSkillCharges(picked.skills, undefined),
      x: anchors.x,
      y: anchors.y,
      homeX: anchors.x,
      homeY: anchors.y,
      stamina: picked.stats.stamina,
      card: null,
      tackleState: advanceTackleState(null, 0),
      activeSkill: null,
      hasBall: false,
      anchors,
      raw: picked,
    };
  });
}

export function getSimulationTeamAttackingTactics(
  team: Omit<SimulationTeamInput, "id" | "name" | "formation" | "players">,
): AttackingTactics {
  const configured = normalizeTeamTactics(team);
  const pass = clamp(Number(team.passRatio ?? 50) / 100, 0, 1);
  const shot = clamp(Number(team.shotRatio ?? 50) / 100, 0, 1);
  const pressure = clamp(Number(team.pressure ?? 50) / 100, 0, 1);
  const mentality = getMentalityAttackBias(configured.mentality);
  const width = levelToRatio(configured.attackingWidth, 10);
  const playersInBox = levelToRatio(configured.playersInBox, 10);
  const buildUpProfile = getPlayStyleProfile(configured.buildUpPlay);
  const chanceProfile = getPlayStyleProfile(configured.chanceCreation);

  return {
    risk: clamp(
      0.38 + mentality * 0.26 + chanceProfile.risk * 0.2 + playersInBox * 0.12 + shot * 0.08,
      0,
      1,
    ),
    tempo: clamp(
      0.4 + mentality * 0.18 + buildUpProfile.tempo * 0.28 + pressure * 0.08,
      0,
      1,
    ),
    directness: clamp(
      0.32 + buildUpProfile.directness * 0.38 + chanceProfile.directness * 0.2 + (1 - pass) * 0.1,
      0,
      1,
    ),
    compactness: clamp(
      0.74 - width * 0.4 + buildUpProfile.compactness * 0.22 + pass * 0.08,
      0,
      1,
    ),
    shootingPriority: clamp(
      0.32 + chanceProfile.shooting * 0.28 + playersInBox * 0.18 + mentality * 0.16 + shot * 0.08,
      0,
      1,
    ),
    dribbleFrequency: clamp(
      0.34 + chanceProfile.dribbling * 0.3 + mentality * 0.12 + (1 - pass) * 0.08,
      0,
      1,
    ),
    carryDirectness: clamp(
      0.34 + buildUpProfile.directness * 0.3 + chanceProfile.directness * 0.24 + mentality * 0.12,
      0,
      1,
    ),
    riskTolerance: clamp(
      0.36 + mentality * 0.3 + chanceProfile.risk * 0.22 + playersInBox * 0.08,
      0,
      1,
    ),
    width,
    playersInBox,
    cornerCommitment: levelToRatio(configured.corners, 5),
    freeKickCommitment: levelToRatio(configured.freeKicks, 5),
    buildUpStyle: configured.buildUpPlay,
    chanceCreationStyle: configured.chanceCreation,
  };
}

export function getSimulationTeamDefensiveTactics(
  team: Omit<SimulationTeamInput, "id" | "name" | "formation" | "players">,
): DefensiveTactics {
  const configured = normalizeTeamTactics(team);
  const mentality = getMentalityAttackBias(configured.mentality);
  const width = levelToRatio(configured.defensiveWidth, 10);
  const depth = levelToRatio(configured.defensiveDepth, 10);
  const counterAttack = configured.buildUpPlay === "counter_attack" ? 1 : 0;
  const highLine = configured.mentality === "high_line" ? 1 : 0;

  return {
    defensiveLine: clamp(0.14 + depth * 0.65 + mentality * 0.12 + highLine * 0.2, 0, 1),
    pressingIntensity: clamp(0.22 + depth * 0.48 + mentality * 0.22 + highLine * 0.12, 0, 1),
    compactness: clamp(0.84 - width * 0.46 - mentality * 0.06, 0, 1),
    markingStyle: depth >= 0.75 ? "man" : depth <= 0.3 ? "zonal" : "hybrid",
    riskTolerance: clamp(0.26 + depth * 0.38 + mentality * 0.28 + highLine * 0.08, 0, 1),
    counterPress: clamp(0.2 + depth * 0.42 + mentality * 0.28 - counterAttack * 0.18, 0, 1),
  };
}

export function applyTeamTacticsToLineup(
  lineup: MatchRenderPlayer[],
  tactics: TeamTactics,
): MatchRenderPlayer[] {
  const legacy = getMovementRatiosFromConfiguredTactics(tactics);
  const simulationInput = { ...legacy, ...tactics };
  const teamTactics = getSimulationTeamAttackingTactics(simulationInput);
  const defensiveTactics = getSimulationTeamDefensiveTactics(simulationInput);

  return lineup.map((player) => ({
    ...player,
    teamTactics: { ...teamTactics },
    defensiveTactics: { ...defensiveTactics },
  }));
}

function levelToRatio(level: number, max: number) {
  return clamp((Number(level) - 1) / Math.max(1, max - 1), 0, 1);
}

function getMentalityAttackBias(mentality: TeamMentality) {
  const values: Record<TeamMentality, number> = {
    park_the_bus: -1,
    ultra_defensive: -0.72,
    defensive: -0.38,
    balanced: 0,
    attacking: 0.38,
    ultra_attacking: 0.72,
    high_line: 0.9,
  };
  return values[mentality];
}

function getPlayStyleProfile(style: TeamPlayStyle) {
  const profiles: Record<
    TeamPlayStyle,
    { directness: number; tempo: number; compactness: number; risk: number; shooting: number; dribbling: number }
  > = {
    long_ball: { directness: 1, tempo: 0.68, compactness: 0.24, risk: 0.64, shooting: 0.58, dribbling: 0.28 },
    short_passing: { directness: 0.08, tempo: 0.42, compactness: 0.92, risk: 0.24, shooting: 0.34, dribbling: 0.52 },
    balanced: { directness: 0.5, tempo: 0.5, compactness: 0.5, risk: 0.5, shooting: 0.5, dribbling: 0.5 },
    counter_attack: { directness: 0.9, tempo: 1, compactness: 0.36, risk: 0.78, shooting: 0.72, dribbling: 0.7 },
  };
  return profiles[style];
}

function getMovementRatiosFromConfiguredTactics(tactics: TeamTactics) {
  const buildUpPass: Record<TeamPlayStyle, number> = {
    long_ball: 34,
    short_passing: 72,
    balanced: 50,
    counter_attack: 38,
  };
  return {
    passRatio: buildUpPass[tactics.buildUpPlay],
    shotRatio: 30 + tactics.playersInBox * 5,
    pressure: 15 + tactics.defensiveDepth * 7,
  };
}

function getSimulationTeamDefensiveTacticsFromPlayers(
  players: InternalLineupPlayer[],
): DefensiveTactics {
  return (
    players.find((player) => player.defensiveTactics)?.defensiveTactics ?? {
      defensiveLine: 0.5,
      pressingIntensity: 0.5,
      compactness: 0.58,
      markingStyle: "hybrid",
      riskTolerance: 0.45,
      counterPress: 0.5,
    }
  );
}

function getMovementTeamTactics(players: InternalLineupPlayer[]) {
  const attacking = players.find((player) => player.teamTactics)?.teamTactics;
  const defending = getSimulationTeamDefensiveTacticsFromPlayers(players);
  return {
    pressure: defending.pressingIntensity * 100,
    passRatio: (attacking?.compactness ?? 0.5) * 100,
    shotRatio: (attacking?.shootingPriority ?? 0.5) * 100,
  };
}

function playerFitScore(player: SimulationRosterPlayer, slot: FormationSlot): number {
  const preferred = SLOT_POSITION_MAP[slot.role] ?? [slot.label];
  const positionScore = player.positions.reduce((best, item) => {
    const normalized = String(item.position || "").toUpperCase();
    return preferred.includes(normalized) ? Math.max(best, Number(item.effect ?? 0)) : best;
  }, 0);
  if (slot.role === "GK")
    return positionScore * 100 + player.stats.gkKeeping + player.stats.gkReflex;
  return (
    positionScore * 100 +
    player.stats.shoot * 0.55 +
    player.stats.pass * 0.35 +
    player.stats.speed * 0.1
  );
}

function pickAttacker(lineup: InternalLineupPlayer[], random: () => number) {
  const pool = lineup.filter((player) => player.role !== "GK");
  const weighted = pool.flatMap((player) => {
    const weight =
      player.role.includes("ST") || player.role.includes("W")
        ? 3
        : player.role.includes("M")
          ? 2
          : 1;
    return Array.from({ length: weight }, () => player);
  });
  return weighted[Math.floor(random() * weighted.length)] ?? pool[0] ?? lineup[0];
}

function pickPartner(lineup: InternalLineupPlayer[], excludeId: number, random: () => number) {
  const pool = lineup.filter((player) => player.userPlayerId !== excludeId && player.role !== "GK");
  return pool[Math.floor(random() * pool.length)] ?? null;
}

function pickDefender(lineup: InternalLineupPlayer[], random: () => number) {
  const pool = lineup.filter((player) => player.role !== "GK");
  const weighted = pool.flatMap((player) =>
    Array.from(
      { length: player.role.includes("B") || player.role.includes("CB") ? 3 : 1 },
      () => player,
    ),
  );
  return weighted[Math.floor(random() * weighted.length)] ?? lineup[0];
}

function createEmptyStats(playerId: number): SimulationPlayerStatsDraft {
  return {
    playerId,
    goals: 0,
    assists: 0,
    yellowCards: 0,
    redCards: 0,
    passes: 0,
    passAccuracy: 0,
    tackles: 0,
    tackleAccuracy: 0,
    interceptions: 0,
    minutesPlayed: 0,
    shots: 0,
    shotAccuracy: 0,
    dribbles: 0,
    dribbleAccuracy: 0,
    foulsCommitted: 0,
    foulsSuffered: 0,
    offsides: 0,
    rating: 6,
  };
}

function addPass(stats: Map<number, SimulationPlayerStatsDraft>, id: number, ok: boolean) {
  const row = stats.get(id);
  if (row) {
    row.passes += 1;
    row.passAccuracy += ok ? 1 : 0;
  }
}

function addShot(stats: Map<number, SimulationPlayerStatsDraft>, id: number, ok: boolean) {
  const row = stats.get(id);
  if (row) {
    row.shots += 1;
    row.shotAccuracy += ok ? 1 : 0;
  }
}

function addGoal(
  stats: Map<number, SimulationPlayerStatsDraft>,
  scorerId: number,
  assistId: number | null,
) {
  const scorer = stats.get(scorerId);
  if (scorer) scorer.goals += 1;
  if (assistId) {
    const assist = stats.get(assistId);
    if (assist) assist.assists += 1;
  }
}

function addTackle(stats: Map<number, SimulationPlayerStatsDraft>, id: number) {
  const row = stats.get(id);
  if (row) {
    row.tackles += 1;
    row.tackleAccuracy += 1;
  }
}

function addInterception(stats: Map<number, SimulationPlayerStatsDraft>, id: number) {
  const row = stats.get(id);
  if (row) row.interceptions += 1;
}

function addDribble(stats: Map<number, SimulationPlayerStatsDraft>, id: number, ok: boolean) {
  const row = stats.get(id);
  if (row) {
    row.dribbles += 1;
    row.dribbleAccuracy += ok ? 1 : 0;
  }
}

function finalizeRatings(stats: Map<number, SimulationPlayerStatsDraft>) {
  stats.forEach((row) => {
    row.minutesPlayed = Math.min(90, row.minutesPlayed);
    row.rating = Number(
      Math.max(
        5.8,
        Math.min(
          10,
          6 +
            row.goals * 1.4 +
            row.assists * 0.8 +
            row.passAccuracy * 0.04 +
            row.shotAccuracy * 0.12 +
            row.dribbleAccuracy * 0.08 +
            row.tackleAccuracy * 0.07 +
            row.interceptions * 0.06,
        ),
      ).toFixed(2),
    );
  });
}

function createHighlight(
  event: EMatchEvent | null,
  label: string,
  teamSide: Side | null,
  actorPlayerId: number | null,
  secondaryPlayerId: number | null,
  skill: EPlayerSkill | null,
  tactical?: {
    passStyle?: PassStyle;
    combination?: MatchCombination | null;
  },
): MatchSnapshot["highlight"] {
  return {
    event,
    label,
    teamSide,
    actorPlayerId,
    secondaryPlayerId,
    skill,
    skillSlug: getPlayerSkillSlug(skill),
    passStyle: tactical?.passStyle,
    combination: tactical?.combination,
  };
}

function pushSkillEvent(
  events: SimulationEventDraft[],
  minute: number,
  teamId: number,
  actorPlayerId: number,
  secondaryPlayerId: number | null,
  action: ResolvedAction,
) {
  pushEvent(events, EMatchEvent.SKILL_USED, minute, teamId, actorPlayerId, secondaryPlayerId, {
    label: action.label,
    skill: action.skill,
    skillLabel: action.skillLabel,
  });
}

function pushEvent(
  events: SimulationEventDraft[],
  event: EMatchEvent,
  minute: number,
  teamId: number | null,
  actorPlayerId: number | null,
  secondaryPlayerId: number | null,
  payload: Record<string, unknown> | null,
) {
  events.push({ event, minute, teamId, actorPlayerId, secondaryPlayerId, payload });
}

function shortenName(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length <= 1) return name;
  return `${parts[0].slice(0, 1)}. ${parts[parts.length - 1]}`;
}

function lerp(a: number, b: number, t: number) {
  return a + (b - a) * t;
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, Number(value.toFixed(2))));
}

function createSeededRandom(seed: number) {
  let value = seed % 2147483647;
  if (value <= 0) value += 2147483646;
  return () => {
    value = (value * 16807) % 2147483647;
    return (value - 1) / 2147483646;
  };
}
