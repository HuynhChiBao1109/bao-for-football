/**
 * logic.md 25.49: set-piece routines. Before a corner, a crossed free kick or a
 * throw-in the whole side agrees on one routine from the picture in front of it
 * (who takes it, who heads the ball well, how the opponents stand). The routine
 * hands out the jobs: who the ball is meant for, who drags a marker away, who
 * blocks, who arrives late. Defenders read it, each with his own chance.
 *
 * Pure: points, ratings and a caller-supplied random source. The set-piece
 * modules turn players into the ratings below and the answers into targets.
 */
export type RoutinePoint = { x: number; y: number };

export type RoutinePlayer = {
  id: number;
  role: string;
  /** Aerial rating of his job here (attack or defence), about 40–100. */
  aerial: number;
  finish: number;
  /** Mean of speed and acceleration. */
  pace: number;
  /** Balance (blocking and being blocked). */
  strength: number;
  /** Reading the game: attack awareness for the attackers, defence awareness for the others. */
  awareness: number;
};

export type CornerRoutineKind =
  /** A quick man attacks the near post and heads it on to the far post. */
  | "near_post"
  /** The near side is emptied, the best header attacks the far post. */
  | "far_post"
  /** A team-mate stands in the marker's way, the best header comes free in the middle. */
  | "block"
  /** Everybody runs in, the ball goes back to a shooter at the edge of the box. */
  | "edge"
  /** Two against one at the corner flag. */
  | "short";

export type ThrowInRoutineKind =
  /** The near option walks his marker inside, another comes short into the room. */
  | "come_short"
  /** The man down the line comes short with his marker, another runs in behind. */
  | "down_the_line";

export type CornerRoutine = {
  restart: "corner" | "free_kick";
  kind: CornerRoutineKind;
  side: "home" | "away";
  /** The man the ball is meant for. */
  mainId: number;
  /** near_post: he waits for the flick at the far post. */
  secondId: number | null;
  /** block: who stands in the way of the marker of `mainId`. */
  blockerId: number | null;
  /** Where the ball is meant to come down. */
  target: RoutinePoint;
  /** Tick it was agreed on: every later roll of this routine is seeded on it. */
  seed: number;
};

export type ThrowInRoutine = {
  restart: "throw_in";
  kind: ThrowInRoutineKind;
  side: "home" | "away";
  decoyId: number;
  runnerId: number;
  /** The decoy's marker, and whether he goes along. */
  markerId: number | null;
  markerFollows: boolean;
  /** The room the decoy leaves. */
  space: RoutinePoint;
  /** Where the men involved wait for the throw. */
  slots: Array<{ id: number; target: RoutinePoint }>;
  seed: number;
};

export type SetPieceRoutine = CornerRoutine | ThrowInRoutine;

