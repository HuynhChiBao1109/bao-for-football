import type { StatKey } from '../lib/constants';
import type { ResolvedPlayerInstructions, TeamPlayerInstructions } from '../lib/playerInstructions';

// ─── Auth ─────────────────────────────────────────────────────────────────────

export type SessionUser = {
  id: number;
  username: string;
  isAdmin: boolean;
};

export type Session = {
  token: string;
  user: SessionUser;
};

// ─── Club ─────────────────────────────────────────────────────────────────────

export type Club = {
  id: number;
  name: string;
  slug?: string;
  logo?: string;
  imgUrl?: string;
  leagueId?: number;
  leagueName?: string;
  budget?: number;
};

export type League = {
  id: number;
  name: string;
  countryId?: number;
  country?: Country;
  logo?: string;
};

export type Country = {
  id: number;
  name: string;
  code?: string;
  slug?: string;
  flag?: string;
};

export type PreferredFoot = 'left' | 'right';

export type ClubPlayerPreview = {
  id: number;
  name: string;
  season?: string;
  countryId?: number | null;
  clubId?: number | null;
  height?: number;
  bodyType?: string;
  lowPass?: number;
  loftedPass?: number;
  vision?: number;
  finish?: number;
  heading?: number;
  jumping?: number;
  kickingPower?: number;
  /** logic.md 25.27: reading the game with / without the ball. */
  attackAwareness?: number;
  defenseAwareness?: number;
  /** logic.md 25.66, 25.67. */
  defensiveEngagement?: number;
  aggression?: number;
  setPieceTaking?: number;
  tackle?: number;
  balance?: number;
  dribbling?: number;
  acceleration?: number;
  speed?: number;
  stamina?: number;
  /** logic.md 25.38: strong foot and weak-foot level 1–5. */
  preferredFoot?: PreferredFoot | null;
  weakFoot?: number | null;
  /** logic.md 5.0: display only. */
  age?: number | null;
  /** logic.md 5.8: position OVR from the server, the same one levels raise by 10. */
  overall?: number;
  /** logic.md 5.10: player style key (null = No style) and its "Việt · English" name. */
  playStyle?: string | null;
  playStyleName?: string | null;
  positions?: Array<{
    position: string;
    rating?: number;
    effect?: number;
  }>;
};

// ─── Player (user card) ────────────────────────────────────────────────────────

export type PlayerStats = Record<StatKey, number>;

/** logic.md 22.2 TK6, TK8: `matches` counts the bench too, `dribbles` the men he went past. */
export type PlayerMatchTotals = {
  matches: number;
  goals: number;
  assists: number;
  passes: number;
  passesCompleted: number;
  dribbles: number;
};

export type UserPlayerCard = {
  userPlayerId: number;
  templateId: number;
  name: string;
  /** logic.md 6.5: the footballer behind the card; one version per matchday squad. */
  identityKey?: string;
  imageUrl?: string;
  clubImage?: string;
  clubSlug?: string;
  baseClub?: string;
  season?: string;
  /** logic.md 25.38: strong foot, weak-foot level 1–5 and its name. */
  preferredFoot?: PreferredFoot;
  weakFoot?: number;
  weakFootName?: string;
  /** logic.md 5.0: display only. */
  age?: number;
  /**
   * logic.md 5.10: the card's player style (null = No style) and its
   * "Việt · English" name; it only works at the positions of its list (ST3).
   */
  playStyle?: string | null;
  playStyleName?: string | null;
  /** logic.md 6.6 SN1: shirt number 1–99, unique in the squad. */
  shirtNumber?: number | null;
  /** logic.md 22.2 TK6: his totals over the finished matches. */
  matchTotals?: PlayerMatchTotals;
  level: number;
  /** logic.md 5.8: 30. */
  maxLevel?: number;
  /** EXP inside the current level. */
  currentExp: number;
  /** EXP the current level needs; 0 at the max level. */
  expToNextLevel?: number;
  totalExp?: number;
  /** logic.md 5.8 G7: stat points still to spend. */
  currentPoints: number;
  /** G8: the stats they may go to, the ones his position uses first. */
  upgradeStats?: UpgradeStat[];
  /** G9: where the auto spread would put the free points, per engine stat. */
  autoSpread?: Record<string, number>;
  baseStats: PlayerStats;
  bonusStats: PlayerStats;
  /** Points gained by levelling up, per card stat. */
  growthStats?: PlayerStats;
  totalStats: PlayerStats;
  nationality?: string;
  avatarUrl?: string;
  skills?: SpecialSkill[];
  country?: Country;
  positions?: Array<{
    position: string;
    effect: number;
  }>;
};

// ─── Admin Player ──────────────────────────────────────────────────────────────

export type AdminPlayer = {
  id: number;
  name: string;
  countryId: number;
  clubId: number;
  country?: Country;
  avatar?: string;
  nationality?: string;
  baseClub: string;
  season: string;
  sourceType: string;
  specialSkill?: string;
  skills?: SpecialSkill[];
  positions?: Array<{
    position: string;
    effect: number;
  }>;
} & Partial<PlayerStats>;

export type AdminPlayerFilter = {
  name?: string;
  countryId?: number | null;
  baseClub?: string;
  season?: string;
};

// ─── Skills ───────────────────────────────────────────────────────────────────

export type SpecialSkill = {
  id: number;
  name: string;
  description?: string;
  buffType?: string;
  buffValue?: number;
};

// ─── Session Data (from /me) ───────────────────────────────────────────────────

export type SessionData = {
  user?: { id: number; userName: string };
  team?: {
    id: number;
    userId: number;
    teamName: string;
    imgUrl?: string;
    rankPoint: number;
    budget?: number;
    /**
     * logic.md 1.9 OB7: the manager (player's) name; story {hlv}. null on a team older than
     * the set-up screen: screens read the name through `useManagerName()`, not from here.
     */
    managerName?: string | null;
  } | null;
};

