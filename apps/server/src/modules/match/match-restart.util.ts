/**
 * Restarts (logic.md 25.9, plan.md 8.5): who goes where for a throw-in, a goal
 * kick, a free kick in midfield or a penalty, how far he gets while the game is
 * stopped, how long the stoppage lasts, and which option the taker picks.
 *
 * Pure geometry plus a caller-supplied random source. Nobody is ever placed on
 * his target: players run there, and whoever is still on his way when the ball
 * is played simply keeps running.
 *
 * Pitch: x 0–100 across, goal lines at y = 4 (away goal) and y = 96 (home
 * goal). `direction` is the attacking direction of the side taking the restart
 * (-1 toward y = 4, +1 toward y = 96).
 */

export type RestartPoint = { x: number; y: number };

export type RestartPlayer = {
  id: number;
  /** GK, CB, FB, DM, CM, AM, W or ST. */
  role: string;
  position: RestartPoint;
  /** Formation slot. */
  anchor: RestartPoint;
  /** Higher wins more headers; only compared between players of one side. */
  aerial?: number;
};

export type RestartKind =
  | "throw_in"
  | "goal_kick"
  | "corner"
  | "penalty"
  | "free_kick"
  | "midfield_free_kick"
  | "quick_free_kick";

export type RestartRole = "taker" | "support" | "box" | "rest" | "marker" | "cover";

export type RestartAssignment = { target: RestartPoint; role: RestartRole };

export const RESTART_BALANCE = Object.freeze({
  /** Pitch units per second of presentation time while the ball is dead. */
  runSpeed: 13,
  takerSpeed: 16,
  /** The whistle waits until this share of the involved players is in place. */
  arrivalQuantile: 0.8,
  settleMs: 120,
  /** [shortest, longest] stoppage; only the taker's own run can extend it. */
  setupMs: {
    throw_in: [700, 2_250],
    goal_kick: [900, 1_800],
    corner: [1_400, 2_600],
    penalty: [1_800, 2_600],
    free_kick: [1_500, 2_600],
    midfield_free_kick: [900, 1_700],
    quick_free_kick: [620, 1_000],
  } as Record<RestartKind, readonly [number, number]>,
  /**
   * logic.md 25.9 T10: once in place, everybody stands still this long before
   * the referee whistles and the kick is taken (ms of presentation time).
   */
  holdMs: {
    throw_in: 300,
    goal_kick: 500,
    // Whistled restarts: still a moment, whistle 0.7 s before the kick, kick (T11).
    corner: 1_400,
    penalty: 1_700,
    free_kick: 1_600,
    midfield_free_kick: 1_100,
    quick_free_kick: 0,
  } as Record<RestartKind, number>,
  /** logic.md 25.9 T12: the taker's run-up before a set kick. */
  runUp: {
    /** Metres behind the ball for a kicker with no power... */
    minMeters: 1.8,
    /** ...plus this much at kickingPower 100. */
    powerMeters: 2.2,
    penaltyExtraMeters: 0.8,
    /** Each run-up is this much longer or shorter at most (share). */
    variation: 0.15,
    /** Approach angle off the kick line, toward the kicking foot. */
    sideDegrees: 28,
    speedMps: 6.2,
    maxMs: 900,
  },
  /** Speed a player keeps when play resumes before he has arrived. */
  carryOverSpeed: 9,
  throwIn: {
    /** Nobody else of either team stays this close to the throw. */
    clearRadius: 25,
    markGap: 2.8,
    minThrow: 4,
    maxThrow: 23,
    /** Long throws only this close to the opponent's goal line. */
    longDepth: 27,
    longReach: 44,
    longChance: 0.22,
    /** Used instead when every short option is marked tightly. */
    longChanceCrowded: 0.6,
    crowdedGap: 3.2,
    /** logic.md 25.49 BC4: a defender this close to the throw's line, and what it costs (points). */
    laneGap: 3,
    lanePenalty: 14,
  },
  goalKick: {
    /** A short option needs this much room and a clear line. */
    freeGap: 8,
    laneGap: 4,
    shortReach: 38,
    /** Share of short goal kicks = 1 − (directness − base) × slope − press. */
    directnessBase: 0.42,
    directnessSlope: 1.15,
    /** Opponents this close to the goal line count as a press. */
    pressDepth: 34,
    pressPlayers: 3,
    pressPenalty: 0.28,
    longMinDepth: 46,
    longMaxDepth: 64,
  },
  freeKick: {
    /** Laws of the game: 9.15 m ≈ 13.5 units across, 8.7 along; rounded. */
    opponentDistance: 11,
  },
  shortCorner: { freeGap: 7, chance: 0.2 },
});

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const lerp = (from: number, to: number, share: number) => from + (to - from) * share;
const distance = (a: RestartPoint, b: RestartPoint) => Math.hypot(a.x - b.x, a.y - b.y);

