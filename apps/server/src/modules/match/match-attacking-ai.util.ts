/**
 * Utility AI for open-play attacking decisions.
 *
 * This module deliberately knows nothing about NestJS, persistence or rendering. The
 * simulation adapter collects a situation, this module creates/scored options, and
 * the match engine remains responsible for executing the selected action.
 */

import { getAerialLossChance, getAerialSensePenalty } from "./match-aerial-duel.util";
import { getJumpReach } from "./match-jump-reach.util";
import { toAttackingAiRole } from "./match-roles.util";
import { attackingGoalCenter, isInPenaltyArea, metersBetween, PITCH } from "./match-pitch.util";
import {
  BOX_ENTRY_BALANCE,
  getBoxDriveEnd,
  getBoxEntryChance,
  getBoxEntryOpenness,
  getBoxPassBonus,
} from "./match-box-entry.util";
import { getShotRangeMeters } from "./match-shot-range.util";
import {
  CRESCENT_SHOT_BALANCE,
  getEagleEyePlayChance,
  isCrescentShotSpot,
  isSkillShotWorthIt,
  SKILL_CHARGE_RULES,
} from "./match-skills.util";
import type { EPlayerSkill } from "src/modules/player/enum/player-skill.enum";
import {
  BUILD_UP_BALANCE,
  evaluateBoxCrowd,
  evaluateBuildUpPass,
  getCrowdedShotPenalty,
  getRecycleBonus,
  type BoxCrowd,
} from "./match-build-up.util";
import {
  getPossessionZone,
  MIDFIELD_BALANCE,
  type MidfieldDuty,
  type PossessionZone,
} from "./match-midfield.util";
import { toMatchRole } from "./match-roles.util";
import { createDeterministicSkillRandom } from "./match-random.util";
import {
  getClearShotReadChance,
  getClearShotShare,
  FREE_LONG_SHOT_BALANCE,
  getCrowdedLongShotShare,
  getHaveAGoChance,
  getPassedUpChancePenalty,
} from "./match-shot-selection.util";
import {
  classifyMidfieldRoute,
  countBypassedOpponents,
  crossesMidfieldLine,
  drawMidfieldRoute,
  evaluateCrowdSwitch,
  evaluateLinePass,
  evaluateMidfieldFeed,
  evaluateWideRun,
  funnelRoll,
  getOpenBodyValue,
  getOpponentMidfieldLineY,
  getRouteDrawSettings,
  getRouteSeenShift,
  getRouteTilts,
  isBallSideCrowded,
  isFeetPassToFreeMan,
  MIDFIELD_FUNNEL_BALANCE,
  MIDFIELD_ROUTES,
  type MidfieldRoute,
} from "./match-midfield-routes.util";
import {
  createPassAndMoveRandom,
  findPassAndMoveSpot,
  getStillOnPassLineShare,
  PASS_AND_MOVE_BALANCE,
} from "./match-pass-and-move.util";
import {
  advanceMovementPlay,
  findMovementPlay,
  getPlayMoveState,
  getPlayPassBonus,
  getPlayRead,
  getPlayRoll,
  getPlaySeenChance,
  type MovementPlay,
  type PlayPlayer,
} from "./match-movement-play.util";
import type { PlayerAIState } from "./match-movement.util";
import {
  chooseTeamIdea,
  getRestSafetyShare,
  IDEA_FULL_BACK_WEIGHT,
  IDEA_PLAY_WEIGHT,
  IDEA_ROTATION_WEIGHT,
  readTeamPicture,
  TEAM_READ_BALANCE,
  type TeamIdea,
  type TeamPicture,
} from "./match-team-read.util";
import {
  getAttackLean,
  getFlankPassBonus,
  type AttackLean,
  type MatchTeamMemory,
} from "./match-team-memory.util";
import {
  BALL_KEEPING_BALANCE,
  getBlockedCarryPenalty,
  getKeepBallReadChance,
  getRiskyPassPenalty,
  getSafeForwardBonus,
  getShieldBonus,
} from "./match-ball-keeping.util";
import {
  findTurnLane,
  getShutWay,
  getShutWayPassShift,
  getShutWaySeenChance,
  getTurnScore,
  isForwardAngle,
  keepInsideGoalLines,
  type ShutWay,
  TURN_BACK_BALANCE,
} from "./match-turn-back.util";
import {
  breaksCommitment,
  getBuildUpThird,
  getEarlyQuickPassPenalty,
  getEarlyTakeOnPenalty,
  getMarkedReceiverPenalty,
  getPressedCarryPenalty,
  SAFE_BUILD_UP_BALANCE,
} from "./match-safe-build-up.util";
import { countCrossTargets, getCrossFillPoints } from "./match-box-split.util";
import {
  BYLINE_BALANCE,
  getBylineChance,
  getBylineLane,
  getCutBackBonus,
} from "./match-byline.util";
import { getOneTouchGoalShare, getOneTouchMateShare, ONE_TOUCH_BALANCE } from "./match-one-touch.util";
import { applyRotation, findRotation, type PositionRotation } from "./match-rotation.util";
import {
  getOverlapPassBonus,
  getOverlapWaitBonus,
  planWideAttack,
  WIDE_ATTACK_BALANCE,
  type WideRunKind,
} from "./match-wide-attack.util";
import {
  getDefenderCoverage,
  getOpenGoalFactor,
  predictRushingKeeper,
} from "./match-keeper-angle.util";
import { CHANCE_CREATION_BALANCE, getCrossTarget, getThroughTarget } from "./match-chance-creation.util";
import { getLoftedFlightSeconds } from "./match-ball-flight.util";
import { estimateKeeperSweepChance, getKeeperAerialClaimChance } from "./match-keeper-claim.util";
import { estimateLoftedDeliveryLoss, getWeakFootShare } from "./match-lofted-pass.util";
import { getExpectedFootFit, getTowardWeakSide, scaleWeakFootPassShare } from "./match-foot.util";
import {
  estimatePassInterceptionChance,
  getMisplacedPassChance,
  isLoftedPassStyle,
} from "./match-pass-interception.util";
import {
  ATTACKING_RUN_BALANCE,
  type AttackingRunDecision,
  type AttackingRunTimingEvaluation,
  type RunTimingMemory,
  type RunTimingSignal,
  type RunTimingState,
  evaluateAttackingRunTiming,
  markRunAsReceiving,
} from "./match-attacking-runs.util";
import {
  ATTACKING_STRUCTURE_BALANCE,
  type AttackingStructureAssignment,
  type AttackingStructureEvaluation,
  type AttackingSupportRole,
  type AttackingTargetZone,
  evaluateAttackingStructure,
  getAttackingTargetZone,
} from "./match-attacking-structure.util";
import type { CoachPlayStyle, TeamPlayStyle } from "../team/team-tactics";
import {
  getCurlDanger,
  getCurlFit,
  getCurlQuality,
  getShooterRoom,
  getShotStyleWeights,
  hasRoomToStrike,
  pickShotStyle,
  SHOT_TYPE_BALANCE,
} from "./match-shot-type.util";
import { PLAY_STYLE_BALANCE, styleQuality } from "./match-play-style.util";
import { PLAYER_STYLE_BALANCE, playerStyleQuality } from "./match-player-style.util";

export type AttackingPoint = { x: number; y: number };
export type AttackingSide = "home" | "away";
export type PreferredFoot = "left" | "right";

export type AttackingPlayerStats = {
  /** logic.md 5.0: ground passes. */
  lowPass: number;
  /** Lofted passes: long balls, switches, crosses. */
  loftedPass: number;
  vision: number;
  /** Shooting with the feet. */
  finish: number;
  /** logic.md 5.0: jump and striking power. */
  jumping?: number;
  /** logic.md 25.63 JR1: centimetres. */
  height?: number;
  kickingPower?: number;
  balance: number;
  dribbling: number;
  acceleration: number;
  speed: number;
  stamina: number;
  tackle?: number;
  ballControl?: number;
  agility?: number;
  confidence?: number;
  technique?: number;
  composure?: number;
  heading?: number;
  anticipation?: number;
  offTheBall?: number;
  /** logic.md 25.27: reading the game off the ball when his team has it. */
  attackAwareness?: number;
  /** logic.md 25.66 DE2: share of the balls within reach he goes for. */
  engagement?: number;
  longShots?: number;
  shotPower?: number;
};

export type AttackingAiPlayer = {
  id: number;
  teamId: number;
  role: string;
  position: AttackingPoint;
  velocity: AttackingPoint;
  formationAnchor?: AttackingPoint;
  facing?: AttackingPoint;
  preferredFoot: PreferredFoot;
  /** logic.md 25.38: weak-foot level 1–5 (missing = 3). */
  weakFoot?: number;
  /** logic.md 5.10 PB5: the player style active at his slot, and its strength (ST5). */
  playStyle?: string;
  playStyleStrength?: number;
  isOffside?: boolean;
  stamina: number;
  stats: AttackingPlayerStats;
  personality?: {
    /** logic.md 25.44 / 25.46: how readily he runs without the ball. */
    offBallRunBias?: number;
    passBias: number;
    dribbleBias: number;
    flair: number;
    riskTaking: number;
    /** logic.md 25.26 L1–L3 (1 = neutral). */
    shootBias?: number;
    comboBias?: number;
    assistBias?: number;
    /** logic.md 8.5 TV5: taste for cutting inside from the flank (1 = neutral). */
    cutInsideBias?: number;
    /** logic.md 8.5 AC2b: taste for (early) crosses (1 = neutral). */
    crossBias?: number;
    /** logic.md 8.5 TV6: Crescent Shot is charged. */
    crescentReady?: boolean;
    /** logic.md 8.2 SK6: which skill bars are full. */
    shotSkillReady?: boolean;
    /** SK9: the charged shooting skill, to judge whether a shot is worth it. */
    readyShotSkill?: EPlayerSkill | null;
    dribbleSkillReady?: boolean;
    arcCrossReady?: boolean;
    eagleEyeReady?: boolean;
  };
  runMemory?: RunTimingMemory | null;
};

export type AttackingTactics = {
  risk: number;
  tempo: number;
  directness: number;
  compactness: number;
  shootingPriority: number;
  dribbleFrequency: number;
  carryDirectness: number;
  riskTolerance: number;
  width?: number;
  playersInBox?: number;
  /** Team defensive-line height 0–1 (rest-defence depth while attacking). */
  defensiveLine?: number;
  cornerCommitment?: number;
  freeKickCommitment?: number;
  buildUpStyle?: TeamPlayStyle;
  chanceCreationStyle?: TeamPlayStyle;
  /** logic.md 7.7: the coach's play style; missing = none. */
  playStyle?: CoachPlayStyle;
};

export type AttackingPassStyle =
  | "short"
  | "long"
  | "through"
  | "one_touch"
  | "one_two"
  | "cross"
  | "switch"
  | "cut_back"
  | "back"
  /** logic.md 25.31 TB2: a lofted ball over the line into the space behind it. */
  | "lob";

export type AttackingShotStyle =
  | "normal"
  | "long_range"
  | "first_time"
  | "placed"
  | "power"
  | "header";

export type AttackingActionKind = "hold" | "wait" | "carry_ball" | "dribble" | "pass" | "shoot";

export type AttackingActionMemory = {
  currentAction: AttackingActionKind | null;
  actionStartedTick: number;
  lastEvaluationTick: number;
  lastEvaluationPosition: AttackingPoint;
  minimumCommitUntilTick: number;
  dribbleCooldownUntilTick: number;
  decisionCooldownUntilTick?: number;
};
export type AttackingCommunication =
  | "request_ball"
  | "announce_run"
  | "offer_support"
  | "hold_position";
export type AttackingRunType =
  | "RECEIVE"
  | "ONE_TWO_RETURN"
  | "THIRD_MAN_RUN"
  | "OVERLAP"
  | "UNDERLAP"
  | "BOX_RUN"
  | "STRETCH"
  | "SUPPORT"
  | "HOLD_POSITION";

export type AttackingIntent = {
  playerId: number;
  runType: AttackingRunType;
  communication: AttackingCommunication;
  target: AttackingPoint;
  priority: number;
  expiresAtTick: number;
  runSignal?: RunTimingSignal;
  timingState?: RunTimingState;
  runTiming?: AttackingRunDecision;
  supportRole?: AttackingSupportRole;
  targetZone?: AttackingTargetZone;
  occupiedZoneCount?: number;
  nearestTeammateDistance?: number;
  structureReason?: string;
  midfieldDuty?: MidfieldDuty;
  /** Rest defence: units deeper than the line (marking or covering a forward). */
  lineOffset?: number;
  /** N20: he is needed now, not at a jog. */
  isUrgent?: boolean;
  /** logic.md 26.10: the passer's run to a new angle after his pass. */
  passAndMove?: {
    /** Where he played the pass from. */
    origin: AttackingPoint;
    receiverId: number;
  };
  /** logic.md 25.44: the movement play he takes part in (decoy or runner). */
  play?: MovementPlay;
  /** logic.md 25.44 MP3: how he moves in it; missing = by run type and timing. */
  moveState?: PlayerAIState;
  /** logic.md 25.46: his run in a wide attack. */
  wideRun?: WideRunKind;
  /** logic.md 25.47: he has swapped jobs with a team-mate. */
  rotation?: PositionRotation;
  /** logic.md 25.48 TR3: the team's idea, the same on every intent of the frame. */
  teamIdea?: TeamIdea;
};

export type ActiveAttackingCombination = {
  kind: "one_two" | "triangle";
  step: 1 | 2;
  initiatorPlayerId: number;
  wallPlayerId: number;
  thirdRunnerPlayerId: number | null;
};

export type CollectAttackingSituationInput = {
  carrier: AttackingAiPlayer;
  teammates: AttackingAiPlayer[];
  opponents: AttackingAiPlayer[];
  ball: AttackingPoint;
  side: AttackingSide;
  tick: number;
  possessionTicks: number;
  latestEvent?: string | null;
  lastPassStyle?: AttackingPassStyle | null;
  /** logic.md 25.57 TC7: he has jumped for it and heads it at goal: nothing else to choose. */
  headsAtGoal?: boolean;
  tactics?: Partial<AttackingTactics>;
  activeCombination?: ActiveAttackingCombination | null;
  actionMemory?: AttackingActionMemory | null;
  /** Who played the ball to the carrier, and how many short exchanges came before (N26). */
  previousPasserId?: number | null;
  /** N45: the connector (N8) of the previous frame keeps the duty. */
  previousConnectorId?: number | null;
  /** logic.md 26.10 PM6: the run to a new angle the previous passer is still making. */
  previousPasserMove?: AttackingIntent | null;
  /** logic.md 25.44: the movement play of the previous frame. */
  activePlay?: MovementPlay | null;
  /** logic.md 25.47: the two players who have swapped jobs. */
  activeRotation?: PositionRotation | null;
  /** logic.md 25.46: the full back running with the winger since the last frame. */
  wideRunnerId?: number | null;
  /** logic.md 25.48 TR3: what the team set out to do in the last frames. */
  activeIdea?: TeamIdea | null;
  /** logic.md 25.50. */
  teamMemory?: MatchTeamMemory | null;
  /**
   * logic.md 26.10 PM3–PM4: the pass that reached the carrier: where it was
   * played from, and whether it was itself a return to its passer.
   */
  previousPass?: { from: AttackingPoint; isReturn: boolean } | null;
  /** A keeper with the ball in his hands cannot be closed down or charged down. */
  isBallInHands?: boolean;
  /** One-touch play: the ball is hit as it arrives (N40–N43). */
  isFirstTouch?: boolean;
  /** logic.md 8.3 EE3: the ball came from an Eagle Eye pass: finish it first time. */
  isSkillAssist?: boolean;
  /** logic.md 8.3 EE7: the forward Eagle Eye would find now and his first-time xG. */
  eagleEyeTarget?: { receiverId: number; expectedGoal: number } | null;
};

export type AttackingSituation = CollectAttackingSituationInput & {
  direction: -1 | 1;
  goal: AttackingPoint;
  keeper: AttackingAiPlayer | null;
  /** Congestion around the carrier (opponents within 18 units); saturates near goal. */
  pressure: number;
  /**
   * Opponents actually closing the carrier down (within 7 units). Drives the
   * "release the ball" decisions, which must not fire just because the final
   * third is crowded (plan.md 1.8).
   */
  closePressure: number;
  nearestOpponentDistance: number;
  staminaRatio: number;
  bodyAlignment: number;
  tactics: AttackingTactics;
  isTransition: boolean;
  /** Frames the side has had the ball (logic.md 28 MF10 reads the first ones as the counter). */
  possessionTicks?: number;
  isOneTouchWindow: boolean;
  isSettlingAfterReceive: boolean;
  runTiming: AttackingRunTimingEvaluation;
  attackingStructure: AttackingStructureEvaluation;
  /** Z1 / Z2 / Z3 of logic.md 26.2. */
  possessionZone: PossessionZone;
  boxCrowd: BoxCrowd;
  /** logic.md 25.44 MP3: the movement play that is on, read for this frame. */
  movementPlay?: MovementPlay | null;
  /** logic.md 25.47 RO3: the swap that is on, and the team as the structure sees it. */
  rotation?: PositionRotation | null;
  structurePlayers?: AttackingAiPlayer[];
  /** logic.md 25.48: what the team sees, and what it does about it. */
  teamPicture?: TeamPicture;
  teamIdea?: TeamIdea;
  /** logic.md 25.50 TA2: what the team makes of its attacks so far. */
  attackLean?: AttackLean | null;
};

export type CarryOptionMetrics = {
  forwardSpace: number;
  corridorSafety: number;
  progressionValue: number;
  dangerProgression: number;
  turnoverRisk: number;
  facingGoalBonus: number;
  roleCarryBias: number;
  directBlockerDistance: number;
  /** logic.md 25.64 QD2: he turns back or across, with this much room (0–1). */
  isTurn?: boolean;
  turnRoom?: number;
};

export type DribbleOptionMetrics = {
  duelDistance: number;
  duelOpportunity: number;
  successProbability: number;
  escapeValue: number;
  roleDribbleBias: number;
  /** logic.md 25.35 DR4: one defender close and nobody covering him. */
  isOneVOne?: boolean;
  /** DR2: the target is behind the defender (a real take-on, not a side-step). */
  goesPast?: boolean;
};

export type PassOptionMetrics = {
  distance: number;
  progression: number;
  laneSafety: number;
  interceptionRisk: number;
  /** Chance that the pass is cut out, from the model that resolves it. */
  interceptionChance?: number;
  /** Real chance that it arrives: not cut out and not misplaced. */
  deliveryChance?: number;
  /** logic.md 25.63 AD19: chance that a defender goes up for this lofted ball and wins it. */
  aerialLoss?: number;
  /** Units between the target and the nearest opponent. */
  receiverGap?: number;
  receiverDuty?: MidfieldDuty | null;
  /** Build-up rules that applied (codes of logic.md 26) and what they are worth. */
  buildUpAdjustment?: number;
  buildUpCodes?: string[];
  receiverSpace: number;
  receptionQuality: number;
  movementValue: number;
  completionProbability: number;
  travelSeconds: number;
  receiverAdvantage: number;
  lineBreakValue: number;
  chanceCreationValue: number;
  /** xG of a first-time finish by the receiver at the pass target (plan.md 1.8). */
  receiverShotXg: number;
  /** completionProbability × receiverShotXg: the chance this pass creates. */
  expectedChanceXg: number;
  predictedOffsideRisk: number;
  timingQuality: number;
  passReleaseTime: number;
  predictedRunnerPosition: AttackingPoint;
  predictedOffsideLine: number;
  possessionRetention: number;
  pressureRelief: number;
  supportConnection: number;
  switchPlayValue: number;
  midfieldConnection: number;
  skippedLines: number;
  directPass: boolean;
  directPassAllowed: boolean;
  directPassPenalty: number;
};

export type ShotOptionMetrics = {
  distanceToGoal: number;
  angleQuality: number;
  sightQuality: number;
  blockerRisk: number;
  keeperExposure: number;
  footFit: number;
  expectedGoalValue: number;
  maximumDistance: number;
  longShotQuality: number;
  distancePenalty: number;
  blockedShotPenalty: number;
  badAnglePenalty: number;
  weakFootPenalty: number;
  pressurePenalty: number;
  lowExpectedGoalPenalty: number;
};

export type AttackingOption = {
  id: string;
  kind: AttackingActionKind;
  target: AttackingPoint;
  receiverId?: number;
  passStyle?: AttackingPassStyle;
  shotStyle?: AttackingShotStyle;
  pass?: PassOptionMetrics;
  shot?: ShotOptionMetrics;
  carry?: CarryOptionMetrics;
  dribble?: DribbleOptionMetrics;
  baseScore: number;
  executionError: number;
  reasons: string[];
  runTiming?: AttackingRunDecision;
  rejectedReason?: string;
  /** logic.md 30 BL11: he has decided to take this shot now. */
  haveAGo?: boolean;
};

export type ScoredAttackingOption = AttackingOption & {
  utility: number;
  noise: number;
  finalScore: number;
};

export type AttackingDecision = {
  /** Best short pass that is on (0–1): decides whether the ball is cleared (25.7). */
  bestOutlet: number;
  situation: AttackingSituation;
  selected: ScoredAttackingOption;
  options: ScoredAttackingOption[];
  intentions: AttackingIntent[];
  runTiming: AttackingRunTimingEvaluation;
  attackingStructure: AttackingStructureEvaluation;
  debugLog: string[];
  nextActionMemory: AttackingActionMemory;
  scoreLog: {
    carryBall: number | null;
    dribble: number | null;
    pass: number | null;
    shoot: number | null;
    hold: number | null;
    selected: AttackingActionKind;
    passRequiredAdvantage: number;
    currentAction: AttackingActionKind | null;
    pressure: number;
    selectedReceiverId: number | null;
    rejectedPasses: Array<{ id: string; receiverId: number | null; reason: string }>;
    rejectedShots: Array<{ id: string; reason: string }>;
  };
};

export const ATTACKING_AI_BALANCE = Object.freeze({
  passCorridorRadius: 4.8,
  hardInterceptionRisk: 0.78,
  passSpeed: 27,
  maxPredictionSeconds: 1.65,
  randomUtilityNoise: 2.2,
  minimumIntentSpacing: ATTACKING_STRUCTURE_BALANCE.minimumTeammateSpacing,
  /** Metres; hard cap on any shot, whatever the role range (plan.md 1.3). */
  shotMaximumDistance: 34,
  /** Shots below this xG are never taken (logic.md 25.29 SC1; was 0.025). */
  minimumShotXg: 0.008,
  /** SC1: under this xG a shot is speculative and only wins when nothing better is on... */
  speculativeShotXg: 0.025,
  /** ...losing up to this many points (full at minimumShotXg, none at speculativeShotXg). */
  speculativeShotPenalty: 15,
  /** logic.md 8.3 EE3: pull toward the first-time shot after an Eagle Eye pass. */
  skillAssistShotBonus: 40,
  /** Q1: points lost per metre beyond the role's comfortable shooting range (SC1; was 3). */
  beyondRangePenaltyPerMeter: 2,
  /** Q2: from this xG on, the position makes no difference to the shot. */
  roleBiasFadeXg: 0.25,
  /**
   * xG at which the shot utility reaches ~63 (1 − e⁻¹) on the 0–100 option
   * scale: 0.02 xG ≈ 63, 0.04 ≈ 86, 0.08 ≈ 98.
   */
  shotXgUtilityScale: 0.02,
  /** Utility lost when the carrier is still settling a pass he just received. */
  shotSettlingPenalty: 10,
  /** Radius (pitch units) of the opponents that count as closing the carrier down. */
  closePressureRadius: 7,
  /**
   * Utility a pass gains for the chance it creates:
   * passChanceWeight × (1 − e^(−expectedChanceXg / passChanceXgScale)).
   * 0.1 expected xG ≈ +32, 0.05 ≈ +23, 0.01 ≈ +6.
   */
  passChanceWeight: 40,
  /** Passes shorter than this (metres) lose up to tooShortPassPenalty points. */
  comfortablePassMeters: 8,
  tooShortPassPenalty: 14,
  /** logic.md 25.26 L1: utility per unit of shootBias above 1, full from this xG. */
  personalShotWeight: 18,
  personalShotFullXg: 0.06,
  /** L2: utility per unit of comboBias above 1 on a combination pass. */
  personalComboWeight: 20,
  /** N26: giving the ball straight back without gaining ground. */
  returnPassPenalty: 9,
  /** logic.md 26.10 PM3: straight back to a passer still standing where he passed from. */
  unmovedReturnPenalty: 18,
  /** PM4: a second return in a row (A→B→A→B). */
  secondReturnPenalty: 24,
  /** PM5: share of the PM3 / PM4 penalties kept when he is closed down hard. */
  pressuredReturnPenaltyShare: 0.4,
  /** PM5: the penalties start to ease from this close pressure up to strongPressureThreshold. */
  returnPenaltyPressureFrom: 0.4,
  /** PM5: share of the penalties at vision 0; vision 50 gives 100 %, vision 100 gives 130 %. */
  returnPenaltyVisionFloor: 0.7,
  passChanceXgScale: 0.06,
  /**
   * Utility lost per unit of real interception risk: losing the ball in front
   * of one's own goal costs far more than in the opponent's box.
   */
  turnoverCostOwnGoal: 62,
  turnoverCostOpponentGoal: 26,
  /** A cross that is headed away is a second ball in their box, not a lost attack. */
  deliveryTurnoverShare: 0.35,
  /** S1: utility moved from shooting now to carrying on when that is clearly better. */
  carryToShootGain: 46,
  carryToShootMinMeters: 9,
  carryToShootClearUnits: 9,
  directPassPenalty: 18,
  directPassRequiredAdvantage: 10,
  midfieldConnectionBonus: 12,
  circulationPassRequiredAdvantage: 1.5,
  transitionTicks: 7,
  passRequiredAdvantage: 8,
  currentActionBonus: 7,
  actionHysteresis: 5,
  dribbleCooldownTicks: 5,
  minimumPossessionTimeSeconds: 0.4,
  minimumActionCommitTicks: 2,
  decisionCooldownTicks: 1,
  strongPressureThreshold: 0.66,
  dangerousPassLineBreak: 0.62,
  reevaluationMinSeconds: 0.3,
  reevaluationMaxSeconds: 0.6,
  reevaluationDistance: 3.5,
});

export function normalizeAttackingTactics(
  tactics: Partial<AttackingTactics> = {},
): AttackingTactics {
  return {
    risk: clamp01(tactics.risk ?? 0.5),
    tempo: clamp01(tactics.tempo ?? 0.5),
    directness: clamp01(tactics.directness ?? 0.5),
    compactness: clamp01(tactics.compactness ?? 0.5),
    shootingPriority: clamp01(tactics.shootingPriority ?? 0.5),
    dribbleFrequency: clamp01(tactics.dribbleFrequency ?? 0.56),
    carryDirectness: clamp01(tactics.carryDirectness ?? tactics.directness ?? 0.5),
    riskTolerance: clamp01(tactics.riskTolerance ?? tactics.risk ?? 0.5),
    width: clamp01(tactics.width ?? 0.5),
    playersInBox: clamp01(tactics.playersInBox ?? 0.5),
    defensiveLine: clamp01(tactics.defensiveLine ?? 0.5),
    // logic.md 7.7: kept only when set, so a team without a style is unchanged.
    ...(tactics.playStyle ? { playStyle: tactics.playStyle } : {}),
  };
}

