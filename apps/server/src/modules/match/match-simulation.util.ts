/**
 * Public entry of the match engine (plan.md Phase 4.2).
 * The engine lives in the match-*.ts modules next to this file; this barrel re-exports
 * every name match-simulation.util.ts exported before the split, so importers stay unchanged.
 */
import { KEEPER_CLAIM_BALANCE, KEEPER_SWEEP_BALANCE } from "./match-keeper-claim.util";

export type {
  PlayerMoveIntent,
  PlayerMotion,
  PlayerFeet,
  SimulationRosterPlayer,
  SimulationTeamInput,
  MatchRenderPlayer,
  MatchTeamSummary,
  MatchGoalScorer,
  MatchSummary,
  MatchSnapshot,
  SimulationEventDraft,
  MatchNextTickResult,
  MatchKickoffLineups,
  SprintBurst,
} from "./match-types";
export {
  MATCH_REAL_DURATION_MS,
  MATCH_CLOCK_SECONDS,
  MATCH_TICK_MS,
  TICKS_PER_SECOND,
  DEBUG_TICK_STEP,
  FRAME_DURATION_MS,
  AUTO_TICK_INTERVAL_MS,
  POST_CHALLENGE_CONTROL_MS,
  FRAMES_PER_ACTION,
} from "./match-constants";
export {
  FORMATION_LAYOUTS,
  prepareMatchKickoffLineups,
  KICKOFF_SHAPE_BALANCE,
  getKickoffShapePosition,
  getSimulationTeamAttackingTactics,
  getSimulationTeamDefensiveTactics,
  applyTeamTacticsToLineup,
} from "./match-lineup.util";
export {
  hasPostChallengeControlProtection,
  shouldFreezeMatchClock,
  END_OF_HALF_BALANCE,
} from "./match-clock.util";
export { resolveMatchPossessionCreditSide } from "./match-stats.util";
export { LOOSE_BALL_BALANCE, shouldAttachBallToOwner } from "./match-ball.util";
export { KEEPER_CATCH_BALANCE } from "./match-keeper.util";
export {
  OFFSIDE_BALANCE,
  ONSIDE_DISCIPLINE_BALANCE,
  getOnsideReadChance,
} from "./match-offside.util";
export { FREE_KICK_BALANCE } from "./match-setpiece-setup.util";
export { SHOT_CONVERSION_BALANCE } from "./match-shot.util";
export { AERIAL_LANDING_BALANCE } from "./match-pass-flight.util";
export { EAGLE_EYE_BALANCE } from "./match-pass.util";
export {
  getHeavyTouchChance,
  RECEIVE_TOUCH_BALANCE,
  resolveReceiveTouch,
  FIRST_TOUCH_BALANCE,
  getFirstTouchPlayChance,
} from "./match-loose-ball.util";
export { TAKE_ON_BALANCE } from "./match-duel.util";
export { SHOT_SKILL_BALANCE } from "./match-shot-action.util";
export { PENALTY_BALANCE } from "./match-setpiece.util";
export { INVOLVED_PACE_BALANCE, getInvolvedPace } from "./match-projection.util";
export { generateNextMatchTick } from "./match-tick";

// logic.md 25.33 WG2: the keeper's numbers live in one place for the engine and the AI.
export { KEEPER_SWEEP_BALANCE };

export { KEEPER_CLAIM_BALANCE };