/** Pitch units per metre across (x) and along (y) the pitch. */
const UNITS_PER_METRE = { x: 100 / 68, y: 100 / 105 };

/**
 * logic.md 25.9 T12: where the taker waits for the whistle: behind the ball,
 * opposite the kick, a little toward his kicking foot. Stronger kickers take a
 * longer run-up; `random` (0–1) varies each one.
 */
export function getRunUpSpot(input: {
  spot: RestartPoint;
  aim: RestartPoint;
  kickingPower: number;
  isPenalty: boolean;
  foot: "left" | "right";
  random: number;
}): RestartPoint {
  const balance = RESTART_BALANCE.runUp;
  const toAim = {
    x: (input.aim.x - input.spot.x) / UNITS_PER_METRE.x,
    y: (input.aim.y - input.spot.y) / UNITS_PER_METRE.y,
  };
  const length = Math.hypot(toAim.x, toAim.y) || 1;
  const back = { x: -toAim.x / length, y: -toAim.y / length };
  const angle = ((input.foot === "right" ? 1 : -1) * balance.sideDegrees * Math.PI) / 180;
  const approach = {
    x: back.x * Math.cos(angle) - back.y * Math.sin(angle),
    y: back.x * Math.sin(angle) + back.y * Math.cos(angle),
  };
  const metres =
    (balance.minMeters +
      (balance.powerMeters * clamp(input.kickingPower, 0, 100)) / 100 +
      (input.isPenalty ? balance.penaltyExtraMeters : 0)) *
    (1 - balance.variation + 2 * balance.variation * clamp(input.random, 0, 1));
  return {
    x: clamp(input.spot.x + approach.x * metres * UNITS_PER_METRE.x, -1.5, 101.5),
    y: clamp(input.spot.y + approach.y * metres * UNITS_PER_METRE.y, -1.5, 101.5),
  };
}

/** T12: how long the run-up from where the taker stands to the ball takes. */
export function getRunUpMs(from: RestartPoint, spot: RestartPoint) {
  const metres = Math.hypot(
    (spot.x - from.x) / UNITS_PER_METRE.x,
    (spot.y - from.y) / UNITS_PER_METRE.y,
  );
  return Math.round(
    Math.min(RESTART_BALANCE.runUp.maxMs, (metres / RESTART_BALANCE.runUp.speedMps) * 1000),
  );
}
const inPitch = (point: RestartPoint): RestartPoint => ({
  x: clamp(point.x, 4, 96),
  y: clamp(point.y, 6, 94),
});

function nearestGap(point: RestartPoint, players: RestartPlayer[]) {
  return Math.min(99, ...players.map((player) => distance(player.position, point)));
}

function distanceToLine(point: RestartPoint, from: RestartPoint, to: RestartPoint) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const lengthSquared = dx * dx + dy * dy;
  if (lengthSquared < 0.01) return distance(point, from);
  const share = clamp(((point.x - from.x) * dx + (point.y - from.y) * dy) / lengthSquared, 0, 1);
  return distance(point, { x: from.x + dx * share, y: from.y + dy * share });
}

// ---------------------------------------------------------------------------
// Running to the position
// ---------------------------------------------------------------------------

/** How far a player gets during the stoppage, and the speed he leaves it with. */
export function getRestartRunStep(input: {
  from: RestartPoint;
  target: RestartPoint;
  durationMs: number;
  /** Taker and ball must be together at the spot when the ball is played. */
  isTaker: boolean;
}): { position: RestartPoint; velocity: RestartPoint; arrived: boolean } {
  const gap = distance(input.from, input.target);
  const reach = (RESTART_BALANCE.runSpeed * Math.max(0, input.durationMs)) / 1000;
  if (input.isTaker || gap <= reach) {
    return { position: { ...input.target }, velocity: { x: 0, y: 0 }, arrived: true };
  }
  const heading = {
    x: (input.target.x - input.from.x) / gap,
    y: (input.target.y - input.from.y) / gap,
  };
  return {
    position: { x: input.from.x + heading.x * reach, y: input.from.y + heading.y * reach },
    velocity: {
      x: heading.x * RESTART_BALANCE.carryOverSpeed,
      y: heading.y * RESTART_BALANCE.carryOverSpeed,
    },
    arrived: false,
  };
}

