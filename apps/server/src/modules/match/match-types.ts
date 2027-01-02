/**
 * Shared match engine types: snapshot, lineup, render player, position state.
 * Split out of match-simulation.util.ts (plan.md Phase 4.2); that file re-exports the public names.
 */
import { EPlayerSkill } from "src/modules/player/enum/player-skill.enum";
import type { PlayerAiProfile } from "src/modules/player/player-ai.types";
import { ETeamFormation } from "src/modules/team/enums/team-formation.enum";
import type { CoachPlayStyle, TeamMentality, TeamPlayStyle } from "src/modules/team/team-tactics";
import type {
  PlayerInstructions,
  TeamPlayerInstructions,
} from "src/modules/team/player-instructions";
import type { PlayerStyleKey } from "../player/player-style.util";
import { EMatchEvent } from "./enums";
import type { LoftedDefencePlan } from "./match-aerial-duel.util";
import type { StrikingFoot } from "./match-foot.util";
import type { SetPieceRoutine } from "./match-setpiece-routine.util";
import { TrajectoryPoint } from "./match-skills.util";
import { PlayerAIState, TacticalPhase } from "./match-movement.util";
import type { MatchOutcomeCode } from "./match-rebound.util";
import type { MatchTeamMemory } from "./match-team-memory.util";
import type { MatchCoachOrders } from "./match-coach-orders.util";
import { PlayerTackleState, TackleCard } from "./match-tackle.util";
import type {
  AttackingActionMemory,
  AttackingDecision,
  AttackingIntent,
  AttackingPassStyle,
  AttackingShotStyle,
  AttackingTactics,
} from "./match-attacking-ai.util";
import type {
  AttackingRunDecision,
  AttackingRunTimingEvaluation,
  OffsidePositionStatus,
  RunTimingState as AttackingRunTimingState,
} from "./match-attacking-runs.util";
import type {
  DefensiveAssignment,
  DefensivePlan,
  DefensiveTactics,
} from "./match-defensive-ai.util";

export type Side = "home" | "away";
export type MatchStep =
  | "first_half_start"
  | "play"
  | "goal_celebration"
  | "half_time"
  | "second_half_start"
  | "full_time";
export type PossessionTempoKind = "pass" | "hold" | "carry" | "reposition";
export type PassStyle = AttackingPassStyle | "lob";
export type MatchCombination = {
  kind: "one_two" | "triangle";
  step: 1 | 2;
  initiatorPlayerId: number;
  wallPlayerId: number;
  thirdRunnerPlayerId: number | null;
  expiresAtTick: number;
};
export type PassTargetIntent = "feet" | "through" | "lead";
export type PassingPhase =
  | "pressure_escape"
  | "build_up"
  | "combination"
  | "transition"
  | "chance_creation";
