import {
  assignMidfieldDuties,
  getLaneClearance,
  getMidfieldDutyTarget,
  getOwnGoalDepth,
  getPossessionZone,
  type MidfieldDuty,
  type MidfieldFunnelInput,
} from "./match-midfield.util";
import { funnelMetersBetween, MIDFIELD_FUNNEL_BALANCE } from "./match-midfield-routes.util";
import { toMatchRole } from "./match-roles.util";

export type StructurePoint = { x: number; y: number };
export type StructureSide = "home" | "away";

export type AttackingSupportRole =
  | "BallSupport"
  | "ForwardOption"
  | "WidthProvider"
  | "DepthSupport"
  | "Runner"
  | "RestDefense"
  | "BoxOccupier";

export type AttackingLateralZone =
  | "left_wing"
  | "left_half_space"
  | "center"
  | "right_half_space"
  | "right_wing";

export type AttackingVerticalZone = "defensive_third" | "middle_third" | "final_third";

export type AttackingTargetZone = {
  lane: AttackingLateralZone;
  third: AttackingVerticalZone;
  key: string;
};

export type AttackingStructurePlayer = {
  id: number;
  role: string;
  position: StructurePoint;
  formationAnchor?: StructurePoint;
  velocity?: StructurePoint;
  /** logic.md 28 MF1 / MF3: how well he reads where to offer himself (missing = 65). */
  stats?: { attackAwareness?: number };
};

export type AttackingStructureAssignment = {
  playerId: number;
  supportRole: AttackingSupportRole;
  target: StructurePoint;
  targetZone: AttackingTargetZone;
  occupiedZoneCount: number;
  nearestTeammateDistance: number;
  formationInfluence: number;
  ballShiftInfluence: number;
  reason: string;
  /** Midfield duty N6 / N8 / N10 (logic.md 26.3). */
  duty?: MidfieldDuty;
  /** Rest defence: units deeper than the line he holds (marking or covering, X5). */
  lineOffset?: number;
};