export const ROUTINE_BALANCE = Object.freeze({
  /** BC1: weight of each corner routine in an even picture. */
  corner: { near_post: 0.9, far_post: 0.8, block: 1.35, edge: 0.95, short: 1.4 },
  /** BC3: ...and of each kind of crossed free kick. */
  freeKick: { near_post: 0.9, far_post: 0.8, edge: 1.1 },
  /** BC1: how sharply the better routine wins: a taker who reads nothing / everything. */
  sharpnessPoor: 0.7,
  sharpnessGood: 1.6,
  /** BC1: rating points that make a header twice or so as likely to be the chosen man. */
  mainSpread: 7,
  mainFinish: 0.3,
  /** BC2: at least this many outfield players stay back against the counter. */
  minimumRest: 2,
  /** BC1: a short corner is really played this often when the man is free. */
  shortPlayed: 0.85,
  /** BC2: how far along his run a late man is when the ball comes down. */
  lateShare: 0.55,
  /** BC2: where the man for the second ball waits (units from the goal line). */
  secondBallDepth: 17,
  /** BC1: metres-free scatter of the delivery (units), × 1.4 for the worst taker, × 0.6 for the best. */
  scatter: 1.6,
  /** BC5: chance that a defender reads the routine. */
  readBase: 0.3,
  readAwareness: 0.55,
  readDisguise: -0.2,
  readMin: 0.1,
  readMax: 0.88,
  /** BC5: how far a marker follows his man's run when he read it / when he did not. */
  followRead: 1,
  followFooled: 0.6,
  /** BC5: how far a zonal defender steps towards the ball: read / not. */
  stepRead: 0.42,
  stepFooled: 0.18,
  /** BC5: points in the aerial duel for the defender who read it / who did not / who was blocked. */
  duelRead: 5,
  duelFooled: -16,
  duelBlocked: -20,
  /** BC2: chance that a block works, and how far the blocked marker still gets. */
  blockBase: 0.55,
  blockStrength: 0.006,
  blockReadPenalty: 0.25,
  followBlocked: 0.35,
  /** BC2: near post: chance that the first man heads it on instead of at goal. */
  flickBase: 0.35,
  flickSkill: 0.3,
  /** BC2: chance that the second man gets to the flick. */
  flickReachBase: 0.36,
  flickReachAerial: 0.006,
  flickReachMin: 0.12,
  flickReachMax: 0.62,
  /** BC3 / BC5: chance added for the header when the man against him read the cross / did not. */
  freeKickRead: -0.04,
  freeKickFooled: 0.15,
  /** BC4: chance that two men start a routine at a throw. */
  throwBase: 0.3,
  throwAwareness: 0.4,
  /** BC4: points for the thrower who saw the run (chooseThrowIn's scale). */
  throwBonus: 4,
});

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const clamp01 = (value: number) => clamp(value, 0, 1);
const lerp = (from: number, to: number, share: number) => from + (to - from) * share;

/** 0–1 from a 0–100 rating: 45 sees nothing, 95 everything. */
export function getRoutineQuality(rating: number) {
  return clamp01((rating - 45) / 50);
}

/** One roll per routine, player and purpose: the same in every frame and in a replay. */
export function getRoutineRoll(seed: number, playerId: number, purpose: number) {
  let state = (Math.imul(seed | 0, 73856093) ^ Math.imul(playerId | 0, 19349663) ^ Math.imul(purpose, 83492791)) >>> 0;
  state = (state + 0x6d2b79f5) >>> 0;
  let mixed = Math.imul(state ^ (state >>> 15), state | 1);
  mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
  return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
}

/** Offsets from the middle: positive = the side the ball comes from. Depth from the goal line. */
function createFrame(input: { side: "home" | "away"; ball: RoutinePoint }) {
  const goalY = input.side === "home" ? 4 : 96;
  const direction = input.side === "home" ? -1 : 1;
  const nearSign = input.ball.x < 50 ? -1 : 1;
  return (offset: number, depth: number): RoutinePoint => ({
    x: clamp(50 + nearSign * offset, 5, 95),
    y: clamp(goalY - direction * depth, 5, 95),
  });
}

const byRating = (rate: (player: RoutinePlayer) => number) =>
  (left: RoutinePlayer, right: RoutinePlayer) => rate(right) - rate(left) || left.id - right.id;

type RoutinePicture = {
  side: "home" | "away";
  ball: RoutinePoint;
  taker: { delivery: number; vision: number };
  /** Attackers who go into the box. */
  box: RoutinePlayer[];
  /** Attackers who stay out of it. */
  rest: RoutinePlayer[];
  shortOptionId: number | null;
  /** Defenders marking a man, with who he is. */
  markers: Array<{ player: RoutinePlayer; attackerId: number }>;
  /** Defenders holding a zone, with its offset from the middle (positive = near side). */
  zonal: Array<{ player: RoutinePlayer; offset: number }>;
};

/** BC1: one of the good men, the better one more often: not the same header every time. */
function pickMain(players: RoutinePlayer[], rate: (player: RoutinePlayer) => number, random: () => number) {
  const best = Math.max(...players.map(rate));
  const weights = players.map((player) => 2 ** ((rate(player) - best) / ROUTINE_BALANCE.mainSpread));
  let roll = random() * weights.reduce((sum, weight) => sum + weight, 0);
  return players.find((_player, index) => (roll -= weights[index]) < 0) ?? players[0];
}

type RoutineJobs = Pick<CornerRoutine, "mainId" | "secondId" | "blockerId">;