// ─── Tactics ──────────────────────────────────────────────────────────────────

export type TacticsGameplay = {
  passSpeedScale: number;
  interceptionRadius: number;
  gkBuildUpBias: number;
  tempoScale: number;
};

export type TacticsMentality =
  | 'park_the_bus'
  | 'ultra_defensive'
  | 'defensive'
  | 'balanced'
  | 'attacking'
  | 'ultra_attacking'
  | 'high_line';

export type TacticsPlayStyle =
  | 'long_ball'
  | 'short_passing'
  | 'balanced'
  | 'counter_attack';

/** logic.md 7.7: the coach's play style; null = never picked (plays as before). */
export type CoachPlayStyle =
  | 'possession_game'
  | 'quick_counter'
  | 'long_ball_counter'
  | 'out_wide'
  | 'long_ball'
  | 'overload';

export type Tactics = {
  formation: string;
  passRatio: number;
  shotRatio: number;
  pressure: number;
  mentality: TacticsMentality;
  defensiveWidth: number;
  defensiveDepth: number;
  buildUpPlay: TacticsPlayStyle;
  chanceCreation: TacticsPlayStyle;
  attackingWidth: number;
  playersInBox: number;
  corners: number;
  freeKicks: number;
  playStyle: CoachPlayStyle | null;
  mode: string;
  lineup?: Array<{
    slotId: string;
    position: string;
    userPlayerId: number;
    x?: number;
    y?: number;
  }>;
  /** logic.md 7.8 PI8: the stored player instructions, by userPlayerId ({} when none). */
  instructions?: TeamPlayerInstructions;
  /** logic.md 6.7 SG2: the bench by userPlayerId; null = the coach never picked one. */
  bench?: number[] | null;
  gameplay: TacticsGameplay;
};

// ─── Leaderboard (logic.md 1.10) ──────────────────────────────────────────────

export type LeaderboardRow = {
  rank: number;
  teamId: number;
  teamName: string;
  managerName: string | null;
  imgUrl: string | null;
  formation: string;
  /** Mean overall of the XI, one decimal. */
  overall: number;
  mine: boolean;
  lineup: {
    slotId: string;
    position: string;
    x: number | null;
    y: number | null;
    name: string;
    shirtNumber: number | null;
    overall: number;
  }[];
};

export type Leaderboard = {
  total: number;
  top: LeaderboardRow[];
  me: { rank: number; overall: number } | null;
};

// ─── AI Campaign ──────────────────────────────────────────────────────────────

export type AiStage = {
  stageNo: number;
  clubName: string;
  enemyStatBonus: number;
  rewardMoney: number;
  rewardExp: number;
  isUnlocked: boolean;
  isCleared: boolean;
};

export type CampaignMatch = {
  id: number | string;
  campainId: number | string;
  level: number;
  campainLevel?: number;
  competitorId?: number | string;
  matchReward: number | string;
  campain?: {
    id: number | string;
    level: number;
  };
  competitor?: {
    id: number | string;
    name: string;
    imgUrl?: string;
    type?: number | string;
  };
  match?: {
    id: number | string;
    status: string;
    homeTeamId?: number | string;
    awayTeamId?: number | string;
    homeScore?: number | null;
    awayScore?: number | null;
  } | null;
};

export type PlayerMoveIntent =
  | 'anchor'
  | 'run'
  | 'press'
  | 'support'
  | 'pass_support'
  | 'attack_space'
  | 'chase'
  | 'cover'
  | 'cover_space'
  | 'mark'
  | 'track'
  | 'overlap'
  | 'underlap'
  | 'cut_inside'
  | 'hold_width'
  | 'hold_depth'
  | 'hold_line'
  | 'idle'
  | 'kickoff'
  | 'recover';

export type PlayerMotion = {
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  intent: PlayerMoveIntent;
  directionX?: number;
  directionY?: number;
  targetX?: number;
  targetY?: number;
};

export type PlayerAIState =
  | 'IDLE'
  | 'HOLD_POSITION'
  | 'MOVE_TO_SPACE'
  | 'PRESS_BALL'
  | 'SUPPORT_ATTACK'
  | 'MARK_OPPONENT'
  | 'RECEIVE_PASS'
  | 'DRIBBLE'
  | 'PASS_SUPPORT'
  | 'ATTACK_SPACE'
  | 'OVERLAP'
  | 'UNDERLAP'
  | 'CUT_INSIDE'
  | 'HOLD_WIDTH'
  | 'HOLD_DEPTH'
  | 'COVER_SPACE'
  | 'MARK_MAN'
  | 'TRACK_RUNNER'
  | 'RECOVER_SHAPE'
  | 'HOLD_LINE'
  | 'RECOVER_DEFENSE'
  | 'BLOCK_LANE'
  | 'INTERCEPT'
  | 'RETREAT'
  | 'STAY_ONSIDE'
  | 'CHECK_BACK_ONSIDE'
  | 'CURVED_RUN'
  | 'DELAY_RUN'
  | 'ATTACK_SPACE_BEHIND'
  | 'RUN_ON_SHOULDER'
  | 'DIAGONAL_RUN'
  | 'THIRD_MAN_RUN'
  | 'BACK_POST_RUN'
  | 'DROP_SHORT'
  | 'KEEPER_DIVE'
  | 'KEEPER_CATCH'
  | 'KEEPER_HOLD'
  | 'TACKLE_APPROACH'
  | 'TACKLE_COMMIT'
  | 'TACKLE_RECOVERY';