export type AttackingStructureEvaluation = {
  side: StructureSide;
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

export type AttackingStructureInput = {
  side: StructureSide;
  ball: StructurePoint;
  carrierId: number;
  players: AttackingStructurePlayer[];
  pressure: number;
  compactness: number;
  directness: number;
  isTransition: boolean;
  /** logic.md 25.48 TR4: the flank the team wants to outnumber them on (0 = none). */
  overloadFlank?: -1 | 0 | 1;
  /** Team defensive-line height 0–1; sets how high the rest defence holds. */
  defensiveLine?: number;
  carrierRole?: string;
  /** Used to find free pockets and to keep opposing forwards marked. */
  opponents?: Array<{ id: number; role: string; position: StructurePoint }>;
  /** N45 / N46: who was the connector, and who played the last pass. */
  previousConnectorId?: number | null;
  lastPasserId?: number | null;
  /**
   * logic.md 28 MF1 / MF3: the decision tick. With it the connector may show
   * for the ball and the midfielders pick their pocket by a draw; without it
   * they stand at the fixed offsets, as before.
   */
  tick?: number;
};

export const ATTACKING_STRUCTURE_BALANCE = Object.freeze({
  /** ≈ 7–10 m; teammates closer than this crowd each other (plan.md Phase 7). */
  minimumTeammateSpacing: 9.5,
  maximumBallSupports: 2,
  maximumDepthRunners: 2,
  /** The keeper and every centre back; the anchor midfielder plays in front of them. */
  maximumRestDefense: 4,
  zoneCongestionPenalty: 8,
  maxPlayersPerLane: {
    left_wing: 2,
    left_half_space: 2,
    center: 3,
    right_half_space: 2,
    right_wing: 2,
  } satisfies Record<AttackingLateralZone, number>,
  /**
   * logic.md 25.24 K7: in possession the back line's depth (m from its own
   * goal) ≈ restBallShare × the ball's depth + an offset set by the team's
   * defensive line, capped at `restLineMaxProgress` units from its own goal.
   * A fixed gap of 25–33 units left the line near its own box with the ball at
   * halfway.
   */
  restBallShare: 0.65,
  restLineOffsetLowMeters: -1,
  restLineOffsetPerLineMeters: 12,
  /** K8: at least this many units behind the ball; right after winning it, more. */
  restMinGap: 10,
  restMinGapTransition: 14,
  /** K8: deep in its own third the line may come level with the ball (share of its depth). */
  restMinGapOwnThirdShare: 0.35,
  /** K11: a fresh break runs ahead of the back line, which follows this much deeper. */
  restTransitionDropMeters: 6,
  /** K9: outside its own third (units) nobody of the rest defence stands in his own box. */
  restOwnThirdUnits: 30.5,
  restBoxFloorUnits: 18,
  /** K10: a pace gap of this many points moves the line fully: down 4 m, up 2 m. */
  restPaceScale: 25,
  restPaceDropMeters: 4,
  restPaceRiseMeters: 2,
  restLineMaxProgressLow: 50,
  restLineMaxProgressHigh: 60,
  /** X5: an opposing forward within this many units of the line is marked. */
  restMarkReach: 12,
  restMarkGoalSide: 2.5,
  restMarkMaxDrop: 3,
  restCoverDrop: 3.5,
  restMarkMaxShift: 24,
});

type MutableRoleAssignment = {
  player: AttackingStructurePlayer;
  supportRole: AttackingSupportRole;
  reason: string;
  duty?: MidfieldDuty;
  /** Full backs: same flank as the ball, or the far side. */
  fullBack?: "near" | "far";
  restMark?: RestMark;
};

type RestMark = { kind: "mark" | "cover"; threat: StructurePoint };

const LANE_CENTERS: Record<AttackingLateralZone, number> = {
  left_wing: 8,
  left_half_space: 31,
  center: 50,
  right_half_space: 69,
  right_wing: 92,
};

const LANE_ORDER: AttackingLateralZone[] = [
  "left_wing",
  "left_half_space",
  "center",
  "right_half_space",
  "right_wing",
];

export function evaluateAttackingStructure(
  input: AttackingStructureInput,
): AttackingStructureEvaluation {
  const direction = input.side === "home" ? -1 : 1;
  const offBall = input.players.filter((player) => player.id !== input.carrierId);
  const roles = allocateSupportRoles(input, offBall);
  assignRestMarks(input, roles);
  const placedTargets: StructurePoint[] = [];
  const zoneOccupancy: Record<string, number> = {};
  const funnel = createMidfieldFunnelBase(input, offBall);

  const assignments = roles
    .sort((left, right) => getPlacementPriority(right.supportRole) - getPlacementPriority(left.supportRole))
    .map((assignment, index) => {
      let target = buildRoleTarget(input, assignment, direction, index, funnel);
      target = moveOutOfCongestedZone(target, assignment.supportRole, direction, zoneOccupancy);
      target = separateTarget(target, assignment.player.id, assignment.supportRole, direction, placedTargets);
      const targetZone = getAttackingTargetZone(target, input.side);
      zoneOccupancy[targetZone.key] = (zoneOccupancy[targetZone.key] ?? 0) + 1;
      placedTargets.push(target);
      const nearestTeammateDistance = placedTargets.length <= 1
        ? 99
        : Math.min(...placedTargets.slice(0, -1).map((other) => distance(other, target)));
      const ballShiftInfluence = getBallShiftInfluence(assignment.supportRole);

      return {
        playerId: assignment.player.id,
        supportRole: assignment.supportRole,
        target,
        targetZone,
        occupiedZoneCount: zoneOccupancy[targetZone.key],
        nearestTeammateDistance: Number(nearestTeammateDistance.toFixed(2)),
        formationInfluence: Number((1 - ballShiftInfluence).toFixed(2)),
        ballShiftInfluence: Number(ballShiftInfluence.toFixed(2)),
        reason: assignment.reason,
        duty: assignment.duty,
        lineOffset:
          assignment.supportRole === "RestDefense" && normalizeRole(assignment.player.role) !== "GK"
            ? Number(getRestLineOffset(input, assignment, direction).toFixed(2))
            : undefined,
      } satisfies AttackingStructureAssignment;
    });

  // Occupancy is a team-level fact, so every assignment receives the final count.
  for (const assignment of assignments) {
    assignment.occupiedZoneCount = zoneOccupancy[assignment.targetZone.key] ?? 1;
    assignment.nearestTeammateDistance = Number(
      Math.min(
        ...assignments
          .filter((other) => other.playerId !== assignment.playerId)
          .map((other) => distance(other.target, assignment.target)),
        99,
      ).toFixed(2),
    );
  }

  const warnings: string[] = [];
  for (const [zone, count] of Object.entries(zoneOccupancy)) {
    if (count >= 3) warnings.push(`ZONE_CONGESTION:${zone}:${count}`);
  }
  for (const assignment of assignments) {
    if (assignment.nearestTeammateDistance < ATTACKING_STRUCTURE_BALANCE.minimumTeammateSpacing) {
      warnings.push(
        `TEAMMATE_SPACING:${assignment.playerId}:${assignment.nearestTeammateDistance.toFixed(1)}`,
      );
    }
  }

  const shape = {
    ballSupportCount: assignments.filter((item) => item.supportRole === "BallSupport").length,
    forwardOptionCount: assignments.filter((item) => item.supportRole === "ForwardOption").length,
    leftWidthCount: assignments.filter(
      (item) => item.supportRole === "WidthProvider" && item.targetZone.lane === "left_wing",
    ).length,
    rightWidthCount: assignments.filter(
      (item) => item.supportRole === "WidthProvider" && item.targetZone.lane === "right_wing",
    ).length,
    depthThreatCount: assignments.filter((item) =>
      item.supportRole === "Runner" || item.supportRole === "BoxOccupier",
    ).length,
    restDefenseCount: assignments.filter((item) => item.supportRole === "RestDefense").length,
  };

  if (shape.ballSupportCount === 0) warnings.push("SHAPE_MISSING:ball_support");
  if (shape.forwardOptionCount === 0) warnings.push("SHAPE_MISSING:forward_option");
  if (shape.leftWidthCount === 0) warnings.push("SHAPE_MISSING:left_width");
  if (shape.rightWidthCount === 0) warnings.push("SHAPE_MISSING:right_width");
  if (shape.restDefenseCount < 2) warnings.push("SHAPE_MISSING:rest_defense");

  return { side: input.side, assignments, zoneOccupancy, warnings, shape };
}

export function getAttackingTargetZone(
  point: StructurePoint,
  side: StructureSide,
): AttackingTargetZone {
  const lane = getLane(point.x);
  const attackingProgress = (side === "home" ? -1 : 1) * (point.y - 50);
  const third: AttackingVerticalZone =
    attackingProgress >= 16.67
      ? "final_third"
      : attackingProgress <= -16.67
        ? "defensive_third"
        : "middle_third";
  return { lane, third, key: `${lane}:${third}` };
}

function allocateSupportRoles(
  input: AttackingStructureInput,
  players: AttackingStructurePlayer[],
): MutableRoleAssignment[] {
  const remaining = new Map(players.map((player) => [player.id, player]));
  const result: MutableRoleAssignment[] = [];
  const take = (
    supportRole: AttackingSupportRole,
    count: number,
    score: (player: AttackingStructurePlayer) => number,
    reason: string,
  ) => {
    [...remaining.values()]
      .sort((left, right) => score(right) - score(left) || left.id - right.id)
      .slice(0, Math.max(0, count))
      .forEach((player) => {
        remaining.delete(player.id);
        result.push({ player, supportRole, reason });
      });
  };

  const naturalRestPlayers = [...remaining.values()].filter((player) =>
    ["GK", "CB"].includes(normalizeRole(player.role)),
  );
  const restCount = Math.min(
    ATTACKING_STRUCTURE_BALANCE.maximumRestDefense,
    Math.max(2, naturalRestPlayers.length),
  );
  take(
    "RestDefense",
    restCount,
    (player) => restDefenseFit(player),
    "preserve two or three players behind the attack",
  );

  take(
    "WidthProvider",
    1,
    (player) => widthFit(player, -1),
    "hold the left touchline and stretch the defensive block",
  );
  take(
    "WidthProvider",
    1,
    (player) => widthFit(player, 1),
    "hold the right touchline and create a switch outlet",
  );

  // Midfielders come first: anchor, connector and advanced midfielder keep the
  // ball-near passing options instead of whoever happens to stand closest.
  const isPressed = input.pressure >= 0.62;
  let ballSupports = 0;
  const duties = assignMidfieldDuties({
    side: input.side,
    ball: input.ball,
    carrierId: input.carrierId,
    players: [...remaining.values()],
    previousConnectorId: input.previousConnectorId,
    lastPasserId: input.lastPasserId,
  });
  const assign = (
    player: AttackingStructurePlayer,
    supportRole: AttackingSupportRole,
    reason: string,
    extra: Partial<MutableRoleAssignment> = {},
  ) => {
    remaining.delete(player.id);
    if (supportRole === "BallSupport") ballSupports += 1;
    result.push({ player, supportRole, reason, ...extra });
  };
  duties.forEach((duty, playerId) => {
    const player = remaining.get(playerId);
    if (!player) return;
    if (duty === "connector") {
      assign(player, "BallSupport", "connect the back line with the forwards", { duty });
    } else if (duty === "anchor") {
      assign(
        player,
        isPressed ? "BallSupport" : "DepthSupport",
        "safe outlet behind or inside the ball at all times",
        { duty },
      );
    } else {
      assign(player, "ForwardOption", "far-side pocket between the lines", { duty });
    }
  });

  [...remaining.values()]
    .filter((player) => normalizeRole(player.role) === "FB")
    .forEach((player) => {
      const slotX = player.formationAnchor?.x ?? player.position.x;
      const isNear =
        Math.abs(input.ball.x - 50) < 8 || Math.sign(slotX - 50) === Math.sign(input.ball.x - 50);
      const supportsBall =
        isNear && ballSupports < ATTACKING_STRUCTURE_BALANCE.maximumBallSupports;
      assign(
        player,
        supportsBall ? "BallSupport" : "DepthSupport",
        isNear ? "wide outlet next to the back line" : "tuck in as the third man of the rest defence",
        { fullBack: isNear ? "near" : "far" },
      );
    });

  const missingSupports = (isPressed ? 2 : 1) - ballSupports;
  take(
    "BallSupport",
    missingSupports,
    (player) =>
      40 - distance(player.position, input.ball) +
      (["DM", "CM", "FB"].includes(normalizeRole(player.role)) ? 16 : 0),
    "form a short passing angle without pulling the whole team to the ball",
  );

  const runnerCount = Math.min(
    ATTACKING_STRUCTURE_BALANCE.maximumDepthRunners,
    input.isTransition || input.directness >= 0.68 ? 2 : 1,
  );
  take(
    "Runner",
    runnerCount,
    (player) => {
      const role = normalizeRole(player.role);
      const roleFit = role === "ST" ? 32 : role === "W" ? 28 : role === "AM" ? 20 : 0;
      return (
        roleFit +
        Number(player.velocity?.y ?? 0) * (input.side === "home" ? -0.8 : 0.8)
      );
    },
    "threaten depth in a dedicated lane",
  );

  take(
    "ForwardOption",
    result.some((item) => item.supportRole === "ForwardOption") ? 0 : 1,
    (player) => (["AM", "CM", "W", "ST"].includes(normalizeRole(player.role)) ? 18 : 0),
    "occupy space between the lines as the forward passing option",
  );

  for (const player of remaining.values()) {
    const role = normalizeRole(player.role);
    result.push({
      player,
      supportRole: role === "ST" || role === "AM" ? "BoxOccupier" : "ForwardOption",
      reason:
        role === "ST" || role === "AM"
          ? "occupy the box while another attacker provides depth"
          : "retain a separate forward or lateral connection",
    });
  }
  return result;
}

/**
 * logic.md 28 MF1 / MF3: what every midfielder of the team reads this tick
 * (his own awareness is added per player). Null without a tick or in the
 * final third.
 */
function createMidfieldFunnelBase(
  input: AttackingStructureInput,
  offBall: AttackingStructurePlayer[],
): Omit<MidfieldFunnelInput, "awareness"> | null {
  if (input.tick === undefined || getPossessionZone(input.side, input.ball.y) === "finish")
    return null;
  const balance = MIDFIELD_FUNNEL_BALANCE;
  const outfield = (input.opponents ?? [])
    .filter((opponent) => normalizeRole(opponent.role) !== "GK")
    .map((opponent) => opponent.position);
  const hasOutlet = offBall.some(
    (player) =>
      ["DM", "CM", "AM"].includes(normalizeRole(player.role)) &&
      funnelMetersBetween(player.position, input.ball) <= balance.showOutletMeters &&
      outfield.every((opponent) => distance(opponent, player.position) >= balance.showOutletGap) &&
      getLaneClearance(input.ball, player.position, outfield) >= balance.showOutletLane,
  );
  return { tick: input.tick, carrierPressure: input.pressure, hasOutlet };
}

function buildRoleTarget(
  input: AttackingStructureInput,
  assignment: MutableRoleAssignment,
  direction: -1 | 1,
  order: number,
  funnel: Omit<MidfieldFunnelInput, "awareness"> | null,
): StructurePoint {
  const player = assignment.player;
  const anchor = player.formationAnchor ?? player.position;
  const ballShiftInfluence = getBallShiftInfluence(assignment.supportRole);
  const shiftedAnchor = {
    x: anchor.x + (input.ball.x - 50) * ballShiftInfluence,
    y: anchor.y + (input.ball.y - 50) * ballShiftInfluence,
  };
  const naturalSide = anchor.x < 48 ? -1 : anchor.x > 52 ? 1 : player.id % 2 === 0 ? -1 : 1;
  let target = shiftedAnchor;

  if (assignment.duty) {
    target = getMidfieldDutyTarget({
      duty: assignment.duty,
      side: input.side,
      ball: input.ball,
      carrierRole: input.carrierRole,
      player,
      opponents: (input.opponents ?? []).map((opponent) => opponent.position),
      ...(funnel
        ? { funnel: { ...funnel, awareness: player.stats?.attackAwareness ?? 65 } }
        : {}),
    });
  } else if (assignment.fullBack) {
    target = getFullBackTarget(input, anchor, assignment.fullBack, direction);
  } else if (assignment.supportRole === "BallSupport") {
    // Near the touchline support comes from inside (the full back underlaps
    // instead of standing next to his winger); elsewhere it is a diagonal
    // option slightly behind the ball (plan.md Phase 7).
    const nearTouchline = input.ball.x < 24 || input.ball.x > 76;
    const lateralSide = nearTouchline ? (input.ball.x < 50 ? 1 : -1) : naturalSide;
    target = {
      x: input.ball.x + lateralSide * (12 + (order % 2) * 4),
      y: input.ball.y - direction * (nearTouchline ? 3 : 6),
    };
  } else if (assignment.supportRole === "DepthSupport") {
    target = {
      x: lerp(shiftedAnchor.x, input.ball.x, 0.32),
      y: input.ball.y - direction * 11,
    };
  } else if (assignment.supportRole === "WidthProvider") {
    target = {
      x: naturalSide < 0 ? LANE_CENTERS.left_wing : LANE_CENTERS.right_wing,
      y: lerp(shiftedAnchor.y, input.ball.y + direction * 3, 0.34),
    };
  } else if (assignment.supportRole === "ForwardOption") {
    const halfSpaceX = naturalSide < 0 ? LANE_CENTERS.left_half_space : LANE_CENTERS.right_half_space;
    target = {
      x: lerp(shiftedAnchor.x, halfSpaceX, 0.55),
      y: lerp(shiftedAnchor.y, input.ball.y + direction * 12, 0.58),
    };
  } else if (assignment.supportRole === "Runner") {
    target = {
      x: clamp(lerp(shiftedAnchor.x, naturalSide < 0 ? 37 : 63, 0.42), 9, 91),
      y: clamp(input.ball.y + direction * (input.isTransition ? 25 : 19), 4, 96),
    };
  } else if (assignment.supportRole === "BoxOccupier") {
    target = {
      x: clamp(lerp(shiftedAnchor.x, 50, 0.62), 35, 65),
      y: clamp(input.ball.y + direction * 17, 5, 95),
    };
  } else if (normalizeRole(player.role) === "GK") {
    const minimumBehindBall = input.ball.y - direction * (input.isTransition ? 13 : 18);
    target = {
      x: shiftedAnchor.x,
      y:
        direction < 0
          ? Math.max(shiftedAnchor.y, minimumBehindBall)
          : Math.min(shiftedAnchor.y, minimumBehindBall),
    };
  } else {
    const lineY = getRestDefenseLineY(input, shiftedAnchor.y, direction);
    target = {
      x: getRestDefenderX(assignment, shiftedAnchor.x),
      // K9: marking or covering never takes him into his own box.
      y: keepRestDefenderOutOfBox(
        lineY - direction * getRestLineOffset(input, assignment, direction),
        input.ball.y,
        direction,
      ),
    };
  }

  return { x: clamp(target.x, 4, 96), y: clamp(target.y, 4, 96) };
}

/** Near full back: short wide outlet. Far one: switch outlet in Z1, third man later (X8). */
function getFullBackTarget(
  input: AttackingStructureInput,
  anchor: StructurePoint,
  kind: "near" | "far",
  direction: -1 | 1,
): StructurePoint {
  const zone = getPossessionZone(input.side, input.ball.y);
  const flank = anchor.x < 50 ? -1 : 1;
  const wideX = 50 + flank * 40;
  if (zone === "launch") {
    const isCrowdedLine = Math.abs(wideX - input.ball.x) < 13;
    return { x: wideX, y: input.ball.y + direction * (isCrowdedLine ? 12 : 6) };
  }
  // logic.md 25.46 WA6: a centre back on the ball needs both full backs wide.
  if (kind === "far" && normalizeRole(input.carrierRole ?? "") === "CB") {
    return { x: 50 + flank * 37, y: input.ball.y + direction * 2 };
  }
  if (kind === "far") {
    return { x: lerp(anchor.x, 50, 0.4), y: input.ball.y - direction * 14 };
  }
  const isBallWide = Math.abs(input.ball.x - 50) >= 24;
  // logic.md 25.48 TR4: the team goes down this side, so he stands close behind the winger.
  if (isBallWide && input.overloadFlank === flank) {
    return { x: 50 + flank * 42, y: input.ball.y - direction * 5 };
  }
  return isBallWide
    ? { x: input.ball.x - flank * 5, y: input.ball.y - direction * 11 }
    : { x: 50 + flank * 37, y: input.ball.y - direction * 2 };
}

/**
 * X5: while the team attacks, every opposing forward near the rest-defence line
 * has a centre back goal-side of him; a spare centre back covers a bit deeper.
 */
function assignRestMarks(input: AttackingStructureInput, roles: MutableRoleAssignment[]) {
  const defenders = roles.filter(
    (item) => item.supportRole === "RestDefense" && normalizeRole(item.player.role) !== "GK",
  );
  const ballDepth = getOwnGoalDepth(input.side, input.ball.y);
  const threats = (input.opponents ?? [])
    .filter((opponent) => {
      const role = normalizeRole(opponent.role);
      if (role !== "ST" && role !== "AM" && role !== "W") return false;
      if (role !== "ST" && Math.abs(opponent.position.x - 50) > 28) return false;
      return getOwnGoalDepth(input.side, opponent.position.y) <= ballDepth - 4;
    })
    .sort(
      (left, right) =>
        getOwnGoalDepth(input.side, left.position.y) -
          getOwnGoalDepth(input.side, right.position.y) || left.id - right.id,
    )
    .slice(0, defenders.length);
  if (!threats.length) return;
  const free = new Set(defenders);
  threats.forEach((threat) => {
    const marker = [...free].sort(
      (left, right) =>
        Math.abs(left.player.position.x - threat.position.x) -
          Math.abs(right.player.position.x - threat.position.x) || left.player.id - right.player.id,
    )[0];
    if (!marker) return;
    free.delete(marker);
    marker.restMark = { kind: "mark", threat: threat.position };
  });
  free.forEach((item) => {
    item.restMark = { kind: "cover", threat: threats[0].position };
  });
}

function getRestDefenderX(assignment: MutableRoleAssignment, slotX: number) {
  const mark = assignment.restMark;
  if (!mark) return slotX;
  const balance = ATTACKING_STRUCTURE_BALANCE;
  const wanted =
    mark.kind === "mark"
      ? lerp(mark.threat.x, 50, 0.06)
      : lerp(slotX, 50 + Math.sign(slotX - mark.threat.x || 1) * 7, 0.5);
  return clamp(wanted, slotX - balance.restMarkMaxShift, slotX + balance.restMarkMaxShift);
}

/** Units deeper than the rest-defence line (never a step further up). */
function getRestLineOffset(
  input: AttackingStructureInput,
  assignment: MutableRoleAssignment,
  direction: -1 | 1,
) {
  const mark = assignment.restMark;
  if (!mark) return 0;
  const balance = ATTACKING_STRUCTURE_BALANCE;
  if (mark.kind === "cover") return balance.restCoverDrop;
  const anchorY = assignment.player.formationAnchor?.y ?? assignment.player.position.y;
  const lineDepth = getOwnGoalDepth(
    input.side,
    getRestDefenseLineY(input, anchorY, direction),
  );
  const threatDepth = getOwnGoalDepth(input.side, mark.threat.y);
  // X9: already offside, the line holds. Too far up: he is picked up later.
  if (threatDepth < lineDepth - 2 || threatDepth > lineDepth + balance.restMarkReach) return 0;
  return clamp(lineDepth - (threatDepth - balance.restMarkGoalSide), 0, balance.restMarkMaxDrop);
}

/**
 * Rest-defence depth (logic.md 25.24 K7–K11): follows the ball at a share of
 * its depth plus a defensive-line offset, lower against quicker forwards,
 * never deeper than the formation slot, never closer to the ball than the
 * cover gap and never past the cap beyond halfway.
 * `paceGap` (−1…1): the opponents' fastest forward minus our slowest centre
 * back, scaled (getRestPaceGap); positive drops the line.
 */
export function getRestDefenseLineY(
  input: Pick<AttackingStructureInput, "ball" | "isTransition" | "defensiveLine"> & {
    paceGap?: number;
  },
  anchorY: number,
  direction: -1 | 1,
) {
  const balance = ATTACKING_STRUCTURE_BALANCE;
  const line = clamp(input.defensiveLine ?? 0.5, 0, 1);
  const ownGoalY = direction < 0 ? 96 : 4;
  const progress = (y: number) => (y - ownGoalY) * direction;
  const ballProgress = progress(input.ball.y);
  const paceGap = clamp(input.paceGap ?? 0, -1, 1);
  const offsetMeters =
    balance.restLineOffsetLowMeters +
    balance.restLineOffsetPerLineMeters * line -
    (paceGap > 0 ? balance.restPaceDropMeters : balance.restPaceRiseMeters) * paceGap -
    (input.isTransition ? balance.restTransitionDropMeters : 0);
  const followed = balance.restBallShare * ballProgress + offsetMeters / METRES_PER_UNIT_Y;
  const cap = lerp(balance.restLineMaxProgressLow, balance.restLineMaxProgressHigh, line);
  const minimumGap = Math.min(
    input.isTransition ? balance.restMinGapTransition : balance.restMinGap,
    ballProgress * balance.restMinGapOwnThirdShare,
  );
  const lineProgress = Math.min(
    Math.max(progress(anchorY), Math.min(followed, cap)),
    ballProgress - minimumGap,
  );
  return ownGoalY + direction * lineProgress;
}

/** K9: outside its own third the rest defence (markers included) stays out of its own box. */
export function keepRestDefenderOutOfBox(y: number, ballY: number, direction: -1 | 1) {
  const balance = ATTACKING_STRUCTURE_BALANCE;
  const ownGoalY = direction < 0 ? 96 : 4;
  const progress = (value: number) => (value - ownGoalY) * direction;
  if (progress(ballY) <= balance.restOwnThirdUnits) return y;
  return progress(y) >= balance.restBoxFloorUnits ? y : ownGoalY + direction * balance.restBoxFloorUnits;
}

/**
 * K10: the opponents' fastest forward against our slowest centre back, scaled
 * to −1…1 (pace = 0.6 speed + 0.4 acceleration).
 */
export function getRestPaceGap(input: {
  centreBacks: Array<{ speed?: number; acceleration?: number }>;
  forwards: Array<{ speed?: number; acceleration?: number }>;
}) {
  if (!input.centreBacks.length || !input.forwards.length) return 0;
  const pace = (player: { speed?: number; acceleration?: number }) =>
    Number(player.speed ?? 60) * 0.6 + Number(player.acceleration ?? 60) * 0.4;
  const fastestForward = Math.max(...input.forwards.map(pace));
  const slowestBack = Math.min(...input.centreBacks.map(pace));
  return clamp(
    (fastestForward - slowestBack) / ATTACKING_STRUCTURE_BALANCE.restPaceScale,
    -1,
    1,
  );
}

/** Pitch units per metre along the pitch (y): 100 units = 105 m. */
const METRES_PER_UNIT_Y = 1.05;

function moveOutOfCongestedZone(
  target: StructurePoint,
  role: AttackingSupportRole,
  direction: -1 | 1,
  occupancy: Record<string, number>,
) {
  let candidate = { ...target };
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const zone = getAttackingTargetZone(candidate, direction < 0 ? "home" : "away");
    const cap = ATTACKING_STRUCTURE_BALANCE.maxPlayersPerLane[zone.lane];
    if ((occupancy[zone.key] ?? 0) < cap) return candidate;
    const laneIndex = LANE_ORDER.indexOf(zone.lane);
    const offsets = role === "WidthProvider" ? [0] : attempt % 2 === 0 ? [-1, 1] : [1, -1];
    const nextLane = offsets
      .map((offset) => LANE_ORDER[laneIndex + offset])
      .find(Boolean);
    if (nextLane) candidate.x = LANE_CENTERS[nextLane];
    else candidate.y = clamp(candidate.y - direction * 8, 4, 96);
  }
  return candidate;
}