export function collectAttackingSituation(
  input: CollectAttackingSituationInput,
): AttackingSituation {
  const direction: -1 | 1 = input.side === "home" ? -1 : 1;
  // The real goal line (y = 4 / 96), shared with the shot resolver.
  const goal = attackingGoalCenter(input.side);
  const distances = input.opponents.map((opponent) =>
    distance(input.carrier.position, opponent.position),
  );
  const nearestOpponentDistance = distances.length ? Math.min(...distances) : 100;
  const openPlayPressure = clamp01(
    input.opponents.reduce((sum, opponent) => {
      const gap = distance(input.carrier.position, opponent.position);
      if (gap >= 18) return sum;
      const closing = dot(
        normalize(sub(input.carrier.position, opponent.position)),
        opponent.velocity,
      );
      return sum + Math.max(0, (18 - gap) / 18) * (1 + clamp(closing / 12, 0, 0.35));
    }, 0) / 1.75,
  );
  const pressure = input.isBallInHands ? openPlayPressure * 0.3 : openPlayPressure;
  const openPlayClosePressure = clamp01(
    input.opponents.reduce((sum, opponent) => {
      const gap = distance(input.carrier.position, opponent.position);
      if (gap >= ATTACKING_AI_BALANCE.closePressureRadius) return sum;
      const closing = dot(
        normalize(sub(input.carrier.position, opponent.position)),
        opponent.velocity,
      );
      return (
        sum +
        Math.max(0, (ATTACKING_AI_BALANCE.closePressureRadius - gap) / ATTACKING_AI_BALANCE.closePressureRadius) *
          (1 + clamp(closing / 12, 0, 0.35))
      );
    }, 0) / 1.1,
  );
  const closePressure = input.isBallInHands ? 0 : openPlayClosePressure;
  const facing = getFacing(input.carrier, direction);
  const bodyAlignment = clamp01(
    (dot(facing, normalize(sub(goal, input.carrier.position))) + 1) / 2,
  );

  const base = {
    ...input,
    direction,
    goal,
    keeper: input.opponents.find((player) => normalizeRole(player.role) === "GK") ?? null,
    pressure,
    closePressure,
    nearestOpponentDistance,
    staminaRatio: getStaminaRatio(input.carrier),
    bodyAlignment,
    tactics: normalizeAttackingTactics(input.tactics),
    isTransition: input.possessionTicks <= ATTACKING_AI_BALANCE.transitionTicks,
    possessionTicks: input.possessionTicks,
    isOneTouchWindow:
      Boolean(input.isFirstTouch) || input.latestEvent === "PASS" || input.latestEvent === "pass",
    isSettlingAfterReceive:
      !input.isFirstTouch &&
      (input.latestEvent === "PASS" || input.latestEvent === "pass") &&
      ATTACKING_AI_BALANCE.minimumPossessionTimeSeconds > 0 &&
      pressure < ATTACKING_AI_BALANCE.strongPressureThreshold,
  };
  const runTiming = evaluateAttackingRunTiming({
    tick: input.tick,
    side: input.side,
    ball: input.ball,
    // While the carrier controls the ball, its release-point projection follows
    // the carrier rather than treating the ball as stationary.
    ballVelocity: input.carrier.velocity,
    carrier: input.carrier,
    runners: input.teammates,
    defenders: input.opponents,
    // Close pressure, not area congestion: the latter is ~1 in every final
    // third and made every runner abort his run (plan.md Phase 7).
    pressure: closePressure,
    possessionTicks: input.possessionTicks,
    tactics: {
      tempo: base.tactics.tempo,
      directness: base.tactics.directness,
      compactness: base.tactics.compactness,
      riskTolerance: base.tactics.riskTolerance,
      playersInBox: base.tactics.playersInBox,
    },
  });
  let plannedIdea: TeamIdea | null = null;
  const evaluateStructure = (players: AttackingAiPlayer[]) =>
    evaluateAttackingStructure({
    side: input.side,
    ball: input.ball,
    carrierId: input.carrier.id,
    players,
    pressure,
    compactness: base.tactics.compactness,
    directness: base.tactics.directness,
    isTransition: base.isTransition,
    overloadFlank: plannedIdea?.kind === "overload_flank" ? plannedIdea.flank : 0,
    defensiveLine: base.tactics.defensiveLine,
    carrierRole: input.carrier.role,
    opponents: input.opponents,
    previousConnectorId: input.previousConnectorId ?? null,
    lastPasserId: input.previousPasserId ?? null,
    tick: input.tick,
  });
  // logic.md 25.48 TR1–TR3: one picture and one idea for the whole team; the
  // swaps, plays and wide runs below follow it.
  const toReadPlayer = (player: AttackingAiPlayer) => ({
    id: player.id,
    role: player.role,
    position: player.position,
    velocity: player.velocity,
    speed: player.stats.speed,
  });
  const teamPicture = readTeamPicture({
    side: input.side,
    ball: input.ball,
    own: input.teammates.map(toReadPlayer),
    opponents: input.opponents.map(toReadPlayer),
    phase: getPossessionZone(input.side, input.ball.y),
    isTransition: base.isTransition,
    pressure: closePressure,
  });
  const readers = [...input.teammates]
    .sort(
      (left, right) =>
        distance(left.position, input.ball) - distance(right.position, input.ball) ||
        left.id - right.id,
    )
    .slice(0, 6);
  const teamRead =
    readers.reduce(
      (sum, player) =>
        sum +
        getPlayRead(
          ((player.stats.attackAwareness ?? player.stats.vision) + player.stats.vision) / 2,
        ),
      0,
    ) / Math.max(1, readers.length);
  // logic.md 25.50 TA2.
  const attackLean = getAttackLean(input.teamMemory, input.side, teamRead);
  const teamIdea = chooseTeamIdea({
    picture: teamPicture,
    previous: input.activeIdea,
    tick: input.tick,
    teamRead,
    lean: attackLean,
    coachStyle: base.tactics.playStyle ?? null,
    random: createDeterministicSkillRandom(input.tick * 73 + 41, input.carrier.teamId ?? 1),
  });
  plannedIdea = teamIdea;
  // logic.md 25.47: the swap that is on, or a new one when it saves both the run.
  let rotation =
    input.activeRotation &&
    input.activeRotation.expiresAtTick >= input.tick &&
    [input.activeRotation.firstId, input.activeRotation.secondId].every((id) =>
      input.teammates.some((player) => player.id === id),
    )
      ? input.activeRotation
      : null;
  let attackingStructure = evaluateStructure(applyRotation(input.teammates, rotation));
  if (
    !rotation &&
    !base.isTransition &&
    getPossessionZone(input.side, input.ball.y) !== "launch"
  ) {
    const spots = new Map(
      attackingStructure.assignments.map((assignment) => [assignment.playerId, assignment.target]),
    );
    rotation = findRotation({
      tick: input.tick,
      players: input.teammates.map((player) => ({
        id: player.id,
        role: player.role,
        position: player.position,
        read: getPlayRead(player.stats.attackAwareness ?? player.stats.vision),
      })),
      spotOf: (playerId) => spots.get(playerId) ?? null,
      excludedIds: new Set([input.carrier.id]),
      teamWeight: IDEA_ROTATION_WEIGHT[teamIdea.kind],
      random: createDeterministicSkillRandom(input.tick * 67 + 37, input.carrier.id),
    });
    if (rotation) attackingStructure = evaluateStructure(applyRotation(input.teammates, rotation));
  }
  return {
    ...base,
    teamPicture,
    teamIdea,
    attackLean,
    rotation,
    structurePlayers: applyRotation(input.teammates, rotation),
    runTiming,
    attackingStructure,
    possessionZone: getPossessionZone(input.side, input.ball.y),
    boxCrowd: evaluateBoxCrowd({
      shooter: input.carrier.position,
      goal,
      opponents: input.opponents
        .filter((player) => normalizeRole(player.role) !== "GK")
        .map((player) => player.position),
    }),
    movementPlay: input.activePlay
      ? advanceMovementPlay({
          play: input.activePlay,
          tick: input.tick,
          side: input.side,
          ball: input.ball,
          carrierId: input.carrier.id,
          teammates: input.teammates.map(toPlayPlayer),
          opponents: input.opponents,
          random: createDeterministicSkillRandom(input.tick * 53 + 29, input.activePlay.runnerId),
        })
      : null,
  };
}

/** logic.md 25.44: what a movement play reads of a player. */
function toPlayPlayer(player: AttackingAiPlayer): PlayPlayer {
  return {
    id: player.id,
    role: player.role,
    position: player.position,
    attackAwareness: player.stats.attackAwareness ?? player.stats.vision,
    speed: player.stats.speed,
    playStyle: player.playStyle ?? null,
    playStyleStrength: player.playStyleStrength ?? null,
    isOffside: player.isOffside,
    runBias: player.personality?.offBallRunBias ?? 1,
  };
}

/** logic.md 25.48 TR4: a carrier who sees what the team is after plays for it. */
function applyTeamIdea(situation: AttackingSituation, scored: AttackingOption[]): void {
  const idea = situation.teamIdea;
  const picture = situation.teamPicture;
  if (!idea || !picture || (idea.kind !== "switch" && idea.kind !== "keep")) return;
  const seen = getPlaySeenChance({
    vision: situation.carrier.stats.vision,
    closePressure: situation.closePressure,
  });
  if (getPlayRoll(idea, situation.carrier.id, 7) >= seen) return;
  scored.forEach((option) => {
    if (option.kind !== "pass" || !option.pass) return;
    if (idea.kind === "switch") {
      const across = (option.target.x - situation.carrier.position.x) * idea.flank;
      if (across < 22) return;
      option.baseScore +=
        TEAM_READ_BALANCE.switchPassBonus * clamp01(0.5 + picture.controlAt(option.target) / 2);
    } else if (option.pass.completionProbability >= SAFE_PASS_COMPLETION) {
      option.baseScore += TEAM_READ_BALANCE.keepPassBonus;
    }
  });
}

/** logic.md 25.50 TA2: a carrier who has noticed looks to the flank that works. */
function applyTeamMemory(situation: AttackingSituation, scored: AttackingOption[]): void {
  if (!situation.attackLean?.flank || !situation.teamIdea) return;
  const seen = getPlaySeenChance({
    vision: situation.carrier.stats.vision,
    closePressure: situation.closePressure,
  });
  if (getPlayRoll(situation.teamIdea, situation.carrier.id, 29) >= seen) return;
  scored.forEach((option) => {
    if (option.kind !== "pass" || !option.pass) return;
    option.baseScore += getFlankPassBonus({
      lean: situation.attackLean,
      from: situation.carrier.position,
      to: option.target,
    });
  });
}

/**
 * logic.md 25.58 AF1–AF2: a carrier who sees that nothing is on keeps the ball:
 * the risky pass and the carry into a man give way to the safe pass, and with
 * no safe pass he shields it. A counter-attack is played at full risk.
 */
function applyBallKeeping(situation: AttackingSituation, scored: AttackingOption[]): void {
  const carrier = situation.carrier;
  if (normalizeRole(carrier.role) === "GK" || situation.teamIdea?.kind === "counter") return;
  // logic.md 25.61 SB2–SB8: a ball lost here is the dearest one.
  const third = getBuildUpThird(situation.side, carrier.position);
  const reads =
    createDeterministicSkillRandom(situation.tick * 53 + 31, carrier.id)() <
    (third === "final" ? 0 : SAFE_BUILD_UP_BALANCE.readBonus[third]) +
    getKeepBallReadChance({
      vision: carrier.stats.vision,
      composure: getComposure(carrier),
      closePressure: situation.closePressure,
      justWonBall: situation.isTransition,
    });
  if (!reads) return;
  const hasSafeOutlet = scored.some(
    (option) =>
      option.kind === "pass" &&
      (option.pass?.deliveryChance ?? 0) >= BALL_KEEPING_BALANCE.outletDelivery &&
      (option.pass?.receiverGap ?? 0) >= BALL_KEEPING_BALANCE.outletGapUnits,
  );
  scored.forEach((option) => {
    let shift = 0;
    if (option.kind === "pass" && option.pass) {
      if (option.passStyle === "cross" || option.passStyle === "cut_back") return;
      const deliveryChance = option.pass.deliveryChance ?? option.pass.completionProbability;
      shift =
        // Along the ground only: building up is not hitting it long.
        (third === "final" || isLoftedPassStyle(option.passStyle ?? "short")
          ? 1
          : SAFE_BUILD_UP_BALANCE.forwardScale[third]) *
        getSafeForwardBonus({
          deliveryChance,
          receiverGap: option.pass.receiverGap ?? 99,
          progression: option.pass.progression,
        });
      shift -=
        (third === "final" ? 1 : SAFE_BUILD_UP_BALANCE.riskScale[third]) *
        getRiskyPassPenalty({
          deliveryChance,
          expectedChanceXg: option.pass.expectedChanceXg,
          isFinalThird: situation.possessionZone === "finish",
          hasSafeOutlet,
        });
      shift -= getMarkedReceiverPenalty({
        targetThird: getBuildUpThird(situation.side, option.target),
        receiverGap: option.pass.receiverGap ?? 99,
      });
      shift -= getEarlyQuickPassPenalty({
        third,
        passStyle: option.passStyle,
        hasSafeOutlet,
        expectedChanceXg: option.pass.expectedChanceXg,
      });
    } else if (option.kind === "dribble") {
      shift = -getEarlyTakeOnPenalty(third, hasSafeOutlet);
    } else if (option.kind === "carry_ball" && option.carry) {
      shift =
        -(third === "final" ? 1 : SAFE_BUILD_UP_BALANCE.blockedCarryScale[third]) *
        getBlockedCarryPenalty({
          blockerUnits: option.carry.directBlockerDistance,
          hasSafeOutlet,
        });
      shift -= getPressedCarryPenalty({
        third,
        closePressure: situation.closePressure,
        hasSafeOutlet,
      });
    } else if (option.kind === "hold") {
      shift = getShieldBonus({
        closePressure: situation.closePressure,
        strength: carrier.stats.balance,
        hasSafeOutlet,
        wasHolding: situation.actionMemory?.currentAction === "hold",
      });
    }
    option.baseScore = Math.max(0, option.baseScore + shift);
  });
}

/**
 * logic.md 25.63 AD19: before he hits it high he asks who will win it: a ball
 * up to a man with his back to it, against a taller or better jumper, loses
 * points. A passer with vision sees it, a poor one hits it all the same.
 */
function applyAerialSense(situation: AttackingSituation, scored: AttackingOption[]): void {
  scored.forEach((option) => {
    const aerialLoss = option.pass?.aerialLoss ?? 0;
    if (aerialLoss <= 0) return;
    option.baseScore = Math.max(
      0,
      option.baseScore -
        getAerialSensePenalty({
          aerialLoss,
          vision: situation.carrier.stats.vision,
          directness: situation.tactics.directness,
        }),
    );
  });
}

/** logic.md 25.58 AF6–AF7: round the outside to the byline, and back to the man who arrives. */
function applyBylineAttack(situation: AttackingSituation, scored: AttackingOption[]): void {
  const goesOutside = getBylineDrive(situation) != null;
  // AF8: who is there for a cross.
  const crossPoints = scored.some((option) => option.passStyle === "cross")
    ? getCrossFillPoints({
        men: countCrossTargets({
          players: situation.teammates.filter(
            (player) =>
              player.id !== situation.carrier.id && normalizeRole(player.role) !== "GK",
          ),
          goalLineY: PITCH.attackingGoalLineY[situation.side],
        }),
        vision: situation.carrier.stats.vision,
      })
    : 0;
  const isOutsideBox = !isInPenaltyArea(situation.carrier.position, situation.side);
  scored.forEach((option) => {
    // AF10: a man with room in the box is what they are looking for.
    if (isOutsideBox && option.pass && isInPenaltyArea(option.target, situation.side)) {
      option.baseScore += getBoxPassBonus({
        receiverGap: option.pass.receiverGap ?? 0,
        deliveryChance: option.pass.deliveryChance ?? option.pass.completionProbability,
      });
    }
    if (option.passStyle === "cross") {
      option.baseScore = Math.max(0, option.baseScore + crossPoints);
    } else if (option.kind === "carry_ball" && goesOutside) {
      option.baseScore += BYLINE_BALANCE.carryPoints;
    } else if (option.passStyle === "cut_back" && option.pass) {
      option.baseScore += getCutBackBonus({
        expectedChanceXg: option.pass.expectedChanceXg,
        vision: situation.carrier.stats.vision,
      });
    }
  });
}

/** logic.md 25.64 QD2–QD3: with no way forward he turns, and looks for the man behind or beside him. */
function applyTurnBack(situation: AttackingSituation, scored: AttackingOption[]): void {
  const carry = scored.find((option) => option.kind === "carry_ball" && option.carry);
  const goesOn = !carry?.carry?.isTurn && (getBoxDrive(situation).target || getBylineDrive(situation));
  const way = goesOn ? null : getSeenShutWay(situation);
  if (!way) return;
  // QD3: two men in front but a free man beyond them: he plays it there.
  const hasAngle = scored.some(
    (option) =>
      option.kind === "pass" &&
      option.pass != null &&
      option.rejectedReason == null &&
      isForwardAngle({
        progression: option.pass.progression,
        deliveryChance: option.pass.deliveryChance ?? option.pass.completionProbability,
        receiverGap: option.pass.receiverGap ?? 99,
      }),
  );
  if (way === "wall" && hasAngle) return;
  scored.forEach((option) => {
    let shift = 0;
    if (option === carry && option.carry?.isTurn) {
      option.baseScore = Math.max(option.baseScore, getTurnScore(option.carry.turnRoom ?? 0));
    } else if (option.kind === "dribble") {
      shift = -TURN_BACK_BALANCE.takeOnPoints;
    } else if (option.kind === "pass" && option.pass) {
      shift = getShutWayPassShift({
        progression: option.pass.progression,
        deliveryChance: option.pass.deliveryChance ?? option.pass.completionProbability,
        receiverGap: option.pass.receiverGap ?? 99,
        expectedChanceXg: option.pass.expectedChanceXg,
        isDelivery: option.passStyle === "cross" || option.passStyle === "cut_back",
      });
    }
    option.baseScore = Math.max(0, option.baseScore + shift);
  });
}

/** logic.md 25.58 AF4: playing it first time, he looks for the free man next to him. */
function applyOneTouchPass(situation: AttackingSituation, scored: AttackingOption[]): void {
  if (!situation.isFirstTouch) return;
  const points =
    ONE_TOUCH_BALANCE.passBonus *
    getOneTouchGoalShare(metersBetween(situation.carrier.position, situation.goal));
  if (points <= 0) return;
  const opponents = getOutfieldOpponents(situation).map((opponent) => opponent.position);
  scored.forEach((option) => {
    if (option.passStyle !== "one_touch") return;
    option.baseScore +=
      points *
      getOneTouchMateShare({ from: situation.carrier.position, mate: option.target, opponents });
  });
}

/** logic.md 25.46 WA5: the winger uses the full back who has come round him. */
function applyWideAttack(situation: AttackingSituation, scored: AttackingOption[]): void {
  const runner = situation.teammates.find((player) => player.id === situation.wideRunnerId);
  if (!runner || runner.id === situation.carrier.id) return;
  const carrier = situation.carrier;
  const offCentre = Math.abs(carrier.position.x - 50);
  if (offCentre < WIDE_ATTACK_BALANCE.wideOffset) return;
  const isOutside = Math.abs(runner.position.x - 50) > offCentre;
  // WA7: he has seen him coming, and waits for him or draws his man inside.
  const forward = situation.side === "home" ? -1 : 1;
  const wait =
    getPlayRoll(
      { startedAtTick: Math.floor(situation.tick / WIDE_ATTACK_BALANCE.holdTicks) },
      carrier.id,
      23,
    ) < getPlaySeenChance({ vision: carrier.stats.vision, closePressure: situation.closePressure })
      ? getOverlapWaitBonus({
          metersBehind: (carrier.position.y - runner.position.y) * forward * 1.05,
          closePressure: situation.closePressure,
        })
      : 0;
  scored.forEach((option) => {
    if (wait > 0 && (option.kind === "hold" || option.kind === "wait")) {
      option.baseScore += wait;
    }
    if (option.kind === "pass" && option.pass && option.receiverId === runner.id) {
      option.baseScore += getOverlapPassBonus({
        side: situation.side,
        ball: carrier.position,
        fullBack: option.target,
        opponents: situation.opponents,
      });
    } else if (
      (isOutside || wait > 0) &&
      option.kind === "carry_ball" &&
      Math.abs(option.target.x - 50) < offCentre - 1
    ) {
      option.baseScore += WIDE_ATTACK_BALANCE.tuckInBonus;
    }
  });
}

/**
 * logic.md 25.44 MP5–MP6: a carrier who reads the play looks for the runner in
 * the room it opened, or for the decoy when nobody went with him.
 */
function applyMovementPlay(situation: AttackingSituation, scored: AttackingOption[]): void {
  const play = situation.movementPlay;
  if (!play) return;
  const seen = getPlaySeenChance({
    vision: situation.carrier.stats.vision,
    closePressure: situation.closePressure,
  });
  if (getPlayRoll(play, situation.carrier.id, 5) >= seen) return;
  scored.forEach((option) => {
    if (option.kind !== "pass" || !option.pass || option.receiverId == null) return;
    const bonus = getPlayPassBonus({
      play,
      receiverId: option.receiverId,
      target: option.target,
      carrierId: situation.carrier.id,
      opponents: situation.opponents,
    });
    if (bonus) option.baseScore = Math.max(0, option.baseScore + bonus);
  });
}

/**
 * logic.md 27.2 R3, R6–R9: what each midfield position tends to do on the
 * ball. Points on the 0–100 option scale: they shift the choice, the random
 * noise stays, so no option is ever ruled out by position.
 */
export const MIDFIELD_ROLE_TENDENCY = Object.freeze({
  DM: { longShot: -4, safePass: 4, decisivePass: -3, tempoHold: 2, switchPass: 3 },
  CM: { longShot: 0, safePass: 2, decisivePass: 1, tempoHold: 3, switchPass: 3 },
  AM: { longShot: 4, safePass: 0, decisivePass: 5, tempoHold: 0, switchPass: 0 },
});
/** R3: shots from this far (metres) count as long shots. */
const LONG_SHOT_METERS = 20;
/** R6: a pass that keeps the ball without risk. */
const SAFE_PASS_COMPLETION = 0.85;
/** R7: a pass that creates a chance. */
const DECISIVE_PASS_CHANCE = 0.5;

/** logic.md 25.14 Q6–Q9: how far and how wide the carrier reads the game. */
const VISION_BALANCE = Object.freeze({
  alwaysSeenMeters: 15,
  /** Metres over which the chance of seeing a team-mate falls by one, plus per vision point. */
  fadeMeters: 10,
  fadeMetersPerVision: 0.35,
  base: 1.25,
  /** Q7: within ±35° of the way he faces he sees far: alwaysSeen + vision × frontMetersPerVision. */
  frontDot: 0.82,
  frontMetersPerVision: 0.35,
  /** A team-mate this far off the way he faces is behind him (cos 100°). */
  behindDot: -0.17,
  behindPenalty: 0.9,
  pressurePenalty: 0.25,
});

/** logic.md 25.30 FN2: chance that a pass in behind starts a runner waiting on the line. */
export const FUNNEL_PASS_BALANCE = Object.freeze({
  triggerReadBase: 0.2,
  triggerReadAwareness: 0.4,
  triggerReadVision: 0.3,
  triggerReadMin: 0.25,
  triggerReadMax: 0.92,
});

/** FN2: how likely the waiting runner reads the ball in behind in time (0–1). */
export function getRunTriggerReadChance(input: {
  runnerAwareness: number;
  passerVision: number;
}): number {
  const balance = FUNNEL_PASS_BALANCE;
  return clamp(
    balance.triggerReadBase +
      balance.triggerReadAwareness * clamp01(input.runnerAwareness / 100) +
      balance.triggerReadVision * clamp01(input.passerVision / 100),
    balance.triggerReadMin,
    balance.triggerReadMax,
  );
}

/**
 * FN2: a runner waiting level with the line goes the moment the ball is played
 * in behind him, if there is room behind and he reads it in time.
 */
export function isRunTriggeredByPass(
  situation: Pick<AttackingSituation, "goal" | "tick"> & {
    carrier: { stats: Pick<AttackingAiPlayer["stats"], "vision"> };
  },
  receiver: Pick<AttackingAiPlayer, "id"> & {
    stats: Pick<AttackingAiPlayer["stats"], "vision" | "attackAwareness">;
  },
  runTiming: Pick<AttackingRunDecision, "state" | "currentStatus" | "safeLineY">,
): boolean {
  if (runTiming.state !== "PrepareRun" || runTiming.currentStatus === "offside") return false;
  if (Math.abs(situation.goal.y - runTiming.safeLineY) < ATTACKING_RUN_BALANCE.minimumSpaceBehind) {
    return false;
  }
  const chance = getRunTriggerReadChance({
    runnerAwareness: receiver.stats.attackAwareness ?? receiver.stats.vision,
    passerVision: situation.carrier.stats.vision,
  });
  return hashUnit(situation.tick * 2_654_435 + receiver.id * 40_503 + 911) < chance;
}

/** logic.md 25.33: wide play in the final third. */
export const WING_PLAY_BALANCE = Object.freeze({
  /** WG1: lofted balls inside the box width are aimed at least this far from the goal line. */
  keeperZoneDepth: 7,
  boxHalfWidth: 20,
  /** WG3: an early cross is one played further than this from the goal line (units). */
  earlyCrossDepth: 14,
  /** WG3: depth over which the early-cross penalty builds up to full. */
  earlyCrossRamp: 12,
  /** WG3: half-width of the flank corridor ahead that must be free (units). */
  corridorHalfWidth: 7,
  /** WG3: free run ahead (units) from which the penalty starts and is full. */
  spaceFrom: 5,
  spaceFull: 15,
  maxPenalty: 14,
  /** WG3: a crosser by taste (crossBias > 1.05) or with Arc Cross keeps this share. */
  crosserShare: 0.4,
  /** WG2: keeper reach the passer assumes (0–1); he does not know the keeper's stats. */
  assumedKeeperReach: 0.7,
  /** WG6: tight-angle shots: within this many metres, lateral / depth above `from`... */
  tightAngleMaxMeters: 20,
  tightAngleFrom: 0.7,
  /** ...fully tight this much further on. */
  tightAngleRamp: 0.6,
  tightAnglePenalty: 30,
  /** WG6: from this xG on the angle is fair enough: no penalty. */
  tightAngleFairXg: 0.18,
});

/**
 * WG3: points an early cross loses while the flank ahead is still open, more
 * for a quick, skilful runner; a crosser by taste loses less.
 */
export function getEarlyCrossPenalty(situation: AttackingSituation): number {
  const balance = WING_PLAY_BALANCE;
  const carrier = situation.carrier.position;
  const depth = Math.abs(situation.goal.y - carrier.y);
  if (depth <= balance.earlyCrossDepth) return 0;
  const ahead = (point: AttackingPoint) => (carrier.y - point.y) * -situation.direction;
  const blockers = situation.opponents.filter(
    (opponent) =>
      normalizeRole(opponent.role) !== "GK" &&
      Math.abs(opponent.position.x - carrier.x) <= balance.corridorHalfWidth &&
      ahead(opponent.position) > -1,
  );
  const space = blockers.length
    ? Math.min(...blockers.map((opponent) => Math.max(0, ahead(opponent.position))))
    : depth;
  const spaceShare = clamp01((space - balance.spaceFrom) / (balance.spaceFull - balance.spaceFrom));
  const lateShare = clamp01((depth - balance.earlyCrossDepth) / balance.earlyCrossRamp);
  const runner = clamp01(
    (situation.carrier.stats.speed + situation.carrier.stats.dribbling) / 200,
  );
  const personality = situation.carrier.personality;
  const crosser = (personality?.crossBias ?? 1) > 1.05 || Boolean(personality?.arcCrossReady);
  return (
    balance.maxPenalty *
    spaceShare *
    lateShare *
    (0.6 + 0.4 * runner) *
    (crosser ? balance.crosserShare : 1)
  );
}

/**
 * WG6: points a shot from a tight angle loses (within 20 m, wide of the goal),
 * none once its xG is decent (the angle is still fair, or the keeper is caught out).
 */
export function getTightAngleShotPenalty(situation: AttackingSituation, expectedGoal: number): number {
  const balance = WING_PLAY_BALANCE;
  const carrier = situation.carrier.position;
  const lateral = Math.abs(carrier.x - situation.goal.x) * 0.68;
  const depth = Math.abs(carrier.y - situation.goal.y) * 1.05;
  if (depth > balance.tightAngleMaxMeters) return 0;
  const tightness = clamp01(
    (lateral / Math.max(1, depth) - balance.tightAngleFrom) / balance.tightAngleRamp,
  );
  const lowValue = clamp01((balance.tightAngleFairXg - expectedGoal) / balance.tightAngleFairXg);
  return balance.tightAnglePenalty * tightness * lowValue;
}

/** WG1: a lofted ball inside the box width is not aimed into the keeper's own area. */
function keepOutOfKeeperZone(situation: AttackingSituation, target: AttackingPoint): AttackingPoint {
  const balance = WING_PLAY_BALANCE;
  if (Math.abs(target.x - 50) > balance.boxHalfWidth) return target;
  const depth = (target.y - situation.goal.y) * -situation.direction;
  if (depth >= balance.keeperZoneDepth) return target;
  return { x: target.x, y: situation.goal.y - situation.direction * balance.keeperZoneDepth };
}

/**
 * WG2: the keeper coming for the ball where it is played (A6 / G4 claim of a
 * high ball, G5 sweeping when he is there first), with the engine's numbers.
 */
function estimateKeeperRisk(
  situation: AttackingSituation,
  receiver: AttackingAiPlayer,
  target: AttackingPoint,
  style: AttackingPassStyle,
): number {
  const keeper = situation.opponents.find((opponent) => normalizeRole(opponent.role) === "GK");
  if (!keeper) return 0;
  const depth = Math.abs(target.y - situation.goal.y);
  const lateral = Math.abs(target.x - 50);
  const claim = isLoftedPassStyle(style)
    ? getKeeperAerialClaimChance({
        reach: WING_PLAY_BALANCE.assumedKeeperReach,
        travel: distance(keeper.position, target),
        // logic.md 25.65 TM1.
        run: {
          meters: metersBetween(keeper.position, target),
          seconds: getLoftedFlightSeconds(
            metersBetween(situation.carrier.position, target),
            style === "cross" ? "cross" : "lofted",
          ),
          speed: keeper.stats.speed,
        },
        depth,
        lateral,
        crowd: [...situation.opponents, receiver].filter(
          (player) =>
            player.id !== keeper.id && distance(player.position, target) <= 6,
        ).length,
      })
    : 0;
  const receiverSpeed =
    4.8 + (clamp01(receiver.stats.speed / 100) * 2.6 + clamp01(receiver.stats.acceleration / 100) * 1.4);
  const sweep = estimateKeeperSweepChance({
    keeperSeconds: Math.max(0, distance(keeper.position, target) - 2) / 9,
    receiverSeconds: Math.max(0, distance(receiver.position, target) - 1.5) / receiverSpeed,
    depth,
    lateral,
    // WG5: a high ball reached before it drops is contested, not swept.
    flightSeconds: isLoftedPassStyle(style)
      ? getLoftedFlightSeconds(
          metersBetween(situation.carrier.position, target),
          style === "cross" ? "cross" : "lofted",
        )
      : undefined,
  });
  return claim + (1 - claim) * sweep;
}

/** logic.md 25.31 TB2: the lofted ball over the top into the space behind the line. */
export const LOB_THROUGH_BALANCE = Object.freeze({
  /** Shortest pass (units) worth chipping. */
  minGap: 18,
  /** From this far (units) a ball in behind goes in the air even with a ground lane. */
  groundReachGap: 28,
  /** Chance the passer sees and can chip it: base + vision + loftedPass shares. */
  seeBase: 0.02,
  seeVision: 0.1,
  seeLofted: 0.08,
  seeMin: 0.04,
  seeMax: 0.3,
  /** TB3: share of the drop estimate a ball over the line keeps (defenders racing back). */
  recoveryShare: 0.62,
  /** TB1: share of the ideal lead a passer reads at vision 0 (100 % at vision 100). */
  leadReadBase: 0.6,
  /** TB1: a receiver slower than this (units / s) is played to feet. */
  movingSpeed: 1.5,
});

/** TB2: how likely the passer sees the chip over the line and can play it (0–1). */
export function getLobSeenChance(input: { vision: number; loftedPass: number }): number {
  const balance = LOB_THROUGH_BALANCE;
  return clamp(
    balance.seeBase +
      balance.seeVision * clamp01(input.vision / 100) +
      balance.seeLofted * clamp01(input.loftedPass / 100),
    balance.seeMin,
    balance.seeMax,
  );
}

/**
 * TB2: a runner attacking the space behind a line (running in behind, or
 * waiting on it and reading the ball, FN2), onside, room behind, far enough
 * to chip, and a passer who sees it. No ground lane is needed: it goes over.
 */
function isLobOverTheTopOn(
  situation: AttackingSituation,
  receiver: AttackingAiPlayer,
  runTiming: AttackingRunDecision,
  gap: number,
): boolean {
  if (gap < LOB_THROUGH_BALANCE.minGap) return false;
  // A ground ball in behind is played on the ground; the chip is for a blocked lane or a long way.
  if (runTiming.carrierCanRelease && gap < LOB_THROUGH_BALANCE.groundReachGap) return false;
  if (runTiming.currentStatus === "offside") return false;
  if (runTiming.predictedOffsideRisk > ATTACKING_RUN_BALANCE.throughBallOffsideThreshold) return false;
  if (Math.abs(situation.goal.y - runTiming.safeLineY) < ATTACKING_RUN_BALANCE.minimumSpaceBehind) {
    return false;
  }
  const attacksSpace =
    runTiming.state === "TriggerRun" ||
    runTiming.state === "CurveRun" ||
    isRunTriggeredByPass(situation, receiver, runTiming);
  if (!attacksSpace) return false;
  const seen = getLobSeenChance({
    vision: situation.carrier.stats.vision,
    loftedPass: situation.carrier.stats.loftedPass,
  });
  return hashUnit(situation.tick * 3_145_739 + receiver.id * 92_821 + 377) < seen;
}