export type PlayerTackleState = {
  phase: 'idle' | 'approach' | 'commit' | 'recovery';
  style: 'standing' | 'sliding' | null;
  targetPlayerId: number | null;
  phaseStartedTick: number;
  recoveryUntilTick: number;
  cooldownUntilTick: number;
  approachTarget: { x: number; y: number } | null;
  lastOutcome: 'won' | 'loose_ball' | 'foul' | 'beaten' | null;
};

export type OffsideDebug = {
  isOffsidePosition: boolean;
  offsideLineY: number;
  safeLineY: number;
  distanceToOffsideLine: number;
  runTimingState: PlayerAIState;
  isRequestingThroughBall: boolean;
  isCheckingBack: boolean;
  isLegalReceiver: boolean;
  status?: OffsidePositionStatus;
  predictedStatus?: OffsidePositionStatus;
  predictedRunnerPosition?: PitchPoint;
  predictedOffsideLineY?: number;
  runTarget?: PitchPoint;
  runPath?: PitchPoint[];
  timingState?: RunTimingState;
  runSignals?: RunTimingSignal[];
};

export type PitchPoint = { x: number; y: number };
export type OffsidePositionStatus = 'onside' | 'near_line' | 'offside';
export type RunTimingState =
  | 'HoldPosition'
  | 'OfferSupport'
  | 'PrepareRun'
  | 'TriggerRun'
  | 'CurveRun'
  | 'CheckBack'
  | 'ReceivePass'
  | 'AbortRun';
export type TimedRunType =
  | 'BehindLine'
  | 'Diagonal'
  | 'HalfSpace'
  | 'Wide'
  | 'CrossFace'
  | 'DropShort'
  | 'ThirdMan'
  | 'Support';
export type RunTimingSignal = 'RequestRun' | 'HoldRun' | 'TriggerRun' | 'DelayPass';
export type AttackingRunDecision = {
  playerId: number | string;
  state: RunTimingState;
  runType: TimedRunType;
  lane: 'left_wide' | 'left_half' | 'central' | 'right_half' | 'right_wide';
  target: PitchPoint;
  path: PitchPoint[];
  currentStatus: OffsidePositionStatus;
  predictedStatus: OffsidePositionStatus;
  currentPosition: PitchPoint;
  predictedRunnerPosition: PitchPoint;
  currentOffsideLine: number;
  predictedOffsideLine: number;
  safeLineY: number;
  passReleaseTime: number;
  estimatedBallArrivalTime: number;
  predictedOffsideRisk: number;
  timingQuality: number;
  passLaneQuality: number;
  carrierCanRelease: boolean;
  signals: RunTimingSignal[];
  utility: number;
  reason: string;
  rejectedPassReason: string | null;
  scores: Array<{ state: RunTimingState; runType: TimedRunType; score: number }>;
};

export type AttackingRunTimingEvaluation = {
  side: 'home' | 'away';
  currentLine: { effectiveLineY: number; safeLineY: number };
  predictedLine: { effectiveLineY: number; safeLineY: number };
  passReleaseTime: number;
  defenseDepth: 'high' | 'balanced' | 'deep';
  offsideTrapActive: boolean;
  decisions: AttackingRunDecision[];
  rejectedPasses: Array<{
    playerId: number | string;
    reason: string;
    currentStatus: OffsidePositionStatus;
    predictedStatus: OffsidePositionStatus;
    predictedPosition: PitchPoint;
    predictedLineY: number;
    passReleaseTime: number;
  }>;
};

export type AttackingPassStyle =
  | 'short'
  | 'long'
  | 'through'
  | 'one_touch'
  | 'one_two'
  | 'cross'
  | 'switch'
  | 'cut_back'
  | 'back';

export type AttackingShotStyle =
  | 'normal'
  | 'long_range'
  | 'first_time'
  | 'placed'
  | 'power'
  | 'header';

export type AttackingActionKind = 'hold' | 'wait' | 'carry_ball' | 'dribble' | 'pass' | 'shoot';

export type AttackingActionMemory = {
  currentAction: AttackingActionKind | null;
  actionStartedTick: number;
  lastEvaluationTick: number;
  lastEvaluationPosition: { x: number; y: number };
  minimumCommitUntilTick: number;
  dribbleCooldownUntilTick: number;
  decisionCooldownUntilTick?: number;
};

export type AttackingSupportRole =
  | 'BallSupport'
  | 'ForwardOption'
  | 'WidthProvider'
  | 'DepthSupport'
  | 'Runner'
  | 'RestDefense'
  | 'BoxOccupier';

export type AttackingLateralZone =
  | 'left_wing'
  | 'left_half_space'
  | 'center'
  | 'right_half_space'
  | 'right_wing';

export type AttackingVerticalZone = 'defensive_third' | 'middle_third' | 'final_third';

export type AttackingTargetZone = {
  lane: AttackingLateralZone;
  third: AttackingVerticalZone;
  key: string;
};

export type AttackingStructureAssignment = {
  playerId: number | string;
  supportRole: AttackingSupportRole;
  target: { x: number; y: number };
  targetZone: AttackingTargetZone;
  occupiedZoneCount: number;
  nearestTeammateDistance: number;
  formationInfluence: number;
  ballShiftInfluence: number;
  reason: string;
};

export type AttackingStructureEvaluation = {
  side: 'home' | 'away';
  assignments: AttackingStructureAssignment[];
  zoneOccupancy: Record<string, number>;
  warnings: string[];
  shape: {
    ballSupportCount: number;
    forwardOptionCount: number;
    leftWidthCount: number;
    rightWidthCount: number;
    depthThreatCount: number;
    restDefenseCount: number;
  };
};

export type AttackingIntent = {
  playerId: number | string;
  runType:
    | 'RECEIVE'
    | 'ONE_TWO_RETURN'
    | 'THIRD_MAN_RUN'
    | 'OVERLAP'
    | 'UNDERLAP'
    | 'BOX_RUN'
    | 'STRETCH'
    | 'SUPPORT'
    | 'HOLD_POSITION';
  communication: 'request_ball' | 'announce_run' | 'offer_support' | 'hold_position';
  target: { x: number; y: number };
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
};

