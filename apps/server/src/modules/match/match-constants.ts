/**
 * Match clock, pitch and frame-duration constants.
 * Split out of match-simulation.util.ts (plan.md Phase 4.2); that file re-exports the public names.
 */
import {
  MOVEMENT,
  SIM_TICK_MS,
  SIM_TICK_SECONDS,
  SIM_TICKS_PER_SECOND,
} from "./match-movement.util";
import { MATCH_ACTIVE_DURATION_MS } from "./match-flow.util";

export const MATCH_REAL_DURATION_MS = MATCH_ACTIVE_DURATION_MS;
export const MATCH_CLOCK_SECONDS = MATCH_REAL_DURATION_MS / 1000;
export const MATCH_TICK_MS = SIM_TICK_MS;
export const TICKS_PER_SECOND = SIM_TICKS_PER_SECOND;
export const DEBUG_TICK_STEP = 1;
export const FRAME_DURATION_MS = MATCH_TICK_MS;
export const AUTO_TICK_INTERVAL_MS = MATCH_TICK_MS;
export const PITCH_LENGTH_METERS = 105;
export const PITCH_WIDTH_METERS = 68;
export const PITCH_COORDINATE_MAX = 100;
export const SKILL_FRAME_DURATION_MS = 650;
export const SKILL_SHOT_FRAME_DURATION_MS = 720;
export const SKILL_PASS_FRAME_DURATION_MS = 650;
export const SKILL_DRIBBLE_FRAME_DURATION_MS = 620;
export const LIGHTNING_DRIBBLE_FRAME_DURATION_MS = 520;
export const SKILL_TACKLE_FRAME_DURATION_MS = 720;
export const PASS_FRAME_DURATION_MS = 560;
export const SHOT_FRAME_DURATION_MS = 650;
export const TACKLE_FRAME_DURATION_MS = 680;
export const DEAD_BALL_FRAME_DURATION_MS = 450;
export const KEEPER_HOLD_FRAME_DURATION_MS = 1_500;
/** Opponents leave this much room (units) in front of a keeper who holds the ball. */
export const KEEPER_HOLD_RETREAT_DEPTH = 24;
export const CORNER_FINISH_FRAME_DURATION_MS = 460;
export const PENALTY_KICK_FRAME_DURATION_MS = 520;
// Only free kicks deep in the team's own half are taken quickly by the
// nearest player; closer to goal a set-piece specialist takes them (Phase 7).
export const QUICK_FREE_KICK_MIN_GOAL_DISTANCE_METERS = 55;
export const QUICK_FREE_KICK_MAX_TAKER_DISTANCE_METERS = 12;
export const HALF_TIME_WHISTLE_DURATION_MS = 600;
export const HALF_TIME_TUNNEL_DURATION_MS = 1_200;
export const SECOND_HALF_KICKOFF_DURATION_MS = 1_400;
export const GOAL_CELEBRATION_DURATION_MS = 3_000;
export const KICKOFF_WHISTLE_DURATION_MS = 1_000;
export const POST_CHALLENGE_CONTROL_MS = 1_600;
export const SHOT_CADENCE_TICKS = Math.max(1, Math.round(0.8 * TICKS_PER_SECOND));
export const TRANSITION_PHASE_TICKS = Math.max(4, Math.round(2.2 * TICKS_PER_SECOND));
export const PASS_SPEED_UNITS_PER_TICK = MOVEMENT.passSpeed * SIM_TICK_SECONDS * 0.78;
export const SHOT_SPEED_UNITS_PER_TICK = MOVEMENT.shotSpeed * SIM_TICK_SECONDS * 1.18;
export const PLAYER_MOVEMENT_TEMPO_MULTIPLIER = 1.3;
export const LOOSE_BALL_CHASE_MULTIPLIER = 1.5;
/** N20: a midfielder sprinting up to a forward who has nobody to play to. */
export const URGENT_SUPPORT_MULTIPLIER = 1.25;
export const PASS_RECEIVE_WINDOW_SECONDS = PASS_FRAME_DURATION_MS / 1000;
export const FRAMES_PER_ACTION = 7;
/**
 * logic.md 25.53 PL1: every foul chance of a duel (tackle, pull, first touch,
 * 50/50, in the air) × this. The one place to make a match have more or fewer
 * fouls; who fouls more, and where, stays with the duel's own formula. Set
 * for 4–6 whistled fouls a match, both sides together. 0.52 before logic.md
 * 25.59: tighter pressing makes for about 1.7 more tackles a match.
 */
export const FOUL_RATE = 0.46;
/**
 * logic.md 25.54 VC4: the side defending a penalty area has the edge in every
 * duel inside it: it faces the ball and its men are in place. Only added to
 * the chance; the two players' stats still decide most of it.
 */
export const OWN_BOX_DUEL_EDGE = Object.freeze({
  /** Added to the chance that a tackle, or a challenge at the first touch, wins the ball. */
  tackle: 0.08,
  firstTouch: 0.08,
  /** Taken off the attacker's chance to win the ball in the air. */
  aerial: 0.06,
  /** A race to a loose ball: the defender is this much earlier (seconds). */
  raceSeconds: 0.04,
});