/** Deterministic 0–1 value: the same tick and the same pair always draw the same. */
function hashUnit(seed: number) {
  let value = Math.imul((seed >>> 0) ^ 0x9e3779b9, 0x85ebca6b);
  value ^= value >>> 13;
  value = Math.imul(value, 0xc2b2ae35);
  value ^= value >>> 16;
  return ((value >>> 0) + 0.5) / 4_294_967_296;
}

/** Q6–Q10: a pass is only an option if the carrier sees the team-mate. */
function canSeeReceiver(situation: AttackingSituation, receiver: AttackingAiPlayer): boolean {
  const balance = VISION_BALANCE;
  const carrier = situation.carrier;
  const meters = metersBetween(carrier.position, receiver.position);
  if (meters <= balance.alwaysSeenMeters) return true;
  const vision = clamp(carrier.stats.vision, 0, 100);
  const toReceiver = normalize(sub(receiver.position, carrier.position));
  const facingDot = dot(getFacing(carrier, situation.direction), toReceiver);
  const isBehind = facingDot < balance.behindDot;
  const clearMeters =
    balance.alwaysSeenMeters + (facingDot >= balance.frontDot ? vision * balance.frontMetersPerVision : 0);
  if (meters <= clearMeters) return true;
  const chance = clamp01(
    balance.base -
      (meters - clearMeters) / (balance.fadeMeters + vision * balance.fadeMetersPerVision) -
      (isBehind ? (1 - vision / 100) * balance.behindPenalty : 0) -
      situation.closePressure * balance.pressurePenalty,
  );
  return hashUnit(situation.tick * 7919 + carrier.id * 104_729 + receiver.id * 31) < chance;
}

function getMidfieldTendency(role: string) {
  const value = toMatchRole(role);
  return value === "DM" || value === "CM" || value === "AM" ? MIDFIELD_ROLE_TENDENCY[value] : null;
}

export function generateAttackingOptions(situation: AttackingSituation): AttackingOption[] {
  if (situation.headsAtGoal) return [createShotOption(situation, "header")];
  const options: AttackingOption[] = [
    createHoldOption(situation),
    createWaitOption(situation),
    createCarryBallOption(situation),
  ];

  const dribbleRange = normalizeRole(situation.carrier.role) === "W" ? 16 : 13;
  const dribbleOnCooldown =
    (situation.actionMemory?.dribbleCooldownUntilTick ?? 0) > situation.tick;
  if (situation.nearestOpponentDistance <= dribbleRange && !dribbleOnCooldown) {
    options.push(createDribbleOption(situation));
  }

  for (const receiver of situation.teammates) {
    const runTiming = situation.runTiming.decisions.find(
      (decision) => decision.playerId === receiver.id,
    );
    if (
      receiver.id === situation.carrier.id ||
      normalizeRole(receiver.role) === "GK" ||
      receiver.isOffside ||
      runTiming?.currentStatus === "offside" ||
      runTiming?.predictedStatus === "offside" ||
      (runTiming?.predictedOffsideRisk ?? 0) > ATTACKING_RUN_BALANCE.predictedOffsideThreshold
    ) {
      continue;
    }
    if (!canSeeReceiver(situation, receiver)) continue;
    const styles = getAvailablePassStyles(situation, receiver, runTiming);
    for (const style of styles) {
      if (
        style === "through" &&
        (!runTiming ||
          !runTiming.carrierCanRelease ||
          !(
            ["TriggerRun", "CurveRun"].includes(runTiming.state) ||
            isRunTriggeredByPass(situation, receiver, runTiming)
          ) ||
          runTiming.predictedOffsideRisk > ATTACKING_RUN_BALANCE.throughBallOffsideThreshold)
      ) {
        continue;
      }
      const option = createPassOption(situation, receiver, style, runTiming);
      const allowedRisk =
        ATTACKING_AI_BALANCE.hardInterceptionRisk +
        situation.tactics.risk * 0.1 +
        (style === "cross" || style === "long" || style === "lob" ? 0.04 : 0);
      if (option.pass && option.pass.interceptionRisk <= allowedRisk) options.push(option);
    }
  }

  for (const style of getAvailableShotStyles(situation)) {
    options.push(createShotOption(situation, style));
  }

  return options;
}

export function scoreAttackingOptions(
  situation: AttackingSituation,
  options: AttackingOption[],
): AttackingOption[] {
  const outlets = collectShortOutlets(situation, options);
  // logic.md 28 MF6–MF8: the opponents' midfield line and their outfield
  // players, read once for every option (nothing in the final third).
  const funnel = createMidfieldFunnelView(situation);
  const scored = options.map((option) => {
    const buildUpRules = scoreTeamRules(situation, option, outlets, funnel);
    // logic.md 7.7 PS7: the coach's style adds its points on top (none without a style).
    const styleRules = scorePlayStyleRules(situation, option);
    const teamRules = styleRules.codes.length
      ? {
          adjustment: buildUpRules.adjustment + styleRules.adjustment,
          codes: [...buildUpRules.codes, ...styleRules.codes],
        }
      : buildUpRules;
    return {
      ...option,
      pass:
        option.pass && teamRules.codes.length
          ? {
              ...option.pass,
              buildUpAdjustment: Number(teamRules.adjustment.toFixed(2)),
              buildUpCodes: teamRules.codes,
            }
          : option.pass,
      // logic.md 25.26 L1–L2: a player's own taste nudges the final utility,
      // after the soft cap (most shots score past it, which hid the taste).
      baseScore:
        softCapOptionScore(scoreOption(situation, option) + teamRules.adjustment) +
        getPersonalTasteTerm(situation, option) +
        // logic.md 5.10 PB5: player styles, after the soft cap like the taste (0 without).
        getPlayerStyleOptionTerm(situation, option) -
        // logic.md 25.33 WG6: after the soft cap, where almost every shot sits.
        (option.kind === "shoot" && option.shot
          ? getTightAngleShotPenalty(situation, option.shot.expectedGoalValue)
          : 0),
    };
  });
  // logic.md 25.44 MP5: the pass a movement play has opened.
  applyMovementPlay(situation, scored);
  // logic.md 25.46 WA5.
  applyWideAttack(situation, scored);
  // logic.md 25.48 TR4.
  applyTeamIdea(situation, scored);
  // logic.md 25.50 TA2.
  applyTeamMemory(situation, scored);
  // logic.md 25.58 AF1–AF2.
  applyBallKeeping(situation, scored);
  applyAerialSense(situation, scored);
  // logic.md 25.58 AF4.
  applyOneTouchPass(situation, scored);
  // logic.md 25.58 AF6–AF7.
  applyBylineAttack(situation, scored);
  // logic.md 25.64 QD2–QD3.
  applyTurnBack(situation, scored);
  // logic.md 25.58 AF9.
  scored.forEach((option) => {
    if (option.kind !== "shoot" || !option.shot) return;
    option.baseScore = Math.max(
      0,
      option.baseScore - FREE_LONG_SHOT_BALANCE.points * getCrowdedShotShare(situation, option),
    );
  });
  // S1: compare "shoot now" with "carry on, then shoot" before anything else.
  const carryOption = scored.find((option) => option.kind === "carry_ball" && option.carry);
  // logic.md 25.54 VC2–VC3: he has seen the way into the box and takes it.
  const boxDrive = getBoxDrive(situation);
  const drivesIntoBox =
    carryOption != null &&
    boxDrive.target != null &&
    getClearShotShare(getBestShotXg(scored)) <= 0;
  const carryToShoot = carryOption?.carry
    ? drivesIntoBox
      ? 1
      : evaluateCarryToShoot(situation, carryOption.carry, carryOption.target)
    : 0;
  // logic.md 8.2 SK1 / SK9: a skill shot worth taking is taken now, not after another carry.
  if (
    carryOption &&
    carryToShoot > 0 &&
    !scored.some((option) => isSkillShotChance(situation, option))
  ) {
    const shift = ATTACKING_AI_BALANCE.carryToShootGain * Math.min(1, carryToShoot * 1.6);
    const bestShot = Math.max(
      ...scored.filter((option) => option.kind === "shoot").map((option) => option.baseScore),
      0,
    );
    scored.forEach((option) => {
      if (option.kind === "shoot") option.baseScore = Math.max(0, option.baseScore - shift);
    });
    if (bestShot > 0) {
      // The carry is worth the (better) shot it leads to.
      carryOption.baseScore = Math.max(carryOption.baseScore, Math.min(94, bestShot));
    }
  }
  const bestShortBuildUpScore = Math.max(
    ...scored
      .filter(
        (option) =>
          option.kind === "pass" &&
          option.pass &&
          !option.pass.directPass &&
          option.pass.distance <= 32 &&
          option.pass.completionProbability >= 0.55,
      )
      .map((option) => option.baseScore),
    0,
  );
  // logic.md 25.42 CC1–CC3: a pass that gives up a clear chance for a worse one.
  applyPassedUpChance(situation, scored);
  // logic.md 25.35 DR7: one man to beat in the final third.
  applyFinalThirdTakeOn(situation, scored);
  // logic.md 30 BL11: with a shot on he may simply have a go.
  // logic.md 25.54 VC2: the way is open but he has not gone for it: he looks
  // for the shot from here, so the better one further on holds him back less.
  const haveAGoId = drivesIntoBox
    ? null
    : pickHaveAGoShot(
        situation,
        scored,
        carryToShoot * (1 - BOX_ENTRY_BALANCE.shootsAnywayShare * boxDrive.openness),
      );

  const styleDirectPass = getStyleDirectPassTuning(situation);
  const directPassAdvantage = styleDirectPass
    ? ATTACKING_AI_BALANCE.directPassRequiredAdvantage + styleDirectPass.advantageShift
    : ATTACKING_AI_BALANCE.directPassRequiredAdvantage;
  return scored.map((option) => {
    if (option.kind === "shoot" && option.shot) {
      // Shots compete with passes and carries on the same utility scale
      // (scoreOption); only hopeless or out-of-range shots are rejected here.
      // logic.md 8.2 SK1 / SK9: a skill shot worth taking is the chance, whatever the plain xG says.
      if (
        option.shot.expectedGoalValue < ATTACKING_AI_BALANCE.minimumShotXg &&
        !isSkillShotChance(situation, option)
      ) {
        return { ...option, rejectedReason: "low expected goal value" };
      }
      if (option.shot.distanceToGoal > ATTACKING_AI_BALANCE.shotMaximumDistance) {
        return { ...option, rejectedReason: "beyond the shooting range of the role" };
      }
      if (option.id === haveAGoId) return { ...option, haveAGo: true };
    }
    if (
      option.kind === "pass" &&
      option.pass?.directPass &&
      !option.pass.directPassAllowed &&
      bestShortBuildUpScore > 0 &&
      option.baseScore < bestShortBuildUpScore + directPassAdvantage
    ) {
      return {
        ...option,
        rejectedReason: `direct pass skips ${option.pass.skippedLines} lines; short build-up is better`,
      };
    }
    return option;
  });
}

/** xG of the best shot he has within range now. */
function getBestShotXg(scored: AttackingOption[]): number {
  return Math.max(
    0,
    ...scored.map((option) =>
      option.kind === "shoot" &&
      option.shot &&
      option.shot.distanceToGoal <= ATTACKING_AI_BALANCE.shotMaximumDistance
        ? option.shot.expectedGoalValue
        : 0,
    ),
  );
}

/**
 * logic.md 25.42 CC2–CC3: when he sees that the shot he has is the chance (a
 * roll, better for a finisher who reads the game), every pass that leads to a
 * worse one loses points. A pass that makes a clearly better chance keeps them.
 */
function applyPassedUpChance(situation: AttackingSituation, scored: AttackingOption[]): void {
  const shotXg = getBestShotXg(scored);
  if (getClearShotShare(shotXg) <= 0) return;
  const carrier = situation.carrier;
  const sees =
    createDeterministicSkillRandom(situation.tick * 43 + 19, carrier.id)() <
    getClearShotReadChance({
      finish: carrier.stats.finish,
      attackAwareness: carrier.stats.attackAwareness ?? carrier.stats.vision,
      closePressure: situation.closePressure,
      assistBias: carrier.personality?.assistBias,
    });
  if (!sees) return;
  scored.forEach((option) => {
    if (option.kind !== "pass" || !option.pass) return;
    option.baseScore = Math.max(
      0,
      option.baseScore -
        getPassedUpChancePenalty({ shotXg, passChanceXg: option.pass.expectedChanceXg ?? 0 }),
    );
  });
}

/**
 * logic.md 25.35 DR7: one defender to beat in the final third and nobody
 * covering him: a good dribbler goes at him rather than playing it square or
 * back. A shot worth taking still comes first (25.42): the bonus fades with its xG.
 */
function applyFinalThirdTakeOn(situation: AttackingSituation, scored: AttackingOption[]): void {
  if (situation.possessionZone !== "finish") return;
  const takeOn = scored.find((option) => option.kind === "dribble" && option.dribble?.isOneVOne);
  if (!takeOn?.dribble) return;
  const balance = TAKE_ON_AI_BALANCE;
  const dribblerShare = getDribblerShare(situation.carrier);
  const shotXg = Math.max(0, ...scored.map((option) => option.shot?.expectedGoalValue ?? 0));
  const shotFade =
    1 - clamp01((shotXg - balance.shotFadeFrom) / (balance.shotFadeTo - balance.shotFadeFrom));
  takeOn.baseScore +=
    balance.finalThirdTakeOnBonus * takeOn.dribble.successProbability * dribblerShare * shotFade;
  scored.forEach((option) => {
    if (option.kind !== "pass" || !option.pass) return;
    if (option.pass.progression >= balance.openSideMaxProgression) return;
    if (["one_two", "switch", "cross"].includes(option.passStyle ?? "")) return;
    if (getCombinationBonus(situation, option) > 0) return;
    option.baseScore = Math.max(
      0,
      option.baseScore - balance.finalThirdSidePassPenalty * dribblerShare,
    );
  });
}

/** logic.md 25.58 AF9: 0–1, a shot from range with a man in front of him. */
function getCrowdedShotShare(situation: AttackingSituation, option: AttackingOption): number {
  if (!option.shot || isSkillShotChance(situation, option)) return 0;
  const from = situation.carrier.position;
  const roomMeters = Math.min(
    99,
    ...getOutfieldOpponents(situation)
      .filter((opponent) => (opponent.position.y - from.y) * situation.direction > -1)
      .map((opponent) => metersBetween(opponent.position, from)),
  );
  return getCrowdedLongShotShare({
    distanceMeters: option.shot.distanceToGoal,
    roomMeters,
    longShotQuality: option.shot.longShotQuality,
  });
}

/**
 * logic.md 30 BL11: one chance per decision that the carrier takes the shot
 * that is on, whatever the utility scores say: from the shot's xG, his
 * finishing and long-shot quality, his and the team's shooting tendency, the
 * pressure on him, a better-placed team-mate and an open run at goal (S1).
 * Returns the id of the shot he takes, or null. Skills keep their own rules.
 */
function pickHaveAGoShot(
  situation: AttackingSituation,
  scored: AttackingOption[],
  carryToShoot: number,
): string | null {
  if (situation.isSkillAssist) return null;
  let best: AttackingOption | null = null;
  let bestPassChanceXg = 0;
  for (const option of scored) {
    if (option.kind === "pass" && option.pass && !option.rejectedReason) {
      bestPassChanceXg = Math.max(bestPassChanceXg, option.pass.expectedChanceXg ?? 0);
    }
    if (
      option.kind !== "shoot" ||
      !option.shot ||
      option.rejectedReason ||
      option.shot.expectedGoalValue < ATTACKING_AI_BALANCE.minimumShotXg ||
      option.shot.distanceToGoal > ATTACKING_AI_BALANCE.shotMaximumDistance
    ) {
      continue;
    }
    if (!best || option.baseScore > best.baseScore) best = option;
  }
  if (!best?.shot) return null;
  const chance = getHaveAGoChance({
    expectedGoal: best.shot.expectedGoalValue,
    distanceMeters: best.shot.distanceToGoal,
    longShotQuality: best.shot.longShotQuality,
    finish: situation.carrier.stats.finish,
    shootBias: situation.carrier.personality?.shootBias,
    shootingPriority: situation.tactics.shootingPriority,
    closePressure: situation.closePressure,
    bestPassChanceXg,
    carryToShoot,
    crowdedLongShot: getCrowdedShotShare(situation, best),
  });
  const roll = createDeterministicSkillRandom(situation.tick * 41 + 17, situation.carrier.id)();
  return roll < chance ? best.id : null;
}

type ShortOutlet = { receiverId: number; completion: number; isMidfielder: boolean };
/** logic.md 28: what the funnel rules read of the opponents (empty in the final third). */
type MidfieldFunnelView = {
  midfieldLineY: number | null;
  opponents: AttackingPoint[];
  isBallSideCrowded: boolean;
};

function createMidfieldFunnelView(situation: AttackingSituation): MidfieldFunnelView {
  if (situation.possessionZone === "finish")
    return { midfieldLineY: null, opponents: [], isBallSideCrowded: false };
  const opponents = situation.opponents
    .filter((opponent) => toMatchRole(opponent.role) !== "GK")
    .map((opponent) => opponent.position);
  return {
    midfieldLineY: getOpponentMidfieldLineY(situation.opponents),
    opponents,
    isBallSideCrowded: isBallSideCrowded(situation.ball, opponents),
  };
}

/** Short passes that are on: what a long ball or a pass back is compared with. */
function collectShortOutlets(
  situation: AttackingSituation,
  options: AttackingOption[],
): ShortOutlet[] {
  const best = new Map<number, ShortOutlet>();
  options.forEach((option) => {
    if (option.kind !== "pass" || !option.pass || option.receiverId == null) return;
    if (isLoftedPassStyle(option.passStyle ?? "short")) return;
    const meters = metersBetween(situation.carrier.position, option.target);
    if (meters < 5 || meters > 26) return;
    // A marked man is not an outlet, however open the lane is.
    const freedom = clamp01(0.55 + (option.pass.receiverGap ?? 99) / 14);
    const completion = (option.pass.deliveryChance ?? option.pass.completionProbability) * freedom;
    const current = best.get(option.receiverId);
    if (current && current.completion >= completion) return;
    best.set(option.receiverId, {
      receiverId: option.receiverId,
      completion,
      isMidfielder: option.pass.receiverDuty != null,
    });
  });
  return [...best.values()];
}

/** Build-up, pass-back and crowded-box rules of logic.md 26 in option points. */
function scoreTeamRules(
  situation: AttackingSituation,
  option: AttackingOption,
  outlets: ShortOutlet[],
  funnel: MidfieldFunnelView,
): { adjustment: number; codes: string[] } {
  const none = { adjustment: 0, codes: [] as string[] };
  const carrier = situation.carrier;
  const carrierRole = toMatchRole(carrier.role);
  const goalMeters = metersBetween(carrier.position, situation.goal);
  const bestOf = (items: ShortOutlet[]) =>
    items.reduce((best, item) => Math.max(best, item.completion), 0);

  if (option.kind === "shoot" && option.shot) {
    const penalty = getCrowdedShotPenalty({
      crowd: situation.boxCrowd,
      shotMeters: option.shot.distanceToGoal,
      expectedGoal: option.shot.expectedGoalValue,
    });
    return penalty > 0 ? { adjustment: -penalty, codes: ["K1"] } : none;
  }
  if (option.kind === "hold") {
    // H3: shield the ball while the connector arrives.
    const isForward = ["ST", "W", "AM"].includes(carrierRole);
    const isMarked = situation.closePressure >= 0.15 && situation.closePressure < 0.8;
    return isForward && isMarked && bestOf(outlets) < BUILD_UP_BALANCE.safeOutlet
      ? { adjustment: BUILD_UP_BALANCE.holdUpBonus, codes: ["H3"] }
      : none;
  }
  // logic.md 25.35 DR1: open space ahead in midfield / the final third: carry on.
  if (option.kind === "carry_ball") {
    const bonus = getOpenSpaceCarryBonus(situation, option);
    return bonus > 0 ? { adjustment: bonus, codes: ["DR1"] } : none;
  }
  if (option.kind !== "pass" || !option.pass) return none;

  const pass = option.pass;
  const receiver = situation.teammates.find((player) => player.id === option.receiverId);
  if (!receiver) return none;
  // logic.md 25.33 WG3: with the flank still open, an early cross gives way to
  // carrying on toward the byline.
  if (option.passStyle === "cross") {
    const penalty = getEarlyCrossPenalty(situation);
    if (penalty > 0) return { adjustment: -penalty, codes: ["WG3"] };
  }
  // logic.md 25.35 DR1: open space ahead: carry on rather than play it square or back.
  const openSpacePenalty = getOpenSpaceSidePassPenalty(situation, option, pass);
  if (openSpacePenalty > 0) return { adjustment: -openSpacePenalty, codes: ["DR1"] };
  const others = outlets.filter((outlet) => outlet.receiverId !== option.receiverId);
  // logic.md 7.7 PS7: a long-ball style keeps only part of the U8 penalty.
  const styleDirectPass = getStyleDirectPassTuning(situation);
  const passMeters = metersBetween(carrier.position, option.target);
  const completion = pass.deliveryChance ?? pass.completionProbability;
  const forwardMeters = (option.target.y - carrier.position.y) * situation.direction * 1.05;
  // logic.md 28 MF6: the free midfielder is looked for first.
  const feed = evaluateMidfieldFeed({
    zone: situation.possessionZone,
    carrierRole,
    receiverRole: toMatchRole(receiver.role),
    receiverDuty: pass.receiverDuty ?? null,
    isLofted: isLoftedPassStyle(option.passStyle ?? "short"),
    forwardMeters,
    completion,
    receiverGap: pass.receiverGap ?? 99,
    receiverBetweenLines:
      funnel.midfieldLineY !== null &&
      (option.target.y - funnel.midfieldLineY) * situation.direction >
        MIDFIELD_FUNNEL_BALANCE.lineCrossMarginUnits,
    openBody: getOpenBodyValue(carrier.position, option.target, situation.direction),
    passerVision: carrier.stats.vision,
  });
  // logic.md 28 MF7: a ground pass to feet is worth the opponents it takes out.
  const linePass =
    situation.possessionZone === "finish" ||
    forwardMeters < MIDFIELD_FUNNEL_BALANCE.linePassMinForwardMeters
      ? null
      : evaluateLinePass({
          zone: situation.possessionZone,
          passStyle: option.passStyle ?? "short",
          isLofted: isLoftedPassStyle(option.passStyle ?? "short"),
          passMeters,
          forwardMeters,
          completion,
          receiverGap: pass.receiverGap ?? 99,
          bypassedOpponents: countBypassedOpponents({
            from: carrier.position,
            to: option.target,
            direction: situation.direction,
            opponents: funnel.opponents,
          }),
          crossesMidfieldLine: crossesMidfieldLine({
            from: carrier.position,
            to: option.target,
            direction: situation.direction,
            lineY: funnel.midfieldLineY,
          }),
          passerVision: carrier.stats.vision,
        });
  // logic.md 28 MF8: the ball side is crowded: the switch to the free far side.
  // (The Overload style has its own switch rule, OV2.)
  const crowdSwitch =
    funnel.isBallSideCrowded &&
    option.passStyle === "switch" &&
    situation.tactics.playStyle !== "overload"
      ? evaluateCrowdSwitch({
          zone: situation.possessionZone,
          isBallSideCrowded: true,
          isSwitch: true,
          lateralUnits: Math.abs(option.target.x - carrier.position.x),
          receiverRole: toMatchRole(receiver.role),
          receiverGap: pass.receiverGap ?? 99,
          completion,
          passerLoftedPass: carrier.stats.loftedPass,
        })
      : null;
  // logic.md 28 MF9: a midfielder plays the wide man on the ball side into his run.
  const wideRun =
    situation.possessionZone === "progress" && passMeters <= MIDFIELD_FUNNEL_BALANCE.wideRunMeters
      ? evaluateWideRun({
          zone: situation.possessionZone,
          carrierRole,
          receiverRole: toMatchRole(receiver.role),
          isLofted: isLoftedPassStyle(option.passStyle ?? "short"),
          passMeters,
          forwardMeters,
          isBallSideFlank:
            Math.abs(option.target.x - 50) > MIDFIELD_FUNNEL_BALANCE.centralLaneHalfWidth &&
            (option.target.x - 50) * (situation.ball.x - 50) >= 0,
          receiverForwardSpeed: receiver.velocity.y * situation.direction,
          completion,
          passerLowPass: carrier.stats.lowPass,
        })
      : null;
  const verdict = evaluateBuildUpPass({
    zone: situation.possessionZone,
    carrierRole,
    receiverRole: toMatchRole(receiver.role),
    receiverDuty: pass.receiverDuty ?? null,
    isLofted: isLoftedPassStyle(option.passStyle ?? "short"),
    isSwitch: option.passStyle === "switch",
    ...(crowdSwitch && crowdSwitch.adjustment > 0 ? { isCrowdSwitch: true } : {}),
    passMeters,
    forwardMeters,
    completion,
    receiverGap: pass.receiverGap ?? 99,
    targetOwnDepth: 92 - Math.abs(option.target.y - situation.goal.y),
    targetOffCentre: Math.abs(option.target.x - 50),
    closePressure: situation.closePressure,
    directness: situation.tactics.directness,
    prefersPossession:
      situation.tactics.buildUpStyle === "short_passing" ||
      situation.tactics.playStyle === "possession_game",
    hasTimedRun:
      option.runTiming?.state === "TriggerRun" && option.runTiming.predictedOffsideRisk <= 0.42,
    bestShortCompletion: bestOf(others),
    bestMidfieldCompletion: bestOf(others.filter((outlet) => outlet.isMidfielder)),
    ...(styleDirectPass ? { longBallPenaltyScale: styleDirectPass.longBallPenaltyScale } : {}),
  });
  const recycle = getRecycleBonus({
    crowd: situation.boxCrowd,
    carrierGoalMeters: goalMeters,
    receiverGap: pass.receiverGap ?? 99,
    targetGoalMeters: metersBetween(option.target, situation.goal),
    lateralUnits: Math.abs(option.target.x - carrier.position.x),
    completion,
  });
  // K3: a ball into a box that team-mates are attacking.
  const isDelivery = option.passStyle === "cross" || option.passStyle === "cut_back";
  const boxMates = situation.teammates.filter(
    (player) =>
      player.id !== carrier.id &&
      Math.abs(player.position.y - situation.goal.y) <= BUILD_UP_BALANCE.boxDepth + 3 &&
      Math.abs(player.position.x - 50) <= BUILD_UP_BALANCE.boxHalfWidth,
  ).length;
  const delivery =
    isDelivery && boxMates >= 2
      ? BUILD_UP_BALANCE.deliveryBonus + Math.min(2, boxMates - 2) * 3
      : 0;
  return {
    adjustment:
      verdict.adjustment +
      recycle +
      delivery +
      feed.adjustment +
      (linePass?.adjustment ?? 0) +
      (crowdSwitch?.adjustment ?? 0) +
      (wideRun?.adjustment ?? 0),
    codes: [
      ...verdict.codes,
      ...(recycle > 0 ? ["K1"] : []),
      ...(delivery > 0 ? ["K3"] : []),
      ...feed.codes,
      ...(linePass?.codes ?? []),
      ...(crowdSwitch?.codes ?? []),
      ...(wideRun?.codes ?? []),
    ],
  };
}

/**
 * logic.md 7.7 PS7: how a long-ball style softens the direct-pass gate of
 * logic.md 26 (null: no style, or not the moment for it).
 */
function getStyleDirectPassTuning(
  situation: AttackingSituation,
): { penaltyScale: number; advantageShift: number; longBallPenaltyScale: number } | null {
  const style = situation.tactics.playStyle;
  if (!style) return null;
  const tuning = PLAY_STYLE_BALANCE.directPass[style];
  if (!tuning) return null;
  if (style === "long_ball_counter") {
    const ownGoalY = situation.direction < 0 ? 96 : 4;
    const deep = Math.abs(situation.ball.y - ownGoalY) <= PLAY_STYLE_BALANCE.highRegainDepth;
    if (!situation.isTransition || !deep) return null;
  }
  return tuning;
}

/**
 * logic.md 7.7 PS6–PS7: what the coach's play style is worth for this option,
 * in points of the 0–100 scale. Every term is scaled by the stats of the
 * players involved (Q = 55 → 0 … 95 → 1), so the style is a taste, not an
 * order; without a style nothing is added.
 */