export type DefensiveState =
  | 'HoldShape'
  | 'TrackRunner'
  | 'MarkOpponent'
  | 'PressBall'
  | 'Cover'
  | 'BlockLane'
  | 'Tackle'
  | 'Intercept'
  | 'Retreat';

export type DefensiveAssignment = {
  defenderId: number | string;
  state: DefensiveState;
  target: { x: number; y: number };
  opponentId: number | string | null;
  utility: number;
  confidence: number;
  reason: string;
  scores: Array<{ state: DefensiveState; score: number }>;
};

export type MatchPitchPlayer = {
  id: string;
  name: string;
  avatarUrl?: string | null;
  position: string;
  /** logic.md 7.9 RV4: the slot he stands in as the engine names it (GK, LCM); `position` is the one shown. */
  role?: string;
  jerseyNumber?: number | string;
  teamSide?: 'home' | 'away';
  skills?: number[];
  skillCharges?: Array<{ skill: number; charge: number }>;
  /** Current match stamina, 0-100 (the engine drains it from the player's stamina stat). */
  stamina?: number | null;
  x: number;
  y: number;
  homeX?: number;
  homeY?: number;
  vx?: number;
  vy?: number;
  targetX?: number;
  targetY?: number;
  aiState?: PlayerAIState;
  hasBall: boolean;
  card?: 'yellow' | 'red' | null;
  tackleState?: PlayerTackleState;
  activeSkill?: number | null;
  offside?: OffsideDebug;
  attackingIntent?: AttackingIntent | null;
  runTiming?: AttackingRunDecision | null;
  defensiveAssignment?: DefensiveAssignment | null;
  move?: PlayerMotion;
  /** logic.md 25.37 LB6: presentation only: when his save dive starts (ms into the frame). */
  diveDelayMs?: number;
  /**
   * logic.md 25.40 GK7: presentation only: the side a keeper is drawn to move to
   * in this frame, -1 (left) or 1 (right); his dive leans this way. Absent when
   * he is not seen to move sideways.
   */
  diveLean?: number;
  /** logic.md 25.57: presentation only: how far up his jump for a lofted ball he is, 0 (on the grass) to 1. */
  jump?: number;
  /** logic.md 21.4 TD13: presentation only: how deep he bends before that jump, 0 to 1. */
  crouch?: number;
  /** logic.md 21.4 TD11, TD12: presentation only: what gives away the ball he is about to play. */
  cue?: PlayerCue | null;
};

/** logic.md 21.4: the leg swung back before a driven shot, or the look up before a long pass. */
export type PlayerCue = {
  kind: 'swing' | 'look';
  /** 0 at the start of the frame, 1 when the ball is struck, 2 when the cue is gone. */
  phase: number;
  /** The way the ball goes: a unit vector in metre space, engine coordinates. */
  x: number;
  y: number;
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
  playerId: number | string;
  name: string;
  side: 'home' | 'away';
  goals: number;
  minutes: number[];
  /** The same minutes as they are shown: "34", "90+2". */
  minuteLabels?: string[];
};

export type MatchSummary = {
  home: MatchTeamSummary;
  away: MatchTeamSummary;
  scorers: MatchGoalScorer[];
};

/** logic.md 25.40 GK2: how high a shot is when it reaches the goal. */
export type MatchShotHeight = 'low' | 'mid' | 'high' | 'over' | 'chip';

/**
 * logic.md 25.40 GK6 / GK7: how a goal beat the keeper. `high`: into the top
 * corner; `chip`: over his head; `wide`: beyond his reach along the ground;
 * `power`: a low or mid shot that rises past his hands; `wrong_way`: he dived
 * to the other side.
 */
export type MatchGoalReason = 'high' | 'chip' | 'wide' | 'power' | 'wrong_way';

/**
 * logic.md 7.9 TH6: a player on the bench as the server sends him: who he is,
 * where he plays, his overall and his full stamina. Nothing else of his card.
 */
export type MatchBenchPlayer = {
  /** The id the match knows him by (userPlayerId), as the frames write it. */
  id: string;
  playerId: number | null;
  name: string;
  shortName: string;
  slug: string | null;
  /** The position his card plays best. */
  position: string;
  positions: Array<{ position: string; effect: number }>;
  /** null when the server sent none. */
  ovr: number | null;
  /** His full stamina: what he comes on with (KH4). */
  stamina: number | null;
};

/** logic.md 7.9 NR: a player who was substituted off. */
export type MatchDepartedPlayer = {
  id: string;
  name: string;
  shortName: string;
  /** The slot he left. */
  role: string;
  card: 'yellow' | 'red' | null;
  stamina: number | null;
  frameId: number;
  offSecond: number;
};

/** logic.md 7.9 TH2: one substitution, with the frame that applied it. */
export type MatchSubstitutionRecord = {
  frameId: number;
  minute: number;
  second: number;
  offId: string;
  onId: string;
  /** Sent off later he is in neither list; the server names him here. */
  onName?: string;
  /** The slot the player coming on took. */
  role: string;
  /** Which stoppage of the side it used; null = half-time. */
  window: number | null;
  by: 'coach' | 'assistant' | 'ai' | 'keeper';
  /** TH4: where the player going off walks from and to. */
  exit: { fromX: number; fromY: number; toX: number; toY: number };
  /** TH3: where the player coming on starts. */
  entry: { x: number; y: number };
};