/** BC1: what each routine is worth against this defence, and who does which job. */
export function rateCornerRoutines(
  picture: RoutinePicture,
  restart: CornerRoutine["restart"] = "corner",
  random: () => number = () => 0,
): Array<{ kind: CornerRoutineKind; weight: number; jobs: RoutineJobs }> {
  const balance = ROUTINE_BALANCE;
  const headers = [...picture.box].sort(byRating((player) => player.aerial));
  if (!headers.length) return [];
  // A header is worth what he does with it, so finishing counts a little too.
  const best = pickMain(
    headers,
    (player) => player.aerial + (player.finish - 60) * balance.mainFinish,
    random,
  );
  const delivery = getRoutineQuality(picture.taker.delivery);
  const zoneAerial = (side: 1 | -1) => {
    const zone = picture.zonal.filter((item) => item.offset * side > 2);
    return zone.length ? Math.max(...zone.map((item) => item.player.aerial)) : best.aerial - 12;
  };
  const edgeOver = (own: number, other: number) => clamp01(0.5 + (own - other) / 40);
  const base = restart === "corner" ? balance.corner : { ...balance.freeKick, block: 0, short: 0 };
  const noJobs = { secondId: null, blockerId: null };
  const options: Array<{ kind: CornerRoutineKind; weight: number; jobs: RoutineJobs }> = [];

  // Near post: a quick man against whoever guards that zone; an easier ball to hit.
  const quickness = (player: RoutinePlayer) => player.aerial * 0.4 + player.pace * 0.6;
  const flicker = pickMain([...picture.box].sort(byRating(quickness)), quickness, random);
  const second = headers.find((player) => player !== flicker) ?? null;
  options.push({
    kind: "near_post",
    weight:
      base.near_post *
      (0.55 + 0.9 * getRoutineQuality(flicker.pace)) *
      (0.5 + edgeOver(flicker.aerial, zoneAerial(1))),
    jobs: { ...noJobs, mainId: flicker.id, secondId: second?.id ?? null },
  });
  // Far post: a long ball, so it takes a good foot.
  options.push({
    kind: "far_post",
    weight:
      base.far_post * (0.45 + 1.1 * delivery) * (0.5 + edgeOver(best.aerial, zoneAerial(-1))),
    jobs: { ...noJobs, mainId: best.id },
  });
  // Block: worth it when their best marker is on our best header.
  const marker = picture.markers.find((item) => item.attackerId === best.id)?.player ?? null;
  const blocker = headers
    .filter((player) => player !== best)
    .sort(byRating((player) => player.strength - player.aerial * 0.3))[0];
  if (marker && blocker && picture.box.length >= 3) {
    options.push({
      kind: "block",
      weight:
        base.block *
        (0.4 + 1.2 * edgeOver(marker.aerial, best.aerial)) *
        (0.6 + 0.8 * edgeOver(blocker.strength, marker.strength)),
      jobs: { mainId: best.id, secondId: null, blockerId: blocker.id },
    });
  }
  // Edge of the box: a shooter, and enough men left behind him.
  const shooter = (
    picture.rest.length > balance.minimumRest
      ? picture.rest.filter((player) => player.role !== "CB")
      : []
  ).sort(byRating((player) => player.finish))[0];
  if (shooter) {
    options.push({
      kind: "edge",
      weight:
        base.edge *
        (0.3 + 1.3 * getRoutineQuality(shooter.finish)) *
        clamp((picture.markers.length + picture.zonal.length) / 8, 0.5, 1.3),
      jobs: { ...noJobs, mainId: shooter.id },
    });
  }
  if (picture.shortOptionId != null) {
    options.push({
      kind: "short",
      // The weaker he is at crossing, the better the two of them do it on the ground.
      weight: base.short * (0.6 + 0.8 * getRoutineQuality(picture.taker.vision)) * (1.3 - 0.6 * delivery),
      jobs: { ...noJobs, mainId: best.id },
    });
  }
  return options.filter((option) => option.weight > 0);
}