function scorePlayStyleRules(
  situation: AttackingSituation,
  option: AttackingOption,
): { adjustment: number; codes: string[] } {
  const none = { adjustment: 0, codes: [] as string[] };
  const style = situation.tactics.playStyle;
  if (!style) return none;
  const balance = PLAY_STYLE_BALANCE;
  const carrier = situation.carrier;
  const forwardMeters = (option.target.y - carrier.position.y) * situation.direction * 1.05;
  const ownGoalY = situation.direction < 0 ? 96 : 4;
  const ballDepth = Math.abs(situation.ball.y - ownGoalY);
  const regain = situation.isTransition
    ? ballDepth > balance.highRegainDepth
      ? "high"
      : "deep"
    : null;
  const pace = (player: AttackingAiPlayer) =>
    styleQuality(player.stats.speed * 0.5 + player.stats.acceleration * 0.5);
  const shortPassing = (player: AttackingAiPlayer) =>
    styleQuality(player.stats.lowPass * 0.6 + player.stats.vision * 0.4);
  const longPassing = (player: AttackingAiPlayer) =>
    styleQuality(player.stats.loftedPass * 0.6 + player.stats.vision * 0.4);
  const result = (points: number, code: string) =>
    points === 0 ? none : { adjustment: Number(points.toFixed(2)), codes: [code] };

  if (option.kind === "carry_ball") {
    // QC1: right after winning the ball, run at them.
    if (style === "quick_counter" && regain && forwardMeters >= balance.forwardMeters) {
      const points = (balance.counterBase + balance.counterPace * pace(carrier)) *
        (regain === "high" ? 1 : balance.counterDeepShare);
      return result(points, "QC1");
    }
    return none;
  }
  if (option.kind !== "pass" || !option.pass) return none;

  const pass = option.pass;
  const receiver = situation.teammates.find((player) => player.id === option.receiverId);
  if (!receiver) return none;
  const passStyle = option.passStyle ?? "short";
  const lofted = isLoftedPassStyle(passStyle) && passStyle !== "cross";
  const meters = metersBetween(carrier.position, option.target);
  const completion = pass.deliveryChance ?? pass.completionProbability;
  const receiverRole = toMatchRole(receiver.role);
  const zone = situation.possessionZone;

  switch (style) {
    case "possession_game": {
      if (lofted && meters >= balance.possessionLongMeters) {
        return result(-balance.possessionLongPenalty, "PG4");
      }
      if (
        forwardMeters >= balance.forwardMeters &&
        completion < balance.possessionForcedCompletion &&
        (pass.expectedChanceXg ?? 0) < balance.possessionForcedChanceXg
      ) {
        return result(-balance.possessionForcedPenalty * (1 - completion), "PG3");
      }
      if (
        !lofted &&
        forwardMeters <= balance.possessionKeepForwardMeters &&
        completion >= balance.possessionKeepCompletion &&
        situation.closePressure >= balance.possessionKeepPressure
      ) {
        return result(balance.possessionKeepBonus, "PG2");
      }
      if (
        !isLoftedPassStyle(passStyle) &&
        meters <= balance.possessionShortMeters &&
        completion >= balance.possessionShortCompletion &&
        (pass.receiverGap ?? 99) >= balance.possessionReceiverGap
      ) {
        return result(
          balance.possessionShortBase + balance.possessionShortSkill * shortPassing(carrier),
          "PG1",
        );
      }
      return none;
    }
    case "quick_counter": {
      if (!regain || forwardMeters < balance.forwardMeters) return none;
      const points = (balance.counterBase + balance.counterPace * pace(receiver)) *
        (regain === "high" ? 1 : balance.counterDeepShare);
      return result(points, "QC1");
    }
    case "long_ball_counter": {
      if (regain !== "deep" || forwardMeters < balance.longCounterForwardMeters) return none;
      if (!["ST", "W", "AM"].includes(receiverRole)) return none;
      const isBehind = passStyle === "through" || passStyle === "lob" || lofted;
      const isFree =
        (pass.receiverGap ?? 0) >= balance.longCounterReceiverGap ||
        option.runTiming?.state === "TriggerRun";
      if (!isBehind || !isFree) return none;
      const points = (balance.longCounterBase + balance.longCounterPace * pace(receiver)) *
        (0.5 + 0.5 * longPassing(carrier));
      return result(points, "LC1");
    }
    case "out_wide": {
      if (passStyle === "cross") {
        if (Math.abs(carrier.position.x - 50) < balance.wideCrosserOffCentre) return none;
        const header = situation.teammates
          .filter(
            (player) =>
              player.id !== carrier.id &&
              Math.abs(player.position.y - situation.goal.y) <= BUILD_UP_BALANCE.boxDepth + 3 &&
              Math.abs(player.position.x - 50) <= BUILD_UP_BALANCE.boxHalfWidth,
          )
          .reduce((best, player) => Math.max(best, getHeading(player)), 0);
        const points = (balance.crossBase + balance.crossSkill * styleQuality(carrier.stats.loftedPass)) *
          (0.6 + 0.4 * styleQuality(header || 55));
        return result(points, "OW2");
      }
      if (zone === "launch") return none;
      if (Math.abs(option.target.x - 50) >= balance.wideTargetOffCentre) {
        const points = balance.wideBase +
          balance.wideSkill * styleQuality(receiver.stats.dribbling * 0.5 + receiver.stats.speed * 0.5);
        return result(points, "OW1");
      }
      if (
        zone === "finish" &&
        !isLoftedPassStyle(passStyle) &&
        Math.abs(option.target.x - 50) < balance.centralOffCentre &&
        (pass.expectedChanceXg ?? 0) < balance.possessionForcedChanceXg
      ) {
        return result(-balance.centralPenalty, "OW3");
      }
      return none;
    }
    case "long_ball": {
      if (zone === "finish") return none;
      if (
        (lofted || passStyle === "through") &&
        meters >= balance.longBallMeters &&
        forwardMeters >= balance.longBallForwardMeters &&
        (receiverRole === "ST" || receiverRole === "W" || receiverRole === "AM")
      ) {
        const aerial = styleQuality(
          getHeading(receiver) * 0.45 +
            getJumpReach({
              jumping: receiver.stats.jumping ?? getHeading(receiver),
              height: receiver.stats.height,
            }) *
              0.35 +
            receiver.stats.balance * 0.2,
        );
        const points = (balance.longBallBase + balance.longBallAerial * aerial) *
          (0.6 + 0.4 * styleQuality(carrier.stats.loftedPass));
        return result(points, "LB1");
      }
      // LB2: no short build-up through the back and midfield in the own third.
      if (
        zone === "launch" &&
        !isLoftedPassStyle(passStyle) &&
        meters <= balance.longBallShortMeters &&
        ["GK", "CB", "FB", "DM", "CM"].includes(receiverRole)
      ) {
        return result(
          situation.closePressure >= balance.longBallShortPressure
            ? -balance.longBallShortPressedPenalty
            : -balance.longBallShortPenalty,
          "LB2",
        );
      }
      return none;
    }
    case "overload": {
      // OV2: the ball side is crowded with team-mates: switch to the isolated far winger.
      const farSide = Math.sign(option.target.x - 50) !== Math.sign(carrier.position.x - 50);
      if (farSide && receiverRole === "W" && (pass.receiverGap ?? 0) >= balance.isolateReceiverGap) {
        const crowd = situation.teammates.filter(
          (player) =>
            player.id !== carrier.id &&
            Math.abs(player.position.x - carrier.position.x) <= balance.isolateCrowdUnits &&
            Math.abs(player.position.y - carrier.position.y) <= balance.isolateCrowdUnits,
        ).length;
        if (crowd >= balance.isolateMinCrowd) {
          const points = (balance.isolateBase +
            balance.isolateSkill * styleQuality(receiver.stats.dribbling * 0.5 + receiver.stats.speed * 0.5)) *
            (0.6 + 0.4 * longPassing(carrier));
          return result(points, "OV2");
        }
      }
      if (isLoftedPassStyle(passStyle) || meters > balance.overloadShortMeters) return none;
      if (Math.abs(option.target.x - carrier.position.x) > balance.overloadLateralUnits) return none;
      const points = balance.overloadBase +
        balance.overloadSkill * shortPassing(carrier) +
        (passStyle === "one_two" ? balance.overloadOneTwo : 0);
      return result(points, "OV1");
    }
    default:
      return none;
  }
}

/**
 * 0–100 option score. Above 85 it saturates smoothly instead of clipping, so
 * two strong options keep their order (plan.md 1.8).
 */
export function softCapOptionScore(score: number): number {
  if (score <= 0) return 0;
  if (score <= 85) return score;
  return 85 + 15 * (1 - Math.exp(-(score - 85) / 15));
}

export function selectAttackingAction(
  scoredOptions: AttackingOption[],
  random: () => number = Math.random,
  situation?: AttackingSituation,
): ScoredAttackingOption {
  if (!scoredOptions.length) {
    throw new Error("Attacking utility AI needs at least one option");
  }

  const selectableOptions = scoredOptions.filter((option) => !option.rejectedReason);
  const randomized = (selectableOptions.length ? selectableOptions : scoredOptions)
    .map((option): ScoredAttackingOption => {
      const noise = (clamp01(random()) * 2 - 1) * ATTACKING_AI_BALANCE.randomUtilityNoise;
      return { ...option, utility: option.baseScore, noise, finalScore: option.baseScore + noise };
    })
    .sort((left, right) => right.finalScore - left.finalScore || left.id.localeCompare(right.id));

  if (!situation) return randomized[0];

  const bestCarry = randomized.find((option) => option.kind === "carry_ball") ?? null;
  const eligible = randomized.filter((option) => {
    if (option.kind !== "pass" || !bestCarry || !option.pass) return true;
    const pressureRelease = situation.closePressure >= ATTACKING_AI_BALANCE.strongPressureThreshold;
    const dangerousPass =
      option.pass.lineBreakValue >= ATTACKING_AI_BALANCE.dangerousPassLineBreak ||
      option.pass.chanceCreationValue >= 0.68 ||
      getCombinationBonus(situation, option) > 0;
    const circulationPass =
      option.pass.possessionRetention >= 0.66 &&
      (option.pass.supportConnection >= 0.55 ||
        option.pass.pressureRelief >= 0.5 ||
        option.pass.switchPlayValue >= 0.55);
    const requiredAdvantage = circulationPass
      ? ATTACKING_AI_BALANCE.circulationPassRequiredAdvantage
      : ATTACKING_AI_BALANCE.passRequiredAdvantage;
    return (
      pressureRelease ||
      dangerousPass ||
      option.finalScore >= bestCarry.finalScore + requiredAdvantage
    );
  });
  const ranked = eligible.length ? eligible : randomized;
  // logic.md 8.2 SK1: a charged skill is used at once when its situation is
  // there: a shot good enough for it (SK9), or a 1v1 with space (SK10).
  // Whether it then works stays a matter of chance and stats.
  const personality = situation.carrier.personality;
  const readySkillOption =
    // logic.md 8.3 EE3: an Eagle Eye ball near goal is hit first time.
    (situation.isSkillAssist ? randomized.find((option) => option.kind === "shoot") : null) ??
    randomized.find((option) => isSkillShotChance(situation, option)) ??
    randomized.find((option) => isDribbleSkillMoment(situation, option)) ??
    (personality?.arcCrossReady
      ? randomized.find((option) => isArcCrossSituation(situation, option))
      : null) ??
    getEagleEyeReadyOption(situation, randomized, random);
  if (readySkillOption) return readySkillOption;
  // logic.md 30 BL11: he has decided to have a go (the chance was drawn with the scores).
  const haveAGoOption = randomized.find((option) => option.haveAGo);
  if (haveAGoOption) return haveAGoOption;
  const memory = situation.actionMemory;
  const currentOption = memory?.currentAction
    ? ranked.find((option) => option.kind === memory.currentAction)
    : null;
  const insideMinimumCommit = Boolean(
    memory?.currentAction &&
    situation.tick < memory.minimumCommitUntilTick &&
    situation.closePressure < ATTACKING_AI_BALANCE.strongPressureThreshold,
  );
  // logic.md 25.61 SB6: outside the final third a clearly better pass ends the carry.
  // logic.md 25.64 QD3: so does anything better once he has seen the way is shut.
  const isShutIn = ranked.some((option) => option.carry?.isTurn);
  const letsGo =
    currentOption != null &&
    currentOption.kind !== "pass" &&
    (isShutIn ||
      (ranked[0].kind === "pass" &&
        breaksCommitment({
          third: getBuildUpThird(situation.side, situation.carrier.position),
          currentScore: currentOption.finalScore,
          passScore: ranked[0].finalScore,
        })));
  if (insideMinimumCommit && currentOption && !letsGo) return currentOption;
  const insideDecisionCooldown = Boolean(
    memory?.currentAction &&
    situation.tick < Number(memory.decisionCooldownUntilTick ?? 0) &&
    situation.closePressure < ATTACKING_AI_BALANCE.strongPressureThreshold,
  );
  if (insideDecisionCooldown && currentOption && !letsGo) return currentOption;

  // logic.md 28 MF10: between routes of about the same value the choice is a
  // weighted draw, so the same route does not win every time.
  const best = pickRouteOption(ranked, situation) ?? ranked[0];
  if (
    currentOption &&
    best.kind !== currentOption.kind &&
    best.finalScore < currentOption.finalScore + ATTACKING_AI_BALANCE.actionHysteresis
  ) {
    return currentOption;
  }
  return best;
}

export function createAttackingIntentions(
  situation: AttackingSituation,
  selected: ScoredAttackingOption,
): AttackingIntent[] {
  const direction = situation.direction;
  const receiverId = selected.receiverId ?? null;
  const teammates = situation.teammates.filter((player) => player.id !== situation.carrier.id);
  const receiver = teammates.find((player) => player.id === receiverId) ?? null;
  // While the ball travels the team already moves for where it will be: the
  // connector starts toward the forward when the pass is played, not after he
  // has controlled it, and the passer takes up a new position (N20, N22).
  // logic.md 25.34 WS1: a carrier who runs with the ball is supported where he
  // will be at the end of the frame, as a receiver is (N20, N22).
  // Only for a forward running with the ball on the flank (issue.md 6): defenders'
  // build-up keeps the structure of the current ball.
  const carriesOn =
    !receiver &&
    (selected.kind === "carry_ball" || selected.kind === "dribble") &&
    ["W", "ST", "AM"].includes(toMatchRole(situation.carrier.role)) &&
    Math.abs(selected.target.x - 50) >= MIDFIELD_BALANCE.wideBallOffset - 4;
  const focus = receiver || carriesOn ? selected.target : situation.ball;
  const focusRole = receiver?.role ?? situation.carrier.role;
  const structure = receiver
    ? evaluateAttackingStructure({
        side: situation.side,
        ball: focus,
        carrierId: receiver.id,
        carrierRole: focusRole,
        players: situation.structurePlayers ?? situation.teammates,
        opponents: situation.opponents,
        pressure: situation.closePressure,
        compactness: situation.tactics.compactness,
        directness: situation.tactics.directness,
        isTransition: situation.isTransition,
        defensiveLine: situation.tactics.defensiveLine,
        previousConnectorId: situation.previousConnectorId ?? null,
        // N46: the midfielder who plays the ball forward follows his pass.
        lastPasserId: situation.carrier.id,
        tick: situation.tick,
      })
    : situation.attackingStructure;
  // WS1 is limited to the midfield duties: width, rest defence and runners
  // keep the structure of the current ball.
  const carryDuties = carriesOn
    ? new Map(
        evaluateAttackingStructure({
          side: situation.side,
          ball: focus,
          carrierId: situation.carrier.id,
          carrierRole: focusRole,
          players: situation.structurePlayers ?? situation.teammates,
          opponents: situation.opponents,
          pressure: situation.closePressure,
          compactness: situation.tactics.compactness,
          directness: situation.tactics.directness,
          isTransition: situation.isTransition,
          defensiveLine: situation.tactics.defensiveLine,
          previousConnectorId: situation.previousConnectorId ?? null,
          lastPasserId: situation.previousPasserId ?? null,
          tick: situation.tick,
        })
          .assignments.filter((assignment) => assignment.duty)
          .map((assignment) => [assignment.playerId, assignment]),
      )
    : null;
  const candidates: AttackingIntent[] = structure.assignments.map((assignment) => {
    const moved = assignment.duty ? carryDuties?.get(assignment.playerId) : undefined;
    return structureAssignmentToIntent(moved ?? assignment, situation.tick);
  });
  const upsert = (intent: AttackingIntent) => {
    const index = candidates.findIndex((candidate) => candidate.playerId === intent.playerId);
    if (index >= 0) candidates[index] = { ...candidates[index], ...intent };
    else candidates.push(intent);
  };

  if (receiver) {
    const ownDuty = situation.attackingStructure.assignments.find(
      (assignment) => assignment.playerId === receiver.id,
    );
    upsert({
      playerId: receiver.id,
      runType: "RECEIVE",
      communication: "request_ball",
      target: selected.target,
      priority: 100,
      expiresAtTick: situation.tick + 5,
      supportRole: ownDuty?.supportRole ?? "ForwardOption",
      targetZone: getAttackingTargetZone(selected.target, situation.side),
      occupiedZoneCount: ownDuty?.occupiedZoneCount ?? 1,
      nearestTeammateDistance: ownDuty?.nearestTeammateDistance ?? 99,
      structureReason: "selected receiver occupies the communicated passing target",
    });
  }

  if (selected.passStyle === "one_two") {
    upsert({
      playerId: situation.carrier.id,
      runType: "ONE_TWO_RETURN",
      communication: "announce_run",
      target: {
        x: clamp(situation.carrier.position.x + (50 - situation.carrier.position.x) * 0.18, 8, 92),
        y: clamp(situation.carrier.position.y + direction * 18, 7, 93),
      },
      priority: 98,
      expiresAtTick: situation.tick + 8,
      supportRole: "Runner",
      targetZone: getAttackingTargetZone(
        {
          x: clamp(situation.carrier.position.x + (50 - situation.carrier.position.x) * 0.18, 8, 92),
          y: clamp(situation.carrier.position.y + direction * 18, 7, 93),
        },
        situation.side,
      ),
      structureReason: "wall-pass initiator continues beyond the receiver",
    });
  }

  // logic.md 26.10 PM1–PM2: after the pass he usually runs to a new angle
  // instead of staying on the line he passed along (a chance, not a rule).
  if (receiver && selected.passStyle !== "one_two") {
    const spot = findPassAndMoveSpot({
      side: situation.side,
      passerId: situation.carrier.id,
      passerRole: situation.carrier.role,
      origin: situation.carrier.position,
      receiverId: receiver.id,
      receiveSpot: selected.target,
      teammates: situation.teammates,
      opponents: situation.opponents,
      // logic.md 25.27 AA3: picking the new angle is 60 % attack awareness, 40 % vision.
      vision:
        (situation.carrier.stats.attackAwareness ?? situation.carrier.stats.vision) * 0.6 +
        situation.carrier.stats.vision * 0.4,
      acceleration: situation.carrier.stats.acceleration,
      staminaRatio: situation.staminaRatio,
      random: createPassAndMoveRandom(situation.tick * 7919 + situation.carrier.id * 104729),
    });
    if (spot) {
      upsert({
        playerId: situation.carrier.id,
        runType: "SUPPORT",
        communication: "offer_support",
        target: spot,
        priority: 90,
        expiresAtTick: situation.tick + PASS_AND_MOVE_BALANCE.durationTicks,
        supportRole: "BallSupport",
        targetZone: getAttackingTargetZone(spot, situation.side),
        structureReason: "pass and move: a new passing angle for the receiver",
        // Pass and go: he gets off the line at once, before the ball comes back.
        isUrgent: true,
        passAndMove: { origin: { ...situation.carrier.position }, receiverId: receiver.id },
      });
    }
  }
  // PM6: the previous passer keeps running to his new angle while it lasts.
  const carriedMove = situation.previousPasserMove;
  if (
    carriedMove?.passAndMove &&
    carriedMove.expiresAtTick >= situation.tick &&
    carriedMove.playerId !== receiverId &&
    carriedMove.playerId !== situation.carrier.id &&
    teammates.some((player) => player.id === carriedMove.playerId)
  ) {
    upsert(carriedMove);
  }

  const wideCarrier = Math.abs(situation.carrier.position.x - 50) >= 22;
  const sameFlankFullback = teammates.find(
    (player) =>
      normalizeRole(player.role) === "FB" &&
      Math.sign(player.position.x - 50) === Math.sign(situation.carrier.position.x - 50),
  );
  // U5: in the first phase he stays as the short wide outlet; further up he only
  // goes when the ball is on his flank and somebody else keeps the ball safe.
  const zone = getPossessionZone(situation.side, focus.y);
  const canFullbackAttack =
    zone !== "launch" &&
    Math.abs(situation.ball.x - 50) >= 12 &&
    !["GK", "CB"].includes(toMatchRole(situation.carrier.role));
  const fullbackReach = zone === "finish" ? 16 : 12;
  if (sameFlankFullback && sameFlankFullback.id !== receiverId && canFullbackAttack) {
    const overlap = wideCarrier && situation.tactics.compactness < 0.62;
    upsert({
      playerId: sameFlankFullback.id,
      runType: overlap ? "OVERLAP" : "UNDERLAP",
      communication: "announce_run",
      target: {
        x: overlap
          ? clamp(
              sameFlankFullback.position.x + Math.sign(sameFlankFullback.position.x - 50) * 8,
              5,
              95,
            )
          : clamp(lerp(sameFlankFullback.position.x, 50, 0.42), 15, 85),
        y: clamp(Math.max(8, Math.min(92, situation.ball.y + direction * fullbackReach)), 7, 93),
      },
      priority: 78,
      expiresAtTick: situation.tick + 10,
      supportRole: "WidthProvider",
      targetZone: getAttackingTargetZone(
        {
          x: overlap
            ? clamp(
                sameFlankFullback.position.x + Math.sign(sameFlankFullback.position.x - 50) * 8,
                5,
                95,
              )
            : clamp(lerp(sameFlankFullback.position.x, 50, 0.42), 15, 85),
          y: clamp(Math.max(8, Math.min(92, situation.ball.y + direction * fullbackReach)), 7, 93),
        },
        situation.side,
      ),
      structureReason: overlap
        ? "fullback preserves width beyond the winger"
        : "fullback underlaps into the half-space",
    });
  }

  // N23: the third man is never the anchor or the connector, otherwise the
  // carrier is left without a midfielder to lay the ball off to.
  const dutyOf = (playerId: number) =>
    structure.assignments.find((item) => item.playerId === playerId)?.duty;
  const thirdRunner =
    zone === "launch"
      ? undefined
      : teammates
          .filter(
            (player) =>
              player.id !== receiverId &&
              !["GK", "CB", "FB"].includes(normalizeRole(player.role)) &&
              !["anchor", "connector"].includes(dutyOf(player.id) ?? ""),
          )
          .sort((left, right) => {
            const fit = (player: AttackingAiPlayer) =>
              dutyOf(player.id) === "advanced" ? 1 : normalizeRole(player.role) === "W" ? 0.8 : 0.6;
            return (
              fit(right) - fit(left) ||
              distance(left.position, situation.ball) - distance(right.position, situation.ball)
            );
          })[0];
  if (thirdRunner) {
    upsert({
      playerId: thirdRunner.id,
      runType: "THIRD_MAN_RUN",
      communication: "announce_run",
      target: {
        x: clamp(lerp(thirdRunner.position.x, 50, 0.34), 16, 84),
        y: clamp(situation.ball.y + direction * (situation.isTransition ? 25 : 17), 7, 93),
      },
      priority: 74,
      expiresAtTick: situation.tick + 9,
      supportRole: "Runner",
      targetZone: getAttackingTargetZone(
        {
          x: clamp(lerp(thirdRunner.position.x, 50, 0.34), 16, 84),
          y: clamp(situation.ball.y + direction * (situation.isTransition ? 25 : 17), 7, 93),
        },
        situation.side,
      ),
      structureReason: "third player attacks the space created by the short combination",
    });
  }

  // logic.md 25.46: full back, covering midfielder and near post of a wide attack.
  const inPlay = situation.movementPlay;
  const idea = situation.teamIdea;
  const picture = situation.teamPicture;
  const wideRuns = planWideAttack({
    side: situation.side,
    tick: situation.tick,
    ball: focus,
    carrier: receiver ?? situation.carrier,
    teammates: situation.teammates.map((player) => ({
      ...toPlayPlayer(player),
      staminaRatio: getStaminaRatio(player),
    })),
    opponents: situation.opponents,
    risk: situation.tactics.risk,
    // logic.md 25.48 TR4: the team's idea sends him, with somebody spare behind.
    overloadFlank: idea?.kind === "overload_flank" ? idea.flank : 0,
    teamWeight:
      idea && picture ? IDEA_FULL_BACK_WEIGHT[idea.kind] * getRestSafetyShare(picture) : 1,
    busyIds: new Set([
      situation.carrier.id,
      ...(inPlay ? [inPlay.decoyId, inPlay.runnerId] : []),
      ...candidates
        .filter((candidate) => candidate.midfieldDuty === "connector")
        .map((candidate) => candidate.playerId),
    ]),
  });
  for (const run of wideRuns) {
    upsert({
      playerId: run.playerId,
      runType:
        run.kind === "overlap" ? "OVERLAP" : run.kind === "underlap" ? "UNDERLAP" : run.kind === "cover" ? "SUPPORT" : "BOX_RUN",
      communication: run.kind === "cover" ? "offer_support" : "announce_run",
      target: run.target,
      priority: run.kind === "cover" ? 80 : 91,
      expiresAtTick: situation.tick + 6,
      supportRole: run.kind === "cover" ? "DepthSupport" : "Runner",
      targetZone: getAttackingTargetZone(run.target, situation.side),
      structureReason: `wide attack: ${run.kind}`,
      isUrgent: true,
      passAndMove: undefined,
      wideRun: run.kind,
      moveState: run.state,
    });
  }

  // logic.md 25.44: the play that is on goes on; otherwise two players may start one.
  const play =
    situation.movementPlay ??
    (selected.passStyle === "one_two" || selected.kind === "shoot"
      ? null
      : findMovementPlay({
          side: situation.side,
          tick: situation.tick,
          zone,
          ball: focus,
          carrierId: receiver?.id ?? situation.carrier.id,
          busyIds: new Set(
            candidates
              .filter(
                (candidate) =>
                  candidate.midfieldDuty === "connector" ||
                  candidate.passAndMove != null ||
                  candidate.wideRun != null ||
                  candidate.playerId === situation.carrier.id,
              )
              .map((candidate) => candidate.playerId),
          ),
          teammates: situation.teammates.map(toPlayPlayer),
          opponents: situation.opponents,
          closePressure: situation.closePressure,
          isTransition: situation.isTransition,
          teamWeight: idea ? (kind) => IDEA_PLAY_WEIGHT[idea.kind][kind] ?? 1 : undefined,
          controlAt: picture?.controlAt,
          random: createDeterministicSkillRandom(situation.tick * 59 + 31, situation.carrier.id),
        }));
  if (play) {
    const joinPlay = (part: "decoy" | "runner") => {
      const playerId = part === "decoy" ? play.decoyId : play.runnerId;
      if (playerId === situation.carrier.id) return;
      const index = candidates.findIndex((candidate) => candidate.playerId === playerId);
      // The receiver keeps going to the ball, a waiting runner keeps his spot.
      if (playerId === receiverId || (part === "runner" && !play.runnerStarted)) {
        if (index >= 0) candidates[index] = { ...candidates[index], play };
        return;
      }
      const target = part === "decoy" ? play.decoySpot : play.runnerSpot;
      upsert({
        playerId,
        runType: "THIRD_MAN_RUN",
        communication: part === "decoy" ? "offer_support" : "announce_run",
        target,
        priority: part === "decoy" ? 93 : 94,
        expiresAtTick: play.expiresAtTick,
        supportRole: "Runner",
        targetZone: getAttackingTargetZone(target, situation.side),
        structureReason: `movement play ${play.kind}: ${part}`,
        isUrgent: true,
        passAndMove: undefined,
        play,
        moveState: getPlayMoveState(play.kind, part),
      });
    };
    joinPlay("decoy");
    joinPlay("runner");
  }

  const timedCandidates = candidates.map((intent): AttackingIntent => {
    const timing = situation.runTiming.decisions.find(
      (decision) => decision.playerId === intent.playerId,
    );
    if (!timing) return intent;
    const isOffside = timing.currentStatus === "offside" || timing.predictedStatus === "offside";
    // logic.md 25.44 MP3: the spots of a play are chosen onside; only a player
    // who is offside now goes back to the run scheduler.
    if (intent.moveState && timing.currentStatus !== "offside") {
      return { ...intent, runSignal: timing.signals.at(-1), runTiming: timing };
    }
    if (intent.moveState) intent = { ...intent, moveState: undefined };
    const ownRole = structure.assignments.find(
      (assignment) => assignment.playerId === intent.playerId,
    )?.supportRole;
    // logic.md 25.24 K12: the rest defence holds its line; the forward-run
    // scheduler's "abort run" (DROP_SHORT) braked every step up the pitch.
    if (ownRole === "RestDefense" && intent.runType === "HOLD_POSITION") return intent;
    const isSupportDuty = ownRole === "BallSupport" || ownRole === "DepthSupport";
    if (isSupportDuty && !isOffside && ["SUPPORT", "HOLD_POSITION"].includes(intent.runType)) {
      // Support players follow their duty, not the forward-run scheduler.
      return {
        ...intent,
        runSignal: timing.signals.at(-1),
        timingState: "OfferSupport",
        runTiming: { ...timing, state: "OfferSupport", runType: "DropShort" },
      };
    }
    const preserveCombinationTarget =
      intent.runType === "ONE_TWO_RETURN" ||
      intent.runType === "OVERLAP" ||
      intent.runType === "UNDERLAP" ||
      intent.runType === "THIRD_MAN_RUN" ||
      // 26.10: the pass-and-move spot is chosen onside; the scheduler must not undo it.
      (Boolean(intent.passAndMove) && !isOffside);
    const timingMustOverride =
      timing.currentStatus === "offside" ||
      timing.predictedStatus === "offside" ||
      Boolean(timing.attacksBox) ||
      ["ReceivePass", "TriggerRun", "CurveRun", "CheckBack"].includes(timing.state);
    const preserveAssignedTarget = preserveCombinationTarget || !timingMustOverride;
    return {
      ...intent,
      runType: preserveAssignedTarget ? intent.runType : toIntentRunType(timing),
      target: preserveAssignedTarget ? intent.target : timing.target,
      runSignal: timing.signals.at(-1),
      timingState: timing.state,
      runTiming: timing,
    };
  });
  const isForwardCarrier = ["ST", "W", "AM"].includes(toMatchRole(focusRole));
  timedCandidates.forEach((intent) => {
    if (intent.midfieldDuty !== "connector" && intent.midfieldDuty !== "anchor") return;
    // 26.10: the pass-and-go run is a sprint whatever his duty.
    if (intent.passAndMove) return;
    const player = situation.teammates.find((item) => item.id === intent.playerId);
    if (!player) return;
    const gapMeters = metersBetween(player.position, focus);
    intent.isUrgent =
      (isForwardCarrier &&
        gapMeters >
          (intent.midfieldDuty === "connector"
            ? MIDFIELD_BALANCE.connectorSprintMeters
            : // logic.md 25.58 AF5: with the ball on the flank he comes across too.
              Math.abs(focus.x - 50) >= MIDFIELD_BALANCE.wideBallOffset
              ? MIDFIELD_BALANCE.wideAnchorSprintMeters
              : MIDFIELD_BALANCE.anchorSprintMeters)) ||
      situation.closePressure >= ATTACKING_AI_BALANCE.strongPressureThreshold;
  });
  const spaced = deconflictIntentTargets(timedCandidates, situation.direction);
  // logic.md 25.47 RO3: the swap is remembered on the two players' intents.
  const rotation = situation.rotation;
  if (rotation) {
    spaced.forEach((intent) => {
      if (intent.playerId === rotation.firstId || intent.playerId === rotation.secondId) {
        intent.rotation = rotation;
      }
    });
  }
  // logic.md 25.48 TR3: everybody carries the same idea into the next frame.
  if (idea) {
    spaced.forEach((intent) => {
      intent.teamIdea = idea;
    });
  }
  const finalZoneOccupancy = spaced.reduce<Record<string, number>>((counts, intent) => {
    const zone = getAttackingTargetZone(intent.target, situation.side);
    counts[zone.key] = (counts[zone.key] ?? 0) + 1;
    return counts;
  }, {});
  return spaced.map((intent) => {
    const targetZone = getAttackingTargetZone(intent.target, situation.side);
    const nearestTeammateDistance = Math.min(
      ...spaced
        .filter((other) => other.playerId !== intent.playerId)
        .map((other) => distance(other.target, intent.target)),
      99,
    );
    const debugIntent = {
      ...intent,
      targetZone,
      occupiedZoneCount: finalZoneOccupancy[targetZone.key] ?? 1,
      nearestTeammateDistance: Number(nearestTeammateDistance.toFixed(2)),
    };
    if (!intent.runTiming) return debugIntent;
    return {
      ...debugIntent,
      runTiming: {
        ...intent.runTiming,
        target: intent.target,
        path: [...intent.runTiming.path.slice(0, -1), intent.target],
      },
    };
  });
}

