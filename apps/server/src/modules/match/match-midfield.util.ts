import {
  drawSupportPocket,
  funnelRoll,
  getOpenBodyValue,
  getShowForBallChance,
  MIDFIELD_FUNNEL_BALANCE,
} from "./match-midfield-routes.util";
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
  connectorSprintMeters: 10,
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
  /** N45 / N46: how much closer (units) another midfielder must be to take over as connector. */
  connectorKeepUnits: 6,
  /** R10: a holding midfielder is the last choice as connector. */
  holdingConnectorPenalty: 6,
  /** R10: the CAM stays the advanced midfielder unless he is much nearer the ball (≈ 15 units). */
  attackingConnectorPenalty: 9,
  /** N50: the CAM's pocket between the lines when a defender or midfielder has the ball. */
  attackingMidfieldAhead: 13,
  attackingMidfieldBallShare: 0.35,
  /** N47 / R11: the attacking midfielder's spot next to a forward on the ball. */
  attackingMidfieldBehind: 6,
  attackingMidfieldBeside: 9,
  attackingMidfieldInside: 17,
  /** R14: depth of the edge of the box, where he waits for the cut-back or the rebound. */
  boxEdgeDepth: 19,
  /** logic.md 25.34 WS2: a ball this far from the middle is on the flank... */
  wideBallOffset: 24,
  /** ...and the connector stands this far inside (≈ 9.5 m) and this far behind (≈ 3 m). */
  wideConnectorInside: 14,
  wideConnectorBehind: 3,
  /**
   * logic.md 25.58 AF5: the holding midfielder comes across too, this share of
   * the way back to the middle and this far behind the ball (usual 0.55 / 0.68
   * and 9 / 12). With one central midfielder he is the only one there is.
   */
  wideAnchorCentreShare: 0.36,
  wideAnchorBehind: 8,
  /** AF5: and he runs when he is further from the ball than this (m; usual 23). */
  wideAnchorSprintMeters: 14,
  /** AF5: with a defender or midfielder on the ball the connector waits this far off the middle... */
  connectorFlankOffset: 24,
  /** ...this share of the way there from the ball (was 19 and 0.6). */
  connectorFlankShare: 0.8,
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
  previousConnectorId?: number | null;
  lastPasserId?: number | null;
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
  // Distance to the ball counts 0.6 per unit, so a kept duty is worth
  // connectorKeepUnits of distance.
  const keep = MIDFIELD_BALANCE.connectorKeepUnits * 0.6;
  const connectorScore = (player: MidfieldPlayer) =>
    -Math.abs(slotOf(player).x - input.ball.x) * 0.5 -
    Math.hypot(player.position.x - input.ball.x, player.position.y - input.ball.y) * 0.6 -
    (toMatchRole(player.role) === "AM" ? MIDFIELD_BALANCE.attackingConnectorPenalty : 0) -
    (toMatchRole(player.role) === "DM" ? MIDFIELD_BALANCE.holdingConnectorPenalty : 0) +
    (player.id === input.previousConnectorId ? keep : 0) +
    (player.id === input.lastPasserId ? keep : 0);
  const pick = (duty: MidfieldDuty, score: (player: MidfieldPlayer) => number) => {
    const best = midfielders
      .filter((player) => !duties.has(player.id))
      .sort((left, right) => score(right) - score(left) || left.id - right.id)[0];
    if (best) duties.set(best.id, duty);
  };
  // N49: the CAM plays N10 as long as somebody else can connect.
  const attackingMidfielders = midfielders.filter((player) => toMatchRole(player.role) === "AM");
  const others = midfielders.filter((player) => toMatchRole(player.role) !== "AM");
  if (attackingMidfielders.length && others.length) {
    attackingMidfielders.forEach((player) => duties.set(player.id, "advanced"));
    const zone = getPossessionZone(input.side, input.ball.y);
    const hasHolder = others.some((player) => toMatchRole(player.role) === "DM");
    if (others.length === 1 && !hasHolder) {
      duties.set(others[0].id, zone === "launch" ? "anchor" : "connector");
      return duties;
    }
  }
  pick("anchor", anchorScore);
  pick("connector", connectorScore);
  midfielders
    .filter((player) => !duties.has(player.id))
    .forEach((player) => duties.set(player.id, "advanced"));
  return duties;
}

