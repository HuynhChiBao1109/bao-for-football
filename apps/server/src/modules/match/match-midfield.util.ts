import { toMatchRole } from "./match-roles.util";

/**
 * Midfield duties while the team has the ball (logic.md 26.2, 26.3). Duties are
 * handed out by position and formation slot, not by role label, so a formation
 * with only CMs still has an anchor, a connector and an advanced midfielder.
 */

export type MidfieldPoint = { x: number; y: number };
export type MidfieldSide = "home" | "away";

/** N6 / N8 / N10. */
export type MidfieldDuty = "anchor" | "connector" | "advanced";
/** Z1 / Z2 / Z3: where the ball is, measured from the own goal line. */
export type PossessionZone = "launch" | "progress" | "finish";

export type MidfieldPlayer = {
  id: number;
  role: string;
  position: MidfieldPoint;
  formationAnchor?: MidfieldPoint;
};

export const MIDFIELD_BALANCE = Object.freeze({
  /** Z1 / Z2 limits (pitch units from the own goal line). */
  launchDepth: 32,
  progressDepth: 62,
  /** A forward always needs a midfielder this close to lay the ball off (N20). */
  layoffMeters: 17,
  /** N20: beyond these gaps he sets off at full speed, before the forward is stranded. */
  connectorSprintMeters: 13,
  anchorSprintMeters: 23,
  /** Pocket search around the duty's base point. */
  pocketStepX: 3.5,
  pocketStepY: 3,
  pocketSteps: 2,
  pocketSpaceRadius: 12,
  pocketLaneRadius: 6,
  minimumCarrierGap: 8,
  /** Rim of the box: nobody on support duty goes closer to the goal line. */
  rimDepth: 17,
});

const HALF_SPACE_OFFSET = 19;

export function attackDirectionOf(side: MidfieldSide): -1 | 1 {
  return side === "home" ? -1 : 1;
}

/** Distance from the team's own goal line. */
export function getOwnGoalDepth(side: MidfieldSide, y: number) {
  return Math.abs(y - (side === "home" ? 96 : 4));
}

export function getPossessionZone(side: MidfieldSide, ballY: number): PossessionZone {
  const depth = getOwnGoalDepth(side, ballY);
  if (depth <= MIDFIELD_BALANCE.launchDepth) return "launch";
  return depth <= MIDFIELD_BALANCE.progressDepth ? "progress" : "finish";
}

/** Anchor first, then the connector on the ball side, the rest play further away. */
export function assignMidfieldDuties(input: {
  side: MidfieldSide;
  ball: MidfieldPoint;
  carrierId: number;
  players: MidfieldPlayer[];
}): Map<number, MidfieldDuty> {
  const duties = new Map<number, MidfieldDuty>();
  const slotOf = (player: MidfieldPlayer) => player.formationAnchor ?? player.position;
  const midfielders = input.players.filter(
    (player) =>
      player.id !== input.carrierId && ["DM", "CM", "AM"].includes(toMatchRole(player.role)),
  );
  const anchorScore = (player: MidfieldPlayer) => {
    const role = toMatchRole(player.role);
    const slot = slotOf(player);
    return (
      (role === "DM" ? 30 : role === "CM" ? 10 : 0) -
      getOwnGoalDepth(input.side, slot.y) * 0.6 -
      Math.abs(slot.x - 50) * 0.35 -
      getOwnGoalDepth(input.side, player.position.y) * 0.2
    );
  };
  const connectorScore = (player: MidfieldPlayer) =>
    -Math.abs(slotOf(player).x - input.ball.x) * 0.5 -
    Math.hypot(player.position.x - input.ball.x, player.position.y - input.ball.y) * 0.6 -
    (toMatchRole(player.role) === "AM" ? 4 : 0);
  const pick = (duty: MidfieldDuty, score: (player: MidfieldPlayer) => number) => {
    const best = midfielders
      .filter((player) => !duties.has(player.id))
      .sort((left, right) => score(right) - score(left) || left.id - right.id)[0];
    if (best) duties.set(best.id, duty);
  };
  pick("anchor", anchorScore);
  pick("connector", connectorScore);
  midfielders
    .filter((player) => !duties.has(player.id))
    .forEach((player) => duties.set(player.id, "advanced"));
  return duties;
}

export type MidfieldTargetInput = {
  duty: MidfieldDuty;
  side: MidfieldSide;
  ball: MidfieldPoint;
  carrierRole?: string;
  player: MidfieldPlayer;
  opponents: MidfieldPoint[];
};