function structureAssignmentToIntent(
  assignment: AttackingStructureAssignment,
  tick: number,
): AttackingIntent {
  const runTypeByRole: Record<AttackingSupportRole, AttackingRunType> = {
    BallSupport: "SUPPORT",
    ForwardOption: "HOLD_POSITION",
    WidthProvider: "STRETCH",
    DepthSupport: "SUPPORT",
    Runner: "BOX_RUN",
    RestDefense: "HOLD_POSITION",
    BoxOccupier: "BOX_RUN",
  };
  const communication: AttackingCommunication =
    assignment.supportRole === "BallSupport" || assignment.supportRole === "DepthSupport"
      ? "offer_support"
      : assignment.supportRole === "Runner" || assignment.supportRole === "BoxOccupier"
        ? "announce_run"
        : "hold_position";
  return {
    playerId: assignment.playerId,
    runType: runTypeByRole[assignment.supportRole],
    communication,
    target: assignment.target,
    priority: getSupportRolePriority(assignment.supportRole),
    expiresAtTick: tick + 8,
    supportRole: assignment.supportRole,
    targetZone: assignment.targetZone,
    occupiedZoneCount: assignment.occupiedZoneCount,
    nearestTeammateDistance: assignment.nearestTeammateDistance,
    structureReason: assignment.reason,
    midfieldDuty: assignment.duty,
    lineOffset: assignment.lineOffset,
  };
}

function getSupportRolePriority(role: AttackingSupportRole) {
  const priorities: Record<AttackingSupportRole, number> = {
    BallSupport: 82,
    ForwardOption: 70,
    WidthProvider: 76,
    DepthSupport: 72,
    Runner: 68,
    RestDefense: 88,
    BoxOccupier: 66,
  };
  return priorities[role];
}

function toIntentRunType(decision: AttackingRunDecision): AttackingRunType {
  if (decision.state === "ReceivePass") return "RECEIVE";
  if (decision.state === "CheckBack" || decision.state === "AbortRun") return "SUPPORT";
  if (decision.state === "OfferSupport") return "SUPPORT";
  if (decision.runType === "ThirdMan") return "THIRD_MAN_RUN";
  if (decision.runType === "Wide") return "STRETCH";
  if (decision.state === "TriggerRun" || decision.state === "CurveRun") return "BOX_RUN";
  return "HOLD_POSITION";
}

export function runAttackingUtilityAi(
  input: CollectAttackingSituationInput,
  random: () => number = Math.random,
): AttackingDecision {
  const situation = collectAttackingSituation(input);
  const options = scoreAttackingOptions(situation, generateAttackingOptions(situation));
  const selected = selectAttackingAction(options, random, situation);
  const runTiming =
    selected.kind === "pass" && selected.receiverId != null
      ? markRunAsReceiving(situation.runTiming, selected.receiverId, selected.target)
      : situation.runTiming;
  const resolvedSituation = { ...situation, runTiming };
  const nextActionMemory = createNextActionMemory(situation, selected);
  const getBestScore = (kind: AttackingActionKind) => {
    const matching = options.filter((option) => option.kind === kind);
    return matching.length ? Math.max(...matching.map((option) => option.baseScore)) : null;
  };
  const debugLog = buildAttackingDebugLog(situation, options, selected);
  return {
    bestOutlet: collectShortOutlets(situation, options).reduce(
      (best, outlet) => Math.max(best, outlet.completion),
      0,
    ),
    situation: resolvedSituation,
    selected,
    options: options
      .map((option) => ({
        ...option,
        utility: option.baseScore,
        noise: 0,
        finalScore: option.baseScore,
      }))
      .sort((left, right) => right.finalScore - left.finalScore),
    intentions: createAttackingIntentions(resolvedSituation, selected),
    runTiming,
    attackingStructure: situation.attackingStructure,
    debugLog,
    nextActionMemory,
    scoreLog: {
      carryBall: getBestScore("carry_ball"),
      dribble: getBestScore("dribble"),
      pass: getBestScore("pass"),
      shoot: getBestScore("shoot"),
      hold: Math.max(getBestScore("hold") ?? 0, getBestScore("wait") ?? 0),
      selected: selected.kind,
      passRequiredAdvantage: ATTACKING_AI_BALANCE.passRequiredAdvantage,
      currentAction: situation.actionMemory?.currentAction ?? null,
      pressure: situation.pressure,
      selectedReceiverId: selected.receiverId ?? null,
      rejectedPasses: options
        .filter((option) => option.kind === "pass" && option.rejectedReason)
        .map((option) => ({
          id: option.id,
          receiverId: option.receiverId ?? null,
          reason: option.rejectedReason!,
        })),
      rejectedShots: options
        .filter((option) => option.kind === "shoot" && option.rejectedReason)
        .map((option) => ({ id: option.id, reason: option.rejectedReason! })),
    },
  };
}

/** logic.md 28.2: the route (T1–T8) of an option, null for a shot, a hold or a delivery. */
function getOptionRoute(
  situation: AttackingSituation,
  option: AttackingOption,
  funnel: MidfieldFunnelView,
): MidfieldRoute | null {
  if (option.kind !== "pass" || !option.pass) return classifyMidfieldRoute({ kind: option.kind });
  const carrier = situation.carrier;
  const receiver = situation.teammates.find((player) => player.id === option.receiverId);
  const style = option.passStyle ?? "short";
  const isLofted = isLoftedPassStyle(style);
  const forwardMeters = (option.target.y - carrier.position.y) * situation.direction * 1.05;
  const isGroundPassForward =
    !isLofted && forwardMeters >= MIDFIELD_FUNNEL_BALANCE.linePassMinForwardMeters;
  return classifyMidfieldRoute({
    kind: "pass",
    passStyle: style,
    isLofted,
    passMeters: metersBetween(carrier.position, option.target),
    forwardMeters,
    lateralUnits: Math.abs(option.target.x - carrier.position.x),
    receiverRole: receiver?.role ?? null,
    targetX: option.target.x,
    bypassedOpponents: isGroundPassForward
      ? countBypassedOpponents({
          from: carrier.position,
          to: option.target,
          direction: situation.direction,
          opponents: funnel.opponents,
        })
      : 0,
    crossesMidfieldLine:
      isGroundPassForward &&
      crossesMidfieldLine({
        from: carrier.position,
        to: option.target,
        direction: situation.direction,
        lineY: funnel.midfieldLineY,
      }),
    isCombination: getCombinationBonus(situation, option) > 0,
  });
}

/**
 * logic.md 28 MF10 / MF13: the option of the route the carrier draws, or null
 * when there is nothing to draw (one route, the final third, a counter, a
 * carrier closed down, or the best option is a shot or a hold). `ranked` is
 * sorted best first.
 */
function pickRouteOption(
  ranked: ScoredAttackingOption[],
  situation: AttackingSituation,
): ScoredAttackingOption | null {
  const balance = MIDFIELD_FUNNEL_BALANCE;
  if (
    ranked.length < 2 ||
    situation.possessionZone === "finish" ||
    (situation.possessionTicks ?? Infinity) <= balance.routeCounterTicks ||
    situation.isBallInHands ||
    situation.isSkillAssist ||
    situation.closePressure >= ATTACKING_AI_BALANCE.strongPressureThreshold
  )
    return null;
  const carrier = situation.carrier;
  const settings = getRouteDrawSettings({
    role: toMatchRole(carrier.role),
    vision: carrier.stats.vision,
    balance: carrier.stats.balance,
    closePressure: situation.closePressure,
  });
  if (settings.seenChance <= 0) return null;
  // logic.md 28 MF15 / MF16: the coach's play style and the carrier's own
  // style tilt the draw (nothing without a style).
  const seenChance = clamp(
    settings.seenChance + getRouteSeenShift({
      playerStyle: carrier.playStyle ?? null,
      playerStyleStrength: carrier.playStyleStrength,
    }),
    0,
    1,
  );
  const tilts = getRouteTilts({
    coachStyle: situation.tactics.playStyle ?? null,
    playerStyle: carrier.playStyle ?? null,
    playerStyleStrength: carrier.playStyleStrength,
    stats: carrier.stats,
  });
  const funnel = createMidfieldFunnelView(situation);
  const top = ranked[0];
  if (getOptionRoute(situation, top, funnel) === null) return null;
  const bestOfRoute = new Map<MidfieldRoute, ScoredAttackingOption>();
  // A tilted route may enter the draw from a little further off (the draw
  // itself applies the band to the tilted values).
  const reach =
    balance.routeBand + (Object.keys(tilts).length > 0 ? 2 * balance.routeTiltLimit : 0);
  for (const option of ranked) {
    if (top.finalScore - option.finalScore > reach) break;
    const route = getOptionRoute(situation, option, funnel);
    if (route !== null && !bestOfRoute.has(route)) bestOfRoute.set(route, option);
  }
  if (bestOfRoute.size < 2) return null;
  const seed =
    Math.floor(situation.tick / balance.routeHoldTicks) * 48_271 + carrier.id * 16_807 + 3;
  const route = drawMidfieldRoute({
    candidates: [...bestOfRoute].map(([name, option]) => ({ route: name, score: option.finalScore })),
    seenChance,
    tiltSeen: settings.tiltSeen,
    temperature: settings.temperature,
    seenRoll: (name) => funnelRoll(seed + (MIDFIELD_ROUTES.indexOf(name) + 1) * 97),
    pickRoll: funnelRoll(seed + 1_013),
    tilts,
  });
  return (route && bestOfRoute.get(route)) ?? null;
}

function createNextActionMemory(
  situation: AttackingSituation,
  selected: ScoredAttackingOption,
): AttackingActionMemory {
  const previous = situation.actionMemory;
  const continuesAction = previous?.currentAction === selected.kind;
  const isCommittedBallAction =
    selected.kind === "carry_ball" ||
    selected.kind === "dribble" ||
    selected.kind === "hold" ||
    selected.kind === "wait";
  return {
    currentAction: selected.kind,
    actionStartedTick: continuesAction ? previous.actionStartedTick : situation.tick,
    lastEvaluationTick: situation.tick,
    lastEvaluationPosition: { ...situation.carrier.position },
    minimumCommitUntilTick: continuesAction
      ? previous.minimumCommitUntilTick
      : situation.tick +
        (isCommittedBallAction ? ATTACKING_AI_BALANCE.minimumActionCommitTicks : 0),
    dribbleCooldownUntilTick:
      selected.kind === "dribble"
        ? situation.tick + ATTACKING_AI_BALANCE.dribbleCooldownTicks
        : (previous?.dribbleCooldownUntilTick ?? 0),
    decisionCooldownUntilTick: continuesAction
      ? Number(previous?.decisionCooldownUntilTick ?? situation.tick)
      : situation.tick + ATTACKING_AI_BALANCE.decisionCooldownTicks,
  };
}

function buildAttackingDebugLog(
  situation: AttackingSituation,
  options: AttackingOption[],
  selected: ScoredAttackingOption,
) {
  const log = [...situation.attackingStructure.warnings];
  const shotDistance = distance(situation.carrier.position, situation.goal);
  const maximumShotDistance = getMaximumShotDistance(situation.carrier);
  if (shotDistance > maximumShotDistance) {
    log.push(
      `SHOT_OUT_OF_RANGE:${situation.carrier.id}:${shotDistance.toFixed(1)}/${maximumShotDistance.toFixed(1)}`,
    );
  }
  const nearPasses = options.filter(
    (option) =>
      option.kind === "pass" &&
      option.pass &&
      option.pass.distance <= 31 &&
      option.pass.completionProbability >= 0.55 &&
      !option.rejectedReason,
  );
  if (!nearPasses.length) log.push(`NO_SAFE_NEAR_PASS:${situation.carrier.id}`);
  for (const rejection of situation.runTiming.rejectedPasses) {
    log.push(`PASS_REJECTED:${rejection.playerId}:${rejection.reason}`);
  }
  for (const option of options) {
    if (option.rejectedReason) log.push(`OPTION_REJECTED:${option.id}:${option.rejectedReason}`);
  }
  if (selected.kind === "pass" && selected.pass?.skippedLines) {
    log.push(
      `PASS_SKIPPED_LINES:${situation.carrier.id}->${selected.receiverId}:${selected.pass.skippedLines}`,
    );
    if (
      ["GK", "CB", "FB"].includes(getDetailedRole(situation.carrier.role)) &&
      ["ST", "SS"].includes(
        getDetailedRole(
          situation.teammates.find((player) => player.id === selected.receiverId)?.role ?? "CM",
        ),
      )
    ) {
      log.push(`DEFENDER_DIRECT_TO_STRIKER:${situation.carrier.id}->${selected.receiverId}`);
    }
  }
  return [...new Set(log)];
}

function createHoldOption(situation: AttackingSituation): AttackingOption {
  return {
    id: "hold",
    kind: "hold",
    target: situation.carrier.position,
    baseScore: 0,
    executionError: getExecutionError(situation, "control"),
    reasons: ["retain possession", "scan for movement"],
  };
}

function createWaitOption(situation: AttackingSituation): AttackingOption {
  return {
    id: "wait",
    kind: "wait",
    target: {
      x: clamp(
        situation.carrier.position.x + Math.sin(situation.tick + situation.carrier.id) * 1.4,
        2,
        98,
      ),
      y: clamp(situation.carrier.position.y - situation.direction * 0.8, 2, 98),
    },
    baseScore: 0,
    executionError: getExecutionError(situation, "control"),
    reasons: ["wait for teammate movement"],
  };
}

function createCarryBallOption(situation: AttackingSituation): AttackingOption {
  const carryLane = findBestCarryLane(situation);
  const facingGoalBonus = situation.bodyAlignment;
  const roleCarryBias = getRoleCarryBias(situation.carrier.role);
  return {
    id: "carry_ball",
    kind: "carry_ball",
    target: carryLane.target,
    baseScore: 0,
    executionError: getExecutionError(situation, "dribble"),
    reasons: ["safe forward corridor", "advance the team shape", "retain ball control"],
    carry: {
      forwardSpace: carryLane.forwardSpace,
      corridorSafety: carryLane.corridorSafety,
      progressionValue: carryLane.progressionValue,
      dangerProgression: carryLane.dangerProgression,
      turnoverRisk: carryLane.turnoverRisk,
      facingGoalBonus,
      roleCarryBias,
      directBlockerDistance: carryLane.directBlockerDistance,
      isTurn: carryLane.isTurn,
      turnRoom: carryLane.turnRoom,
    },
  };
}

/** logic.md 25.35: taking a man on. */
export const TAKE_ON_AI_BALANCE = Object.freeze({
  /** DR2: a defender this close (units), in front or level, is gone past. */
  pastMaxDistance: 8,
  /** DR2: how far aside and behind him the take-on ends (units), more with skill / pace. */
  pastLateral: 2.2,
  pastLateralSkill: 1.2,
  pastDepth: 2,
  pastDepthAcceleration: 2,
  /** DR3: up to this much more chance against a defender rushing in. */
  rushBonus: 0.12,
  /** DR3: closing speed (units / s) from which he counts as rushing, and full at +4. */
  rushFrom: 1.5,
  rushRange: 4,
  coverFreeBonus: 0.06,
  /** DR3: a team-mate of his this close behind him covers him (units). */
  coverRadius: 8,
  /** DR4: opponents this close make it a 1 v 1 when only one is. */
  oneVOneRadius: 6,
  oneVOneBonus: 20,
  /** DR4: the bonus grows with dribbling from this rating, full this much higher. */
  oneVOneDribblingFrom: 45,
  oneVOneDribblingRange: 45,
  zoneShare: { launch: 0.2, progress: 0.8, finish: 1.6 } as Record<string, number>,
  /**
   * DR7: in a 1 v 1 in the final third the take-on gains up to this much more
   * (× chance to go past him × how good a dribbler he is), and a square or
   * backward pass loses up to this much (× how good a dribbler he is).
   */
  finalThirdTakeOnBonus: 24,
  finalThirdSidePassPenalty: 10,
  /** DR7: the bonus fades with the shot he has: full up to this xG, none at `shotFadeTo`. */
  shotFadeFrom: 0.05,
  shotFadeTo: 0.13,
  /** DR4: in a 1 v 1 the defender's own pressure counts this much against the take-on. */
  oneVOnePressureShare: 0.3,
  /** DR1: open corridor ahead (metres) and its half-width. */
  openAheadMeters: 12,
  openHalfWidthMeters: 6,
  openSidePassPenalty: 10,
  /** DR1: a pass gaining less than this (share of 38 units, ≈ 3 m) is square or back. */
  openSideMaxProgression: 0.075,
  /** DR1: a forward carry into the open corridor gains up to this, more for a quick, technical carrier. */
  openCarryBonus: 6,
  /** DR1: the carry must gain at least this much ground (units). */
  openCarryMinProgress: 3,
  /** DR1: in the own third safe circulation still matters. */
  openLaunchShare: 0.3,
});

/** DR4 / DR7: 0–1, how good a dribbler he is. */
function getDribblerShare(carrier: AttackingAiPlayer): number {
  return clamp01(
    (carrier.stats.dribbling - TAKE_ON_AI_BALANCE.oneVOneDribblingFrom) /
      TAKE_ON_AI_BALANCE.oneVOneDribblingRange,
  );
}

/** DR3: 0–1, how hard the defender is running at the carrier. */
function getDefenderRushShare(situation: AttackingSituation, defender: AttackingAiPlayer): number {
  const toCarrier = normalize(sub(situation.carrier.position, defender.position));
  const closing = dot(defender.velocity, toCarrier);
  return clamp01((closing - TAKE_ON_AI_BALANCE.rushFrom) / TAKE_ON_AI_BALANCE.rushRange);
}

/** DR3: another defender close behind him (on his own goal side) covers the take-on. */
function isDefenderCovered(situation: AttackingSituation, defender: AttackingAiPlayer): boolean {
  return situation.opponents.some(
    (opponent) =>
      opponent.id !== defender.id &&
      normalizeRole(opponent.role) !== "GK" &&
      (opponent.position.y - defender.position.y) * situation.direction > 0 &&
      distance(opponent.position, defender.position) <= TAKE_ON_AI_BALANCE.coverRadius,
  );
}

/** DR1: no outfield opponent in the corridor ahead of the carrier. */
export function hasOpenSpaceAhead(situation: AttackingSituation): boolean {
  const carrier = situation.carrier.position;
  return !situation.opponents.some((opponent) => {
    if (normalizeRole(opponent.role) === "GK") return false;
    const ahead = (opponent.position.y - carrier.y) * situation.direction * 1.05;
    const lateral = Math.abs(opponent.position.x - carrier.x) * 0.68;
    return (
      ahead > 0 &&
      ahead <= TAKE_ON_AI_BALANCE.openAheadMeters &&
      lateral <= TAKE_ON_AI_BALANCE.openHalfWidthMeters
    );
  });
}

/**
 * DR1: a forward carry into an open corridor (midfield / final third) gains a
 * few points, more for a quick, technical carrier, so a plain pass has to be
 * clearly better than going on.
 */
export function getOpenSpaceCarryBonus(
  situation: AttackingSituation,
  option: AttackingOption,
): number {
  const balance = TAKE_ON_AI_BALANCE;
  if (situation.possessionZone === "launch") return 0;
  if (directionProgress(situation, option.target) < balance.openCarryMinProgress) return 0;
  if (!hasOpenSpaceAhead(situation)) return 0;
  const stats = situation.carrier.stats;
  const quality = clamp01((stats.speed * 0.6 + stats.dribbling * 0.4) / 100);
  return balance.openCarryBonus * (0.6 + 0.4 * quality);
}

/**
 * DR1: points a square or backward pass loses when the corridor ahead is open,
 * unless it is a combination or a clear line-breaking / switching ball. A quick
 * carrier loses more (he would gain more by going); the own third much less.
 */
export function getOpenSpaceSidePassPenalty(
  situation: AttackingSituation,
  option: AttackingOption,
  pass: NonNullable<AttackingOption["pass"]>,
): number {
  if (pass.progression >= TAKE_ON_AI_BALANCE.openSideMaxProgression) return 0;
  if (option.passStyle === "one_two" || option.passStyle === "switch") return 0;
  if (pass.lineBreakValue >= 0.35 || pass.switchPlayValue >= 0.55) return 0;
  if (getCombinationBonus(situation, option) > 0) return 0;
  if (!hasOpenSpaceAhead(situation)) return 0;
  const balance = TAKE_ON_AI_BALANCE;
  const zone = situation.possessionZone === "launch" ? balance.openLaunchShare : 1;
  const pace = 0.7 + 0.3 * clamp01(situation.carrier.stats.speed / 100);
  return balance.openSidePassPenalty * zone * pace;
}

function createDribbleOption(situation: AttackingSituation): AttackingOption {
  const closestOpponent = situation.opponents
    .filter((opponent) => normalizeRole(opponent.role) !== "GK")
    .sort(
      (left, right) =>
        distance(left.position, situation.carrier.position) -
        distance(right.position, situation.carrier.position),
    )[0];
  const opponentPosition = closestOpponent?.position ?? {
    x: situation.carrier.position.x,
    y: situation.carrier.position.y + situation.direction * 8,
  };
  const duelDistance = distance(situation.carrier.position, opponentPosition);
  const escapeSide =
    Math.sign(situation.carrier.position.x - opponentPosition.x) ||
    (situation.carrier.id % 2 === 0 ? 1 : -1);
  const balance = TAKE_ON_AI_BALANCE;
  const playerQuality = getDribbleQuality(situation.carrier);
  // logic.md 25.35 DR2: with the defender in front (or level) the take-on goes
  // past him, into the space behind on the side with room.
  const defenderInFront =
    closestOpponent != null &&
    duelDistance <= balance.pastMaxDistance &&
    (opponentPosition.y - situation.carrier.position.y) * situation.direction >= -1;
  const goesPast = defenderInFront;
  const acceleration = clamp01(situation.carrier.stats.acceleration / 100);
  const target = goesPast
    ? {
        x: clamp(
          opponentPosition.x + escapeSide * (balance.pastLateral + balance.pastLateralSkill * playerQuality),
          4,
          96,
        ),
        // logic.md 25.64 QD4: past him, never over the line.
        y: keepInsideGoalLines(
          opponentPosition.y +
            situation.direction * (balance.pastDepth + balance.pastDepthAcceleration * acceleration),
        ),
      }
    : {
        x: clamp(
          situation.carrier.position.x + escapeSide * (5.2 + situation.tactics.riskTolerance * 2),
          4,
          96,
        ),
        y: keepInsideGoalLines(
          situation.carrier.position.y +
            situation.direction * (4 + situation.tactics.carryDirectness * 4),
        ),
      };
  const defenderQuality = closestOpponent
    ? clamp01(
        (closestOpponent.stats.balance * 0.32 +
          closestOpponent.stats.speed * 0.35 +
          closestOpponent.stats.acceleration * 0.33) /
          100,
      )
    : 0.5;
  // DR3: a defender rushing in is off balance; nobody covering him leaves room behind.
  const rushShare = closestOpponent ? getDefenderRushShare(situation, closestOpponent) : 0;
  const coverFree = closestOpponent ? !isDefenderCovered(situation, closestOpponent) : true;
  const nearCount = situation.opponents.filter(
    (opponent) =>
      normalizeRole(opponent.role) !== "GK" &&
      distance(opponent.position, situation.carrier.position) <= balance.oneVOneRadius,
  ).length;
  const isOneVOne = defenderInFront && nearCount === 1 && coverFree;
  const duelOpportunity = clamp01(1 - Math.abs(duelDistance - 5.5) / 11);
  const successProbability = clamp01(
    0.36 +
      playerQuality * 0.48 -
      defenderQuality * 0.24 -
      situation.pressure * 0.13 +
      balance.rushBonus * rushShare +
      (coverFree ? balance.coverFreeBonus : 0),
  );
  const escapeValue = clamp01(
    directionProgress(situation, target) / 10 +
      Math.abs(target.x - situation.carrier.position.x) / 18,
  );
  return {
    id: "dribble",
    kind: "dribble",
    target,
    baseScore: 0,
    executionError: getExecutionError(situation, "dribble"),
    reasons: ["beat direct opponent", "change direction under pressure"],
    dribble: {
      duelDistance,
      duelOpportunity,
      successProbability,
      escapeValue,
      roleDribbleBias: getRoleDribbleBias(situation.carrier.role),
      isOneVOne,
      goesPast,
    },
  };
}

/** Where the ball is played: a spot to attack (K8), space to run into (K11) or the receiver. */
function getPassTarget(
  situation: AttackingSituation,
  receiver: AttackingAiPlayer,
  style: AttackingPassStyle,
  input: {
    travelSeconds: number;
    passerAccuracy: number;
    defenders: Parameters<typeof getCrossTarget>[0]["defenders"];
    runTiming?: AttackingRunDecision;
  },
): AttackingPoint {
  const runner = {
    position: receiver.position,
    speed: receiver.stats.speed,
    acceleration: receiver.stats.acceleration,
  };
  if (style === "cross") {
    const spot = getCrossTarget({
      ball: situation.ball,
      goal: situation.goal,
      direction: situation.direction,
      receiver: runner,
      passerAccuracy: input.passerAccuracy,
      defenders: input.defenders,
    });
    if (spot) return spot;
  }
  if ((style === "through" || style === "lob") && input.runTiming) {
    const keeper = situation.opponents.find((opponent) => normalizeRole(opponent.role) === "GK");
    const space = getThroughTarget({
      ball: situation.ball,
      goal: situation.goal,
      direction: situation.direction,
      runner: { ...runner, position: input.runTiming.predictedRunnerPosition },
      lineY: input.runTiming.predictedOffsideLine,
      passerAccuracy: input.passerAccuracy,
      defenders: input.defenders,
      keeper: keeper?.position ?? null,
      // TB2: over the top it flies for the BF10 time and nobody cuts it out on the ground.
      lofted: style === "lob",
    });
    return space?.target ?? input.runTiming.target;
  }
  if ((style === "long" || style === "switch") && magnitude(receiver.velocity) >= LOB_THROUGH_BALANCE.movingSpeed) {
    return predictLoftedReceiverPosition(situation, receiver, input.runTiming);
  }
  return predictReceiverPosition(situation, receiver, style, input.travelSeconds);
}

/**
 * logic.md 25.31 TB1: a lofted ball to a man on the move comes down where he
 * will be: the BF10 time in the air, his full speed (along his run if he has
 * one). The passer reads 60 % + 40 % × vision of that lead; LP1 adds the miss.
 */
function predictLoftedReceiverPosition(
  situation: AttackingSituation,
  receiver: AttackingAiPlayer,
  runTiming?: AttackingRunDecision,
): AttackingPoint {
  const meters = metersBetween(situation.carrier.position, receiver.position);
  const seconds = getLoftedFlightSeconds(meters, "lofted");
  const read =
    LOB_THROUGH_BALANCE.leadReadBase +
    (1 - LOB_THROUGH_BALANCE.leadReadBase) * clamp01(situation.carrier.stats.vision / 100);
  const running =
    runTiming && (runTiming.state === "TriggerRun" || runTiming.state === "CurveRun")
      ? normalize(sub(runTiming.target, receiver.position))
      : null;
  const speed = magnitude(receiver.velocity);
  const step = running
    ? { x: running.x * speed, y: running.y * speed }
    : receiver.velocity;
  return {
    x: clamp(receiver.position.x + step.x * seconds * read, 3, 97),
    y: clamp(receiver.position.y + step.y * seconds * read, 3, 97),
  };
}