export type RunTimingState =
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
export type OffsideLineInfo = {
  secondLastDefenderY: number;
  ballY: number;
  effectiveOffsideLineY: number;
  safeLineY: number;
  direction: number;
  defendingGoalY: number;
};
export type OffsideDebug = {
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
export type OffsideSnapshot = {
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
export type ShotType =
  | "POWER_SHOT"
  | "KAISER_SHOT"
  /** logic.md 25.56 ST3: curled (cua long). */
  | "PLACED_SHOT"
  /** ST2: the plain shot, along the ground, at body height or in the air. */
  | "NORMAL_SHOT"
  | "CHIP_SHOT"
  | "FAR_POST_SHOT"
  | "FIRST_TIME_SHOT"
  | "HEADER_SHOT";
export type ShotTrajectoryStyle = "straight" | "curve" | "chip";
export type ShotTargetZone =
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
export type ShotHeightProfile = "low" | "mid" | "high" | "chip";
/** logic.md 25.40 GK2: the height a shot frame is drawn with; `over` is a miss over the bar. */
export type MatchShotHeight = ShotHeightProfile | "over";
/**
 * logic.md 25.40 GK4 / GK6 / GK7: why the keeper could not reach a goal. `high`
 * was aimed high; `power` was aimed low or mid, passed within his reach and is
 * drawn rising past his hands (GK4b); `wrong_way`: he dived to the other side.
 */
export type GoalBeatenReason = "wide" | "high" | "chip" | "power" | "wrong_way";
/** logic.md 25.40 GK2 / GK4: how the shot of a frame is drawn. */
export type MatchShotView = {
  height: MatchShotHeight;
  /**
   * GK4: the keeper a goal has to beat visibly. Left out when the rule does not
   * apply (GK5: a penalty he guessed the wrong way).
   */
  keeperId?: number;
  /** GK4: where a dive the engine did not play would take him (direct free kick). */
  diveTarget?: TrajectoryPoint;
  /**
   * GK7: who struck the ball and the frame's tick as the match seed shifts it.
   * With them a goal aimed low or mid inside the keeper's reach is drawn, by
   * chance, as a dive the wrong way. Left out when that is never drawn
   * (a penalty keeps the keeper's own guess).
   */
  wrongWay?: { shooterId: number; seedTick: number };
  /** GK5 / GK7: a penalty scored against a wrong guess. Only the reason is added. */
  wrongGuess?: boolean;
};
export type ShotMetadata = {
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

export type KeeperReactionAction = {
  playerId: number;
  state: Extract<PlayerAIState, "KEEPER_DIVE" | "KEEPER_CATCH" | "KEEPER_HOLD">;
  target: TrajectoryPoint;
  outcome: "dive" | "parry" | "catch" | "hold";
  /** logic.md 25.37 LB5: his hands are at the contact: he ends exactly at `target`. */
  exact?: boolean;
};

/**
 * logic.md 25.51 CB6: a player meets the ball on its way in this frame. He is
 * drawn a body's length from `point` when it gets there, at `atMs`.
 */
export type BallTouch = {
  playerId: number;
  point: TrajectoryPoint;
  /** Milliseconds from the kick (a set kick's run-up is added by buildSnapshot). */
  atMs: number;
  /** Where he is at the end of the frame; absent: he goes on with his own job. */
  spot?: TrajectoryPoint;
  aiState?: PlayerAIState;
};

/** How the ball came to have no owner (logic.md 25.2). */
export type LooseBallState = {
  source: "pass" | "shot" | "tackle" | "clearance" | "touch";
  /** Side that played it last on purpose. */
  side: Side;
  /** A misplaced pass not yet credited as completed or lost. */
  passPending?: boolean;
  /** logic.md 25.21 AD16: a lofted ball whose aerial duel is played where it drops. */
  aerialDrop?: AerialDrop;
  /**
   * logic.md 25.57 TC3: who goes up for it, by id, with how far (pitch units)
   * each was from the ball: the duel is between them.
   */
  aerialGaps?: Record<string, number>;
  /** logic.md 25.23 BF6–BF7: m/s the ball still runs on with at the end of this frame. */
  rollSpeed?: number;
  /** logic.md 25.39 OF1: the pass was played to a player in an offside position. */
  offside?: PendingOffside;
};

/**
 * logic.md 25.39 OF1: an offside decided when the pass was played and not yet
 * called. It lives in the snapshot, so a replay calls it at the same touch.
 */
export type PendingOffside = {
  /** The player who was in an offside position when the ball was played. */
  playerId: number;
  passerId: number;
  passStyle: PassStyle;
  /** Y of the offside line when the ball was played. */
  lineY: number;
};

/** AD16: what the receive frame needs to play the duel at the drop. */
export type AerialDrop = {
  /** AD13: the defender who went for it. */
  goerId: number | null;
  /** logic.md 8.5 AC4: logit added to the attacker's odds (Arc Cross). */
  attackBonus: number;
};

/** What a lofted pass's landing hands back to the frame that plays it (25.21). */
export type AerialOut = {
  drop?: AerialDrop | null;
  /** AD12–AD13: who reads the flight, who attacks the ball, who covers. */
  defence?: LoftedDefencePlan | null;
  flightSeconds?: number;
};

/** Pass statistics of a frame whose event does not tell the whole story. */
export type PassCredit = { side: Side; attempted: number; completed: number };

export type SetPiecePlayerTarget = {
  target: TrajectoryPoint;
  intent: PlayerMoveIntent;
  aiState: PlayerAIState;
  /** An open-play attacking intent, not a set piece: it moves with the usual urgency (N48). */
  openPlay?: boolean;
  /** N44: the carrier needs him now. */
  urgent?: boolean;
  /** logic.md 8.3 DS4: a skill move puts him exactly here at the end of the frame. */
  exact?: boolean;
  /** logic.md 25.39 OF3: with `exact`, he has come to a stop when the frame ends. */
  stop?: boolean;
  /**
   * plan.md 2.6: a run made after the ball was played (box runs on a cross):
   * offside was judged at the pass, so the onside discipline does not hold him.
   */
  afterRelease?: boolean;
};

export type MatchRestart = {
  kind: "direct_free_kick" | "indirect_free_kick";
  source: "foul" | "offside";
  spot: TrajectoryPoint;
  takerPlayerId: number;
  wallPlayerIds: number[];
  distanceToGoal: number;
  quick: boolean;
};

export type CornerDeliveryResult = {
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
  /** logic.md 25.40 GK2: how the header is drawn when the delivery ends in one. */
  shot?: MatchShotView;
  forceAttachBall?: boolean;
  forceLooseBall?: boolean;
  outcome?: MatchOutcomeCode;
  loose?: LooseBallState;
  ballTouch?: BallTouch;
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
    /** logic.md 25.63 JR1: centimetres; adds to the jump (getJumpReach). Unknown counts as 180. */
    height?: number;
    /** Power: how hard and how far the ball is struck. */
    kickingPower: number;
    /**
     * logic.md 25.27: reading the game with / without the ball. Optional: when missing it
     * is derived (resolveAttackAwareness / resolveDefenseAwareness).
     */
    attackAwareness?: number;
    defenseAwareness?: number;
    /** logic.md 25.66, 25.67. Optional: derived by role when missing (match-engagement.util.ts). */
    defensiveEngagement?: number;
    aggression?: number;
    setPieceTaking?: number;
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
  /**
   * logic.md 7.8 PI8: the coach's instructions per player, keyed by userPlayerId.
   * Only the players picked for the XI take theirs into the match; null / missing = none.
   */
  playerInstructions?: TeamPlayerInstructions | null;
  players: SimulationRosterPlayer[];
  /**
   * logic.md 7.9 GD4 / GD5: an explicit bench (generated and sim teams). Missing:
   * the bench is picked from `players` outside the XI (GD3). These players are
   * never candidates for the XI.
   */
  bench?: SimulationRosterPlayer[];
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
  /**
   * logic.md 7.8 IA: the coach's instructions that work at his slot (PI7), his
   * AI profile before them (an in-match order recomputes from it, PI9) and the
   * opponent (userPlayerId) his man-marking order was resolved to (MM1; null =
   * no target, the order is off). A player without instructions has none of
   * the three (PI1); `markTargetId` is only there with a man order.
   */
  instructions?: PlayerInstructions;
  aiProfileBase?: PlayerAiProfile;
  markTargetId?: number | null;
  /**
   * logic.md 7.10 HH4: how much harder he runs while a shout that asks for it
   * lasts. Only on the lineup of a frame being played, never in a snapshot.
   */
  shoutTempo?: number;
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
  /** logic.md 25.36 MS2: he is on a fast run, carried to the next frame. */
  fastRun?: boolean;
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
  /** The same minutes as they are shown: "34", "90+2" (logic.md 25.43). */
  minuteLabels?: string[];
};

/** logic.md 22.2 TK1: what one player did in the match. */
export type MatchPlayerTally = {
  goals: number;
  assists: number;
  passes: number;
  passesCompleted: number;
  /** TK5: men he went past with the ball. */
  dribbles: number;
  saves: number;
};

/** logic.md 22.2 TK2: one goal, with who set it up (null: nobody did). */
export type MatchGoalRecord = {
  side: Side;
  /** "34", "90+2" (logic.md 25.43). */
  minute: string;
  playerId: number;
  name: string;
  assistId: number | null;
  assistName: string | null;
};

/** logic.md 22.2 TK3 / TK4: who played each side's last pass, and the pass that may become an assist. */
export type MatchPassTrail = {
  home: number | null;
  away: number | null;
  assist: { side: Side; passerId: number; receiverId: number; isReceived: boolean } | null;
};

export type MatchSummary = {
  home: MatchTeamSummary;
  away: MatchTeamSummary;
  scorers: MatchGoalScorer[];
  /** logic.md 22.2; missing in a match begun before 2026-12-25. */
  goals?: MatchGoalRecord[];
  /** By userPlayerId, everybody who has been on the pitch. Server only. */
  players?: Record<string, MatchPlayerTally>;
  /** Server only. */
  passTrail?: MatchPassTrail;
};

/** logic.md 25.43: added time of the half being played. */
export type MatchAddedTime = {
  half: 1 | 2;
  /** Match seconds the half has lost so far. */
  lostSeconds: number;
  /** Minutes on the board; null until 45:00 / 90:00. */
  minutes: number | null;
};

/** logic.md 25.52 LT5–LT6. */
export type MatchAdvantage = {
  /** `lost`: the whistle goes in the next frame; `over`: only a card is still to come. */
  status: "running" | "lost" | "called_back" | "over";
  /** The fouled side. */
  side: Side;
  /** Where the foul was: the free kick is taken here. */
  spot: TrajectoryPoint;
  offenderPlayerId: number;
  fouledPlayerId: number;
  /** The card of the foul, not shown yet. */
  card: "yellow" | "red" | null;
  elapsedMs: number;
};

export type MatchAdvantageNotice = {
  kind: "play_on" | "called_back" | "late_card";
  offenderPlayerId: number;
  fouledPlayerId: number;
  /** The card shown in this frame. */
  card: "yellow" | "red" | null;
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
  addedTime?: MatchAddedTime;
  /** logic.md 25.50 TA1: how the attacks of both sides went; missing in a match begun before it. */
  teamMemory?: MatchTeamMemory;
  /** logic.md 7.10: shouts and formation changes in force; missing when there are none. */
  coachOrders?: MatchCoachOrders;
  /** logic.md 25.52: a foul that was played on, until it is over and its card shown. */
  advantage?: MatchAdvantage;
  /** logic.md 1.8 S15: the roll that is being followed to an overdue goal (assured matches only). */
  assuredRoll?: number;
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
  /** logic.md 25.49: the routine agreed on for this restart (server only). */
  setPieceRoutine?: SetPieceRoutine | null;
  /** logic.md 7.9 TH1: only in matches that have a bench (TN1). */
  substitutions?: MatchSubstitutions;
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
     * An offside frame (25.39 OF3) has it too: everybody stands from the whistle on.
     */
    restartHoldMs?: number;
    /** logic.md 25.9 T12: the taker's run-up at the start of the kick frame (ms). */
    runUpMs?: number;
    /**
     * logic.md 25.39 OF3: ms into an offside frame at which the offside player
     * touches the ball; the whistle and the banner come then, and everybody
     * has stopped by the end of the frame.
     */
    whistleAtMs?: number;
    /**
     * logic.md 25.55 FT1: ms into a foul frame (or one in which a foul is
     * played on) at which the offender runs into the fouled man; the whistle,
     * the banner and the card come after it.
     */
    contactAtMs?: number;
    /** logic.md 25.55 FT7: how the offender went in; absent in the air and in a 50/50. */
    tackleStyle?: "standing" | "sliding";
    /**
     * logic.md 25.51 CB6: where and when (ms into the frame) the ball meets
     * `actorPlayerId` and changes direction.
     */
    contact?: { x: number; y: number; atMs: number };
    /**
     * logic.md 25.57 TC1–TC2: the ball of this frame is met in the air at its
     * end, `height` metres up, and these players jump for it (none: he takes
     * it down on his own). The next frame starts from there.
     */
    aerial?: { playerIds: number[]; height: number };
    /** logic.md 25.40 GK2: how high the shot of this frame is drawn. */
    shotHeight?: MatchShotHeight;
    /** logic.md 25.40 GK4 / GK7: why the keeper could not reach this goal. */
    goalReason?: GoalBeatenReason;
    passStyle?: PassStyle;
    combination?: MatchCombination | null;
    /** Case id of logic.md section 25 when the event alone is ambiguous. */
    outcome?: MatchOutcomeCode;
    /** logic.md 25.52: what the referee shows in this frame about a foul that was played on. */
    advantage?: MatchAdvantageNotice;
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

export type MatchNextTickResult = {
  snapshot: MatchSnapshot;
  event: SimulationEventDraft;
};

export type MatchKickoffLineups = {
  homeLineup: MatchRenderPlayer[];
  awayLineup: MatchRenderPlayer[];
};

/**
 * logic.md 7.9 GD: a player on the bench. His card data is enough to build him
 * at any slot when he comes on (KH), plus the instructions the coach stored
 * for him (PI8): they start to work when he enters (KH7).
 */
export type MatchBenchPlayer = SimulationRosterPlayer & {
  instructions?: PlayerInstructions;
};

/** logic.md 7.9 NR: a player who was substituted off, as the match remembers him. */
export type MatchDepartedPlayer = {
  userPlayerId: number;
  playerId: number;
  name: string;
  shortName: string;
  slug: string | null;
  /** The slot he left. */
  role: string;
  card: TackleCard;
  stamina: number;
  frameId: number;
  offSecond: number;
};

/** logic.md 7.9 TH2: one substitution, stamped with the frame that applied it. */
export type MatchSubstitutionRecord = {
  frameId: number;
  minute: number;
  second: number;
  offId: number;
  onId: number;
  /** His name: sent off later he is in neither list (applySendOffs) and the app could not name him. */
  onName?: string;
  role: string;
  /** Which stoppage of the side it used (1-based); null = half-time (TN5). */
  window: number | null;
  by: "coach" | "assistant" | "ai" | "keeper";
  /** TH4: the walk the app draws for the player going off. */
  exit: { fromX: number; fromY: number; toX: number; toY: number };
  /** TH3: where the player coming on stands in this frame. */
  entry: { x: number; y: number };
};

export type MatchSubstitutionSide = {
  /** HM1: the AI coach (or the assistant, LA5) makes this side's substitutions. */
  auto: boolean;
  /** LA5: `auto` was switched on by the side's coach; only there once he used the switch. */
  assistant?: boolean;
  subsUsed: number;
  subsAllowed: number;
  subWindowsUsed: number;
  subWindowsAllowed: number;
  /** TN4: the frame of the side's last substitution in a stoppage (not half-time). */
  lastWindowFrameId: number | null;
  bench: MatchBenchPlayer[];
  off: MatchDepartedPlayer[];
  made: MatchSubstitutionRecord[];
};

/** logic.md 7.9 TH1: carried from frame to frame in the snapshot, like the lineups. */
export type MatchSubstitutions = { home: MatchSubstitutionSide; away: MatchSubstitutionSide };

export type FormationSlot = { slotId: string; role: string; label: string; x: number; y: number };
export type InternalLineupPlayer = MatchRenderPlayer & {
  anchors: { x: number; y: number };
  raw: SimulationRosterPlayer;
};
export type PositionState = {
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
      fastRun?: boolean;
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
  /** logic.md 25.50. */
  teamMemory?: MatchTeamMemory;
  /** logic.md 25.9 T12: the last frame set up a kick; the taker waits behind the ball. */
  restartRunUp?: { takerId: number; spot: TrajectoryPoint } | null;
};