const LANDING: Record<CornerRoutineKind, { offset: number; depth: number }> = {
  near_post: { offset: 6.5, depth: 8.5 },
  far_post: { offset: -7, depth: 9.5 },
  block: { offset: 0, depth: 10 },
  edge: { offset: 5, depth: 18.5 },
  // Not free after all: a ball into the middle.
  short: { offset: 0, depth: 9.5 },
};
/** BC3: a free kick comes in flatter and closer; the one for the second line still drops inside the box. */
const FREE_KICK_LANDING: Partial<Record<CornerRoutineKind, { offset: number; depth: number }>> = {
  near_post: { offset: 5, depth: 7.3 },
  far_post: { offset: -5.5, depth: 7.8 },
  edge: { offset: 0, depth: 11.5 },
};

/** BC1 / BC3: the side agrees on one routine; the better reader picks the better one more often. */
export function planCornerRoutine(
  input: RoutinePicture & {
    restart: CornerRoutine["restart"];
    seed: number;
    random: () => number;
  },
): CornerRoutine | null {
  const balance = ROUTINE_BALANCE;
  const options = rateCornerRoutines(input, input.restart, input.random);
  if (!options.length) return null;
  const sharpness = lerp(
    balance.sharpnessPoor,
    balance.sharpnessGood,
    getRoutineQuality(input.taker.vision),
  );
  const weights = options.map((option) => option.weight ** sharpness);
  let roll = input.random() * weights.reduce((sum, weight) => sum + weight, 0);
  const picked =
    options.find((_option, index) => (roll -= weights[index]) < 0) ?? options[options.length - 1];
  const scatter = balance.scatter * lerp(1.4, 0.6, getRoutineQuality(input.taker.delivery));
  const landing =
    (input.restart === "free_kick" ? FREE_KICK_LANDING[picked.kind] : undefined) ??
    LANDING[picked.kind];
  const at = createFrame(input);
  return {
    restart: input.restart,
    kind: picked.kind,
    side: input.side,
    ...picked.jobs,
    target: at(
      landing.offset + (input.random() * 2 - 1) * scatter,
      landing.depth + (input.random() * 2 - 1) * scatter * 0.6,
    ),
    seed: input.seed,
  };
}

/** BC2: where the men with a job wait before the kick (the others take the usual places). */
export function getRoutineStartSlots(
  routine: CornerRoutine,
  ball: RoutinePoint,
): Map<number, RoutinePoint> {
  const at = createFrame({ side: routine.side, ball });
  const slots = new Map<number, RoutinePoint>();
  switch (routine.kind) {
    case "near_post":
      slots.set(routine.mainId, at(1.5, 15.5));
      if (routine.secondId != null) slots.set(routine.secondId, at(-6, 13));
      break;
    case "far_post":
      slots.set(routine.mainId, at(-10.5, 16));
      break;
    case "block":
      slots.set(routine.mainId, at(-3, 16.5));
      // Beside the place his marker takes, on the way to the ball.
      if (routine.blockerId != null) slots.set(routine.blockerId, at(-0.8, 14));
      break;
    case "edge":
      slots.set(routine.mainId, at(7, routine.restart === "free_kick" ? 21 : 25));
      break;
    default:
  }
  return slots;
}