function createPassOption(
  situation: AttackingSituation,
  receiver: AttackingAiPlayer,
  style: AttackingPassStyle,
  runTiming?: AttackingRunDecision,
): AttackingOption {
  const initialDistance = distance(situation.carrier.position, receiver.position);
  const travelSeconds = clamp(
    initialDistance / ATTACKING_AI_BALANCE.passSpeed,
    0.18,
    ATTACKING_AI_BALANCE.maxPredictionSeconds,
  );
  const passerAccuracy = isLoftedPassStyle(style)
    ? situation.carrier.stats.loftedPass * 0.6 + situation.carrier.stats.vision * 0.4
    : situation.carrier.stats.lowPass * 0.6 + situation.carrier.stats.vision * 0.4;
  const defenders = situation.opponents
    .filter((opponent) => normalizeRole(opponent.role) !== "GK")
    .map((opponent) => ({
      id: opponent.id,
      position: opponent.position,
      velocity: opponent.velocity,
      speed: opponent.stats.speed,
      acceleration: opponent.stats.acceleration,
      tackle: opponent.stats.tackle ?? 65,
      jumping: opponent.stats.jumping,
      height: opponent.stats.height,
      heading: opponent.stats.heading,
      balance: opponent.stats.balance,
      engagement: opponent.stats.engagement,
    }));
  const aimedTarget = getPassTarget(situation, receiver, style, {
    travelSeconds,
    passerAccuracy,
    defenders,
    runTiming,
  });
  // logic.md 25.33 WG1: a high ball is not aimed into the keeper's own area.
  const target = isLoftedPassStyle(style)
    ? keepOutOfKeeperZone(situation, aimedTarget)
    : aimedTarget;
  const passDistance = distance(situation.carrier.position, target);
  const receiverSpace = evaluateReceiverSpace(situation.opponents, target);
  const movementDirection = dot(normalize(receiver.velocity), { x: 0, y: situation.direction });
  const movementValue = clamp01(
    0.5 + movementDirection * 0.34 + Math.min(0.16, magnitude(receiver.velocity) / 60),
  );
  const receiverFacing = getFacing(receiver, situation.direction);
  const receptionAngle = dot(receiverFacing, normalize(sub(situation.goal, target)));
  const receptionQuality = clamp01(
    0.32 + receiverSpace * 0.32 + (receptionAngle + 1) * 0.12 + receiver.stats.balance / 500,
  );
  const progression = clamp(directionProgress(situation, target) / 38, -1, 1);
  const passerQuality =
    (style === "long" || style === "switch" || style === "cross" || style === "lob"
      ? situation.carrier.stats.loftedPass * 0.48 +
        situation.carrier.stats.vision * 0.34 +
        situation.carrier.stats.lowPass * 0.18
      : situation.carrier.stats.lowPass * 0.5 +
        situation.carrier.stats.vision * 0.32 +
        situation.carrier.stats.balance * 0.18) / 100;
  // logic.md 5.0: a strong kicker hits a lofted ball further before it loses accuracy.
  const loftedReach = isLoftedPassStyle(style)
    ? ((situation.carrier.stats.kickingPower ?? 70) - 70) * 0.3
    : 0;
  const rangePenalty =
    Math.max(
      0,
      passDistance -
        (style === "long" || style === "switch" ? 44 : style === "cross" || style === "lob" ? 36 : 25) -
        loftedReach,
    ) / 70;
  const styleFit = getPassStyleFit(situation, receiver, style, target);
  const deliveryDifficultyPenalty =
    style === "cross"
      ? 0.035 +
        clamp01((passDistance - 18) / 42) * 0.1 +
        situation.pressure * 0.08 +
        (1 - receptionQuality) * 0.055
      : style === "long" || style === "switch"
        ? clamp01((passDistance - 28) / 46) * 0.055 + situation.pressure * 0.025
        : // TB3: a chip over a line is hard to weigh, harder when pressed.
          style === "lob"
          ? 0.05 + clamp01((passDistance - 14) / 40) * 0.08 + situation.pressure * 0.1
          : 0;
  const throughTimingAdjustment =
    (style === "through" || style === "lob") && runTiming
      ? (runTiming.timingQuality - 0.5) * 0.12 - runTiming.predictedOffsideRisk * 0.1
      : 0;
  const duelReceiver = {
    id: receiver.id,
    position: receiver.position,
    velocity: receiver.velocity,
    speed: receiver.stats.speed,
    acceleration: receiver.stats.acceleration,
    heading: receiver.stats.heading,
    jumping: receiver.stats.jumping,
    height: receiver.stats.height,
    balance: receiver.stats.balance,
    technique: receiver.stats.dribbling * 0.6 + receiver.stats.lowPass * 0.4,
  };
  // The same models that resolve the pass (logic.md 25.4), so the carrier sees
  // the defender who would cut it out.
  const interceptionChance = estimatePassInterceptionChance({
    from: situation.ball,
    to: target,
    receiverPosition: receiver.position,
    passStyle: style,
    passerAccuracy,
    defenders,
    // logic.md 25.21 AD9: a lofted ball is priced as the aerial duel it lands in.
    receiver: duelReceiver,
    attackDirection: situation.direction,
  });
  // logic.md 25.63 AD19: a high ball up to a man who has his back to it.
  const aerialLoss =
    isLoftedPassStyle(style) && style !== "cross" && progression > 0
      ? getAerialLossChance({
          from: situation.ball,
          landing: target,
          passStyle: style,
          receiver: duelReceiver,
          defenders,
          attackDirection: situation.direction,
        })
      : 0;
  // K9: nobody under the flight of a cross can cut it out, and a ball into the
  // space behind the line is judged by the race for it.
  const lane =
    style === "cross" || style === "through" || style === "lob"
      ? { safety: 1 - interceptionChance, risk: interceptionChance }
      : evaluatePassingLane(situation, target, travelSeconds);
  // logic.md 25.21 LP5: a lofted ball may come down off its aim and has to be
  // brought down; a ground pass keeps the P5 model.
  const misplacedChance = isLoftedPassStyle(style)
    ? estimateLoftedDeliveryLoss({
        spread: {
          from: situation.ball,
          to: target,
          passStyle: style,
          loftedPass: situation.carrier.stats.loftedPass,
          vision: situation.carrier.stats.vision,
          pressure: situation.closePressure,
          // logic.md 25.38 WF4 / WF5: priced with the same weak-foot level.
          weakFoot: scaleWeakFootPassShare(
            getWeakFootShare({
              from: situation.ball,
              to: target,
              preferredFoot: situation.carrier.preferredFoot === "left" ? "left" : "right",
              attackDirection: situation.direction,
            }),
            situation.carrier.weakFoot,
          ),
          passerSpeed: magnitude(situation.carrier.velocity),
        },
        touch: {
          passLengthMeters: metersBetween(situation.ball, target),
          pressure: clamp01(
            (6 -
              Math.min(
                99,
                ...situation.opponents
                  .filter((opponent) => normalizeRole(opponent.role) !== "GK")
                  .map((opponent) => distance(opponent.position, target)),
              )) /
              6,
          ),
          dribbling: receiver.stats.dribbling,
          lowPass: receiver.stats.lowPass,
          balance: receiver.stats.balance,
          heading: getHeading(receiver),
        },
      })
    : getMisplacedPassChance({
        passerAccuracy,
        pressure: situation.closePressure,
        passDistance,
        passStyle: style,
      });
  // logic.md 25.31 TB3: the drop estimate is taken where the runner and the
  // defenders are now; over a line the defenders turn and race back to the drop
  // as it falls, which it does not see. Calibrated on the final mix (10 + 20
  // matches): estimate 0.52 against a real completion of 0.37 at share 0.85.
  const deliveryChance =
    (1 - interceptionChance) *
    (1 - misplacedChance) *
    (style === "lob" ? LOB_THROUGH_BALANCE.recoveryShare : 1) *
    // logic.md 25.33 WG2: the keeper coming for it, as the engine decides it.
    (isLoftedPassStyle(style) || style === "through"
      ? 1 - estimateKeeperRisk(situation, receiver, target, style)
      : 1);
  const perceivedCompletion = clamp01(
    0.13 +
      passerQuality * 0.42 +
      lane.safety * 0.28 +
      receptionQuality * 0.16 +
      styleFit * 0.12 -
      situation.pressure * 0.18 -
      rangePenalty -
      deliveryDifficultyPenalty +
      throughTimingAdjustment,
  );
  const completionProbability = clamp01(
    deliveryChance * (0.78 + perceivedCompletion * 0.22),
  );
  const lineBreakValue = clamp01(
    Math.max(0, progression) * 0.72 +
      (style === "through" || style === "lob"
        ? 0.28
        : style === "long" || style === "switch"
          ? 0.12
          : 0),
  );
  const currentGoalDistance = distance(situation.carrier.position, situation.goal);
  const targetGoalDistance = distance(target, situation.goal);
  const dangerGain = clamp01((currentGoalDistance - targetGoalDistance + 2) / 28);
  const centralThreat = clamp01((28 - Math.abs(target.x - 50)) / 28);
  // The chance the pass creates: xG of the receiver finishing at the target,
  // weighted by the chance the pass arrives (plan.md 1.8).
  const markerGap = Math.min(
    99,
    ...situation.opponents
      .filter((opponent) => normalizeRole(opponent.role) !== "GK")
      .map((opponent) => distance(opponent.position, target)),
  );
  const receiverShotXg = estimateShotExpectedGoal({
    distanceToGoal: metersBetween(target, situation.goal),
    lateralMeters: Math.abs(target.x - situation.goal.x) * 0.68,
    depthMeters: Math.abs(target.y - situation.goal.y) * 1.05,
    sight: evaluateShotLaneFrom(situation, target).sight,
    pressure: clamp01((ATTACKING_AI_BALANCE.closePressureRadius - markerGap) / ATTACKING_AI_BALANCE.closePressureRadius),
    finishing: clamp01(
      ((style === "cross" ? getHeading(receiver) : receiver.stats.finish) * 0.62 +
        getComposure(receiver) * 0.22 +
        getTechnique(receiver) * 0.16) /
        100,
    ),
    keeperExposure: 0.5,
    footFit: 0.85,
    style: style === "cross" ? "header" : "first_time",
  });
  const expectedChanceXg = completionProbability * receiverShotXg;
  const chanceCreationValue = Math.max(
    clamp01(
      dangerGain * 0.56 +
        centralThreat * (targetGoalDistance <= 34 ? 0.24 : 0.08) +
        (style === "through" || style === "lob" || style === "cut_back" || style === "cross" ? 0.2 : 0),
    ),
    clamp01(receiverShotXg / 0.2),
  );
  const receiverAdvantage = clamp01(
    receiverSpace * 0.32 +
      receptionQuality * 0.3 +
      movementValue * 0.2 +
      Math.max(0, progression) * 0.18,
  );
  const possessionRetention = clamp01(
    completionProbability * 0.5 + receiverSpace * 0.22 + receptionQuality * 0.28,
  );
  const receivesUnderLessPressure = clamp01(receiverSpace - (1 - situation.pressure) * 0.25);
  const pressureRelief = clamp01(
    situation.pressure * 0.62 + receivesUnderLessPressure * 0.28 +
      (style === "back" || style === "switch" ? 0.1 : 0),
  );
  const supportConnection = evaluateBuildUpConnection(situation.carrier.role, receiver.role);
  const lateralChange = Math.abs(target.x - situation.carrier.position.x);
  const switchPlayValue = clamp01(
    (style === "switch" ? 0.58 : 0) + lateralChange / 75 +
      (Math.sign(target.x - 50) !== Math.sign(situation.ball.x - 50) ? 0.2 : 0),
  );
  const carrierLine = getBuildUpLine(situation.carrier.role);
  const receiverLine = getBuildUpLine(receiver.role);
  const skippedLines = Math.max(0, receiverLine - carrierLine - 1);
  const directPass =
    progression > 0.08 && skippedLines >= 2 &&
    ["GK", "CB", "FB"].includes(getDetailedRole(situation.carrier.role));
  const safeMidfieldOutlet = hasSafeMidfieldOutlet(situation, receiver.id);
  const highOppositionLine = situation.runTiming.defenseDepth === "high";
  const dangerousTimedRun =
    runTiming?.state === "TriggerRun" &&
    (runTiming?.predictedOffsideRisk ?? 1) <= ATTACKING_RUN_BALANCE.throughBallOffsideThreshold;
  const isTimedDirectPass =
    receiverSpace >= 0.68 &&
    completionProbability >= 0.64 &&
    highOppositionLine &&
    dangerousTimedRun &&
    (!safeMidfieldOutlet || situation.tactics.directness >= 0.7);
  // logic.md 28 MF7 (U7): into the feet of a free man the ball does not skip
  // the midfield, it finds the man between the lines.
  const isFeetPass =
    directPass &&
    !isTimedDirectPass &&
    isFeetPassToFreeMan({
      passStyle: style,
      isLofted: isLoftedPassStyle(style),
      passMeters: metersBetween(situation.carrier.position, target),
      receiverGap: markerGap,
      completion: completionProbability,
      offsideRisk: runTiming?.predictedOffsideRisk ?? 0,
    });
  const directPassAllowed = !directPass || isTimedDirectPass || isFeetPass;
  const styleDirectPass = getStyleDirectPassTuning(situation);
  const directPassPenalty = directPass && (!directPassAllowed || isFeetPass)
    ? ATTACKING_AI_BALANCE.directPassPenalty *
      (1.12 - situation.tactics.directness * 0.45 + (safeMidfieldOutlet ? 0.35 : 0)) *
      // logic.md 7.7 PS7: long-ball styles soften the gate (1 without a style).
      (styleDirectPass ? styleDirectPass.penaltyScale : 1) *
      (isFeetPass ? MIDFIELD_FUNNEL_BALANCE.feetPassPenaltyScale : 1)
    : directPass
      ? 4 * (1 - situation.tactics.directness)
      : 0;
  const midfieldConnection = clamp01(
    supportConnection +
      (["DM", "CM"].includes(getDetailedRole(receiver.role)) ? 0.28 : 0) +
      (situation.attackingStructure.assignments.find(
        (assignment) => assignment.playerId === receiver.id,
      )?.supportRole === "ForwardOption"
        ? 0.12
        : 0),
  );

  return {
    id: `pass:${style}:${receiver.id}`,
    kind: "pass",
    target,
    receiverId: receiver.id,
    passStyle: style,
    baseScore: 0,
    executionError: getExecutionError(situation, "pass", style),
    reasons: [
      "safe passing lane",
      "receiver movement",
      "ball progression",
      runTiming
        ? `${runTiming.state} at release (${runTiming.predictedStatus})`
        : "static receiver timing",
      supportConnection >= 0.65 ? "connect the next build-up line" : "retain a passing outlet",
      directPass && !directPassAllowed
        ? `skips ${skippedLines} build-up lines despite a safe midfield outlet`
        : "preserves the team passing structure",
    ],
    runTiming,
    pass: {
      distance: passDistance,
      progression,
      laneSafety: lane.safety,
      interceptionRisk: lane.risk,
      interceptionChance,
      deliveryChance,
      aerialLoss,
      receiverGap: markerGap,
      receiverDuty:
        situation.attackingStructure.assignments.find(
          (assignment) => assignment.playerId === receiver.id,
        )?.duty ?? null,
      receiverSpace,
      receptionQuality,
      movementValue,
      completionProbability,
      travelSeconds,
      receiverAdvantage,
      lineBreakValue,
      chanceCreationValue,
      receiverShotXg,
      expectedChanceXg,
      predictedOffsideRisk: runTiming?.predictedOffsideRisk ?? 0,
      timingQuality: runTiming?.timingQuality ?? 0.5,
      passReleaseTime: runTiming?.passReleaseTime ?? 0,
      predictedRunnerPosition: runTiming?.predictedRunnerPosition ?? receiver.position,
      predictedOffsideLine:
        runTiming?.predictedOffsideLine ?? situation.runTiming.predictedLine.effectiveLineY,
      possessionRetention,
      pressureRelief,
      supportConnection,
      switchPlayValue,
      midfieldConnection,
      skippedLines,
      directPass,
      directPassAllowed,
      directPassPenalty,
    },
  };
}

function createShotOption(
  situation: AttackingSituation,
  style: AttackingShotStyle,
): AttackingOption {
  const distanceToGoal = metersBetween(situation.carrier.position, situation.goal);
  const angleQuality = clamp01(Math.atan2(7.2, Math.max(2, distanceToGoal)) / 0.82);
  const lane = evaluateShotLane(situation);
  const keeper = situation.keeper;
  const keeperExposure = keeper
    ? clamp01(
        0.25 +
          Math.abs(keeper.position.x - situation.carrier.position.x) / 34 +
          Math.max(0, distance(keeper.position, situation.goal) - 5) / 24,
      )
    : 0.86;
  const footFit = getShootingFootFit(situation);
  const longShotQuality = getLongShotQuality(situation.carrier);
  const maximumDistance = getMaximumShotDistance(situation.carrier);
  // logic.md 5.0: a header is finished with the head.
  const finishing = clamp01(
    ((style === "header" ? getHeading(situation.carrier) : situation.carrier.stats.finish) * 0.62 +
      getComposure(situation.carrier) * 0.22 +
      getTechnique(situation.carrier) * 0.16) /
      100,
  );
  // logic.md 25.15: how much of the goal the keeper leaves open. It replaces
  // the old exposure guess, which rated a keeper rushing out as a chance.
  void keeperExposure;
  const expectedGoalValue = Math.min(
    0.8,
    estimateShotExpectedGoal({
      distanceToGoal,
      lateralMeters: Math.abs(situation.carrier.position.x - situation.goal.x) * 0.68,
      depthMeters: Math.abs(situation.carrier.position.y - situation.goal.y) * 1.05,
      sight: lane.sight,
      pressure: situation.closePressure,
      finishing,
      keeperExposure: 0.5,
      footFit,
      style,
    }) *
      // logic.md 25.56 ST3: a curled shot is as dangerous as the man who curls it.
      (style === "placed"
        ? getCurlDanger(
            getCurlQuality({
              finish: situation.carrier.stats.finish,
              technique: getTechnique(situation.carrier),
              footFit,
            }),
          )
        : 1) *
      getOpenGoalFactor({
        shooter: situation.carrier.position,
        keeper: keeper?.position ?? null,
        goal: situation.goal,
      }),
  );
  const distancePenalty = clamp01(
    Math.max(0, distanceToGoal - maximumDistance) / 6 +
      Math.max(0, distanceToGoal - 20) / 50,
  );
  const blockedShotPenalty = lane.risk;
  const badAnglePenalty = 1 - angleQuality;
  const weakFootPenalty = 1 - footFit;
  const pressurePenalty = situation.pressure;
  const lowExpectedGoalPenalty = clamp01((0.16 - expectedGoalValue) / 0.16);

  return {
    id: `shoot:${style}`,
    kind: "shoot",
    target: situation.goal,
    shotStyle: style,
    baseScore: 0,
    executionError: getExecutionError(situation, "shot", undefined, style),
    reasons: [
      `distance ${distanceToGoal.toFixed(1)}/${maximumDistance.toFixed(1)}`,
      `xG ${expectedGoalValue.toFixed(3)}`,
      lane.risk >= 0.5 ? "shot lane heavily blocked" : "usable sight of goal",
    ],
    shot: {
      distanceToGoal,
      angleQuality,
      sightQuality: lane.sight,
      blockerRisk: lane.risk,
      keeperExposure,
      footFit,
      expectedGoalValue,
      maximumDistance,
      longShotQuality,
      distancePenalty,
      blockedShotPenalty,
      badAnglePenalty,
      weakFootPenalty,
      pressurePenalty,
      lowExpectedGoalPenalty,
    },
  };
}

/**
 * Expected goal value calibrated on real football (plan.md 1.3): a central,
 * unpressured shot by an average finisher is worth ~0.38 at 6 m, ~0.20 at
 * 11 m, ~0.09 at 16.5 m, ~0.06 at 20 m and ~0.03 at 25 m, then the shot angle,
 * blockers, pressure, finishing, keeper position, foot and style scale it.
 */
/** logic.md 25.20 C1–C2: a clear chance (only the keeper to beat) is worth more. */
export const CLEAR_CHANCE_BALANCE = Object.freeze({
  /** Extra xG share for a fully clear chance: 1 doubles it. */
  boost: 1.4,
  /** Full boost up to here (metres): the edge of the penalty area (25.54 VC5)... */
  fullBoostMeters: 16.5,
  /** ...fading to none here: from range, carrying closer is the better chance (O2). */
  noBoostMeters: 22,
  /** A chaser rarely stops a shot already being struck: pressure counts this much. */
  pressureShare: 0.5,
  /** The boost adds at most this much xG (a clear 6 m chance stays below ~0.75). */
  maxExtraXg: 0.3,
});

export function estimateShotExpectedGoal(input: {
  distanceToGoal: number;
  lateralMeters: number;
  depthMeters: number;
  sight: number;
  pressure: number;
  finishing: number;
  keeperExposure: number;
  footFit: number;
  style: AttackingShotStyle;
}): number {
  const base = 0.95 * Math.exp(-input.distanceToGoal / 8);
  // Shooting angle: the angle between the posts seen from the shot, relative
  // to a central shot at the same distance; tight angles are much harder
  // (plan.md Phase 7). The posts are the engine's (x 41.5–58.5, ≈ 11.6 m),
  // the same goal the shot error and the UI use.
  const halfGoal = 5.78;
  const depth = Math.max(0.3, input.depthMeters);
  const lateral = Math.abs(input.lateralMeters);
  const goalAngle = Math.abs(Math.atan2(lateral + halfGoal, depth) - Math.atan2(lateral - halfGoal, depth));
  const centralGoalAngle = 2 * Math.atan2(halfGoal, Math.max(0.3, input.distanceToGoal));
  const angleFactor = clamp(Math.pow(goalAngle / centralGoalAngle, 1.2), 0, 1);
  const styleFactor: Record<AttackingShotStyle, number> = {
    normal: 1,
    long_range: 1,
    first_time: 0.95,
    // ST3: worth more by getCurlDanger, which the shot option applies.
    placed: 1,
    power: 1,
    header: 0.6,
  };
  // C1–C2: nobody covering the goal and nobody close: only the keeper to beat.
  const clearChance =
    clamp01(input.sight) ** 2 * (1 - CLEAR_CHANCE_BALANCE.pressureShare * clamp01(input.pressure));
  const clearRange = clamp01(
    (CLEAR_CHANCE_BALANCE.noBoostMeters - input.distanceToGoal) /
      (CLEAR_CHANCE_BALANCE.noBoostMeters - CLEAR_CHANCE_BALANCE.fullBoostMeters),
  );
  const clearChanceFactor =
    1 + CLEAR_CHANCE_BALANCE.boost * clearChance * clearRange;
  const typicalXg =
    base *
    angleFactor *
    (0.35 + 0.65 * (input.style === "header" ? 0.5 + 0.5 * clamp01(input.sight) : clamp01(input.sight))) *
    (1 - 0.22 * clamp01(input.pressure)) *
    (0.7 + 0.4 * clamp01(input.finishing)) *
    (0.85 + 0.3 * clamp01(input.keeperExposure)) *
    (0.85 + 0.15 * clamp01(input.footFit)) *
    styleFactor[input.style];
  return clamp(
    Math.min(typicalXg * clearChanceFactor, typicalXg + CLEAR_CHANCE_BALANCE.maxExtraXg),
    0.003,
    0.8,
  );
}

function scoreOption(situation: AttackingSituation, option: AttackingOption): number {
  const tactics = situation.tactics;
  if (option.kind === "hold") {
    return withCurrentActionBonus(
      situation,
      option,
      28 +
        (1 - situation.pressure) * 10 +
        (1 - tactics.tempo) * 7 +
        tactics.compactness * 3 +
        (situation.isSettlingAfterReceive ? 7 : 0) +
        (getMidfieldTendency(situation.carrier.role)?.tempoHold ?? 0),
    );
  }
  if (option.kind === "wait") {
    const usefulRuns = situation.teammates.filter(
      (player) => magnitude(player.velocity) > 2.5,
    ).length;
    const delayPassRequests = situation.runTiming.decisions.filter((decision) =>
      decision.signals.includes("DelayPass"),
    ).length;
    return withCurrentActionBonus(
      situation,
      option,
      24 +
        (1 - situation.pressure) * 10 +
        Math.min(7, usefulRuns * 1.5) +
        Math.min(12, delayPassRequests * 3) +
        (1 - tactics.tempo) * 6 +
        (situation.isSettlingAfterReceive ? 5 : 0) +
        (getMidfieldTendency(situation.carrier.role)?.tempoHold ?? 0),
    );
  }
  if (option.kind === "carry_ball" && option.carry) {
    const carry = option.carry;
    const technicalQuality = getCarryTechnicalQuality(situation.carrier);
    const personality = situation.carrier.personality;
    const personalityCarryBias = clamp(
      ((personality?.dribbleBias ?? 1) - 1) * 8 +
        (personality?.flair ?? 0) * 5 +
        ((personality?.riskTaking ?? 0.5) - 0.5) * 4 -
        Math.max(0, (personality?.passBias ?? 1) - 1) * 5,
      -7,
      12,
    );
    return withCurrentActionBonus(
      situation,
      option,
      8 +
        carry.forwardSpace * 21 +
        carry.progressionValue * 18 +
        technicalQuality * 20 +
        carry.dangerProgression * 10 +
        carry.facingGoalBonus * 7 +
        carry.roleCarryBias * 8 +
        tactics.dribbleFrequency * 6 +
        tactics.carryDirectness * 4 +
        personalityCarryBias +
        (situation.isSettlingAfterReceive ? 6 : 0) +
        // U3: a free centre back carries the ball up until somebody steps out.
        (situation.possessionZone !== "finish" &&
        toMatchRole(situation.carrier.role) === "CB" &&
        carry.directBlockerDistance >= 11 &&
        situation.closePressure < 0.1
          ? 8
          : 0) -
        situation.pressure * 23 -
        carry.turnoverRisk * 18 -
        option.executionError * 5,
    );
  }
  if (option.kind === "dribble" && option.dribble) {
    const dribble = option.dribble;
    const personality = situation.carrier.personality;
    const creativeConfidence = clamp01(
      getConfidence(situation.carrier) * 0.48 +
        clamp01(((personality?.dribbleBias ?? 1) - 0.65) / 1.1) * 0.3 +
        (personality?.flair ?? 0) * 0.22,
    );
    // logic.md 25.35 DR4: a real 1 v 1 is a chance to go past him: the closer
    // to goal and the better the dribbler, the more it is worth; his own
    // pressure is the duel itself, not a reason to avoid it.
    const takeOn = TAKE_ON_AI_BALANCE;
    const dribblerShare = getDribblerShare(situation.carrier);
    const oneVOneBonus = dribble.isOneVOne
      ? takeOn.oneVOneBonus *
        dribble.successProbability *
        (takeOn.zoneShare[situation.possessionZone] ?? 0.8) *
        dribblerShare
      : 0;
    // In the own third a lost duel is too costly: there the pressure still
    // counts in full; elsewhere it counts less the better he dribbles.
    const pressureShare =
      dribble.isOneVOne && situation.possessionZone !== "launch"
        ? 1 - (1 - takeOn.oneVOnePressureShare) * dribblerShare
        : 1;
    return withCurrentActionBonus(
      situation,
      option,
      12 +
        dribble.successProbability * 27 +
        dribble.duelOpportunity * 14 +
        dribble.escapeValue * 10 +
        dribble.roleDribbleBias * 8 +
        creativeConfidence * 10 +
        tactics.dribbleFrequency * 9 +
        tactics.riskTolerance * 5 +
        oneVOneBonus -
        situation.pressure * 13 * pressureShare -
        option.executionError * 8,
    );
  }
  if (option.kind === "pass" && option.pass) {
    const pass = option.pass;
    const passSafety = pass.completionProbability * 0.58 + pass.laneSafety * 0.42;
    const transitionBonus =
      situation.isTransition && pass.lineBreakValue > 0.35 ? 6 * tactics.tempo : 0;
    const comboBonus = getCombinationBonus(situation, option);
    const backwardPassPenalty =
      pass.progression < -0.08 && situation.closePressure < 0.3
        ? 2 + Math.abs(pass.progression) * 4
        : 0;
    const lowProgressPassPenalty =
      pass.progression < 0.08 &&
      pass.lineBreakValue < 0.2 &&
      pass.possessionRetention < 0.62 &&
      pass.pressureRelief < 0.35
        ? 4
        : 0;
    const pressureReleaseBonus =
      situation.closePressure >= ATTACKING_AI_BALANCE.strongPressureThreshold ? 22 : 0;
    const dangerousRunBonus =
      pass.lineBreakValue >= ATTACKING_AI_BALANCE.dangerousPassLineBreak ||
      pass.chanceCreationValue >= 0.68
        ? 10
        : 0;
    // logic.md 25.26 L2: a one-two / wall pass / give-and-go is not marked
    // down by the carrier's (low) taste for passing; his taste for
    // combinations adds on top (getPersonalTasteTerm).
    const isCombinationPass = isCombinationPassOption(situation, option, comboBonus);
    const personalityPassBias = clamp(
      ((situation.carrier.personality?.passBias ?? 1) - 1) * 7 -
        ((situation.carrier.personality?.dribbleBias ?? 1) - 1) * 4,
      isCombinationPass ? 0 : -8,
      9,
    );
    // L3: the part of the pass that is a teammate's shot, weighed by how much
    // the carrier likes to set others up (a combination comes back to him).
    const assistWeight = isCombinationPass ? 1 : (situation.carrier.personality?.assistBias ?? 1);
    const styleBonus =
      option.passStyle === "switch"
        ? 2 + pass.switchPlayValue * 4
        : option.passStyle === "back"
          ? situation.closePressure * 9 + pass.possessionRetention * 3
          : option.passStyle === "one_touch"
            ? tactics.tempo * 5
            : option.passStyle === "short" || option.passStyle === "one_two"
              ? pass.supportConnection * 5
            : 0;
    const receiveSettlePenalty =
      situation.isSettlingAfterReceive && dangerousRunBonus === 0 && comboBonus <= 0 ? 16 : 0;
    // Passes of a few metres to a teammate standing next to the carrier are
    // rare in real football unless he is closed down (plan.md Phase 7).
    const passMeters = metersBetween(situation.carrier.position, option.target);
    // A few metres do not get the ball away from the opponent who closes him
    // down either, unless the receiver himself is free (N26).
    const isWallPass = option.passStyle === "one_two" && pass.progression >= 0.05;
    const isRealRelief =
      situation.closePressure >= ATTACKING_AI_BALANCE.strongPressureThreshold &&
      (pass.receiverGap ?? 0) >= 5;
    const tooShortPenalty =
      isWallPass || isRealRelief
        ? 0
        : clamp((ATTACKING_AI_BALANCE.comfortablePassMeters - passMeters) / ATTACKING_AI_BALANCE.comfortablePassMeters, 0, 1) *
          ATTACKING_AI_BALANCE.tooShortPassPenalty;
    const isReturnPass = option.receiverId === situation.previousPasserId && comboBonus <= 0;
    // logic.md 26.10 PM3–PM5: straight back to a passer still on the old line,
    // or a second return in a row, weighs less the more it repeats; less so
    // when closed down, more so for a carrier who sees the other options.
    // Only the planned wall return of a one-two is part of a combination; the
    // ball going back and forth again is not (PM4 applies inside one too).
    const combination = situation.activeCombination;
    const isPlannedWallReturn =
      combination?.kind === "one_two" &&
      combination.wallPlayerId === situation.carrier.id &&
      combination.initiatorPlayerId === option.receiverId;
    const previousPass =
      option.receiverId === situation.previousPasserId ? situation.previousPass : null;
    const returnReceiver = previousPass
      ? situation.teammates.find((player) => player.id === option.receiverId)
      : undefined;
    const pingPongPenalty = previousPass
      ? ((returnReceiver && !isPlannedWallReturn
          ? getStillOnPassLineShare(returnReceiver.position, previousPass.from) *
            ATTACKING_AI_BALANCE.unmovedReturnPenalty
          : 0) +
          (previousPass.isReturn ? ATTACKING_AI_BALANCE.secondReturnPenalty : 0)) *
        (1 -
          (1 - ATTACKING_AI_BALANCE.pressuredReturnPenaltyShare) *
            clamp01(
              (situation.closePressure - ATTACKING_AI_BALANCE.returnPenaltyPressureFrom) /
                (ATTACKING_AI_BALANCE.strongPressureThreshold -
                  ATTACKING_AI_BALANCE.returnPenaltyPressureFrom),
            )) *
        (ATTACKING_AI_BALANCE.returnPenaltyVisionFloor +
          (1 - ATTACKING_AI_BALANCE.returnPenaltyVisionFloor) * 2 * clamp01(situation.carrier.stats.vision / 100))
      : 0;
    const returnPassPenalty =
      (isReturnPass && pass.progression < 0.2 ? ATTACKING_AI_BALANCE.returnPassPenalty : 0) +
      pingPongPenalty;
    return withCurrentActionBonus(
      situation,
      option,
      8 +
        passSafety * 18 +
        Math.max(0, pass.progression) * (10 + tactics.directness * 8) +
        pass.possessionRetention * 10 +
        pass.pressureRelief * 10 +
        pass.supportConnection * 9 +
        pass.switchPlayValue * 8 +
        pass.receiverAdvantage * 7 +
        pass.lineBreakValue * (11 + tactics.directness * 7) +
        assistWeight *
          (pass.chanceCreationValue * 14 +
            ATTACKING_AI_BALANCE.passChanceWeight *
              (1 - Math.exp(-pass.expectedChanceXg / ATTACKING_AI_BALANCE.passChanceXgScale))) +
        pass.midfieldConnection * ATTACKING_AI_BALANCE.midfieldConnectionBonus +
        transitionBonus +
        comboBonus +
        styleBonus +
        pressureReleaseBonus +
        dangerousRunBonus +
        pass.timingQuality * 8 +
        personalityPassBias +
        getPassTendency(situation, option, pass) -
        pass.interceptionRisk * 12 -
        (pass.interceptionChance ?? pass.interceptionRisk) *
          getTurnoverCost(situation) *
          (option.passStyle === "cross" || option.passStyle === "cut_back"
            ? ATTACKING_AI_BALANCE.deliveryTurnoverShare
            : 1) -
        pass.predictedOffsideRisk * 40 -
        pass.directPassPenalty -
        backwardPassPenalty -
        lowProgressPassPenalty -
        receiveSettlePenalty -
        tooShortPenalty -
        returnPassPenalty -
        option.executionError * 6,
    );
  }
  if (option.kind === "shoot" && option.shot) {
    // Same 0–100 scale as pass / carry (plan.md 1.3). Pressure, blockers and
    // angle are already inside xG, so they only nudge the utility here.
    const shot = option.shot;
    const xgUtility =
      100 * (1 - Math.exp(-shot.expectedGoalValue / ATTACKING_AI_BALANCE.shotXgUtilityScale));
    const playerConfidence = getComposure(situation.carrier) / 100;
    const styleBonus =
      getShotStyleFit(situation, option.shotStyle ?? "normal", shot.distanceToGoal) * 5;
    // Q1 / Q2: the position nudges the shot, and a clear chance overrides it.
    const roleFade = clamp01(1 - shot.expectedGoalValue / ATTACKING_AI_BALANCE.roleBiasFadeXg);
    const roleShotTerm =
      roleFade *
      (getRoleShotBias(situation.carrier.role) +
        (shot.distanceToGoal >= LONG_SHOT_METERS
          ? (getMidfieldTendency(situation.carrier.role)?.longShot ?? 0)
          : 0) -
        Math.max(0, shot.distanceToGoal - shot.maximumDistance) *
          ATTACKING_AI_BALANCE.beyondRangePenaltyPerMeter);
    let score = withCurrentActionBonus(
      situation,
      option,
      xgUtility +
        roleShotTerm +
        (tactics.shootingPriority - 0.5) * 16 +
        (playerConfidence - 0.7) * 10 +
        shot.longShotQuality * (option.shotStyle === "long_range" ? 6 : 0) +
        styleBonus -
        shot.blockedShotPenalty * 10 -
        shot.weakFootPenalty * 6 -
        option.executionError * 6,
    );
    // logic.md 25.56: the kind of shot the situation asks for, drawn once a decision.
    if (option.shotStyle !== "header" && !fitsShotStyle(option.shotStyle, getWantedShotStyle(situation))) {
      score -= SHOT_TYPE_BALANCE.notPickedPenalty;
    }
    if (situation.isSettlingAfterReceive && shot.expectedGoalValue < 0.2) {
      score -= ATTACKING_AI_BALANCE.shotSettlingPenalty;
    }
    // logic.md 25.29 SC1: a speculative shot only wins when nothing better is on.
    score -=
      ATTACKING_AI_BALANCE.speculativeShotPenalty *
      clamp01(
        (ATTACKING_AI_BALANCE.speculativeShotXg - shot.expectedGoalValue) /
          (ATTACKING_AI_BALANCE.speculativeShotXg - ATTACKING_AI_BALANCE.minimumShotXg),
      );
    // EE3: an Eagle Eye pass is meant to be finished at once.
    if (situation.isSkillAssist) score += ATTACKING_AI_BALANCE.skillAssistShotBonus;
    return score;
  }
  return 0;
}