/** Length of the stoppage from the distances the involved players have to run. */
export function getRestartSetupDurationMs(input: {
  kind: RestartKind;
  runs: Array<{ distance: number; isTaker: boolean }>;
}) {
  const balance = RESTART_BALANCE;
  const [shortest, longest] = balance.setupMs[input.kind];
  const others = input.runs
    .filter((run) => !run.isTaker)
    .map((run) => run.distance)
    .sort((left, right) => left - right);
  const typicalRun = others.length
    ? others[Math.min(others.length - 1, Math.floor(others.length * balance.arrivalQuantile))]
    : 0;
  const takerRun = Math.max(0, ...input.runs.filter((run) => run.isTaker).map((run) => run.distance));
  const takerMs = (takerRun / balance.takerSpeed) * 1000;
  const wanted = Math.max((typicalRun / balance.runSpeed) * 1000, takerMs) + balance.settleMs;
  return Math.round(Math.max(clamp(wanted, shortest, longest), takerMs));
}

/**
 * Pairs players with slots: closest pairs first, then two players swap whenever
 * that spares one of them a long run. Surplus players or slots stay free.
 */
export function assignNearestSlots<P extends { id: number; position: RestartPoint }, S extends RestartPoint>(
  players: P[],
  slots: S[],
): Array<{ player: P; slot: S }> {
  const pairs = players
    .flatMap((player) =>
      slots.map((slot, slotIndex) => ({
        player,
        slot,
        slotIndex,
        gap: distance(player.position, slot),
      })),
    )
    .sort(
      (left, right) =>
        left.gap - right.gap || left.player.id - right.player.id || left.slotIndex - right.slotIndex,
    );
  const usedPlayers = new Set<number>();
  const usedSlots = new Set<number>();
  const result: Array<{ player: P; slot: S }> = [];
  pairs.forEach((pair) => {
    if (usedPlayers.has(pair.player.id) || usedSlots.has(pair.slotIndex)) return;
    usedPlayers.add(pair.player.id);
    usedSlots.add(pair.slotIndex);
    result.push({ player: pair.player, slot: pair.slot });
  });
  const cost = (player: P, slot: S) => distance(player.position, slot) ** 2;
  for (let round = 0, improved = true; improved && round < 6; round += 1) {
    improved = false;
    for (let a = 0; a < result.length; a += 1) {
      for (let b = a + 1; b < result.length; b += 1) {
        const [left, right] = [result[a], result[b]];
        const now = cost(left.player, left.slot) + cost(right.player, right.slot);
        const swapped = cost(left.player, right.slot) + cost(right.player, left.slot);
        if (swapped + 0.01 >= now) continue;
        [left.slot, right.slot] = [right.slot, left.slot];
        improved = true;
      }
    }
  }
  return result;
}

function nearestPlayers(players: RestartPlayer[], spot: RestartPoint, count: number, within = 99) {
  return players
    .map((player) => ({ player, gap: distance(player.position, spot) }))
    .filter((item) => item.gap <= within)
    .sort((left, right) => left.gap - right.gap || left.player.id - right.player.id)
    .slice(0, count)
    .map((item) => item.player);
}

// ---------------------------------------------------------------------------
// T1: throw-in
// ---------------------------------------------------------------------------

/**
 * Only a few players react: three options (short, down the line, inside and
 * back), a marker for each and one defender covering. Each job goes to whoever
 * is closest to it right now; centre backs and the far flank stay where they
 * are. Anybody else standing in the way moves out of the zone, and the rest is
 * left out of the map and keeps the team shape. Near the opponent's goal line
 * up to three attackers wait in the box for a long throw.
 */