/** BC2: everybody's run while the ball is in the air. The decoys go at once, the late men arrive after it. */
export function getRoutineRuns(input: {
  routine: CornerRoutine;
  ball: RoutinePoint;
  box: Array<{ id: number; position: RoutinePoint }>;
}): Map<number, RoutinePoint> {
  const { routine } = input;
  const at = createFrame({ side: routine.side, ball: input.ball });
  const late = (from: RoutinePoint, to: RoutinePoint) => ({
    x: lerp(from.x, to.x, ROUTINE_BALANCE.lateShare),
    y: lerp(from.y, to.y, ROUTINE_BALANCE.lateShare),
  });
  const runs = new Map<number, RoutinePoint>([[routine.mainId, routine.target]]);
  const spots = {
    near_post: [at(-1, 9), at(3, 13), at(-10, 12), at(8, 15)],
    far_post: [at(5.5, 7.5), at(0, 7.5), at(9, 11), at(2, 14)],
    block: [at(6, 8), at(-7, 8.5), at(8, 13), at(-9, 14)],
    edge: [at(4, 7), at(-1, 7), at(-6.5, 8), at(9, 10), at(-9, 12)],
    short: [at(5.5, 8), at(-6, 9), at(7, 13), at(-8, 14)],
  }[routine.kind];
  // One man without a job stays at the edge of the box for the second ball.
  const depthOf = (point: RoutinePoint) => Math.abs(point.y - (routine.side === "home" ? 4 : 96));
  const spare = input.box.filter(
    (player) => ![routine.mainId, routine.secondId, routine.blockerId].includes(player.id),
  );
  const waiting =
    routine.kind !== "edge" && spare.length >= 2
      ? [...spare].sort(
          (left, right) => depthOf(right.position) - depthOf(left.position) || left.id - right.id,
        )[0]
      : null;
  if (waiting) runs.set(waiting.id, at(3, ROUTINE_BALANCE.secondBallDepth));
  let next = 0;
  [...input.box]
    .sort((left, right) => left.id - right.id)
    .forEach((player) => {
      if (player.id === routine.mainId || player.id === waiting?.id) return;
      if (player.id === routine.secondId) {
        runs.set(player.id, late(player.position, at(-6, 7)));
      } else if (player.id === routine.blockerId) {
        // He holds his ground in the marker's way.
        runs.set(player.id, player.position);
      } else {
        const spot = spots[next % spots.length];
        // The first two are the decoys; whoever comes after them arrives late.
        runs.set(player.id, next < 2 ? spot : late(player.position, spot));
        next += 1;
      }
    });
  return runs;
}

/** BC5: chance that this defender sees what is coming; a taker with vision hides it better. */
export function getRoutineReadChance(input: { awareness: number; takerVision: number }) {
  const balance = ROUTINE_BALANCE;
  return clamp(
    balance.readBase +
      balance.readAwareness * getRoutineQuality(input.awareness) +
      balance.readDisguise * getRoutineQuality(input.takerVision),
    balance.readMin,
    balance.readMax,
  );
}

export function readsRoutine(input: {
  routine: SetPieceRoutine;
  defender: { id: number; awareness: number };
  takerVision: number;
}) {
  return (
    getRoutineRoll(input.routine.seed, input.defender.id, 1) <
    getRoutineReadChance({ awareness: input.defender.awareness, takerVision: input.takerVision })
  );
}

/** BC2: chance that the blocker keeps the marker away from the best header. */
export function getBlockChance(input: {
  blockerStrength: number;
  markerStrength: number;
  isRead: boolean;
}) {
  const balance = ROUTINE_BALANCE;
  return clamp(
    balance.blockBase +
      (input.blockerStrength - input.markerStrength) * balance.blockStrength -
      (input.isRead ? balance.blockReadPenalty : 0),
    0.08,
    0.88,
  );
}

/** BC5: how far a marker goes along with his man's run (0–1). */
export function getMarkerFollowShare(input: { isRead: boolean; isBlocked: boolean }) {
  const balance = ROUTINE_BALANCE;
  if (input.isBlocked) return balance.followBlocked;
  return input.isRead ? balance.followRead : balance.followFooled;
}

/** BC5: what reading the routine is worth to the defender who goes up for the ball (points). */
export function getRoutineDuelPoints(input: { isRead: boolean; isBlocked: boolean }) {
  const balance = ROUTINE_BALANCE;
  if (input.isBlocked) return balance.duelBlocked;
  return input.isRead ? balance.duelRead : balance.duelFooled;
}

/** BC2: near post: does he head it on, and does the second man get there? */
export function getFlickChance(awareness: number) {
  return ROUTINE_BALANCE.flickBase + ROUTINE_BALANCE.flickSkill * getRoutineQuality(awareness);
}

export function getFlickReachChance(input: { secondAerial: number; defenderAerial: number }) {
  const balance = ROUTINE_BALANCE;
  return clamp(
    balance.flickReachBase +
      (input.secondAerial - input.defenderAerial) * balance.flickReachAerial,
    balance.flickReachMin,
    balance.flickReachMax,
  );
}

/** BC2: where a flick from the near post comes down. */
export function getFlickTarget(routine: CornerRoutine, ball: RoutinePoint): RoutinePoint {
  return createFrame({ side: routine.side, ball })(-5.5, 7);
}