function separateTarget(
  target: StructurePoint,
  playerId: number,
  role: AttackingSupportRole,
  direction: -1 | 1,
  placed: StructurePoint[],
) {
  let candidate = { ...target };
  for (let attempt = 0; attempt < 7; attempt += 1) {
    const nearest = placed
      .map((other) => ({ other, gap: distance(other, candidate) }))
      .sort((left, right) => left.gap - right.gap)[0];
    if (!nearest || nearest.gap >= ATTACKING_STRUCTURE_BALANCE.minimumTeammateSpacing) break;
    const away = normalize({ x: candidate.x - nearest.other.x, y: candidate.y - nearest.other.y });
    const fallbackSide = (playerId + attempt) % 2 === 0 ? 1 : -1;
    const separation = ATTACKING_STRUCTURE_BALANCE.minimumTeammateSpacing - nearest.gap + 1.2;
    candidate = {
      x: clamp(candidate.x + (Math.abs(away.x) > 0.1 ? away.x : fallbackSide) * separation, 4, 96),
      y: clamp(
        candidate.y +
          (Math.abs(away.y) > 0.1 ? away.y : role === "RestDefense" ? -direction : direction) *
            separation * 0.55,
        4,
        96,
      ),
    };
  }
  return candidate;
}

function getBallShiftInfluence(role: AttackingSupportRole) {
  const values: Record<AttackingSupportRole, number> = {
    BallSupport: 0.34,
    ForwardOption: 0.24,
    WidthProvider: 0.16,
    DepthSupport: 0.2,
    Runner: 0.22,
    RestDefense: 0.1,
    BoxOccupier: 0.2,
  };
  return values[role];
}

