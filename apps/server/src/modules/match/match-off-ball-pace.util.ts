import { getSprintMetersPerSecond } from "./match-ball-flight.util";
import { pitchDistanceMeters } from "./match-geometry.util";
import { type PitchPoint } from "./match-pitch.util";

/**
 * logic.md 25.60 NP1–NP3: how fast a man without the ball may run, in metres
 * per second of the frame as it is shown.
 *
 * Measured before (24 matches): while a lofted through ball was in the air 32 %
 * of the outfield players ran at 5.5 m/s or more (14 % over a match), in 27 %
 * of those frames five or more of one side together, the fastest at 11 m/s.
 * Players move for 72 % of an ordinary frame but for all of a lofted one, so
 * the same jog was seen half as fast again there, up to 6 m/s along the pitch.
 */
export const OFF_BALL_PACE_BALANCE = Object.freeze({
  /** NP2: the most without a reason to run (m/s). */
  jogMps: 4.8,
  /** NP2: a run, as a share of his own sprint (getSprintMetersPerSecond). */
  runShare: 0.84,
  /** NP1: a race for the ball, as a share of the same sprint. */
  raceShare: 1,
  /** NP3: men of a side who go to where a lofted ball drops, with those who must. */
  dropRunners: 2,
  /** NP3: nobody further from the drop than this goes of his own accord (m). */
  dropReachMeters: 22,
});

export function getOffBallPaceLimit(input: {
  speed: number;
  /** He races for the ball, or runs onto a pass. */
  races: boolean;
  /** He has a reason to run (logic.md 25.36 MS1). */
  runs: boolean;
}): number {
  const balance = OFF_BALL_PACE_BALANCE;
  const sprint = getSprintMetersPerSecond(input.speed);
  if (input.races) return sprint * balance.raceShare;
  return input.runs ? sprint * balance.runShare : balance.jogMps;
}

/**
 * NP3: the men of one side who run while a lofted ball is in the air: those
 * the play already names (the receiver, the racers, the presser) and the
 * nearest ones, up to `dropRunners` together.
 */
export function findDropRunners(input: {
  drop: PitchPoint;
  players: ReadonlyArray<{ id: number; position: PitchPoint }>;
  committedIds: ReadonlyArray<number | null | undefined>;
}): Set<number> {
  const balance = OFF_BALL_PACE_BALANCE;
  const runners = new Set<number>();
  for (const player of input.players) {
    if (input.committedIds.includes(player.id)) runners.add(player.id);
  }
  const nearest = input.players
    .map((player) => ({ id: player.id, meters: pitchDistanceMeters(player.position, input.drop) }))
    .filter((item) => item.meters <= balance.dropReachMeters)
    .sort((left, right) => left.meters - right.meters || left.id - right.id);
  for (const item of nearest) {
    if (runners.size >= balance.dropRunners) break;
    runners.add(item.id);
  }
  return runners;
}
