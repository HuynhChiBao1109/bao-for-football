/**
 * Breaking down an organised defence (logic.md 26.9, plan.md 9.6).
 *
 * - K8: crosses are aimed at a spot a team-mate can attack while the ball is
 *   in the air, not at where he stands now.
 * - K11: through balls are aimed at the piece of space behind the line that
 *   the runner reaches first.
 *
 * Both use the interception model that later resolves the pass, so the passer
 * sees the real risk.
 */
import {
  estimatePassInterceptionChance,
  type InterceptionDefender,
  type InterceptionPoint,
} from "./match-pass-interception.util";
import { getLoftedFlightSeconds } from "./match-ball-flight.util";

export const CHANCE_CREATION_BALANCE = Object.freeze({
  /** K8: depth from the goal line and offset from the centre, pitch units. */
  crossSpots: [
    { depth: 7, towardBall: 6 },
    { depth: 10.5, towardBall: 0 },
    { depth: 8, towardBall: -8 },
  ],
  loftedBallSpeed: 24,
  groundBallSpeed: 30,
  /** Seconds between the runner reading the pass and the ball leaving the foot. */
  readSeconds: 0.35,
  /** Reach of a jump or a stretch at the end of the run, pitch units. */
  reach: 1.5,
  /** Only players this close to the goal line attack a cross. */
  crossReceiverDepth: 24,
  /** K11: how far beyond the line and how far aside the ball may be played. */
  throughDepths: [4, 7, 10, 13],
  /** A runner still in front of the line can also be led into the space before it. */
  leadDepths: [5, 9],
  throughOffsets: [-9, -4.5, 0, 4.5, 9],
  /** The goalkeeper must be beaten to the ball by this margin, in seconds. */
  keeperMarginSeconds: 0.15,
  minGoalLineDepth: 4,
  /** The ball may wait for the runner this long before it is simply lost. */
  maxBallLeadSeconds: 0.45,
});

function distance(left: InterceptionPoint, right: InterceptionPoint) {
  return Math.hypot(left.x - right.x, left.y - right.y);
}

function clamp(value: number, minimum: number, maximum: number) {
  return Math.min(maximum, Math.max(minimum, value));
}

/** Average speed of a sprint from a jog, pitch units per second, as the engine moves him. */
function sprintSpeed(speed: number, acceleration: number) {
  return 4.8 + (clamp(speed, 0, 100) / 100) * 2.6 + (clamp(acceleration, 0, 100) / 100) * 1.4;
}

/** Rough value of a finish from here: close and central is good. */
function finishValue(target: InterceptionPoint, goal: InterceptionPoint) {
  const depth = Math.abs(target.y - goal.y) * 1.05;
  const lateral = Math.abs(target.x - goal.x) * 0.68;
  const angle = clamp(depth / Math.max(0.5, Math.hypot(depth, lateral)), 0.2, 1);
  return Math.exp(-Math.hypot(depth, lateral) / 9) * angle;
}

export type ChanceRunner = {
  position: InterceptionPoint;
  speed: number;
  acceleration: number;
};

/** K8: the spot this team-mate attacks, or null when he is not near the box. */
export function getCrossTarget(input: {
  ball: InterceptionPoint;
  goal: InterceptionPoint;
  /** +1 when the goal is at y = 96, −1 at y = 4. */
  direction: -1 | 1;
  receiver: ChanceRunner;
  passerAccuracy: number;
  defenders: InterceptionDefender[];
}): InterceptionPoint | null {
  const balance = CHANCE_CREATION_BALANCE;
  const { ball, goal, receiver } = input;
  if (Math.abs(receiver.position.y - goal.y) > balance.crossReceiverDepth) return null;
  const ballSide = ball.x < goal.x ? -1 : 1;
  const speed = sprintSpeed(receiver.speed, receiver.acceleration);
  let best: { target: InterceptionPoint; value: number } | null = null;
  for (const spot of balance.crossSpots) {
    const point = {
      x: goal.x + ballSide * spot.towardBall,
      y: goal.y - input.direction * spot.depth,
    };
    const flight = distance(ball, point) / balance.loftedBallSpeed;
    const range = (flight + balance.readSeconds) * speed * 0.8 + balance.reach;
    const gap = distance(receiver.position, point);
    const share = gap <= range ? 1 : range / gap;
    const target = {
      x: receiver.position.x + (point.x - receiver.position.x) * share,
      y: receiver.position.y + (point.y - receiver.position.y) * share,
    };
    const arrival =
      1 -
      estimatePassInterceptionChance({
        from: ball,
        to: target,
        receiverPosition: receiver.position,
        passStyle: "cross",
        passerAccuracy: input.passerAccuracy,
        defenders: input.defenders,
      });
    const value = (0.15 + arrival) * finishValue(target, goal);
    if (!best || value > best.value) best = { target, value };
  }
  return best?.target ?? null;
}

/** K11: the space behind the line the runner can win, or null when there is none. */
export function getThroughTarget(input: {
  ball: InterceptionPoint;
  goal: InterceptionPoint;
  direction: -1 | 1;
  runner: ChanceRunner;
  /** Offside line at the moment the ball is played. */
  lineY: number;
  passerAccuracy: number;
  defenders: InterceptionDefender[];
  keeper?: InterceptionPoint | null;
  /**
   * logic.md 25.31 TB2: over the top. The ball flies for the BF10 time and is
   * not cut out on the ground; the drop and the duel (25.21) are priced later.
   */
  lofted?: boolean;
}): { target: InterceptionPoint; interceptionChance: number } | null {
  const balance = CHANCE_CREATION_BALANCE;
  const { ball, goal, runner, direction } = input;
  const speed = sprintSpeed(runner.speed, runner.acceleration);
  let best: { target: InterceptionPoint; value: number; interceptionChance: number } | null = null;
  const candidateYs = [
    ...balance.throughDepths.map((depth) => input.lineY + direction * depth),
    ...balance.leadDepths
      .map((depth) => runner.position.y + direction * depth)
      .filter((y) => (input.lineY - y) * direction >= 0),
  ];
  for (const y of candidateYs) {
    if ((goal.y - y) * direction < balance.minGoalLineDepth) continue;
    for (const offset of balance.throughOffsets) {
      const target = { x: clamp(runner.position.x + offset, 6, 94), y };
      if ((target.y - runner.position.y) * direction <= 1) continue;
      const runnerSeconds = Math.max(0, distance(runner.position, target) - balance.reach) / speed;
      const ballSeconds = input.lofted
        ? getLoftedFlightSeconds(
            Math.hypot((target.x - ball.x) * 0.68, (target.y - ball.y) * 1.05),
            "lofted",
          )
        : distance(ball, target) / balance.groundBallSpeed;
      // Far beyond the runner the ball simply runs away from him.
      if (runnerSeconds > ballSeconds + balance.maxBallLeadSeconds) continue;
      if (input.keeper) {
        const keeperSeconds = Math.max(0, distance(input.keeper, target) - 2) / 9;
        const arrival = Math.max(runnerSeconds, ballSeconds);
        if (keeperSeconds + balance.keeperMarginSeconds < arrival) continue;
      }
      const interceptionChance = input.lofted
        ? 0
        : estimatePassInterceptionChance({
            from: ball,
            to: target,
            receiverPosition: runner.position,
            passStyle: "through",
            passerAccuracy: input.passerAccuracy,
            defenders: input.defenders,
          });
      const value = (1 - interceptionChance) * (0.06 + finishValue(target, goal));
      if (!best || value > best.value) best = { target, value, interceptionChance };
    }
  }
  return best ? { target: best.target, interceptionChance: best.interceptionChance } : null;
}