// ---------------------------------------------------------------------------
// BC4: throw-in
// ---------------------------------------------------------------------------

type ThrowInMan = { id: number; awareness: number; slot: RoutinePoint };

/** BC4: chance that the two of them have something arranged. */
export function getThrowInRoutineChance(input: { decoyAwareness: number; runnerAwareness: number }) {
  return (
    ROUTINE_BALANCE.throwBase +
    ROUTINE_BALANCE.throwAwareness *
      getRoutineQuality((input.decoyAwareness + input.runnerAwareness) / 2)
  );
}

/**
 * BC4: one of the three men called to the throw takes his marker away, another
 * comes into the room. The marker decides: he goes along, or he stays in the
 * room and leaves the decoy free.
 */
export function planThrowInRoutine(input: {
  side: "home" | "away";
  spot: RoutinePoint;
  /** The men called to the throw with the places the usual plan gives them. */
  options: ThrowInMan[];
  /** Their markers: who marks whom. */
  markers: Array<{ id: number; awareness: number; attackerId: number }>;
  takerVision: number;
  seed: number;
  random: () => number;
}): ThrowInRoutine | null {
  const direction = input.side === "home" ? -1 : 1;
  const inward = input.spot.x < 50 ? 1 : -1;
  const at = (across: number, along: number): RoutinePoint => ({
    x: clamp(input.spot.x + inward * across, 4, 96),
    y: clamp(input.spot.y + direction * along, 7, 93),
  });
  const along = (man: ThrowInMan) => (man.slot.y - input.spot.y) * direction;
  const options = [...input.options].sort((left, right) => along(right) - along(left));
  if (options.length < 3) return null;
  const [high, near, low] = options;
  // Next to a goal line the places are squeezed: nothing to arrange there.
  if (along(high) < 12 || along(low) > -5) return null;
  const kind: ThrowInRoutineKind =
    input.random() < 0.5 + (getRoutineQuality(near.awareness) - getRoutineQuality(high.awareness)) * 0.3
      ? "down_the_line"
      : "come_short";
  const decoy = kind === "come_short" ? near : high;
  const runner = kind === "come_short" ? high : near;
  if (
    input.random() >=
    getThrowInRoutineChance({
      decoyAwareness: decoy.awareness,
      runnerAwareness: runner.awareness,
    })
  ) {
    return null;
  }
  const space = kind === "come_short" ? at(8, 4.5) : at(5.5, 10.5);
  const decoySlot = kind === "come_short" ? at(17, 2.5) : at(9.5, -1);
  const runnerSlot = kind === "come_short" ? at(8.5, 11.4) : at(11, 9);
  const marker = input.markers.find((item) => item.attackerId === decoy.id) ?? null;
  const runnerMarker = input.markers.find((item) => item.attackerId === runner.id) ?? null;
  // BC5: he reads it → he keeps the room, and the decoy is the free man.
  const markerFollows =
    marker != null &&
    getRoutineRoll(input.seed, marker.id, 1) >=
      getRoutineReadChance({ awareness: marker.awareness, takerVision: input.takerVision });
  const goalSide = (point: RoutinePoint): RoutinePoint => ({
    x: clamp(point.x + inward * 1.3, 4, 96),
    y: clamp(point.y + direction * 2.6, 7, 93),
  });
  // He keeps the room without standing on the toes of the man who marks the runner.
  const staySlot = kind === "come_short" ? at(10.2, 6.8) : at(4.8, 13.4);
  return {
    restart: "throw_in",
    kind,
    side: input.side,
    decoyId: decoy.id,
    runnerId: runner.id,
    markerId: marker?.id ?? null,
    markerFollows,
    space,
    slots: [
      { id: decoy.id, target: decoySlot },
      { id: runner.id, target: runnerSlot },
      ...(marker ? [{ id: marker.id, target: markerFollows ? goalSide(decoySlot) : staySlot }] : []),
      ...(runnerMarker ? [{ id: runnerMarker.id, target: goalSide(runnerSlot) }] : []),
    ],
    seed: input.seed,
  };
}