/** logic.md 28 MF1 / MF3: what a midfielder reads to make himself available. */
export type MidfieldFunnelInput = {
  /** Decision tick: his draws hold for a window of ticks. */
  tick: number;
  /** His attack awareness (0–100). */
  awareness: number;
  carrierPressure: number;
  /** A midfielder is already on for a short pass. */
  hasOutlet: boolean;
};

export type MidfieldTargetInput = {
  duty: MidfieldDuty;
  side: MidfieldSide;
  ball: MidfieldPoint;
  carrierRole?: string;
  player: MidfieldPlayer;
  opponents: MidfieldPoint[];
  /** Missing: the fixed offset and the best pocket, as before logic.md 28. */
  funnel?: MidfieldFunnelInput;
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

  const isWideForwardBall =
    isForwardCarrier && Math.abs(input.ball.x - 50) >= MIDFIELD_BALANCE.wideBallOffset;

  if (zone === "finish") {
    const goalY = input.side === "home" ? 4 : 96;
    const ballGoalDepth = Math.abs(input.ball.y - goalY);
    const fromGoal = (units: number) => goalY - direction * units;
    const rim = MIDFIELD_BALANCE.rimDepth;
    if (input.duty === "anchor") {
      return isWideForwardBall
        ? {
            x: lerp(input.ball.x, 50, MIDFIELD_BALANCE.wideAnchorCentreShare),
            y: fromGoal(clamp(ballGoalDepth + MIDFIELD_BALANCE.wideAnchorBehind, rim + 5, 46)),
          }
        : {
            x: lerp(input.ball.x, 50, 0.68) + (isBallCentral ? -ballSide * 6 : 0),
            y: fromGoal(clamp(ballGoalDepth + 12, rim + 9, 46)),
          };
    }
    if (input.duty === "connector") {
      return {
        x: input.ball.x + inward * 10,
        y: fromGoal(clamp(ballGoalDepth + 6, rim, 40)),
      };
    }
    const isWideBall = Math.abs(input.ball.x - 50) >= 24;
    if (toMatchRole(input.player.role) === "AM") {
      // R14: at the edge of the box for the cut-back and the second ball, or
      // just behind a central forward for the lay-off.
      return isWideBall || !isForwardCarrier
        ? { x: 50 + ballSide * 5, y: fromGoal(MIDFIELD_BALANCE.boxEdgeDepth) }
        : {
            x: input.ball.x - ballSide * MIDFIELD_BALANCE.attackingMidfieldBeside,
            y: fromGoal(clamp(ballGoalDepth + MIDFIELD_BALANCE.attackingMidfieldBehind, rim, 32)),
          };
    }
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
    if (isWideForwardBall) {
      return {
        x: lerp(input.ball.x, 50, MIDFIELD_BALANCE.wideAnchorCentreShare),
        y: ahead(-MIDFIELD_BALANCE.wideAnchorBehind),
      };
    }
    return {
      x: lerp(input.ball.x, 50, 0.55) - (isBallCentral ? ballSide * 8 : 0),
      y: ahead(-9),
    };
  }
  if (input.duty === "connector") {
    // logic.md 25.34 WS2: a forward on the flank gets his connector in the
    // ball-side half-space, about level, for the inside pass and the one-two.
    if (isWideForwardBall) {
      return {
        x: input.ball.x + inward * MIDFIELD_BALANCE.wideConnectorInside,
        y: ahead(-MIDFIELD_BALANCE.wideConnectorBehind),
      };
    }
    return isForwardCarrier
      ? { x: input.ball.x + inward * 8, y: ahead(-7) }
      : {
          // logic.md 25.58 AF5: on the winger's side already, before the ball goes there.
          x: lerp(
            input.ball.x,
            50 + ballSide * MIDFIELD_BALANCE.connectorFlankOffset,
            MIDFIELD_BALANCE.connectorFlankShare,
          ),
          y: ahead(12),
        };
  }
  if (isForwardCarrier && toMatchRole(input.player.role) === "AM") {
    // N47 / R11: just behind and inside the forward, ready for the lay-off.
    const isCentralForward = Math.abs(input.ball.x - 50) < 15;
    return isCentralForward
      ? {
          x: input.ball.x - ballSide * MIDFIELD_BALANCE.attackingMidfieldBeside,
          y: ahead(-MIDFIELD_BALANCE.attackingMidfieldBehind),
        }
      : { x: input.ball.x + inward * MIDFIELD_BALANCE.attackingMidfieldInside, y: ahead(-1) };
  }
  if (toMatchRole(input.player.role) === "AM") {
    // N50: between the opponent's lines, a little toward the ball.
    return {
      x: lerp(50, input.ball.x, MIDFIELD_BALANCE.attackingMidfieldBallShare),
      y: ahead(MIDFIELD_BALANCE.attackingMidfieldAhead),
    };
  }
  return { x: 50 - ballSide * HALF_SPACE_OFFSET, y: ahead(isForwardCarrier ? 3 : 10) };
}