export type MatchSubstitutionSide = {
  /** The assistant (or the AI coach) makes this side's substitutions. */
  auto: boolean;
  assistant?: boolean;
  subsUsed: number;
  subsAllowed: number;
  subWindowsUsed: number;
  subWindowsAllowed: number;
  lastWindowFrameId: number | null;
  /** Still on the bench. */
  bench: MatchBenchPlayer[];
  off: MatchDepartedPlayer[];
  made: MatchSubstitutionRecord[];
};

/** logic.md 7.9 TH1: in every frame of a match that has a bench. */
export type MatchSubstitutions = { home: MatchSubstitutionSide; away: MatchSubstitutionSide };

/** logic.md 7.9 TH7: a substitution of the caller's side that waits for a stoppage. */
export type PendingSubstitution = {
  commandId: string;
  offUserPlayerId: number;
  onUserPlayerId: number;
};

/**
 * logic.md 25.52 LT4–LT6: `play_on` no whistle, the fouled side goes on;
 * `called_back` nothing came of it, the foul is given after all; `late_card`
 * the card of a foul that was played on, shown now that the ball is dead.
 */
export type MatchAdvantageNotice = {
  kind: 'play_on' | 'called_back' | 'late_card';
  offenderPlayerId: string;
  fouledPlayerId: string;
  card: 'yellow' | 'red' | null;
};

export type MatchSnapshot = {
  simulationRunId?: string;
  frameId?: number;
  tick?: number;
  durationMs?: number;
  matchStep?:
    | 'first_half_start'
    | 'play'
    | 'goal_celebration'
    | 'half_time'
    | 'second_half_start'
    | 'full_time';
  minute: number;
  second?: number;
  displaySecond?: number;
  clockLabel: string;
  phase?: string;
  /** logic.md 25.43: added time of the half; `minutes` is null until the board is shown at 45:00 / 90:00. */
  addedTime?: { half: 1 | 2; minutes: number | null };
  homeScore: number;
  awayScore: number;
  possession: 'home' | 'away';
  ball: {
    x: number;
    y: number;
    fromX?: number;
    fromY?: number;
    ownerPlayerId: string | null;
    speed?: number;
    ownerSide?: 'home' | 'away' | null;
    trajectory?: Array<{ x: number; y: number }>;
    skillTrajectory?: number | null;
  };
  highlight: {
    event: number | null;
    label: string;
    teamSide?: 'home' | 'away' | null;
    actorPlayerId?: string | null;
    secondaryPlayerId?: string | null;
    skill?: number | null;
    /** Case id of logic.md section 25 (S17, P4, B9…); unset for the plain outcome. */
    outcome?: string | null;
    /** Pass style of a PASS event (short, through, long, lob, cross, switch…). */
    passStyle?: string | null;
    kickoffWhistle?: boolean;
    /** Last part of a set-up frame (ms) in which everybody stands still before the whistle. */
    restartHoldMs?: number | null;
    /** logic.md 25.9 T12: the taker's run-up at the start of a set kick (ms). */
    runUpMs?: number | null;
    /** logic.md 21.4 TD14: how a shot was struck; only on the shot's own frame. */
    shotStyle?: AttackingShotStyle | null;
    /** logic.md 25.40 GK2: how high a shot goes in (unset: drawn as before). */
    shotHeight?: MatchShotHeight | null;
    /**
     * logic.md 25.39 OF3: in an offside frame, when the offside player touches
     * the ball (ms into the frame). The whistle and the banner wait for it.
     * logic.md 25.55: in a foul frame, just after the two have met.
     */
    whistleAtMs?: number | null;
    /** logic.md 25.55: when the offender reaches the man he fouls (ms into the frame). */
    contactAtMs?: number | null;
    /** logic.md 25.55: how he went in; unset for a foul in the air or in a 50/50. */
    tackleStyle?: 'standing' | 'sliding' | null;
    /** logic.md 25.40 GK6: why a goal went in (unset: the engine gave no reason). */
    goalReason?: MatchGoalReason | null;
    /**
     * logic.md 25.51 CB6: `actorPlayerId` meets the ball here, `atMs` into the
     * frame; the ball goes to this point first and only then where it ends.
     */
    contact?: { x: number; y: number; atMs: number } | null;
    /**
     * logic.md 25.57: a lofted ball met in the air: who jumps for it at the end
     * of this frame (empty: one man takes it down) and how high it is then (m).
     */
    aerial?: { playerIds: string[]; height: number } | null;
    /** logic.md 25.52: what the referee shows in this frame about a foul that was played on. */
    advantage?: MatchAdvantageNotice | null;
  };
  homePlayers: MatchPitchPlayer[];
  awayPlayers: MatchPitchPlayer[];
  /** logic.md 7.9 TH1: benches, counts and the substitutions made; absent in a match without a bench. */
  substitutions?: MatchSubstitutions | null;
  tactical?: {
    phase:
      | 'IN_POSSESSION_BUILDUP'
      | 'IN_POSSESSION_ATTACK'
      | 'DEFENSIVE_PRESS'
      | 'DEFENSIVE_BLOCK'
      | 'TRANSITION_LOST_BALL'
      | 'TRANSITION_WON_BALL';
    possessionTicks: number;
    attackingDecision?: {
      actorPlayerId: number | string;
      kind: AttackingActionKind;
      passStyle?: AttackingPassStyle;
      shotStyle?: AttackingShotStyle;
      receiverId?: number | string;
      utility: number;
      executionError: number;
      actionMemory: AttackingActionMemory;
      scores: {
        carryBall: number | null;
        dribble: number | null;
        pass: number | null;
        shoot: number | null;
        hold: number | null;
        selected: AttackingActionKind;
        passRequiredAdvantage: number;
        currentAction: AttackingActionKind | null;
        pressure: number;
        selectedReceiverId: number | string | null;
        rejectedPasses: Array<{
          id: string;
          receiverId: number | string | null;
          reason: string;
        }>;
        rejectedShots: Array<{ id: string; reason: string }>;
      };
      runTiming: AttackingRunTimingEvaluation;
      attackingStructure: AttackingStructureEvaluation;
      debugLog: string[];
    };
    defensiveDecision?: {
      side: 'home' | 'away';
      phase: 'settled' | 'counter_press' | 'retreat';
      primaryPresserId: number | string | null;
      secondaryPresserIds: Array<number | string>;
      coverPlayerId: number | string | null;
      pressTriggers: Array<
        | 'turnover'
        | 'poor_touch'
        | 'back_to_goal'
        | 'touchline_trap'
        | 'isolated_carrier'
        | 'risky_pass'
      >;
      threats: Array<{
        attackerId: number | string;
        position: { x: number; y: number };
        predictedPosition: { x: number; y: number };
        score: number;
        goalProximity: number;
        centrality: number;
        openSpace: number;
        receiveThreat: number;
        runThreat: number;
        isCarrier: boolean;
      }>;
      assignments: DefensiveAssignment[];
    };
  };
  matchStats?: MatchSummary;
  restart?: {
    kind: 'direct_free_kick' | 'indirect_free_kick';
    source: 'foul' | 'offside';
    spot: { x: number; y: number };
    takerPlayerId: number | string;
    wallPlayerIds: Array<number | string>;
    distanceToGoal: number;
    quick: boolean;
  } | null;
};