export function planThrowIn(input: {
  spot: RestartPoint;
  direction: -1 | 1;
  attackers: RestartPlayer[];
  defenders: RestartPlayer[];
  takerId: number;
}): Map<number, RestartAssignment> {
  const balance = RESTART_BALANCE.throwIn;
  const { spot, direction } = input;
  const inward = spot.x < 50 ? 1 : -1;
  const plan = new Map<number, RestartAssignment>([
    [input.takerId, { target: { x: spot.x, y: spot.y }, role: "taker" }],
  ]);
  const outfield = input.attackers.filter(
    (player) => player.id !== input.takerId && player.role !== "GK",
  );
  const defenders = input.defenders.filter((player) => player.role !== "GK");
  const goalY = direction < 0 ? 4 : 96;
  const isDeep = Math.abs(spot.y - goalY) <= balance.longDepth;
  const isFarFlank = (player: RestartPlayer) => (player.anchor.x - 50) * inward > 16;
  // Close to goal the strikers attack the box instead of coming short.
  const staysAway = (player: RestartPlayer) =>
    player.role === "CB" || isFarFlank(player) || (isDeep && player.role === "ST");
  const fillJobs = <S extends RestartPoint>(players: RestartPlayer[], jobs: S[]) => {
    const available = players.filter((player) => !staysAway(player));
    const reserves = nearestPlayers(
      players.filter((player) => !available.includes(player)),
      spot,
      Math.max(0, jobs.length - available.length),
    );
    return assignNearestSlots([...available, ...reserves], jobs);
  };
  // Next to a goal line there is no room along the touchline: the option that
  // would end up beside another one comes further inside.
  const noRoomAhead = Math.max(0, 16 - ((goalY - spot.y) * direction - 2));
  const noRoomBehind = Math.max(0, 9 - ((spot.y - (100 - goalY)) * direction - 2));
  const slots: RestartPoint[] = [
    { x: spot.x + inward * (10 + noRoomAhead * 0.7), y: spot.y + direction * 2 },
    { x: spot.x + inward * 8, y: spot.y + direction * 16 },
    { x: spot.x + inward * (16 + noRoomBehind * 0.5), y: spot.y - direction * 9 },
  ].map(inPitch);
  const options = fillJobs(outfield, slots);
  options.forEach(({ player, slot }) => plan.set(player.id, { target: slot, role: "support" }));

  // Just outside the 22-unit circle round the thrower (≈ 24 units): he covers
  // the second ball without adding to the crowd.
  const coverSlot = inPitch({ x: spot.x + inward * 20, y: spot.y + direction * 13 });
  fillJobs(defenders, [
    ...options.map(({ slot }) => ({
      ...inPitch({
        x: slot.x + inward * balance.markGap * 0.45,
        y: slot.y + direction * balance.markGap * 0.9,
      }),
      role: "marker" as const,
    })),
    { ...coverSlot, role: "cover" as const },
  ]).forEach(({ player, slot }) =>
    plan.set(player.id, { target: { x: slot.x, y: slot.y }, role: slot.role }),
  );

  // Whoever happens to stand there without a job leaves the zone.
  [...outfield, ...defenders].forEach((player) => {
    const gap = distance(player.position, spot);
    if (plan.has(player.id) || gap >= balance.clearRadius) return;
    const away =
      gap < 1
        ? { x: inward, y: 0 }
        : {
            x: Math.max(0.25, ((player.position.x - spot.x) * inward) / gap) * inward,
            y: (player.position.y - spot.y) / gap,
          };
    const length = Math.hypot(away.x, away.y);
    plan.set(player.id, {
      target: inPitch({
        x: spot.x + (away.x / length) * (balance.clearRadius + 2),
        y: spot.y + (away.y / length) * (balance.clearRadius + 2),
      }),
      role: "rest",
    });
  });

  if (!isDeep) return plan;

  // Long throw possible: forwards without another job wait in the box.
  const boxSlots: RestartPoint[] = [
    { x: 50 - inward * 7, y: goalY - direction * 8 },
    { x: 50, y: goalY - direction * 11.5 },
    { x: 50 + inward * 8, y: goalY - direction * 9 },
  ];
  const targets = assignNearestSlots(
    nearestPlayers(
      outfield.filter(
        (player) =>
          plan.get(player.id)?.role !== "support" && ["ST", "AM", "W"].includes(player.role),
      ),
      { x: 50, y: goalY - direction * 10 },
      boxSlots.length,
    ),
    boxSlots,
  );
  targets.forEach(({ player, slot }) => plan.set(player.id, { target: slot, role: "box" }));
  assignNearestSlots(
    nearestPlayers(
      defenders.filter((player) => !["marker", "cover"].includes(plan.get(player.id)?.role ?? "")),
      { x: 50, y: goalY - direction * 8 },
      targets.length,
    ),
    targets.map(({ slot }) => ({
      x: slot.x + (slot.x < 50 ? 0.8 : -0.8),
      y: clamp(slot.y + direction * 1.8, 5, 95),
    })),
  ).forEach(({ player, slot }) => plan.set(player.id, { target: slot, role: "marker" }));
  return plan;
}