function getFunnelWindow(tick: number) {
  return Math.floor(tick / MIDFIELD_FUNNEL_BALANCE.showWindowTicks);
}

/**
 * logic.md 28 MF1: where a midfielder shows for the ball: 8–14 m from it,
 * 25–60 degrees off the line of attack, on the side with the open lane and
 * the room, not far from where he is. Null when no such point is on the pitch.
 */
export function getShowForBallPoint(input: {
  side: MidfieldSide;
  ball: MidfieldPoint;
  current: MidfieldPoint;
  opponents: MidfieldPoint[];
}): MidfieldPoint | null {
  const balance = MIDFIELD_FUNNEL_BALANCE;
  const direction = attackDirectionOf(input.side);
  let best: MidfieldPoint | null = null;
  let bestScore = -Infinity;
  for (const lateral of [-1, 1]) {
    for (const angleShare of [0.15, 0.5, 0.85]) {
      for (const meterShare of [0.25, 0.75]) {
        const radians =
          ((balance.showMinAngleDegrees +
            (balance.showMaxAngleDegrees - balance.showMinAngleDegrees) * angleShare) *
            Math.PI) /
          180;
        const meters =
          balance.showMinMeters + (balance.showMaxMeters - balance.showMinMeters) * meterShare;
        const point = {
          x: input.ball.x + (lateral * Math.sin(radians) * meters) / 0.68,
          y: input.ball.y + (direction * Math.cos(radians) * meters) / 1.05,
        };
        if (point.x < 6 || point.x > 94 || point.y < 6 || point.y > 94) continue;
        const nearest = input.opponents.length
          ? Math.min(...input.opponents.map((opponent) => distance(opponent, point)))
          : 99;
        const score =
          clamp(nearest / MIDFIELD_BALANCE.pocketSpaceRadius, 0, 1) +
          clamp(
            getLaneClearance(input.ball, point, input.opponents) / MIDFIELD_BALANCE.pocketLaneRadius,
            0,
            1,
          ) *
            1.1 -
          (distance(point, input.current) / 45) * 0.5;
        if (score > bestScore + 1e-6) {
          bestScore = score;
          best = point;
        }
      }
    }
  }
  return best;
}

/** Base point adjusted to the nearest free pocket the carrier can actually reach. */
export function getMidfieldDutyTarget(input: MidfieldTargetInput): MidfieldPoint {
  const funnel =
    input.funnel && getPossessionZone(input.side, input.ball.y) !== "finish" ? input.funnel : null;
  let base = getMidfieldBasePoint(input);
  // logic.md 28 MF1: with a defender or the holding midfielder on the ball the
  // connector may come short for it, one draw per window.
  if (funnel && ["GK", "CB", "FB", "DM"].includes(toMatchRole(input.carrierRole ?? ""))) {
    const chance = getShowForBallChance({
      duty: input.duty,
      role: toMatchRole(input.player.role),
      hasOutlet: funnel.hasOutlet,
      carrierPressure: funnel.carrierPressure,
      awareness: funnel.awareness,
    });
    if (
      chance > 0 &&
      funnelRoll(getFunnelWindow(funnel.tick) * 104_729 + input.player.id * 7_919 + 17) < chance
    ) {
      base =
        getShowForBallPoint({
          side: input.side,
          ball: input.ball,
          current: input.player.position,
          opponents: input.opponents,
        }) ?? base;
    }
  }
  return findSupportPocket({
    base: { x: clamp(base.x, 8, 92), y: clamp(base.y, 8, 92) },
    from: input.ball,
    current: input.player.position,
    opponents: input.opponents,
    // MF3: the receiving angle counts, and the pocket is drawn among the best.
    ...(funnel
      ? {
          attackDirection: attackDirectionOf(input.side),
          draw: {
            roll: funnelRoll(getFunnelWindow(funnel.tick) * 1_013 + input.player.id * 31 + 7),
            awareness: funnel.awareness,
          },
        }
      : {}),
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
  /** logic.md 28 MF3: counts receiving half-turned (missing: not counted). */
  attackDirection?: -1 | 1;
  /** MF3: draws among the pockets close to the best (missing: the best one). */
  draw?: { roll: number; awareness: number };
}): MidfieldPoint {
  const balance = MIDFIELD_BALANCE;
  if (!input.opponents.length) return input.base;
  let best = input.base;
  let bestScore = -Infinity;
  const pockets: Array<{ point: MidfieldPoint; score: number }> = [];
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
      const score =
        space +
        lane * 1.1 -
        drift * 0.5 -
        travel * 0.25 +
        (input.attackDirection
          ? MIDFIELD_FUNNEL_BALANCE.openBodyWeight *
            getOpenBodyValue(input.from, point, input.attackDirection)
          : 0);
      if (input.draw) pockets.push({ point, score });
      if (score > bestScore + 1e-6) {
        bestScore = score;
        best = point;
      }
    }
  }
  return (input.draw ? drawSupportPocket(pockets, input.draw)?.point : null) ?? best;
}