/** logic.md 25.26 L2: a one-two, a wall pass, a planned wall return or a set combination. */
function isCombinationPassOption(
  situation: AttackingSituation,
  option: AttackingOption,
  comboBonus = getCombinationBonus(situation, option),
): boolean {
  const combination = situation.activeCombination;
  return (
    option.passStyle === "one_two" ||
    comboBonus > 0 ||
    (combination?.kind === "one_two" &&
      combination.wallPlayerId === situation.carrier.id &&
      combination.initiatorPlayerId === option.receiverId)
  );
}

/** logic.md 8.5 AC2b: an early cross may aim at a runner this much further out. */
const EARLY_CROSS_RECEIVER_EXTRA = 8;
/** logic.md 8.5 AC2b: utility points per unit of crossBias above 1. */
const PERSONAL_CROSS_WEIGHT = 18;
/** AC2b: a long ball landing this close to goal counts as a (deep) cross. */
const PERSONAL_CROSS_TARGET_METERS = 28;

/**
 * logic.md 5.10 PB5: points a player style adds to an option, scaled by its
 * strength and the stat that decides how well it is done. 0 when neither the
 * carrier nor the receiver has a style.
 */
export function getPlayerStyleOptionTerm(situation: AttackingSituation, option: AttackingOption): number {
  const balance = PLAYER_STYLE_BALANCE;
  const carrier = situation.carrier;
  let term = 0;
  if (option.kind === "pass" && option.receiverId != null) {
    const receiver = situation.teammates.find((player) => player.id === option.receiverId);
    if (receiver?.playStyle) {
      const strength = receiver.playStyleStrength ?? 0.75;
      const style = option.passStyle;
      if (
        receiver.playStyle === "target_man" &&
        (style === "long" || style === "lob" || style === "cross")
      ) {
        const aerial = playerStyleQuality(
          Number(receiver.stats.heading ?? 70) * 0.5 +
            getJumpReach({
              jumping: Number(receiver.stats.jumping ?? 70),
              height: receiver.stats.height,
            }) *
              0.3 +
            receiver.stats.balance * 0.2,
        );
        term += balance.targetManAerial * strength * aerial;
      } else if (
        receiver.playStyle === "fox_in_the_box" &&
        metersBetween(option.target, situation.goal) <= balance.foxBoxMeters
      ) {
        term += balance.foxBoxDelivery * strength * playerStyleQuality(receiver.stats.attackAwareness);
      } else if (receiver.playStyle === "goal_poacher" && (style === "through" || style === "lob")) {
        term += balance.poacherThrough * strength * playerStyleQuality(receiver.stats.speed);
      } else if (receiver.playStyle === "build_up" && normalizeRole(carrier.role) === "GK") {
        term += balance.buildUpOutlet * strength * playerStyleQuality(receiver.stats.lowPass);
      }
    }
  }
  if (!carrier.playStyle) return term;
  const strength = carrier.playStyleStrength ?? 0.75;
  if (
    option.kind === "shoot" &&
    carrier.playStyle === "fox_in_the_box" &&
    metersBetween(carrier.position, situation.goal) <= balance.foxBoxMeters
  ) {
    term += balance.foxBoxShot * strength * playerStyleQuality(carrier.stats.finish);
  } else if (carrier.playStyle === "prolific_winger" && (option.kind === "shoot" || option.kind === "carry_ball")) {
    // Final third only: he goes for goal, or carries in toward the centre to.
    if (metersBetween(carrier.position, situation.goal) <= 35) {
      if (option.kind === "shoot") {
        term += balance.prolificShot * strength * playerStyleQuality(carrier.stats.finish);
      } else if (Math.abs(option.target.x - 50) < Math.abs(carrier.position.x - 50) - 2) {
        term += balance.prolificCutInside * strength * playerStyleQuality(carrier.stats.dribbling);
      }
    }
  } else if (option.kind === "pass") {
    const style = option.passStyle;
    if (carrier.playStyle === "creative_playmaker" && (style === "through" || style === "lob")) {
      term += balance.playmakerThrough * strength * playerStyleQuality(carrier.stats.vision);
    } else if (carrier.playStyle === "orchestrator") {
      if (style === "switch") {
        term += balance.orchestratorSwitch * strength * playerStyleQuality(carrier.stats.loftedPass);
      } else if (style === "short" || style === "one_touch" || style === "one_two") {
        term += balance.orchestratorShort * strength * playerStyleQuality(carrier.stats.lowPass);
      }
    }
  }
  return term;
}

/**
 * L1–L2: the player's own taste on the final utility: shootBias on real
 * attempts (full from personalShotFullXg), comboBias on combination passes.
 */
function getPersonalTasteTerm(situation: AttackingSituation, option: AttackingOption): number {
  const personality = situation.carrier.personality;
  if (!personality) return 0;
  if (option.kind === "shoot" && option.shot) {
    // logic.md 8.2 SK6 / SK9 / 8.5 TV6: a charged shooting skill on a shot worth it.
    const skillReadyBonus = isSkillShotChance(situation, option)
      ? SKILL_CHARGE_RULES.readyShotBonus
      : 0;
    return (
      ((personality.shootBias ?? 1) - 1) *
        ATTACKING_AI_BALANCE.personalShotWeight *
        clamp01(option.shot.expectedGoalValue / ATTACKING_AI_BALANCE.personalShotFullXg) +
      skillReadyBonus
    );
  }
  // SK6 / SK10: a charged dribble skill wants the 1v1 with space.
  if (option.kind === "dribble") {
    return isDribbleSkillMoment(situation, option) ? SKILL_CHARGE_RULES.readyDribbleBonus : 0;
  }
  // logic.md 8.3 EE10: Eagle Eye charged and nobody placed yet: he keeps the
  // ball a moment in the attacking half for a forward's run.
  if (option.kind === "carry_ball" || option.kind === "hold" || option.kind === "wait") {
    const eagleEyeHoldBonus =
      personality.eagleEyeReady &&
      !situation.eagleEyeTarget &&
      metersBetween(situation.carrier.position, situation.goal) <=
        SKILL_CHARGE_RULES.readyEagleHoldMeters
        ? SKILL_CHARGE_RULES.readyEagleHoldBonus
        : 0;
    return eagleEyeHoldBonus + getCarryToSkillShotBonus(situation, option);
  }
  if (option.kind !== "pass") return 0;
  const targetGoalMeters = metersBetween(option.target, situation.goal);
  // SK6: Arc Cross wants a lofted ball in from wide (Eagle Eye: EE7 in selectAttackingAction).
  const skillPassBonus =
    (personality.arcCrossReady && isArcCrossSituation(situation, option)
      ? SKILL_CHARGE_RULES.readyCrossBonus
      : 0) + getSkillShooterFeedBonus(situation, option, targetGoalMeters);
  if (option.pass && isCombinationPassOption(situation, option)) {
    return ((personality.comboBias ?? 1) - 1) * ATTACKING_AI_BALANCE.personalComboWeight + skillPassBonus;
  }
  // logic.md 8.5 AC2b: a crosser by taste likes to whip it in, early or late.
  if (
    option.passStyle === "cross" ||
    (option.passStyle === "long" && targetGoalMeters <= PERSONAL_CROSS_TARGET_METERS)
  ) {
    return ((personality.crossBias ?? 1) - 1) * PERSONAL_CROSS_WEIGHT + skillPassBonus;
  }
  return skillPassBonus;
}

/** logic.md 8.2 AC2: a lofted ball in from wide (cross, or a long ball landing near goal). */
function isArcCrossSituation(situation: AttackingSituation, option: AttackingOption): boolean {
  if (option.kind !== "pass") return false;
  const targetGoalMeters = metersBetween(option.target, situation.goal);
  return (
    Math.abs(situation.carrier.position.x - 50) >= SKILL_CHARGE_RULES.wideUnits &&
    (option.passStyle === "cross" ||
      ((option.passStyle === "long" || option.passStyle === "lob" || option.passStyle === "switch") &&
        targetGoalMeters <= SKILL_READY_SHOT_METERS + 10))
  );
}

/**
 * logic.md 8.3 EE7: Eagle Eye charged and a forward well placed for a
 * first-time shot: he plays it now with a stat-based chance, else he waits.
 * The engine sends the pass to that forward (EE2) whatever pass is chosen.
 */
function getEagleEyeReadyOption(
  situation: AttackingSituation,
  options: ScoredAttackingOption[],
  random: () => number,
): ScoredAttackingOption | null {
  const target = situation.eagleEyeTarget;
  if (!situation.carrier.personality?.eagleEyeReady || !target) return null;
  const stats = situation.carrier.stats;
  const chance = getEagleEyePlayChance({
    vision: stats.vision,
    attackAwareness: stats.attackAwareness ?? stats.vision,
    expectedGoal: target.expectedGoal,
  });
  // Not this time: he keeps the ball and looks again next frame.
  if (random() >= chance) {
    return (
      options.find(
        (option) => option.kind === "wait" || option.kind === "hold" || option.kind === "carry_ball",
      ) ?? null
    );
  }
  const passes = options.filter((option) => option.kind === "pass");
  return passes.find((option) => option.receiverId === target.receiverId) ?? passes[0] ?? null;
}

/**
 * logic.md 8.2 SK9: a shot inside the charged skill's window whose goal chance
 * with the skill is high enough (the engine applies the same test).
 */
function isSkillShotChance(situation: AttackingSituation, option: AttackingOption): boolean {
  const personality = situation.carrier.personality;
  const skill = personality?.readyShotSkill;
  if (!skill || option.kind !== "shoot" || !option.shot) return false;
  // logic.md 25.56 ST5: a shooting skill is struck with the foot.
  if (option.shotStyle === "header") return false;
  if (option.shot.distanceToGoal > SKILL_READY_SHOT_METERS) return false;
  if (option.shot.blockedShotPenalty > SKILL_READY_MAX_COVER) return false;
  if (
    personality.crescentReady &&
    !isCrescentShotSpot({ ballX: situation.carrier.position.x, goalMeters: option.shot.distanceToGoal })
  ) {
    return false;
  }
  return isSkillShotWorthIt({
    skill,
    expectedGoal: option.shot.expectedGoalValue,
    distanceToGoal: option.shot.distanceToGoal,
    coverage: option.shot.blockedShotPenalty,
  });
}

/**
 * logic.md 8.2 SK11: a pass that puts a team-mate whose shooting skill is
 * charged where that skill shot would be worth it (SK9), by its completion.
 */
function getSkillShooterFeedBonus(
  situation: AttackingSituation,
  option: AttackingOption,
  targetGoalMeters: number,
): number {
  if (!option.pass || targetGoalMeters > SKILL_READY_SHOT_METERS) return 0;
  const receiver = situation.teammates.find((player) => player.id === option.receiverId);
  const skill = receiver?.personality?.readyShotSkill;
  if (!skill) return 0;
  if (
    receiver.personality?.crescentReady &&
    !isCrescentShotSpot({ ballX: option.target.x, goalMeters: targetGoalMeters })
  ) {
    return 0;
  }
  const worthIt = isSkillShotWorthIt({
    skill,
    expectedGoal: option.pass.receiverShotXg,
    distanceToGoal: targetGoalMeters,
    coverage: 0,
  });
  return worthIt ? SKILL_CHARGE_RULES.readyFeedBonus * clamp01(option.pass.completionProbability) : 0;
}

/**
 * logic.md 8.2 SK12: with a shooting skill charged and no shot worth it yet,
 * he carries the ball to where his skill shot would be (SK9), by the safety
 * of the carry.
 */
function getCarryToSkillShotBonus(situation: AttackingSituation, option: AttackingOption): number {
  const personality = situation.carrier.personality;
  const skill = personality?.readyShotSkill;
  if (!skill || option.kind !== "carry_ball" || !option.carry) return 0;
  const target = option.target;
  const goalMeters = metersBetween(target, situation.goal);
  if (goalMeters > SKILL_READY_SHOT_METERS) return 0;
  if (personality.crescentReady && !isCrescentShotSpot({ ballX: target.x, goalMeters })) return 0;
  const markerGap = Math.min(
    99,
    ...situation.opponents
      .filter((opponent) => normalizeRole(opponent.role) !== "GK")
      .map((opponent) => distance(opponent.position, target)),
  );
  const lane = evaluateShotLaneFrom(situation, target);
  const expectedGoal = estimateShotExpectedGoal({
    distanceToGoal: goalMeters,
    lateralMeters: Math.abs(target.x - situation.goal.x) * 0.68,
    depthMeters: Math.abs(target.y - situation.goal.y) * 1.05,
    sight: lane.sight,
    pressure: clamp01(
      (ATTACKING_AI_BALANCE.closePressureRadius - markerGap) / ATTACKING_AI_BALANCE.closePressureRadius,
    ),
    finishing: clamp01(
      (situation.carrier.stats.finish * 0.62 +
        getComposure(situation.carrier) * 0.22 +
        getTechnique(situation.carrier) * 0.16) /
        100,
    ),
    keeperExposure: 0.5,
    footFit: 0.85,
    style: "normal",
  });
  const worthIt = isSkillShotWorthIt({
    skill,
    expectedGoal,
    distanceToGoal: goalMeters,
    coverage: lane.risk,
  });
  return worthIt ? SKILL_CHARGE_RULES.readyCarryToShotBonus * clamp01(1 - option.carry.turnoverRisk) : 0;
}

/**
 * logic.md 8.2 SK10: a charged dribble skill on a 1v1 with space: a defender
 * in front to beat and no second one near the spot behind him.
 */
function isDribbleSkillMoment(situation: AttackingSituation, option: AttackingOption): boolean {
  if (!situation.carrier.personality?.dribbleSkillReady) return false;
  if (option.kind !== "dribble" || !option.dribble) return false;
  if (option.dribble.duelOpportunity < SKILL_READY_MIN_DUEL) return false;
  const outfield = situation.opponents
    .filter((opponent) => normalizeRole(opponent.role) !== "GK")
    .sort(
      (left, right) =>
        distance(left.position, situation.carrier.position) -
        distance(right.position, situation.carrier.position),
    );
  // The man to beat is the nearest; the next one must not be waiting behind him.
  return outfield
    .slice(1)
    .every((opponent) => distance(opponent.position, option.target) >= SKILL_READY_DRIBBLE_SPACE);
}

/** logic.md 8.2 SK6: where a charged skill makes the option more attractive. */
const SKILL_READY_SHOT_METERS = 36;
/** SK1: the most of the goal defenders may cover for a skill shot (engine gate 0.85). */
const SKILL_READY_MAX_COVER = 0.85;
/** SK1: a defender close enough in front to make a take-on the situation. */
const SKILL_READY_MIN_DUEL = 0.5;
/** SK10: free space around the spot behind the defender (units). */
const SKILL_READY_DRIBBLE_SPACE = 5;

/** R6, R7, R9: the midfielder's taste in passes. */
function getPassTendency(
  situation: AttackingSituation,
  option: AttackingOption,
  pass: NonNullable<AttackingOption["pass"]>,
): number {
  const tendency = getMidfieldTendency(situation.carrier.role);
  if (!tendency) return 0;
  const isDecisive =
    option.passStyle === "through" ||
    option.passStyle === "lob" ||
    pass.lineBreakValue >= ATTACKING_AI_BALANCE.dangerousPassLineBreak ||
    pass.chanceCreationValue >= DECISIVE_PASS_CHANCE;
  const isSafe = pass.progression < 0.15 && pass.completionProbability >= SAFE_PASS_COMPLETION;
  return (
    (option.passStyle === "switch" ? tendency.switchPass : 0) +
    (isDecisive ? tendency.decisivePass : 0) +
    (isSafe && !isDecisive ? tendency.safePass : 0)
  );
}

/** What losing the ball here costs: much near the own goal, little near theirs. */
function getTurnoverCost(situation: AttackingSituation): number {
  const progress = clamp01(1 - Math.abs(situation.carrier.position.y - situation.goal.y) / 92);
  const cost = lerp(
    ATTACKING_AI_BALANCE.turnoverCostOwnGoal,
    ATTACKING_AI_BALANCE.turnoverCostOpponentGoal,
    progress,
  );
  return cost * (1.2 - situation.tactics.risk * 0.4);
}

/** logic.md 25.14 Q11–Q13: chasers behind the carrier. */
const CARRY_CHASE_BALANCE = Object.freeze({
  /** An opponent this far (units) further from goal than the carrier is chasing. */
  behindUnits: 1.5,
  /** Running speed kept with the ball, before the dribbling bonus. */
  withBallShare: 0.8,
  /** Share of the carry time a defender in front uses to step across. */
  frontStepShare: 0.6,
  /** Extra pressure assumed at the later shot. */
  uncertainty: 0.1,
});

/**
 * S1 (logic.md 25.3): with open ground ahead a forward carries on instead of
 * shooting from range. Returns how much better (0–1) the shot after the carry
 * is, allowing for the risk of losing the ball on the way.
 */
export function evaluateCarryToShoot(
  situation: AttackingSituation,
  carry: NonNullable<AttackingOption["carry"]>,
  target: AttackingPoint,
): number {
  const balance = ATTACKING_AI_BALANCE;
  const meters = metersBetween(situation.carrier.position, situation.goal);
  if (meters <= balance.carryToShootMinMeters || meters > 38) return 0;
  if (carry.directBlockerDistance < balance.carryToShootClearUnits) return 0;
  // Q11: only opponents in front of him (or level and closing) stop the carry;
  // a defender chasing from behind does not.
  const carrier = situation.carrier;
  const radius = balance.closePressureRadius;
  const outfield = situation.opponents.filter((opponent) => normalizeRole(opponent.role) !== "GK");
  const isBehind = (opponent: AttackingAiPlayer) =>
    (opponent.position.y - carrier.position.y) * situation.direction < -CARRY_CHASE_BALANCE.behindUnits;
  const frontPressure = clamp01(
    outfield
      .filter((opponent) => !isBehind(opponent))
      .reduce((sum, opponent) => {
        const gap = distance(carrier.position, opponent.position);
        return gap >= radius ? sum : sum + (radius - gap) / radius;
      }, 0) / 1.1,
  );
  if (frontPressure >= 0.5) return 0;
  // Q12: will the chasers catch him before the better shooting spot?
  const runSpeed = (player: AttackingAiPlayer) =>
    6 + (clamp(player.stats.speed, 0, 100) / 100) * 4.2 + (clamp(player.stats.acceleration, 0, 100) / 100) * 1.8;
  const dribbleQuality = getDribbleQuality(carrier);
  const carrierSpeed = runSpeed(carrier) * (CARRY_CHASE_BALANCE.withBallShare + dribbleQuality * 0.12);
  const carrySeconds = distance(carrier.position, target) / carrierSpeed;
  const gapAtShot = Math.min(
    99,
    ...outfield.map((opponent) => {
      const gap = distance(opponent.position, isBehind(opponent) ? carrier.position : target);
      const closing = isBehind(opponent)
        ? Math.max(0, runSpeed(opponent) - carrierSpeed) * carrySeconds
        : runSpeed(opponent) * carrySeconds * CARRY_CHASE_BALANCE.frontStepShare;
      return gap - closing;
    }),
  );
  const laterPressure = clamp01(
    (radius - gapAtShot) / radius + CARRY_CHASE_BALANCE.uncertainty,
  );
  // Q13: fast, skilful carriers back themselves.
  const confidence = clamp01(
    (carrier.stats.dribbling * 0.5 + carrier.stats.speed * 0.3 + carrier.stats.acceleration * 0.2) / 100,
  );
  const finishing = clamp01(
    (situation.carrier.stats.finish * 0.62 +
      getComposure(situation.carrier) * 0.22 +
      getTechnique(situation.carrier) * 0.16) /
      100,
  );
  const shotFrom = (point: AttackingPoint, pressure: number, keeper: AttackingPoint | null) =>
    estimateShotExpectedGoal({
      distanceToGoal: metersBetween(point, situation.goal),
      lateralMeters: Math.abs(point.x - situation.goal.x) * 0.68,
      depthMeters: Math.abs(point.y - situation.goal.y) * 1.05,
      sight: evaluateShotLaneFrom(situation, point).sight,
      pressure,
      finishing,
      keeperExposure: 0.5,
      footFit: 1,
      style: "normal",
    }) * getOpenGoalFactor({ shooter: point, keeper, goal: situation.goal });
  // O1 / O2: while he carries on, the keeper comes out and closes the angle.
  const keeperNow = situation.keeper?.position ?? null;
  const keeperLater = keeperNow
    ? predictRushingKeeper({ keeper: keeperNow, ball: target, goal: situation.goal, seconds: carrySeconds })
    : null;
  const now = shotFrom(situation.carrier.position, situation.closePressure, keeperNow);
  const later = shotFrom(target, laterPressure, keeperLater);
  const keep = 1 - carry.turnoverRisk * 0.45 * (1.2 - confidence * 0.6);
  return clamp01((later * keep) / Math.max(0.004, now) - (1.12 - confidence * 0.12));
}

function withCurrentActionBonus(
  situation: AttackingSituation,
  option: AttackingOption,
  score: number,
): number {
  return (
    score +
    (situation.actionMemory?.currentAction === option.kind
      ? ATTACKING_AI_BALANCE.currentActionBonus
      : 0)
  );
}

/** logic.md 25.54 VC3: the pull of the lane into the box once he goes for it. */
const BOX_ENTRY_LANE_BONUS = 1.5;

/** Q4: the winger's diagonal carry inside. */
const CUT_INSIDE_BALANCE = Object.freeze({
  maxGoalMeters: 40,
  lateralShare: 0.95,
  forwardShare: 0.45,
  strongFootBonus: 0.5,
  weakFootBonus: 0.08,
});

/**
 * logic.md 25.54 VC1–VC2: how open the way into the box is, and where he
 * enters it when he draws the carry over the shot at this decision (null
 * otherwise). Drawn from the tick, so the carry lane and the scores see the
 * same answer.
 */
function getBoxDrive(situation: AttackingSituation): {
  openness: number;
  target: AttackingPoint | null;
} {
  const { carrier } = situation;
  if (situation.isSkillAssist || situation.isFirstTouch || normalizeRole(carrier.role) === "GK") {
    return { openness: 0, target: null };
  }
  const { openness, entry } = getBoxEntryOpenness({
    carrier: {
      position: carrier.position,
      speed: carrier.stats.speed,
      acceleration: carrier.stats.acceleration,
      dribbling: carrier.stats.dribbling,
    },
    opponents: situation.opponents
      .filter((opponent) => normalizeRole(opponent.role) !== "GK")
      .map((opponent) => ({
        position: opponent.position,
        speed: opponent.stats.speed,
        acceleration: opponent.stats.acceleration,
      })),
    goal: situation.goal,
    direction: situation.direction,
  });
  if (!entry || openness <= 0) return { openness: 0, target: null };
  const chance = getBoxEntryChance({
    openness,
    attackAwareness: carrier.stats.attackAwareness ?? carrier.stats.vision,
    dribbling: carrier.stats.dribbling,
    longShotQuality: getLongShotQuality(carrier),
    shootBias: carrier.personality?.shootBias,
  });
  const roll = createDeterministicSkillRandom(situation.tick * 47 + 29, carrier.id)();
  return { openness, target: roll < chance ? entry : null };
}

/** logic.md 25.58 AF6: the way outside the full back to the byline, when he sees it and goes. */
function getBylineDrive(situation: AttackingSituation): AttackingPoint | null {
  const { carrier } = situation;
  const role = normalizeRole(carrier.role);
  if (situation.isSkillAssist || situation.isFirstTouch || role === "GK" || role === "CB") {
    return null;
  }
  const { openness, target } = getBylineLane({
    carrier: {
      position: carrier.position,
      speed: carrier.stats.speed,
      acceleration: carrier.stats.acceleration,
      dribbling: carrier.stats.dribbling,
    },
    opponents: getOutfieldOpponents(situation).map((opponent) => ({
      position: opponent.position,
      speed: opponent.stats.speed,
      acceleration: opponent.stats.acceleration,
    })),
    direction: situation.direction,
  });
  if (!target || openness <= 0) return null;
  const chance = getBylineChance({
    openness,
    speed: carrier.stats.speed,
    dribbling: carrier.stats.dribbling,
    attackAwareness: carrier.stats.attackAwareness ?? carrier.stats.vision,
    cutInsideBias: carrier.personality?.cutInsideBias,
  });
  const roll = createDeterministicSkillRandom(situation.tick * 61 + 37, carrier.id)();
  return roll < chance ? target : null;
}

/** logic.md 25.64 QD1: the way forward is shut, and he has seen it. */
function getSeenShutWay(situation: AttackingSituation): ShutWay | null {
  const carrier = situation.carrier;
  if (normalizeRole(carrier.role) === "GK") return null;
  const way = getShutWay({
    carrier: carrier.position,
    velocity: carrier.velocity,
    goalLineY: PITCH.attackingGoalLineY[situation.side],
    direction: situation.direction,
    opponents: getOutfieldOpponents(situation).map((opponent) => opponent.position),
  });
  if (!way) return null;
  // In the box two men in front are the rule: there he shoots or plays it.
  if (way === "wall" && isInPenaltyArea(carrier.position, situation.side)) return null;
  const roll = createDeterministicSkillRandom(situation.tick * 67 + 41, carrier.id)();
  return roll < getShutWaySeenChance(way, carrier.stats.vision, getComposure(carrier)) ? way : null;
}

