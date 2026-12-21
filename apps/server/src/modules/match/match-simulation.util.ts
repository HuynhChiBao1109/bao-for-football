import { toCoreMatchRole, toMatchRole } from "./match-roles.util";
import { planRecoverySupport, RECOVERY_SUPPORT_BALANCE } from "./match-midfield.util";
import { EPlayerSkill, getPlayerSkillSlug } from "src/modules/player/enum/player-skill.enum";
import {
  resolveAttackAwareness,
  resolveDefenseAwareness,
  resolveKickingPower,
} from "src/modules/player/player-stats.util";
import {
  getKeeperAerialClaimChance,
  KEEPER_CLAIM_BALANCE,
  KEEPER_SWEEP_BALANCE,
} from "./match-keeper-claim.util";
import {
  getClearanceBounceKeep,
  getDeflectionSpeed,
  getHeaderClearanceSpeed,
  getKickFlightScale,
  getLoftedFlightKind,
  getLoftedFlightSeconds,
  getKickedClearanceDurationMs,
  getKickedClearanceSpeed,
  getLoftedBounceKeep,
  getLoftedLandingSpeed,
  getLoftedReceiveMeeting,
  getGroundPassArrivalSpeed,
  getReboundFlightTiming,
  getRollingReceiveMeeting,
  getSprintMetersPerSecond,
  metersBetween as ballFlightMeters,
  pathMeters as ballPathMeters,
  rollBall,
  stepAlong,
} from "./match-ball-flight.util";
import {
  DEFAULT_PLAYER_AI_PROFILE,
  type PlayerAiProfile,
  type PlayerAiTendencies,
} from "src/modules/player/player-ai.types";
import { ETeamFormation } from "src/modules/team/enums/team-formation.enum";
import {
  normalizeTeamTactics,
  type CoachPlayStyle,
  type TeamMentality,
  type TeamPlayStyle,
  type TeamTactics,
} from "src/modules/team/team-tactics";
import { applyPlayStyleShape, COACH_STYLE_TUNING } from "./match-play-style.util";
import {
  applyKeeperStyleCloseSave,
  applyPlayerStyleShape,
  applyPlayerStyleTendencies,
  getKeeperStyleChipExposure,
  getKeeperStyleHoldShift,
  getKeeperStyleRushOut,
  getKeeperStyleSweep,
  getPlayerStylePressScale,
  getPlayerStyleStaminaScale,
  getSecondStrikerAnchorShift,
  resolveActivePlayerStyle,
  type ActivePlayerStyle,
} from "./match-player-style.util";
import type { PlayerStyleKey } from "../player/player-style.util";
import { EMatchEvent } from "./enums";
import { getNextFrameId, type MatchHistoryFrame } from "./match-history.util";
import {
  getMisplacedPassChance,
  getMisplacedPassTarget,
  isLoftedPassStyle,
  resolvePassBlock,
  resolvePassInterception,
} from "./match-pass-interception.util";
import { getShotRangeMeters } from "./match-shot-range.util";
import { getDefenderCoverage, getOpenGoalFactor } from "./match-keeper-angle.util";
import {
  planLoftedBallDefence,
  resolveAerialDuelAtDrop,
  type AerialDuelPlayer,
  type LoftedDefencePlan,
} from "./match-aerial-duel.util";
import {
  getDroppingBallTouchFailChance,
  getWeakFootShare,
  sampleLoftedLanding,
} from "./match-lofted-pass.util";
import {
  getTowardWeakSide,
  resolveShotFoot,
  scaleWeakFootPassShare,
  type StrikingFoot,
} from "./match-foot.util";
import {
  buildLightningDribbleTrajectory,
  buildEagleEyePassTrajectory,
  buildMagicDribbleTrajectory,
  buildSkillDribbleTrajectory,
  buildThunderShotTrajectory,
  ARC_CROSS_BALANCE,
  CRESCENT_SHOT_BALANCE,
  getArcCrossSpreadShare,
  getCrescentCurve,
  getIronGripCatchChance,
  getIronGripRescueChance,
  getTankReceiveStealChance,
  DRIBBLE_SKILLS,
  IRON_GRIP_BALANCE,
  SHOT_SKILLS,
  SKILL_CHARGE_RULES,
  TANK_RECEIVE_BALANCE,
  isArcCrossSpot,
  isCrescentShotSpot,
  isSkillShotWorthIt,
  getBeatenDefenderLungeMeters,
  getBeatenDefenderTurnSlowChance,
  getSkillDribbleCleanness,
  getSkillDribbleEase,
  getSkillDribbleEvadeChance,
  getSkillLabel,
  resolveSkillActivation,
  resolveSkillDribbleMove,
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
  evaluateAttackingStructure,
  getRestDefenseLineY,
  getRestPaceGap,
  keepRestDefenderOutOfBox,
} from "./match-attacking-structure.util";
import { evaluateClearance, type ClearanceDecision } from "./match-build-up.util";
import {
  BALL_RACE_BALANCE,
  findEarlierTeammate,
  getDepthFromOwnGoal,
  isInGoalZone,
  planBallRace,
  type RaceOutcome,
  type RacePlayer,
  rankArrivals,
  resolveBallRace,
} from "./match-ball-race.util";
import {
  buildReboundPath,
  type MatchOutcomeCode,
  resolveBlockedShot,
  resolveClearanceTarget,
  resolveDeflectedPass,
  resolveHeavyTouch,
  resolveKeeperParry,
  resolveWoodwork,
} from "./match-rebound.util";
import {
  assignNearestSlots,
  chooseGoalKick,
  chooseThrowIn,
  getRestartRunStep,
  getRestartSetupDurationMs,
  getRunUpMs,
  getRunUpSpot,
  planGoalKick,
  planMidfieldFreeKick,
  planPenalty,
  planThrowIn,
  RESTART_BALANCE,
  type RestartAssignment,
  type RestartKind,
  type RestartPlayer,
  type RestartRole,
  shouldPlayShortCorner,
} from "./match-restart.util";
import {
  advanceTackleState,
  createApproachTackleState,
  createCommittedTackleState,
  evaluateTackleDecision,
  PlayerTackleState,
  resolveTackleOutcome,
  TACKLE_BALANCE,
  TackleCard,
  TackleEvaluation,
  TackleOutcome,
  TackleResolution,
  TackleStyle,
  TANK_TACKLE_REACH_UNITS,
} from "./match-tackle.util";
import {
  type AttackingActionMemory,
  type AttackingAiPlayer,
  type AttackingDecision,
  type AttackingIntent,
  type AttackingPassStyle,
  type AttackingShotStyle,
  type AttackingTactics,
  ATTACKING_AI_BALANCE,
  estimateShotExpectedGoal,
  runAttackingUtilityAi,
} from "./match-attacking-ai.util";
import {
  type AttackingRunDecision,
  type AttackingRunTimingEvaluation,
  type OffsidePositionStatus,
  type RunTimingState as AttackingRunTimingState,
} from "./match-attacking-runs.util";
import {
  applyAttackingWidth,
  assignDeliveryBoxRuns,
  isInPenaltyArea,
} from "./match-tactics-shape.util";
import {
  type DefensiveAiPlayer,
  type DefensiveAssignment,
  type DefensiveAttacker,
  type DefensivePlan,
  type DefensiveState,
  type DefensiveTactics,
  MIDFIELD_ROLE_DEFENDING,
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
/** Opponents leave this much room (units) in front of a keeper who holds the ball. */
const KEEPER_HOLD_RETREAT_DEPTH = 24;
const CORNER_DELIVERY_FRAME_DURATION_MS = 500;
const CORNER_FINISH_FRAME_DURATION_MS = 460;
const PENALTY_KICK_FRAME_DURATION_MS = 520;
// Only free kicks deep in the team's own half are taken quickly by the
// nearest player; closer to goal a set-piece specialist takes them (Phase 7).
const QUICK_FREE_KICK_MIN_GOAL_DISTANCE_METERS = 55;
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
/** N20: a midfielder sprinting up to a forward who has nobody to play to. */
const URGENT_SUPPORT_MULTIPLIER = 1.25;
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
  /** Probability the aim error kept this shot on target (plan.md Phase 7). */
  onTargetProbability?: number;
  isSaveable: boolean;
  saveDifficulty: number;
  missReason: string | null;
  goalkeeperPosition: TrajectoryPoint;
  goalkeeperReactionDifficulty: number;
  goalkeeperAction: "none" | "dive" | "parry" | "catch";
  goalkeeperTarget: TrajectoryPoint | null;
  /** logic.md 25.38 WF1–WF3: the foot that struck it (headers: absent). */
  strikingFoot?: StrikingFoot;
  /** WF2: he took a touch onto his strong foot first. */
  footShift?: boolean;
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
  /** logic.md 25.37 LB5: his hands are at the contact: he ends exactly at `target`. */
  exact?: boolean;
};

/** logic.md 25.37 LB5: how far his body is from the ball he catches (m). */
const KEEPER_CONTACT_BALANCE = Object.freeze({
  catchBodyMeters: 0.6,
});

/** How the ball came to have no owner (logic.md 25.2). */
type LooseBallState = {
  source: "pass" | "shot" | "tackle" | "clearance" | "touch";
  /** Side that played it last on purpose. */
  side: Side;
  /** A misplaced pass not yet credited as completed or lost. */
  passPending?: boolean;
  /** logic.md 25.21 AD16: a lofted ball whose aerial duel is played where it drops. */
  aerialDrop?: AerialDrop;
  /** logic.md 25.23 BF6–BF7: m/s the ball still runs on with at the end of this frame. */
  rollSpeed?: number;
};

/** AD16: what the receive frame needs to play the duel at the drop. */
type AerialDrop = {
  /** AD13: the defender who went for it. */
  goerId: number | null;
  /** logic.md 8.5 AC4: logit added to the attacker's odds (Arc Cross). */
  attackBonus: number;
};

/** What a lofted pass's landing hands back to the frame that plays it (25.21). */
type AerialOut = {
  drop?: AerialDrop | null;
  /** AD12–AD13: who reads the flight, who attacks the ball, who covers. */
  defence?: LoftedDefencePlan | null;
  flightSeconds?: number;
};

/** Pass statistics of a frame whose event does not tell the whole story. */
type PassCredit = { side: Side; attempted: number; completed: number };

type SetPiecePlayerTarget = {
  target: TrajectoryPoint;
  intent: PlayerMoveIntent;
  aiState: PlayerAIState;
  /** An open-play attacking intent, not a set piece: it moves with the usual urgency (N48). */
  openPlay?: boolean;
  /** N44: the carrier needs him now. */
  urgent?: boolean;
  /** logic.md 8.3 DS4: a skill move puts him exactly here at the end of the frame. */
  exact?: boolean;
  /**
   * plan.md 2.6: a run made after the ball was played (box runs on a cross):
   * offside was judged at the pass, so the onside discipline does not hold him.
   */
  afterRelease?: boolean;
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
  forceLooseBall?: boolean;
  outcome?: MatchOutcomeCode;
  loose?: LooseBallState;
  durationMsOverride?: number;
  payload: Record<string, unknown>;
};

/**
 * logic.md 25.38: strong foot and weak-foot level. Kept out of `stats` so the
 * numeric stat record stays ratings only (averages, OVR, generated strength).
 */
export type PlayerFeet = {
  /** Missing = inferPreferredFoot (position / id). */
  preferredFoot?: "left" | "right";
  /** Level 1–5; missing = 3. */
  weakFoot?: number;
};

export type SimulationRosterPlayer = {
  userPlayerId: number;
  playerId: number;
  teamId: number;
  name: string;
  slug: string | null;
  /** logic.md 6.5: the footballer behind the card; one version per XI. Optional (sim rosters). */
  identityKey?: string | null;
  aiProfile: PlayerAiProfile;
  savedSlotId: string | null;
  savedPosition: string | null;
  savedX: number | null;
  savedY: number | null;
  positions: Array<{ position: string; effect: number }>;
  skills: EPlayerSkill[];
  skillSlugs: string[];
  /** logic.md 25.38: optional; missing = the WF6 fallbacks. Not a rating, so not in stats. */
  feet?: PlayerFeet;
  /**
   * logic.md 5.10: the card's player style (ST1 key, or null / missing = none).
   * It only works at the positions of its list: the lineup slot decides (ST3).
   */
  playStyle?: string | null;
  /** logic.md 5.0: lowPass / loftedPass replace pass / longPass; finish and heading replace shoot. */
  stats: {
    lowPass: number;
    loftedPass: number;
    vision: number;
    finish: number;
    heading: number;
    /** Jump: who gets to a high ball first. */
    jumping: number;
    /** Power: how hard and how far the ball is struck. */
    kickingPower: number;
    /**
     * logic.md 25.27: reading the game with / without the ball. Optional: when missing it
     * is derived (resolveAttackAwareness / resolveDefenseAwareness).
     */
    attackAwareness?: number;
    defenseAwareness?: number;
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
  /** logic.md 7.7 PS1: the coach's play style; null / missing = none (plays as before). */
  playStyle?: CoachPlayStyle | null;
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
  /** logic.md 25.38, carried frame to frame. */
  feet?: PlayerFeet;
  /**
   * logic.md 5.10 PB1: the player style active at his slot and its strength
   * (ST5), carried frame to frame. Missing = no style there.
   */
  playStyle?: PlayerStyleKey;
  playStyleStrength?: number;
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
  /** logic.md 25.36 MS2: his sprint burst or the recovery after it, carried to the next frame. */
  sprintBurst?: SprintBurst | null;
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
    /** Decides every restart (logic.md 25.9). */
    lastTouchSide?: Side;
    /** Who played the last pass of this possession (N26). */
    lastPasserId?: number | null;
    /** logic.md 26.10: where that pass was played from, and whether it went straight back. */
    lastPass?: { from: TrajectoryPoint; isReturn: boolean } | null;
    loose?: LooseBallState | null;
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
    /**
     * logic.md 25.9 T10: the last part of a set-up frame (ms) in which everybody
     * stands still; the referee whistles when it ends and the kick follows.
     */
    restartHoldMs?: number;
    /** logic.md 25.9 T12: the taker's run-up at the start of the kick frame (ms). */
    runUpMs?: number;
    passStyle?: PassStyle;
    combination?: MatchCombination | null;
    /** Case id of logic.md section 25 when the event alone is ambiguous. */
    outcome?: MatchOutcomeCode;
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
      /** logic.md 25.36 MS2. */
      sprintBurst?: SprintBurst | null;
    }
  >;
  ball: { x: number; y: number };
  possession?: Side;
  possessionTicks?: number;
  tacticalPhase?: TacticalPhase;
  matchStats?: MatchSummary;
  /** Off-ball intentions published in the previous frame (plan.md Phase 7). */
  /** Passer of the last pass of the running possession (N26). */
  lastPasserId?: number | null;
  /** logic.md 26.10: where that pass came from and whether it was a return. */
  lastPass?: { from: TrajectoryPoint; isReturn: boolean } | null;
  attackingIntents?: AttackingIntent[];
  /** logic.md 25.9 T12: the last frame set up a kick; the taker waits behind the ball. */
  restartRunUp?: { takerId: number; spot: TrajectoryPoint } | null;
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
  passCredit?: PassCredit;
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

  if (input.passCredit) {
    const team = summary[input.passCredit.side];
    team.passesAttempted = Math.max(0, team.passesAttempted + input.passCredit.attempted);
    team.passesCompleted = Math.max(0, team.passesCompleted + input.passCredit.completed);
  } else if (event === EMatchEvent.PASS) {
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

  // Scrambles for a loose ball are shown as TACKLE frames but are no tackles.
  const isScramble = input.highlight.outcome != null;
  if (!isScramble && (event === EMatchEvent.TACKLE || event === EMatchEvent.SLIDE_TACKLE)) {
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

export const FORMATION_LAYOUTS: Record<number, FormationSlot[]> = {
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
  LCM: ["CM", "CDM", "CAM"],
  CM: ["CM", "CDM", "CAM"],
  RCM: ["CM", "CDM", "CAM"],
  LM: ["LM", "LW"],
  RM: ["RM", "RW"],
  LW: ["LW", "LM", "ST"],
  RW: ["RW", "RM", "ST"],
  ST: ["ST", "SS", "CAM"],
  LST: ["ST", "SS", "CAM"],
  RST: ["ST", "SS", "CAM"],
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
  addTickSkillCharge([...homeLineup, ...awayLineup], latestTick ?? null);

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
      durationMsOverride: getRestartDurationMs(
        getFreeKickSetupKind(restart, freeKickSide),
        setupTargets,
        previousPositionState,
        restart.takerPlayerId,
      ),
      setPieceTargetsOverride: setupTargets,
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
      minute,
      lead:
        (Number(latestTick.homeScore ?? 0) - Number(latestTick.awayScore ?? 0)) *
        (freeKickSide === "home" ? 1 : -1),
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
        freeKick.highlightSide ?? freeKickSide,
        freeKick.highlightActorId ?? taker.userPlayerId,
        freeKick.highlightActorId ? taker.userPlayerId : freeKick.secondaryPlayerId,
        null,
        {
          outcome: freeKick.outcome,
          ...(freeKick.passStyle ? { passStyle: freeKick.passStyle } : {}),
        },
      ),
      activeSkill: null,
      focusId: taker.userPlayerId,
      pressId: freeKick.wallPlayerIds[0] ?? null,
      keeperAction: freeKick.keeperAction ?? null,
      forceAttachBall: freeKick.forceAttachBall,
      forceLooseBall: freeKick.forceLooseBall,
      loose: freeKick.loose,
      // logic.md 25.13 F16: the receiver of a short free kick waits for the ball.
      passTargetIntent: freeKick.passTargetIntent,
      durationMsOverride:
        freeKick.decision === "shoot"
          ? getMatchActionDurationMs({ kind: "shot", distance: freeKick.distanceToGoal })
          : getMatchActionDurationMs({
              kind: "pass",
              distance: distance(restart.spot, freeKick.target),
              // F17: crosses hang in the air; a short ball is a ground pass.
              style: freeKick.passStyle ?? "cross",
            }),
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
        { outcome: penalty.outcome },
      ),
      activeSkill: null,
      focusId: taker.userPlayerId,
      pressId: penalty.keeper.userPlayerId,
      keeperAction: penalty.keeperAction,
      forceAttachBall: penalty.forceAttachBall,
      loose: { source: "shot", side: penaltySide },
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
      const penaltyTargets = getPenaltyKickSetupTargets({
        attacking: attackingLineup,
        defending: defendingLineup,
        possession: freeKickSide,
        spot: penaltySpot,
        takerId: penaltyTaker.userPlayerId,
        keeperId: keeper.userPlayerId,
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
        durationMsOverride: getRestartDurationMs(
          "penalty",
          penaltyTargets,
          previousPositionState,
          penaltyTaker.userPlayerId,
        ),
        setPieceTargetsOverride: penaltyTargets,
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
      durationMsOverride: getRestartDurationMs(
        getFreeKickSetupKind(restart, freeKickSide),
        setupTargets,
        previousPositionState,
        restart.takerPlayerId,
      ),
      setPieceTargetsOverride: setupTargets,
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
    const restartSpot = { x: latestTick.ball.x, y: latestTick.ball.y };
    const attacking = restart.possession === "home" ? homeLineup : awayLineup;
    const defending = restart.possession === "home" ? awayLineup : homeLineup;
    const presentation = getMatchPassPresentation({
      from: restartSpot,
      intendedTarget: restart.target,
      style: restart.passStyle,
      frames: FRAMES_PER_ACTION,
      curveSign: ((actionTick + restart.taker.userPlayerId) % 2) * 2 - 1,
      // logic.md 25.23 BF10–BF11: a goal kick hangs; the taker's kick shifts it.
      isKeeper: normalizeRole(restart.taker.role) === "GK",
      flightScale: getPassFlightScale(restart.taker, actionTick),
    });
    // logic.md 8.2 AC6: the specialist's corner is an Arc Cross when his bar is full.
    const cornerArcCross =
      restart.isCornerCross && getChargedSkill(restart.taker, "cross") === EPlayerSkill.ARC_CROSS;
    if (cornerArcCross) consumeSkillCharge(restart.taker, EPlayerSkill.ARC_CROSS);
    const restartPath = restart.isCornerCross
      ? buildCornerCrossPath({
          from: restartSpot,
          to: restart.target,
          possession: restart.possession,
          nextTick: actionTick,
        })
      : presentation.trajectory;
    // A throw or a goal kick can be cut out or won in the air like any other
    // pass; a corner cross is resolved by its own aerial duel.
    const restartAerialOut: AerialOut = {};
    const interception = restart.isCornerCross
      ? null
      : resolveDebugPassInterception({
          actor: restart.taker,
          receiver: restart.receiver,
          defending,
          previousPositionState,
          ball: restartSpot,
          ballTarget: restart.target,
          passStyle: restart.passStyle,
          nextTick: actionTick,
          aerialOut: restartAerialOut,
        });
    const passBreak = interception?.outcome === "P2" ? null : interception;
    // logic.md 25.21: a long goal kick or throw comes down in an aerial duel too.
    const restartAerial = passBreak ? null : (restartAerialOut.drop ?? null);
    // logic.md 25.23 BF1: the ball flies in at the delivery's pace and off him at its own.
    const restartBreakTiming = passBreak
      ? getPassBreakTiming({
          passBreak,
          passOrigin: restartSpot,
          ballPath: restartPath,
          passDurationMs: restart.isCornerCross
            ? CORNER_DELIVERY_FRAME_DURATION_MS
            : presentation.durationMs,
        })
      : null;
    const setPieceTargetsOverride = restart.isCornerCross
      ? getCornerKickAttackTargets({
          attacking,
          defending,
          possession: restart.possession,
          ball: restartSpot,
          target: restart.target,
          takerId: restart.taker.userPlayerId,
          receiverId: restart.receiver.userPlayerId,
          positionState: previousPositionState,
        })
      : restart.deadBallEvent === EMatchEvent.GOAL_KICK
        ? undefined
        : getRestartPlayTargets({
            event: restart.deadBallEvent,
            attacking,
            defending,
            possession: restart.possession,
            spot: restartSpot,
            takerId: restart.taker.userPlayerId,
            receiverId: restart.receiver.userPlayerId,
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
      possession: restart.possession,
      homeLineup,
      awayLineup,
      ballOwner: restart.receiver,
      ball: restart.target,
      ballPath: restartPath,
      highlight: createHighlight(
        restart.event,
        `Tick ${nextTickValue}: ${
          cornerArcCross
            ? restart.label.replace(" treo bong", ` dung ${getSkillLabel(EPlayerSkill.ARC_CROSS)} treo bong`)
            : restart.label
        }`,
        restart.possession,
        restart.taker.userPlayerId,
        restart.receiver.userPlayerId,
        cornerArcCross ? EPlayerSkill.ARC_CROSS : null,
        { passStyle: restart.passStyle, outcome: restart.outcome },
      ),
      activeSkill: null,
      focusId: restart.receiver.userPlayerId,
      pressId: null,
      loose: {
        source: "pass",
        side: restart.possession,
        ...(restartAerial ? { aerialDrop: restartAerial } : {}),
      },
      setPieceTargetsOverride,
      // AD13: a long goal kick or throw is read and attacked like any lofted ball.
      aerialChase: passBreak
        ? undefined
        : getLoftedDefenceChase({
            plan: restartAerialOut.defence,
            landing: restart.target,
            flightSeconds: restartAerialOut.flightSeconds ?? presentation.durationMs / 1000,
            receiverId: restartAerial ? restart.receiver.userPlayerId : null,
          }),
      ...(passBreak
        ? {
            ...getPassBreakFrame({
              passBreak,
              possession: restart.possession,
              passer: restart.taker,
              passOrigin: restartSpot,
              ballPath: restartPath,
              timing: restartBreakTiming,
            }),
            highlight: createHighlight(
              EMatchEvent.INTERCEPTION,
              `Tick ${nextTickValue}: ${passBreak.defender.shortName} ${passBreak.label}`,
              passBreak.defender.side,
              passBreak.defender.userPlayerId,
              restart.taker.userPlayerId,
              null,
              { outcome: passBreak.outcome },
            ),
          }
        : {}),
      durationMsOverride:
        restartBreakTiming?.durationMs ??
        (restart.isCornerCross ? CORNER_DELIVERY_FRAME_DURATION_MS : presentation.durationMs),
      positionState: previousPositionState,
    });

    return {
      snapshot,
      event: {
        event: passBreak ? EMatchEvent.INTERCEPTION : restart.event,
        minute,
        teamId: passBreak?.defender.teamId ?? restart.taker.teamId,
        actorPlayerId: passBreak?.defender.userPlayerId ?? restart.taker.userPlayerId,
        secondaryPlayerId: passBreak
          ? restart.taker.userPlayerId
          : restart.receiver.userPlayerId,
        payload: {
          label: snapshot.highlight.label,
          restart: true,
          restartEvent: restart.deadBallEvent,
          restartVariant: restart.variant,
          outcome: passBreak?.outcome ?? restart.outcome,
          passStyle: restart.passStyle,
          from: restartSpot,
          to: passBreak?.target ?? restart.target,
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
        { outcome: cornerDelivery.outcome },
      ),
      activeSkill: null,
      focusId: cornerDelivery.actor.userPlayerId,
      pressId: cornerDelivery.secondaryPlayerId,
      keeperAction: cornerDelivery.keeperAction,
      forceLooseBall: cornerDelivery.forceLooseBall,
      loose: cornerDelivery.loose,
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

  const keeperCollected =
    latestTick.highlight?.event === EMatchEvent.GOALKEEPER_SAVE ||
    latestTick.highlight?.outcome === "G4" ||
    latestTick.highlight?.outcome === "G5";
  if (keeperCollected && latestTick.ball.ownerPlayerId != null) {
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
          `Tick ${nextTickValue}: ${keeper.shortName} om bong va quan sat`,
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
        setPieceTargetsOverride: getKeeperHoldTargets({
          keeper,
          lineup: keeper.side === "home" ? homeLineup : awayLineup,
          opponents: keeper.side === "home" ? awayLineup : homeLineup,
          ball: { x: latestTick.ball.x, y: latestTick.ball.y },
          positionState: previousPositionState,
        }),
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
    positionState: previousPositionState,
  });
  if (outOfPlay) {
    const setupTargets = getOutOfPlaySetupTargets({
      event: outOfPlay.event,
      attacking: outOfPlay.restartSide === "home" ? homeLineup : awayLineup,
      defending: outOfPlay.restartSide === "home" ? awayLineup : homeLineup,
      possession: outOfPlay.restartSide,
      spot: outOfPlay.spot,
      takerId: outOfPlay.taker.userPlayerId,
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
      durationMsOverride: getRestartDurationMs(
        outOfPlay.event === EMatchEvent.CORNER_KICK
          ? "corner"
          : outOfPlay.event === EMatchEvent.THROW_IN
            ? "throw_in"
            : "goal_kick",
        setupTargets,
        previousPositionState,
        outOfPlay.taker.userPlayerId,
      ),
      setPieceTargetsOverride: setupTargets,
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
    nextTick: actionTick,
  });
  if (looseBallContest?.winner && looseBallContest.playsFirstTime) {
    // S4 / C2: a rebound in front of goal is hit or cleared without a first
    // touch. The decision code below runs as if he already had the ball.
    const firstTime = generateNextMatchTick({
      ...input,
      previousTicks: [
        ...previousTicks.slice(0, -1),
        {
          ...latestTick,
          possession: looseBallContest.winner.side,
          ball: {
            ...latestTick.ball,
            ...looseBallContest.ball,
            ownerPlayerId: looseBallContest.winner.userPlayerId,
            lastTouchSide: looseBallContest.winner.side,
            loose: null,
          },
          highlight: { ...latestTick.highlight, outcome: looseBallContest.outcome },
        },
      ],
    });
    // logic.md 25.21 AD4: say that the header came out of an aerial duel.
    const aerialNote = looseBallContest.label;
    if (firstTime && aerialNote) {
      const label = firstTime.snapshot.highlight.label.replace(
        /^(Tick \d+: )/,
        `$1${aerialNote}, `,
      );
      firstTime.snapshot.highlight.label = label;
      if (firstTime.event.payload && typeof firstTime.event.payload === "object") {
        (firstTime.event.payload as { label?: string }).label = label;
      }
    }
    return firstTime;
  }
  if (looseBallContest?.foul) {
    // AD6: a push or a hold in the duel: free kick (or penalty) for the other side.
    const { offender, fouled } = looseBallContest.foul;
    const spot = { x: clamp(looseBallContest.ball.x, 3, 97), y: clamp(looseBallContest.ball.y, 3, 97) };
    const snapshot = buildSnapshot({
      frameId,
      minute,
      second,
      tick: nextTickValue,
      matchStep: "play",
      phase: latestTick.phase === "second_half" ? "second_half" : "first_half",
      homeScore: Number(latestTick.homeScore ?? 0),
      awayScore: Number(latestTick.awayScore ?? 0),
      possession: fouled.side,
      homeLineup,
      awayLineup,
      ballOwner: fouled,
      ball: spot,
      ballPath: pathBetween({ x: latestTick.ball.x, y: latestTick.ball.y }, spot),
      highlight: createHighlight(
        EMatchEvent.FOUL,
        `Tick ${nextTickValue}: ${looseBallContest.label ?? `${offender.shortName} pham loi voi ${fouled.shortName}`}`,
        fouled.side,
        fouled.userPlayerId,
        offender.userPlayerId,
        null,
      ),
      activeSkill: null,
      focusId: fouled.userPlayerId,
      pressId: offender.userPlayerId,
      forceLooseBall: true,
      positionState: previousPositionState,
    });
    return {
      snapshot,
      event: {
        event: EMatchEvent.FOUL,
        minute,
        teamId: fouled.teamId,
        actorPlayerId: fouled.userPlayerId,
        secondaryPlayerId: offender.userPlayerId,
        payload: {
          label: snapshot.highlight.label,
          foulByPlayerId: offender.userPlayerId,
          fouledPlayerId: fouled.userPlayerId,
          freeKickSide: fouled.side,
          aerialDuel: true,
          from: { x: latestTick.ball.x, y: latestTick.ball.y },
          to: spot,
        },
      },
    };
  }
  if (looseBallContest) {
    const { winner, rival, loose } = looseBallContest;
    const from = { x: latestTick.ball.x, y: latestTick.ball.y };
    if (winner) {
      const isKeeper = normalizeRole(winner.role) === "GK";
      const isRecoveryByOpponent = winner.side !== (latestTick.possession ?? winner.side);
      const isIntendedReceiver =
        winner.userPlayerId === Number(latestTick.highlight?.secondaryPlayerId);
      const controlledEvent = isRecoveryByOpponent ? EMatchEvent.INTERCEPTION : EMatchEvent.DRIBBLE;
      const label = looseBallContest.label
        ? looseBallContest.label
        : isKeeper
        ? `${winner.shortName} lao ra om bong`
        : loose.source !== "pass"
          ? `${winner.shortName} gianh duoc bong bat ra`
          : winner.side !== loose.side
            ? `${winner.shortName} lao vao cuop bong`
            : isIntendedReceiver
              ? `${winner.shortName} nhan bong`
              : `${winner.shortName} toi bong truoc dong doi`;
      // A pass counts as completed when it is played; here only the cases that
      // turn out differently are corrected.
      const passCredit: PassCredit =
        loose.source === "pass" && loose.passPending && winner.side === loose.side
          ? { side: loose.side, attempted: 0, completed: 1 }
          : loose.source === "pass" && !loose.passPending && winner.side !== loose.side
            ? { side: loose.side, attempted: 0, completed: -1 }
            : { side: winner.side, attempted: 0, completed: 0 };
      // logic.md 25.23 BF5: he runs onto a lofted pass where it has run on to;
      // the ball is never pulled back to his feet.
      const landedPassStyle = latestTick.highlight?.passStyle;
      const isLoftedLanding =
        latestTick.highlight?.event === EMatchEvent.PASS &&
        landedPassStyle != null &&
        isLoftedPassStyle(landedPassStyle);
      const receiverPosition = getPlayerPosition(previousPositionState, winner);
      const receiverSpeed = getSprintMetersPerSecond(winner.raw.stats.speed);
      const ballHeading = getLooseBallHeading(latestTick);
      const loftedMeeting =
        ballHeading && (latestTick.ball.loose?.rollSpeed != null || isLoftedLanding) && !isKeeper
          ? getLoftedReceiveMeeting({
              passOrigin: { x: from.x - ballHeading.x, y: from.y - ballHeading.y },
              landing: from,
              receiver: receiverPosition,
              receiverSpeed,
              bounceSpeed: latestTick.ball.loose?.rollSpeed ?? 0,
            })
          : null;
      // logic.md 25.37 LB1–LB2: any other ball, rolling or still, he goes to; it
      // keeps its own direction and never comes back to him.
      const rollingMeeting = loftedMeeting
        ? null
        : getRollingReceiveMeeting({
            ball: from,
            heading: ballHeading,
            ballSpeed: getRollingBallSpeed(latestTick),
            receiver: receiverPosition,
            receiverSpeed,
          });
      // He takes it before it crosses a line (the contest gave it to him in play).
      const meetingPoint = loftedMeeting?.ball ?? rollingMeeting?.ball ?? null;
      const meetingBall = meetingPoint
        ? { x: clamp(meetingPoint.x, 4.6, 95.4), y: clamp(meetingPoint.y, 4.6, 95.4) }
        : null;
      // LB3: the first touch (25.25) starts where he meets the ball, and keeps
      // it in play (the lines are at 4.2 / 95.8).
      const touchOffset = looseBallContest.touchOffset;
      const receivedBall = meetingBall
        ? touchOffset
          ? {
              x: clamp(meetingBall.x + touchOffset.x, 4.6, 95.4),
              y: clamp(meetingBall.y + touchOffset.y, 4.6, 95.4),
            }
          : meetingBall
        : looseBallContest.ball;
      const touchMeters = meetingBall ? ballFlightMeters(meetingBall, receivedBall) : 0;
      const receiveMeeting = meetingBall
        ? {
            // He follows his touch, a step behind the ball; with no touch he stands at it.
            receiverAt:
              touchMeters > 0.05
                ? stepAlong(receivedBall, meetingBall, Math.min(0.55, touchMeters))
                : (loftedMeeting?.receiverAt ??
                  stepAlong(
                    meetingBall,
                    receiverPosition,
                    Math.min(0.55, ballFlightMeters(meetingBall, receiverPosition)),
                  )),
            durationMs:
              loftedMeeting?.durationMs ??
              clamp(
                Math.round(
                  ((rollingMeeting?.runSeconds ?? 0) + touchMeters / receiverSpeed) * 1000 + 50,
                ),
                400,
                1_000,
              ),
          }
        : null;
      // LB4: the ball reaches him first, then goes where he touches it.
      const meetShare = receiveMeeting
        ? clamp(
            ballFlightMeters(receiverPosition, meetingBall!) /
              receiverSpeed /
              Math.max(0.2, receiveMeeting.durationMs / 1000),
            0.15,
            0.9,
          )
        : 0;
      const receivedBallPath =
        receiveMeeting && meetingBall
          ? buildReboundPath({
              incoming: [from],
              contact: meetingBall,
              target: receivedBall,
              frames: FRAMES_PER_ACTION,
              contactShare: meetShare,
            })
          : pathBetween(from, receivedBall);
      const snapshot = buildSnapshot({
        frameId,
        minute,
        second,
        tick: nextTickValue,
        matchStep: "play",
        phase: latestTick.phase === "second_half" ? "second_half" : "first_half",
        homeScore: Number(latestTick.homeScore ?? 0),
        awayScore: Number(latestTick.awayScore ?? 0),
        possession: winner.side,
        homeLineup,
        awayLineup,
        ballOwner: winner,
        ball: receivedBall,
        ballPath: receivedBallPath,
        ...(receiveMeeting
          ? {
              durationMsOverride: receiveMeeting.durationMs,
              setPieceTargetsOverride: new Map<number, SetPiecePlayerTarget>([
                [
                  winner.userPlayerId,
                  {
                    target: receiveMeeting.receiverAt,
                    intent: "run",
                    aiState: isKeeper ? "KEEPER_CATCH" : "RECEIVE_PASS",
                    exact: true,
                  },
                ],
              ]),
            }
          : {}),
        highlight: createHighlight(
          controlledEvent,
          `Tick ${nextTickValue}: ${label}`,
          winner.side,
          winner.userPlayerId,
          rival?.userPlayerId ?? null,
          // logic.md 8.5 TT2.
          looseBallContest.skill ?? null,
          {
            ...(winner.side === loose.side && loose.source === "pass"
              ? {
                  passStyle: latestTick.highlight?.passStyle,
                  combination: latestTick.highlight?.combination ?? null,
                }
              : {}),
            outcome: isKeeper ? "G5" : looseBallContest.outcome,
          },
        ),
        activeSkill: null,
        focusId: winner.userPlayerId,
        pressId: rival?.userPlayerId ?? null,
        collectsLooseBall: !receiveMeeting,
        passCredit,
        positionState: previousPositionState,
      });

      return {
        snapshot,
        event: {
          event: controlledEvent,
          minute,
          teamId: winner.teamId,
          actorPlayerId: winner.userPlayerId,
          secondaryPlayerId: rival?.userPlayerId ?? null,
          payload: {
            label: snapshot.highlight.label,
            looseBallRecovery: true,
            outcome: snapshot.highlight.outcome,
            looseBallSource: loose.source,
            contestedByPlayerId: rival?.userPlayerId ?? null,
            from,
            to: looseBallContest.ball,
            recoveredPossession: winner.side,
          },
        },
      };
    }

    const nearest = rival ?? homeLineup[0];
    const looseLabel = looseBallContest.label
      ? looseBallContest.label
      : looseBallContest.outcome === "P10"
        ? `${nearest.shortName} khong che loi, bong bat ra`
        : looseBallContest.outcome === "B8"
          ? `${nearest.shortName} tranh chap, bong lai bat ra`
          : loose.source === "shot"
            ? `bong bat ra truoc khung thanh, ${nearest.shortName} lao vao`
            : loose.source === "clearance"
              ? `${nearest.shortName} duoi theo bong pha len`
              : `${nearest.shortName} lao vao bong khong chu`;
    const snapshot = buildSnapshot({
      frameId,
      minute,
      second,
      tick: nextTickValue,
      matchStep: "play",
      phase: latestTick.phase === "second_half" ? "second_half" : "first_half",
      homeScore: Number(latestTick.homeScore ?? 0),
      awayScore: Number(latestTick.awayScore ?? 0),
      possession: latestTick.possession ?? nearest.side,
      homeLineup,
      awayLineup,
      ballOwner: nearest,
      ball: looseBallContest.ball,
      ballPath: pathBetween(from, looseBallContest.ball),
      highlight: createHighlight(
        EMatchEvent.TACKLE,
        `Tick ${nextTickValue}: ${looseLabel}`,
        latestTick.possession ?? nearest.side,
        nearest.userPlayerId,
        null,
        // logic.md 8.5 TT2.
        looseBallContest.skill ?? null,
        { outcome: looseBallContest.outcome },
      ),
      activeSkill: null,
      focusId: nearest.userPlayerId,
      pressId: null,
      forceLooseBall: true,
      loose: looseBallContest.loose,
      lastTouchSide: looseBallContest.lastTouchSide,
      // AD16: a header away travels at a header's pace, and the pass was lost.
      passCredit: looseBallContest.passCredit,
      durationMsOverride: looseBallContest.durationMs ?? LOOSE_BALL_BALANCE.raceFrameDurationMs,
      positionState: previousPositionState,
    });

    return {
      snapshot,
      event: {
        event: EMatchEvent.TACKLE,
        minute,
        teamId: nearest.teamId,
        actorPlayerId: nearest.userPlayerId,
        secondaryPlayerId: null,
        payload: {
          label: snapshot.highlight.label,
          looseBallContest: true,
          outcome: looseBallContest.outcome,
          looseBallSource: looseBallContest.loose.source,
          sourceEvent: looseBallContest.sourceEvent,
          from,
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
  const isBallInHands =
    normalizeRole(actor.role) === "GK" && latestTick.highlight?.event === EMatchEvent.DRIBBLE
      ? [...homeLineup, ...awayLineup].some(
          (player) =>
            player.userPlayerId === actor.userPlayerId &&
            previousPositionState.players.get(player.userPlayerId)?.aiState === "KEEPER_HOLD",
        )
      : false;
  // Frames replayed by the first-time branch above keep the event of the ball
  // that reached him; a controlled reception is a DRIBBLE / INTERCEPTION frame.
  const isFirstTouch =
    (latestTick.highlight?.outcome === "B7" || latestTick.highlight?.outcome === "B8") &&
    latestTick.highlight.event !== EMatchEvent.DRIBBLE &&
    latestTick.highlight.event !== EMatchEvent.INTERCEPTION;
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
    previousPasserId: latestTick.ball.lastPasserId ?? null,
    previousConnectorId:
      previousPositionState.attackingIntents?.find(
        (intent) =>
          intent.midfieldDuty === "connector" &&
          attacking.some((player) => player.userPlayerId === intent.playerId),
      )?.playerId ?? null,
    previousPasserMove:
      previousPositionState.attackingIntents?.find(
        (intent) =>
          Boolean(intent.passAndMove) &&
          intent.playerId === latestTick.ball.lastPasserId &&
          intent.expiresAtTick >= actionTick &&
          attacking.some((player) => player.userPlayerId === intent.playerId),
      ) ?? null,
    previousPass: latestTick.ball.lastPass ?? null,
    isBallInHands,
    isFirstTouch,
    isSkillAssist:
      isFirstTouch &&
      latestTick.highlight?.skill === EPlayerSkill.EAGLE_EYE &&
      distanceToAttackingGoal(possession, latestTick.ball) <= EAGLE_EYE_BALANCE.maxGoalMeters,
  });
  const clearance = resolveClearanceAction({
    actor,
    decision: attackingDecision,
    isBallInHands,
    isFirstTouchAfterScramble: isFirstTouch && latestTick.highlight?.event !== EMatchEvent.PASS,
    ball: latestTick.ball,
    minute,
    lead:
      (Number(latestTick.homeScore ?? 0) - Number(latestTick.awayScore ?? 0)) *
      (possession === "home" ? 1 : -1),
    nextTick: actionTick,
  });
  if (clearance) {
    const from = { x: latestTick.ball.x, y: latestTick.ball.y };
    const presentation = getMatchPassPresentation({
      from,
      intendedTarget: clearance.target,
      style: "long",
      frames: FRAMES_PER_ACTION,
      curveSign: ((actionTick + actor.userPlayerId) % 2) * 2 - 1,
    });
    // logic.md 25.23 BF3 / BF6: it flies at its own speed and runs on after landing.
    const clearanceMeters = ballFlightMeters(from, clearance.target);
    const clearanceRollSpeed =
      clearance.speed *
      getClearanceBounceKeep(createDeterministicSkillRandom(actionTick * 53 + 3, actor.userPlayerId));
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
      ball: clearance.target,
      ballPath: presentation.trajectory,
      highlight: createHighlight(
        EMatchEvent.PASS,
        `Tick ${nextTickValue}: ${actor.shortName} ${clearance.label}`,
        possession,
        actor.userPlayerId,
        null,
        null,
        { outcome: clearance.code },
      ),
      activeSkill: null,
      focusId: actor.userPlayerId,
      pressId: preActionDefensivePlan.primaryPresserId,
      forceLooseBall: true,
      loose: { source: "clearance", side: possession, rollSpeed: clearanceRollSpeed },
      lastTouchSide: possession,
      passCredit: { side: possession, attempted: 0, completed: 0 },
      committedIds: [actor.userPlayerId],
      durationMsOverride: getKickedClearanceDurationMs(clearanceMeters, clearance.speed),
      attackingDecision,
      positionState: previousPositionState,
    });
    return {
      snapshot,
      event: {
        event: EMatchEvent.PASS,
        minute,
        teamId: actor.teamId,
        actorPlayerId: actor.userPlayerId,
        secondaryPlayerId: null,
        payload: {
          label: snapshot.highlight.label,
          clearance: true,
          outcome: clearance.code,
          result: clearance.result,
          from,
          to: clearance.target,
          attackingDecision: serializeAttackingDecision(attackingDecision),
        },
      },
    };
  }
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
    const blocker = shotAction.blocker;
    const nextOwner = shotAction.isGoal ? actor : (blocker?.player ?? keeper);
    const shotTargets =
      mergeAttackingTargets(
        attackingDecision.intentions,
        getCarrierActionTargets(attackingDecision, actor),
      ) ?? new Map<number, SetPiecePlayerTarget>();
    if (blocker) {
      // He lunges into the line of the shot.
      shotTargets.set(blocker.player.userPlayerId, {
        target: blocker.contact,
        intent: "press",
        aiState: "PRESS_BALL",
      });
    }
    consumeSkillCharge(actor, shotAction.skill);
    // logic.md 8.5 IG6: the keeper's Iron Grip is spent once he goes for it.
    consumeSkillCharge(keeper, shotAction.keeperSkill ?? null);
    const ironGripSave = Boolean(shotAction.keeperSkill) && !shotAction.isGoal;
    // logic.md 25.38 WF2 / WF3: say when he set it onto his strong foot, or had to use the other.
    // Said first, so it reads right whatever follows (miss, save, block).
    const footNote =
      shotAction.shotMetadata?.strikingFoot === "weak"
        ? "dung chan khong thuan, "
        : shotAction.shotMetadata?.footShift
          ? "chinh bong sang chan thuan, "
          : "";
    const shotLabel = shotAction.skillLabel
      ? `dung ${shotAction.skillLabel}`
      : `${footNote}${shotAction.label}`;
    const keeperSkillLabel = shotAction.keeperSkill
      ? ironGripSave
        ? `, ${keeper.shortName} dung ${getSkillLabel(shotAction.keeperSkill)} cuu thua`
        : `, ${getSkillLabel(shotAction.keeperSkill)} cua ${keeper.shortName} khong can noi`
      : "";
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
        `Tick ${nextTickValue}: ${actor.shortName} ${shotLabel}${keeperSkillLabel}`,
        possession,
        actor.userPlayerId,
        (blocker?.player ?? keeper).userPlayerId,
        ironGripSave ? shotAction.keeperSkill! : shotAction.skill,
        { outcome: shotAction.outcome },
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
      setPieceTargetsOverride: shotTargets,
      loose: { source: "shot", side: possession },
      committedIds: blocker ? [blocker.player.userPlayerId] : [],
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
          outcome: shotAction.outcome ?? null,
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
      // logic.md 25.22 TF2: tight on the passer, he may still just contain.
      optionalChallenge: true,
      defending,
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
        : // logic.md 8.2 LD1: Lightning also bursts past a close defender on a carry.
          attackingDecision.selected.kind === "carry_ball" &&
            dribbleDuel.canUseSkill &&
            getChargedSkill(actor, "dribble") === EPlayerSkill.LIGHTNING_DRIBBLE
          ? EPlayerSkill.LIGHTNING_DRIBBLE
          : null;
    // logic.md 8.2 SK3: every take-on or forced duel builds the dribble skills up.
    if (!dribbleSkill && (attackingDecision.selected.kind === "dribble" || forceChallenge)) {
      for (const skill of DRIBBLE_SKILLS) {
        addSkillCharge(actor, skill, SKILL_CHARGE_RULES.takeOnCharge);
      }
    }
    const takeOn = resolveTakeOnOutcome({
      actor,
      defender: dribbleDuel.defender,
      skill: dribbleSkill,
      duel: dribbleDuel,
      random: createDeterministicSkillRandom(actionTick + 3, actor.userPlayerId),
    });
    // logic.md 8.3 DS8: an easy duel (defender far, wrong-footed or getting
    // up) lets almost anyone through; the skill's own roll decides the rest.
    const skillDuel =
      dribbleSkill && dribbleDuel.defender
        ? getSkillDribbleDuelContext({
            actor,
            defender: dribbleDuel.defender,
            ball: latestTick.ball,
            positionState: previousPositionState,
          })
        : null;
    // P(success) = p + (1 − p) · ease (applySkillDribbleEase).
    const skillTakeOnSuccess = Boolean(
      dribbleSkill &&
        (takeOn.success ||
          createDeterministicSkillRandom(actionTick + 29, actor.userPlayerId)() <
            (skillDuel?.ease ?? 0)),
    );
    const magicEvadeRoll =
      ((actionTick * 13 +
        actor.userPlayerId * 5 +
        (tempoDecision.pressDefender?.userPlayerId ?? 0)) %
        100) /
      100;
    // DS6: the beaten defender cannot tackle in this frame; a second presser
    // may still try, more often against a weaker dribbler.
    const skillPresser = forceChallenge ? duelDefender : tempoDecision.pressDefender;
    const magicEvadesPressure = Boolean(
      dribbleSkill &&
        skillTakeOnSuccess &&
        (skillPresser == null ||
          skillPresser.userPlayerId === dribbleDuel.defender?.userPlayerId ||
          magicEvadeRoll <
            getSkillDribbleEvadeChance({
              skill: dribbleSkill as EPlayerSkill.DRIBBLE_MAGIC | EPlayerSkill.LIGHTNING_DRIBBLE,
              carrier: actor.raw.stats,
              presser: skillPresser.raw.stats,
            })),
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
    // logic.md 8.5 TT1: a charged tank closes the last metres in one stride.
    const presserTankReady =
      tempoDecision.pressDefender != null &&
      getChargedSkill(tempoDecision.pressDefender, "tackle") === EPlayerSkill.TANK_TACKLE;
    const presserChallenge = Boolean(
      !forceChallenge &&
        presserPosition &&
        distance(presserPosition, latestTick.ball) <=
          TAKE_ON_BALANCE.presserDuelDistanceUnits +
            (presserTankReady ? TANK_TACKLE_REACH_UNITS : 0),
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
            // TF2 / TF3: a take-on must be contested; a presser who is only
            // close may contain instead.
            optionalChallenge: !forceChallenge && presserChallenge,
            defending,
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
        // logic.md 25.35 DR5: a take-on that beats him ends behind him.
        takeOnTarget:
          attackingDecision.selected.kind === "dribble" && !dribbleSkill
            ? attackingDecision.selected.target
            : undefined,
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
        committedIds: [...tacklePlayerTargets.keys()],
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

    // DS1: the "skill past the man" frame only for a take-on that worked; a
    // failed one the defender could not reach is an ordinary carry (charge kept).
    const skill = skillTakeOnSuccess ? dribbleSkill : null;
    const skillDribble = skill
      ? buildSkillDribbleFrame({
          skill: skill as EPlayerSkill.DRIBBLE_MAGIC | EPlayerSkill.LIGHTNING_DRIBBLE,
          actor,
          defender: dribbleDuel.defender,
          possession,
          ball: latestTick.ball,
          aim: tempoDecision.ballTarget,
          positionState: previousPositionState,
          ease: skillDuel?.ease ?? 0,
          actionTick,
        })
      : null;
    const dribbleTarget = skillDribble?.move.end ?? tempoDecision.ballTarget;
    // logic.md 25.35 DR6: a take-on at a defender in range who cannot go in
    // this frame is settled by the dribble roll; won, he is gone past (DR5).
    const uncontestedTakeOnTargets =
      !dribbleSkill &&
      attackingDecision.selected.kind === "dribble" &&
      forceChallenge &&
      duelDefender &&
      takeOn.success
        ? getTacklePlayerTargets({
            defender: duelDefender,
            actor,
            ball: latestTick.ball,
            positionState: previousPositionState,
            resolution: { outcome: "beaten", style: "standing", target: dribbleTarget },
            takeOnTarget: attackingDecision.selected.target,
          })
        : null;
    const ballPath = skillDribble
      ? skillDribble.ballPath
      : buildDribbleBallPath({
          skill,
          from: { x: latestTick.ball.x, y: latestTick.ball.y },
          to: dribbleTarget,
          random: createDeterministicSkillRandom(actionTick, actor.userPlayerId),
        });
    const carryDurationMs = getMatchActionDurationMs({
      kind: "carry",
      distance: distance({ x: latestTick.ball.x, y: latestTick.ball.y }, dribbleTarget),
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
      ball: dribbleTarget,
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
        skillDribble?.targets ??
          uncontestedTakeOnTargets ??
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
          to: dribbleTarget,
          skill,
          skillLabel: skill ? getSkillLabel(skill) : null,
          dribbleChance: takeOn.chance,
          skillEase: skillDuel?.ease ?? null,
          skillCleanness: skillDribble?.cleanness ?? null,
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
    // logic.md 25.23 BF10–BF11: a lofted ball's time in the air.
    isKeeper: normalizeRole(actor.role) === "GK",
    flightScale: getPassFlightScale(actor, actionTick),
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
    // logic.md 8.5 AC5: the cross was played; its charge is spent.
    consumeSkillCharge(actor, passSkill === EPlayerSkill.ARC_CROSS ? passSkill : null);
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
    // logic.md 25.23 BF1: in at the pass's pace, off him at its own.
    const breakTiming = getPassBreakTiming({
      passBreak: defensiveAction,
      passOrigin,
      ballPath: intendedPassBallPath,
      passDurationMs: passPresentation.durationMs,
    });
    const breakFrame = getPassBreakFrame({
      passBreak: defensiveAction,
      possession,
      passer: actor,
      passOrigin,
      ballPath: intendedPassBallPath,
      timing: breakTiming,
    });
    // logic.md 8.5 AC5: an Arc Cross the defence still wins was played all the
    // same: the charge is spent and the label says so.
    consumeSkillCharge(actor, passSkill === EPlayerSkill.ARC_CROSS ? passSkill : null);
    const crossSkillNote =
      passSkill === EPlayerSkill.ARC_CROSS
        ? `${actor.shortName} dung ${passSkillLabel}, `
        : "";
    const snapshot = buildSnapshot({
      frameId,
      minute,
      second,
      tick: nextTickValue,
      matchStep: "play",
      phase,
      homeScore: Number(latestTick.homeScore ?? 0),
      awayScore: Number(latestTick.awayScore ?? 0),
      homeLineup,
      awayLineup,
      ...breakFrame,
      highlight: createHighlight(
        EMatchEvent.INTERCEPTION,
        `Tick ${nextTickValue}: ${crossSkillNote}${interceptor.shortName} ${defensiveAction.label}`,
        interceptor.side,
        interceptor.userPlayerId,
        actor.userPlayerId,
        // logic.md 8.2 IG7: the keeper's Iron Grip claim shows as his skill.
        defensiveAction.skill ?? null,
        { outcome: defensiveAction.outcome },
      ),
      activeSkill: null,
      durationMsOverride: breakTiming?.durationMs ?? passPresentation.durationMs,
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
          to: breakFrame.ball,
          contact: defensiveAction.contact,
          outcome: defensiveAction.outcome ?? (defensiveAction.isControlled ? "P3" : "P4"),
          recoveredPossession: breakFrame.possession,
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
  // P5 / P6: the pass itself is bad. P7: somebody else gets to it first.
  const passAccuracy = getPasserAccuracy(actor, passStyle);
  const deliveryRandom = createDeterministicSkillRandom(
    actionTick * 61 + 19,
    actor.userPlayerId * 13 + receiver.userPlayerId,
  );
  const presserGap = Math.min(
    99,
    ...defending.map((player) =>
      distance(getPlayerPosition(previousPositionState, player), passOrigin),
    ),
  );
  // logic.md 25.21 LP1 / LP2: a lofted ball already comes down where it was
  // sampled; P5 is for ground passes. Far off its aim it is nobody's ball yet.
  const loftedErrorMeters = passDecision.loftedErrorMeters ?? null;
  const loftedOffAim = loftedErrorMeters != null && loftedErrorMeters > LOFTED_OFF_AIM_METERS;
  const isMisplaced =
    loftedErrorMeters == null &&
    passSkill == null &&
    normalizeRole(actor.role) !== "GK" &&
    deliveryRandom() <
      getMisplacedPassChance({
        passerAccuracy: passAccuracy,
        pressure: clamp((6 - presserGap) / 6, 0, 1),
        passDistance: distance(passOrigin, ballTarget),
        passStyle,
      });
  // An accurate pass stays on the pitch; a lofted one may drift out.
  const accurateTarget =
    loftedErrorMeters != null
      ? { x: ballTarget.x, y: ballTarget.y }
      : { x: clamp(ballTarget.x, 5, 95), y: clamp(ballTarget.y, 5, 95) };
  const deliveredTarget = isMisplaced
    ? getMisplacedPassTarget({ from: passOrigin, to: accurateTarget, random: deliveryRandom })
    : accurateTarget;
  const passGoesOut = isOutOfPlayBall(deliveredTarget);
  const deliveryArrivals = rankArrivals(
    toRacePlayers([attacking], previousPositionState),
    deliveredTarget,
  );
  const earlierTeammate = passGoesOut
    ? null
    : findEarlierTeammate({
        arrivals: deliveryArrivals,
        receiverId: receiver.userPlayerId,
        passerId: actor.userPlayerId,
        side: possession,
        flightSeconds: getMatchMovementDeltaSeconds({
          durationMs: passPresentation.durationMs,
          isOpenPlay: true,
          baseTickSeconds: SIM_TICK_SECONDS,
        }),
        isEligible: (playerId) => {
          const teammate = attacking.find((player) => player.userPlayerId === playerId);
          return (
            teammate != null &&
            !evaluateOffside({
              receiver: teammate,
              receiverPosition: getPlayerPosition(previousPositionState, teammate),
              ball: latestTick.ball,
              defending,
              possession,
              previousPositionState,
            }).isOffside
          );
        },
      });
  const passReceiver =
    (earlierTeammate
      ? attacking.find((player) => player.userPlayerId === earlierTeammate.id)
      : null) ?? receiver;
  const deliveryOutcome: MatchOutcomeCode | undefined = passGoesOut
    ? "P6"
    : isMisplaced
      ? "P5"
      : earlierTeammate
        ? "P7"
        : undefined;
  // logic.md 25.21 AD16: the duel is played where the pass really comes down.
  const aerialDrop = deliveryOutcome ? null : (passDecision.aerialDrop ?? null);
  const aerialRival =
    aerialDrop?.goerId != null
      ? (defending.find((player) => player.userPlayerId === aerialDrop.goerId) ?? null)
      : null;
  const deliveryNote = passGoesOut
    ? ", bong di ra ngoai"
    : isMisplaced
      ? ", duong chuyen hong"
      : earlierTeammate
        ? `, ${passReceiver.shortName} o gan hon lao toi lay bong`
        : aerialRival
          ? `, ${aerialRival.shortName} len tranh chap`
          : loftedOffAim
            ? ", bong roi lech diem"
            : "";
  const passTargets = mergeAttackingTargets(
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
      : !passGoesOut && (passStyle === "cross" || passStyle === "cut_back")
        ? getDeliveryBoxRunTargets({
            attacking,
            possession,
            actor,
            receiver: passReceiver,
            origin: passOrigin,
            delivery: deliveredTarget,
            playersInBox: attackingDecision.situation.tactics.playersInBox,
            positionState: previousPositionState,
            seed: actionTick * 71 + 29,
          })
        : undefined,
    [passReceiver.userPlayerId],
  );
  const passLabel =
    combination?.kind === "triangle"
      ? combination.step === 1
        ? "phoi hop tam giac"
        : "chuyen cho nguoi thu ba"
      : getPassStyleLabel(
          passStyle,
          isBehindLastDefender(ballTarget, defending, possession, previousPositionState),
        );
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
    ballOwner: passReceiver,
    ball: deliveredTarget,
    ballPath: isMisplaced
      ? retargetMatchTrajectory(intendedPassBallPath, deliveredTarget)
      : intendedPassBallPath,
    highlight: createHighlight(
      EMatchEvent.PASS,
      `Tick ${nextTickValue}: ${actor.shortName} ${
        passSkill === EPlayerSkill.ARC_CROSS
          ? `dung ${passSkillLabel} tat bong bong cho`
          : passSkill
            ? `dung ${passSkillLabel} mo duong vuot tuyen cho`
            : `${passLabel} cho`
      } ${receiver.shortName}${deliveryNote}`,
      possession,
      actor.userPlayerId,
      passReceiver.userPlayerId,
      passSkill,
      {
        passStyle,
        combination: deliveryOutcome ? null : combination,
        outcome: deliveryOutcome,
      },
    ),
    activeSkill: passSkill,
    passTargetIntent: deliveryOutcome ? "lead" : passTargetIntent,
    loose: {
      source: "pass",
      side: possession,
      passPending: isMisplaced || loftedOffAim,
      ...(aerialDrop ? { aerialDrop } : {}),
      // logic.md 25.23 BF6: where it comes down it runs on, less off a good passer.
      ...(isLoftedPassStyle(passStyle)
        ? {
            rollSpeed: getLoftedLandingRollSpeed({
              from: { x: latestTick.ball.x, y: latestTick.ball.y },
              to: deliveredTarget,
              durationMs: passPresentation.durationMs,
              passer: actor,
              seed: actionTick,
            }),
          }
        : {}),
    },
    lastTouchSide: possession,
    passCredit:
      isMisplaced || loftedOffAim || passGoesOut
        ? { side: possession, attempted: 1, completed: 0 }
        : undefined,
    focusId: passReceiver.userPlayerId,
    pressId: aerialRival?.userPlayerId ?? pressDefender?.userPlayerId ?? null,
    setPieceTargetsOverride: passTargets,
    aerialChase: getLoftedDefenceChase({
      plan: passDecision.loftedDefence,
      landing: deliveredTarget,
      flightSeconds: passDecision.loftedFlightSeconds ?? passPresentation.durationMs / 1000,
      receiverId: aerialDrop ? passReceiver.userPlayerId : null,
    }),
    attackingDecision,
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
      secondaryPlayerId: passReceiver.userPlayerId,
      payload: {
        label: snapshot.highlight.label,
        from: { x: latestTick.ball.x, y: latestTick.ball.y },
        to: deliveredTarget,
        intendedTarget: ballTarget,
        intendedReceiverId: receiver.userPlayerId,
        outcome: deliveryOutcome ?? "P11",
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
      actor.raw.stats.lowPass + actor.raw.stats.vision * 0.35 + input.random() * 25 >=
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
      actor.raw.stats.finish +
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

/** logic.md 5.10 PB1: the style active at his slot (null = none). */
function getActiveStyleOf(
  player: Pick<MatchRenderPlayer, "playStyle" | "playStyleStrength"> | null | undefined,
): ActivePlayerStyle | null {
  return player?.playStyle
    ? { style: player.playStyle, strength: Number(player.playStyleStrength ?? 0.75) }
    : null;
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
        lowPass: 70,
        loftedPass: 70,
        vision: 70,
        finish: 70,
        heading: 70,
        jumping: 70,
        kickingPower: 70,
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
      feet: player.feet,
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

/**
 * G1–G3: the keeper holds the ball. His team opens the build-up shape, the
 * opponents leave the box and drop toward their own half.
 */
function getKeeperHoldTargets(input: {
  keeper: InternalLineupPlayer;
  lineup: InternalLineupPlayer[];
  opponents: InternalLineupPlayer[];
  ball: TrajectoryPoint;
  positionState: PositionState;
}): Map<number, SetPiecePlayerTarget> {
  const targets = new Map<number, SetPiecePlayerTarget>();
  const direction = attackDirection(input.keeper.side) as -1 | 1;
  const toStructurePlayer = (player: InternalLineupPlayer) => ({
    id: player.userPlayerId,
    role: player.role,
    position: getPlayerPosition(input.positionState, player),
    formationAnchor: { ...player.anchors },
  });
  evaluateAttackingStructure({
    side: input.keeper.side,
    ball: input.ball,
    carrierId: input.keeper.userPlayerId,
    carrierRole: input.keeper.role,
    players: input.lineup.map(toStructurePlayer),
    opponents: input.opponents.map(toStructurePlayer),
    pressure: 0,
    compactness: 0.5,
    directness: 0.4,
    isTransition: false,
    defensiveLine: input.keeper.defensiveTactics?.defensiveLine,
  }).assignments.forEach((assignment) => {
    const player = input.lineup.find((item) => item.userPlayerId === assignment.playerId);
    if (!player || normalizeRole(player.role) === "GK") return;
    const isCenterBack = normalizeRole(player.role) === "CB";
    targets.set(player.userPlayerId, {
      target: isCenterBack
        ? {
            x: clamp(50 + Math.sign(player.anchors.x - 50 || 1) * 17, 20, 80),
            y: input.ball.y + direction * 11,
          }
        : assignment.target,
      intent: "support",
      aiState: "MOVE_TO_SPACE",
    });
  });
  input.opponents.forEach((player) => {
    if (normalizeRole(player.role) === "GK") return;
    const position = getPlayerPosition(input.positionState, player);
    const depth = Math.abs(position.y - input.ball.y);
    if (depth > KEEPER_HOLD_RETREAT_DEPTH) return;
    targets.set(player.userPlayerId, {
      target: {
        x: lerp(position.x, player.anchors.x, 0.35),
        y: clamp(input.ball.y + direction * KEEPER_HOLD_RETREAT_DEPTH, 6, 94),
      },
      intent: "recover",
      aiState: "RECOVER_SHAPE",
    });
  });
  return targets;
}

/** 25.7: turns "get rid of it" into a kick (C1, C2, C3, C5, C6). */
function resolveClearanceAction(input: {
  actor: InternalLineupPlayer;
  decision: AttackingDecision;
  isBallInHands: boolean;
  isFirstTouchAfterScramble: boolean;
  ball: TrajectoryPoint;
  minute: number;
  lead: number;
  nextTick: number;
}): {
  code: ClearanceDecision["code"];
  label: string;
  target: TrajectoryPoint;
  result: string;
  /** logic.md 25.23 BF3: how fast it flies (m/s). */
  speed: number;
} | null {
  const { actor, decision } = input;
  if (input.isBallInHands || decision.selected.kind === "shoot") return null;
  // A real break is still played (L1).
  if (decision.selected.pass?.buildUpCodes?.includes("L1")) return null;
  const ownGoal = ownGoalY(actor.side) < 50 ? 4 : 96;
  const choice = evaluateClearance({
    ownDepth: Math.abs(input.ball.y - ownGoal),
    offCentre: Math.abs(input.ball.x - 50),
    closePressure: decision.situation.closePressure,
    bestOutlet: decision.bestOutlet,
    isFirstTouchAfterScramble: input.isFirstTouchAfterScramble,
    isKeeper: normalizeRole(actor.role) === "GK",
    prefersPossession:
      decision.situation.tactics.buildUpStyle === "short_passing" ||
      decision.situation.tactics.playStyle === "possession_game",
    minute: input.minute,
    lead: input.lead,
  });
  if (!choice) return null;
  const stats = actor.raw.stats;
  const quality = clamp(
    (stats.loftedPass * 0.3 +
      stats.kickingPower * 0.25 +
      stats.tackle * 0.3 +
      stats.balance * 0.15) /
      100,
    0,
    1,
  );
  const cleared = resolveClearanceTarget({
    from: input.ball,
    ownGoalY: ownGoal,
    kind: choice.kind,
    quality,
    pressure: decision.situation.closePressure,
    random: createDeterministicSkillRandom(input.nextTick * 43 + 5, actor.userPlayerId),
  });
  // BF3: how fast it flies follows the quality of the strike.
  const speed = getKickedClearanceSpeed(
    quality,
    createDeterministicSkillRandom(input.nextTick * 47 + 13, actor.userPlayerId),
  );
  const label =
    cleared.result === "C13"
      ? "pha bong qua vach ngang"
      : cleared.result === "C11"
        ? "pha bong ra bien"
        : cleared.result === "C12"
          ? "pha bong hong"
          : choice.code === "C2"
            ? "pha bong mot cham khoi vung nguy hiem"
            : "pha bong len phia tren";
  return { code: choice.code, label, target: cleared.target, result: cleared.result, speed };
}

/** logic.md 25.23 BF2: 0–1 strength in the air (heading, jumping). */
function getAerialQuality(player: InternalLineupPlayer) {
  const stats = player.raw.stats;
  return clamp(
    (Number(stats.heading ?? stats.finish) * 0.6 + Number(stats.jumping ?? stats.balance) * 0.4) /
      100,
    0,
    1,
  );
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
  previousPasserId?: number | null;
  previousConnectorId?: number | null;
  /** logic.md 26.10 PM6: the previous passer's run to a new angle. */
  previousPasserMove?: AttackingIntent | null;
  /** logic.md 26.10 PM3–PM4: the pass that reached the carrier. */
  previousPass?: { from: TrajectoryPoint; isReturn: boolean } | null;
  /** The keeper holds the ball: nobody can close him down (G1–G3). */
  isBallInHands?: boolean;
  /** He plays the ball without controlling it first (N40–N43). */
  isFirstTouch?: boolean;
  /** EE3: the ball came from an Eagle Eye pass. */
  isSkillAssist?: boolean;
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
      weakFoot: player.raw.feet?.weakFoot,
      // logic.md 5.10 PB5: the AI weighs passes to / by a player of a style.
      ...(player.playStyle
        ? { playStyle: player.playStyle, playStyleStrength: player.playStyleStrength }
        : {}),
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
          player.raw.stats.lowPass * 0.22,
        agility:
          player.raw.stats.acceleration * 0.42 +
          player.raw.stats.balance * 0.34 +
          player.raw.stats.dribbling * 0.24,
        confidence:
          (player.raw.stats.vision * 0.38 +
            player.raw.stats.balance * 0.27 +
            player.raw.stats.dribbling * 0.2 +
            player.raw.stats.finish * 0.15) *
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
          player.raw.stats.finish * 0.24,
        // logic.md 25.27 AA1: run timing and run quality come mostly from attackAwareness.
        attackAwareness: resolveAttackAwareness(player.raw.stats),
        anticipation:
          resolveAttackAwareness(player.raw.stats) * 0.6 +
          player.raw.stats.vision * 0.2 +
          player.raw.stats.acceleration * 0.12 +
          player.raw.stats.balance * 0.08 +
          getClampedPlayerAiTendency(player, "offBallRunBias", 1, 0.6, 2) * 5,
        offTheBall:
          resolveAttackAwareness(player.raw.stats) * 0.4 +
          player.raw.stats.acceleration * 0.24 +
          player.raw.stats.speed * 0.22 +
          player.raw.stats.vision * 0.14 +
          getClampedPlayerAiTendency(player, "offBallRunBias", 1, 0.6, 2) * 7,
        // logic.md 5.0: kicking power sets how far and how hard he can shoot.
        longShots:
          player.raw.stats.finish * 0.4 +
          player.raw.stats.kickingPower * 0.32 +
          player.raw.stats.loftedPass * 0.12 +
          player.raw.stats.balance * 0.16,
        shotPower:
          player.raw.stats.kickingPower * 0.7 +
          player.raw.stats.finish * 0.15 +
          player.raw.stats.balance * 0.15,
      },
      personality: {
        passBias: getClampedPlayerAiTendency(player, "passBias", 1, 0.45, 1.4),
        dribbleBias: getClampedPlayerAiTendency(player, "dribbleBias", 1, 0.65, 1.75),
        flair: getClampedPlayerAiTendency(player, "flairBias", 0, 0, 1),
        riskTaking: getClampedPlayerAiTendency(player, "riskTaking", 0.5, 0, 1),
        // logic.md 25.26 L1–L3: reach the carrier's own decision, not only the
        // fallback team tactics.
        shootBias: getClampedPlayerAiTendency(player, "shootBias", 1, 0.65, 1.8),
        comboBias: getClampedPlayerAiTendency(player, "comboBias", 1, 0.6, 1.8),
        assistBias: getClampedPlayerAiTendency(player, "assistBias", 1, 0.4, 1.4),
        // logic.md 8.5 TV5.
        cutInsideBias: getClampedPlayerAiTendency(player, "cutInsideBias", 1, 0.6, 2),
        crossBias: getClampedPlayerAiTendency(player, "crossBias", 1, 0.6, 2),
        // logic.md 8.5 TV6: he knows his curler is ready.
        crescentReady: getChargedSkill(player, "shoot") === EPlayerSkill.CRESCENT_SHOT,
        // logic.md 8.2 SK6: the AI knows which bar is full.
        shotSkillReady: getChargedSkill(player, "shoot") != null,
        readyShotSkill: getChargedSkill(player, "shoot"),
        dribbleSkillReady: getChargedSkill(player, "dribble") != null,
        arcCrossReady: getChargedSkill(player, "cross") === EPlayerSkill.ARC_CROSS,
        eagleEyeReady: getChargedSkill(player, "build_up") === EPlayerSkill.EAGLE_EYE,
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
  const tactics: AttackingTactics = {
    ...applyMatchAttackingFlow(baseTactics, flow),
    defensiveLine: input.actor.defensiveTactics?.defensiveLine ?? 0.5,
  };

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
      previousPasserId: input.previousPasserId ?? null,
      previousConnectorId: input.previousConnectorId ?? null,
      previousPasserMove: input.previousPasserMove ?? null,
      previousPass: input.previousPass ?? null,
      isBallInHands: input.isBallInHands ?? false,
      isFirstTouch: input.isFirstTouch ?? false,
      isSkillAssist: input.isSkillAssist ?? false,
      eagleEyeTarget: getEagleEyeTarget(input),
    },
    createDeterministicSkillRandom(input.nextTick + 79, input.actor.userPlayerId),
  );
}

function normalizeUtilityPassStyle(style: PassStyle | undefined): AttackingPassStyle | null {
  if (!style) return null;
  return style === "lob" ? "long" : style;
}

function inferPreferredFoot(player: InternalLineupPlayer): "left" | "right" {
  // logic.md 25.38: the stored strong foot first; the guess below is the fallback.
  const stored = player.raw.feet?.preferredFoot;
  if (stored === "left" || stored === "right") return stored;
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
    const defenseAwareness = resolveDefenseAwareness(player.raw.stats);
    const workRate = clamp(
      getClampedPlayerAiTendency(player, "defensiveWorkRate", 1, 0.45, 1.8) * 58,
      25,
      100,
    );
    // logic.md 5.10 PB3: only a player with a style carries the press weight.
    const stylePressScale = player.playStyle
      ? getPlayerStylePressScale(getActiveStyleOf(player))
      : null;
    return {
      id: player.userPlayerId,
      side: player.side,
      role: player.role,
      position,
      velocity,
      homePosition: player.anchors,
      stamina: player.stamina,
      ...(stylePressScale != null && stylePressScale !== 1 ? { stylePressScale } : {}),
      currentState: toDefensiveState(
        input.positionState.players.get(player.userPlayerId)?.aiState ?? null,
      ),
      // logic.md 25.27 DA1: reading the play comes from defenseAwareness.
      stats: {
        awareness: defenseAwareness * 0.7 + vision * 0.15 + workRate * 0.15,
        positioning:
          defenseAwareness * 0.5 + tackle * 0.2 + stamina * 0.12 + workRate * 0.18,
        marking: tackle * 0.42 + defenseAwareness * 0.3 + balance * 0.16 + workRate * 0.12,
        tackling: tackle,
        aggression:
          tackle * 0.48 +
          workRate * 0.32 +
          getClampedPlayerAiTendency(player, "riskTaking", 0.5, 0, 1) * 20,
        stamina,
        teamwork: vision * 0.34 + player.raw.stats.lowPass * 0.24 + stamina * 0.2 + workRate * 0.22,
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
        player.raw.stats.lowPass * 0.18,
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
      // logic.md 25.24 K12: the rest defence holds a line, like the live override.
      const holdsRestLine =
        intention.supportRole === "RestDefense" && intention.runType === "HOLD_POSITION";
      const state: PlayerAIState = holdsRestLine
        ? "HOLD_LINE"
        : intention.timingState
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
          openPlay: true,
          urgent: Boolean(intention.isUrgent),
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

/**
 * plan.md 2.6: once a cross or cut-back is played, the attackers chosen by the
 * players-in-box tactic sprint to box spots; offside was judged at the pass.
 */
function getDeliveryBoxRunTargets(input: {
  attacking: InternalLineupPlayer[];
  possession: Side;
  actor: InternalLineupPlayer;
  receiver: InternalLineupPlayer;
  origin: TrajectoryPoint;
  delivery: TrajectoryPoint;
  playersInBox: number | undefined;
  positionState: PositionState;
  seed: number;
}): Map<number, SetPiecePlayerTarget> {
  const runs = assignDeliveryBoxRuns({
    side: input.possession,
    delivery: input.delivery,
    origin: input.origin,
    players: input.attacking
      .filter((player) => normalizeRole(player.role) !== "GK")
      .map((player) => ({
        id: player.userPlayerId,
        role: player.role,
        position: getPlayerPosition(input.positionState, player),
      })),
    passerId: input.actor.userPlayerId,
    receiverId: input.receiver.userPlayerId,
    playersInBox: input.playersInBox,
    random: createDeterministicSkillRandom(input.seed, input.actor.userPlayerId),
  });
  return new Map(
    runs.map((run) => [
      run.playerId,
      {
        target: run.target,
        intent: "attack_space" as PlayerMoveIntent,
        aiState: (run.spot === 1 ? "BACK_POST_RUN" : "ATTACK_SPACE") as PlayerAIState,
        openPlay: true,
        urgent: true,
        afterRelease: true,
      },
    ]),
  );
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
    ? input.actor.raw.stats.loftedPass * 0.44 +
      input.actor.raw.stats.lowPass * 0.31 +
      input.actor.raw.stats.vision * 0.25
    : input.actor.raw.stats.lowPass * 0.58 +
      input.actor.raw.stats.vision * 0.27 +
      input.actor.raw.stats.loftedPass * 0.15;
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

  // EE2: when Eagle Eye sees a pass the forward can finish first time, it
  // replaces the pass the AI chose; EE4: otherwise it does not fire.
  const eagleEyePass =
    !input.forcedPassStyle && buildUpSkill === EPlayerSkill.EAGLE_EYE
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
    // logic.md 25.31 TB2: a ball over the top is played into space like a through ball.
    input.forcedSelection?.passStyle === "through" || input.forcedSelection?.passStyle === "lob"
      ? "through"
      : "lead";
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
          receiverPosition: applyRunMistiming({
            position:
              input.forcedSelection.runTiming?.predictedRunnerPosition ??
              projectReceiverPositionAtPass(
                forcedPrevious,
                forcedTargetIntent,
                input.forcedSelection.target,
              ),
            receiver: forcedBase.player,
            runState: input.forcedSelection.runTiming?.state ?? null,
            predictedOffsideRisk: input.forcedSelection.runTiming?.predictedOffsideRisk ?? 0,
            possession: input.possession,
            nextTick: input.nextTick,
          }),
          passStartTick: input.nextTick,
          ball: input.ball,
          defending: input.defending,
          possession: input.possession,
          previousPositionState: input.previousPositionState,
          passReleaseTimeSeconds: forcedPassReleaseTime,
          predictedBallPosition: forcedPredictedBallPosition,
        })
      : null;
  // The AI's chosen pass is played even when the receiver has strayed
  // offside: the referee then calls it (checkOffsideOnReceive). Swapping to an
  // onside teammate here meant no offside was ever given (plan.md Phase 7).
  const forcedSelected =
    forcedBase && input.forcedSelection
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
  const selected = eagleEyePass ??
    forcedSelected ??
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
  // logic.md 8.3 EE7: Eagle Eye always finds the best-placed forward (EE2);
  // the former EE6 upgrade of any chance pass is retired.
  const eagleEyeUpgradesChosenPass = false;
  const eagleEyeActive = Boolean(eagleEyePass) || eagleEyeUpgradesChosenPass;
  // logic.md 8.5 AC1–AC2: a charged Arc Cross whips a lofted ball in from the flank.
  const isLoftedSelection = !eagleEyeActive && isLoftedPassStyle(selected.passStyle);
  const arcCross =
    isLoftedSelection &&
    isArcCrossSpot({
      ballX: input.ball.x,
      goalMeters: distanceToAttackingGoal(input.possession, input.ball),
      targetGoalMeters: distanceToAttackingGoal(input.possession, selected.ballTarget),
    }) &&
    getChargedSkill(input.actor, "cross") === EPlayerSkill.ARC_CROSS;
  if (isLoftedSelection && !arcCross) {
    addSkillCharge(input.actor, EPlayerSkill.ARC_CROSS, ARC_CROSS_BALANCE.chargePerLoftedPass);
  }
  const activeSkill = eagleEyeActive
    ? EPlayerSkill.EAGLE_EYE
    : arcCross
      ? EPlayerSkill.ARC_CROSS
      : null;
  const estimatedCompletion = eagleEyeUpgradesChosenPass
    ? Math.max(0.95, Number(forcedSelected?.completionProbability ?? 0.95))
    : "completionProbability" in selected
      ? Number(selected.completionProbability)
      : eagleEyePass
        ? 0.98
        : 0.5;
  // logic.md 25.21 LP1: a lofted ball comes down around its aim, not on it.
  const loftedLanding =
    !eagleEyeActive && isLoftedPassStyle(selected.passStyle)
      ? sampleLoftedPassLanding({
          actor: input.actor,
          receiver: selected.player,
          defending: input.defending,
          previousPositionState: input.previousPositionState,
          ball: input.ball,
          target: selected.ballTarget,
          passStyle: selected.passStyle,
          nextTick: input.nextTick,
          // AC3: the skill keeps only part of the normal landing error.
          spreadShare: arcCross ? getArcCrossSpreadShare(input.actor.raw.stats.loftedPass) : 1,
        })
      : null;
  const ballTarget = loftedLanding?.point ?? selected.ballTarget;
  // logic.md 25.21: the attacker's side of an aerial duel comes back here.
  const aerialOut: AerialOut = {};
  const interception = eagleEyeActive
    ? null
    : resolveDebugPassInterception({
        actor: input.actor,
        receiver: selected.player,
        defending: input.defending,
        previousPositionState: input.previousPositionState,
        ball: input.ball,
        ballTarget,
        passStyle: selected.passStyle,
        nextTick: input.nextTick,
        aerialOut,
        // AC4: the whipped ball favours the attacker's run.
        aerialAttackBonus: arcCross ? ARC_CROSS_BALANCE.duelBonus : 0,
      });

  return {
    receiver: selected.player,
    ballTarget,
    loftedErrorMeters: loftedLanding?.errorMeters ?? null,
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
    interception,
    aerialDrop: aerialOut.drop ?? null,
    loftedDefence: aerialOut.defence ?? null,
    loftedFlightSeconds: aerialOut.flightSeconds ?? null,
  };
}

/** EE1: best first-time finishing spot for this forward, or null when none is good enough. */
function findEagleEyeFinishSpot(input: {
  receiver: InternalLineupPlayer;
  receiverPosition: TrajectoryPoint;
  offsideLineY: number;
  defending: InternalLineupPlayer[];
  previousPositionState: PositionState;
  possession: Side;
}): { point: TrajectoryPoint; expectedGoal: number } | null {
  const balance = EAGLE_EYE_BALANCE;
  const direction = attackDirection(input.possession);
  const goal = { x: 50, y: input.possession === "home" ? 4 : 96 };
  const position = input.receiverPosition;
  const keeper = input.defending.find((player) => normalizeRole(player.role) === "GK");
  const keeperPosition = keeper ? getPlayerPosition(input.previousPositionState, keeper) : null;
  const outfield = input.defending
    .filter((player) => normalizeRole(player.role) !== "GK")
    .map((player) => getPlayerPosition(input.previousPositionState, player));
  void input.offsideLineY;
  // To his feet or a step ahead of him: he must be first to the ball, and it
  // must not drop where the keeper comes out to claim it.
  const spots: TrajectoryPoint[] = [
    { x: position.x, y: position.y },
    { x: lerp(position.x, 50, 0.15), y: position.y + direction * balance.leadUnits },
    // EE8: into his run in behind.
    { x: lerp(position.x, 50, 0.25), y: position.y + direction * balance.runLeadUnits },
    { x: lerp(position.x, 50, 0.3), y: position.y + direction * balance.deepRunLeadUnits },
  ].map((spot) => ({ x: clamp(spot.x, 20, 80), y: clamp(spot.y, 6, 94) }));
  const finishing = clamp(
    (input.receiver.raw.stats.finish * 0.62 +
      input.receiver.raw.stats.balance * 0.22 +
      input.receiver.raw.stats.dribbling * 0.16) /
      100,
    0,
    1,
  );
  let best: { point: TrajectoryPoint; expectedGoal: number } | null = null;
  for (const spot of spots) {
    if (distance(position, spot) > balance.maxRunUnits) continue;
    const goalMeters = pitchDistanceMeters(spot, goal);
    if (goalMeters > balance.maxGoalMeters) continue;
    if (Math.abs(spot.y - goal.y) < balance.minGoalLineUnits) continue;
    if (
      keeperPosition &&
      distance(keeperPosition, spot) < distance(position, spot) + balance.keeperMarginUnits
    ) {
      continue;
    }
    // Nor where a defender is first to the ball.
    const nearest = Math.min(99, ...outfield.map((point) => distance(point, spot)));
    if (nearest < distance(position, spot) + balance.defenderMarginUnits) continue;
    const expectedGoal =
      estimateShotExpectedGoal({
        distanceToGoal: goalMeters,
        lateralMeters: Math.abs(spot.x - goal.x) * 0.68,
        depthMeters: Math.abs(spot.y - goal.y) * 1.05,
        sight: 1 - getDefenderCoverage({ shooter: spot, goal, defenders: outfield }),
        pressure: clamp((7 - nearest) / 7, 0, 1),
        finishing,
        keeperExposure: 0.5,
        footFit: 0.85,
        style: "first_time",
      }) * getOpenGoalFactor({ shooter: spot, keeper: keeperPosition, goal });
    if (expectedGoal >= balance.minFirstTimeXg && (!best || expectedGoal > best.expectedGoal)) {
      best = { point: spot, expectedGoal };
    }
  }
  return best;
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
      const role = toMatchRole(player.role);
      return role === "ST" || role === "W" || role === "AM";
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

      // EE1: the spot in front of goal where he can finish first time best.
      const target = findEagleEyeFinishSpot({
        receiver: player,
        receiverPosition: previous,
        offsideLineY: offside.lineY,
        defending: input.defending,
        previousPositionState: input.previousPositionState,
        possession: input.possession,
      });
      if (!target) return null;
      const lane = evaluatePassLane({
        from: input.ball,
        to: target.point,
        defending: input.defending,
        previousPositionState: input.previousPositionState,
      });
      // EE8: played at once, so he is judged where he stands now.
      const passReleaseTimeSeconds = EAGLE_EYE_BALANCE.releaseSeconds;
      const passerPosition =
        input.previousPositionState.players.get(input.actor.userPlayerId) ?? input.actor.anchors;
      const offsideSnapshot = captureOffsideSnapshot({
        passer: input.actor,
        receiver: player,
        receiverPosition: { x: previous.x, y: previous.y },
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
      // EE8: the skill sees the line: never a man offside when it is played.
      if (offsideSnapshot?.wasReceiverOffsideAtPass) return null;
      return {
        player,
        ballTarget: target.point,
        lane: {
          ...lane,
          score: clamp(lane.score + 0.34, 0, 1),
          distance: lane.distance + 5,
        },
        passStyle: "lob" as PassStyle,
        targetIntent: "through" as PassTargetIntent,
        offside,
        offsideSnapshot,
        score: target.expectedGoal,
      };
    })
    .filter((item): item is EagleEyePassCandidate => item !== null)
    .sort((left, right) => right.score - left.score);

  return candidates[0] ?? null;
}

/**
 * logic.md 8.3 EE7: with Eagle Eye charged, the forward the skill would find
 * (best first-time shot after the pass), for the carrier's decision.
 */
function getEagleEyeTarget(input: {
  actor: InternalLineupPlayer;
  attacking: InternalLineupPlayer[];
  defending: InternalLineupPlayer[];
  previousPositionState: PositionState;
  ball: TrajectoryPoint;
  possession: Side;
  nextTick: number;
}): { receiverId: number; expectedGoal: number } | null {
  if (getChargedSkill(input.actor, "build_up") !== EPlayerSkill.EAGLE_EYE) return null;
  const best = resolveEagleEyePassAction({
    lineup: input.attacking,
    defending: input.defending,
    actor: input.actor,
    previousPositionState: input.previousPositionState,
    ball: input.ball,
    nextTick: input.nextTick,
    possession: input.possession,
  });
  return best ? { receiverId: best.player.userPlayerId, expectedGoal: best.score } : null;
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

/** logic.md 25.31 TB4: the ball comes down beyond the deepest outfield defender. */
function isBehindLastDefender(
  target: TrajectoryPoint,
  defending: InternalLineupPlayer[],
  possession: Side,
  positionState: PositionState,
): boolean {
  const depthOf = (y: number) => (possession === "home" ? y - 4 : 96 - y);
  const deepest = Math.min(
    ...defending
      .filter((player) => player.role !== "GK")
      .map((player) => depthOf(getPlayerPosition(positionState, player).y)),
  );
  return Number.isFinite(deepest) && depthOf(target.y) < deepest - 0.5;
}

function getPassStyleLabel(style: PassStyle, behindLastDefender = true) {
  switch (style) {
    case "one_two":
      return "bat tuong";
    case "one_touch":
      return "chuyen mot cham";
    case "lob":
      // TB4: over the top into the space behind the line, or just a lofted ball.
      return behindLastDefender ? "choc khe bong qua dau hau ve" : "chuyen bong bong";
    case "long":
      return "chuyen dai";
    case "switch":
      return "phat bong doi canh";
    case "through":
      // TB4: "choc khe" only when it splits the line; in front of it, a ball into space.
      return behindLastDefender ? "choc khe" : "chuyen vao khoang trong";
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

/** An opponent who stops the pass: controlled (P3) or only touched (P2, P4, A3, A6). */
type PassBreak = {
  label: string;
  /** Where the ball ends up. */
  target: TrajectoryPoint;
  /** Where he met it; differs from `target` when the ball comes off him. */
  contact: TrajectoryPoint;
  defender: InternalLineupPlayer;
  isControlled: boolean;
  outcome?: MatchOutcomeCode;
  source: LooseBallState["source"];
  /** logic.md 8.2: a defender's skill used to stop it (Iron Grip claim). */
  skill?: EPlayerSkill | null;
};

/** The part of the snapshot that shows an opponent stopping a pass or a restart. */
function getPassBreakFrame(input: {
  passBreak: PassBreak;
  possession: Side;
  passer: InternalLineupPlayer;
  passOrigin: TrajectoryPoint;
  ballPath: TrajectoryPoint[];
  /** logic.md 25.23 BF1: when the ball meets him and how it runs on. */
  timing?: PassBreakTiming | null;
}) {
  const { passBreak } = input;
  const { defender, isControlled } = passBreak;
  const isKeeper = normalizeRole(defender.role) === "GK";
  const ball = { x: passBreak.target.x, y: passBreak.target.y };
  const rollSpeed = input.timing?.rollSpeed;
  return {
    // A touch does not win the ball: until somebody gets there it stays with
    // the side that was attacking (logic.md 25.4).
    possession: isControlled ? defender.side : input.possession,
    ballOwner: defender,
    ball,
    ballPath: isControlled
      ? retargetMatchTrajectory(input.ballPath, ball)
      : buildReboundPath({
          incoming: [input.passOrigin],
          contact: passBreak.contact,
          target: ball,
          frames: FRAMES_PER_ACTION,
          contactShare: input.timing?.contactShare ?? (passBreak.outcome === "P2" ? 0.25 : 0.6),
        }),
    focusId: defender.userPlayerId,
    pressId: input.passer.userPlayerId,
    forceLooseBall: !isControlled,
    loose: {
      source: passBreak.source,
      side: defender.side,
      ...(rollSpeed != null ? { rollSpeed } : {}),
    } as LooseBallState,
    lastTouchSide: defender.side,
    passCredit: { side: input.possession, attempted: 1, completed: 0 },
    collectsLooseBall: isControlled && !isKeeper,
    committedIds: [defender.userPlayerId],
    // logic.md 25.37 LB7: the web draws whoever meets the ball at the contact
    // when it comes; his engine position (and the race after it) is unchanged.
    setPieceTargetsOverride: isControlled
      ? undefined
      : new Map<number, SetPiecePlayerTarget>([
          [
            defender.userPlayerId,
            { target: passBreak.contact, intent: "press", aiState: "PRESS_BALL" },
          ],
        ]),
    keeperAction: isKeeper
      ? ({
          playerId: defender.userPlayerId,
          state: "KEEPER_CATCH",
          target: passBreak.contact,
          outcome: "catch",
          // LB5: a ball he holds is in his hands at the contact.
          exact: isControlled,
        } as KeeperReactionAction)
      : null,
  };
}

type PassBreakTiming = { durationMs: number; contactShare: number; rollSpeed?: number };

/**
 * logic.md 25.23 BF15: a frame whose ball is in the air as a lofted ball: a
 * lofted pass, cross or goal kick, a clearance (C1–C13), or a lofted ball met
 * in the air and coming off a player (A3, A4, A6, AD5, AD7).
 */
function isLoftedFlightHighlight(highlight: MatchSnapshot["highlight"]): boolean {
  const outcome = String(highlight.outcome ?? "");
  if (highlight.event === EMatchEvent.PASS) {
    const style = highlight.passStyle;
    return (style != null && isLoftedPassStyle(style)) || /^C\d/.test(outcome);
  }
  return highlight.event === EMatchEvent.INTERCEPTION && /^(A[346]|AD[57])$/.test(outcome);
}

/**
 * logic.md 25.23 BF11: how the passer's kick stretches or shortens a lofted
 * ball's time in the air. Seeded by the action tick so the pass frame and the
 * aerial duel (BF13) see the same flight.
 */
function getPassFlightScale(passer: InternalLineupPlayer, seed: number) {
  const stats = passer.raw.stats;
  return getKickFlightScale({
    kickingPower: Number(stats.kickingPower ?? stats.loftedPass ?? 60),
    loftedPass: Number(stats.loftedPass ?? 60),
    random: createDeterministicSkillRandom(seed * 67 + 31, passer.userPlayerId),
  });
}

/** BF10–BF13: seconds a lofted pass is in the air, as the pass frame shows it. */
function getLoftedPassFlightSeconds(input: {
  from: TrajectoryPoint;
  to: TrajectoryPoint;
  passStyle: PassStyle;
  passer: InternalLineupPlayer;
  seed: number;
}) {
  return (
    getMatchActionDurationMs({
      kind: "pass",
      distance: Math.hypot(input.to.x - input.from.x, input.to.y - input.from.y),
      style: input.passStyle,
      meters: ballFlightMeters(input.from, input.to),
      isKeeper: normalizeRole(input.passer.role) === "GK",
      flightScale: getPassFlightScale(input.passer, input.seed),
    }) / 1000
  );
}

/** logic.md 25.23 BF6: m/s a lofted pass still has after it bounces. */
function getLoftedLandingRollSpeed(input: {
  from: TrajectoryPoint;
  to: TrajectoryPoint;
  durationMs: number;
  passer: InternalLineupPlayer;
  seed: number;
}) {
  const meters = ballFlightMeters(input.from, input.to);
  const flightSpeed = Math.min(
    meters / Math.max(0.2, input.durationMs / 1000),
    getLoftedLandingSpeed(meters),
  );
  return (
    flightSpeed *
    getLoftedBounceKeep(
      Number(input.passer.raw.stats.loftedPass ?? 50),
      createDeterministicSkillRandom(input.seed * 61 + 29, input.passer.userPlayerId),
    )
  );
}

/**
 * logic.md 25.23 BF1–BF2: a ball that meets a player and comes off him flies
 * in at the pass's speed and out at its own: a headed clearance by the
 * header's strength in the air, a deflection with part of the incoming pace.
 */
function getPassBreakTiming(input: {
  passBreak: PassBreak;
  passOrigin: TrajectoryPoint;
  ballPath: TrajectoryPoint[];
  passDurationMs: number;
}): PassBreakTiming | null {
  const { passBreak } = input;
  if (passBreak.isControlled) return null;
  const passMeters = ballPathMeters([input.passOrigin, ...input.ballPath]);
  const incomingSpeed = passMeters / Math.max(0.2, input.passDurationMs / 1000);
  const random = createDeterministicSkillRandom(
    Math.round(passBreak.contact.x * 100) * 7 + Math.round(passBreak.contact.y * 100),
    passBreak.defender.userPlayerId,
  );
  const isHeadedClearance = passBreak.source === "clearance";
  const outgoingSpeed = Math.max(
    3,
    isHeadedClearance
      ? getHeaderClearanceSpeed(getAerialQuality(passBreak.defender), random)
      : getDeflectionSpeed(incomingSpeed, random),
  );
  const timing = getReboundFlightTiming({
    incomingMeters: ballFlightMeters(input.passOrigin, passBreak.contact),
    incomingSpeed,
    outgoingMeters: ballFlightMeters(passBreak.contact, passBreak.target),
    outgoingSpeed,
  });
  return {
    durationMs: clamp(timing.durationMs, 400, 3_000),
    contactShare: timing.contactShare,
    // BF6: a headed clearance lands and runs on; a deflection keeps the old roll.
    ...(isHeadedClearance ? { rollSpeed: outgoingSpeed * getClearanceBounceKeep(random) } : {}),
  };
}

function getPasserAccuracy(passer: InternalLineupPlayer, passStyle: PassStyle) {
  const stats = passer.raw.stats;
  return isLoftedPassStyle(passStyle)
    ? stats.loftedPass * 0.6 + stats.vision * 0.4
    : stats.lowPass * 0.6 + stats.vision * 0.4;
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
  /** logic.md 25.21: receives the attacker's side of an aerial duel (AD4, AD6). */
  aerialOut?: AerialOut;
  /** logic.md 8.5 AC4: logit added to the attacker's aerial-duel odds. */
  aerialAttackBonus?: number;
}): PassBreak | null {
  // Real positions and velocities, ball travel time vs defender reach; see
  // match-pass-interception.util.ts (plan.md 1.5).
  const passerAccuracy = getPasserAccuracy(input.actor, input.passStyle);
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
        jumping: player.raw.stats.jumping,
        heading: player.raw.stats.heading,
        balance: player.raw.stats.balance,
      };
    });
  const random = createDeterministicSkillRandom(
    input.nextTick * 31 + 7,
    input.actor.userPlayerId * 101 + input.receiver.userPlayerId,
  );
  const reboundRandom = createDeterministicSkillRandom(
    input.nextTick * 59 + 23,
    input.actor.userPlayerId * 7 + input.receiver.userPlayerId * 3,
  );
  const findDefender = (id: number) =>
    input.defending.find((player) => player.userPlayerId === id) ?? null;

  // P2: charged down at the passer's feet.
  const block = resolvePassBlock({
    from: input.ball,
    to: input.ballTarget,
    passStyle: input.passStyle,
    defenders,
    random: reboundRandom,
  });
  const blocker = block ? findDefender(block.defenderId) : null;
  if (block && blocker) {
    const rebound = resolveDeflectedPass({
      from: input.ball,
      contact: block.point,
      atPasser: true,
      random: reboundRandom,
    });
    return {
      label: `chan duong chuyen ngay chan ${input.actor.shortName}, bong bat ra`,
      target: rebound.target,
      contact: block.point,
      defender: blocker,
      isControlled: false,
      outcome: rebound.outcome,
      source: "touch",
    };
  }

  const receiverPosition = getPlayerPosition(input.previousPositionState, input.receiver);
  // logic.md 25.21: a lofted pass is settled by the aerial duel where it comes down.
  if (isLoftedPassStyle(input.passStyle)) {
    return resolveLoftedPassLanding({
      ...input,
      defenders,
      receiverPosition,
      random,
      reboundRandom,
    });
  }
  const result = resolvePassInterception({
    from: input.ball,
    to: input.ballTarget,
    receiverPosition,
    passStyle: input.passStyle,
    passerAccuracy,
    defenders,
    random,
  });
  const defender = result ? findDefender(result.defenderId) : null;
  if (!result || !defender) {
    return resolveKeeperPassIntervention({ ...input, receiverPosition, random: reboundRandom });
  }
  const contact = { x: clamp(result.point.x, 3, 97), y: clamp(result.point.y, 3, 97) };

  if (!result.isControlled) {
    const rebound = resolveDeflectedPass({
      from: input.ball,
      contact,
      atPasser: false,
      random: reboundRandom,
    });
    return {
      label: "cham duoc bong, bong vang ra",
      target: rebound.target,
      contact,
      defender,
      isControlled: false,
      outcome: rebound.outcome,
      source: "touch",
    };
  }

  return {
    label: result.kind === "reception" ? "doc truoc nguoi nhan" : "cat duong chuyen",
    target: contact,
    contact,
    defender,
    isControlled: true,
    source: "touch",
  };
}

/** logic.md 25.21 AD5 / AD7: where the ball goes when the defender wins the duel. */
export const AERIAL_LANDING_BALANCE = Object.freeze({
  /** A team-mate this close (pitch units) can be found with the header. */
  headerToMateRange: 20,
  headerToMateShare: 0.55,
  headerToMateError: 1.6,
  /** AD7: a knock-down drops this far from the duel. */
  knockDownMin: 2,
  knockDownSpread: 2,
  /** A player this close (pitch units, a stride and a jump) is at the ball when it drops. */
  winReach: 3,
  /** A push or a hold needs the two of them this close. */
  foulReach: 4,
});

/** LP2: only for the label and pass statistics; the race decides who gets it. */
const LOFTED_OFF_AIM_METERS = 5;
/** AD11: further than this short of a dropping ball, he cannot take it where it lands. */
const LOFTED_SHORT_OF_BALL_METERS = 1;

/** Metres a point lies beyond (+) or short of (−) the landing, along the ball's flight. */
function getAlongFlightMeters(tick: MatchSnapshot, point: TrajectoryPoint) {
  const landing = { x: tick.ball.x, y: tick.ball.y };
  const from = { x: Number(tick.ball.fromX ?? landing.x), y: Number(tick.ball.fromY ?? landing.y) };
  const dx = (landing.x - from.x) * 0.68;
  const dy = (landing.y - from.y) * 1.05;
  const length = Math.hypot(dx, dy);
  if (length < 0.5) return 0;
  return ((point.x - landing.x) * 0.68 * dx + (point.y - landing.y) * 1.05 * dy) / length;
}

/** logic.md 25.21 LP1: where the lofted pass really comes down. */
function sampleLoftedPassLanding(input: {
  actor: InternalLineupPlayer;
  receiver: InternalLineupPlayer;
  defending: InternalLineupPlayer[];
  previousPositionState: PositionState;
  ball: TrajectoryPoint;
  target: TrajectoryPoint;
  passStyle: PassStyle;
  nextTick: number;
  /** logic.md 8.5 AC3: share of the normal landing error kept. */
  spreadShare?: number;
}) {
  const passerState = input.previousPositionState.players.get(input.actor.userPlayerId);
  const presserGap = Math.min(
    99,
    ...input.defending.map((player) =>
      distance(getPlayerPosition(input.previousPositionState, player), input.ball),
    ),
  );
  return sampleLoftedLanding(
    {
      from: input.ball,
      to: input.target,
      passStyle: input.passStyle,
      loftedPass: input.actor.raw.stats.loftedPass,
      vision: input.actor.raw.stats.vision,
      pressure: clamp((6 - presserGap) / 6, 0, 1),
      // logic.md 25.38 WF4: how bad that is depends on his weak-foot level.
      weakFoot: scaleWeakFootPassShare(
        getWeakFootShare({
          from: input.ball,
          to: input.target,
          preferredFoot: inferPreferredFoot(input.actor),
          attackDirection: attackDirection(input.actor.side),
        }),
        input.actor.raw.feet?.weakFoot,
      ),
      passerSpeed: Math.hypot(Number(passerState?.vx ?? 0), Number(passerState?.vy ?? 0)),
      spreadShare: input.spreadShare,
    },
    createDeterministicSkillRandom(
      input.nextTick * 67 + 29,
      input.actor.userPlayerId * 17 + input.receiver.userPlayerId,
    ),
  );
}

/** AD7: the ball drops off the two heads. */
function getKnockDownSpot(at: TrajectoryPoint, random: () => number): TrajectoryPoint {
  const balance = AERIAL_LANDING_BALANCE;
  const angle = random() * Math.PI * 2;
  const reach = balance.knockDownMin + random() * balance.knockDownSpread;
  return {
    x: clamp(at.x + Math.cos(angle) * reach, 3, 97),
    y: clamp(at.y + Math.sin(angle) * reach, 3, 97),
  };
}

/**
 * logic.md 25.21 AD1–AD8: who wins a lofted pass where it comes down. The
 * defender's wins come back as pass breaks; the attacker's side (AD4) and
 * fouls (AD6) go out through `aerialOut` and are played in the receive frame.
 */
function resolveLoftedPassLanding(input: {
  actor: InternalLineupPlayer;
  receiver: InternalLineupPlayer;
  defending: InternalLineupPlayer[];
  previousPositionState: PositionState;
  ball: TrajectoryPoint;
  ballTarget: TrajectoryPoint;
  passStyle: PassStyle;
  nextTick: number;
  aerialOut?: AerialOut;
  /** logic.md 8.5 AC4. */
  aerialAttackBonus?: number;
  defenders: AerialDuelPlayer[];
  receiverPosition: TrajectoryPoint;
  random: () => number;
  reboundRandom: () => number;
}): PassBreak | null {
  const receiverState = input.previousPositionState.players.get(input.receiver.userPlayerId);
  const stats = input.receiver.raw.stats;
  const receiverDuel: AerialDuelPlayer = {
    id: input.receiver.userPlayerId,
    position: input.receiverPosition,
    velocity: { x: Number(receiverState?.vx ?? 0), y: Number(receiverState?.vy ?? 0) },
    speed: stats.speed,
    acceleration: stats.acceleration,
    heading: stats.heading,
    jumping: stats.jumping,
    balance: stats.balance,
    technique: stats.dribbling * 0.6 + stats.lowPass * 0.4,
  };
  // logic.md 25.23 BF13: the time in the air the pass frame shows.
  const flightSeconds = getLoftedPassFlightSeconds({
    from: input.ball,
    to: input.ballTarget,
    passStyle: input.passStyle,
    passer: input.actor,
    seed: input.nextTick,
  });
  // AD12–AD13: the defenders read the flight; the one best placed attacks it.
  const defencePlan = planLoftedBallDefence(
    {
      from: input.ball,
      landing: input.ballTarget,
      receiver: receiverDuel,
      defenders: input.defenders.map((item) => {
        const player = input.defending.find((other) => other.userPlayerId === item.id);
        return { ...item, awareness: player ? resolveDefenseAwareness(player.raw.stats) : 60 };
      }),
      attackDirection: attackDirection(input.actor.side),
      passStyle: input.passStyle,
      flightSeconds,
      receiverAwareness: resolveAttackAwareness(input.receiver.raw.stats),
    },
    createDeterministicSkillRandom(
      input.nextTick * 71 + 5,
      input.actor.userPlayerId * 13 + input.receiver.userPlayerId,
    ),
  );
  if (input.aerialOut) {
    input.aerialOut.defence = defencePlan;
    input.aerialOut.flightSeconds = flightSeconds;
  }
  // AD16: the duel itself is decided where the ball comes down, from where the
  // flight frame really leaves everybody (resolveAerialDropContest); here only
  // the keeper may come for it (AD8).
  const keeperClaim = resolveKeeperPassIntervention({ ...input, random: input.reboundRandom });
  if (input.aerialOut) {
    input.aerialOut.drop = keeperClaim
      ? null
      : { goerId: defencePlan.goerId, attackBonus: input.aerialAttackBonus ?? 0 };
  }
  return keeperClaim;
}

// logic.md 25.33 WG2: the keeper's numbers live in one place for the engine and the AI.
export { KEEPER_SWEEP_BALANCE };

/** P9 / G4 / G5: the keeper comes for a cross, a long ball or a through pass. */
function resolveKeeperPassIntervention(input: {
  actor: InternalLineupPlayer;
  receiver: InternalLineupPlayer;
  defending: InternalLineupPlayer[];
  previousPositionState: PositionState;
  ballTarget: TrajectoryPoint;
  ball: TrajectoryPoint;
  passStyle: PassStyle;
  receiverPosition: TrajectoryPoint;
  random: () => number;
}): PassBreak | null {
  const keeper = input.defending.find((player) => normalizeRole(player.role) === "GK");
  if (!keeper) return null;
  const ownGoalY = input.actor.side === "home" ? 4 : 96;
  const landing = input.ballTarget;
  const keeperPosition = getPlayerPosition(input.previousPositionState, keeper);
  const isLofted = isLoftedPassStyle(input.passStyle);
  if (isLofted) {
    const crowd = [...input.defending, input.receiver].filter(
      (player) =>
        player.userPlayerId !== keeper.userPlayerId &&
        distance(getPlayerPosition(input.previousPositionState, player), landing) <= 6,
    ).length;
    const claim = resolveKeeperAerialClaim({
      keeper,
      keeperPosition,
      landing,
      ownGoalY,
      crowd,
      random: input.random,
    });
    // logic.md 8.2 IG7: with Iron Grip charged he holds the ball he comes for.
    const ironGrip = claim != null && getChargedSkill(keeper, "save") === EPlayerSkill.IRON_GRIP;
    if (ironGrip) {
      consumeSkillCharge(keeper, EPlayerSkill.IRON_GRIP);
      return {
        label: `dung ${getSkillLabel(EPlayerSkill.IRON_GRIP)} bat gon bong bong`,
        target: landing,
        contact: landing,
        defender: keeper,
        isControlled: true,
        outcome: "G4",
        source: "clearance",
        skill: EPlayerSkill.IRON_GRIP,
      };
    }
    if (claim) {
      return {
        label: claim.caught ? "lao ra bat bong bong" : "dam bong ra xa",
        target: claim.target,
        contact: landing,
        defender: keeper,
        isControlled: claim.caught,
        outcome: claim.outcome,
        source: "clearance",
      };
    }
  }

  const balance = KEEPER_SWEEP_BALANCE;
  // logic.md 5.10 PB6 G5: an Offensive Goalkeeper sweeps further out, a
  // Defensive one less (the balance itself without a style).
  const sweep = getKeeperStyleSweep(balance, getActiveStyleOf(keeper), keeper.raw.stats.speed);
  const depth = Math.abs(landing.y - ownGoalY);
  if (depth > sweep.maxDepth || Math.abs(landing.x - 50) > sweep.halfWidth) return null;
  const racers = toRacePlayers([[keeper, input.receiver]], input.previousPositionState);
  const arrivals = rankArrivals(racers, landing);
  const keeperSeconds = arrivals.find((item) => item.player.id === keeper.userPlayerId)?.seconds;
  const receiverSeconds = arrivals.find(
    (item) => item.player.id === input.receiver.userPlayerId,
  )?.seconds;
  if (keeperSeconds == null || receiverSeconds == null) return null;
  if (keeperSeconds + balance.marginSeconds > receiverSeconds) return null;
  // logic.md 25.33 WG5: a high ball is decided where it comes down. A receiver
  // who is there before it drops makes it a contest (the A6 claim above and the
  // aerial duel, 25.21), not the keeper's sweep.
  if (
    isLofted &&
    receiverSeconds <=
      getLoftedFlightSeconds(
        ballFlightMeters(input.ball, landing),
        getLoftedFlightKind(input.passStyle, false),
      ) +
        balance.marginSeconds
  ) {
    return null;
  }
  if (input.random() >= sweep.chance) return null;
  if (depth <= balance.handsDepth) {
    // logic.md 8.2 IG7: a charged Iron Grip also shows when he beats the forward to it.
    const ironGrip = getChargedSkill(keeper, "save") === EPlayerSkill.IRON_GRIP;
    if (ironGrip) consumeSkillCharge(keeper, EPlayerSkill.IRON_GRIP);
    return {
      label: ironGrip
        ? `dung ${getSkillLabel(EPlayerSkill.IRON_GRIP)} lao ra om bong truoc tien dao`
        : "lao ra om bong truoc tien dao",
      target: landing,
      contact: landing,
      defender: keeper,
      isControlled: true,
      outcome: "G5",
      source: "touch",
      skill: ironGrip ? EPlayerSkill.IRON_GRIP : null,
    };
  }
  const clearance = resolveClearanceTarget({
    from: landing,
    ownGoalY,
    kind: "foot",
    quality: 0.6,
    pressure: 0.4,
    random: input.random,
  });
  return {
    label: "lao ra khoi vong cam pha bong",
    target: clearance.target,
    contact: landing,
    defender: keeper,
    isControlled: false,
    outcome: "C5",
    source: "clearance",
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

export const OFFSIDE_BALANCE = Object.freeze({
  /** Chance a runner near the line sets off early: base + predicted risk × riskWeight. */
  mistimeBase: 0.05,
  mistimeRiskWeight: 0.75,
  /** How far (pitch units) an early runner is ahead of where the AI expected. */
  mistimeMinUnits: 0.8,
  mistimeRangeUnits: 2.4,
});

/**
 * Runners do not time every run perfectly (plan.md Phase 7). A runner moving
 * on the line sometimes sets off early: the further the AI's predicted offside
 * risk, and the weaker his anticipation, the likelier. That is where offsides
 * come from; with perfect timing none were ever given.
 */
function applyRunMistiming(input: {
  position: TrajectoryPoint;
  receiver: InternalLineupPlayer;
  runState: string | null;
  predictedOffsideRisk: number;
  possession: Side;
  nextTick: number;
}): TrajectoryPoint {
  if (!input.runState || !["TriggerRun", "CurveRun", "PrepareRun"].includes(input.runState)) {
    return input.position;
  }
  const balance = OFFSIDE_BALANCE;
  // logic.md 25.27 AA1: reading when to go is mostly attackAwareness.
  const anticipation =
    (resolveAttackAwareness(input.receiver.raw.stats) * 0.6 +
      input.receiver.raw.stats.vision * 0.2 +
      input.receiver.raw.stats.balance * 0.1 +
      input.receiver.raw.stats.acceleration * 0.1) /
    100;
  const chance = clamp(
    (balance.mistimeBase + input.predictedOffsideRisk * balance.mistimeRiskWeight) *
      (1.35 - anticipation * 0.6),
    0,
    0.6,
  );
  const random = createDeterministicSkillRandom(
    input.nextTick * 13 + 3,
    input.receiver.userPlayerId * 7 + 11,
  );
  if (random() >= chance) return input.position;
  const early = balance.mistimeMinUnits + random() * balance.mistimeRangeUnits;
  return {
    x: input.position.x,
    y: clamp(input.position.y + attackDirection(input.possession) * early, 3, 97),
  };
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
  /**
   * logic.md 25.22 TF2: the challenge comes only from being close (presser on
   * the carrier or the passer); the defender may contain instead of going in.
   */
  optionalChallenge?: boolean;
  /** TF1: the defending team, to count who is still between ball and goal. */
  defending?: InternalLineupPlayer[];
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
      defenseAwareness: getTackleDefenseAwareness(input.defender),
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
    styleRoll: random(),
    angleRoll: random(),
    forceChallenge: input.forceChallenge,
    optionalChallenge: input.optionalChallenge,
    counterThreat: getCounterThreat({
      defender: input.defender,
      defending: input.defending,
      ball: input.ball,
      positionState: input.previousPositionState,
    }),
    roleCommitShare: getTackleCommitShare(input.defender.role),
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

/**
 * logic.md 25.22 TF9: the defender's reading of the play (0–100): the stored
 * defenseAwareness, else the one fallback of logic.md 5.0 / 25.27.
 */
function getTackleDefenseAwareness(player: InternalLineupPlayer): number {
  return resolveDefenseAwareness(player.raw.stats);
}

/**
 * logic.md 25.22 TF1: how open the way to goal is behind this challenge: the
 * outfield defenders (not the keeper, not the tackler) still between the ball
 * and their own goal.
 */
function getCounterThreat(input: {
  defender: InternalLineupPlayer;
  defending?: InternalLineupPlayer[];
  ball: TrajectoryPoint;
  positionState: PositionState;
}): number {
  if (!input.defending?.length) return 0;
  const ownGoalY = input.defender.side === "home" ? 96 : 4;
  const ballDepth = Math.abs(input.ball.y - ownGoalY);
  const goalSide = input.defending.filter((player) => {
    if (player.userPlayerId === input.defender.userPlayerId || toMatchRole(player.role) === "GK") {
      return false;
    }
    const position = getPlayerPosition(input.positionState, player);
    return Math.abs(position.y - ownGoalY) < ballDepth - 0.5;
  }).length;
  const table = TACKLE_BALANCE.counterThreatByGoalSide;
  return table[Math.min(goalSide, table.length - 1)] ?? 0;
}

/** logic.md 25.35 DR5: the furthest a beaten take-on carries the dribbler in its frame (units). */
const TAKE_ON_PAST_RUN_UNITS = 6;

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
  /** logic.md 25.35 DR5: where a beaten take-on carries him (behind the defender). */
  takeOnTarget?: TrajectoryPoint;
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
        ? input.takeOnTarget
          ? moveToward(actorPosition, input.takeOnTarget, TAKE_ON_PAST_RUN_UNITS)
          : moveToward(actorPosition, input.resolution.target, 4.2)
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
    foul: `${resolution.tactical ? "keo nguoi pham loi chien thuat" : `${styleLabel} pham loi`}${
      resolution.card ? `, nhan the ${resolution.card}` : ""
    }`,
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
  /** logic.md 8.5 IG6: the keeper used Iron Grip on this shot. */
  keeperSkill?: EPlayerSkill | null;
  shotMetadata: ShotMetadata;
  keeperAction: KeeperReactionAction | null;
  forceAttachBall?: boolean;
  forceLooseBall?: boolean;
  durationMsOverride?: number;
  outcome?: MatchOutcomeCode;
  /** The defender in the way and where he met the ball. */
  blocker?: { player: InternalLineupPlayer; contact: TrajectoryPoint };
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
  // logic.md 8.3 KS1: a charged shooting skill is kept for a shot worth it.
  const defenderCoverage = getDefenderCoverage({
    shooter: input.ball,
    goal: { x: 50, y: goalY },
    defenders: input.defending
      .filter((player) => normalizeRole(player.role) !== "GK")
      .map((player) => getPlayerPosition(input.previousPositionState, player)),
  });
  const chargedShotSkill = getChargedSkill(input.shooter, "shoot");
  // logic.md 8.5 TV1: the curler is played from the inside channel or the flank.
  const isCrescentCharged = chargedShotSkill === EPlayerSkill.CRESCENT_SHOT;
  const crescentSpotOk =
    !isCrescentCharged ||
    isCrescentShotSpot({ ballX: input.ball.x, goalMeters: distanceToGoal });
  const skill =
    chargedShotSkill &&
    crescentSpotOk &&
    distanceToGoal <= SHOT_SKILL_BALANCE.maxMeters &&
    // TV1: the curler bends round bodies, so it tolerates a tighter angle and more cover.
    angleScore >=
      (isCrescentCharged ? CRESCENT_SHOT_BALANCE.minAngleScore : SHOT_SKILL_BALANCE.minAngleScore) &&
    defenderCoverage <=
      (isCrescentCharged ? CRESCENT_SHOT_BALANCE.maxCoverage : SHOT_SKILL_BALANCE.maxCoverage) &&
    // logic.md 8.2 SK9: only on a shot good enough; otherwise a plain shot and the bar is kept.
    isSkillShotWorthIt({
      skill: chargedShotSkill,
      expectedGoal: input.forcedExpectedGoal ?? 0,
      distanceToGoal,
      coverage: defenderCoverage,
    })
      ? chargedShotSkill
      : null;
  const hasThunderShot = skill === EPlayerSkill.SHOOT_THUNDER;
  const hasKaiserShot = skill === EPlayerSkill.KAISER_SHOT;
  const hasPowerShotSkill = hasThunderShot || hasKaiserShot;
  const hasCrescentShot = skill === EPlayerSkill.CRESCENT_SHOT;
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
  const technicalRangeAdjustment = clamp((input.shooter.raw.stats.finish - 72) / 14, -2, 2);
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
  // TV3: the curler always goes for the far corner.
  const plannedShotType: ShotType = hasCrescentShot
    ? "FAR_POST_SHOT"
    : input.forcedShotStyle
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
          chipExposure: getKeeperStyleChipExposure(getActiveStyleOf(keeper)),
        });
  // logic.md 5.10 PB6 15: an Offensive Goalkeeper caught off his line invites
  // the chip (no draw without that style).
  const chipExposure = keeper.playStyle ? getKeeperStyleChipExposure(getActiveStyleOf(keeper)) : 1;
  const shotType: ShotType =
    chipExposure > 1 &&
    input.forcedShotStyle &&
    !hasCrescentShot &&
    !hasThunderShot &&
    !hasKaiserShot &&
    (plannedShotType === "PLACED_SHOT" ||
      plannedShotType === "LOW_DRIVEN_SHOT" ||
      plannedShotType === "FIRST_TIME_SHOT") &&
    Math.abs(keeperPosition.y - (input.possession === "home" ? 4 : 96)) > 12 &&
    distanceToGoal <= 22 &&
    skillRandom() < chipExposure - 1
      ? "CHIP_SHOT"
      : plannedShotType;
  // logic.md 25.38 WF1–WF3: which foot strikes it. Headers and skill shots
  // (the skill's own strike, always on the strong foot) are left out.
  const strike =
    shotType === "HEADER_SHOT" || skill != null
      ? null
      : resolveShotFoot({
          weakFoot: input.shooter.raw.feet?.weakFoot,
          pressure: effectivePressure.score,
          firstTime: shotType === "FIRST_TIME_SHOT",
          towardWeak: getTowardWeakSide({
            from: input.ball,
            to: { x: 50, y: goalY },
            preferredFoot: inferPreferredFoot(input.shooter),
            attackDirection: attackDirectionValue,
          }),
          dribbling: input.shooter.raw.stats.dribbling,
          composure: (input.shooter.raw.stats.finish + input.shooter.raw.stats.balance) / 2,
          random: createDeterministicSkillRandom(
            input.nextTick * 61 + 13,
            input.shooter.userPlayerId * 5 + 3,
          ),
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
    errorScale:
      (hasPowerShotSkill
        ? SHOT_SKILL_BALANCE.errorShare
        : hasCrescentShot
          ? CRESCENT_SHOT_BALANCE.errorShare
          : 1) * (strike?.errorScale ?? 1),
    // logic.md 8.5 TV4: the banana bends back inside the far post.
    aimInsetUnits: hasCrescentShot ? CRESCENT_SHOT_BALANCE.aimInsetUnits : 0,
    speedScale: strike?.powerScale ?? 1,
  });
  if (strike) {
    targetSelection.metadata.strikingFoot = strike.foot;
    targetSelection.metadata.footShift = strike.shifted;
  }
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
    longShots:
      input.shooter.raw.stats.finish * 0.5 +
      input.shooter.raw.stats.kickingPower * 0.35 +
      input.shooter.raw.stats.loftedPass * 0.15,
    hasPowerShotSkill,
  });
  // A defender in the lane blocks the shot with a probability that grows the
  // tighter he stands to it, not every time (plan.md Phase 7). The goal
  // chance below is divided by the chance of getting past him, so blockers
  // are not counted twice (xG already accounts for them).
  // logic.md 25.17 D9–D12: defenders cover part of the goal, height included;
  // the shot is aimed at the rest. KS2: a skill shot goes through bodies.
  const blockChance = clamp(
    defenderCoverage *
      SHOT_CONVERSION_BALANCE.blockPerCoverage *
      (hasThunderShot
        ? SHOT_SKILL_BALANCE.thunderBlockShare
        : hasKaiserShot
          ? SHOT_SKILL_BALANCE.kaiserBlockShare
          : 1),
    0,
    SHOT_CONVERSION_BALANCE.maxBlockChance,
  );
  const blockRoll = createDeterministicSkillRandom(
    input.nextTick * 29 + 13,
    input.shooter.userPlayerId * 5 + 3,
  )();
  const isBlocked = blockChance > 0 && blockRoll < blockChance;
  // Q1: the AI chose the shot, the role range is only a comfort range for it.
  const shouldShoot = input.forcedShotStyle
    ? distanceToGoal <= Math.max(sharedShotRange, ATTACKING_AI_BALANCE.shotMaximumDistance) + 3
    : distanceToGoal <= maxShotDistance &&
      positionAllowsShot &&
      !openPathToBetterShot &&
      (!blockedLane || hasThunderShot) &&
      (!betterPassAvailable ||
        emergencyShot ||
        shotQuality >= betterChance.score + 0.08 - clamp((shootBias - 1) * 0.08, 0, 0.1));

  const blockedInRange =
    Boolean(input.forcedShotStyle) &&
    distanceToGoal <= Math.max(sharedShotRange, ATTACKING_AI_BALANCE.shotMaximumDistance) + 3 &&
    isBlocked;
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
    const aim = targetSelection.metadata.finalTargetAfterError;
    const contact = blocker
      ? closestPointOnSegment(
          getPlayerPosition(input.previousPositionState, blocker),
          input.ball,
          aim,
        )
      : moveToward(input.ball, aim, 4);
    // S11–S13 (logic.md 25.3): back into play, behind for a corner, or held.
    const rebound = resolveBlockedShot({ blocker: contact, goalY, random: skillRandom });
    const isHeld = rebound.outcome === "S13" && blocker != null;
    return {
      event: EMatchEvent.BLOCK,
      outcome: rebound.outcome,
      label: `${blocker ? `bi ${blocker.shortName} chan` : "bi chan"}${
        isHeld ? " gon" : rebound.outcome === "S12" ? " ra ngoai duong bien ngang" : ", bong bat ra"
      }`,
      target: rebound.target,
      ballPath: buildReboundPath({
        incoming: [input.ball],
        contact,
        target: rebound.target,
        frames: FRAMES_PER_ACTION,
        contactShare: 0.55,
      }),
      blocker: blocker ? { player: blocker, contact } : undefined,
      forceAttachBall: isHeld,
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
      forceLooseBall: !isHeld,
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
  addSkillCharge(
    input.shooter,
    EPlayerSkill.CRESCENT_SHOT,
    Math.round(22 * shootSkillChargeMultiplier),
  );

  const shooterQuality =
    input.shooter.raw.stats.finish * 0.5 +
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
  // D13: a shot that gets past the defenders goes into the open part of the
  // goal; it is not marked down again for them.
  const blockedPenalty = 0;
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
  // logic.md 25.15: the keeper who has closed the angle saves more, one caught
  // out of position less. The AI weighs shots with the same factor.
  // Softened (^0.6): the keeper's quality and the save difficulty below already
  // count part of what the angle measures.
  // KS3: the keeper reads a skill shot much less well.
  const openGoalFactor = Math.pow(
    getOpenGoalFactor({ shooter: input.ball, keeper: keeperPosition, goal: goalCenter }),
    hasThunderShot
      ? SHOT_SKILL_BALANCE.thunderOpenGoalExponent
      : hasKaiserShot
        ? SHOT_SKILL_BALANCE.kaiserOpenGoalExponent
        : hasCrescentShot
          ? CRESCENT_SHOT_BALANCE.openGoalExponent
          : SHOT_CONVERSION_BALANCE.openGoalExponent,
  );
  const goalChance = clamp(
    openGoalFactor *
      (targetSelection.metadata.expectedGoalValue +
        shotQuality * 0.18 +
      qualityEdge +
      unmarkedGoalBonus +
      skillGoalBonus -
      pressureGoalPenalty -
      composurePenalty * (hasPowerShotSkill ? 0.24 : 0.42) -
      longShotPenalty * (hasPowerShotSkill ? 0.5 : 0.9) -
      blockedPenalty * (hasThunderShot ? 0.72 : hasKaiserShot ? 0.65 : 1.12)),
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
          // Divide by this shot's own on-target probability (angle, distance,
          // pressure) so that, over many shots, P(goal) matches xG.
          (input.forcedExpectedGoal /
            (Math.max(
              SHOT_CONVERSION_BALANCE.minOnTargetShare,
              targetSelection.metadata.onTargetProbability ??
                SHOT_CONVERSION_BALANCE.expectedOnTargetShare,
            ) *
              Math.max(0.25, 1 - blockChance))) *
            // C5: the shooter's weights add up to less than the keeper's, so
            // rescale before comparing, or equal players lose ~20 points.
            clamp(
              1 +
                (shooterQuality / SHOT_CONVERSION_BALANCE.shooterQualityWeight - keeperQuality) /
                  SHOT_CONVERSION_BALANCE.qualityScale,
              0.75,
              1.3,
            ) +
            // KS5 / SK8: the AI's xG knows nothing of the skill: a skill shot beats
            // the keeper far more often than the plain shot it was rated as, less so from far.
            getSkillShotRangeShare(distanceToGoal, skill) *
              (skillGoalBonus * SHOT_CONVERSION_BALANCE.skillBonusShare +
                (hasThunderShot
                  ? SHOT_SKILL_BALANCE.thunderGoalBonus
                  : hasKaiserShot
                    ? SHOT_SKILL_BALANCE.kaiserGoalBonus
                    : hasCrescentShot
                      ? CRESCENT_SHOT_BALANCE.goalBonus
                      : 0)),
          0.02,
          hasThunderShot ? SHOT_SKILL_BALANCE.thunderMaxGoalChance : SHOT_CONVERSION_BALANCE.maxGoalChance,
        )
      : goalChance;
  // logic.md 5.10 PB6 15: a Defensive Goalkeeper's close-range reflexes (none without the style).
  const effectiveGoalChance = targetSelection.metadata.isOnTarget
    ? keeper.playStyle
      ? applyKeeperStyleCloseSave({
          goalChance: anchoredGoalChance,
          active: getActiveStyleOf(keeper),
          distanceMeters: distanceToGoal,
          reflex: keeper.raw.stats.gkReflex,
        })
      : anchoredGoalChance
    : 0;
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
  // logic.md 8.5 IG2–IG5: a charged keeper goes for a dangerous shot on target;
  // a shot that would have gone in is stopped with a stat-based chance.
  const ironGrip =
    targetSelection.metadata.isOnTarget &&
    (effectiveGoalChance >= IRON_GRIP_BALANCE.minGoalChance ||
      distanceToGoal <= IRON_GRIP_BALANCE.maxMeters) &&
    getChargedSkill(keeper, "save") === EPlayerSkill.IRON_GRIP;
  const ironGripSaves =
    ironGrip &&
    createDeterministicSkillRandom(input.nextTick * 71 + 13, keeper.userPlayerId)() <
      getIronGripRescueChance({ keeperQuality, shotSkill: skill });
  const isGoal = (goalRoll < effectiveGoalChance || keeperFrozenByKaiser) && !ironGripSaves;
  // IG1: every shot on target he faces builds the skill up.
  if (targetSelection.metadata.isOnTarget && !ironGrip) {
    addSkillCharge(keeper, EPlayerSkill.IRON_GRIP, IRON_GRIP_BALANCE.chargePerShotFaced);
  }
  const keeperSkill = ironGrip ? EPlayerSkill.IRON_GRIP : null;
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
      keeperSkill,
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
  const reboundRandom = createDeterministicSkillRandom(
    input.nextTick * 41 + 17,
    input.shooter.userPlayerId * 3 + keeper.userPlayerId,
  );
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
      distanceMeters: distanceToGoal,
    }) *
    (hasThunderShot
      ? 0.55
      : hasKaiserShot
        ? 0.45
        : hasCrescentShot
          ? CRESCENT_SHOT_BALANCE.catchShare
          : 1);
  const isCaught =
    isKeeperSave &&
    catchRoll <
      (ironGrip
        ? getIronGripCatchChance(keeperCatchChance, keeper.raw.stats.gkKeeping)
        : keeperCatchChance);
  // S15–S17: where the ball goes depends on the shot and the keeper's hands.
  const parry =
    isKeeperSave && !isCaught
      ? resolveKeeperParry({
          shotTarget: targetSelection.metadata.finalTargetAfterError,
          savePoint,
          goalY,
          handling: getKeeperHandling(keeper),
          random: reboundRandom,
        })
      : null;
  // S18 / S19: some of the shots that beat the keeper hit the frame.
  const woodwork = isKeeperSave
    ? null
    : resolveWoodwork({
        aim: targetSelection.metadata.finalTargetAfterError,
        goalY,
        random: reboundRandom,
      });
  // logic.md 25.19 M1–M3: a shot that misses always carries over the goal line.
  const missEnd =
    isKeeperSave || woodwork
      ? null
      : carryMissBehindGoalLine(
          input.ball,
          targetSelection.metadata.finalTargetAfterError,
          input.possession,
        );
  const target = isKeeperSave
    ? (parry?.target ?? savePoint)
    : (woodwork?.target ?? missEnd ?? targetSelection.metadata.finalTargetAfterError);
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
    outcome: parry?.outcome ?? woodwork?.outcome,
    label: isCaught
      ? getShotLabel(shotType, "catch", distanceToGoal)
      : woodwork
        ? `sut trung cot doc${woodwork.outcome === "S18" ? ", bong doi ra" : " roi ra ngoai"}`
        : `${getShotLabel(
            shotType,
            isKeeperSave ? "save" : "miss",
            distanceToGoal,
            missEnd != null && isOverTheBar(targetSelection.metadata.finalTargetAfterError),
          )}${getParryLabel(parry?.outcome)}`,
    target,
    ballPath: buildShotBallPath({
      from: input.ball,
      aimTarget: woodwork?.post ?? missEnd ?? targetSelection.metadata.finalTargetAfterError,
      impactTarget: isKeeperSave ? savePoint : woodwork?.post,
      endTarget: target,
      possession: input.possession,
      outcome: isKeeperSave || woodwork ? "save" : "miss",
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
    keeperSkill,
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
      ...(woodwork ? { missReason: "woodwork" } : {}),
      goalkeeperAction: isCaught ? "catch" : isKeeperSave ? "parry" : "dive",
      goalkeeperTarget: keeperAction.target,
    },
  };
}

export const SKILL_CHARGE_BALANCE = Object.freeze({
  /** Passive build-up of shooting skills (charge points per second, ≈ a third of a match to fill). */
  passiveShootChargePerSecond: 1.2,
  /** Passive build-up of Tank Tackle; committed tackles add 25 more each. */
  // logic.md 8.5 TT1: a tank is ready about every 80 s of the 5-minute match.
  passiveTackleChargePerSecond: 1.2,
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

/** logic.md 8.3 KS1–KS4: when a shooting skill fires and what it does. */
export const SHOT_SKILL_BALANCE = Object.freeze({
  maxMeters: 36,
  /** logic.md 8.2 SK5: windows wide enough for 2+ uses a match (were 0.28 / 0.6). */
  minAngleScore: 0.15,
  /** Not into a wall of defenders. */
  maxCoverage: 0.85,
  thunderBlockShare: 0.4,
  kaiserBlockShare: 0.5,
  // logic.md 8.2 SK8: the keeper reads a skill shot badly (SK7 had 0.45 / 0.5).
  thunderOpenGoalExponent: 0.25,
  kaiserOpenGoalExponent: 0.35,
  /** KS4: aim error of a skill shot. */
  errorShare: 0.5,
  /** KS5 / SK8: extra goal chance of an on-target skill shot, and the Thunder ceiling. */
  thunderGoalBonus: 0.3,
  kaiserGoalBonus: 0.18,
  thunderMaxGoalChance: 0.85,
  /** SK8: the bonus is full up to ~20 m and fades to 35 % from ~33 m. */
  bonusRangeMeters: 20,
  minBonusRangeShare: 0.35,
});

/** SK8: share of a skill shot's goal bonus kept at this distance. */
function getSkillShotRangeShare(distanceToGoal: number, skill?: EPlayerSkill | null): number {
  // The curler from the edge of the box keeps its full bonus further out.
  const fullMeters =
    skill === EPlayerSkill.CRESCENT_SHOT
      ? CRESCENT_SHOT_BALANCE.rangeFullMeters
      : SHOT_SKILL_BALANCE.maxMeters + 4;
  return clamp(
    (fullMeters - distanceToGoal) / SHOT_SKILL_BALANCE.bonusRangeMeters,
    SHOT_SKILL_BALANCE.minBonusRangeShare,
    1,
  );
}

/** logic.md 8.3 EE1–EE3: Eagle Eye looks for a pass the forward can finish first time. */
export const EAGLE_EYE_BALANCE = Object.freeze({
  // logic.md 8.3 EE8: wide enough to be used 2+ times a match (were 20 / 0.15).
  maxGoalMeters: 26,
  minFirstTimeXg: 0.05,
  /** EE8: the skill pass leaves at once: no wind-up before it is played (s). */
  releaseSeconds: 0,
  /** The forward can get there while the ball is in the air (units). */
  maxRunUnits: 10,
  /** Lead in front of him when he is not played to feet. */
  leadUnits: 3,
  /** EE8: the ball into his run in behind, this far ahead toward goal… */
  runLeadUnits: 6,
  /** …or into the space behind the line (a sprint of the skill pass's flight). */
  deepRunLeadUnits: 9,
  /** EE9: at the drop he keeps it unless a defender is this much earlier (s)… */
  receiverPrioritySeconds: 0.6,
  /** …and he may be this late to the drop and still take it (s). */
  receiverWindowSeconds: 0.6,
  /** Never into the keeper's area: this far from the goal line at least. */
  minGoalLineUnits: 10,
  /** The keeper must be at least this much further from the spot… */
  keeperMarginUnits: 4,
  /** …and every defender this much (EE9 settles the race at the drop). */
  defenderMarginUnits: 0.5,
});

export const FREE_KICK_BALANCE = Object.freeze({
  goalAt18m: 0.11,
  goalDropPerMeter: 0.0042,
  /** Of the saved ones, how many the keeper holds. */
  catchShare: 0.4,
  /** Of the direct free kicks that do not score. */
  wallShare: 0.3,
  saveShare: 0.38,
  /** Free kicks this close (metres to goal) are crossed into the box when not shot. */
  deliveryRangeMeters: 45,
  deliveryWinBase: 0.36,
  /** logic.md 25.13 F1–F5: shot / cross / short pass weights (%) by distance, central spot. */
  choiceBands: [
    { maxMeters: 22, shoot: 75, cross: 10, short: 15 },
    { maxMeters: 27, shoot: 55, cross: 25, short: 20 },
    { maxMeters: 32, shoot: 22, cross: 45, short: 33 },
    { maxMeters: 36, shoot: 8, cross: 50, short: 42 },
    { maxMeters: 45, shoot: 0, cross: 55, short: 45 },
  ],
  /** F7: beyond this lateral offset (metres) the spot counts as wide. */
  wideOffsetMeters: 15,
  /** "Is a shot reasonable": below this estimated goal chance nobody shoots. */
  minimumShotGoalChance: 0.035,
  /** Cross accuracy drops beyond this distance, per metre. */
  crossAccurateMeters: 35,
  crossAccuracyDropPerMeter: 0.01,
  /** Cross targets: near post, penalty spot, far post (depth from the goal line, units). */
  crossSpots: [
    { weight: 40, nearOffset: 6, depth: 7 },
    { weight: 35, nearOffset: 0, depth: 11 },
    { weight: 25, nearOffset: -7, depth: 8 },
  ],
  /** The team-mate offering a short free kick stands this far from the ball (units). */
  shortOptionUnits: 11,
  /** F18: short-option score = clamp((freedom − min) / span, 0, 1) − gap / scale (units). */
  shortFreedomMin: 2,
  shortFreedomSpan: 6,
  shortGapScale: 30,
  /** F17: a free-kick pass up to this length (units) is a ground pass. */
  groundPassMaxUnits: 25,
});

export const LOOSE_BALL_BALANCE = Object.freeze({
  /** A player who gets to the ball within this time collects it in the next frame. */
  controlWindowSeconds: 0.3,
  /** How much earlier an opponent must be to take a good pass off its receiver. */
  receiverPrioritySeconds: 0.2,
  /** First-time play in front of goal: reach, pressure and range. */
  firstTimeReach: 3.6,
  firstTimePressureSeconds: 0.55,
  firstTimeShotMeters: 16,
  firstTimeClearDepth: 18,
  /** P10: chance that the receiver's first touch runs away from him. */
  heavyTouchBase: 0.01,
  heavyTouchPressure: 0.045,
  heavyTouchLength: 0.04,
  heavyTouchLofted: 0.015,
  heavyTouchTechnique: 0.07,
  /** Frames of a rolling ball nobody has reached yet. */
  raceFrameDurationMs: 460,
});

export const TAKE_ON_BALANCE = Object.freeze({
  /** A facing defender this close to the ball (pitch units, ≈ 4–6 m) must contest it. */
  duelDistanceUnits: 6,
  /** A pressing defender this close to the ball (≈ 2–3 m) must challenge, from any angle. */
  presserDuelDistanceUnits: 3.2,
  /** A presser this close to a passer may challenge before the release… */
  releaseChallengeDistanceUnits: 3,
  /** …with this probability (the release is usually quicker). */
  releaseChallengeChance: 0.65,
});

export const SHOT_CONVERSION_BALANCE = Object.freeze({
  /** Expected share of non-blocked shots on target; P(goal | on target) = xG / share. */
  expectedOnTargetShare: 0.47,
  /** Floor for the on-target probability used to scale the goal chance. */
  minOnTargetShare: 0.15,
  /** Block chance when a defender stands in the shooting lane, rising as he gets tighter. */
  blockChanceBase: 0.25,
  blockChanceTight: 0.45,
  maxBlockChance: 0.75,
  /** logic.md 25.15: how strongly the open-goal factor moves the real chance. */
  openGoalExponent: 0.6,
  /** D12: chance of hitting a defender per unit of goal he covers. */
  blockPerCoverage: 1.4,
  /** Shooter-vs-keeper rating gap (points) that moves the chance by 100 %. */
  qualityScale: 120,
  /** logic.md 25.20 C5: sum of the shooter-quality weights (finish, dribbling, vision). */
  shooterQualityWeight: 0.74,
  /** Share of the old power-shot skill bonus kept on top of xG. */
  // logic.md 8.2 SK8: skill shots score clearly more again (SK7 had 0.25).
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
          player.raw.stats.finish * 0.52 +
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
          ? player.raw.stats.finish * 0.52 +
            player.raw.stats.vision * 0.2 +
            player.raw.stats.balance * 0.14 +
            player.raw.stats.dribbling * 0.14
          : player.raw.stats.loftedPass * 0.42 +
            player.raw.stats.lowPass * 0.34 +
            player.raw.stats.vision * 0.24;
        // Technique dominates: the specialist walks over even from 25 m away.
        const proximity = clamp(18 - pitchDistanceMeters(playerPosition, spot), -10, 18);

        return { player, score: technique + proximity * 0.2 };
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

export const PENALTY_BALANCE = Object.freeze({
  woodworkShareOfMisses: 0.35,
  catchShare: 0.28,
});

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
  outcome?: MatchOutcomeCode;
  keeperAction: KeeperReactionAction;
  forceAttachBall?: boolean;
} {
  const keeper = input.defending.find((player) => player.role === "GK") ?? input.defending[0];
  const spot = getPenaltySpot(input.possession);
  const goalY = input.possession === "home" ? 4 : 96;
  const random = createDeterministicSkillRandom(input.nextTick, input.taker.userPlayerId);
  const keeperRandom = createDeterministicSkillRandom(input.nextTick + 7, keeper.userPlayerId);
  const shooterQuality =
    input.taker.raw.stats.finish * 0.58 +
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
  const guessedSide = keeperRandom() > 0.5 ? 1 : -1;
  const dive = (outcome: KeeperReactionAction["outcome"], x: number, contact?: TrajectoryPoint) =>
    buildKeeperReactionAction({
      keeper,
      keeperPosition: { x: 50, y: goalY },
      // logic.md 25.37 LB5: a save is made where the ball meets his hands.
      shotTarget: contact ?? { x, y: goalY },
      possession: input.possession,
      outcome,
    });

  if (roll < missChance) {
    // T6: a third of the misses hit the frame and may come back into play.
    const woodwork =
      keeperRandom() < PENALTY_BALANCE.woodworkShareOfMisses
        ? resolveWoodwork({ aim: target, goalY, random: keeperRandom, share: 1 })
        : null;
    if (woodwork) {
      return {
        event: EMatchEvent.SHOOT,
        outcome: woodwork.outcome,
        label: `sut penalty trung cot doc${woodwork.outcome === "S18" ? ", bong doi ra" : ""}`,
        target: woodwork.target,
        ballPath: buildReboundPath({
          incoming: [spot],
          contact: woodwork.post,
          target: woodwork.target,
          frames: FRAMES_PER_ACTION,
        }),
        nextOwner: keeper,
        nextPossession: input.possession === "home" ? "away" : "home",
        highlightSide: input.possession,
        secondaryPlayerId: keeper.userPlayerId,
        keeper,
        isGoal: false,
        keeperAction: dive("dive", 50 + guessedSide * 6),
      };
    }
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
      keeperAction: dive("dive", 50 + guessedSide * 6),
    };
  }

  if (roll < missChance + saveChance) {
    const savePoint = {
      x: lerp(targetX, 50, 0.15),
      y: goalY - attackDirection(input.possession) * 1.6,
    };
    const isCaught = keeperRandom() < PENALTY_BALANCE.catchShare;
    const parry = isCaught
      ? null
      : resolveKeeperParry({
          shotTarget: target,
          savePoint,
          goalY,
          handling: getKeeperHandling(keeper),
          random: keeperRandom,
        });
    const saveTarget = parry?.target ?? savePoint;

    return {
      event: EMatchEvent.GOALKEEPER_SAVE,
      outcome: parry?.outcome,
      forceAttachBall: isCaught,
      keeperAction: dive(isCaught ? "catch" : "parry", targetX, savePoint),
      label: isCaught
        ? "sut penalty bi thu mon bat gon"
        : `sut penalty bi thu mon can pha${getParryLabel(parry?.outcome)}`,
      target: saveTarget,
      ballPath: buildReboundPath({
        incoming: [spot],
        contact: savePoint,
        target: saveTarget,
        frames: FRAMES_PER_ACTION,
      }),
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
    keeperAction: dive("dive", 50 + guessedSide * 6),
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
  minute?: number;
  /** Goals ahead (negative: behind), from the kicking side. */
  lead?: number;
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
  /** For outcomes credited to the defending side (a cleared delivery). */
  highlightSide?: Side;
  highlightActorId?: number;
  outcome?: MatchOutcomeCode;
  keeperAction?: KeeperReactionAction | null;
  forceAttachBall?: boolean;
  forceLooseBall?: boolean;
  loose?: LooseBallState;
  /** logic.md 25.13 F16: the pass's intent (to feet, through, lead). */
  passTargetIntent?: PassTargetIntent;
  /** F17: "short" (ground) or "long" (lofted), for its pace and drawing. */
  passStyle?: "short" | "long";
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
  const canShoot =
    input.kind !== "indirect_free_kick" && distanceToGoal <= 36 && distanceToGoal >= 10;
  const choice = chooseFreeKickOption({
    ...input,
    distanceToGoal,
    wallCount: wall.wallPlayerIds.length,
    canShoot,
  });
  const shouldShoot = choice === "shoot";

  if (shouldShoot) {
    const goalTarget = chooseShotTarget(input.ball, input.possession, input.nextTick);
    const shouldCurveFreeKick =
      wall.wallPlayerIds.length >= 3 &&
      distanceToGoal <= 26 &&
      Math.abs(goalTarget.x - input.ball.x) >= 4;
    const freeKickShotType: ShotType = shouldCurveFreeKick ? "PLACED_SHOT" : "POWER_SHOT";
    // Real direct free kicks: ~11 % from 18 m, ~8 % from 25 m, ~6 % from
    // 30 m; most of the rest hit the wall, go over or are saved (Phase 7).
    const balance = FREE_KICK_BALANCE;
    const goalChance = clamp(
      balance.goalAt18m -
        Math.max(0, distanceToGoal - 18) * balance.goalDropPerMeter +
        (input.taker.raw.stats.finish - 75) / 600 +
        (shouldCurveFreeKick ? 0.01 : 0) -
        wall.wallPlayerIds.length * 0.004,
      0.02,
      0.16,
    );
    const outcomeRandom = createDeterministicSkillRandom(
      input.nextTick * 19 + 5,
      input.taker.userPlayerId * 3 + 1,
    );
    const outcomeRoll = outcomeRandom();
    const isGoal = outcomeRoll < goalChance;
    const notGoalRoll = outcomeRandom();
    const hitsWall = !isGoal && wall.wallPlayerIds.length > 0 && notGoalRoll < balance.wallShare;
    const isSaved = !isGoal && !hitsWall && notGoalRoll < balance.wallShare + balance.saveShare;
    const wallPlayer = hitsWall
      ? input.defending.find((player) => player.userPlayerId === wall.wallPlayerIds[0]) ?? keeper
      : null;
    const keeperPosition = getPlayerPosition(input.previousPositionState, keeper);
    const saveTarget = {
      x: clamp(lerp(goalTarget.x, keeperPosition.x, 0.2), 38, 62),
      y: clamp(goalY - attackDirection(input.possession) * 4.5, 5, 95),
    };
    const missTarget = {
      x: clamp(goalTarget.x + (goalTarget.x < 50 ? -6 : 6), 30, 70),
      y: clamp(goalY + attackDirection(input.possession) * 2, 2, 98),
    };
    const isCaught = isSaved && outcomeRandom() < FREE_KICK_BALANCE.catchShare;
    const parry =
      isSaved && !isCaught
        ? resolveKeeperParry({
            shotTarget: goalTarget,
            savePoint: saveTarget,
            goalY,
            handling: getKeeperHandling(keeper),
            random: outcomeRandom,
          })
        : null;
    // T4: the wall sends the ball back into play or behind, it never keeps it.
    const wallPosition = wallPlayer
      ? getPlayerPosition(input.previousPositionState, wallPlayer)
      : null;
    const wallRebound = wallPosition
      ? resolveBlockedShot({ blocker: wallPosition, goalY, random: outcomeRandom })
      : null;
    const woodwork =
      !isGoal && !hitsWall && !isSaved
        ? resolveWoodwork({ aim: missTarget, goalY, random: outcomeRandom })
        : null;
    const contact = wallPosition ?? (isSaved ? saveTarget : (woodwork?.post ?? null));
    const target = isGoal
      ? goalTarget
      : (wallRebound?.target ??
        parry?.target ??
        woodwork?.target ??
        (isSaved ? saveTarget : missTarget));

    return {
      event: isGoal
        ? EMatchEvent.GOAL
        : hitsWall
          ? EMatchEvent.BLOCK
          : isSaved
            ? EMatchEvent.GOALKEEPER_SAVE
            : EMatchEvent.SHOOT,
      label: isGoal
        ? shouldCurveFreeKick
          ? "sut phat xoay ghi ban"
          : "sut phat cang ghi ban"
        : hitsWall
          ? "sut phat trung hang rao, bong bat ra"
          : isSaved
            ? `${shouldCurveFreeKick ? "sut phat xoay" : "sut phat cang"}, thu mon ${
                isCaught ? "bat gon" : "can pha"
              }${getParryLabel(parry?.outcome)}`
            : woodwork
              ? "sut phat trung cot doc"
              : "sut phat ra ngoai",
      outcome: wallRebound
        ? wallRebound.outcome === "S13"
          ? "S11"
          : wallRebound.outcome
        : (parry?.outcome ?? woodwork?.outcome),
      keeperAction:
        isGoal || hitsWall
          ? null
          : buildKeeperReactionAction({
              keeper,
              keeperPosition,
              shotTarget: isSaved ? saveTarget : goalTarget,
              possession: input.possession,
              outcome: isCaught ? "catch" : isSaved ? "parry" : "dive",
            }),
      forceAttachBall: isCaught,
      forceLooseBall: !isCaught && !isGoal,
      loose: { source: "shot", side: input.possession },
      decision: "shoot",
      target,
      ballPath: buildShotBallPath({
        from: input.ball,
        aimTarget: contact ?? goalTarget,
        impactTarget: contact ?? undefined,
        endTarget: target,
        possession: input.possession,
        outcome: isGoal ? "goal" : contact ? "save" : "miss",
        shotType: freeKickShotType,
        skill: null,
        random: createDeterministicSkillRandom(input.nextTick, input.taker.userPlayerId),
      }),
      nextOwner: isGoal ? input.taker : (wallPlayer ?? keeper),
      nextPossession: isGoal ? input.possession : input.possession === "home" ? "away" : "home",
      secondaryPlayerId: keeper.userPlayerId,
      wallPlayerIds: wall.wallPlayerIds,
      distanceToGoal,
      isGoal,
    };
  }

  // Within crossing range a free kick is delivered into the box for the best
  // header, and defenders can clear it (Phase 7).
  if (choice === "cross") {
    // Near post, penalty spot or far post (logic.md 25.13).
    const spotRandom = createDeterministicSkillRandom(
      input.nextTick * 43 + 17,
      input.taker.userPlayerId,
    );
    const spots = FREE_KICK_BALANCE.crossSpots;
    let spotRoll = spotRandom() * spots.reduce((sum, spot) => sum + spot.weight, 0);
    const spot = spots.find((item) => (spotRoll -= item.weight) < 0) ?? spots[0];
    const nearSide = input.ball.x < 50 ? -1 : 1;
    const deliveryTarget = {
      x: clamp(50 + nearSide * spot.nearOffset, 38, 62),
      y: clamp(goalY - attackDirection(input.possession) * spot.depth, 6, 94),
    };
    const header =
      input.attacking
        .filter((player) => player.userPlayerId !== input.taker.userPlayerId && player.role !== "GK")
        .map((player) => ({
          player,
          score:
            getCornerAerialRating(player) -
            distance(getPlayerPosition(input.previousPositionState, player), deliveryTarget) * 0.6,
        }))
        .sort((left, right) => right.score - left.score)[0]?.player ?? input.taker;
    const clearer =
      input.defending
        .filter((player) => player.role !== "GK")
        .map((player) => ({
          player,
          score:
            getCornerDefensiveAerialRating(player) -
            distance(getPlayerPosition(input.previousPositionState, player), deliveryTarget) * 0.6,
        }))
        .sort((left, right) => right.score - left.score)[0]?.player ?? keeper;
    const deliveryQuality =
      (input.taker.raw.stats.loftedPass * 0.6 + input.taker.raw.stats.vision * 0.4) / 100;
    const winChance = clamp(
      FREE_KICK_BALANCE.deliveryWinBase +
        (getCornerAerialRating(header) - getCornerDefensiveAerialRating(clearer)) / 160 +
        (deliveryQuality - 0.75) * 0.4 -
        Math.max(0, distanceToGoal - FREE_KICK_BALANCE.crossAccurateMeters) *
          FREE_KICK_BALANCE.crossAccuracyDropPerMeter,
      0.12,
      0.65,
    );
    const won =
      createDeterministicSkillRandom(input.nextTick * 23 + 9, header.userPlayerId)() < winChance;
    // A3: the defender heads it away and the ball is loose, not at his feet.
    const clearance = won
      ? null
      : resolveClearanceTarget({
          from: deliveryTarget,
          ownGoalY: goalY,
          kind: "header",
          quality: getCornerDefensiveAerialRating(clearer) / 110,
          pressure: 0.6,
          random: createDeterministicSkillRandom(input.nextTick * 23 + 31, clearer.userPlayerId),
        });
    const landing = clearance?.target ?? deliveryTarget;
    return {
      event: won ? EMatchEvent.PASS : EMatchEvent.INTERCEPTION,
      label: won ? `da phat treo vao cho ${header.shortName}` : `da phat bi ${clearer.shortName} pha ra`,
      decision: "pass",
      target: landing,
      ballPath: clearance
        ? buildReboundPath({
            incoming: [input.ball],
            contact: deliveryTarget,
            target: landing,
            frames: FRAMES_PER_ACTION,
          })
        : pathBetween(input.ball, landing),
      nextOwner: won ? header : clearer,
      nextPossession: won ? input.possession : input.possession === "home" ? "away" : "home",
      secondaryPlayerId: won ? header.userPlayerId : clearer.userPlayerId,
      wallPlayerIds: wall.wallPlayerIds,
      distanceToGoal,
      isGoal: false,
      ...(won
        ? {}
        : {
            highlightSide: (input.possession === "home" ? "away" : "home") as Side,
            highlightActorId: clearer.userPlayerId,
            outcome: (clearance?.result === "C13" ? "A4" : "A3") as MatchOutcomeCode,
            forceLooseBall: true,
            loose: { source: "clearance" as const, side: oppositeSide(input.possession) },
          }),
    };
  }

  // A short free kick goes to the man waiting next to the ball (25.13); F18:
  // the freer of the near men is preferred, the nearer still counts.
  const shortOption =
    choice === "short" && distanceToGoal <= FREE_KICK_BALANCE.deliveryRangeMeters
      ? (input.attacking
          .filter(
            (player) => player.userPlayerId !== input.taker.userPlayerId && player.role !== "GK",
          )
          .map((player) => {
            const position = getPlayerPosition(input.previousPositionState, player);
            const freedom = Math.min(
              ...input.defending.map((defender) =>
                distance(getPlayerPosition(input.previousPositionState, defender), position),
              ),
            );
            const gap = distance(position, input.ball);
            return {
              player,
              gap,
              score:
                clamp(
                  (freedom - FREE_KICK_BALANCE.shortFreedomMin) / FREE_KICK_BALANCE.shortFreedomSpan,
                  0,
                  1,
                ) - gap / FREE_KICK_BALANCE.shortGapScale,
            };
          })
          .filter((item) => item.gap >= 4 && item.gap <= 18)
          .sort((left, right) => right.score - left.score || left.gap - right.gap)[0]?.player ??
        null)
      : null;
  const receiver =
    shortOption ??
    input.attacking
      .filter((player) => player.userPlayerId !== input.taker.userPlayerId && player.role !== "GK")
      .map((player) => {
        const position = getPlayerPosition(input.previousPositionState, player);
        const freedom = Math.min(
          ...input.defending.map((defender) =>
            distance(getPlayerPosition(input.previousPositionState, defender), position),
          ),
        );
        return {
          player,
          score:
            evaluateTacticalAdvantage({
              receiver: player,
              from: input.ball,
              to: position,
              possession: input.possession,
            }) +
            clamp((35 - distance(position, input.ball)) / 40, 0, 0.4) +
            // F18: a free man is worth more than a marked one for a set ball.
            clamp((freedom - 3) / 12, 0, 0.5),
        };
      })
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
        : shortOption
          ? `da phat ngan cho ${receiver.shortName}`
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
    // F16 / F17: he waits for a ball to his feet; short balls are ground passes.
    passTargetIntent: passTarget.intent,
    passStyle:
      distance(input.ball, passTarget.target) <= FREE_KICK_BALANCE.groundPassMaxUnits
        ? "short"
        : "long",
  };
}

/**
 * logic.md 25.13: shot, cross or short free kick. Weights by distance (F1–F6)
 * times the multipliers F7–F15, drawn with a deterministic random.
 */
function chooseFreeKickOption(input: {
  taker: InternalLineupPlayer;
  attacking: InternalLineupPlayer[];
  defending: InternalLineupPlayer[];
  ball: TrajectoryPoint;
  nextTick: number;
  kind?: MatchRestart["kind"];
  distanceToGoal: number;
  wallCount: number;
  canShoot: boolean;
  minute?: number;
  lead?: number;
}): "shoot" | "cross" | "short" {
  const balance = FREE_KICK_BALANCE;
  const band = balance.choiceBands.find((item) => input.distanceToGoal <= item.maxMeters);
  if (!band || input.kind === "indirect_free_kick") return "short";
  const stats = input.taker.raw.stats;
  const isWide = Math.abs(input.ball.x - 50) * 0.68 > balance.wideOffsetMeters;
  const goalChance =
    balance.goalAt18m -
    Math.max(0, input.distanceToGoal - 18) * balance.goalDropPerMeter +
    (stats.finish - 75) / 600 -
    input.wallCount * 0.004;
  const shotSkill = (input.taker.raw.skills ?? []).some(
    (skill) => skill === EPlayerSkill.SHOOT_THUNDER || skill === EPlayerSkill.KAISER_SHOT,
  );
  const commitment = clamp(
    Number(
      input.attacking.find((player) => player.teamTactics)?.teamTactics?.freeKickCommitment ?? 0.5,
    ),
    0,
    1,
  );
  const outfield = (lineup: InternalLineupPlayer[]) =>
    lineup.filter(
      (player) => normalizeRole(player.role) !== "GK" && player.userPlayerId !== input.taker.userPlayerId,
    );
  const bestHeader = Math.max(0, ...outfield(input.attacking).map(getCornerAerialRating));
  const bestClearer = Math.max(0, ...outfield(input.defending).map(getCornerDefensiveAerialRating));
  const late = (input.minute ?? 0) >= 80;
  const lead = input.lead ?? 0;

  let shoot =
    input.canShoot && goalChance >= balance.minimumShotGoalChance
      ? band.shoot *
        (isWide ? 0.15 : 1) *
        (stats.finish >= 85 ? 1.6 : stats.finish < 65 ? 0.4 : 1) *
        (shotSkill ? 1.3 : 1)
      : 0;
  let cross =
    band.cross *
    (isWide ? 1.4 : 1) *
    (stats.loftedPass >= 80 ? 1.2 : stats.loftedPass < 60 ? 0.7 : 1) *
    (bestHeader - bestClearer >= 8 ? 1.3 : bestHeader - bestClearer <= -8 ? 0.7 : 1) *
    (commitment >= 0.7 ? 1.3 : commitment <= 0.3 ? 0.7 : 1);
  let short = band.short * (commitment >= 0.7 ? 0.8 : commitment <= 0.3 ? 1.3 : 1);
  if (late && lead < 0) {
    shoot *= 1.2;
    cross *= 1.3;
    short *= 0.6;
  } else if (late && lead > 0) {
    shoot *= 0.7;
    cross *= 0.8;
    short *= 1.5;
  }
  const roll =
    createDeterministicSkillRandom(input.nextTick * 37 + 11, input.taker.userPlayerId)() *
    (shoot + cross + short);
  if (roll < shoot) return "shoot";
  return roll < shoot + cross ? "cross" : "short";
}

export { KEEPER_CLAIM_BALANCE };

/** A6 / G4: does the keeper come for a high ball, and does he catch or punch it? */
function resolveKeeperAerialClaim(input: {
  keeper: InternalLineupPlayer;
  keeperPosition: TrajectoryPoint;
  landing: TrajectoryPoint;
  ownGoalY: number;
  crowd: number;
  random: () => number;
}): { caught: boolean; target: TrajectoryPoint; outcome: MatchOutcomeCode } | null {
  const balance = KEEPER_CLAIM_BALANCE;
  const depth = Math.abs(input.landing.y - input.ownGoalY);
  if (depth > balance.maxDepth || Math.abs(input.landing.x - 50) > balance.halfWidth) return null;
  if (normalizeRole(input.keeper.role) !== "GK") return null;
  const stats = input.keeper.raw.stats;
  const reach = (stats.gkReach * 0.6 + stats.gkKeeping * 0.4) / 100;
  const chance = getKeeperAerialClaimChance({
    reach,
    travel: distance(input.keeperPosition, input.landing),
    depth,
    lateral: Math.abs(input.landing.x - 50),
    crowd: input.crowd,
  });
  if (input.random() >= chance) return null;
  const punches = input.random() < balance.punchShare + Math.max(0, input.crowd - 2) * 0.06;
  if (!punches) return { caught: true, target: input.landing, outcome: "G4" };
  return {
    caught: false,
    outcome: "A6",
    target: resolveClearanceTarget({
      from: input.landing,
      ownGoalY: input.ownGoalY,
      kind: "punch",
      quality: reach,
      pressure: 0.5,
      random: input.random,
    }).target,
  };
}

/** 0–1 ability to hold a shot rather than push it away. */
function getKeeperHandling(keeper: InternalLineupPlayer) {
  const stats = keeper.raw.stats;
  return clamp(
    (stats.gkKeeping * 0.5 + stats.gkReflex * 0.2 + stats.gkReach * 0.15 + stats.gkDiving * 0.15) /
      100,
    0,
    1,
  );
}

function getParryLabel(outcome: MatchOutcomeCode | undefined) {
  if (outcome === "S15") return ", bong bat sang bien";
  if (outcome === "S16") return ", day bong qua vach";
  if (outcome === "S17") return ", bong bat ra truoc khung thanh";
  return "";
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
  // Slots measured from the spot run past the goal line for a free kick near
  // goal; nobody stands deeper than 8 units from the attacked goal line
  // (plan.md Phase 7).
  const keepOffGoalLine = (y: number) =>
    direction < 0 ? clamp(y, goalY + 8, 93) : clamp(y, 7, goalY - 8);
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
  ].map((point) => ({ x: clamp(point.x, 7, 93), y: keepOffGoalLine(point.y) }));
  const spotDepth = Math.abs(goalY - input.spot.y);
  const atDepth = (depth: number) => keepOffGoalLine(goalY - direction * depth);
  // Two lines between the wall and the goal, and one man up for the counter.
  const nearLine = Math.max(9, spotDepth * 0.42);
  const farLine = Math.max(nearLine + 5, spotDepth * 0.72);
  const coverSlots = [
    { x: 36, y: atDepth(nearLine) },
    { x: 64, y: atDepth(nearLine) },
    { x: 45, y: atDepth(nearLine + 1) },
    { x: 55, y: atDepth(nearLine + 1) },
    { x: 27, y: atDepth(farLine) },
    { x: 73, y: atDepth(farLine) },
    { x: 50, y: atDepth(spotDepth + 22) },
    { x: 50, y: atDepth(farLine + 2) },
    { x: 20, y: atDepth(spotDepth) },
    { x: 80, y: atDepth(spotDepth) },
  ];
  // The attackers who do not join in stay behind the ball against the counter.
  const restSlots = [
    { x: 38, y: input.spot.y - direction * 17 },
    { x: 62, y: input.spot.y - direction * 17 },
    { x: 50, y: input.spot.y - direction * 25 },
    { x: 24, y: input.spot.y - direction * 21 },
    { x: 76, y: input.spot.y - direction * 21 },
    { x: 50, y: input.spot.y - direction * 12 },
    { x: 34, y: input.spot.y - direction * 30 },
    { x: 66, y: input.spot.y - direction * 30 },
  ].map((point) => ({ x: point.x, y: keepOffGoalLine(point.y) }));
  const attackingRank = input.attacking
    .filter(
      (player) => player.userPlayerId !== input.takerId && normalizeRole(player.role) !== "GK",
    )
    .sort((left, right) => getSetPieceAttackingPriority(right) - getSetPieceAttackingPriority(left));
  const committedCount = getSetPieceRunnerCount(input.attacking, "freeKickCommitment");
  const toSlotPlayer = (player: InternalLineupPlayer) => ({
    id: player.userPlayerId,
    position: getPlayerPosition(input.positionState, player),
  });
  // The nearest man takes each slot: nobody runs across the whole pitch.
  const slots = new Map<number, TrajectoryPoint>(
    [
      ...assignNearestSlots(
        attackingRank.slice(0, committedCount).map(toSlotPlayer),
        supportSlots.slice(0, committedCount),
      ),
      ...assignNearestSlots(attackingRank.slice(committedCount).map(toSlotPlayer), restSlots),
      ...assignNearestSlots(
        input.defending
          .filter(
            (player) =>
              normalizeRole(player.role) !== "GK" && !wallTargets.has(player.userPlayerId),
          )
          .map(toSlotPlayer),
        coverSlots,
      ),
    ].map(({ player, slot }) => [player.id, slot]),
  );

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
    const target =
      slots.get(player.userPlayerId) ?? getPlayerPosition(input.positionState, player);
    if (isCommitted) attackingIndex += 1;
    targets.set(player.userPlayerId, {
      target,
      intent: !isCommitted ? "hold_depth" : attackingIndex <= 2 ? "pass_support" : "attack_space",
      aiState: !isCommitted ? "HOLD_DEPTH" : attackingIndex <= 2 ? "PASS_SUPPORT" : "ATTACK_SPACE",
    });
  });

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

    const target =
      slots.get(player.userPlayerId) ?? getPlayerPosition(input.positionState, player);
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

  if (getFreeKickSetupKind(input.restart, input.possession) === "midfield_free_kick") {
    const midfieldTargets = toSetPieceTargets(
      planMidfieldFreeKick({
        spot: input.restart.spot,
        direction: attackDirection(input.possession),
        attackers: toRestartPlayers(input.attacking, input.positionState),
        defenders: toRestartPlayers(input.defending, input.positionState),
        takerId: input.restart.takerPlayerId,
      }),
    );
    getFreeKickWallTargets({
      defending: input.defending,
      ball: input.restart.spot,
      possession: input.possession,
      positionState: input.positionState,
      wallPlayerIds: input.restart.wallPlayerIds,
    }).forEach((target, playerId) =>
      midfieldTargets.set(playerId, { target, intent: "cover", aiState: "HOLD_POSITION" }),
    );
    return midfieldTargets;
  }

  const targets = getFreeKickSetupTargets({
    attacking: input.attacking,
    defending: input.defending,
    possession: input.possession,
    spot: input.restart.spot,
    takerId: input.restart.takerPlayerId,
    wallPlayerIds: input.restart.wallPlayerIds,
    positionState: input.positionState,
  });
  // A free kick that will be crossed in gets a corner-style setup: runners in
  // the box, markers goal-side, zones; the wall stays (plan.md Phase 7).
  const distanceToGoal = distanceToAttackingGoal(input.possession, input.restart.spot);
  const centralShootingSpot =
    distanceToGoal <= 30 && Math.abs(input.restart.spot.x - 50) <= 22;
  if (centralShootingSpot) return targets;
  const wall = new Set(input.restart.wallPlayerIds);
  const deliverySetup = getCornerKickSetupTargets({
    attacking: input.attacking,
    defending: input.defending.filter((player) => !wall.has(player.userPlayerId)),
    possession: input.possession,
    ball: input.restart.spot,
    takerId: input.restart.takerPlayerId,
    positionState: input.positionState,
  });
  // Unlike at a corner there is an offside line: the farther out the kick, the
  // higher both sides wait for the cross.
  const goalY = input.possession === "home" ? 4 : 96;
  const direction = attackDirection(input.possession);
  const lineShift = clamp((Math.abs(input.restart.spot.y - goalY) - 18) * 0.4, 0, 9);
  const keeperIds = new Set(
    input.defending
      .filter((player) => normalizeRole(player.role) === "GK")
      .map((player) => player.userPlayerId),
  );
  deliverySetup.forEach((setup, playerId) => {
    if (playerId === input.restart.takerPlayerId) return;
    const waitsInBox = Math.abs(setup.target.y - goalY) < 24 && !keeperIds.has(playerId);
    targets.set(
      playerId,
      waitsInBox
        ? { ...setup, target: { x: setup.target.x, y: setup.target.y - direction * lineShift } }
        : setup,
    );
  });
  // 25.13: one team-mate outside the box offers the short free kick.
  const spot = input.restart.spot;
  const shortOption = input.attacking
    .filter((player) => {
      const target = targets.get(player.userPlayerId)?.target;
      return (
        player.userPlayerId !== input.restart.takerPlayerId &&
        !["GK", "CB"].includes(normalizeRole(player.role)) &&
        (!target || Math.abs(target.y - goalY) >= 24)
      );
    })
    .sort(
      (left, right) =>
        distance(getPlayerPosition(input.positionState, left), spot) -
        distance(getPlayerPosition(input.positionState, right), spot),
    )[0];
  if (shortOption) {
    const towardCentre = spot.x < 50 ? 1 : -1;
    targets.set(shortOption.userPlayerId, {
      target: {
        x: clamp(spot.x + towardCentre * FREE_KICK_BALANCE.shortOptionUnits, 6, 94),
        y: clamp(spot.y - direction * 3, 6, 94),
      },
      intent: "support",
      aiState: "PASS_SUPPORT",
    });
  }
  return targets;
}

/** Only free kicks that are shot or crossed into the box stop the whole team. */
function getFreeKickSetupKind(restart: MatchRestart, possession: Side): RestartKind {
  if (restart.quick) return "quick_free_kick";
  return restart.kind === "indirect_free_kick" ||
    distanceToAttackingGoal(possession, restart.spot) > FREE_KICK_BALANCE.deliveryRangeMeters
    ? "midfield_free_kick"
    : "free_kick";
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
  /** logic.md 5.10 PB6: chips against an Offensive Goalkeeper (1 = as before). */
  chipExposure?: number;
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
        (keeperAdvanced && input.distanceToGoal <= 22 ? 0.5 * (input.chipExposure ?? 1) : 0.04) -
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
  /** KS4: skill shots are aimed more precisely. */
  errorScale?: number;
  /** TV4: the aim moves this far toward the middle of the goal (units). */
  aimInsetUnits?: number;
  /** logic.md 25.38 WF3: a weak-foot strike is hit softer. */
  speedScale?: number;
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
  const aimInset = input.aimInsetUnits ?? 0;
  const aimPoint = aimInset
    ? {
        ...selected.point,
        x: selected.point.x + Math.sign(50 - selected.point.x) * Math.min(aimInset, Math.abs(50 - selected.point.x)),
      }
    : selected.point;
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
    originalTarget: aimPoint,
    ball: input.ball,
    possession: input.possession,
    distanceToGoal: input.distanceToGoal,
    pressure: input.pressure,
    shotType: input.shotType,
    accuracy,
    random: input.random,
    errorScale: input.errorScale,
  });
  const shotSpeed =
    calculateShotSpeed(input.shotType, input.distanceToGoal) * (input.speedScale ?? 1);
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
  const onTargetProbability = estimateShotOnTargetProbability({
    // KS4: the skill's smaller aim error counts here too, or the anchored goal
    // chance below is divided by a share of shots on target that is too low.
    errorScale: input.errorScale,
    originalTarget: aimPoint,
    ball: input.ball,
    possession: input.possession,
    distanceToGoal: input.distanceToGoal,
    pressure: input.pressure,
    shotType: input.shotType,
    accuracy,
  });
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
      onTargetProbability,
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
  const stat = clamp(
    (input.shotType === "HEADER_SHOT"
      ? input.shooter.raw.stats.heading
      : input.shooter.raw.stats.finish) / 100,
    0.35,
    1.15,
  );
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

function getShotErrorRadius(input: {
  ball: TrajectoryPoint;
  distanceToGoal: number;
  pressure: { distance: number; score: number };
  shotType: ShotType;
  accuracy: number;
}) {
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
  return errorRadius;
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
  errorScale?: number;
}) {
  const goalY = input.possession === "home" ? 4 : 96;
  const direction = attackDirection(input.possession);
  const wideFactor = clamp(Math.abs(input.ball.x - 50) / 42, 0, 1);
  const errorScale = input.errorScale ?? 1;
  const errorRadius = getShotErrorRadius(input) * errorScale;
  const lateralSign = input.ball.x < 50 ? -1 : 1;
  // The same angular error lands further along the goal line on an oblique
  // shot, so tight angles miss more often (plan.md Phase 7).
  const xError =
    (input.random() - 0.5) * errorRadius * 2.1 * getObliqueShotFactor(input.ball, input.possession) +
    lateralSign * wideFactor * 0.45;
  const yError = (input.random() - 0.5) * errorRadius * 0.9;
  const overHit =
    input.shotType === "POWER_SHOT" ||
    input.shotType === "KAISER_SHOT" ||
    input.shotType === "DESPERATE_SHOT"
      ? input.random() < clamp((1 - input.accuracy) * 0.45, 0, 0.28) * errorScale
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

/** logic.md 25.18 G8–G10. */
export const KEEPER_CATCH_BALANCE = Object.freeze({
  base: 0.54,
  centrality: 0.15,
  /** Shots from further than this (metres) are easier to hold… */
  longShotMeters: 18,
  longShotBonus: 0.12,
  /** …from closer than this harder. */
  closeShotMeters: 10,
  closeShotPenalty: 0.15,
  saveDifficulty: 0.3,
  speedShare: 0.6,
  typeShare: 0.6,
  min: 0.08,
  max: 0.85,
});

function calculateKeeperCatchChance(input: {
  keeper: InternalLineupPlayer;
  shooterQuality: number;
  keeperQuality: number;
  saveDifficulty: number;
  shotType: ShotType;
  shotSpeed: number;
  finalTarget: TrajectoryPoint;
  /** Metres from the shot to the goal. */
  distanceMeters?: number;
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

  const balance = KEEPER_CATCH_BALANCE;
  const meters = input.distanceMeters ?? 14;
  return clamp(
    balance.base +
      centrality * balance.centrality +
      (meters > balance.longShotMeters ? balance.longShotBonus : 0) -
      (meters < balance.closeShotMeters ? balance.closeShotPenalty : 0) +
      clamp((handling - input.shooterQuality) / 190, -0.12, 0.15) +
      clamp((input.keeperQuality - 70) / 210, -0.06, 0.08) -
      input.saveDifficulty * balance.saveDifficulty -
      speedPenalty * balance.speedShare -
      typePenalty * balance.typeShare,
    balance.min,
    balance.max,
  );
}

function buildKeeperReactionAction(input: {
  keeper: InternalLineupPlayer;
  keeperPosition: TrajectoryPoint;
  shotTarget: TrajectoryPoint;
  possession: Side;
  outcome: KeeperReactionAction["outcome"];
}): KeeperReactionAction {
  // logic.md 25.37 LB5: a catch is made with his hands where the ball is; the
  // ball is then dead in his hands, so where he ends changes nothing after it.
  if (input.outcome === "catch") {
    const contact = { x: clamp(input.shotTarget.x, 3, 97), y: clamp(input.shotTarget.y, 3, 97) };
    return {
      playerId: input.keeper.userPlayerId,
      state: "KEEPER_CATCH",
      target:
        ballFlightMeters(input.keeperPosition, contact) > KEEPER_CONTACT_BALANCE.catchBodyMeters
          ? stepAlong(contact, input.keeperPosition, KEEPER_CONTACT_BALANCE.catchBodyMeters)
          : { ...input.keeperPosition },
      outcome: input.outcome,
      exact: true,
    };
  }
  // A parry keeps his engine position (the rebound race starts from it); the
  // web draws him at the contact when the ball arrives (LB6). A goal or a hold:
  // he goes for it and does not get there.
  const goalY = input.possession === "home" ? 4 : 96;
  const direction = attackDirection(input.possession);
  const targetX = clamp(lerp(input.keeperPosition.x, input.shotTarget.x, 0.68), 34, 66);
  const fieldSideY = goalY - direction * 4.4;

  return {
    playerId: input.keeper.userPlayerId,
    state: "KEEPER_DIVE",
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

function getObliqueShotFactor(ball: TrajectoryPoint, possession: Side) {
  const goalY = possession === "home" ? 4 : 96;
  const lateral = Math.abs(ball.x - 50) * 0.68;
  const depth = Math.abs(ball.y - goalY) * 1.05;
  const cosine = depth / Math.max(0.5, Math.hypot(lateral, depth));
  return 1 / Math.max(0.4, cosine);
}

/**
 * Probability that applyShotError keeps the shot on target, from the same
 * uniform error model (x only; the vertical error rarely decides it).
 */
function estimateShotOnTargetProbability(input: {
  originalTarget: TrajectoryPoint;
  ball: TrajectoryPoint;
  possession: Side;
  distanceToGoal: number;
  pressure: { distance: number; score: number };
  shotType: ShotType;
  accuracy: number;
  /** KS4: share of the normal aim error (skill shots). */
  errorScale?: number;
}) {
  const halfRange =
    getShotErrorRadius(input) *
    (input.errorScale ?? 1) *
    1.05 *
    getObliqueShotFactor(input.ball, input.possession);
  const wideFactor = clamp(Math.abs(input.ball.x - 50) / 42, 0, 1);
  const centre = input.originalTarget.x + (input.ball.x < 50 ? -1 : 1) * wideFactor * 0.45;
  const overlap = Math.max(
    0,
    Math.min(59.5, centre + halfRange) - Math.max(40.5, centre - halfRange),
  );
  return clamp(overlap / Math.max(0.01, 2 * halfRange), 0, 1);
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
    isCrescent: input.skill === EPlayerSkill.CRESCENT_SHOT,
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
  /** logic.md 8.5 TV4: outside-of-the-foot curler. */
  isCrescent?: boolean;
}): {
  style: ShotTrajectoryStyle;
  curveSide: number;
  curveStrength: number;
  longitudinalArc: number;
} {
  const shotDistance = distance(input.from, input.aimTarget);
  const lateralTravel = Math.abs(input.aimTarget.x - input.from.x);
  const shooterWidth = Math.abs(input.from.x - 50);

  if (input.isCrescent) {
    // TV4: it bulges out beyond the far post, then bends back in (a "D").
    const curve = getCrescentCurve({ from: input.from, aim: input.aimTarget });
    return { style: "curve", ...curve, longitudinalArc: 0 };
  }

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

/** logic.md 25.19: how far behind the goal line a missed shot comes to rest. */
const MISSED_SHOT_BEHIND_LINE_UNITS = 2;

/**
 * logic.md 25.19 M1–M3: the depth error of a shot is height, so a miss never
 * stops short in the box: it flies on along its line until it is behind the
 * goal line (over the bar, or wide).
 */
function carryMissBehindGoalLine(
  from: TrajectoryPoint,
  aim: TrajectoryPoint,
  possession: Side,
): TrajectoryPoint {
  const direction = attackDirection(possession);
  const endY = (possession === "home" ? 4 : 96) + direction * MISSED_SHOT_BEHIND_LINE_UNITS;
  if ((aim.y - endY) * direction >= 0) return aim;
  const deltaY = aim.y - from.y;
  if (deltaY * direction <= 0.01) return { x: clamp(aim.x, 2, 98), y: endY };
  const stretch = (endY - from.y) / deltaY;
  return { x: clamp(from.x + (aim.x - from.x) * stretch, 2, 98), y: endY };
}

/** M5: a miss aimed between the posts that did not reach the line went over the bar. */
function isOverTheBar(aim: TrajectoryPoint) {
  return aim.x >= 40.5 && aim.x <= 59.5;
}

function getShotLabel(
  shotType: ShotType,
  outcome: "goal" | "save" | "catch" | "miss",
  distanceToGoal: number,
  overTheBar = false,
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
  return overTheBar ? `${prefix} vot xa ngang` : `${prefix} ra ngoai`;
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

/** logic.md 25.16: the referee ends a half only when neither side has the advantage. */
export const END_OF_HALF_BALANCE = Object.freeze({
  /** E2: a ball this close to either goal line (units) is still a live attack. */
  finalThirdUnits: 30,
  /** E3: a carrier past halfway with this few outfield defenders goal-side is a counter. */
  counterDefenders: 3,
  /** E7: after this much extra time (match minutes) he blows anyway, a penalty apart. */
  maxExtraMinutes: 2,
});

/** Why the referee waits at the end of a half, or null when he can blow (E1–E7). */
function getEndOfHalfBlocker(latestTick: MatchSnapshot): "penalty" | "attack" | null {
  const balance = END_OF_HALF_BALANCE;
  const event = latestTick.highlight?.event;
  const side: Side = latestTick.possession ?? "home";
  const ball = latestTick.ball;
  // E6: a penalty given is always taken.
  if (event === EMatchEvent.PENALTY) return "penalty";
  if (event === EMatchEvent.FOUL && isPenaltyFoul(side, ball)) return "penalty";
  if (latestTick.matchStep !== "play") return null;
  const attackedGoalY = side === "home" ? 4 : 96;
  const depthToAttackedGoal = Math.abs(ball.y - attackedGoalY);
  const depthToNearestGoal = Math.min(Math.abs(ball.y - 4), Math.abs(ball.y - 96));
  // E5: a corner, or a free kick or throw-in in the attacking half / third.
  if (event === EMatchEvent.CORNER_KICK) return "attack";
  if ((event === EMatchEvent.FREE_KICK || event === EMatchEvent.FOUL) && depthToAttackedGoal < 46) {
    return "attack";
  }
  if (event === EMatchEvent.THROW_IN) {
    return depthToAttackedGoal <= balance.finalThirdUnits ? "attack" : null;
  }
  // E4: goal kicks and other restarts in the team's own half are neutral.
  if (event === EMatchEvent.GOAL_KICK) return null;
  // E2: the ball near either goal.
  if (depthToNearestGoal <= balance.finalThirdUnits) return "attack";
  // E3: a counter-attack under way.
  const attackers = side === "home" ? latestTick.homePlayers : latestTick.awayPlayers;
  const defenders = side === "home" ? latestTick.awayPlayers : latestTick.homePlayers;
  const carrier = attackers.find((player) => player.userPlayerId === ball.ownerPlayerId);
  if (carrier && depthToAttackedGoal < 46) {
    const goalSide = defenders.filter(
      (player) =>
        normalizeRole(player.role) !== "GK" &&
        Math.abs(player.y - attackedGoalY) < depthToAttackedGoal,
    ).length;
    if (goalSide <= balance.counterDefenders) return "attack";
  }
  return null;
}

function canBlowForTime(latestTick: MatchSnapshot, secondsOver: number) {
  const blocker = getEndOfHalfBlocker(latestTick);
  if (!blocker) return true;
  if (blocker === "penalty") return false;
  // E7: the clock seconds of two match minutes.
  return secondsOver >= (MATCH_CLOCK_SECONDS / 90) * END_OF_HALF_BALANCE.maxExtraMinutes;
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

  if (
    latestTick.phase === "first_half" &&
    nextSecond >= halfTimeSecond &&
    canBlowForTime(latestTick, nextSecond - halfTimeSecond)
  ) {
    return {
      event: EMatchEvent.FIRST_HALF_END,
      label: "Ket thuc hiep 1",
      matchStep: "half_time",
      phase: "half_time",
    };
  }

  if (
    latestTick.phase === "second_half" &&
    nextSecond >= MATCH_CLOCK_SECONDS &&
    canBlowForTime(latestTick, nextSecond - MATCH_CLOCK_SECONDS)
  ) {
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

/** logic.md 8.3 DS8: the duel geometry that makes a skill move easy or hard. */
function getSkillDribbleDuelContext(input: {
  actor: InternalLineupPlayer;
  defender: InternalLineupPlayer;
  ball: TrajectoryPoint;
  positionState: PositionState;
}) {
  const defenderState = input.positionState.players.get(input.defender.userPlayerId);
  const defenderPosition = getPlayerPosition(input.positionState, input.defender);
  const carrierPosition = getPlayerPosition(input.positionState, input.actor);
  const toCarrier = {
    x: ((carrierPosition.x - defenderPosition.x) * PITCH_WIDTH_METERS) / 100,
    y: ((carrierPosition.y - defenderPosition.y) * PITCH_LENGTH_METERS) / 100,
  };
  const toCarrierLength = Math.hypot(toCarrier.x, toCarrier.y);
  const velocity = {
    x: (Number(defenderState?.vx ?? 0) * PITCH_WIDTH_METERS) / 100,
    y: (Number(defenderState?.vy ?? 0) * PITCH_LENGTH_METERS) / 100,
  };
  const speed = Math.hypot(velocity.x, velocity.y);
  // −1 running away from the carrier at full pace, 1 running at him.
  const momentumToward =
    toCarrierLength > 0.1 && speed > 0.1
      ? ((velocity.x * toCarrier.x + velocity.y * toCarrier.y) / (speed * toCarrierLength)) *
        clamp(speed / 6, 0, 1)
      : 0;
  return {
    ease: getSkillDribbleEase({
      defenderDistanceMeters: pitchDistanceMeters(defenderPosition, input.ball),
      defenderMomentumToward: momentumToward,
      defenderRecovering: input.defender.tackleState?.phase === "recovery",
    }),
  };
}

/**
 * logic.md 8.3 DS2–DS5, DS7: a successful dribble skill takes the carrier past
 * the defender; how far and how cleanly comes from their stats and a roll. The
 * carrier ends the frame exactly there with the ball; the defender lunges and
 * may need the next frame to turn.
 */
function buildSkillDribbleFrame(input: {
  skill: EPlayerSkill.DRIBBLE_MAGIC | EPlayerSkill.LIGHTNING_DRIBBLE;
  actor: InternalLineupPlayer;
  defender: InternalLineupPlayer | null;
  possession: Side;
  ball: TrajectoryPoint;
  aim: TrajectoryPoint;
  positionState: PositionState;
  ease: number;
  actionTick: number;
}) {
  const random = createDeterministicSkillRandom(input.actionTick + 41, input.actor.userPlayerId * 7 + 3);
  const defenderPosition = input.defender
    ? getPlayerPosition(input.positionState, input.defender)
    : null;
  const cleanness = getSkillDribbleCleanness({
    skill: input.skill,
    carrier: input.actor.raw.stats,
    defender: input.defender?.raw.stats ?? null,
    ease: input.ease,
    roll: random(),
  });
  const from = { x: input.ball.x, y: input.ball.y };
  const move = resolveSkillDribbleMove({
    skill: input.skill,
    side: input.possession,
    carrier: from,
    defender: defenderPosition,
    aim: input.aim,
    cleanness,
  });
  const targets = new Map<number, SetPiecePlayerTarget>([
    [
      input.actor.userPlayerId,
      { target: move.end, intent: "run", aiState: "DRIBBLE", exact: true },
    ],
  ]);
  if (input.defender && defenderPosition && move.around) {
    // DS5: a lunge at where the ball was, then (maybe) a frame to turn round.
    const lungeUnits =
      (getBeatenDefenderLungeMeters(input.defender.raw.stats) * 100) / PITCH_LENGTH_METERS;
    targets.set(input.defender.userPlayerId, {
      target: moveToward(defenderPosition, from, lungeUnits),
      intent: "recover",
      aiState: "TACKLE_RECOVERY",
    });
    const turnsSlowly =
      random() <
      getBeatenDefenderTurnSlowChance({
        carrier: input.actor.raw.stats,
        defender: input.defender.raw.stats,
        ease: input.ease,
      });
    const recoveryFrames = turnsSlowly ? 2 : 1;
    input.defender.tackleState = {
      ...(input.defender.tackleState ?? advanceTackleState(null, input.actionTick)),
      phase: "recovery",
      style: "standing",
      targetPlayerId: input.actor.userPlayerId,
      phaseStartedTick: input.actionTick,
      recoveryUntilTick: input.actionTick + recoveryFrames,
      cooldownUntilTick: input.actionTick + recoveryFrames + 1,
      approachTarget: null,
      lastOutcome: "beaten",
    };
  }

  return {
    move,
    cleanness,
    targets,
    ballPath: buildSkillDribbleTrajectory({
      skill: input.skill,
      from,
      move,
      segments: FRAMES_PER_ACTION,
    }),
  };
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
    // logic.md 8.3 DS1: a dribble skill rolls its own stat-based chance.
    chance: activation?.dribbleChance ?? chance,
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

type LooseBallContest = {
  sourceEvent: EMatchEvent;
  loose: LooseBallState;
  ball: TrajectoryPoint;
  /** logic.md 25.37 LB3: the first touch (25.25), applied where he meets the ball. */
  touchOffset?: TrajectoryPoint;
  winner: InternalLineupPlayer | null;
  /** Nearest opponent of the winner, or the earliest player when nobody is there yet. */
  rival: InternalLineupPlayer | null;
  outcome: Extract<
    MatchOutcomeCode,
    "B7" | "B8" | "B9" | "P10" | "AD4" | "AD5" | "AD7" | "A3" | "A4"
  >;
  lastTouchSide: Side;
  /** In front of goal there is no time to control it: shoot or clear at once. */
  playsFirstTime: boolean;
  /** logic.md 25.21: an aerial duel names both players. */
  label?: string;
  /** AD6: the duel ended in a foul. */
  foul?: { offender: InternalLineupPlayer; fouled: InternalLineupPlayer };
  /** AD16: a header away or on travels for longer than a scramble. */
  durationMs?: number;
  /** AD16: the pass was played as completed, the defender won it in the air. */
  passCredit?: PassCredit;
  /** logic.md 8.5 TT2: the contest was a Tank Tackle on the receiver. */
  skill?: EPlayerSkill | null;
};

/** AD16: a header covers about this many metres a second. */
const HEADER_FLIGHT_METERS_PER_SECOND = 14;

function getHeaderFlightMs(from: TrajectoryPoint, to: TrajectoryPoint) {
  return clamp(
    (pitchDistanceMeters(from, to) / HEADER_FLIGHT_METERS_PER_SECOND) * 1000,
    LOOSE_BALL_BALANCE.raceFrameDurationMs,
    1600,
  );
}

/**
 * logic.md 25.21 AD16: the aerial duel where a lofted ball drops, decided from
 * where the flight frame really left everybody (after AD13's runs), so the
 * player who wins it is at the ball on screen.
 */
function resolveAerialDropContest(input: {
  latestTick: MatchSnapshot;
  event: EMatchEvent;
  drop: AerialDrop;
  /** The passing side. */
  side: Side;
  findPlayer: (id: number) => InternalLineupPlayer | null;
  players: InternalLineupPlayer[];
  random: () => number;
  /** Where everybody is now that the ball comes down. */
  positions: PositionState;
}): LooseBallContest | null {
  const receiver = input.findPlayer(Number(input.latestTick.highlight?.secondaryPlayerId));
  if (!receiver || receiver.side !== input.side) return null;
  const landing = { x: input.latestTick.ball.x, y: input.latestTick.ball.y };
  const toDuelPlayer = (player: InternalLineupPlayer): AerialDuelPlayer => {
    const state = input.positions.players.get(player.userPlayerId);
    const stats = player.raw.stats;
    return {
      id: player.userPlayerId,
      position: getPlayerPosition(input.positions, player),
      velocity: { x: Number(state?.vx ?? 0), y: Number(state?.vy ?? 0) },
      speed: stats.speed,
      acceleration: stats.acceleration,
      heading: stats.heading,
      jumping: stats.jumping,
      balance: stats.balance,
      technique: stats.dribbling * 0.6 + stats.lowPass * 0.4,
    };
  };
  const opponents = input.players.filter(
    (player) => player.side !== receiver.side && normalizeRole(player.role) !== "GK",
  );
  const receiverDuel = toDuelPlayer(receiver);
  const receiverGap = distance(receiverDuel.position, landing);
  const duel = resolveAerialDuelAtDrop(
    {
      from: {
        x: Number(input.latestTick.ball.fromX ?? landing.x),
        y: Number(input.latestTick.ball.fromY ?? landing.y),
      },
      landing,
      passStyle: input.latestTick.highlight?.passStyle ?? "long",
      receiver: receiverDuel,
      defenders: opponents.map(toDuelPlayer),
      attackDirection: attackDirection(receiver.side),
      attackBonus: input.drop.attackBonus,
      receiverGap,
      defenderGaps: new Map(
        opponents.map((player) => [
          player.userPlayerId,
          distance(getPlayerPosition(input.positions, player), landing),
        ]),
      ),
    },
    input.random,
  );
  // AD2: nobody gets to it with him: he brings it down as usual (P10, P11).
  if (!duel) return null;
  const defender = input.findPlayer(duel.defenderId);
  if (!defender) return null;
  const defenderGap = distance(getPlayerPosition(input.positions, defender), landing);
  const reach = AERIAL_LANDING_BALANCE.winReach;
  const outcome = duel.outcome;
  // AD11: only a player at the ball can win it; otherwise the race decides.
  if ((outcome === "attack_control" || outcome === "attack_header") && receiverGap > reach) {
    return null;
  }
  if (
    (outcome === "foul_by_attacker" || outcome === "foul_by_defender") &&
    (receiverGap > reach || defenderGap > AERIAL_LANDING_BALANCE.foulReach)
  ) {
    return null;
  }
  const base = {
    sourceEvent: input.event,
    loose: { source: "pass", side: input.side } as LooseBallState,
    ball: landing,
    lastTouchSide: receiver.side,
    playsFirstTime: false,
  };
  const lost: PassCredit = { side: input.side, attempted: 0, completed: -1 };
  const duelLabel = `${defender.shortName} tranh chap bong bong voi ${receiver.shortName}`;
  if (outcome === "defence_clear") {
    // A3 / A4: under a challenge the header goes away, not down.
    const clearance = resolveClearanceTarget({
      from: landing,
      ownGoalY: receiver.side === "home" ? 4 : 96,
      kind: "header",
      quality: clamp(getCornerDefensiveAerialRating(defender) / 115, 0, 1),
      pressure: 0.7,
      random: input.random,
    });
    return {
      ...base,
      loose: { source: "clearance", side: defender.side },
      ball: clearance.target,
      winner: null,
      rival: defender,
      outcome: clearance.result === "C13" ? "A4" : "A3",
      lastTouchSide: defender.side,
      label: `${duelLabel}, danh dau pha bong ${clearance.result === "C13" ? "qua vach" : "ra xa"}`,
      durationMs: getHeaderFlightMs(landing, clearance.target),
      passCredit: lost,
    };
  }
  const knockDown = (by: InternalLineupPlayer): LooseBallContest => ({
    ...base,
    loose: { source: "touch", side: by.side },
    ball: getKnockDownSpot(landing, input.random),
    winner: null,
    rival: by,
    outcome: "AD7",
    lastTouchSide: by.side,
    label: `${receiver.shortName} va ${defender.shortName} tranh chap tren khong, bong roi ra`,
    ...(by.side !== input.side ? { passCredit: lost } : {}),
  });
  if (outcome === "defence_knock_down") return knockDown(defender);
  if (outcome === "defence_keep") {
    // Headed to a team-mate when one is near, else brought down; one who only
    // just gets there can head it, nothing more.
    const balance = AERIAL_LANDING_BALANCE;
    const isLate = duel.defenderSpare < 0 || defenderGap > reach;
    const mate = input.players
      .filter(
        (player) =>
          player.side === defender.side && player.userPlayerId !== defender.userPlayerId,
      )
      .map((player) => ({ player, at: getPlayerPosition(input.positions, player) }))
      .filter((item) => distance(item.at, landing) <= balance.headerToMateRange)
      .sort((left, right) => distance(left.at, landing) - distance(right.at, landing))[0];
    if (isLate && !mate) return knockDown(defender);
    if (mate && (isLate || input.random() < balance.headerToMateShare)) {
      const error = balance.headerToMateError;
      const target = {
        x: clamp(mate.at.x + (input.random() - 0.5) * 2 * error, 3, 97),
        y: clamp(mate.at.y + (input.random() - 0.5) * 2 * error, 3, 97),
      };
      return {
        ...base,
        loose: { source: "touch", side: defender.side },
        ball: target,
        winner: null,
        rival: defender,
        outcome: "AD5",
        lastTouchSide: defender.side,
        label: `${duelLabel}, danh dau cho ${mate.player.shortName}`,
        durationMs: getHeaderFlightMs(landing, target),
        passCredit: lost,
      };
    }
    return {
      ...base,
      winner: defender,
      rival: receiver,
      outcome: "AD5",
      lastTouchSide: defender.side,
      label: `${defender.shortName} thang tranh chap bong bong voi ${receiver.shortName}, khong che bong`,
    };
  }
  const won = `${receiver.shortName} thang tranh chap tren khong voi ${defender.shortName}`;
  switch (outcome) {
    case "attack_control":
      return { ...base, winner: receiver, rival: defender, outcome: "AD4", label: `${won}, khong che bong` };
    case "attack_header":
      // He plays it with his head straight away: the next decision is first time.
      return {
        ...base,
        winner: receiver,
        rival: defender,
        outcome: "AD4",
        playsFirstTime: true,
        label: `${won}, danh dau`,
      };
    case "attack_knock_down":
      return {
        ...base,
        loose: { source: "touch", side: receiver.side },
        ball: getKnockDownSpot(landing, input.random),
        winner: null,
        rival: receiver,
        outcome: "AD7",
        label: `${receiver.shortName} va ${defender.shortName} tranh chap tren khong, bong roi ra`,
      };
    case "foul_by_attacker":
      return {
        ...base,
        winner: null,
        rival: defender,
        outcome: "AD4",
        foul: { offender: receiver, fouled: defender },
        label: `${receiver.shortName} day nguoi khi tranh chap tren khong voi ${defender.shortName}`,
      };
    case "foul_by_defender":
      return {
        ...base,
        winner: null,
        rival: receiver,
        outcome: "AD4",
        foul: { offender: defender, fouled: receiver },
        label: `${defender.shortName} pham loi khi tranh chap tren khong voi ${receiver.shortName}`,
      };
  }
}

const LOOSE_BALL_EVENTS: ReadonlySet<EMatchEvent> = new Set([
  EMatchEvent.PASS,
  EMatchEvent.FREE_KICK,
  EMatchEvent.THROW_IN,
  EMatchEvent.CORNER_KICK,
  EMatchEvent.GOAL_KICK,
  EMatchEvent.GOALKEEPER_SAVE,
  EMatchEvent.BLOCK,
  EMatchEvent.SHOOT,
  EMatchEvent.INTERCEPTION,
  EMatchEvent.SKILL_USED,
  EMatchEvent.TACKLE,
  EMatchEvent.SLIDE_TACKLE,
]);

function getLooseBallState(snapshot: MatchSnapshot): LooseBallState {
  if (snapshot.ball.loose) return snapshot.ball.loose;
  const event = snapshot.highlight?.event;
  const side = snapshot.highlight?.teamSide ?? snapshot.possession ?? "home";
  if (
    event === EMatchEvent.BLOCK ||
    event === EMatchEvent.GOALKEEPER_SAVE ||
    event === EMatchEvent.SHOOT
  ) {
    return { source: "shot", side };
  }
  return {
    source:
      event === EMatchEvent.TACKLE ||
      event === EMatchEvent.SLIDE_TACKLE ||
      event === EMatchEvent.SKILL_USED
        ? "tackle"
        : "pass",
    side,
  };
}

/** P10: how likely the receiver lets the ball run away from his foot. */
export function getHeavyTouchChance(input: {
  /** 0–100 ball control. */
  technique: number;
  opponentDistance: number;
  passLength: number;
  lofted: boolean;
}) {
  const balance = LOOSE_BALL_BALANCE;
  return clamp(
    balance.heavyTouchBase +
      clamp((4 - input.opponentDistance) / 4, 0, 1) * balance.heavyTouchPressure +
      clamp((input.passLength - 25) / 40, 0, 1) * balance.heavyTouchLength +
      (input.lofted ? balance.heavyTouchLofted : 0) +
      ((75 - input.technique) / 100) * balance.heavyTouchTechnique,
    0.003,
    0.16,
  );
}

/** B7–B10 and P10 (logic.md 25.2, 25.4): who gets to a ball without an owner. */
function resolveLooseBallContest(input: {
  latestTick: MatchSnapshot;
  homeLineup: InternalLineupPlayer[];
  awayLineup: InternalLineupPlayer[];
  previousPositionState: PositionState;
  nextTick: number;
}): LooseBallContest | null {
  const { latestTick } = input;
  const event = latestTick.highlight?.event;
  if (event == null || !LOOSE_BALL_EVENTS.has(event)) return null;
  if (latestTick.ball.ownerPlayerId != null) return null;

  const allPlayers = [...input.homeLineup, ...input.awayLineup];
  const findPlayer = (id: number) =>
    allPlayers.find((player) => player.userPlayerId === id) ?? null;
  const racers = toRacePlayers([input.homeLineup, input.awayLineup], input.previousPositionState);
  const loose = getLooseBallState(latestTick);
  const lastTouchSide = latestTick.ball.lastTouchSide ?? loose.side;
  const random = createDeterministicSkillRandom(
    input.nextTick * 37 + 11,
    Math.round(latestTick.ball.x * 10) + 3,
  );
  // logic.md 25.21 AD16: the aerial duel of a lofted ball is played where it drops.
  if (loose.aerialDrop) {
    const aerialContest = resolveAerialDropContest({
      latestTick,
      event,
      drop: loose.aerialDrop,
      side: loose.side,
      findPlayer,
      players: allPlayers,
      random,
      positions: input.previousPositionState,
    });
    if (aerialContest) return aerialContest;
  }

  // A pass that is not misplaced belongs to its receiver: he expects it and
  // steps to it, so an opponent must be clearly earlier to nick it.
  const receiverId = Number(latestTick.highlight?.secondaryPlayerId) || null;
  const isDeliveredPass =
    loose.source === "pass" && !loose.passPending && event !== EMatchEvent.TACKLE;
  const favouriteId = isDeliveredPass ? receiverId : null;
  const landing = { x: latestTick.ball.x, y: latestTick.ball.y };
  const landingArrivals = rankArrivals(racers, landing);
  const favourite = landingArrivals.find((item) => item.player.id === favouriteId) ?? null;
  // logic.md 25.21 AD11: a lofted ball that comes down beyond him bounces on;
  // he chases it instead of having it pulled back to his feet.
  const droppingStyle = latestTick.highlight?.passStyle;
  const isShortOfDroppingBall =
    favourite != null &&
    loose.source === "pass" &&
    droppingStyle != null &&
    isLoftedPassStyle(droppingStyle) &&
    getAlongFlightMeters(latestTick, favourite.player.position) < -LOFTED_SHORT_OF_BALL_METERS;
  // logic.md 8.3 EE9: an Eagle Eye ball drops onto the forward's run.
  const isEagleEyeBall =
    isDeliveredPass && latestTick.highlight?.skill === EPlayerSkill.EAGLE_EYE;
  const favouriteWindowSeconds = isEagleEyeBall
    ? EAGLE_EYE_BALANCE.receiverWindowSeconds
    : LOOSE_BALL_BALANCE.controlWindowSeconds;
  const favouriteIsThere =
    favourite != null &&
    favourite.seconds <= favouriteWindowSeconds &&
    !isShortOfDroppingBall;
  // logic.md 25.23 BF7: a ball nobody reaches rolls on and keeps its remaining pace.
  const advanced = favouriteIsThere ? null : advanceLooseBallWithSpeed(latestTick);
  const ball = advanced?.point ?? landing;
  const arrivals = favouriteIsThere ? landingArrivals : rankArrivals(racers, ball);
  const race: RaceOutcome = resolveBallRace({
    arrivals,
    point: ball,
    windowSeconds: favouriteIsThere ? favouriteWindowSeconds : LOOSE_BALL_BALANCE.controlWindowSeconds,
    favouriteId,
    favouriteSeconds: isEagleEyeBall
      ? EAGLE_EYE_BALANCE.receiverPrioritySeconds
      : LOOSE_BALL_BALANCE.receiverPrioritySeconds,
    random,
  });

  if (race.kind === "none" || race.kind === "spill") {
    const spill = race.kind === "spill";
    const nearest = spill ? race.contesters[0] : arrivals[0]?.player;
    if (!nearest) return null;
    const angle = random() * Math.PI * 2;
    const spillDistance = 2 + random() * 3;
    return {
      sourceEvent: event,
      loose: spill
        ? { source: "touch", side: nearest.side }
        : advanced?.rollSpeed != null
          ? { ...loose, rollSpeed: advanced.rollSpeed }
          : loose,
      ball: spill
        ? {
            x: clamp(ball.x + Math.cos(angle) * spillDistance, 2, 98),
            y: clamp(ball.y + Math.sin(angle) * spillDistance, 2, 98),
          }
        : ball,
      winner: null,
      rival: findPlayer(nearest.id),
      outcome: spill ? "B8" : "B9",
      lastTouchSide: spill ? race.contesters[random() < 0.5 ? 0 : 1].side : lastTouchSide,
      playsFirstTime: false,
    };
  }

  const winner = findPlayer(race.winner.id);
  if (!winner) return null;
  const rival = race.loser ? findPlayer(race.loser.id) : null;
  const winnerArrival = arrivals.find((item) => item.player.id === race.winner.id);
  const rivalArrival =
    arrivals.find((item) => item.player.side !== winner.side && !item.player.isGoalkeeper) ?? null;

  // logic.md 8.5 TT2: a charged tank steps through the receiver's first touch.
  const tank =
    loose.source === "pass" &&
    favouriteId === winner.userPlayerId &&
    normalizeRole(winner.role) !== "GK" &&
    rivalArrival != null &&
    rivalArrival.seconds <= TANK_RECEIVE_BALANCE.maxSeconds
      ? findPlayer(rivalArrival.player.id)
      : null;
  if (
    tank &&
    getChargedSkill(tank, "tackle") === EPlayerSkill.TANK_TACKLE &&
    random() < TANK_RECEIVE_BALANCE.attemptChance
  ) {
    consumeSkillCharge(tank, EPlayerSkill.TANK_TACKLE);
    const steals =
      random() <
      getTankReceiveStealChance({
        tackle: tank.raw.stats.tackle,
        receiverControl: (winner.raw.stats.dribbling + winner.raw.stats.balance) / 2,
      });
    const tankLabel = `${tank.shortName} dung ${getSkillLabel(EPlayerSkill.TANK_TACKLE)}`;
    if (steals) {
      return {
        sourceEvent: event,
        // The pass state stays, so the pass is counted as not completed.
        loose,
        ball: landing,
        winner: tank,
        rival: winner,
        outcome: "B7",
        lastTouchSide: tank.side,
        playsFirstTime: false,
        label: `${tankLabel} cuop bong cua ${winner.shortName}`,
        skill: EPlayerSkill.TANK_TACKLE,
      };
    }
    const angle = random() * Math.PI * 2;
    const knock = 2 + random() * 3;
    return {
      sourceEvent: event,
      loose: { source: "tackle", side: tank.side },
      ball: {
        x: clamp(landing.x + Math.cos(angle) * knock, 2, 98),
        y: clamp(landing.y + Math.sin(angle) * knock, 2, 98),
      },
      winner: null,
      rival: tank,
      outcome: "B8",
      lastTouchSide: tank.side,
      playsFirstTime: false,
      label: `${tankLabel} huc ${winner.shortName}, bong bat ra`,
      skill: EPlayerSkill.TANK_TACKLE,
    };
  }

  const landingStyle = latestTick.highlight?.passStyle;
  // logic.md 25.21 LP3: whoever brings down a dropping lofted ball needs a good touch.
  const isDroppingBall =
    loose.source === "pass" && landingStyle != null && isLoftedPassStyle(landingStyle);
  // logic.md 8.3 EE9: the Eagle Eye ball near goal is struck first time: the
  // strike is his touch (its error is the shot's), there is no control to fail.
  const strikesEagleEyeBall =
    isEagleEyeBall &&
    favouriteId === winner.userPlayerId &&
    distanceToAttackingGoal(winner.side, landing) <= EAGLE_EYE_BALANCE.maxGoalMeters;
  if (
    (favouriteId === winner.userPlayerId || isDroppingBall) &&
    normalizeRole(winner.role) !== "GK" &&
    !strikesEagleEyeBall
  ) {
    const from = {
      x: Number(latestTick.ball.fromX ?? landing.x),
      y: Number(latestTick.ball.fromY ?? landing.y),
    };
    const style = landingStyle;
    const chance = isDroppingBall
      ? getDroppingBallTouchFailChance({
          passLengthMeters: pitchDistanceMeters(from, landing),
          pressure: clamp((6 - (rivalArrival?.distance ?? 99)) / 6, 0, 1),
          dribbling: winner.raw.stats.dribbling,
          lowPass: winner.raw.stats.lowPass,
          balance: winner.raw.stats.balance,
          heading: winner.raw.stats.heading,
        })
      : getHeavyTouchChance({
          technique: winner.raw.stats.dribbling * 0.6 + winner.raw.stats.lowPass * 0.4,
          opponentDistance: rivalArrival?.distance ?? 99,
          passLength: distance(from, landing),
          lofted: style != null && isLoftedPassStyle(style),
        });
    if (random() < chance) {
      return {
        sourceEvent: event,
        loose: { source: "touch", side: winner.side },
        ball: resolveHeavyTouch({
          at: landing,
          heading: { x: landing.x - from.x, y: landing.y - from.y },
          random,
        }),
        winner: null,
        rival: winner,
        outcome: "P10",
        lastTouchSide: winner.side,
        playsFirstTime: false,
      };
    }
  }

  const opponentIsClose =
    (rivalArrival?.seconds ?? 9) <= LOOSE_BALL_BALANCE.firstTimePressureSeconds;
  const isKeeper = normalizeRole(winner.role) === "GK";
  const reachesItNow =
    (winnerArrival?.distance ?? 99) <= LOOSE_BALL_BALANCE.firstTimeReach && !isKeeper;
  const attackingGoalSide = oppositeSide(winner.side);
  const canFinish =
    distanceToAttackingGoal(winner.side, ball) <= LOOSE_BALL_BALANCE.firstTimeShotMeters &&
    isInGoalZone(attackingGoalSide, ball);
  const mustClear =
    opponentIsClose &&
    loose.source !== "pass" &&
    isInGoalZone(winner.side, ball) &&
    getDepthFromOwnGoal(winner.side, ball) <= LOOSE_BALL_BALANCE.firstTimeClearDepth;

  const playsFirstTime =
      (reachesItNow && loose.source !== "pass" && (canFinish || mustClear)) ||
      // EE3: an Eagle Eye pass near goal is hit first time (EE6 passes further
      // out are played normally).
      (favouriteIsThere &&
        favouriteId === winner.userPlayerId &&
        !isKeeper &&
        latestTick.highlight?.skill === EPlayerSkill.EAGLE_EYE &&
        distanceToAttackingGoal(winner.side, landing) <= EAGLE_EYE_BALANCE.maxGoalMeters) ||
      (favouriteIsThere &&
        favouriteId === winner.userPlayerId &&
        !isKeeper &&
        random() <
          getFirstTouchPlayChance({
            passStyle: latestTick.highlight?.passStyle,
            isCombination: latestTick.highlight?.combination != null,
            isOpponentClose: opponentIsClose,
            goalMeters: distanceToAttackingGoal(winner.side, landing),
            technique: (winner.raw.stats.dribbling * 0.5 + winner.raw.stats.lowPass * 0.5) / 100,
            heading: winner.raw.stats.heading,
          }));
  // logic.md 25.25 F1–F6: a clean receive is a directional first touch, so the
  // receiver and the ball keep moving instead of standing still for a frame.
  const takesDirectionalTouch =
    loose.source === "pass" &&
    race.kind !== "duel" &&
    favouriteIsThere &&
    favouriteId === winner.userPlayerId &&
    !isKeeper &&
    !playsFirstTime;
  const receiverState = input.previousPositionState.players.get(winner.userPlayerId);
  const touchedBall =
    takesDirectionalTouch && receiverState
      ? resolveReceiveTouch({
          landing,
          from: {
            x: Number(latestTick.ball.fromX ?? landing.x),
            y: Number(latestTick.ball.fromY ?? landing.y),
          },
          receiver: receiverState,
          nearestOpponent: findNearestOpponentPoint(
            winner.side === "home" ? input.awayLineup : input.homeLineup,
            input.previousPositionState,
            landing,
          ),
          attackDirection: attackDirection(winner.side),
          technique:
            winner.raw.stats.dribbling * 0.5 +
            winner.raw.stats.balance * 0.28 +
            winner.raw.stats.lowPass * 0.22,
          random: createDeterministicSkillRandom(input.nextTick * 59 + 23, winner.userPlayerId),
        })
      : ball;

  return {
    sourceEvent: event,
    loose,
    ball: touchedBall,
    ...(touchedBall !== ball
      ? { touchOffset: { x: touchedBall.x - ball.x, y: touchedBall.y - ball.y } }
      : {}),
    winner,
    rival,
    outcome: race.kind === "duel" ? "B8" : "B7",
    lastTouchSide: winner.side,
    playsFirstTime,
  };
}

/** logic.md 25.25: how a clean receive moves the ball on with the first touch. */
export const RECEIVE_TOUCH_BALANCE = Object.freeze({
  /** F4: chance of a directional touch, poor and pressed … good and free. */
  minDirectionalChance: 0.72,
  maxDirectionalChance: 0.95,
  /** F3: touch length (metres) when pressed … with space. */
  shortTouchMeters: 0.6,
  longTouchMeters: 2.2,
  /** An opponent this close (metres) presses the touch fully… */
  pressMeters: 2.5,
  /** …from this far the receiver has all the space he wants. */
  spaceMeters: 9,
  /** F4: direction error (degrees): always, plus up to this for poor technique under pressure. */
  baseErrorDegrees: 8,
  extraErrorDegrees: 30,
  /** F4: the touch length varies by up to this share. */
  lengthJitter: 0.15,
  /** A dead stop still moves the ball this little (metres). */
  deadStopMeters: 0.25,
  /** F2 weights: ball momentum, attacking direction, own run, away from the opponent. */
  passWeight: 0.6,
  forwardWeight: 0.5,
  runWeight: 0.6,
  awayWeight: 1.4,
  /** F6: the ball stays this far inside the lines (pitch units). */
  edgeUnits: 3,
  /** F1: he aims this far (pitch units, at most) beyond the touched ball. */
  strideLeadUnits: 3,
});

function findNearestOpponentPoint(
  opponents: InternalLineupPlayer[],
  positionState: PositionState,
  point: TrajectoryPoint,
): TrajectoryPoint | null {
  let nearest: TrajectoryPoint | null = null;
  let nearestMeters = Number.POSITIVE_INFINITY;
  for (const opponent of opponents) {
    const position = positionState.players.get(opponent.userPlayerId);
    if (!position) continue;
    const meters = Math.hypot((position.x - point.x) * 0.68, (position.y - point.y) * 1.05);
    if (meters < nearestMeters) {
      nearestMeters = meters;
      nearest = { x: position.x, y: position.y };
    }
  }
  return nearest;
}

/**
 * logic.md 25.25 F1–F6: where the receiver's first touch puts the ball. The
 * direction weighs the ball's momentum, the attacking direction, his own run
 * and the way away from the nearest opponent; space makes the touch longer,
 * technique and space make it more often clean and closer to the intended line.
 */
export function resolveReceiveTouch(input: {
  landing: TrajectoryPoint;
  from: TrajectoryPoint;
  receiver: { x: number; y: number; vx: number; vy: number };
  nearestOpponent: TrajectoryPoint | null;
  attackDirection: number;
  /** 0–100 ball control. */
  technique: number;
  random: () => number;
}): TrajectoryPoint {
  const balance = RECEIVE_TOUCH_BALANCE;
  const toMeters = (vector: { x: number; y: number }) => ({ x: vector.x * 0.68, y: vector.y * 1.05 });
  const unit = (vector: { x: number; y: number }) => {
    const length = Math.hypot(vector.x, vector.y);
    return length > 1e-6 ? { x: vector.x / length, y: vector.y / length } : { x: 0, y: 0 };
  };
  const passDirection = unit(
    toMeters({ x: input.landing.x - input.from.x, y: input.landing.y - input.from.y }),
  );
  const forward = { x: 0, y: Math.sign(input.attackDirection) || 1 };
  const run = toMeters({ x: input.receiver.vx, y: input.receiver.vy });
  const runShare = clamp(Math.hypot(run.x, run.y) / 6, 0, 1);
  const runDirection = unit(run);
  const opponentMeters = input.nearestOpponent
    ? Math.hypot(
        (input.nearestOpponent.x - input.landing.x) * 0.68,
        (input.nearestOpponent.y - input.landing.y) * 1.05,
      )
    : Number.POSITIVE_INFINITY;
  const space = clamp(
    (opponentMeters - balance.pressMeters) / (balance.spaceMeters - balance.pressMeters),
    0,
    1,
  );
  const away = input.nearestOpponent
    ? unit(
        toMeters({
          x: input.landing.x - input.nearestOpponent.x,
          y: input.landing.y - input.nearestOpponent.y,
        }),
      )
    : { x: 0, y: 0 };
  const awayWeight = balance.awayWeight * (1 - space);
  let direction = unit({
    x:
      passDirection.x * balance.passWeight +
      forward.x * balance.forwardWeight +
      runDirection.x * balance.runWeight * runShare +
      away.x * awayWeight,
    y:
      passDirection.y * balance.passWeight +
      forward.y * balance.forwardWeight +
      runDirection.y * balance.runWeight * runShare +
      away.y * awayWeight,
  });
  if (direction.x === 0 && direction.y === 0) direction = forward;

  const skill = clamp(input.technique / 100, 0, 1);
  const directionalChance = lerp(
    balance.minDirectionalChance,
    balance.maxDirectionalChance,
    0.5 * skill + 0.5 * space,
  );
  let meters: number;
  if (input.random() < directionalChance) {
    const errorDegrees =
      balance.baseErrorDegrees + balance.extraErrorDegrees * (1 - skill) * (0.5 + 0.5 * (1 - space));
    const angle = ((input.random() * 2 - 1) * errorDegrees * Math.PI) / 180;
    direction = {
      x: direction.x * Math.cos(angle) - direction.y * Math.sin(angle),
      y: direction.x * Math.sin(angle) + direction.y * Math.cos(angle),
    };
    meters =
      lerp(balance.shortTouchMeters, balance.longTouchMeters, space) *
      (1 + (input.random() * 2 - 1) * balance.lengthJitter);
  } else {
    meters = balance.deadStopMeters;
  }

  return {
    x: clamp(input.landing.x + (direction.x * meters) / 0.68, balance.edgeUnits, 100 - balance.edgeUnits),
    y: clamp(input.landing.y + (direction.y * meters) / 1.05, balance.edgeUnits, 100 - balance.edgeUnits),
  };
}

export const FIRST_TOUCH_BALANCE = Object.freeze({
  finishMeters: 17,
  finishChance: 0.85,
  combinationChance: 0.42,
  pressedBase: 0.1,
  pressedTechnique: 0.4,
  freeChance: 0.04,
  /** LP4: up to +15 % (heading 85+) to head or chest a pressed lofted ball on. */
  loftedLayOffHeading: 0.5,
});

/** N40–N42: does the receiver skip the controlling touch? */
export function getFirstTouchPlayChance(input: {
  passStyle?: PassStyle;
  isCombination: boolean;
  isOpponentClose: boolean;
  goalMeters: number;
  technique: number;
  /** 0–100; logic.md 25.21 LP4: a lofted ball can be headed or chested on at once. */
  heading?: number;
}) {
  const balance = FIRST_TOUCH_BALANCE;
  const isDelivery = input.passStyle === "cross" || input.passStyle === "cut_back";
  if (isDelivery && input.goalMeters <= balance.finishMeters) return balance.finishChance;
  if (input.isCombination) return balance.combinationChance;
  const loftedLayOff =
    input.isOpponentClose &&
    input.heading != null &&
    input.passStyle != null &&
    isLoftedPassStyle(input.passStyle)
      ? clamp((input.heading - 55) / 100, 0, 0.3) * balance.loftedLayOffHeading
      : 0;
  return input.isOpponentClose
    ? balance.pressedBase +
        clamp(input.technique - 0.5, 0, 0.5) * balance.pressedTechnique +
        loftedLayOff
    : balance.freeChance;
}

/** Frames in which the ball is dead and the players take up their positions. */
/**
 * logic.md 25.34 BU1 / BU2: on the frame the team wins the ball its
 * midfielders offer short options at once instead of running to the attacking
 * shape; the carrier's first decision then replaces these intents.
 */
function getRecoverySupportIntents(input: {
  matchStep: MatchStep;
  possession: Side;
  ball: TrajectoryPoint;
  ballOwner: InternalLineupPlayer;
  homeLineup: InternalLineupPlayer[];
  awayLineup: InternalLineupPlayer[];
  tick: number;
  highlight: MatchSnapshot["highlight"];
  setPieceTargetsOverride?: Map<number, SetPiecePlayerTarget>;
  positionState: PositionState;
}): AttackingIntent[] {
  if (
    input.matchStep !== "play" ||
    isRestartSetupEvent(input.highlight.event) ||
    (input.setPieceTargetsOverride?.size ?? 0) > 0
  ) {
    return [];
  }
  const team = input.possession === "home" ? input.homeLineup : input.awayLineup;
  const opponents = input.possession === "home" ? input.awayLineup : input.homeLineup;
  const ownsBall = input.ballOwner.side === input.possession;
  const plans = planRecoverySupport({
    side: input.possession,
    ball: input.ball,
    carrierId: ownsBall ? input.ballOwner.userPlayerId : -1,
    carrierRole: ownsBall ? input.ballOwner.role : undefined,
    players: team
      .filter((player) => normalizeRole(player.role) !== "GK")
      .map((player) => ({
        id: player.userPlayerId,
        role: player.role,
        position: getPlayerPosition(input.positionState, player),
        formationAnchor: player.anchors,
        awareness: getAttackAwarenessShare(player),
      })),
    opponents: opponents.map((player) => getPlayerPosition(input.positionState, player)),
    random: (playerId) => createDeterministicSkillRandom(input.tick * 71 + 13, playerId)(),
  });
  return plans.map(
    (plan): AttackingIntent => ({
      playerId: plan.playerId,
      runType: "SUPPORT",
      communication: "offer_support",
      target: plan.target,
      priority: plan.duty === "connector" ? 88 : plan.duty === "anchor" ? 84 : 70,
      expiresAtTick: input.tick + RECOVERY_SUPPORT_BALANCE.holdTicks,
      supportRole: plan.duty === "advanced" ? "ForwardOption" : "BallSupport",
      midfieldDuty: plan.duty,
      isUrgent: plan.urgent,
    }),
  );
}

function isRestartSetupEvent(event: EMatchEvent | null) {
  return (
    isOutOfPlayRestartEvent(event) ||
    event === EMatchEvent.FREE_KICK ||
    event === EMatchEvent.PENALTY
  );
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
    event === EMatchEvent.INTERCEPTION ||
    event === EMatchEvent.SHOOT;
  if (!canRollOut) return current;

  const projected = advanceLooseBall(snapshot);
  return isOutOfPlayBall(projected) ? projected : current;
}

function resolveOutOfPlayEvent(input: {
  latestTick: MatchSnapshot;
  homeLineup: InternalLineupPlayer[];
  awayLineup: InternalLineupPlayer[];
  positionState: PositionState;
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
    input.latestTick.ball.lastTouchSide ??
    keeperTouchSide ??
    input.latestTick.highlight?.teamSide ??
    input.latestTick.possession ??
    "home";

  if (ball.y <= 4.2 || ball.y >= 95.8) {
    const defendingGoalSide: Side = ball.y <= 4.2 ? "away" : "home";
    const attackingSide: Side = defendingGoalSide === "home" ? "away" : "home";
    const isCorner = lastTouchSide === defendingGoalSide;
    const restartSide = isCorner ? attackingSide : defendingGoalSide;
    const spot = isCorner
      ? { x: ball.x < 50 ? 4 : 96, y: defendingGoalSide === "away" ? 4 : 96 }
      : { x: 50, y: defendingGoalSide === "away" ? 9 : 91 };
    const taker = isCorner
      ? // logic.md 8.2 AC6: the team's specialist crosser takes the corners.
        (allLineups[restartSide].find(
          (player) => player.role !== "GK" && player.raw.skills.includes(EPlayerSkill.ARC_CROSS),
        ) ??
        findNearestPlayer(
          allLineups[restartSide],
          spot,
          (player) => player.role !== "GK",
          input.positionState,
        ) ??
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
      findNearestPlayer(
        allLineups[restartSide],
        spot,
        (player) => player.role !== "GK",
        input.positionState,
      ) ?? allLineups[restartSide][0];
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
  passStyle: PassStyle;
  variant: string;
  /** Crossed into the box: the next frame resolves the aerial duel. */
  isCornerCross: boolean;
  outcome?: MatchOutcomeCode;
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
  const spot = { x: input.latestTick.ball.x, y: input.latestTick.ball.y };
  const attackers = toRestartPlayers(lineup, input.previousPositionState);
  const defenders = toRestartPlayers(opponentLineup, input.previousPositionState);
  const random = createDeterministicSkillRandom(input.nextTick * 67 + 29, taker.userPlayerId);
  const findPlayer = (id: number) => lineup.find((player) => player.userPlayerId === id) ?? taker;

  if (deadBallEvent === EMatchEvent.CORNER_KICK) {
    const shortOption = assignCornerRoles({
      attacking: lineup,
      defending: opponentLineup,
      possession,
      ball: spot,
      takerId: taker.userPlayerId,
      positionState: input.previousPositionState,
    }).attackers.find((item) => item.short)?.player;
    const shortPosition = shortOption
      ? getPlayerPosition(input.previousPositionState, shortOption)
      : null;
    if (
      shortOption &&
      shortPosition &&
      distance(shortPosition, spot) <= 24 &&
      shouldPlayShortCorner({ option: shortPosition, defenders, random })
    ) {
      return {
        event: EMatchEvent.PASS,
        deadBallEvent,
        label: `${taker.shortName} choi bong ngan tu goc san cho ${shortOption.shortName}`,
        possession,
        taker,
        receiver: shortOption,
        target: shortPosition,
        passStyle: "short",
        variant: "short",
        isCornerCross: false,
      };
    }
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
      passStyle: "cross",
      variant: "cross",
      isCornerCross: true,
    };
  }

  if (deadBallEvent === EMatchEvent.GOAL_KICK) {
    const goalKick = chooseGoalKick({
      spot,
      direction,
      attackers,
      defenders,
      takerId: taker.userPlayerId,
      directness: lineup.find((player) => player.teamTactics)?.teamTactics?.directness ?? 0.5,
      random,
    });
    const receiver = goalKick ? findPlayer(goalKick.receiverId) : taker;
    const isLong = goalKick?.kind === "long";
    return {
      event: EMatchEvent.PASS,
      deadBallEvent,
      label: `${taker.shortName} ${
        isLong ? "phat bong dai len cho" : "phat bong ngan cho"
      } ${receiver.shortName}`,
      possession,
      taker,
      receiver,
      target: goalKick?.target ?? spot,
      passStyle: isLong ? "long" : "short",
      variant: goalKick?.kind ?? "short",
      isCornerCross: false,
      outcome: "T2",
    };
  }

  const throwIn = chooseThrowIn({
    spot,
    direction,
    attackers,
    defenders,
    takerId: taker.userPlayerId,
    random,
  });
  const receiver = throwIn ? findPlayer(throwIn.receiverId) : taker;
  const throwLabel =
    throwIn?.kind === "long"
      ? "nem bien xa vao vong cam cho"
      : throwIn?.kind === "line"
        ? "nem doc bien cho"
        : throwIn?.kind === "back"
          ? "nem bien ve cho"
          : "nem bien cho";
  return {
    event: EMatchEvent.PASS,
    deadBallEvent,
    label: `${taker.shortName} ${throwLabel} ${receiver.shortName}`,
    possession,
    taker,
    receiver,
    target: throwIn?.target ?? spot,
    passStyle: throwIn?.kind === "long" ? "cross" : "short",
    variant: throwIn?.kind ?? "short",
    isCornerCross: false,
    outcome: "T1",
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
    (intendedReceiver?.userPlayerId === attacker.userPlayerId ? 12 : 0) +
    // logic.md 8.2 AC6: an Arc Cross corner is whipped onto the runner.
    (input.latestTick.highlight?.skill === EPlayerSkill.ARC_CROSS
      ? ARC_CROSS_BALANCE.cornerDuelBonus
      : 0);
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

  const ownGoalY = possession === "home" ? 4 : 96;
  const keeperClaim = resolveKeeperAerialClaim({
    keeper,
    keeperPosition: getPlayerPosition(input.previousPositionState, keeper),
    landing: deliveryPoint,
    ownGoalY,
    crowd: 3,
    random: createDeterministicSkillRandom(input.nextTick * 53 + 5, keeper.userPlayerId),
  });
  if (keeperClaim) {
    return {
      event: EMatchEvent.INTERCEPTION,
      outcome: keeperClaim.outcome,
      label: keeperClaim.caught
        ? `${keeper.shortName} lao ra bat bong bong`
        : `${keeper.shortName} dam bong ra xa`,
      actor: keeper,
      secondaryPlayerId: attacker.userPlayerId,
      possession: keeper.side,
      target: keeperClaim.target,
      ballPath: pathBetween(deliveryPoint, keeperClaim.target),
      nextOwner: keeper,
      isGoal: false,
      keeperAction: {
        playerId: keeper.userPlayerId,
        state: "KEEPER_CATCH",
        target: deliveryPoint,
        outcome: "catch",
      },
      forceAttachBall: keeperClaim.caught,
      forceLooseBall: !keeperClaim.caught,
      loose: { source: "clearance", side: keeper.side },
      durationMsOverride: CORNER_FINISH_FRAME_DURATION_MS,
      payload: { cornerOutcome: keeperClaim.caught ? "keeper_claim" : "keeper_punch" },
    };
  }

  if (nearestDefender && defenderScore + duelRoll * 18 > attackerScore + 8) {
    // A3 / A4: headed away, behind or into touch; the second ball is open.
    const clearance = resolveClearanceTarget({
      from: deliveryPoint,
      ownGoalY,
      kind: "header",
      quality: getCornerDefensiveAerialRating(nearestDefender.player) / 110,
      pressure: 0.6,
      random: createDeterministicSkillRandom(
        input.nextTick * 43 + 7,
        nearestDefender.player.userPlayerId,
      ),
    });
    const clearTarget = clearance.target;

    return {
      event: EMatchEvent.INTERCEPTION,
      outcome: clearance.result === "C13" ? "A4" : "A3",
      forceLooseBall: true,
      loose: { source: "clearance", side: nearestDefender.player.side },
      label: `${nearestDefender.player.shortName} danh dau pha bong tu phat goc`,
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
    attacker.raw.stats.heading * 0.28 +
    attacker.raw.stats.jumping * 0.14 +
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
  const parry =
    isKeeperSave && !isCaught
      ? resolveKeeperParry({
          shotTarget: targetSelection.metadata.finalTargetAfterError,
          savePoint,
          goalY: ownGoalY,
          handling: getKeeperHandling(keeper),
          random,
        })
      : null;
  const woodwork = isKeeperSave
    ? null
    : resolveWoodwork({
        aim: targetSelection.metadata.finalTargetAfterError,
        goalY: ownGoalY,
        random,
      });
  const keeperAction = isKeeperSave
    ? buildKeeperReactionAction({
        keeper,
        keeperPosition,
        shotTarget: savePoint,
        possession,
        outcome: isCaught ? "catch" : "parry",
      })
    : keeperDive;
  // logic.md 25.19 M2: a header that misses goes behind too.
  const missEnd =
    isKeeperSave || woodwork
      ? null
      : carryMissBehindGoalLine(
          deliveryPoint,
          targetSelection.metadata.finalTargetAfterError,
          possession,
        );
  const target = isKeeperSave
    ? (parry?.target ?? savePoint)
    : (woodwork?.target ?? missEnd ?? targetSelection.metadata.finalTargetAfterError);

  return {
    event: isKeeperSave ? EMatchEvent.GOALKEEPER_SAVE : EMatchEvent.SHOOT,
    outcome: parry?.outcome ?? woodwork?.outcome,
    forceLooseBall: !isCaught,
    loose: { source: "shot", side: possession },
    label: isCaught
      ? `${keeper.shortName} bat gon cu danh dau tu phat goc`
      : isKeeperSave
        ? `${keeper.shortName} bay nguoi can pha cu danh dau${getParryLabel(parry?.outcome)}`
        : woodwork
          ? `${attacker.shortName} danh dau trung cot doc`
          : `${attacker.shortName} danh dau tu phat goc ra ngoai`,
    actor: isKeeperSave ? keeper : attacker,
    secondaryPlayerId: isKeeperSave ? attacker.userPlayerId : keeper.userPlayerId,
    possession: isKeeperSave ? keeper.side : possession,
    target,
    ballPath: buildShotBallPath({
      from: deliveryPoint,
      aimTarget: woodwork?.post ?? missEnd ?? targetSelection.metadata.finalTargetAfterError,
      impactTarget: isKeeperSave ? savePoint : woodwork?.post,
      endTarget: target,
      possession,
      outcome: isKeeperSave || woodwork ? "save" : "miss",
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

/** logic.md 5.0: heading decides the aerial duel; the role adds less now that heading is real. */
function getCornerAerialRating(player: InternalLineupPlayer) {
  const role = normalizeRole(player.role);
  return (
    player.raw.stats.heading * 0.32 +
    player.raw.stats.jumping * 0.26 +
    player.raw.stats.balance * 0.16 +
    player.raw.stats.speed * 0.08 +
    player.raw.stats.acceleration * 0.08 +
    player.raw.stats.stamina * 0.06 +
    (role === "ST" ? 8 : role === "CB" ? 6 : role === "CM" ? 3 : 0)
  );
}

function getCornerDefensiveAerialRating(player: InternalLineupPlayer) {
  const role = normalizeRole(player.role);
  return (
    player.raw.stats.heading * 0.24 +
    player.raw.stats.jumping * 0.22 +
    player.raw.stats.tackle * 0.16 +
    player.raw.stats.balance * 0.12 +
    player.raw.stats.speed * 0.08 +
    player.raw.stats.acceleration * 0.06 +
    player.raw.stats.stamina * 0.02 +
    (role === "CB" ? 10 : role === "FB" ? 5 : role === "DM" ? 4 : 0)
  );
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
  positionState: PositionState;
}) {
  const setupTargets = getCornerKickSetupTargets({
    attacking: input.attacking,
    defending: input.defending,
    possession: input.possession,
    ball: input.ball,
    takerId: input.takerId,
    positionState: input.positionState,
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

  const goalY = input.possession === "home" ? 4 : 96;
  input.defending.forEach((player) => {
    if (normalizeRole(player.role) !== "GK") return;
    targets.set(player.userPlayerId, {
      target: {
        x: clamp(lerp(50, input.target.x, 0.22), 42, 58),
        y: clamp(goalY - direction * 3.2, 5, 95),
      },
      intent: "anchor",
      aiState: "KEEPER_HOLD",
    });
  });
  // Markers track their man's run, staying goal-side; zonal defenders step
  // toward the delivery; outlets stay where they are (plan.md Phase 7).
  const roles = assignCornerRoles({
    attacking: input.attacking,
    defending: input.defending,
    possession: input.possession,
    ball: input.ball,
    takerId: input.takerId,
    positionState: input.positionState,
  });
  roles.markers.forEach(({ player, attackerId }) => {
    const run = targets.get(attackerId)?.target ?? input.target;
    targets.set(player.userPlayerId, {
      target: { x: clamp(run.x + (run.x < 50 ? 0.8 : -0.8), 6, 94), y: clamp(run.y + direction * 1.4, 5, 95) },
      intent: "mark",
      aiState: "MARK_MAN",
    });
  });
  roles.zonal.forEach(({ player, slot }) =>
    targets.set(player.userPlayerId, {
      target: {
        x: lerp(slot.x, input.target.x, 0.3),
        y: lerp(slot.y, clamp(input.target.y + direction * 1, 5, 95), 0.3),
      },
      intent: "cover",
      aiState: "COVER_SPACE",
    }),
  );

  return targets;
}

function getPenaltyKickSetupTargets(input: {
  attacking: InternalLineupPlayer[];
  defending: InternalLineupPlayer[];
  possession: Side;
  spot: TrajectoryPoint;
  takerId: number;
  keeperId: number;
  positionState: PositionState;
}) {
  const direction = attackDirection(input.possession);
  const goalY = input.possession === "home" ? 4 : 96;
  const targets = toSetPieceTargets(
    planPenalty({
      spot: input.spot,
      direction,
      attackers: toRestartPlayers(input.attacking, input.positionState),
      defenders: toRestartPlayers(input.defending, input.positionState),
      takerId: input.takerId,
      keeperId: input.keeperId,
    }),
  );
  targets.set(input.keeperId, {
    target: { x: 50, y: clamp(goalY - direction * 1.25, 5, 95) },
    intent: "anchor",
    aiState: "KEEPER_HOLD",
  });
  return targets;
}

const RESTART_ROLE_BEHAVIOUR: Record<
  RestartRole,
  Pick<SetPiecePlayerTarget, "intent" | "aiState">
> = {
  taker: { intent: "anchor", aiState: "HOLD_POSITION" },
  support: { intent: "pass_support", aiState: "PASS_SUPPORT" },
  box: { intent: "attack_space", aiState: "ATTACK_SPACE" },
  rest: { intent: "hold_depth", aiState: "HOLD_DEPTH" },
  marker: { intent: "mark", aiState: "MARK_MAN" },
  cover: { intent: "cover", aiState: "COVER_SPACE" },
};

function toSetPieceTargets(plan: Map<number, RestartAssignment>) {
  return new Map<number, SetPiecePlayerTarget>(
    [...plan.entries()].map(([playerId, assignment]) => [
      playerId,
      { target: assignment.target, ...RESTART_ROLE_BEHAVIOUR[assignment.role] },
    ]),
  );
}

function toRestartPlayers(
  lineup: InternalLineupPlayer[],
  positionState: PositionState,
): RestartPlayer[] {
  return lineup.map((player) => ({
    id: player.userPlayerId,
    role: toMatchRole(player.role),
    position: getPlayerPosition(positionState, player),
    anchor: { x: player.anchors.x, y: player.anchors.y },
    aerial: getCornerAerialRating(player),
  }));
}

function getRestartDurationMs(
  kind: RestartKind,
  targets: Map<number, SetPiecePlayerTarget>,
  positionState: PositionState,
  takerId: number,
) {
  // T10: the run, then the pause before the whistle.
  return RESTART_BALANCE.holdMs[kind] + getRestartSetupDurationMs({
    kind,
    runs: [...targets.entries()].flatMap(([playerId, { target }]) => {
      const current = positionState.players.get(playerId);
      return current
        ? [{ distance: distance(current, target), isTaker: playerId === takerId }]
        : [];
    }),
  });
}

type OutOfPlaySetupInput = {
  event: EMatchEvent.THROW_IN | EMatchEvent.CORNER_KICK | EMatchEvent.GOAL_KICK;
  attacking: InternalLineupPlayer[];
  defending: InternalLineupPlayer[];
  possession: Side;
  spot: TrajectoryPoint;
  takerId: number;
  positionState: PositionState;
};

/** Who moves where while the ball is out; players left out keep the team shape. */
function getOutOfPlaySetupTargets(input: OutOfPlaySetupInput) {
  if (input.event === EMatchEvent.CORNER_KICK) {
    return getCornerKickSetupTargets({ ...input, ball: input.spot });
  }
  const situation = {
    spot: input.spot,
    direction: attackDirection(input.possession) as -1 | 1,
    attackers: toRestartPlayers(input.attacking, input.positionState),
    defenders: toRestartPlayers(input.defending, input.positionState),
    takerId: input.takerId,
  };
  return toSetPieceTargets(
    input.event === EMatchEvent.THROW_IN
      ? planThrowIn(situation)
      : planGoalKick({
          ...situation,
          pressing:
            input.defending.find((player) => player.defensiveTactics)?.defensiveTactics
              ?.pressingIntensity ?? 0.5,
        }),
  );
}

/** While a throw or a short corner travels, the others finish their runs. */
function getRestartPlayTargets(input: OutOfPlaySetupInput & { receiverId: number }) {
  const targets = getOutOfPlaySetupTargets(input);
  targets.delete(input.receiverId);
  targets.delete(input.takerId);
  return targets;
}

type CornerRoles = {
  /** Committed attackers with their starting slot. */
  attackers: Array<{ player: InternalLineupPlayer; slot: TrajectoryPoint; short: boolean }>;
  /** Attackers held back against the counter. */
  rest: Array<{ player: InternalLineupPlayer; slot: TrajectoryPoint }>;
  /** Defenders marking a committed attacker, goal-side. */
  markers: Array<{ player: InternalLineupPlayer; attackerId: number }>;
  /** Zonal defenders with their zone. */
  zonal: Array<{ player: InternalLineupPlayer; slot: TrajectoryPoint }>;
  /** Edge-of-box defender and the forward left up for the counter. */
  outlets: Array<{ player: InternalLineupPlayer; slot: TrajectoryPoint }>;
};

/**
 * Corner roles (plan.md Phase 7). Attackers start around the penalty spot and
 * box edge (one short option, one for second balls) and the rest stay back;
 * defenders mark the committed attackers goal-side, hold zones at the near
 * post / six-yard line / far post, keep one at the box edge and leave a
 * forward up for the counter. Previously the "safety" slots were computed
 * beyond the goal line and clamped onto it, and markers stood on the wrong
 * (pitch) side of their men.
 */
function assignCornerRoles(input: {
  attacking: InternalLineupPlayer[];
  defending: InternalLineupPlayer[];
  possession: Side;
  ball: TrajectoryPoint;
  takerId: number;
  positionState: PositionState;
}): CornerRoles {
  const direction = attackDirection(input.possession);
  const goalY = input.possession === "home" ? 4 : 96;
  const atDepth = (depth: number) => clamp(goalY - direction * depth, 5, 95);
  const nearLeft = input.ball.x < 50;
  const near = (offset: number) => (nearLeft ? 50 - offset : 50 + offset);
  const far = (offset: number) => (nearLeft ? 50 + offset : 50 - offset);
  const boxSlots: TrajectoryPoint[] = [
    { x: 50, y: atDepth(11) },
    { x: near(5), y: atDepth(12.5) },
    { x: far(6), y: atDepth(12) },
    { x: near(10), y: atDepth(15) },
    { x: far(11), y: atDepth(14.5) },
    { x: 50, y: atDepth(17) },
  ];
  const shortSlot = { x: nearLeft ? 16 : 84, y: atDepth(8) };
  // One slot for every player who stays out of the box: with few runners an
  // unplaced player used to keep an old target on the goal line.
  const restSlots: TrajectoryPoint[] = [
    { x: 40, y: atDepth(44) },
    { x: 60, y: atDepth(44) },
    { x: 50, y: atDepth(54) },
    { x: 28, y: atDepth(48) },
    { x: 72, y: atDepth(48) },
    { x: 50, y: atDepth(26) },
    { x: far(22), y: atDepth(32) },
    { x: near(24), y: atDepth(36) },
    { x: 50, y: atDepth(36) },
  ];
  const zonalSlots: TrajectoryPoint[] = [
    { x: near(6.5), y: atDepth(1.5) },
    { x: 50, y: atDepth(5.5) },
    { x: near(4), y: atDepth(5) },
    { x: far(5), y: atDepth(5) },
  ];

  const outfieldAttackers = input.attacking.filter(
    (player) => player.userPlayerId !== input.takerId && normalizeRole(player.role) !== "GK",
  );
  const byAerial = [...outfieldAttackers].sort(
    (left, right) => getCornerAerialRating(right) - getCornerAerialRating(left),
  );
  const committedCount = Math.min(
    getSetPieceRunnerCount(input.attacking, "cornerCommitment"),
    boxSlots.length + 1,
  );
  const committed = byAerial.slice(0, committedCount);
  const shortOption =
    committed.find(
      (player) => normalizeRole(player.role) === "W" && isSameFlank(player.anchors.x, input.ball.x),
    ) ?? (committed.length >= 5 ? committed[committed.length - 1] : null);
  // Within each group the nearest man takes the slot: shorter runs, same shape.
  const placeNearest = (players: InternalLineupPlayer[], slots: TrajectoryPoint[]) =>
    assignNearestSlots(
      players.map((player) => ({
        id: player.userPlayerId,
        position: getPlayerPosition(input.positionState, player),
        player,
      })),
      slots,
    ).map((item) => ({ player: item.player.player, slot: item.slot }));
  const boxAttackers = committed.filter((player) => player !== shortOption);
  const attackers = [
    ...placeNearest(boxAttackers, boxSlots.slice(0, boxAttackers.length)).map((item) => ({
      ...item,
      short: false,
    })),
    ...(shortOption ? [{ player: shortOption, slot: shortSlot, short: true }] : []),
  ];
  const rest = placeNearest(byAerial.slice(committedCount), restSlots);

  const outfieldDefenders = input.defending.filter(
    (player) => normalizeRole(player.role) !== "GK",
  );
  const counterForward =
    [...outfieldDefenders]
      .filter((player) => ["ST", "W"].includes(normalizeRole(player.role)))
      .sort((left, right) => right.raw.stats.speed - left.raw.stats.speed)[0] ?? null;
  const defenderPool = [...outfieldDefenders]
    .filter((player) => player !== counterForward)
    .sort((left, right) => getCornerDefensiveAerialRating(right) - getCornerDefensiveAerialRating(left));
  const boxThreats = attackers.filter((item) => !item.short);
  const markedThreats = boxThreats.slice(
    0,
    Math.max(0, defenderPool.length - zonalSlots.length - 1),
  );
  const markers = placeNearest(
    defenderPool.slice(0, markedThreats.length),
    markedThreats.map((item) => item.slot),
  ).map(({ player, slot }) => ({
    player,
    attackerId: markedThreats.find((item) => item.slot === slot)!.player.userPlayerId,
  }));
  const remaining = defenderPool.slice(markers.length);
  const zonal = placeNearest(remaining.slice(0, zonalSlots.length), zonalSlots);
  const outlets = [
    ...remaining
      .slice(zonalSlots.length)
      .map((player, index) => ({
        player,
        slot: index === 0 ? { x: 50, y: atDepth(19) } : { x: near(14), y: atDepth(17) },
      })),
    ...(counterForward ? [{ player: counterForward, slot: { x: 50, y: atDepth(46) } }] : []),
  ];
  return { attackers, rest, markers, zonal, outlets };
}

function getCornerKickSetupTargets(input: {
  attacking: InternalLineupPlayer[];
  defending: InternalLineupPlayer[];
  possession: Side;
  ball: TrajectoryPoint;
  takerId: number;
  positionState: PositionState;
}) {
  const targets = new Map<number, SetPiecePlayerTarget>();
  const direction = attackDirection(input.possession);
  const goalY = input.possession === "home" ? 4 : 96;
  const roles = assignCornerRoles(input);
  const attackerSlot = new Map(
    roles.attackers.map((item) => [item.player.userPlayerId, item.slot]),
  );

  input.attacking.forEach((player) => {
    if (player.userPlayerId === input.takerId) {
      targets.set(player.userPlayerId, {
        target: { x: input.ball.x, y: input.ball.y },
        intent: "anchor",
        aiState: "HOLD_POSITION",
      });
    } else if (normalizeRole(player.role) === "GK") {
      targets.set(player.userPlayerId, {
        target: {
          x: clamp(lerp(player.anchors.x, 50, 0.18), 35, 65),
          y: ownGoalY(player.side) - attackDirection(player.side) * 5,
        },
        intent: "hold_depth",
        aiState: "HOLD_DEPTH",
      });
    }
  });
  roles.attackers.forEach(({ player, slot, short }) =>
    targets.set(player.userPlayerId, {
      target: slot,
      intent: short ? "support" : "attack_space",
      aiState: short ? "PASS_SUPPORT" : "ATTACK_SPACE",
    }),
  );
  roles.rest.forEach(({ player, slot }) =>
    targets.set(player.userPlayerId, { target: slot, intent: "hold_depth", aiState: "HOLD_DEPTH" }),
  );

  input.defending.forEach((player) => {
    if (normalizeRole(player.role) === "GK") {
      targets.set(player.userPlayerId, {
        target: { x: 50, y: clamp(goalY - direction * 2.7, 5, 95) },
        intent: "anchor",
        aiState: "KEEPER_HOLD",
      });
    }
  });
  roles.markers.forEach(({ player, attackerId }) => {
    const slot = attackerSlot.get(attackerId) ?? { x: 50, y: goalY - direction * 11 };
    // Goal-side of the man: closer to the goal line than he is.
    targets.set(player.userPlayerId, {
      target: { x: slot.x + (slot.x < 50 ? 0.8 : -0.8), y: clamp(slot.y + direction * 1.5, 5, 95) },
      intent: "mark",
      aiState: "MARK_MAN",
    });
  });
  roles.zonal.forEach(({ player, slot }) =>
    targets.set(player.userPlayerId, { target: slot, intent: "cover", aiState: "COVER_SPACE" }),
  );
  roles.outlets.forEach(({ player, slot }) =>
    targets.set(player.userPlayerId, { target: slot, intent: "hold_depth", aiState: "HOLD_DEPTH" }),
  );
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
    player.raw.stats.heading * 0.2 +
    player.raw.stats.finish * 0.14 +
    player.raw.stats.balance * 0.22 +
    player.raw.stats.speed * 0.14 +
    player.raw.stats.acceleration * 0.12 +
    player.raw.stats.vision * 0.1 +
    (role === "ST" ? 16 : role === "W" ? 10 : role === "CM" ? 6 : role === "CB" ? 3 : 0)
  );
}

function advanceLooseBall(snapshot: MatchSnapshot): TrajectoryPoint {
  return advanceLooseBallWithSpeed(snapshot).point;
}

/**
 * Where a loose ball is after the next race frame. logic.md 25.23 BF7: a ball
 * that carries a roll speed (lofted pass, clearance) slows down over time and
 * keeps the speed it has left; any other ball keeps its old short roll.
 */
function advanceLooseBallWithSpeed(snapshot: MatchSnapshot): {
  point: TrajectoryPoint;
  rollSpeed?: number;
} {
  const current = { x: snapshot.ball.x, y: snapshot.ball.y };
  const rollSpeed = snapshot.ball.loose?.rollSpeed;
  if (rollSpeed != null) {
    const heading = getLooseBallHeading(snapshot);
    if (!heading) return { point: current, rollSpeed: 0 };
    const rolled = rollBall({
      from: current,
      heading,
      speed: rollSpeed,
      seconds: LOOSE_BALL_BALANCE.raceFrameDurationMs / 1000,
    });
    return {
      point: {
        x: clamp(rolled.point.x, 4.1, 95.9),
        y: clamp(rolled.point.y, 4.1, 95.9),
      },
      rollSpeed: rolled.speed,
    };
  }
  return { point: advanceLooseBallLegacy(snapshot) };
}

/**
 * logic.md 25.37 LB2: m/s a loose ball still has at the end of its frame: its
 * carried roll speed (BF6–BF7), a ground pass's pace at its target, or part of
 * the pace a rebound or a scramble showed.
 */
function getRollingBallSpeed(snapshot: MatchSnapshot): number {
  const rollSpeed = snapshot.ball.loose?.rollSpeed;
  if (rollSpeed != null) return rollSpeed;
  const from = {
    x: Number(snapshot.ball.fromX ?? snapshot.ball.x),
    y: Number(snapshot.ball.fromY ?? snapshot.ball.y),
  };
  const meters = ballFlightMeters(from, snapshot.ball);
  if (snapshot.highlight?.event === EMatchEvent.PASS) return getGroundPassArrivalSpeed(meters);
  return clamp((meters / Math.max(0.2, Number(snapshot.durationMs ?? 400) / 1000)) * 0.6, 0, 10);
}

/** Direction the ball was travelling at the end of the frame (pitch units). */
function getLooseBallHeading(snapshot: MatchSnapshot): TrajectoryPoint | null {
  const current = { x: snapshot.ball.x, y: snapshot.ball.y };
  const previous = [...(snapshot.ball.trajectory ?? [])]
    .reverse()
    .find(
      (point) =>
        Number.isFinite(point.x) && Number.isFinite(point.y) && distance(point, current) >= 0.04,
    ) ?? {
    x: Number(snapshot.ball.fromX ?? current.x),
    y: Number(snapshot.ball.fromY ?? current.y),
  };
  const heading = { x: current.x - previous.x, y: current.y - previous.y };
  return Math.hypot(heading.x, heading.y) < 0.02 ? null : heading;
}

function advanceLooseBallLegacy(snapshot: MatchSnapshot): TrajectoryPoint {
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
    actorFinish: actor.raw.stats.finish,
    actorDribbling: actor.raw.stats.dribbling,
    actorSpeed: actor.raw.stats.speed,
    keeperReflex: keeper.raw.stats.gkReflex,
    keeperDiving: keeper.raw.stats.gkDiving,
    keeperReach: keeper.raw.stats.gkReach,
    defenderTackle: defender.raw.stats.tackle,
    attackScore: actor.raw.stats.finish + actor.raw.stats.dribbling,
    defenseScore: defender.raw.stats.tackle + keeper.raw.stats.gkKeeping,
    actorAcceleration: actor.raw.stats.acceleration,
    actorBalance: actor.raw.stats.balance,
    defenderAcceleration: defender.raw.stats.acceleration,
    defenderBalance: defender.raw.stats.balance,
    defenderSpeed: defender.raw.stats.speed,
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
    // logic.md 8.2 SK4: below zero is the cooldown after a use.
    charge: clamp(chargeMap.get(skill) ?? 0, -SKILL_CHARGE_RULES.cooldownCharge, 100),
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
    current.charge = clamp(
      Math.round((current.charge + amount) * 100) / 100,
      -SKILL_CHARGE_RULES.cooldownCharge,
      100,
    );
  }
  player.skillCharges = charges;
}

/**
 * logic.md 8.2 SK2 / SK3: every frame the bar fills with the time the last
 * frame lasted, plus what the holder did in it for his kind of skill.
 */
function addTickSkillCharge(lineups: InternalLineupPlayer[], latestTick: MatchSnapshot | null) {
  const rules = SKILL_CHARGE_RULES;
  const seconds = clamp(
    Number(latestTick?.durationMs ?? SIM_TICK_MS) / 1000,
    0,
    rules.maxFrameSeconds,
  );
  const inPlay = !latestTick || (latestTick.matchStep ?? "play") === "play";
  const ownerId = latestTick?.ball.ownerPlayerId ?? null;
  const owner =
    ownerId != null ? (lineups.find((player) => player.userPlayerId === ownerId) ?? null) : null;
  const ball = latestTick ? { x: latestTick.ball.x, y: latestTick.ball.y } : null;
  const positions = new Map(
    [...(latestTick?.homePlayers ?? []), ...(latestTick?.awayPlayers ?? [])].map((player) => [
      player.userPlayerId,
      { x: player.x, y: player.y },
    ]),
  );
  lineups.forEach((player) => {
    if (!player.raw.skills.length) return;
    const shootMultiplier = getClampedPlayerAiTendency(
      player,
      "shootSkillChargeMultiplier",
      1,
      0.6,
      2,
    );
    const dribbleMultiplier = getClampedPlayerAiTendency(
      player,
      "dribbleSkillChargeMultiplier",
      1,
      0.6,
      2,
    );
    for (const skill of player.raw.skills) {
      const multiplier = SHOT_SKILLS.has(skill)
        ? shootMultiplier
        : DRIBBLE_SKILLS.has(skill)
          ? dribbleMultiplier
          : 1;
      const passive = (rules.passivePerSecond[skill] ?? 1) * seconds * multiplier;
      const involvement =
        inPlay && ball ? getSkillInvolvementCharge(player, skill, owner, ball, positions) : 0;
      addSkillCharge(player, skill, passive + involvement);
    }
  });
}

/** logic.md 8.2 SK3: what a frame of doing the skill's job adds to its bar. */
function getSkillInvolvementCharge(
  player: InternalLineupPlayer,
  skill: EPlayerSkill,
  owner: InternalLineupPlayer | null,
  ball: TrajectoryPoint,
  positions: Map<number, TrajectoryPoint>,
): number {
  const rules = SKILL_CHARGE_RULES;
  const involvement = rules.involvement;
  if (owner?.userPlayerId === player.userPlayerId) {
    const goalMeters = distanceToAttackingGoal(player.side, ball);
    if (SHOT_SKILLS.has(skill)) {
      return goalMeters <= rules.finalThirdMeters ? involvement.shotOnBallFinalThird : 0;
    }
    if (DRIBBLE_SKILLS.has(skill)) return involvement.dribbleOnBall;
    if (skill === EPlayerSkill.EAGLE_EYE) {
      return goalMeters <= rules.attackingHalfMeters ? involvement.eagleOnBallAttackingHalf : 0;
    }
    if (skill === EPlayerSkill.ARC_CROSS) {
      return goalMeters <= rules.attackingHalfMeters && Math.abs(ball.x - 50) >= rules.wideUnits
        ? involvement.arcOnBallWide
        : 0;
    }
    return 0;
  }
  if (!owner || owner.side === player.side) return 0;
  if (skill === EPlayerSkill.TANK_TACKLE) {
    const at = positions.get(player.userPlayerId);
    return at && distance(at, ball) <= rules.nearCarrierUnits ? involvement.tankNearCarrier : 0;
  }
  if (skill === EPlayerSkill.IRON_GRIP) {
    return distanceToAttackingGoal(owner.side, ball) <= rules.ownThirdMeters
      ? involvement.ironGripDanger
      : 0;
  }
  return 0;
}

function consumeSkillCharge(player: InternalLineupPlayer, skill: EPlayerSkill | null) {
  if (!skill) {
    return;
  }

  // logic.md 8.2 SK4: a short cooldown before the bar fills again.
  player.skillCharges = normalizeSkillCharges(player.raw.skills, player.skillCharges).map((item) =>
    item.skill === skill ? { ...item, charge: -SKILL_CHARGE_RULES.cooldownCharge } : item,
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
  phase: "shoot" | "dribble" | "tackle" | "build_up" | "save" | "cross",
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
  restart?: MatchRestart | null;
  attackingDecision?: AttackingDecision;
  /** Last player to touch the ball; defaults to the owner's or the event's side. */
  lastTouchSide?: Side;
  loose?: LooseBallState | null;
  /** The owner runs to a loose ball and collects it during this frame. */
  collectsLooseBall?: boolean;
  passCredit?: PassCredit;
  /** Off for deliveries whose runs are set by a set-piece routine. */
  ballRace?: boolean;
  /** logic.md 25.21 AD13: defenders who read a lofted ball attack or cover the drop. */
  aerialChase?: Map<number, BallChaseOrder>;
  /** Players busy with the action itself (tackling, blocking): they do not chase. */
  committedIds?: number[];
  positionState: PositionState;
}): MatchSnapshot {
  const prevBall = input.positionState.ball;
  const ball = { x: clamp(input.ball.x, 0, 100), y: clamp(input.ball.y, 0, 100) };
  // T12: the kick after a set-up starts with the taker's run-up to the ball.
  const runUp = input.positionState.restartRunUp;
  const runUpFrom =
    runUp && input.matchStep === "play" && !isRestartSetupEvent(input.highlight.event)
      ? input.positionState.players.get(runUp.takerId)
      : undefined;
  const runUpMs = runUp && runUpFrom ? getRunUpMs(runUpFrom, runUp.spot) : 0;
  const durationMs =
    (input.durationMsOverride ?? getSnapshotFrameDuration(input.highlight.event, input.activeSkill)) +
    runUpMs;
  const actionDeltaSeconds = getMatchMovementDeltaSeconds({
    durationMs,
    isOpenPlay: input.matchStep === "play",
    baseTickSeconds: SIM_TICK_SECONDS,
    // logic.md 25.23 BF12: a ball in the air lets everybody run the whole flight.
    isBallFlight:
      input.highlight.event === EMatchEvent.PASS ||
      input.highlight.event === EMatchEvent.INTERCEPTION,
    isLoftedFlight: isLoftedFlightHighlight(input.highlight),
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
  const raceChase =
    input.ballRace !== false
      ? planSnapshotBallRace({
          matchStep: input.matchStep,
          event: input.highlight.event,
          controlledOwnerId,
          intendedReceiverId,
          passPending: Boolean(input.loose?.passPending),
          ball,
          ballPath: input.ballPath,
          actionDeltaSeconds,
          lineups: [input.homeLineup, input.awayLineup],
          positionState: input.positionState,
          keeperActionId: input.keeperAction?.playerId ?? null,
          committedIds: input.committedIds ?? [],
          shooterId: [
            EMatchEvent.SHOOT,
            EMatchEvent.BLOCK,
            EMatchEvent.GOALKEEPER_SAVE,
          ].includes(input.highlight.event as EMatchEvent)
            ? (input.highlight.actorPlayerId ?? null)
            : null,
        })
      : new Map<number, BallChaseOrder>();
  // AD13: the reader goes for the drop point the race plan does not know about.
  input.aerialChase?.forEach((order, playerId) => raceChase.set(playerId, order));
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
  const setPieceTargets = withTakerRunUp(
    input.setPieceTargetsOverride ?? new Map<number, SetPiecePlayerTarget>(),
    input,
  );
  // While the ball is dead players run to their restart positions; nobody is
  // placed there (logic.md 25.1, rule 3).
  // T10: they must be in place before the pause at the end of the frame.
  const restartRun =
    input.matchStep === "play" && isRestartSetupEvent(input.highlight.event)
      ? {
          durationMs: Math.max(
            0,
            durationMs - getRestartHoldMs(input.highlight.event, input.restart, input.possession),
          ),
          takerId: input.highlight.actorPlayerId ?? ownerId,
        }
      : null;
  // Without a new carrier decision this frame (pass in flight, first touch,
  // contest…) the attacking team keeps the off-ball intentions it published
  // last frame until they expire, instead of switching to the separate
  // movement-module targets every other frame (plan.md Phase 7).
  const attackingIntentions =
    input.attackingDecision?.intentions ??
    (input.positionState.possession === input.possession
      ? (input.positionState.attackingIntents ?? []).filter(
          (intent) => Number(intent.expiresAtTick ?? 0) >= input.tick,
        )
      : getRecoverySupportIntents(input));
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
    restartRun,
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
    attackingIntentions,
    defensivePlan,
    raceChase,
    collectsLooseBall: Boolean(input.collectsLooseBall),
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
    restartRun,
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
    attackingIntentions,
    defensivePlan,
    raceChase,
    collectsLooseBall: Boolean(input.collectsLooseBall),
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
      : placeGoalInNet(input.highlight.event, prevBall, ball);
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
    passCredit: input.passCredit,
  });
  const lastTouchSide =
    input.lastTouchSide ??
    (controlledOwnerId != null ? input.ballOwner.side : getDefaultLastTouchSide(input));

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
      lastTouchSide,
      lastPasserId:
        input.highlight.event === EMatchEvent.PASS
          ? (input.highlight.actorPlayerId ?? null)
          : input.possession === previousPossession
            ? (input.positionState.lastPasserId ?? null)
            : null,
      lastPass:
        input.highlight.event === EMatchEvent.PASS
          ? {
              from: { x: clamp(prevBall.x, 0, 100), y: clamp(prevBall.y, 0, 100) },
              isReturn:
                intendedReceiverId != null &&
                input.possession === previousPossession &&
                intendedReceiverId === input.positionState.lastPasserId,
            }
          : input.possession === previousPossession
            ? (input.positionState.lastPass ?? null)
            : null,
      loose: controlledOwnerId == null ? (input.loose ?? null) : null,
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
    highlight:
      input.matchStep === "play" && isRestartSetupEvent(input.highlight.event)
        ? {
            ...input.highlight,
            restartHoldMs: getRestartHoldMs(input.highlight.event, input.restart, input.possession),
          }
        : runUpMs > 0
          ? { ...input.highlight, runUpMs }
          : input.highlight,
  };
}

/** T10: the pause at the end of a set-up frame, by restart. */
function getRestartHoldMs(
  event: EMatchEvent | null,
  restart: MatchRestart | null | undefined,
  possession: Side,
): number {
  const hold = RESTART_BALANCE.holdMs;
  switch (event) {
    case EMatchEvent.THROW_IN:
      return hold.throw_in;
    case EMatchEvent.GOAL_KICK:
      return hold.goal_kick;
    case EMatchEvent.CORNER_KICK:
      return hold.corner;
    case EMatchEvent.PENALTY:
      return hold.penalty;
    case EMatchEvent.FREE_KICK:
      return restart ? hold[getFreeKickSetupKind(restart, possession)] : hold.free_kick;
    default:
      return 0;
  }
}

/** logic.md 25.19 M6: how far behind the line a goal comes to rest (the net is 2.4 deep). */
const GOAL_NET_DEPTH_UNITS = 1.4;

/** M6: a goal ends in the back of the net, between the posts, along the shot's line. */
function placeGoalInNet(
  event: EMatchEvent | null,
  from: TrajectoryPoint,
  ball: TrajectoryPoint,
): TrajectoryPoint {
  if (event !== EMatchEvent.GOAL) return ball;
  const top = ball.y < 50;
  const netY = top ? 4 - GOAL_NET_DEPTH_UNITS : 96 + GOAL_NET_DEPTH_UNITS;
  const insidePosts = (x: number) => clamp(x, 42.3, 57.7);
  if (top ? ball.y <= netY : ball.y >= netY) return { x: insidePosts(ball.x), y: ball.y };
  const deltaY = ball.y - from.y;
  const stretch =
    Math.abs(deltaY) > 0.01 && Math.sign(deltaY) === Math.sign(netY - from.y)
      ? (netY - from.y) / deltaY
      : 1;
  return { x: insidePosts(from.x + (ball.x - from.x) * stretch), y: netY };
}

/** logic.md 25.9 T12: set kicks taken with a run-up. */
const RUN_UP_EVENTS: ReadonlySet<EMatchEvent | null> = new Set([
  EMatchEvent.FREE_KICK,
  EMatchEvent.PENALTY,
  EMatchEvent.CORNER_KICK,
  EMatchEvent.GOAL_KICK,
]);

/** T12: while the set kick is prepared the taker waits behind the ball, not on it. */
function withTakerRunUp(
  targets: Map<number, SetPiecePlayerTarget>,
  input: {
    matchStep: MatchStep;
    highlight: MatchSnapshot["highlight"];
    restart?: MatchRestart | null;
    possession: Side;
    ball: TrajectoryPoint;
    ballOwner: InternalLineupPlayer;
    homeLineup: InternalLineupPlayer[];
    awayLineup: InternalLineupPlayer[];
    tick: number;
  },
): Map<number, SetPiecePlayerTarget> {
  const event = input.highlight.event;
  if (
    input.matchStep !== "play" ||
    !RUN_UP_EVENTS.has(event) ||
    getRestartHoldMs(event, input.restart, input.possession) <= 0
  ) {
    return targets;
  }
  const takerId = input.highlight.actorPlayerId ?? input.ballOwner.userPlayerId;
  const taker = [...input.homeLineup, ...input.awayLineup].find(
    (player) => player.userPlayerId === takerId,
  );
  if (!taker) return targets;
  const spot = { x: input.ball.x, y: input.ball.y };
  const goal = { x: 50, y: input.possession === "home" ? 4 : 96 };
  const upfield = { x: spot.x, y: spot.y + attackDirection(input.possession) * 30 };
  const aim =
    event === EMatchEvent.GOAL_KICK ||
    (event === EMatchEvent.FREE_KICK &&
      input.restart &&
      getFreeKickSetupKind(input.restart, input.possession) === "midfield_free_kick")
      ? upfield
      : goal;
  const runUpSpot = getRunUpSpot({
    spot,
    aim,
    kickingPower: resolveKickingPower(taker.raw.stats),
    isPenalty: event === EMatchEvent.PENALTY,
    foot: inferPreferredFoot(taker),
    random: createDeterministicSkillRandom(input.tick * 59 + 3, takerId)(),
  });
  const withRunUp = new Map(targets);
  const current = targets.get(takerId);
  withRunUp.set(takerId, {
    ...(current ?? { intent: "anchor" as PlayerMoveIntent, aiState: "HOLD_POSITION" as PlayerAIState }),
    target: runUpSpot,
  });
  return withRunUp;
}

/** Who touched the ball last when the frame does not say so itself. */
function getDefaultLastTouchSide(input: {
  highlight: MatchSnapshot["highlight"];
  possession: Side;
}): Side {
  const eventSide = input.highlight.teamSide ?? input.possession;
  // Shots are credited to the attackers, but the save or block is a defender's touch.
  return input.highlight.event === EMatchEvent.GOALKEEPER_SAVE ||
    input.highlight.event === EMatchEvent.BLOCK
    ? oppositeSide(eventSide)
    : eventSide;
}

type BallChaseOrder = {
  target: TrajectoryPoint;
  /** Share of a full sprint: below 1 while the ball is still on its way. */
  speedScale: number;
  /** logic.md 25.21 AD13: the cover runs to his spot, not at the ball. */
  aiState?: PlayerAIState;
};

/** logic.md 25.21 AD13: the reader attacks the drop, the second man covers it. */
function getLoftedDefenceChase(input: {
  plan: LoftedDefencePlan | null | undefined;
  landing: TrajectoryPoint;
  flightSeconds: number | null | undefined;
  /** AD17: the receiver reads his own pass and meets it where it really drops. */
  receiverId?: number | null;
}): Map<number, BallChaseOrder> | undefined {
  const { plan } = input;
  if (!plan) return undefined;
  const flight = Math.max(0.2, input.flightSeconds ?? 1);
  // A late read: he only runs for the part of the flight after he reacts.
  const share = (id: number) => clamp((flight - (plan.delays.get(id) ?? 0)) / flight, 0.3, 1);
  const orders = new Map<number, BallChaseOrder>();
  if (input.receiverId != null) {
    // AD17: he reads his own pass like AD12; a late read is a late run.
    orders.set(input.receiverId, {
      target: { x: input.landing.x, y: input.landing.y },
      speedScale: clamp((flight - plan.receiverDelay) / flight, 0.3, 1),
      aiState: "RECEIVE_PASS",
    });
  }
  if (plan.goerId != null) {
    orders.set(plan.goerId, {
      target: { x: input.landing.x, y: input.landing.y },
      speedScale: share(plan.goerId),
      aiState: "PRESS_BALL",
    });
  }
  if (plan.coverId != null && plan.coverPoint) {
    orders.set(plan.coverId, {
      target: plan.coverPoint,
      speedScale: LOFTED_COVER_SPEED_SHARE * share(plan.coverId),
      aiState: "COVER_SPACE",
    });
  }
  return orders;
}

/** AD13: the cover gets there briskly, not flat out. */
const LOFTED_COVER_SPEED_SHARE = 0.85;

/** Beyond this distance (pitch units) the receiver runs onto the pass. */
const RUN_ONTO_PASS_DISTANCE = 4;

const RACE_CHASE_BALANCE = Object.freeze({
  /** Brings the PRESS_BALL sprint up to BALL_RACE_BALANCE.sprintSpeed. */
  sprintMultiplier: 1.4,
  /** Share of the frame left after the block / save / deflection happens. */
  reactionScale: 0.62,
  /** A marker closing down the receiver stops this far goal-side of the ball. */
  closeDownGap: 2.6,
  closeDownScale: 0.82,
  /** Chasers run through the ball instead of braking in front of it. */
  runThrough: 1.6,
  /** The shooter follows up his own shot within this distance of the rebound. */
  shooterFollowDistance: 30,
  /** Seconds behind the ball at which a pass counts as "not his any more". */
  lateReceiverSeconds: 0.25,
});

function toRacePlayers(
  lineups: InternalLineupPlayer[][],
  positionState: PositionState,
): RacePlayer[] {
  return lineups.flat().map((player) => {
    const state = positionState.players.get(player.userPlayerId);
    const position = state ? { x: state.x, y: state.y } : { x: player.anchors.x, y: player.anchors.y };
    return {
      id: player.userPlayerId,
      side: player.side,
      isGoalkeeper: normalizeRole(player.role) === "GK",
      position,
      velocity: { x: Number(state?.vx ?? 0), y: Number(state?.vy ?? 0) },
      // logic.md 5.10 PB11: a Fox in the Box reads loose balls in the box first.
      speed:
        player.playStyle === "fox_in_the_box" && isInPenaltyArea(position, player.side)
          ? player.raw.stats.speed + FOX_LOOSE_BALL_PACE * Number(player.playStyleStrength ?? 0.75)
          : player.raw.stats.speed,
      stamina: player.stamina,
      tackle: player.raw.stats.tackle,
      balance: player.raw.stats.balance,
      delay:
        state?.aiState === "KEEPER_DIVE"
          ? 0.55
          : player.tackleState?.phase === "recovery"
            ? 0.5
            : 0,
    };
  });
}

/** logic.md 5.10 PB11: speed points the Fox in the Box gains in a loose-ball race in the box. */
const FOX_LOOSE_BALL_PACE = 8;

/** Sprint orders for a frame in which nobody controls the ball (logic.md 25.2, 25.4). */
function planSnapshotBallRace(input: {
  matchStep: MatchStep;
  event: EMatchEvent | null;
  controlledOwnerId: number | null;
  intendedReceiverId: number | null;
  passPending: boolean;
  ball: TrajectoryPoint;
  ballPath: TrajectoryPoint[];
  actionDeltaSeconds: number;
  lineups: InternalLineupPlayer[][];
  positionState: PositionState;
  keeperActionId: number | null;
  committedIds: number[];
  shooterId: number | null;
}): Map<number, BallChaseOrder> {
  const orders = new Map<number, BallChaseOrder>();
  const isRaceEvent =
    input.event === EMatchEvent.PASS ||
    input.event === EMatchEvent.INTERCEPTION ||
    input.event === EMatchEvent.BLOCK ||
    input.event === EMatchEvent.GOALKEEPER_SAVE ||
    input.event === EMatchEvent.SHOOT ||
    input.event === EMatchEvent.TACKLE ||
    input.event === EMatchEvent.SLIDE_TACKLE ||
    input.event === EMatchEvent.SKILL_USED;
  if (input.matchStep !== "play" || input.controlledOwnerId != null || !isRaceEvent) return orders;
  if (isOutOfPlayBall(input.ball)) return orders;

  const balance = RACE_CHASE_BALANCE;
  const players = toRacePlayers(input.lineups, input.positionState);
  const excludeIds = new Set(input.committedIds);
  if (input.keeperActionId != null) excludeIds.add(input.keeperActionId);
  const plan = planBallRace({ players, point: input.ball, excludeIds });
  const runThrough = (from: TrajectoryPoint, target: TrajectoryPoint) => {
    const gap = distance(from, target);
    if (gap < BALL_RACE_BALANCE.reach) return target;
    return {
      x: clamp(target.x + ((target.x - from.x) / gap) * balance.runThrough, 3, 97),
      y: clamp(target.y + ((target.y - from.y) / gap) * balance.runThrough, 3, 97),
    };
  };

  const receiver =
    input.event === EMatchEvent.PASS && input.intendedReceiverId != null
      ? (plan.arrivals.find((item) => item.player.id === input.intendedReceiverId) ?? null)
      : null;
  if (receiver) {
    const receiverIsLate =
      input.passPending ||
      receiver.seconds > input.actionDeltaSeconds + balance.lateReceiverSeconds;
    plan.chasers.forEach((chaser, playerId) => {
      if (playerId === receiver.player.id) return;
      const arrival = plan.arrivals.find((item) => item.player.id === playerId);
      if (!arrival) return;
      const isTeammate = arrival.player.side === receiver.player.side;
      // The pass is on its way to a man who will be there: his team-mates keep
      // their jobs, one opponent closes him down.
      if (!receiverIsLate && (isTeammate || chaser.role !== "first")) return;
      const beatsReceiver =
        arrival.seconds + BALL_RACE_BALANCE.duelSeconds < receiver.seconds || receiverIsLate;
      if (beatsReceiver) {
        orders.set(playerId, {
          target: runThrough(arrival.player.position, chaser.target),
          speedScale: 1,
        });
        return;
      }
      if (arrival.player.isGoalkeeper) return;
      if (arrival.seconds > receiver.seconds + BALL_RACE_BALANCE.secondChaserSeconds) return;
      const towardOwnGoal = -attackDirection(arrival.player.side);
      orders.set(playerId, {
        target: {
          x: clamp(input.ball.x + (50 - input.ball.x) * 0.03, 5, 95),
          y: clamp(input.ball.y + towardOwnGoal * balance.closeDownGap, 5, 95),
        },
        speedScale: balance.closeDownScale,
      });
    });
    return orders;
  }

  const isFirstMoment =
    input.event === EMatchEvent.BLOCK ||
    input.event === EMatchEvent.GOALKEEPER_SAVE ||
    input.event === EMatchEvent.SHOOT ||
    input.event === EMatchEvent.INTERCEPTION;
  plan.chasers.forEach((chaser, playerId) => {
    const arrival = plan.arrivals.find((item) => item.player.id === playerId);
    if (!arrival) return;
    orders.set(playerId, {
      target:
        chaser.role === "first" || chaser.role === "keeper"
          ? runThrough(arrival.player.position, chaser.target)
          : chaser.target,
      speedScale: isFirstMoment ? balance.reactionScale : 1,
    });
  });
  // The shooter goes for the ball itself, even when the plan would have him
  // wait for the second ball on the other side (a saved penalty).
  const shooter = plan.arrivals.find((item) => item.player.id === input.shooterId);
  if (
    shooter &&
    plan.chasers.get(shooter.player.id)?.role !== "first" &&
    !excludeIds.has(shooter.player.id) &&
    shooter.distance <= balance.shooterFollowDistance
  ) {
    orders.set(shooter.player.id, { target: input.ball, speedScale: balance.reactionScale });
  }
  return orders;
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
  /** Set while a restart is being prepared. */
  restartRun: { durationMs: number; takerId: number } | null;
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
  raceChase: Map<number, BallChaseOrder>;
  collectsLooseBall: boolean;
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
      // logic.md 5.10 PB10 (absent without a style).
      ...(player.playStyle
        ? { playStyle: player.playStyle, playStyleStrength: player.playStyleStrength }
        : {}),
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
    // K11 / 25.4: a ball played ahead of him is attacked at full speed. Aiming
    // for the nearest point of its path made him jog while the marker sprinted.
    const ballAhead = { x: input.ball.x - prev.x, y: input.ball.y - prev.y };
    const ballAheadDistance = Math.hypot(ballAhead.x, ballAhead.y);
    const runsOntoPass =
      isIntendedReceiver &&
      !hasLooseBall &&
      !receivesToFeet &&
      ballAheadDistance > RUN_ONTO_PASS_DISTANCE;
    const keeperAction =
      input.keeperAction?.playerId === player.userPlayerId ? input.keeperAction : null;
    const chaseOrder = input.raceChase.get(player.userPlayerId) ?? null;
    const collectsBall = hasBall && input.collectsLooseBall;
    const setPieceTarget =
      chaseOrder || collectsBall ? null : (input.setPieceTargets.get(player.userPlayerId) ?? null);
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
    // logic.md 25.26 V1: intent and run-timing targets get the offside check too.
    let checksOnside = false;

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
      !chaseOrder &&
      !collectsBall &&
      player.tackleState?.phase === "approach" &&
      player.tackleState.approachTarget
    ) {
      target = player.tackleState.approachTarget;
      intent = "press";
      aiState = "TACKLE_APPROACH";
    } else if (collectsBall) {
      // logic.md 25.25 F1: his own team's ball is taken in stride: he runs on
      // through the first touch instead of braking on the spot (arrival slows
      // a player down within a few metres of his target).
      const touchSpeed = Math.hypot(input.ballVelocity.x, input.ballVelocity.y);
      const inStride = player.side === input.previousPossession && touchSpeed > 0.5;
      const lead = inStride
        ? Math.min(RECEIVE_TOUCH_BALANCE.strideLeadUnits, touchSpeed * 0.5)
        : 0;
      target = inStride
        ? {
            x: clamp(input.ball.x + (input.ballVelocity.x / touchSpeed) * lead, 3, 97),
            y: clamp(input.ball.y + (input.ballVelocity.y / touchSpeed) * lead, 3, 97),
          }
        : { x: input.ball.x, y: input.ball.y };
      intent = "chase";
      aiState = "PRESS_BALL";
    } else if (chaseOrder) {
      target = chaseOrder.target;
      intent = "chase";
      aiState = chaseOrder.aiState ?? "PRESS_BALL";
    } else if (keeperAction) {
      target = keeperAction.target;
      intent = keeperAction.outcome === "catch" ? "chase" : "press";
      aiState = keeperAction.state;
    } else if (setPieceTarget) {
      target = setPieceTarget.target;
      intent = setPieceTarget.intent;
      aiState = setPieceTarget.aiState;
      checksOnside =
        Boolean(setPieceTarget.openPlay) && !input.restartRun && !setPieceTarget.afterRelease;
    } else if (hasBall) {
      const tactical = getTacticalTarget(movementPlayer, gameState);
      target = tactical.targetPosition;
      intent = "run";
      aiState = tactical.state;
    } else if (isIntendedReceiver && !hasLooseBall) {
      // logic.md 8.3 EE9: the Eagle Eye ball drops onto his spot: he goes
      // there to hit it first time instead of meeting it on its way.
      const awaitsEagleEyeDrop = input.activeSkill === EPlayerSkill.EAGLE_EYE;
      target = receivesToFeet
        ? { x: prev.x, y: prev.y }
        : awaitsEagleEyeDrop
          ? { x: input.ball.x, y: input.ball.y }
          : runsOntoPass
          ? {
              x: clamp(
                input.ball.x + (ballAhead.x / ballAheadDistance) * RACE_CHASE_BALANCE.runThrough,
                4,
                96,
              ),
              y: clamp(
                input.ball.y + (ballAhead.y / ballAheadDistance) * RACE_CHASE_BALANCE.runThrough,
                4,
                96,
              ),
            }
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
    } else if (
      onAttack &&
      attackingIntent?.supportRole === "RestDefense" &&
      attackingIntent.runType === "HOLD_POSITION" &&
      normalizeRole(player.role) !== "GK"
    ) {
      // The intent can be a few ticks old while the ball moves on: the back
      // line keeps following the live ball, and it holds a line (an "aborted
      // run" label would brake every step up the pitch).
      // logic.md 25.24 K7–K11: the line follows the ball and the tactic, lower
      // against quicker forwards, and stays out of its own box (K9).
      const restDirection = attackDirection(player.side);
      target = {
        x: attackingIntent.target.x,
        // X5: the marker and the spare man stand a little deeper than the line.
        y: keepRestDefenderOutOfBox(
          getRestDefenseLineY(
            {
              ball: input.ball,
              isTransition: input.possessionTicks <= TRANSITION_PHASE_TICKS,
              defensiveLine: player.defensiveTactics?.defensiveLine,
              paceGap: getRestPaceGap({
                centreBacks: input.teammateLineup
                  .filter((teammate) => normalizeRole(teammate.role) === "CB")
                  .map((teammate) => teammate.raw.stats),
                forwards: input.opponentLineup
                  .filter((opponent) => ["ST", "W"].includes(normalizeRole(opponent.role)))
                  .map((opponent) => opponent.raw.stats),
              }),
            },
            player.anchors.y,
            restDirection,
          ) -
            restDirection * Number(attackingIntent.lineOffset ?? 0),
          input.ball.y,
          restDirection,
        ),
      };
      aiState = "HOLD_LINE";
      intent = getIntentForState(aiState);
    } else if (onAttack && runTiming) {
      target = runTiming.target;
      aiState = toRunTimingPlayerState(runTiming.state, runTiming.runType);
      intent = getIntentForState(aiState);
      checksOnside = true;
    } else if (isPress && !hasLooseBall) {
      if (normalizeRole(player.role) === "GK") {
        // logic.md 5.10 PB6 G6: how far he comes out depends on his style (12 without).
        const rushOut = getKeeperStyleRushOut(getActiveStyleOf(player));
        target = {
          x: clamp(input.ball.x, 35, 65),
          y: clamp(
            input.ball.y,
            player.side === "home" ? 96 - rushOut : 6,
            player.side === "home" ? 96 : 4 + rushOut,
          ),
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
    // plan.md 2.6: the attacking width moves a winger or full back holding the
    // shape out to the touchline or into the half space. Runs are left alone.
    if (
      onAttack &&
      input.matchStep === "play" &&
      !hasBall &&
      !hasLooseBall &&
      !isIntendedReceiver &&
      !chaseOrder &&
      !collectsBall &&
      !keeperAction &&
      !input.freeKickWallTargets.has(player.userPlayerId) &&
      (!setPieceTarget ||
        (setPieceTarget.openPlay && !setPieceTarget.afterRelease && !input.restartRun)) &&
      !runTiming?.attacksBox &&
      ATTACKING_WIDTH_STATES.has(aiState) &&
      !isInPenaltyArea(target, player.side)
    ) {
      target = applyAttackingWidth(target, player.role, player.teamTactics?.width);
      // logic.md 7.7 PS8: the coach's style moves the same players (none without a style).
      const playStyle = player.teamTactics?.playStyle;
      if (playStyle) {
        const direction = attackDirection(player.side);
        const forwardLineY = input.teammateLineup.reduce(
          (best, mate) => (direction < 0 ? Math.min(best, mate.y) : Math.max(best, mate.y)),
          direction < 0 ? 100 : 0,
        );
        target = applyPlayStyleShape({
          style: playStyle,
          target,
          role: toMatchRole(player.role),
          side: player.side,
          ball: input.ball,
          attackAwareness: player.raw.stats.attackAwareness,
          forwardLineY,
        });
      }
      // logic.md 5.10 PB4: the player's own style moves him too (none without one).
      if (player.playStyle) {
        target = applyPlayerStyleShape({
          active: getActiveStyleOf(player),
          target,
          role: toMatchRole(player.role),
          side: player.side,
          ball: input.ball,
        });
      }
    }
    // logic.md 5.10 PB6 11.3: the keeper's style moves his spot off the line
    // while his team has the ball (none without a style).
    if (
      player.playStyle &&
      onAttack &&
      input.matchStep === "play" &&
      normalizeRole(player.role) === "GK" &&
      aiState === "HOLD_DEPTH" &&
      !hasBall &&
      !keeperAction &&
      !chaseOrder &&
      !collectsBall
    ) {
      const shift = getKeeperStyleHoldShift(
        getActiveStyleOf(player),
        player.defensiveTactics?.defensiveLine,
      );
      if (shift) {
        target = { x: target.x, y: clamp(target.y + attackDirection(player.side) * shift, 3, 97) };
      }
    }
    if (
      checksOnside &&
      onAttack &&
      input.matchStep === "play" &&
      !hasBall &&
      !hasLooseBall &&
      !isIntendedReceiver &&
      aiState !== "PRESS_BALL"
    ) {
      const onside = applyOnsideDiscipline({
        player,
        position: { x: prev.x, y: prev.y },
        target,
        aiState,
        possession: input.possession,
        ball: input.ball,
        defending: input.opponentLineup,
        positionState: input.positionState,
        tick: input.tick,
      });
      if (onside.aiState !== aiState) intent = getIntentForState(onside.aiState);
      target = onside.target;
      aiState = onside.aiState;
    }

    movementPlayer.position = { x: prev.x, y: prev.y };
    movementPlayer.velocity = receivesToFeet ? { x: 0, y: 0 } : { x: prev.vx, y: prev.vy };
    movementPlayer.targetPosition = target;
    movementPlayer.state = aiState;
    const movementUrgency =
      input.matchStep === "play" &&
      !hasBall &&
      // Pass, carry and shot frames hand the team's intents over as targets;
      // they used to skip the urgency, so the connector jogged (N44).
      (!setPieceTarget || (setPieceTarget.openPlay && !input.restartRun)) &&
      !keeperAction &&
      !chaseOrder
        ? getMovementUrgency({
            side: player.side,
            role: player.role,
            onAttack,
            position: { x: prev.x, y: prev.y },
            target,
            ball: input.ball,
            isUrgentSupport:
              onAttack && Boolean(setPieceTarget?.urgent ?? attackingIntent?.isUrgent),
          })
        : null;
    movementPlayer.movementUrgency = movementUrgency;
    // logic.md 25.36 MS1–MS2b: sprint bursts for players with a reason to run,
    // a drive for a supporter whose spot is out of jogging reach.
    const paceStamina = Number(movementPlayer.stamina ?? 70);
    const involvement =
      input.matchStep === "play" &&
      !hasBall &&
      !keeperAction &&
      !(setPieceTarget && input.restartRun) &&
      normalizeRole(player.role) !== "GK"
        ? getInvolvedPace({
            onAttack,
            aiState,
            ballMeters: pitchDistanceMeters({ x: prev.x, y: prev.y }, input.ball),
            isIntendedReceiver,
            isPress,
            runType: attackingIntent?.runType ?? null,
            runTimingState: attackingIntent?.timingState ?? attackingIntent?.runTiming?.state ?? null,
            sprintingBack: !onAttack && movementUrgency === "sprint",
            ballPastHim: (input.ball.y - prev.y) * -attackDirection(player.side) > 2,
            stamina: paceStamina,
            workRate: getClampedPlayerAiTendency(player, "defensiveWorkRate", 1, 0.45, 1.8),
            random: createDeterministicSkillRandom(input.tick * 71 + 5, player.userPlayerId),
            burst: prev.sprintBurst ?? null,
            seconds: movementDeltaSeconds,
            targetMeters: pitchDistanceMeters({ x: prev.x, y: prev.y }, target),
            // Pitch units → metres at ~0.85 m per unit (x 0.68, y 1.05).
            jogReachMeters:
              MOVEMENT.jogSpeed *
              PLAYER_MOVEMENT_TEMPO_MULTIPLIER *
              clamp(player.raw.stats.speed / 100, 0.78, 1.12) *
              clamp(paceStamina / 100, 0.72, 1.05) *
              movementDeltaSeconds *
              0.85,
          })
        : null;
    movementPlayer.involvedPace = involvement?.pace ?? null;
    const nextSprintBurst = involvement?.burst ?? null;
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
      // Reaction delay: the forward run stops dead, a player already heading
      // back keeps his momentum.
      const runningForward = movementPlayer.velocity.y * attackDirection(player.side) > 0;
      movementPlayer.velocity = {
        x: movementPlayer.velocity.x * 0.4,
        y: movementPlayer.velocity.y * (runningForward ? 0.12 : 0.85),
      };
    }
    const forceLifecycleTarget =
      input.highlightEvent === EMatchEvent.HALF_TIME_TUNNEL ||
      input.highlightEvent === EMatchEvent.SECOND_HALF_START;
    if (forceLifecycleTarget) {
      movementPlayer.position = target;
      movementPlayer.velocity = { x: 0, y: 0 };
    } else if (setPieceTarget && input.restartRun) {
      const run = getRestartRunStep({
        from: { x: prev.x, y: prev.y },
        target: setPieceTarget.target,
        durationMs: input.restartRun.durationMs,
        isTaker: player.userPlayerId === input.restartRun.takerId,
      });
      movementPlayer.position = run.position;
      movementPlayer.velocity = run.velocity;
    }
    if (!forceLifecycleTarget && !(setPieceTarget && input.restartRun)) {
      const isBallPressure = isPress || aiState === "PRESS_BALL";
      const isLooseBallChase = hasLooseBall && aiState === "PRESS_BALL";
      const movementSpeedMultiplier =
        PLAYER_MOVEMENT_TEMPO_MULTIPLIER *
        (input.matchStep === "play" ? flow.movementTempo : 1) *
        (hasBall && input.activeSkill === EPlayerSkill.LIGHTNING_DRIBBLE ? 1.5 : 1) *
        (isCheckingBackOnside ? 1.3 : 1) *
        (input.matchStep === "goal_celebration" && onAttack ? 2.8 : 1) *
        (chaseOrder || collectsBall || runsOntoPass
          ? RACE_CHASE_BALANCE.sprintMultiplier * (chaseOrder?.speedScale ?? 1)
          : getMovementDeltaScale({
              isIntendedReceiver,
              isKeeperAction: Boolean(keeperAction),
              isLooseBallChase,
              isPress: isBallPressure,
              onAttack,
              // A defender chasing a runner does not slow down for the pass (X6).
              passInFlight:
                passInFlight && movementUrgency !== "sprint" && aiState !== "TRACK_RUNNER",
              isUrgentSupport:
                onAttack &&
                movementUrgency === "sprint" &&
                Boolean(setPieceTarget?.urgent ?? attackingIntent?.isUrgent),
            }));
      updatePlayerMovement(movementPlayer, movementDeltaSeconds, movementSpeedMultiplier);
    }
    if (setPieceTarget?.exact && !input.restartRun) {
      // DS4: the skill carries him all the way; keep a believable run-on speed.
      const seconds = Math.max(0.05, movementDeltaSeconds);
      const step = {
        x: (setPieceTarget.target.x - prev.x) / seconds,
        y: (setPieceTarget.target.y - prev.y) / seconds,
      };
      const stepSpeed = Math.hypot(step.x, step.y);
      const runOnSpeed = Math.min(stepSpeed, MOVEMENT.sprintSpeed);
      movementPlayer.position = { x: setPieceTarget.target.x, y: setPieceTarget.target.y };
      movementPlayer.velocity =
        stepSpeed > 0.01
          ? { x: (step.x / stepSpeed) * runOnSpeed, y: (step.y / stepSpeed) * runOnSpeed }
          : { x: 0, y: 0 };
    }
    if (keeperAction?.exact && !input.restartRun) {
      // logic.md 25.37 LB5: the dive ends with his hands at the ball; he lands there.
      movementPlayer.position = { x: keeperAction.target.x, y: keeperAction.target.y };
      movementPlayer.velocity = { x: 0, y: 0 };
    }

    const movedDistance = distance({ x: prev.x, y: prev.y }, movementPlayer.position);
    const movementIntensity = getMatchMovementIntensity(intent, movedDistance);
    const nextStamina = updateMatchStamina({
      current: movementPlayer.stamina,
      natural: player.raw.stats.stamina,
      intensity: movementIntensity,
      elapsedSeconds: movementDeltaSeconds,
      // logic.md 5.10 PB2: Box-to-Box (and Hole Player, Dummy Runner) burn more.
      fatigueLoad: flow.fatigueLoad * getPlayerStyleStaminaScale(getActiveStyleOf(player)),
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
      feet: player.raw.feet,
      // logic.md 5.10 PB1: carried frame to frame (absent without a style).
      ...(player.playStyle
        ? { playStyle: player.playStyle, playStyleStrength: player.playStyleStrength }
        : {}),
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
      sprintBurst: nextSprintBurst,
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

/** logic.md 25.26 V2–V3. */
export const ONSIDE_DISCIPLINE_BALANCE = Object.freeze({
  baseChance: 0.62,
  awarenessGain: 0.3,
  eagernessCost: 0.14,
  minChance: 0.5,
  maxChance: 0.96,
  /** A misread line lasts this many ticks before the next read. */
  readTicks: 3,
  /** How far past the line a misread run goes (units), and more when eager. */
  overstepUnits: 1.2,
  eagerOverstepUnits: 1.6,
});

/**
 * Attack awareness 0–1 (logic.md 25.26 V2): the stored attackAwareness, else
 * the one fallback of logic.md 5.0 / 25.27 (resolveAttackAwareness).
 */
function getAttackAwarenessShare(player: InternalLineupPlayer) {
  const stats = player.raw.stats;
  const awareness = resolveAttackAwareness(stats);
  return clamp((awareness * 0.7 + stats.vision * 0.3) / 100, 0, 1);
}

/** V2: the chance he reads the line right during this read. */
export function getOnsideReadChance(input: { awareness: number; eagerness: number }) {
  const balance = ONSIDE_DISCIPLINE_BALANCE;
  return clamp(
    balance.baseChance +
      balance.awarenessGain * clamp(input.awareness, 0, 1) -
      balance.eagernessCost * clamp(input.eagerness, 0, 1),
    balance.minChance,
    balance.maxChance,
  );
}

/**
 * V1–V3: an attacker's run target from an intent or the run scheduler goes
 * through the same offside check as a tactical one. Reading the line is a
 * chance; a misread run oversteps by a metre or two, it never runs on to a
 * target deep behind the line.
 */
function applyOnsideDiscipline(input: {
  player: InternalLineupPlayer;
  position: TrajectoryPoint;
  target: TrajectoryPoint;
  aiState: PlayerAIState;
  possession: Side;
  ball: TrajectoryPoint;
  defending: InternalLineupPlayer[];
  positionState: PositionState;
  tick: number;
}): { target: TrajectoryPoint; aiState: PlayerAIState } {
  const checked = getOffsideAwareTarget({
    player: input.player,
    playerPosition: input.position,
    desiredTarget: input.target,
    possession: input.possession,
    ball: input.ball,
    defending: input.defending,
    previousPositionState: input.positionState,
    isIntendedReceiver: false,
    tick: input.tick,
  });
  if (distance(checked.target, input.target) < 0.05) {
    return { target: input.target, aiState: input.aiState };
  }
  const balance = ONSIDE_DISCIPLINE_BALANCE;
  const eagerness = clamp(
    clamp((input.player.raw.stats.speed - 70) / 30, 0, 1) * 0.5 +
      getClampedPlayerAiTendency(input.player, "riskTaking", 0.5, 0, 1) * 0.5,
    0,
    1,
  );
  const readChance = getOnsideReadChance({
    awareness: getAttackAwarenessShare(input.player),
    eagerness,
  });
  const read = createDeterministicSkillRandom(
    Math.floor(input.tick / balance.readTicks) * 131 + 17,
    input.player.userPlayerId,
  )();
  if (read < readChance) return checked;

  // V3: misread. Already offside: he stops there instead of running on.
  const direction = attackDirection(input.possession);
  if (checked.aiState === "CHECK_BACK_ONSIDE" || checked.aiState === "DROP_SHORT") {
    return { target: { x: input.target.x, y: input.position.y }, aiState: input.aiState };
  }
  // Not yet: a step or two past the line, not the deep target.
  const limitY =
    checked.target.y + direction * (balance.overstepUnits + balance.eagerOverstepUnits * eagerness);
  const y = (input.target.y - limitY) * direction > 0 ? limitY : input.target.y;
  return { target: { x: input.target.x, y }, aiState: input.aiState };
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

const MOVEMENT_URGENCY_BALANCE = Object.freeze({
  /** Out-of-position players jog rather than stroll back into shape. */
  jogDistance: 4,
  /** Recovery sprint: this far from the goal-side target… */
  sprintRetreatDistance: 4.5,
  /** …while the ball is level with the player or past him (units of cover left). */
  sprintCoverMargin: 9,
});

/**
 * Gait floor for players without the ball (plan.md Phase 7). Defenders who are
 * level with the ball or already beaten sprint towards their goal; anybody far
 * from his slot at least jogs.
 */
/**
 * plan.md 2.6: states in which a winger or full back keeps his lane (holding
 * the shape, waiting onside, running down his flank), so the attacking width
 * applies. Runs inside the channels (diagonal, third man, box) keep their line.
 */
const ATTACKING_WIDTH_STATES = new Set<PlayerAIState>([
  "HOLD_POSITION",
  "MOVE_TO_SPACE",
  "SUPPORT_ATTACK",
  "PASS_SUPPORT",
  "HOLD_WIDTH",
  "OVERLAP",
  "HOLD_DEPTH",
  "RECOVER_SHAPE",
  "DELAY_RUN",
  "STAY_ONSIDE",
  "CURVED_RUN",
  "DROP_SHORT",
  "CHECK_BACK_ONSIDE",
]);

function getMovementUrgency(input: {
  side: Side;
  role: string;
  onAttack: boolean;
  position: TrajectoryPoint;
  target: TrajectoryPoint;
  ball: TrajectoryPoint;
  isUrgentSupport?: boolean;
}): "jog" | "sprint" | null {
  if (normalizeRole(input.role) === "GK") return null;
  const balance = MOVEMENT_URGENCY_BALANCE;
  // N20 / N21: the carrier needs him now.
  if (input.isUrgentSupport && distance(input.position, input.target) >= 5) return "sprint";
  const towardOwnGoal = -attackDirection(input.side);
  const retreat = (input.target.y - input.position.y) * towardOwnGoal;
  const coverBehindBall = (input.position.y - input.ball.y) * towardOwnGoal;
  if (
    !input.onAttack &&
    retreat >= balance.sprintRetreatDistance &&
    coverBehindBall <= balance.sprintCoverMargin
  ) {
    return "sprint";
  }
  return distance(input.position, input.target) >= balance.jogDistance ? "jog" : null;
}

/** logic.md 25.36: who is in the play and how hard he runs. */
export const INVOLVED_PACE_BALANCE = Object.freeze({
  /** MS2b: attackers this close to the ball support the play… */
  attackSupportMeters: 25,
  /** …defenders this close are in it (support pace only, never a sprint burst). */
  defendNearMeters: 12,
  /**
   * MS2b: a supporter drives only when his spot is more than this many frames
   * of jogging away (≈ 1.8 s): he must hurry to be there in time.
   */
  supportReachShare: 5,
  /** MS1: a second presser (not the designated one) sprints only this close to the ball. */
  pressBurstMeters: 15,
  /** MS1: a planned box run is a reason to sprint only with the ball this close. */
  boxRunBallMeters: 35,
  /** MS2: chance to start a burst = base + work × willingness + stamina term, within [min, max]. */
  sprintBase: 0.14,
  sprintWorkRate: 0.12,
  sprintStamina: 0.08,
  staminaPivot: 55,
  staminaSpan: 45,
  minSprint: 0.08,
  maxSprint: 0.3,
  /** MS2: a burst lasts base + vigour × span seconds of movement (≈ 1.7–3.5 s on screen), ± jitter. */
  burstBaseSeconds: 1.2,
  burstVigourSeconds: 1.3,
  burstJitterSeconds: 0.25,
  /** MS2: recovery after a full burst: base − vigour × span seconds. */
  recoveryBaseSeconds: 7,
  recoveryVigourSeconds: 2.5,
  /** Vigour from stamina: 0 at this stamina, 1 at 100. */
  vigourStaminaFloor: 40,
});

/** logic.md 25.36 MS2: a sprint burst in progress, or the recovery after one. */
export type SprintBurst = {
  /** Seconds of movement already sprinted in this burst (0 = none running). */
  used: number;
  /** Length of this burst, seconds of movement. */
  limit: number;
  /** Seconds of recovery left before the next burst may start. */
  recover: number;
};

const INVOLVED_ATTACK_STATES: ReadonlySet<PlayerAIState> = new Set<PlayerAIState>([
  "ATTACK_SPACE_BEHIND",
  "RUN_ON_SHOULDER",
  "CURVED_RUN",
  "DIAGONAL_RUN",
  "THIRD_MAN_RUN",
  "BACK_POST_RUN",
  "OVERLAP",
  "UNDERLAP",
  "RECEIVE_PASS",
]);
const INVOLVED_ATTACK_RUNS: ReadonlySet<string> = new Set([
  "RECEIVE",
  "ONE_TWO_RETURN",
  "THIRD_MAN_RUN",
  "OVERLAP",
  "UNDERLAP",
  "BOX_RUN",
]);
/** MS1: closing the carrier down or going for the ball (TRACK_RUNNER drives instead, MS2b). */
const INVOLVED_DEFEND_STATES: ReadonlySet<PlayerAIState> = new Set<PlayerAIState>([
  "TACKLE_APPROACH",
  "TACKLE_COMMIT",
  "INTERCEPT",
]);
/** MS1: a run the timing has released (not one being prepared or held). */
const RELEASED_RUN_TIMING: ReadonlySet<string> = new Set(["TriggerRun", "CurveRun", "ReceivePass"]);
/** MS1: getting back once the ball has gone past him. */
const INVOLVED_RECOVERY_STATES: ReadonlySet<PlayerAIState> = new Set<PlayerAIState>([
  "RECOVER_DEFENSE",
  "RECOVER_SHAPE",
  "RETREAT",
]);

/**
 * logic.md 25.36 MS1–MS2b: only a player with a reason to run (receiver,
 * purposeful run, presser, tracker, beaten defender) sprints, and in bursts:
 * a burst of ~2–4 s, then a recovery before the next one. A supporter near the
 * ball drives (85 % of a sprint) only when his spot is out of jogging reach.
 * Everybody else returns null and keeps his usual gait (MS4).
 */
export function getInvolvedPace(input: {
  onAttack: boolean;
  aiState: PlayerAIState;
  ballMeters: number;
  isIntendedReceiver: boolean;
  isPress: boolean;
  runType: string | null;
  sprintingBack: boolean;
  /** The ball is nearer his own goal than he is: he has been passed. */
  ballPastHim?: boolean;
  stamina: number;
  /** defensiveWorkRate tendency, 0.45–1.8. */
  workRate: number;
  random: () => number;
  /** MS2: his burst / recovery from the last frame. */
  burst?: SprintBurst | null;
  /** Seconds of movement in this frame. */
  seconds?: number;
  /** MS2b: metres to his target, and what he covers jogging this frame. */
  targetMeters?: number;
  jogReachMeters?: number;
  /** MS1: the run-timing state of his run, when he has one. */
  runTimingState?: string | null;
}): { pace: "sprint" | "drive" | null; burst: SprintBurst | null } {
  const balance = INVOLVED_PACE_BALANCE;
  const seconds = Math.max(0, input.seconds ?? 0.45);
  // MS1: a run counts once it is released; a run being prepared or held does not.
  const releasedRun =
    INVOLVED_ATTACK_STATES.has(input.aiState) &&
    (input.runTimingState == null || RELEASED_RUN_TIMING.has(input.runTimingState));
  const plannedRun =
    input.runType != null &&
    INVOLVED_ATTACK_RUNS.has(input.runType) &&
    (input.runType !== "BOX_RUN" || input.ballMeters <= balance.boxRunBallMeters);
  const hasReason = input.onAttack
    ? input.isIntendedReceiver || releasedRun || plannedRun
    : input.isPress ||
      INVOLVED_DEFEND_STATES.has(input.aiState) ||
      (input.aiState === "PRESS_BALL" && input.ballMeters <= balance.pressBurstMeters) ||
      // A defender sprinting back already runs flat out by his urgency; only a
      // beaten one (ball past him) gets a burst on top.
      (Boolean(input.ballPastHim) &&
        (input.sprintingBack || INVOLVED_RECOVERY_STATES.has(input.aiState)));
  // MS2b: near the ball, or tracking a runner, he may drive to keep up.
  const supports =
    input.aiState === "TRACK_RUNNER" ||
    input.ballMeters <= (input.onAttack ? balance.attackSupportMeters : balance.defendNearMeters);
  const willingness = clamp((input.workRate - 0.45) / (1.8 - 0.45), 0, 1);
  const vigour =
    0.5 * willingness +
    0.5 * clamp((input.stamina - balance.vigourStaminaFloor) / (100 - balance.vigourStaminaFloor), 0, 1);
  const recoveryFor = (share: number) =>
    (balance.recoveryBaseSeconds - balance.recoveryVigourSeconds * vigour) * clamp(share, 0, 1);
  const previous = input.burst ?? null;

  // Recovering: no burst and no drive until it is over.
  if (previous && previous.recover > 0) {
    const recover = previous.recover - seconds;
    return { pace: null, burst: recover > 0 ? { used: 0, limit: 0, recover } : null };
  }
  // A burst running on.
  if (previous && previous.used > 0) {
    if (!hasReason) {
      // The reason to run went away: recover in proportion to what he ran.
      const recover = recoveryFor(previous.used / Math.max(0.1, previous.limit));
      return { pace: null, burst: recover > 0 ? { used: 0, limit: 0, recover } : null };
    }
    const used = previous.used + seconds;
    return {
      pace: "sprint",
      burst: used >= previous.limit ? { used: 0, limit: 0, recover: recoveryFor(1) } : { ...previous, used },
    };
  }
  // A reason to run: start a burst with a chance from willingness and stamina.
  if (hasReason) {
    const startChance = clamp(
      balance.sprintBase +
        balance.sprintWorkRate * willingness +
        (balance.sprintStamina * (input.stamina - balance.staminaPivot)) / balance.staminaSpan,
      balance.minSprint,
      balance.maxSprint,
    );
    if (input.random() < startChance) {
      const limit =
        balance.burstBaseSeconds +
        balance.burstVigourSeconds * vigour +
        (input.random() - 0.5) * 2 * balance.burstJitterSeconds;
      return { pace: "sprint", burst: { used: seconds, limit, recover: 0 } };
    }
  }
  // MS2b: a supporter only drives when his spot is out of jogging reach
  // (a player with a reason who did not burst just keeps his gait).
  if (
    !hasReason &&
    supports &&
    input.targetMeters != null &&
    input.jogReachMeters != null &&
    input.targetMeters > input.jogReachMeters * balance.supportReachShare
  ) {
    return { pace: "drive", burst: null };
  }
  return { pace: null, burst: null };
}

/** R16: a holding midfielder goes into the tackle more readily, an attacking one less. */
function getTackleCommitShare(role: string): number {
  const value = toMatchRole(role);
  return value === "DM" || value === "CM" || value === "AM"
    ? MIDFIELD_ROLE_DEFENDING.tackleCommit[value]
    : 0;
}

function getMovementDeltaScale(input: {
  isIntendedReceiver: boolean;
  isKeeperAction: boolean;
  isLooseBallChase: boolean;
  isPress: boolean;
  onAttack: boolean;
  passInFlight: boolean;
  isUrgentSupport?: boolean;
}) {
  if (input.isKeeperAction) return 1.15;
  if (input.isLooseBallChase) return LOOSE_BALL_CHASE_MULTIPLIER;
  if (input.isIntendedReceiver) return 1.08;
  if (input.passInFlight && !input.onAttack) return input.isPress ? 0.58 : 0.72;
  if (input.isPress) return 0.78;
  return input.isUrgentSupport ? URGENT_SUPPORT_MULTIPLIER : 1;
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
      sprintBurst?: SprintBurst | null;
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
      // logic.md 25.36 MS2: a burst or its recovery carries over.
      sprintBurst: player.sprintBurst ?? null,
    }),
  );
  const runUpTakerId = snapshot.ball.ownerPlayerId ?? snapshot.highlight?.actorPlayerId ?? null;
  return {
    players,
    restartRunUp:
      snapshot.matchStep === "play" &&
      Number(snapshot.highlight?.restartHoldMs ?? 0) > 0 &&
      RUN_UP_EVENTS.has(snapshot.highlight?.event ?? null) &&
      runUpTakerId != null
        ? { takerId: runUpTakerId, spot: { x: snapshot.ball.x, y: snapshot.ball.y } }
        : null,
    lastPasserId: snapshot.ball.lastPasserId ?? null,
    lastPass: snapshot.ball.lastPass ?? null,
    attackingIntents: [...snapshot.homePlayers, ...snapshot.awayPlayers]
      .map((player) => player.attackingIntent)
      .filter((intent): intent is AttackingIntent => Boolean(intent)),
    ball: { x: snapshot.ball.x, y: snapshot.ball.y },
    possession: snapshot.possession,
    possessionTicks: Number(snapshot.tactical?.possessionTicks ?? 1),
    tacticalPhase: snapshot.tactical?.phase,
    matchStats: cloneMatchSummary(snapshot.matchStats),
  };
}

/**
 * logic.md 25.24 K1–K4: the shape at a kickoff, as depths in metres from the
 * player's own goal line. The back line stands at the team's defensive-line
 * height; the other lines spread in formation order up to just behind halfway.
 */
export const KICKOFF_SHAPE_BALANCE = Object.freeze({
  keeperMeters: 5,
  /** Back line at defensiveLine 0... */
  backLineMeters: 26,
  /** ...plus this much at defensiveLine 1. */
  backLinePerDefensiveLine: 12,
  /** The most advanced players, just behind the halfway line (48.3 m). */
  frontMeters: 47,
  /** Nobody but the keeper inside his own box (16.5 m), however deep his slot. */
  minOutfieldMeters: 18,
  /** Formation depth (units from the own end) of a back-line slot and of the striker's. */
  backAnchorDepth: 21,
  frontAnchorDepth: 78,
});

/** K1–K4: where a player stands for a kickoff. */
export function getKickoffShapePosition(player: {
  side: Side;
  role: string;
  anchors: TrajectoryPoint;
  defensiveTactics?: { defensiveLine?: number } | null;
}): TrajectoryPoint {
  const balance = KICKOFF_SHAPE_BALANCE;
  const anchorDepth = player.side === "home" ? 100 - player.anchors.y : player.anchors.y;
  const line = clamp(player.defensiveTactics?.defensiveLine ?? 0.5, 0, 1);
  const backLine = balance.backLineMeters + balance.backLinePerDefensiveLine * line;
  const depthMeters =
    normalizeRole(player.role) === "GK"
      ? balance.keeperMeters
      : clamp(
          backLine +
            ((anchorDepth - balance.backAnchorDepth) /
              (balance.frontAnchorDepth - balance.backAnchorDepth)) *
              (balance.frontMeters - backLine),
          balance.minOutfieldMeters,
          balance.frontMeters,
        );
  const depthUnits = depthMeters / 1.05;
  return {
    x: player.anchors.x,
    y: player.side === "home" ? 96 - depthUnits : 4 + depthUnits,
  };
}

function applyKickoffShape(homeLineup: InternalLineupPlayer[], awayLineup: InternalLineupPlayer[]) {
  [...homeLineup, ...awayLineup].forEach((player) => {
    const next = getKickoffShapePosition(player);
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
  // logic.md 25.24: second half and kickoffs after a goal use the same shape.
  const next = getKickoffShapePosition(player);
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
  // logic.md 6.5 S4: never two versions of one footballer on the pitch, even if an
  // old saved lineup has both: the first saved keeps his place, the slot of the
  // other is filled from the rest of the squad.
  const pickedIdentities = new Set<string>();
  const identityOf = (player: SimulationRosterPlayer) => player.identityKey || null;
  const isAvailable = (player: SimulationRosterPlayer) => {
    const identity = identityOf(player);
    return !identity || !pickedIdentities.has(identity);
  };
  return formation.map((slot, index) => {
    const savedSlotIndex = pool.findIndex(
      (player) => player.savedSlotId === slot.slotId && isAvailable(player),
    );
    const bestIndex =
      savedSlotIndex >= 0
        ? savedSlotIndex
        : pool.reduce(
            (best, player, playerIndex) => {
              if (!isAvailable(player)) return best;
              const score = playerFitScore(player, slot);
              return score > best.score ? { index: playerIndex, score } : best;
            },
            { index: 0, score: Number.NEGATIVE_INFINITY },
          ).index;
    const picked = pool.splice(bestIndex, 1)[0] ?? team.players[index];
    const pickedIdentity = identityOf(picked);
    if (pickedIdentity) pickedIdentities.add(pickedIdentity);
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
    // logic.md 5.10 ST7: a second striker on the slot's spot stands a little deeper.
    const slotY =
      savedY + (picked.savedY == null ? getSecondStrikerAnchorShift(savedRole) : 0);
    const anchors = side === "home" ? { x: savedX, y: slotY } : { x: savedX, y: 100 - slotY };
    // logic.md 5.10 ST3 / PB1: the slot decides whether his style works; when it
    // does, it shapes his AI profile. Without one the player is untouched.
    const activeStyle = picked.playStyle
      ? resolveActivePlayerStyle({
          playStyle: picked.playStyle,
          position: savedRole || slot.role,
          stats: picked.stats,
        })
      : null;
    const aiProfile = applyPlayerStyleTendencies(picked.aiProfile, activeStyle);
    const raw = activeStyle ? { ...picked, aiProfile } : picked;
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
      aiProfile,
      stats: picked.stats,
      feet: picked.feet,
      ...(activeStyle
        ? { playStyle: activeStyle.style, playStyleStrength: activeStyle.strength }
        : {}),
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
      raw,
    };
  });
}

export function getSimulationTeamAttackingTactics(
  team: Omit<SimulationTeamInput, "id" | "name" | "formation" | "players">,
): AttackingTactics {
  const configured = normalizeTeamTactics(team);
  // logic.md 7.7 PS3–PS4: a coach's style replaces the two style selects and
  // shifts the sliders; without one everything below is as before.
  const style = configured.playStyle ? COACH_STYLE_TUNING[configured.playStyle] : null;
  const pass = clamp(Number(style ? style.passRatio : (team.passRatio ?? 50)) / 100, 0, 1);
  const shot = clamp(Number(team.shotRatio ?? 50) / 100, 0, 1);
  const pressure = clamp(Number(team.pressure ?? 50) / 100, 0, 1);
  const mentality = getMentalityAttackBias(configured.mentality);
  const width = style
    ? clamp(levelToRatio(configured.attackingWidth, 10) + style.attack.width, 0, 1)
    : levelToRatio(configured.attackingWidth, 10);
  const playersInBox = style
    ? clamp(levelToRatio(configured.playersInBox, 10) + style.attack.box, 0, 1)
    : levelToRatio(configured.playersInBox, 10);
  const buildUpProfile = style ? style.buildUp : getPlayStyleProfile(configured.buildUpPlay);
  const chanceProfile = style ? style.chance : getPlayStyleProfile(configured.chanceCreation);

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
    // Only when set: a null style adds no key, so old snapshots hash the same.
    ...(configured.playStyle ? { playStyle: configured.playStyle } : {}),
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

  const tactics: DefensiveTactics = {
    defensiveLine: clamp(0.14 + depth * 0.65 + mentality * 0.12 + highLine * 0.2, 0, 1),
    pressingIntensity: clamp(0.22 + depth * 0.48 + mentality * 0.22 + highLine * 0.12, 0, 1),
    compactness: clamp(0.84 - width * 0.46 - mentality * 0.06, 0, 1),
    markingStyle: depth >= 0.75 ? "man" : depth <= 0.3 ? "zonal" : "hybrid",
    riskTolerance: clamp(0.26 + depth * 0.38 + mentality * 0.28 + highLine * 0.08, 0, 1),
    counterPress: clamp(0.2 + depth * 0.42 + mentality * 0.28 - counterAttack * 0.18, 0, 1),
  };
  if (!configured.playStyle) return tactics;
  // logic.md 7.7 PS4 / PS9: the style's defensive biases; the build-up select
  // no longer applies, so its counter-attack discount is taken back out.
  const bias = COACH_STYLE_TUNING[configured.playStyle].defence;
  return {
    ...tactics,
    defensiveLine: clamp(tactics.defensiveLine + bias.line, 0, 1),
    pressingIntensity: clamp(tactics.pressingIntensity + bias.press, 0, 1),
    compactness: clamp(tactics.compactness + bias.compactness, 0, 1),
    counterPress: clamp(
      0.2 + depth * 0.42 + mentality * 0.28 + bias.counterPress,
      0,
      1,
    ),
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
    const position = String(item.position || "").toUpperCase();
    // Players saved before the rename still carry AM (same position as CAM).
    const normalized = position === "AM" ? "CAM" : position;
    return preferred.includes(normalized) ? Math.max(best, Number(item.effect ?? 0)) : best;
  }, 0);
  if (slot.role === "GK")
    return positionScore * 100 + player.stats.gkKeeping + player.stats.gkReflex;
  return (
    positionScore * 100 +
    player.stats.finish * 0.55 +
    player.stats.lowPass * 0.35 +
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
    outcome?: MatchOutcomeCode;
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
    ...(tactical?.outcome ? { outcome: tactical.outcome } : {}),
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