/** logic.md 25.34 BU1 / BU2: support the moment the team wins the ball. */
export const RECOVERY_SUPPORT_BALANCE = Object.freeze({
  /** Chance he reads the turnover this frame: base + share × awareness (0–1). */
  readBase: 0.55,
  readAwarenessShare: 0.4,
  maxRead: 0.95,
  /** The duty lasts this many ticks unless a carrier decision replaces it. */
  holdTicks: 3,
  /** BU2: the connector comes this share of his usual distance toward the ball... */
  connectorShare: 0.65,
  /** ...but stays at least this far (units, ≈ 10 m) so the short pass is a real option. */
  minBallGapUnits: 12,
});

export type RecoverySupportPlan = {
  playerId: number;
  duty: MidfieldDuty;
  target: MidfieldPoint;
  /** N20: still far from his spot, so he sets off at full speed. */
  urgent: boolean;
};

/**
 * BU1 / BU2: the midfielders of the team that has just won the ball take their
 * duties at once (connector short, anchor safe, advanced ahead) instead of
 * waiting for the carrier's first decision. Each one reads the turnover with a
 * chance from his attack awareness (0–1); `random` gives one roll per player.
 */
export function planRecoverySupport(input: {
  side: MidfieldSide;
  ball: MidfieldPoint;
  carrierId: number;
  carrierRole?: string;
  players: Array<MidfieldPlayer & { awareness: number }>;
  opponents: MidfieldPoint[];
  random: (playerId: number) => number;
}): RecoverySupportPlan[] {
  const balance = RECOVERY_SUPPORT_BALANCE;
  const duties = assignMidfieldDuties({
    side: input.side,
    ball: input.ball,
    carrierId: input.carrierId,
    players: input.players,
  });
  const plans: RecoverySupportPlan[] = [];
  input.players.forEach((player) => {
    const duty = duties.get(player.id);
    // BU2: only the connector shows short; the others keep their transition
    // run, so the counter keeps its forward options.
    if (duty !== "connector") return;
    const readChance = Math.min(
      balance.maxRead,
      balance.readBase + balance.readAwarenessShare * clamp(player.awareness, 0, 1),
    );
    if (input.random(player.id) >= readChance) return;
    // BU2: he shows short, nearer than his build-up spot.
    const base = getMidfieldBasePoint({
      duty,
      side: input.side,
      ball: input.ball,
      carrierRole: input.carrierRole,
      player,
    });
    const pocket = findSupportPocket({
      base: {
        x: clamp(lerp(input.ball.x, base.x, balance.connectorShare), 8, 92),
        y: clamp(lerp(input.ball.y, base.y, balance.connectorShare), 8, 92),
      },
      from: input.ball,
      current: player.position,
      opponents: input.opponents,
    });
    // Too close to the carrier is no outlet: push him back out along the same line.
    const ballGap = distance(pocket, input.ball);
    const push = ballGap > 0.01 ? Math.max(1, balance.minBallGapUnits / ballGap) : 1;
    const target = {
      x: clamp(input.ball.x + (pocket.x - input.ball.x) * push, 5, 95),
      y: clamp(input.ball.y + (pocket.y - input.ball.y) * push, 6, 94),
    };
    const gap = Math.hypot((target.x - player.position.x) * 0.68, (target.y - player.position.y) * 1.05);
    plans.push({
      playerId: player.id,
      duty,
      target,
      urgent: gap > MIDFIELD_BALANCE.connectorSprintMeters,
    });
  });
  return plans;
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