export type ThrowInOption = {
  kind: "short" | "line" | "back" | "long";
  receiverId: number;
  target: RestartPoint;
};

/** Which option the thrower picks from where the players really are. */
export function chooseThrowIn(input: {
  spot: RestartPoint;
  direction: -1 | 1;
  attackers: RestartPlayer[];
  defenders: RestartPlayer[];
  takerId: number;
  random: () => number;
  /** logic.md 25.49 BC4: the thrower saw this run into the room. */
  run?: { playerId: number; space: RestartPoint; bonus: number } | null;
  /** BC4: with men moving across each other he does not throw through one of them. */
  checksLane?: boolean;
}): ThrowInOption | null {
  const balance = RESTART_BALANCE.throwIn;
  const { spot, direction } = input;
  const outfield = input.attackers.filter(
    (player) => player.id !== input.takerId && player.role !== "GK",
  );
  const defenders = input.defenders.filter((player) => player.role !== "GK");
  const goalY = direction < 0 ? 4 : 96;
  const getLanePenalty = (target: RestartPoint, gap: number) =>
    input.checksLane &&
    defenders.some(
      (defender) =>
        distance(defender.position, spot) < gap - 2 &&
        distanceToLine(defender.position, spot, target) < balance.laneGap,
    )
      ? balance.lanePenalty
      : 0;
  const options = outfield
    .map((player) => {
      const gap = distance(player.position, spot);
      // He comes to the ball, so the throw meets him a step earlier.
      const step = Math.min(2.2, gap * 0.16);
      const run = input.run?.playerId === player.id ? input.run : null;
      const target = run
        ? inPitch(run.space)
        : inPitch({
            x: player.position.x + ((spot.x - player.position.x) / Math.max(0.1, gap)) * step,
            y: player.position.y + ((spot.y - player.position.y) / Math.max(0.1, gap)) * step,
          });
      const freedom = nearestGap(target, defenders);
      const progress = (target.y - spot.y) * direction;
      return { player, target, gap, freedom, progress, bonus: (run?.bonus ?? 0) - getLanePenalty(target, gap) };
    })
    .filter((item) => item.gap >= balance.minThrow && item.gap <= balance.maxThrow)
    .map((item) => ({
      ...item,
      score:
        Math.min(item.freedom, 8) * 3 +
        item.progress * 0.3 -
        Math.abs(item.gap - 10) * 0.5 +
        item.bonus +
        input.random() * 3,
    }))
    .sort((left, right) => right.score - left.score || left.player.id - right.player.id);
  const best = options[0] ?? null;

  if (Math.abs(spot.y - goalY) <= balance.longDepth) {
    const boxTargets = outfield.filter(
      (player) =>
        Math.abs(player.position.y - goalY) <= 17 && Math.abs(player.position.x - 50) <= 22,
    );
    const inReach = boxTargets.filter(
      (player) => Math.abs(player.position.x - spot.x) <= balance.longReach + 8,
    );
    const crowded = !best || best.freedom < balance.crowdedGap;
    const chance = crowded ? balance.longChanceCrowded : balance.longChance;
    if (inReach.length && boxTargets.length >= 2 && input.random() < chance) {
      // The far post costs the throw its pace.
      const value = (player: RestartPlayer) =>
        (player.aerial ?? 0) - Math.max(0, Math.abs(player.position.x - spot.x) - 34) * 2;
      const receiver = [...inReach].sort(
        (left, right) => value(right) - value(left) || left.id - right.id,
      )[0];
      const inward = spot.x < 50 ? 1 : -1;
      return {
        kind: "long",
        receiverId: receiver.id,
        target: {
          x: spot.x + inward * Math.min(balance.longReach, Math.abs(receiver.position.x - spot.x)),
          y: clamp(
            receiver.position.y,
            Math.min(goalY - direction * 6, goalY - direction * 13),
            Math.max(goalY - direction * 6, goalY - direction * 13),
          ),
        },
      };
    }
  }

  if (best) {
    return {
      kind: best.progress >= 6 ? "line" : best.progress <= -5 ? "back" : "short",
      receiverId: best.player.id,
      target: best.target,
    };
  }
  // Nobody came: throw it toward the nearest team-mate, who has to run for it.
  const nearest = nearestPlayers(outfield, spot, 1)[0];
  if (!nearest) return null;
  const gap = Math.max(0.1, distance(nearest.position, spot));
  const reach = clamp(gap * 0.7, balance.minThrow, balance.maxThrow);
  return {
    kind: "short",
    receiverId: nearest.id,
    target: inPitch({
      x: spot.x + ((nearest.position.x - spot.x) / gap) * reach,
      y: spot.y + ((nearest.position.y - spot.y) / gap) * reach,
    }),
  };
}