function getPlacementPriority(role: AttackingSupportRole) {
  const priorities: Record<AttackingSupportRole, number> = {
    RestDefense: 100,
    WidthProvider: 92,
    BallSupport: 86,
    DepthSupport: 82,
    ForwardOption: 76,
    Runner: 72,
    BoxOccupier: 68,
  };
  return priorities[role];
}

function restDefenseFit(player: AttackingStructurePlayer) {
  const role = normalizeRole(player.role);
  return role === "GK" ? 100 : role === "CB" ? 90 : role === "DM" ? 72 : role === "FB" ? 55 : 0;
}

function widthFit(player: AttackingStructurePlayer, side: -1 | 1) {
  const role = normalizeRole(player.role);
  const anchorX = player.formationAnchor?.x ?? player.position.x;
  const onSide = Math.sign(anchorX - 50) === side ? 20 : -18;
  const roleFit = role === "W" ? 32 : role === "FB" ? 28 : role === "CM" || role === "AM" ? 10 : 0;
  return roleFit + onSide + Math.abs(anchorX - 50) * 0.3;
}

function getLane(x: number): AttackingLateralZone {
  if (x < 19) return "left_wing";
  if (x < 41) return "left_half_space";
  if (x <= 59) return "center";
  if (x <= 81) return "right_half_space";
  return "right_wing";
}

function normalizeRole(role: string): "GK" | "CB" | "FB" | "DM" | "CM" | "AM" | "W" | "ST" {
  return toMatchRole(role);
}

function normalize(point: StructurePoint) {
  const length = Math.hypot(point.x, point.y);
  return length <= 0.001 ? { x: 0, y: 0 } : { x: point.x / length, y: point.y / length };
}

function distance(left: StructurePoint, right: StructurePoint) {
  return Math.hypot(left.x - right.x, left.y - right.y);
}

function lerp(from: number, to: number, amount: number) {
  return from + (to - from) * amount;
}

function clamp(value: number, minimum: number, maximum: number) {
  return Math.max(minimum, Math.min(maximum, value));
}