export type MatchEventRecord = {
  id?: number | string;
  minute: number;
  event: number;
  teamId?: number | string | null;
  actorPlayerId?: number | string | null;
  secondaryPlayerId?: number | string | null;
  payload?: Record<string, unknown> | null;
};

export type MatchPlayerStats = {
  id?: number | string;
  playerId: number | string;
  goals: number;
  assists: number;
  rating: number;
  shots: number;
  passes: number;
  tackles: number;
};

export type MatchState = {
  id: number | string;
  simulationRunId?: string;
  status: string;
  homeTeamId?: number | string;
  awayTeamId?: number | string;
  homeTeam?: {
    id: number | string;
    teamName: string;
    imgUrl?: string | null;
  } | null;
  awayTeam?: {
    id: number | string;
    teamName: string;
    imgUrl?: string | null;
  } | null;
  homeScore: number;
  awayScore: number;
  currentMinute: number;
  clockSeconds: number;
  latestSnapshot?: MatchSnapshot | null;
  homeLineup?: Array<Record<string, unknown>> | null;
  awayLineup?: Array<Record<string, unknown>> | null;
  /**
   * logic.md 7.8 IA: the player instructions of the caller's own side in this
   * match, by userPlayerId; a man order carries the opponent it was turned into.
   */
  instructions?: Record<string, ResolvedPlayerInstructions> | null;
  /** logic.md 7.9 TH7: the same state as in the frames, as the server sends it (read with normalizeSubstitutions). */
  substitutions?: unknown;
  /** logic.md 7.9 TH7: the substitutions of the caller's own side that still wait for a stoppage. */
  pendingSubstitutions?: PendingSubstitution[] | null;
  /** logic.md 7.10 YD5: what the caller knows as the coach of his side (read with normalizeCoachReport); null for anyone else. */
  coach?: unknown;
  matchPlayerStats?: MatchPlayerStats[];
  campainMatch?: {
    id: number | string;
    level: number;
    matchReward: number | string;
    /** logic.md 1.7 / 1.8: "tour:vietnam:3", "story:chuong-1/man-2". */
    stageKey?: string | null;
    campain?: {
      id: number | string;
      level: number;
      teamId?: number | string;
      mode?: GameMode;
    };
  };
  /** logic.md 1.11: where a league match belongs; null for every other mode. */
  league?: LeagueMatchContext | null;
  /** logic.md 21.4 TD3, TD5: how fast the match is played now, and whether the caller may change it. */
  playback?: { speed: number; canChange: boolean } | null;
};

export type MatchStartResponse = {
  matchId: string;
  status?: string;
  latestSnapshot?: MatchSnapshot | null;
  homeLineup?: Array<Record<string, unknown>> | null;
  awayLineup?: Array<Record<string, unknown>> | null;
};

export type CampaignCompletion = {
  stageCleared: boolean;
  completedLevel: number;
  unlockedLevel: number | null;
  nextStageUnlocked: boolean;
  campaignCompleted: boolean;
  rewardGranted: number;
  /** logic.md 1.7 / 1.8 */
  mode?: GameMode;
  stageKey?: string | null;
  objectiveChecks?: StoryObjectiveCheck[] | null;
  stageTitle?: string | null;
  storyText?: string | null;
  /** 1.8 S11: the "Thắng" / "Thua" text as dialogue steps. */
  storySteps?: StoryStep[] | null;
  bonusGranted?: number;
  itemGranted?: string | null;
  /** 1.8 S13: the special player who joined the club on this first clear. */
  playerGranted?: StoryPlayerGrant | null;
};

/** logic.md 1.8 S13: a special player given by a story stage. */
export type StoryPlayerGrant = {
  userPlayerId: number;
  playerId: number;
  name: string;
  position: string | null;
  skills: number[];
  skillSlugs: string[];
  /** logic.md 5.10: his player style. */
  playStyle?: string | null;
  playStyleName?: string | null;
  /** Already owned a version of him: the new copy waits outside the squad (6.5). */
  duplicate: boolean;
};

// ─── Game modes: tour (logic.md 1.7) and story (1.8) ─────────────────────────

export type GameMode = 'normal' | 'tour' | 'story';

export type StageStatus = 'locked' | 'open' | 'retry' | 'cleared';

export type StageMatchView = {
  id: number;
  status: string;
  homeScore: number | null;
  awayScore: number | null;
} | null;