// ---------------------------------------------------------------------------
// T2: goal kick
// ---------------------------------------------------------------------------

/**
 * Centre backs split next to the box, full backs wide, one midfielder in
 * front; the opponents stay outside the box and step up with their pressing.
 */
export function planGoalKick(input: {
  spot: RestartPoint;
  direction: -1 | 1;
  attackers: RestartPlayer[];
  defenders: RestartPlayer[];
  takerId: number;
  /** 0–1 pressing intensity of the side without the ball. */
  pressing: number;
}): Map<number, RestartAssignment> {
  const { direction } = input;
  const ownGoalY = direction < 0 ? 96 : 4;
  const at = (depth: number) => ownGoalY + direction * depth;
  const plan = new Map<number, RestartAssignment>([
    [input.takerId, { target: { x: input.spot.x, y: input.spot.y }, role: "taker" }],
  ]);
  const squad = input.attackers.filter(
    (player) => player.id !== input.takerId && player.role !== "GK",
  );
  const place = (players: RestartPlayer[], slots: RestartPoint[], role: RestartRole) =>
    assignNearestSlots(players, slots).forEach(({ player, slot }) =>
      plan.set(player.id, { target: inPitch(slot), role }),
    );
  const byRole = (...roles: string[]) => squad.filter((player) => roles.includes(player.role));

  const centreBacks = byRole("CB");
  place(
    centreBacks,
    centreBacks.length >= 3
      ? [{ x: 26, y: at(13) }, { x: 50, y: at(19) }, { x: 74, y: at(13) }]
      : [{ x: 28, y: at(13) }, { x: 72, y: at(13) }],
    "support",
  );
  place(byRole("FB"), [{ x: 9, y: at(27) }, { x: 91, y: at(27) }], "support");
  const midfield = byRole("DM", "CM").sort(
    (left, right) =>
      Math.abs(left.anchor.y - ownGoalY) - Math.abs(right.anchor.y - ownGoalY) ||
      left.id - right.id,
  );
  midfield.forEach((player, index) =>
    plan.set(player.id, {
      target: inPitch(
        index === 0
          ? { x: lerp(player.anchor.x, 50, 0.6), y: at(29) }
          : { x: lerp(player.anchor.x, 50, 0.1), y: at(index === 1 ? 37 : 43) },
      ),
      role: "support",
    }),
  );
  squad
    .filter((player) => !plan.has(player.id))
    .forEach((player) =>
      plan.set(player.id, {
        target: inPitch({
          x: player.role === "ST" ? lerp(player.anchor.x, 50, 0.3) : player.anchor.x,
          y: at(player.role === "ST" ? 61 : player.role === "W" ? 55 : 50),
        }),
        role: "rest",
      }),
    );

  const pressing = clamp((input.pressing - 0.3) / 0.45, 0, 1);
  const lines = {
    front: at(lerp(42, 21, pressing)),
    middle: at(lerp(54, 38, pressing)),
    back: at(lerp(69, 58, pressing)),
  };
  input.defenders.forEach((player) => {
    if (player.role === "GK") return;
    const line = ["ST", "W", "AM"].includes(player.role)
      ? lines.front
      : ["DM", "CM"].includes(player.role)
        ? lines.middle
        : lines.back;
    plan.set(player.id, {
      target: inPitch({ x: lerp(player.anchor.x, 50, 0.14), y: line }),
      role: "cover",
    });
  });
  return plan;
}