function findBestCarryLane(situation: AttackingSituation): {
  isTurn?: boolean;
  turnRoom?: number;
  target: AttackingPoint;
  forwardSpace: number;
  corridorSafety: number;
  progressionValue: number;
  dangerProgression: number;
  turnoverRisk: number;
  directBlockerDistance: number;
} {
  const role = getDetailedRole(situation.carrier.role);
  const runLength =
    (role === "CB" || role === "DM" ? 6.5 : role === "W" ? 9 : 8) +
    situation.tactics.carryDirectness * 3;
  const current = situation.carrier.position;
  const inwardSign = Math.sign(50 - current.x) || (situation.carrier.id % 2 === 0 ? 1 : -1);
  const lateralOffsets =
    role === "W"
      ? [0, inwardSign * runLength * 0.52, -inwardSign * runLength * 0.28]
      : role === "AM" || role === "SS"
        ? [inwardSign * runLength * 0.38, 0, -inwardSign * runLength * 0.26]
        : [0, -runLength * 0.38, runLength * 0.38];
  const currentGoalDistance = distance(current, situation.goal);
  const lanes: { lateralOffset: number; forward: number; isBoxDrive?: boolean }[] =
    lateralOffsets.map((lateralOffset) => ({ lateralOffset, forward: runLength }));
  // logic.md 25.54 VC3: the lane that ends in the box, or on the way to it.
  const boxEntry = getBoxDrive(situation).target;
  if (boxEntry) {
    // A pitch unit is close to a metre along the pitch, the way he mostly runs.
    const end = getBoxDriveEnd(current, boxEntry, runLength);
    lanes.push({
      lateralOffset: end.x - current.x,
      forward: (end.y - current.y) * situation.direction,
      isBoxDrive: true,
    });
  }
  // logic.md 25.58 AF6: round the outside (the open way into the box comes first).
  const byline = boxEntry ? null : getBylineDrive(situation);
  if (byline) {
    const end = getBoxDriveEnd(current, byline, runLength);
    lanes.push({
      lateralOffset: end.x - current.x,
      forward: (end.y - current.y) * situation.direction,
      isBoxDrive: true,
    });
  }
  // logic.md 25.64 QD2: no way on: he turns to where there is room.
  const turn =
    !boxEntry && !byline && getSeenShutWay(situation)
      ? findTurnLane({
          carrier: current,
          direction: situation.direction,
          opponents: getOutfieldOpponents(situation).map((opponent) => opponent.position),
        })
      : null;
  if (turn) {
    return {
      isTurn: true,
      turnRoom: turn.room,
      target: turn.target,
      forwardSpace: 0,
      corridorSafety: clamp01(0.4 + 0.6 * turn.room),
      progressionValue: 0,
      dangerProgression: 0,
      turnoverRisk: clamp01(situation.pressure * 0.4 * (1 - turn.room)),
      directBlockerDistance: turn.nearestMeters,
    };
  }
  // Q4: in the final third a winger can cut inside toward the edge of the box,
  // best when that brings the ball onto his stronger foot.
  const cutsInside =
    role === "W" &&
    Math.abs(current.x - 50) >= 10 &&
    metersBetween(current, situation.goal) <= CUT_INSIDE_BALANCE.maxGoalMeters;
  if (cutsInside) {
    lanes.push({
      lateralOffset: inwardSign * runLength * CUT_INSIDE_BALANCE.lateralShare,
      forward: runLength * CUT_INSIDE_BALANCE.forwardShare,
    });
  }
  const strongFootInside =
    (inwardSign > 0 && situation.carrier.preferredFoot === "right") ||
    (inwardSign < 0 && situation.carrier.preferredFoot === "left");

  return lanes
    .map(({ lateralOffset, forward, isBoxDrive }) => {
      const isCutInside = !isBoxDrive && cutsInside && forward < runLength;
      const target = {
        x: clamp(current.x + lateralOffset, 4, 96),
        // QD4: never over the line.
        y: keepInsideGoalLines(current.y + situation.direction * forward),
      };
      let nearestCorridorGap = 99;
      let directBlockerDistance = 99;
      for (const opponent of situation.opponents) {
        if (normalizeRole(opponent.role) === "GK") continue;
        const projection = pointSegmentProjection(opponent.position, current, target);
        if (projection.t <= 0.04 || projection.t > 1) continue;
        const corridorGap = distance(opponent.position, projection.point);
        nearestCorridorGap = Math.min(nearestCorridorGap, corridorGap);
        if (corridorGap <= 7.5) {
          directBlockerDistance = Math.min(
            directBlockerDistance,
            distance(current, opponent.position),
          );
        }
      }
      const corridorSafety = clamp01(
        clamp01((nearestCorridorGap - 1.8) / 10) * 0.48 +
          clamp01(directBlockerDistance / 22) * 0.52,
      );
      const forwardSpace = clamp01(directBlockerDistance / 22);
      const progressionValue = clamp01(
        directionProgress(situation, target) /
          (isBoxDrive ? Math.max(1, forward) : isCutInside ? forward : runLength),
      );
      const dangerProgression = clamp01(
        (currentGoalDistance - distance(target, situation.goal)) / 13,
      );
      const turnoverRisk = clamp01(
        situation.pressure * 0.56 +
          (1 - corridorSafety) * 0.38 +
          (1 - situation.bodyAlignment) * 0.06,
      );
      const laneValue =
        forwardSpace * 1.4 +
        corridorSafety * 1.15 +
        progressionValue * 0.9 +
        dangerProgression * 0.75 +
        (isBoxDrive ? BOX_ENTRY_LANE_BONUS : 0) +
        (role === "W" && lateralOffset === 0 ? 0.18 : 0) +
        (isCutInside
          ? (strongFootInside
              ? CUT_INSIDE_BALANCE.strongFootBonus
              : CUT_INSIDE_BALANCE.weakFootBonus) +
            // logic.md 8.5 TV5: a player who loves to come inside (and can curl
            // it with the outside of his foot) values the lane more.
            ((situation.carrier.personality?.cutInsideBias ?? 1) - 1) *
              CRESCENT_SHOT_BALANCE.cutInsideBiasValue +
            // TV6: with the curler charged he comes inside to use it.
            (situation.carrier.personality?.shotSkillReady
              ? CRESCENT_SHOT_BALANCE.readyCutInsideBonus
              : 0)
          : 0);
      return {
        target,
        forwardSpace,
        corridorSafety,
        progressionValue,
        dangerProgression,
        turnoverRisk,
        directBlockerDistance,
        laneValue,
      };
    })
    .sort((left, right) => right.laneValue - left.laneValue)[0];
}

function getCarryTechnicalQuality(player: AttackingAiPlayer): number {
  return clamp01(
    (player.stats.dribbling * 0.8 +
      getBallControl(player) * 0.7 +
      player.stats.acceleration * 0.5 +
      getAgility(player) * 0.45 +
      player.stats.balance * 0.35 +
      getConfidence(player) * 0.55) /
      335,
  );
}

function getDribbleQuality(player: AttackingAiPlayer): number {
  return clamp01(
    (player.stats.dribbling * 0.38 +
      getBallControl(player) * 0.2 +
      getAgility(player) * 0.16 +
      player.stats.acceleration * 0.1 +
      player.stats.balance * 0.08 +
      getConfidence(player) * 0.08) /
      100,
  );
}

function getBallControl(player: AttackingAiPlayer): number {
  return clamp(
    player.stats.ballControl ??
      player.stats.dribbling * 0.5 + player.stats.balance * 0.28 + player.stats.lowPass * 0.22,
    1,
    100,
  );
}

function getAgility(player: AttackingAiPlayer): number {
  return clamp(
    player.stats.agility ??
      player.stats.acceleration * 0.42 +
        player.stats.balance * 0.34 +
        player.stats.dribbling * 0.24,
    1,
    100,
  );
}

function getConfidence(player: AttackingAiPlayer): number {
  const personality = player.personality;
  return clamp(
    player.stats.confidence ??
      getComposure(player) * 0.54 +
        clamp((personality?.dribbleBias ?? 1) / 1.5, 0, 1) * 22 +
        (personality?.flair ?? 0) * 16 +
        (personality?.riskTaking ?? 0.5) * 8,
    1,
    100,
  );
}

/** 0–1: how good he is from range. */
function getLongShotQuality(player: AttackingAiPlayer): number {
  return clamp01(
    (getLongShots(player) * 0.34 +
      getTechnique(player) * 0.24 +
      getComposure(player) * 0.22 +
      getShotPower(player) * 0.2) /
      100,
  );
}

function getLongShots(player: AttackingAiPlayer): number {
  return clamp(
    player.stats.longShots ??
      player.stats.finish * 0.4 +
        (player.stats.kickingPower ?? player.stats.finish) * 0.32 +
        player.stats.loftedPass * 0.12 +
        getTechnique(player) * 0.16,
    1,
    100,
  );
}

function getShotPower(player: AttackingAiPlayer): number {
  return clamp(
    player.stats.shotPower ??
      (player.stats.kickingPower ?? player.stats.finish) * 0.7 +
        player.stats.finish * 0.15 +
        player.stats.balance * 0.15,
    1,
    100,
  );
}

/** Metres to the goal centre (match-shot-range.util.ts). */
function getMaximumShotDistance(player: AttackingAiPlayer): number {
  return Math.min(
    ATTACKING_AI_BALANCE.shotMaximumDistance,
    getShotRangeMeters({ role: player.role, longShots: getLongShots(player) }),
  );
}

/** Forwards look for goal; defenders prefer to keep the ball. */
function getRoleShotBias(role: string): number {
  const bias: Record<ReturnType<typeof getDetailedRole>, number> = {
    GK: -40,
    CB: -14,
    FB: -8,
    DM: -5,
    CM: 0,
    // R1: the attacking midfielder looks for the shot.
    AM: 5,
    W: 5,
    SS: 5,
    ST: 7,
  };
  return bias[getDetailedRole(role)];
}

function getBuildUpLine(role: string): number {
  const detailed = getDetailedRole(role);
  const lines: Record<ReturnType<typeof getDetailedRole>, number> = {
    GK: 0,
    CB: 1,
    FB: 2,
    DM: 2,
    CM: 3,
    AM: 4,
    W: 4,
    ST: 5,
    SS: 5,
  };
  return lines[detailed];
}

function evaluateBuildUpConnection(carrierRole: string, receiverRole: string): number {
  const carrier = getDetailedRole(carrierRole);
  const receiver = getDetailedRole(receiverRole);
  const preferredNext: Record<ReturnType<typeof getDetailedRole>, string[]> = {
    GK: ["CB", "FB", "DM"],
    CB: ["FB", "DM", "CM"],
    FB: ["DM", "CM", "W"],
    DM: ["CM", "AM", "FB"],
    CM: ["AM", "W", "ST", "DM"],
    AM: ["W", "ST", "SS", "CM"],
    W: ["ST", "AM", "FB", "CM"],
    ST: ["AM", "W", "CM", "SS"],
    SS: ["ST", "AM", "W", "CM"],
  };
  if (preferredNext[carrier].includes(receiver)) return 1;
  const lineGap = Math.abs(getBuildUpLine(receiverRole) - getBuildUpLine(carrierRole));
  return lineGap <= 1 ? 0.68 : lineGap === 2 ? 0.32 : 0.08;
}

function hasSafeMidfieldOutlet(situation: AttackingSituation, excludedReceiverId: number) {
  return situation.teammates.some((player) => {
    if (player.id === situation.carrier.id || player.id === excludedReceiverId || player.isOffside) {
      return false;
    }
    if (!["DM", "CM"].includes(getDetailedRole(player.role))) return false;
    const gap = distance(situation.carrier.position, player.position);
    if (gap < 4 || gap > 34) return false;
    const travelSeconds = clamp(
      gap / ATTACKING_AI_BALANCE.passSpeed,
      0.18,
      ATTACKING_AI_BALANCE.maxPredictionSeconds,
    );
    const lane = evaluatePassingLane(situation, player.position, travelSeconds);
    return lane.risk <= 0.48 && evaluateReceiverSpace(situation.opponents, player.position) >= 0.24;
  });
}

function getRoleCarryBias(role: string): number {
  const detailedRole = getDetailedRole(role);
  const values: Record<ReturnType<typeof getDetailedRole>, number> = {
    GK: 0.04,
    CB: 0.48,
    FB: 0.72,
    DM: 0.62,
    CM: 0.86,
    AM: 0.98,
    W: 1,
    ST: 0.76,
    SS: 0.96,
  };
  return values[detailedRole];
}

function getRoleDribbleBias(role: string): number {
  const detailedRole = getDetailedRole(role);
  const values: Record<ReturnType<typeof getDetailedRole>, number> = {
    GK: 0.02,
    CB: 0.24,
    FB: 0.62,
    DM: 0.38,
    CM: 0.68,
    AM: 0.94,
    W: 1,
    ST: 0.72,
    SS: 0.96,
  };
  return values[detailedRole];
}

function getDetailedRole(
  role: string,
): "GK" | "CB" | "FB" | "DM" | "CM" | "AM" | "W" | "ST" | "SS" {
  const value = role.toUpperCase();
  if (value.includes("GK")) return "GK";
  if (value.includes("CB")) return "CB";
  if (value.includes("LB") || value.includes("RB") || value.includes("WB") || value.includes("FB"))
    return "FB";
  if (value.includes("CDM") || value === "DM") return "DM";
  if (value.includes("CAM") || value === "AM") return "AM";
  // Q5: wide midfielders play as wingers (toMatchRole does the same).
  if (value.includes("LW") || value.includes("RW") || value === "W" || value === "LM" || value === "RM")
    return "W";
  if (value.includes("SS")) return "SS";
  if (value.includes("ST") || value.includes("CF") || value.includes("FW")) return "ST";
  return "CM";
}

function getAvailablePassStyles(
  situation: AttackingSituation,
  receiver: AttackingAiPlayer,
  runTiming?: AttackingRunDecision,
): AttackingPassStyle[] {
  const gap = distance(situation.carrier.position, receiver.position);
  const progression = directionProgress(situation, receiver.position);
  const lateral = Math.abs(receiver.position.x - situation.carrier.position.x);
  // logic.md 8.5 AC2b: a crosser by taste delivers early, from the last 45 %.
  const earlyCrosser = (situation.carrier.personality?.crossBias ?? 1) > 1.05;
  const carrierAdvanced = earlyCrosser
    ? situation.direction > 0
      ? situation.ball.y >= 50
      : situation.ball.y <= 50
    : situation.direction > 0
      ? situation.ball.y >= 68
      : situation.ball.y <= 32;
  // logic.md 25.58 AF7: near enough to the byline to pull it back.
  const nearByline =
    Math.abs(situation.goal.y - situation.ball.y) <= BYLINE_BALANCE.cutBackDepth;
  // AC2b: the early crosser whips it in from a little further in, to a runner
  // arriving at the box (not only one already in it).
  const carrierWide = Math.abs(situation.ball.x - 50) >= (earlyCrosser ? 18 : 24);
  const receiverCentral = Math.abs(receiver.position.x - 50) <= 23;
  const styles = new Set<AttackingPassStyle>();

  if (gap <= 31) styles.add("short");
  if (gap >= 24) styles.add("long");
  if (
    progression >= 4 &&
    (magnitude(receiver.velocity) >= 1.2 || receiver.stats.acceleration >= 66) &&
    runTiming?.carrierCanRelease &&
    (runTiming.state === "TriggerRun" ||
      runTiming.state === "CurveRun" ||
      isRunTriggeredByPass(situation, receiver, runTiming)) &&
    runTiming.predictedOffsideRisk <= ATTACKING_RUN_BALANCE.throughBallOffsideThreshold
  ) {
    styles.add("through");
  }
  if (runTiming && isLobOverTheTopOn(situation, receiver, runTiming, gap)) styles.add("lob");
  if (situation.isOneTouchWindow && gap <= 25) styles.add("one_touch");
  if (gap >= 5 && gap <= 22 && progression >= -3) styles.add("one_two");
  if (lateral >= 34 && gap >= 30) styles.add("switch");
  const receiverInBox =
    Math.abs(receiver.position.y - situation.goal.y) <=
    CHANCE_CREATION_BALANCE.crossReceiverDepth + (earlyCrosser ? EARLY_CROSS_RECEIVER_EXTRA : 0);
  if (carrierAdvanced && carrierWide && receiverCentral && receiverInBox) styles.add("cross");
  if (nearByline && carrierWide && receiverCentral && progression <= 1) styles.add("cut_back");
  if (progression <= -2) styles.add("back");

  if (!styles.size) styles.add(gap > 28 ? "long" : "short");
  return [...styles];
}

function getAvailableShotStyles(situation: AttackingSituation): AttackingShotStyle[] {
  const goalDistance = metersBetween(situation.carrier.position, situation.goal);
  const maximumDistance = getMaximumShotDistance(situation.carrier);
  const lane = evaluateShotLane(situation);
  const exceptionalFirstContact =
    (situation.isOneTouchWindow &&
      (isBallInTheAir(situation) || goalDistance <= 18)) ||
    Boolean(situation.isSkillAssist);
  if (
    maximumDistance <= 0 ||
    // Q1: the role range is a comfort range (scored in scoreOption); only the
    // absolute cap rules a shot out.
    goalDistance > ATTACKING_AI_BALANCE.shotMaximumDistance + 1.5 ||
    // logic.md 8.3 EE3+: the Eagle Eye ball is struck first time even into
    // bodies; the engine's block chance decides whether it gets through.
    (lane.sight < 0.24 && !situation.isSkillAssist) ||
    // logic.md 8.5 TV7: the outside-of-the-foot curler needs no square body.
    (situation.bodyAlignment < (situation.carrier.personality?.crescentReady ? 0.08 : 0.3) &&
      !exceptionalFirstContact)
  ) {
    return [];
  }
  // logic.md 25.56 ST5: a ball still in the air is headed at goal, or brought down first.
  if (isBallInTheAir(situation) && !situation.isSkillAssist) {
    return goalDistance <= SHOT_TYPE_BALANCE.headerMaxMeters ? ["header"] : [];
  }
  const styles = new Set<AttackingShotStyle>(["normal"]);
  const roomToStrike = hasShootingRoom(situation);
  const longShotQuality =
    (getLongShots(situation.carrier) * 0.34 +
      getTechnique(situation.carrier) * 0.24 +
      getComposure(situation.carrier) * 0.22 +
      getShotPower(situation.carrier) * 0.2) /
    100;
  if (roomToStrike && goalDistance >= 22 && longShotQuality >= 0.66) styles.add("long_range");
  if (situation.isOneTouchWindow) styles.add("first_time");
  if (
    getCurlFit({
      distanceMeters: goalDistance,
      roomMeters: getShooterRoom(situation.carrier.position, getOutfieldOpponents(situation)),
      bodyAlignment: situation.bodyAlignment,
    }) > 0
  ) {
    styles.add("placed");
  }
  if (roomToStrike) styles.add("power");
  return [...styles];
}

function getOutfieldOpponents(situation: AttackingSituation): AttackingAiPlayer[] {
  return situation.opponents.filter((opponent) => normalizeRole(opponent.role) !== "GK");
}

/** logic.md 25.56 ST5: he plays a lofted ball before it is on the ground. */
function isBallInTheAir(situation: AttackingSituation): boolean {
  return (
    situation.isOneTouchWindow &&
    situation.lastPassStyle != null &&
    isLoftedPassStyle(situation.lastPassStyle)
  );
}

/** ST1: nobody on him, and nobody on him before his foot comes through. */
function hasShootingRoom(situation: AttackingSituation): boolean {
  return hasRoomToStrike(
    situation.carrier.position,
    getOutfieldOpponents(situation).map((opponent) => ({
      position: opponent.position,
      velocity: opponent.velocity,
      speed: opponent.stats.speed,
      acceleration: opponent.stats.acceleration,
    })),
  );
}

/** ST2–ST3: the kind of shot he looks for at this decision: a draw weighted by place, room and stats. */
function getWantedShotStyle(situation: AttackingSituation) {
  const { carrier } = situation;
  const weights = getShotStyleWeights({
    distanceMeters: metersBetween(carrier.position, situation.goal),
    roomMeters: getShooterRoom(carrier.position, getOutfieldOpponents(situation)),
    bodyAlignment: situation.bodyAlignment,
    hasRoomToStrike: hasShootingRoom(situation),
    isFirstTouch: situation.isOneTouchWindow,
    finish: carrier.stats.finish,
    technique: getTechnique(carrier),
    shotPower: getShotPower(carrier),
  });
  return pickShotStyle(
    weights,
    createDeterministicSkillRandom(situation.tick * 53 + 31, carrier.id)(),
  );
}

function fitsShotStyle(
  style: AttackingShotStyle | undefined,
  wanted: ReturnType<typeof getWantedShotStyle>,
): boolean {
  return (style ?? "normal") === wanted || (wanted === "power" && style === "long_range");
}

function predictReceiverPosition(
  situation: AttackingSituation,
  receiver: AttackingAiPlayer,
  style: AttackingPassStyle,
  seconds: number,
): AttackingPoint {
  const velocityScale =
    style === "through" ? 1.15 : style === "cross" ? 0.78 : style === "back" ? 0.35 : 0.8;
  const role = normalizeRole(receiver.role);
  const runBoost =
    style === "through" || style === "one_two"
      ? situation.direction * (2.5 + receiver.stats.acceleration / 35) * seconds
      : 0;
  const boxBias =
    style === "cross" && (role === "ST" || role === "W") ? (50 - receiver.position.x) * 0.28 : 0;
  return {
    x: clamp(receiver.position.x + receiver.velocity.x * seconds * velocityScale + boxBias, 3, 97),
    y: clamp(receiver.position.y + receiver.velocity.y * seconds * velocityScale + runBoost, 3, 97),
  };
}

function evaluatePassingLane(
  situation: AttackingSituation,
  target: AttackingPoint,
  travelSeconds: number,
): { safety: number; risk: number } {
  let survival = 1;
  for (const opponent of situation.opponents) {
    const projection = pointSegmentProjection(
      opponent.position,
      situation.carrier.position,
      target,
    );
    if (projection.t <= 0.04 || projection.t >= 0.99) continue;
    const ballArrival = travelSeconds * projection.t;
    const predictedOpponent = {
      x: opponent.position.x + opponent.velocity.x * Math.min(ballArrival, 0.8),
      y: opponent.position.y + opponent.velocity.y * Math.min(ballArrival, 0.8),
    };
    const gap = distance(predictedOpponent, projection.point);
    const reach =
      ATTACKING_AI_BALANCE.passCorridorRadius +
      opponent.stats.speed / 42 +
      (ballArrival * opponent.stats.acceleration) / 80;
    const individualRisk = clamp01((reach - gap + 2.4) / (reach + 2.4));
    survival *= 1 - individualRisk * 0.92;
  }
  const risk = clamp01(1 - survival);
  return { safety: 1 - risk, risk };
}

function evaluateShotLane(situation: AttackingSituation): { sight: number; risk: number } {
  return evaluateShotLaneFrom(situation, situation.carrier.position);
}

function evaluateShotLaneFrom(
  situation: AttackingSituation,
  from: AttackingPoint,
): { sight: number; risk: number } {
  // logic.md 25.17 D14: the share of the goal the defenders cover, the same
  // measure the engine uses for the block.
  const risk = clamp01(
    getDefenderCoverage({
      shooter: from,
      goal: situation.goal,
      defenders: situation.opponents
        .filter((opponent) => normalizeRole(opponent.role) !== "GK")
        .map((opponent) => opponent.position),
    }),
  );
  return { sight: 1 - risk, risk };
}

function evaluateReceiverSpace(opponents: AttackingAiPlayer[], target: AttackingPoint): number {
  if (!opponents.length) return 1;
  const nearest = Math.min(...opponents.map((opponent) => distance(opponent.position, target)));
  return clamp01((nearest - 2.2) / 15);
}

function getPassStyleFit(
  situation: AttackingSituation,
  receiver: AttackingAiPlayer,
  style: AttackingPassStyle,
  target: AttackingPoint,
): number {
  const gap = distance(situation.carrier.position, target);
  const progression = directionProgress(situation, target);
  const fits: Record<AttackingPassStyle, number> = {
    short: clamp01(1 - Math.max(0, gap - 18) / 24),
    long: clamp01((gap - 18) / 35 + situation.carrier.stats.loftedPass / 180),
    through: clamp01(0.35 + Math.max(0, progression) / 28 + magnitude(receiver.velocity) / 25),
    one_touch: clamp01((situation.isOneTouchWindow ? 0.65 : 0.1) + situation.tactics.tempo * 0.35),
    one_two: clamp01(1 - Math.abs(gap - 12) / 18),
    cross: clamp01(0.35 + Math.abs(situation.carrier.position.x - 50) / 45),
    switch: clamp01(Math.abs(target.x - situation.carrier.position.x) / 48),
    cut_back: clamp01(0.45 + Math.max(0, -progression) / 18),
    back: clamp01(0.45 + Math.max(0, -progression) / 16),
    lob: clamp01(
      0.3 + Math.max(0, progression) / 30 + situation.carrier.stats.loftedPass / 300,
    ),
  };
  return fits[style];
}

function getShotStyleFit(
  situation: AttackingSituation,
  style: AttackingShotStyle,
  goalDistance: number,
): number {
  const fits: Record<AttackingShotStyle, number> = {
    normal: 0.72,
    long_range: clamp01((goalDistance - 18) / 22 + situation.carrier.stats.finish / 190),
    first_time: situation.isOneTouchWindow ? clamp01(getTechnique(situation.carrier) / 100) : 0.12,
    placed: clamp01((1 - situation.pressure) * 0.55 + getComposure(situation.carrier) / 210),
    power: clamp01(0.3 + goalDistance / 65 + getShotPower(situation.carrier) / 260),
    header: clamp01(getHeading(situation.carrier) / 100),
  };
  return fits[style];
}

function getCombinationBonus(situation: AttackingSituation, option: AttackingOption): number {
  const combination = situation.activeCombination;
  if (!combination || option.kind !== "pass") return 0;
  // logic.md 26.10 PM7: in a triangle the wall player lays it on to the third
  // man; straight back to the initiator is not the plan.
  if (
    combination.kind === "triangle" &&
    situation.carrier.id === combination.wallPlayerId &&
    option.receiverId === combination.initiatorPlayerId &&
    combination.thirdRunnerPlayerId != null &&
    combination.thirdRunnerPlayerId !== combination.initiatorPlayerId
  ) {
    return 0;
  }
  const priorityIds = [
    combination.initiatorPlayerId,
    combination.wallPlayerId,
    combination.thirdRunnerPlayerId,
  ];
  if (priorityIds.includes(option.receiverId ?? -1)) return 24;
  return -12;
}

function getExecutionError(
  situation: AttackingSituation,
  action: "control" | "dribble" | "pass" | "shot",
  passStyle?: AttackingPassStyle,
  shotStyle?: AttackingShotStyle,
): number {
  const player = situation.carrier;
  const technique = getTechnique(player) / 100;
  const vision = player.stats.vision / 100;
  const composure = getComposure(player) / 100;
  const relevant =
    action === "pass"
      ? ((passStyle === "long" || passStyle === "switch" || passStyle === "cross"
          ? player.stats.loftedPass
          : player.stats.lowPass) /
          100) *
          0.5 +
        vision * 0.25 +
        technique * 0.25
      : action === "shot"
        ? (player.stats.finish / 100) * 0.56 + composure * 0.25 + technique * 0.19
        : action === "dribble"
          ? (player.stats.dribbling / 100) * 0.58 +
            (player.stats.balance / 100) * 0.22 +
            technique * 0.2
          : technique * 0.6 + composure * 0.4;
  const fatigue = 1 - situation.staminaRatio;
  const difficulty =
    (passStyle === "through" || passStyle === "cross" || passStyle === "switch"
      ? 0.08
      : passStyle === "lob"
        ? 0.11
        : 0) +
    (shotStyle === "first_time" || shotStyle === "header" || shotStyle === "long_range" ? 0.09 : 0);
  return clamp01(
    0.04 + (1 - relevant) * 0.38 + fatigue * 0.2 + situation.pressure * 0.3 + difficulty,
  );
}

function getShootingFootFit(situation: AttackingSituation): number {
  const goalVector = normalize(sub(situation.goal, situation.carrier.position));
  const facing = getFacing(situation.carrier, situation.direction);
  const facingFit = clamp01((dot(facing, goalVector) + 1) / 2);
  // logic.md 25.38 WF5: the engine's weak-foot model, expected over the shift.
  const footFit = getExpectedFootFit({
    weakFoot: situation.carrier.weakFoot,
    pressure: situation.closePressure,
    firstTime: false,
    towardWeak: getTowardWeakSide({
      from: situation.carrier.position,
      to: situation.goal,
      preferredFoot: situation.carrier.preferredFoot === "left" ? "left" : "right",
      attackDirection: situation.direction,
    }),
    dribbling: situation.carrier.stats.dribbling,
    composure: getComposure(situation.carrier),
  });
  return clamp01(facingFit * 0.62 + footFit * 0.38);
}

function deconflictIntentTargets(intents: AttackingIntent[], direction: -1 | 1): AttackingIntent[] {
  const placed: AttackingIntent[] = [];
  const spacing = ATTACKING_AI_BALANCE.minimumIntentSpacing;
  const isFree = (point: AttackingPoint) =>
    !placed.some((other) => distance(other.target, point) < spacing);
  for (const intent of [...intents].sort((left, right) => right.priority - left.priority)) {
    // HoldPosition is still a spatial assignment. Letting it skip this pass
    // caused a waiting runner to occupy the same lane/target as a third man.
    // Try steps out to both sides of the wanted spot (each from the wanted
    // spot, not from the last try, which used to swing back into the conflict).
    const preferredSide = intent.playerId % 2 === 0 ? 1 : -1;
    let target = { ...intent.target };
    for (let step = 0; step <= 6 && !isFree(target); step += 1) {
      const reach = Math.ceil((step + 1) / 2);
      const side = step % 2 === 0 ? preferredSide : -preferredSide;
      target = {
        x: clamp(intent.target.x + side * reach * spacing, 4, 96),
        y: clamp(intent.target.y - direction * (reach - 1) * 1.2, 4, 96),
      };
    }
    placed.push({ ...intent, target });
  }
  return placed;
}

function directionProgress(situation: AttackingSituation, target: AttackingPoint): number {
  return situation.direction * (target.y - situation.carrier.position.y);
}

function getFacing(player: AttackingAiPlayer, direction: -1 | 1): AttackingPoint {
  if (player.facing && magnitude(player.facing) > 0.01) return normalize(player.facing);
  if (magnitude(player.velocity) > 0.2) return normalize(player.velocity);
  return { x: 0, y: direction };
}

function getTechnique(player: AttackingAiPlayer): number {
  return clamp(
    player.stats.technique ??
      player.stats.dribbling * 0.45 + player.stats.lowPass * 0.35 + player.stats.balance * 0.2,
    1,
    100,
  );
}

function getComposure(player: AttackingAiPlayer): number {
  return clamp(
    player.stats.composure ??
      player.stats.vision * 0.44 + player.stats.balance * 0.32 + player.stats.finish * 0.24,
    1,
    100,
  );
}

function getHeading(player: AttackingAiPlayer): number {
  return clamp(
    player.stats.heading ??
      player.stats.finish * 0.4 + player.stats.balance * 0.32 + player.stats.acceleration * 0.28,
    1,
    100,
  );
}

function getStaminaRatio(player: AttackingAiPlayer): number {
  const current = player.stamina <= 1 ? player.stamina : player.stamina / 100;
  const natural = clamp01(player.stats.stamina / 100);
  return clamp01(current * 0.72 + natural * 0.28);
}

function normalizeRole(role: string): "GK" | "CB" | "FB" | "CM" | "W" | "ST" {
  return toAttackingAiRole(role);
}

function pointSegmentProjection(point: AttackingPoint, start: AttackingPoint, end: AttackingPoint) {
  const segment = sub(end, start);
  const lengthSquared = dot(segment, segment);
  const t =
    lengthSquared <= 0.0001 ? 0 : clamp(dot(sub(point, start), segment) / lengthSquared, 0, 1);
  return { t, point: { x: start.x + segment.x * t, y: start.y + segment.y * t } };
}

function distance(left: AttackingPoint, right: AttackingPoint): number {
  return Math.hypot(left.x - right.x, left.y - right.y);
}

function sub(left: AttackingPoint, right: AttackingPoint): AttackingPoint {
  return { x: left.x - right.x, y: left.y - right.y };
}

function dot(left: AttackingPoint, right: AttackingPoint): number {
  return left.x * right.x + left.y * right.y;
}

function magnitude(point: AttackingPoint): number {
  return Math.hypot(point.x, point.y);
}

function normalize(point: AttackingPoint): AttackingPoint {
  const length = magnitude(point);
  return length <= 0.0001 ? { x: 0, y: 0 } : { x: point.x / length, y: point.y / length };
}

function lerp(from: number, to: number, amount: number): number {
  return from + (to - from) * amount;
}

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.min(maximum, Math.max(minimum, value));
}

function clamp01(value: number): number {
  return clamp(value, 0, 1);
}