export type TourTeamView = {
  campaignMatchId: number | null;
  stageKey: string;
  index: number;
  name: string;
  strength: number;
  isBoss: boolean;
  reward: number;
  status: StageStatus;
  match: StageMatchView;
};

export type TourCountryView = {
  countryId: number | null;
  slug: string;
  name: string;
  imgUrl: string | null;
  index: number;
  teamCount: number;
  unlocked: boolean;
  started: boolean;
  finished: boolean;
  clearedCount: number;
  bonus: number;
  card: string;
  teams: TourTeamView[];
};

export type StoryObjectiveCheck = { code: string; label: string; met: boolean };

export type StoryIssue = {
  level: 'error' | 'warning';
  line: number;
  chapter: string | null;
  stage: string | null;
  message: string;
};

/** logic.md 1.8 S11: one click of the story dialogue. */
/**
 * logic.md 1.8 S11 / S14: one click of the story dialogue. The server adds the
 * portrait of the speaker (in the emotion of the line) and the background of the
 * scene card when story/art has them: paths such as "/story-art/scenes/san-da-bac.svg".
 */
export type StoryStep =
  | { kind: 'scene'; text: string; background?: string | null }
  | { kind: 'line'; speaker: string; text: string; emotion?: string | null; portrait?: string | null }
  | { kind: 'narration'; text: string };

/** logic.md 1.8 S12: an opponent star shown at kickoff. */
export type StoryStarCard = {
  name: string;
  position: string | null;
  rating: number | null;
  skill: number | null;
  skillSlug: string | null;
  intro: string;
  source: 'story' | 'player';
};

/** logic.md 1.8 S13: the reward player shown on a stage. */
export type StoryRewardPlayer = {
  name: string;
  position: string | null;
  rating: number | null;
  skill: number | null;
  skillSlug: string | null;
  /** logic.md 5.10: his player style. */
  playStyle?: string | null;
  playStyleName?: string | null;
  /** False when story.md names a player the game does not have. */
  available: boolean;
};

export type StoryStageView = {
  stageKey: string;
  index: number;
  title: string;
  intro: string;
  winText: string;
  loseText: string;
  /** S11: the texts as dialogue steps ({doi_nha} already filled). */
  introSteps?: StoryStep[];
  winSteps?: StoryStep[];
  loseSteps?: StoryStep[];
  objective: string[];
  /** S18: a stat point must be spent on a player before this stage. */
  requiresUpgrade?: boolean;
  reward: number;
  card: string | null;
  /** S13: the special player of the first clear (stage 10 of each chapter). */
  rewardPlayer?: StoryRewardPlayer | null;
  opponent: {
    name: string;
    strength: number;
    source: 'tour' | 'generated';
    stars: string[];
    starCards?: StoryStarCard[];
  };
  campaignMatchId: number | null;
  status: StageStatus;
  match: StageMatchView;
};

export type StoryChapterView = {
  key: string;
  index: number;
  title: string;
  unlocked: boolean;
  started: boolean;
  finished: boolean;
  clearedCount: number;
  stages: StoryStageView[];
};

export type StoryView = {
  sample: boolean;
  chapters: StoryChapterView[];
  issues: StoryIssue[];
};

/** logic.md 5.8 G8: one stat a player's points may go to (engine stat key). */
export type UpgradeStat = {
  key: string;
  value: number;
  /** Points already in it. */
  added: number;
  /** Points it can still take. */
  room: number;
  /** The overall of his position counts it. */
  main: boolean;
};

/** logic.md 5.8: EXP one player got from a finished match. */
export type PlayerProgressAward = {
  userPlayerId: number;
  teamId: number;
  name: string;
  expGained: number;
  totalExp: number;
  levelBefore: number;
  levelAfter: number;
  /** Points the old automatic growth spread by itself (matches before 2026-12-25), else null. */
  statGains: Record<string, number> | null;
  /** logic.md 5.8 G4: stat points the new levels gave. */
  pointsGained?: number;
};

export type MatchNextTickResponse = {
  snapshot: MatchSnapshot;
  event: MatchEventRecord;
  campaignCompletion?: CampaignCompletion | null;
  playerProgress?: PlayerProgressAward[];
};

// ─── Football league (logic.md 1.11) ─────────────────────────────────────────

/** logic.md 1.11: 6 = the lowest division, 1 = the second highest, 0 = the elite division. */
export type LeagueDivision = 0 | 1 | 2 | 3 | 4 | 5 | 6;
/** `champion`: first in the elite division, which has nothing above it. */
export type LeagueOutcome = 'promoted' | 'relegated' | 'champion' | 'stayed';
export type LeagueResult = 'win' | 'draw' | 'loss';

export type LeagueClub = {
  clubId: number;
  teamId: number;
  name: string;
  imgUrl: string | null;
  isUser: boolean;
  /** Average OVR of the XI, one decimal; null for the user's own club. */
  rating: number | null;
};

export type LeagueTableRow = LeagueClub & {
  rank: number;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goalsFor: number;
  goalsAgainst: number;
  goalDifference: number;
  points: number;
  /** Last five results, oldest first. */
  form: LeagueResult[];
};

export type LeagueGoal = {
  side: 'home' | 'away';
  /** "37" or "90+2". */
  minute: string;
  playerId: number;
  name: string;
  assistId: number | null;
  assistName: string | null;
};

export type LeagueFixture = {
  id: number;
  round: number;
  home: LeagueClub;
  away: LeagueClub;
  homeScore: number | null;
  awayScore: number | null;
  /** `live`: the user's match has been started and is not over. */
  status: 'scheduled' | 'live' | 'finished';
  matchId: number | null;
  /** Only in a round's own list (GET rounds/:round), once it is finished. */
  goals?: LeagueGoal[];
};