export type GoalKickOption = {
  kind: "short" | "long";
  receiverId: number;
  target: RestartPoint;
};

/** Short to a free defender when that is on, otherwise long into the air. */
export function chooseGoalKick(input: {
  spot: RestartPoint;
  direction: -1 | 1;
  attackers: RestartPlayer[];
  defenders: RestartPlayer[];
  takerId: number;
  /** 0–1 directness of the side taking it. */
  directness: number;
  random: () => number;
}): GoalKickOption | null {
  const balance = RESTART_BALANCE.goalKick;
  const { spot, direction } = input;
  const ownGoalY = direction < 0 ? 96 : 4;
  const depthOf = (point: RestartPoint) => (point.y - ownGoalY) * direction;
  const squad = input.attackers.filter(
    (player) => player.id !== input.takerId && player.role !== "GK",
  );
  const opponents = input.defenders.filter((player) => player.role !== "GK");
  const rolePreference: Record<string, number> = { CB: 6, FB: 3, DM: 2, CM: 0 };
  const short = squad
    .filter((player) => player.role in rolePreference)
    .map((player) => ({
      player,
      gap: distance(player.position, spot),
      freedom: nearestGap(player.position, opponents),
      lane: Math.min(
        99,
        ...opponents.map((opponent) => distanceToLine(opponent.position, spot, player.position)),
      ),
    }))
    .filter(
      (item) =>
        item.gap <= balance.shortReach &&
        item.freedom >= balance.freeGap &&
        item.lane >= balance.laneGap,
    )
    .sort(
      (left, right) =>
        rolePreference[right.player.role] +
          Math.min(right.freedom, 20) * 0.4 -
          (rolePreference[left.player.role] + Math.min(left.freedom, 20) * 0.4) ||
        left.player.id - right.player.id,
    )[0];
  const pressers = opponents.filter(
    (player) => depthOf(player.position) <= balance.pressDepth,
  ).length;
  const shortShare = clamp(
    1 -
      Math.max(0, input.directness - balance.directnessBase) * balance.directnessSlope -
      (pressers >= balance.pressPlayers ? balance.pressPenalty : 0),
    0.1,
    0.98,
  );
  if (short && input.random() < shortShare) {
    return {
      kind: "short",
      receiverId: short.player.id,
      target: { x: short.player.position.x, y: short.player.position.y },
    };
  }

  const forwards = squad.filter((player) => ["ST", "AM", "W"].includes(player.role));
  const targetMan = [...(forwards.length ? forwards : squad)].sort(
    (left, right) =>
      (right.aerial ?? 0) +
        (right.role === "ST" ? 10 : 0) -
        ((left.aerial ?? 0) + (left.role === "ST" ? 10 : 0)) || left.id - right.id,
  )[0];
  if (!targetMan) return null;
  return {
    kind: "long",
    receiverId: targetMan.id,
    target: {
      x: clamp(targetMan.position.x + (input.random() - 0.5) * 6, 12, 88),
      y:
        ownGoalY +
        direction *
          clamp(depthOf(targetMan.position), balance.longMinDepth, balance.longMaxDepth),
    },
  };
}

// ---------------------------------------------------------------------------
// Free kick away from goal
// ---------------------------------------------------------------------------

/**
 * Two short options next to the taker, opponents retire the required distance;
 * everybody else keeps the team shape.
 */
export function planMidfieldFreeKick(input: {
  spot: RestartPoint;
  direction: -1 | 1;
  attackers: RestartPlayer[];
  defenders: RestartPlayer[];
  takerId: number;
}): Map<number, RestartAssignment> {
  const { spot, direction } = input;
  const plan = new Map<number, RestartAssignment>([
    [input.takerId, { target: { x: spot.x, y: spot.y }, role: "taker" }],
  ]);
  const inward = spot.x < 50 ? 1 : -1;
  assignNearestSlots(
    nearestPlayers(
      input.attackers.filter((player) => player.id !== input.takerId && player.role !== "GK"),
      spot,
      2,
    ),
    [
      inPitch({ x: spot.x + inward * 13, y: spot.y - direction * 4 }),
      inPitch({ x: spot.x - inward * 10, y: spot.y - direction * 9 }),
    ],
  ).forEach(({ player, slot }) => plan.set(player.id, { target: slot, role: "support" }));

  const required = RESTART_BALANCE.freeKick.opponentDistance;
  input.defenders.forEach((player) => {
    const gap = distance(player.position, spot);
    if (gap >= required || player.role === "GK") return;
    // Retires straight away from the ball, at least level with it, goal-side.
    const away =
      gap < 0.5
        ? { x: 0, y: direction }
        : { x: (player.position.x - spot.x) / gap, y: (player.position.y - spot.y) / gap };
    if (away.y * direction < 0.2) away.y = direction * 0.6;
    const length = Math.hypot(away.x, away.y);
    plan.set(player.id, {
      target: inPitch({
        x: spot.x + (away.x / length) * (required + 1),
        y: spot.y + (away.y / length) * (required + 1),
      }),
      role: "cover",
    });
  });
  return plan;
}