/** The base point of the duty for the zone the ball is in (table of logic.md 26.3). */
export function getMidfieldBasePoint(input: Omit<MidfieldTargetInput, "opponents">): MidfieldPoint {
  const direction = attackDirectionOf(input.side);
  const zone = getPossessionZone(input.side, input.ball.y);
  const carrierRole = toMatchRole(input.carrierRole);
  const slotX = input.player.formationAnchor?.x ?? input.player.position.x;
  const isBallCentral = Math.abs(input.ball.x - 50) < 8;
  // The side the ball is on; with a central ball the player keeps his own side.
  const ballSide = isBallCentral ? (slotX <= 50 ? -1 : 1) : input.ball.x < 50 ? -1 : 1;
  const inward = isBallCentral ? ballSide : -ballSide;
  const ahead = (units: number) => input.ball.y + direction * units;
  const isForwardCarrier =
    carrierRole === "ST" || carrierRole === "W" || (carrierRole === "AM" && zone !== "launch");

  if (zone === "finish") {
    const goalY = input.side === "home" ? 4 : 96;
    const ballGoalDepth = Math.abs(input.ball.y - goalY);
    const fromGoal = (units: number) => goalY - direction * units;
    const rim = MIDFIELD_BALANCE.rimDepth;
    if (input.duty === "anchor") {
      return {
        x: lerp(input.ball.x, 50, 0.68) + (isBallCentral ? -ballSide * 6 : 0),
        y: fromGoal(clamp(ballGoalDepth + 12, rim + 9, 46)),
      };
    }
    if (input.duty === "connector") {
      return {
        x: input.ball.x + inward * 12,
        y: fromGoal(clamp(ballGoalDepth + 6, rim, 40)),
      };
    }
    const isWideBall = Math.abs(input.ball.x - 50) >= 24;
    return isWideBall
      ? { x: 50 - ballSide * 9, y: fromGoal(clamp(ballGoalDepth, 12, 34)) }
      : { x: 50 - ballSide * 17, y: fromGoal(clamp(ballGoalDepth + 1, rim - 2, 36)) };
  }

  if (zone === "launch") {
    if (input.duty === "anchor") {
      return { x: clamp(lerp(50, input.ball.x, 0.3), 38, 62), y: ahead(12) };
    }
    if (input.duty === "connector") {
      return { x: 50 + ballSide * HALF_SPACE_OFFSET, y: ahead(18) };
    }
    return { x: 50 - ballSide * HALF_SPACE_OFFSET, y: ahead(25) };
  }

  if (input.duty === "anchor") {
    return {
      x: lerp(input.ball.x, 50, 0.55) - (isBallCentral ? ballSide * 8 : 0),
      y: ahead(-9),
    };
  }
  if (input.duty === "connector") {
    return isForwardCarrier
      ? { x: input.ball.x + inward * 10, y: ahead(-8) }
      : { x: lerp(input.ball.x, 50 + ballSide * HALF_SPACE_OFFSET, 0.6), y: ahead(12) };
  }
  return { x: 50 - ballSide * HALF_SPACE_OFFSET, y: ahead(isForwardCarrier ? 3 : 10) };
}

/** Base point adjusted to the nearest free pocket the carrier can actually reach. */
export function getMidfieldDutyTarget(input: MidfieldTargetInput): MidfieldPoint {
  const base = getMidfieldBasePoint(input);
  return findSupportPocket({
    base: { x: clamp(base.x, 8, 92), y: clamp(base.y, 8, 92) },
    from: input.ball,
    current: input.player.position,
    opponents: input.opponents,
  });
}

/**
 * Tries points around the base and keeps the best mix of free space, an open
 * lane from the ball and staying in position.
 */
export function findSupportPocket(input: {
  base: MidfieldPoint;
  from: MidfieldPoint;
  current?: MidfieldPoint;
  opponents: MidfieldPoint[];
}): MidfieldPoint {
  const balance = MIDFIELD_BALANCE;
  if (!input.opponents.length) return input.base;
  let best = input.base;
  let bestScore = -Infinity;
  for (let stepX = -balance.pocketSteps; stepX <= balance.pocketSteps; stepX += 1) {
    for (let stepY = -balance.pocketSteps; stepY <= balance.pocketSteps; stepY += 1) {
      const point = {
        x: clamp(input.base.x + stepX * balance.pocketStepX, 5, 95),
        y: clamp(input.base.y + stepY * balance.pocketStepY, 6, 94),
      };
      const carrierGap = distance(point, input.from);
      if (carrierGap < balance.minimumCarrierGap) continue;
      const nearest = Math.min(...input.opponents.map((opponent) => distance(opponent, point)));
      const space = clamp(nearest / balance.pocketSpaceRadius, 0, 1);
      const lane = clamp(
        getLaneClearance(input.from, point, input.opponents) / balance.pocketLaneRadius,
        0,
        1,
      );
      const drift = distance(point, input.base) / 9;
      const travel = input.current ? distance(point, input.current) / 45 : 0;
      const score = space + lane * 1.1 - drift * 0.5 - travel * 0.25;
      if (score > bestScore + 1e-6) {
        bestScore = score;
        best = point;
      }
    }
  }
  return best;
}

/** How far the closest opponent is from the straight line between two points. */
export function getLaneClearance(
  from: MidfieldPoint,
  to: MidfieldPoint,
  opponents: MidfieldPoint[],
) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const lengthSquared = dx * dx + dy * dy;
  if (lengthSquared < 0.01) return 99;
  return Math.min(
    99,
    ...opponents.map((opponent) => {
      const share = ((opponent.x - from.x) * dx + (opponent.y - from.y) * dy) / lengthSquared;
      if (share <= 0.06 || share > 1.04) return 99;
      return Math.hypot(opponent.x - (from.x + dx * share), opponent.y - (from.y + dy * share));
    }),
  );
}

function distance(left: MidfieldPoint, right: MidfieldPoint) {
  return Math.hypot(left.x - right.x, left.y - right.y);
}

function lerp(from: number, to: number, amount: number) {
  return from + (to - from) * amount;
}

function clamp(value: number, minimum: number, maximum: number) {
  return Math.max(minimum, Math.min(maximum, value));
}