export type LeaguePlayerRow = {
  rank: number;
  playerId: number;
  name: string;
  clubId: number;
  clubName: string;
  isUser: boolean;
  goals: number;
  assists: number;
};

export type LeagueSeason = {
  id: number;
  number: number;
  division: LeagueDivision;
  status: 'active' | 'finished';
  /** 38 */
  rounds: number;
  /** The round to play next; stays 38 once the season is over. */
  currentRound: number;
  /** Sorted by rank. */
  table: LeagueTableRow[];
  /** The user's 38 matches in round order. */
  fixtures: LeagueFixture[];
  /** The user's next match; null once the season is over. */
  next: LeagueFixture | null;
  topScorers: LeaguePlayerRow[];
  topAssists: LeaguePlayerRow[];
  finalRank: number | null;
  outcome: LeagueOutcome | null;
};

export type LeagueView = {
  /** The newest season, running or over; null before the first one. */
  season: LeagueSeason | null;
  /** The season that can be entered now; null while one is running. */
  nextSeason: { number: number; division: LeagueDivision } | null;
  /** Finished seasons, newest first. */
  history: { number: number; division: LeagueDivision; rank: number; points: number; outcome: LeagueOutcome }[];
};

export type LeagueRound = { round: number; fixtures: LeagueFixture[] };

/** What a finished league match changed (match:completed `leagueCompletion`, and GET match `league.completion`). */
export type LeagueCompletion = {
  seasonId: number;
  seasonNumber: number;
  division: LeagueDivision;
  round: number;
  rounds: number;
  result: LeagueResult;
  pointsGained: number;
  points: number;
  rank: number;
  /** null after the first round. */
  previousRank: number | null;
  seasonFinished: boolean;
  outcome: LeagueOutcome | null;
  /** The division of the next season, once this one is over. */
  nextDivision: LeagueDivision | null;
};

/** GET /matches/:id → `league`; null for every other mode. */
export type LeagueMatchContext = {
  seasonId: number;
  seasonNumber: number;
  division: LeagueDivision;
  round: number;
  rounds: number;
  fixtureId: number;
  completion: LeagueCompletion | null;
};

// ─── Gacha ────────────────────────────────────────────────────────────────────

export type GachaBanner = {
  id: number;
  bannerCode: string;
  bannerName: string;
  bannerImageUrl: string;
  playerId: number;
  expiredAt?: string;
  status: number;
  statusLabel: string;
  createdAt: string;
};

export type GachaResult = {
  userId: number;
  rarity: string;
  bannerCode: string;
  season: string;
  isSpecial: boolean;
  isPityTriggered: boolean;
  totalRolls: number;
  rollsSinceLastSpecial: number;
  nextRollGuaranteedHint: boolean;
  // Player obtained from this roll
  playerId: number;
  playerName: string;
  playerImageUrl: string;
  /** logic.md 5.10: the pulled card's player style. */
  playStyle?: string | null;
  playStyleName?: string | null;
  costDeducted: number;
};

// ─── Shop (logic.md 5.9) ──────────────────────────────────────────────────────

export type ShopItemType = 'training_card';

export type ShopItem = {
  code: string;
  type: ShopItemType;
  name: string;
  description: string;
  /** Price in team budget. */
  price: number;
  /** training_card: EXP it gives one player. */
  exp: number;
  sortOrder: number;
  /** How many the user owns. */
  owned: number;
};

export type ShopState = {
  budget: number;
  items: ShopItem[];
};

export type ShopPurchaseResult = {
  purchaseId: number;
  itemCode: string;
  quantity: number;
  totalPrice: number;
  owned: number;
  budget: number;
  /** The same request was already handled; nothing was charged again. */
  repeated: boolean;
};

export type ItemUseResult = {
  useId: number;
  itemCode: string;
  userPlayerId: number;
  expGained: number;
  /** EXP lost past the max level. */
  expWasted: number;
  totalExp: number;
  levelBefore: number;
  levelAfter: number;
  /** logic.md 5.8 G4: stat points the new levels gave. */
  pointsGained: number;
  remaining: number;
  level: number;
  maxLevel: number;
  currentExp: number;
  expToNextLevel: number;
  repeated: boolean;
};

// ─── Kits and shirt numbers (logic.md 6.6) ───────────────────────────────────

export type KitPattern = 'solid' | 'stripes' | 'hoops' | 'halves' | 'sash';

/** One shirt. Colours are "#RRGGBB"; `secondary` is the colour of the pattern. */
export type KitDesign = {
  pattern: KitPattern;
  primary: string;
  secondary: string;
  number: string;
};

export type TeamKits = { home: KitDesign; away: KitDesign };

/** GET / PUT /teams/:teamId/kit. */
export type TeamKitResponse = {
  teamId: number;
  kits: TeamKits;
  /** The goalkeeper shirt that goes with these kits; worked out, never saved. */
  goalkeeper: KitDesign;
  /** What "back to the default kit" gives. */
  defaults: TeamKits;
  isDefault: boolean;
};

/** What one side wears in one match: `third` when both its kits clash with the hosts. */
export type MatchSideKit = {
  variant: 'home' | 'away' | 'third';
  shirt: KitDesign;
  goalkeeper: KitDesign;
};

export type MatchKits = { home: MatchSideKit; away: MatchSideKit };

/** GET /teams/matches/:matchId/appearance: asked once per match, mapped by player id. */
export type MatchAppearance = {
  matchId: number;
  kit: MatchKits;
  shirtNumbers: { home: Record<string, number>; away: Record<string, number> };
};

/** PATCH /players/:userPlayerId/shirt-number. */
export type ShirtNumberChange = {
  userPlayerId: number;
  shirtNumber: number | null;
  /** The player who held the number and got the other one; null when the number was free. */
  swappedWith: { userPlayerId: number; name: string; shirtNumber: number | null } | null;
};