// ---------------------------------------------------------------------------
// T6: penalty
// ---------------------------------------------------------------------------

/**
 * Everybody but taker and goalkeeper waits outside the box: five attackers and
 * six defenders on its edge ready to attack a rebound, the others stay back
 * against the counter or up for it. No two players share a slot.
 */
export function planPenalty(input: {
  spot: RestartPoint;
  direction: -1 | 1;
  attackers: RestartPlayer[];
  defenders: RestartPlayer[];
  takerId: number;
  keeperId: number | null;
}): Map<number, RestartAssignment> {
  const { direction, spot } = input;
  const goalY = direction < 0 ? 4 : 96;
  const at = (depth: number) => goalY - direction * depth;
  const plan = new Map<number, RestartAssignment>([
    [input.takerId, { target: { x: spot.x, y: spot.y }, role: "taker" }],
  ]);
  const place = (players: RestartPlayer[], slots: RestartPoint[], role: RestartRole) =>
    assignNearestSlots(players, slots).forEach(({ player, slot }) =>
      plan.set(player.id, { target: inPitch(slot), role }),
    );
  const rank = (players: RestartPlayer[], order: string[]) =>
    [...players].sort(
      (left, right) =>
        (order.indexOf(left.role) + 1 || 99) - (order.indexOf(right.role) + 1 || 99) ||
        left.id - right.id,
    );

  const attackers = rank(
    input.attackers.filter((player) => player.id !== input.takerId && player.role !== "GK"),
    ["ST", "W", "AM", "CM", "FB", "DM", "CB"],
  );
  place(
    attackers.slice(0, 5),
    [
      { x: 25, y: at(21) },
      { x: 37, y: at(22.5) },
      { x: 50, y: at(26) },
      { x: 63, y: at(22.5) },
      { x: 75, y: at(21) },
    ],
    "box",
  );
  place(
    attackers.slice(5),
    [
      { x: 36, y: at(52) },
      { x: 64, y: at(52) },
      { x: 50, y: at(58) },
      { x: 50, y: at(42) },
    ],
    "rest",
  );

  const defenders = rank(
    input.defenders.filter((player) => player.id !== input.keeperId && player.role !== "GK"),
    ["CB", "FB", "DM", "CM", "AM", "W", "ST"],
  );
  place(
    defenders.slice(0, 6),
    [
      { x: 19, y: at(20) },
      { x: 31, y: at(20.5) },
      { x: 43.5, y: at(24) },
      { x: 56.5, y: at(24) },
      { x: 69, y: at(20.5) },
      { x: 81, y: at(20) },
    ],
    "marker",
  );
  place(
    defenders.slice(6),
    [
      { x: 44, y: at(34) },
      { x: 58, y: at(36) },
      { x: 34, y: at(47) },
      { x: 60, y: at(49) },
    ],
    "cover",
  );
  return plan;
}

// ---------------------------------------------------------------------------
// T3: short corner
// ---------------------------------------------------------------------------

/** A short corner is played when the man offering himself is left alone. */
export function shouldPlayShortCorner(input: {
  option: RestartPoint | null;
  defenders: RestartPlayer[];
  random: () => number;
  /** logic.md 25.49 BC1: the two of them agreed on it. */
  chance?: number;
}) {
  if (!input.option) return false;
  const free = nearestGap(
    input.option,
    input.defenders.filter((player) => player.role !== "GK"),
  );
  const balance = RESTART_BALANCE.shortCorner;
  return free >= balance.freeGap && input.random() < (input.chance ?? balance.chance);
}
