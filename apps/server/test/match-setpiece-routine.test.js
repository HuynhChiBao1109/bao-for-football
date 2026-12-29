const path = require("node:path");
process.env.NODE_PATH = path.resolve(__dirname, "..");
require("node:module").Module._initPaths();
require("ts-node/register");

// logic.md 25.49 BC1–BC5: set-piece routines.
const test = require("node:test");
const assert = require("node:assert/strict");
const { EMatchEvent } = require("../src/modules/match/enums");
const R = require("../src/modules/match/match-setpiece-routine.util.ts");
const { toClientMatchSnapshot } = require("../src/modules/match/match-client-snapshot.util.ts");
const { chooseThrowIn } = require("../src/modules/match/match-restart.util.ts");
const { createBatchMatchup } = require("../src/modules/match/simulation-lab/sim-batch.ts");
const {
  createSimReplay,
  hashMatchSnapshot,
  replayMatch,
} = require("../src/modules/match/simulation-lab/sim-runner.ts");
const { generateNextMatchTick } = require("../src/modules/match/match-simulation.util.ts");
const { buildEngineHistory } = require("../src/modules/match/match-history.util.ts");

function seededRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const man = (id, role, overrides = {}) => ({
  id, role, aerial: 65, finish: 65, pace: 70, strength: 70, awareness: 70, ...overrides,
});
const picture = (overrides = {}) => ({
  side: "home",
  ball: { x: 4, y: 4 },
  taker: { delivery: 75, vision: 75 },
  box: [
    man(1, "CB", { aerial: 82, pace: 62 }),
    man(2, "ST", { aerial: 78, finish: 82, pace: 80 }),
    man(3, "CM", { strength: 80 }),
    man(4, "ST", { aerial: 70, pace: 88 }),
  ],
  rest: [man(5, "CM", { finish: 80 }), man(6, "FB"), man(7, "FB"), man(8, "CB", { finish: 99 })],
  shortOptionId: 9,
  markers: [1, 2, 3, 4].map((attackerId) => ({
    player: man(20 + attackerId, "CB", { aerial: 72 }),
    attackerId,
  })),
  zonal: [6.5, 0, 4, -5].map((offset, index) => ({ player: man(30 + index, "FB"), offset })),
  ...overrides,
});
const plan = (overrides = {}, seed = 1, restart = "corner") =>
  R.planCornerRoutine({ ...picture(overrides), restart, seed, random: seededRandom(seed) });
const plans = (overrides, restart, count = 1500) =>
  Array.from({ length: count }, (_, seed) => plan(overrides, seed + 1, restart));
const share = (list, kind) => list.filter((item) => item.kind === kind).length / list.length;

test("BC1: all five corner routines are played, none of them always", () => {
  const list = plans();
  ["near_post", "far_post", "block", "edge", "short"].forEach((kind) => {
    const value = share(list, kind);
    assert.ok(value > 0.04 && value < 0.6, `${kind} ${value}`);
  });
  assert.ok(new Set(list.map((item) => item.mainId)).size >= 4, "not always the same man");
});

test("BC1: the taker, the headers and the defence shift the choice", () => {
  assert.ok(
    share(plans({ taker: { delivery: 92, vision: 75 } }), "far_post") >
      share(plans({ taker: { delivery: 50, vision: 75 } }), "far_post") + 0.05,
    "a good foot plays the long ball",
  );
  const markedBy = (aerial) =>
    picture().markers.map((item) => ({ ...item, player: { ...item.player, aerial } }));
  assert.ok(
    share(plans({ markers: markedBy(92) }), "block") >
      share(plans({ markers: markedBy(55) }), "block") + 0.05,
    "a strong marker is blocked",
  );
  const shooters = (finish) => picture().rest.map((player) => ({ ...player, finish }));
  assert.ok(
    share(plans({ rest: shooters(90) }), "edge") > share(plans({ rest: shooters(48) }), "edge") + 0.05,
    "a shooter is used",
  );
  const nearGuard = (aerial) =>
    picture().zonal.map((item) => (item.offset > 2 ? { ...item, player: { ...item.player, aerial } } : item));
  assert.ok(
    share(plans({ zonal: nearGuard(50) }), "near_post") >
      share(plans({ zonal: nearGuard(95) }), "near_post") + 0.04,
    "a weak near post is attacked",
  );
});

test("BC2: enough men stay back, and a centre back is never the shooter", () => {
  assert.equal(share(plans({ rest: [man(5, "CM"), man(6, "FB")] }), "edge"), 0);
  plans().filter((item) => item.kind === "edge").forEach((item) => assert.notEqual(item.mainId, 8));
  assert.equal(R.planCornerRoutine({ ...picture({ box: [] }), restart: "corner", seed: 1, random: () => 0.5 }), null);
});

test("BC2: decoys finish their run, the late man does not, the blocker holds his ground", () => {
  for (const ball of [{ x: 4, y: 4 }, { x: 96, y: 4 }]) {
    const near = ball.x < 50 ? -1 : 1;
    const box = [1, 2, 3, 4].map((id) => ({ id, position: { x: 50 + id, y: 18 } }));
    const base = { restart: "corner", side: "home", mainId: 1, secondId: null, blockerId: null, target: { x: 50, y: 13 }, seed: 5 };
    const flick = R.getRoutineRuns({ routine: { ...base, kind: "near_post", secondId: 2 }, ball, box });
    assert.deepEqual(flick.get(1), base.target);
    const flickTarget = R.getFlickTarget({ ...base, kind: "near_post" }, ball);
    assert.ok((flickTarget.x - 50) * near < 0, "the flick goes to the far post");
    const left = Math.hypot(flick.get(2).x - flickTarget.x, flick.get(2).y - flickTarget.y);
    assert.ok(left > 1.5, "he arrives after the ball");
    const block = R.getRoutineRuns({ routine: { ...base, kind: "block", blockerId: 3 }, ball, box });
    assert.deepEqual(block.get(3), box[2].position);
    // Somebody without a job waits at the edge of the box for the second ball.
    const goalY = base.side === "home" ? 4 : 96;
    const waits = (runs, ids) => ids.some((id) => Math.abs(Math.abs(runs.get(id).y - goalY) - 17) < 0.01);
    const free = (...jobs) => box.map((item) => item.id).filter((id) => !jobs.includes(id));
    assert.ok(waits(block, free(1, 3)));
    const far = R.getRoutineRuns({ routine: { ...base, kind: "far_post" }, ball, box });
    assert.ok(waits(far, free(1)));
    const start = R.getRoutineStartSlots({ ...base, kind: "far_post" }, ball).get(1);
    assert.ok((start.x - 50) * near < 0, "he starts beyond the far post");
  }
});

test("BC3: free kicks use near post, far post and second line, never a block or a short one", () => {
  const list = plans({}, "free_kick");
  ["near_post", "far_post", "edge"].forEach((kind) => assert.ok(share(list, kind) > 0.1, kind));
  assert.equal(share(list, "block") + share(list, "short"), 0);
  const depth = (kind) => {
    const own = list.filter((item) => item.kind === kind);
    return own.reduce((sum, item) => sum + item.target.y - 4, 0) / own.length;
  };
  assert.ok(depth("edge") > depth("near_post") + 2);
});

test("BC5: good readers see it more often; neither the best nor the worst is certain", () => {
  const at = (awareness, takerVision = 70) => R.getRoutineReadChance({ awareness, takerVision });
  assert.ok(at(92) > at(70) && at(70) > at(50));
  assert.ok(at(70, 95) < at(70, 50), "a clever taker hides it");
  assert.ok(at(100, 0) < 1 && at(0, 100) > 0);
  const routine = plan();
  const reads = (awareness) =>
    Array.from({ length: 800 }, (_, id) =>
      R.readsRoutine({ routine, defender: { id, awareness }, takerVision: 70 }),
    ).filter(Boolean).length;
  assert.ok(reads(92) > reads(50) + 150);
  assert.ok(R.getMarkerFollowShare({ isRead: true, isBlocked: false }) > R.getMarkerFollowShare({ isRead: false, isBlocked: false }));
  const points = (isRead, isBlocked) => R.getRoutineDuelPoints({ isRead, isBlocked });
  assert.ok(points(true, false) > 0 && points(false, false) < 0 && points(true, true) < points(false, false));
});

test("BC2: a strong blocker succeeds more often, the flick reaches a better header more often", () => {
  const block = (blockerStrength, markerStrength, isRead = false) =>
    R.getBlockChance({ blockerStrength, markerStrength, isRead });
  assert.ok(block(90, 60) > block(60, 90));
  assert.ok(block(75, 75, true) < block(75, 75));
  assert.ok(block(200, 0) < 1 && block(0, 200, true) > 0);
  const reach = (secondAerial, defenderAerial) => R.getFlickReachChance({ secondAerial, defenderAerial });
  assert.ok(reach(90, 60) > reach(60, 90));
  assert.ok(reach(500, 0) < 1 && reach(0, 500) > 0);
  assert.ok(R.getFlickChance(95) > R.getFlickChance(45) && R.getFlickChance(100) < 1);
});

const throwPlan = (seed, awareness = 75, markerAwareness = 70) =>
  R.planThrowInRoutine({
    side: "home",
    spot: { x: 4, y: 50 },
    options: [
      { id: 1, awareness, slot: { x: 14, y: 48 } },
      { id: 2, awareness, slot: { x: 12, y: 34 } },
      { id: 3, awareness, slot: { x: 20, y: 59 } },
    ],
    markers: [
      { id: 11, awareness: markerAwareness, attackerId: 1 },
      { id: 12, awareness: markerAwareness, attackerId: 2 },
    ],
    takerVision: 70,
    seed,
    random: seededRandom(seed),
  });
const throwPlans = (...args) => Array.from({ length: 1200 }, (_, seed) => throwPlan(seed + 1, ...args));

test("BC4: one man leaves the room, another comes into it; better readers do it more often", () => {
  const list = throwPlans().filter(Boolean);
  assert.ok(list.length > 300 && list.length < 1100, `${list.length}`);
  assert.equal(new Set(list.map((item) => item.kind)).size, 2);
  const gap = (left, right) => Math.hypot(left.x - right.x, left.y - right.y);
  list.forEach((item) => {
    const slot = (id) => item.slots.find((entry) => entry.id === id).target;
    assert.notEqual(item.decoyId, item.runnerId);
    assert.ok(gap(slot(item.decoyId), item.space) > 6, "the decoy is away from the room");
    assert.ok(gap(slot(item.runnerId), item.space) < 7, "the runner can get there during the throw");
    const marker = slot(item.markerId);
    assert.ok(
      item.markerFollows
        ? gap(marker, slot(item.decoyId)) < gap(marker, item.space)
        : gap(marker, item.space) < gap(marker, slot(item.decoyId)),
      "the marker goes along or keeps the room",
    );
  });
  assert.ok(throwPlans(92).filter(Boolean).length > throwPlans(48).filter(Boolean).length + 100);
  const follows = (markerAwareness) => {
    const own = throwPlans(75, markerAwareness).filter(Boolean);
    return own.filter((item) => item.markerFollows).length / own.length;
  };
  assert.ok(follows(48) > follows(92) + 0.2, "poor readers are dragged away");
});

test("BC4: the thrower plays the run into the room, and not through a defender", () => {
  const spot = { x: 4, y: 50 };
  const player = (id, x, y) => ({ id, role: "CM", position: { x, y }, anchor: { x, y } });
  const attackers = [player(1, 4, 50), player(2, 12, 40), player(3, 21, 50)];
  const choose = (seed, extra, defenders = [player(11, 40, 40)]) =>
    chooseThrowIn({ spot, direction: -1, attackers, defenders, takerId: 1, random: seededRandom(seed), ...extra });
  const space = { x: 12, y: 45 };
  const withRun = choose(1, { run: { playerId: 2, space, bonus: 20 } });
  assert.equal(withRun.receiverId, 2);
  assert.deepEqual(withRun.target, space);
  // He stands in the way of the free man; the other one has a marker on his toes.
  const inLane = [player(11, 8, 45), player(12, 21, 47)];
  const count = (extra) =>
    Array.from({ length: 200 }, (_, seed) => choose(seed, extra, inLane)).filter((item) => item.receiverId === 2).length;
  assert.ok(count({}) > 100 && count({ checksLane: true }) < count({}) - 50, `${count({})} ${count({ checksLane: true })}`);
});

// --- whole matches ----------------------------------------------------------

const matches = [0, 1, 2, 3, 4, 5].map((index) => {
  const { home, away, simulationSeed } = createBatchMatchup({ matches: 200, seed: 20261216 }, index);
  const replay = createSimReplay({ home, away, simulationSeed });
  return { replay, ...replayMatch(replay) };
});
const withRoutine = matches.flatMap(({ replay, timeline }) =>
  timeline.flatMap((snapshot, index) =>
    snapshot.setPieceRoutine && index > 0 && timeline[index + 1]
      ? [{ replay, timeline, index, snapshot, next: timeline[index + 1] }]
      : [],
  ),
);

test("BC1–BC4 in a match: the routine is agreed at the set-up and its man gets the corner", () => {
  const corners = withRoutine.filter((item) => item.snapshot.highlight.event === EMatchEvent.CORNER_KICK);
  assert.ok(corners.length >= 5, `${corners.length} corners`);
  corners.forEach(({ snapshot, next }) => {
    const routine = snapshot.setPieceRoutine;
    assert.equal(routine.side, snapshot.possession);
    assert.equal(next.highlight.event === EMatchEvent.PASS || next.highlight.event === EMatchEvent.INTERCEPTION, true);
    if (next.highlight.event === EMatchEvent.PASS && routine.kind !== "short") {
      assert.equal(next.highlight.secondaryPlayerId, routine.mainId);
    }
    const goalY = snapshot.possession === "home" ? 4 : 96;
    const own = snapshot.possession === "home" ? snapshot.homePlayers : snapshot.awayPlayers;
    const inBox = own.filter((player) => Math.abs((player.targetY ?? player.y) - goalY) < 30).length;
    assert.ok(own.length - inBox >= 3, "goalkeeper and at least two others stay back");
  });
  const restarts = new Set(withRoutine.map((item) => item.snapshot.setPieceRoutine.restart));
  assert.ok(restarts.has("throw_in") && restarts.has("free_kick"));
});

test("the plan is never sent to the clients", () => {
  assert.equal("setPieceRoutine" in toClientMatchSnapshot(withRoutine[0].snapshot), false);
});

test("same seed, same match; a restart resumed from a stored frame goes on identically", () => {
  assert.deepEqual(replayMatch(matches[0].replay).frameHashes, matches[0].frameHashes);
  withRoutine.slice(0, 12).forEach(({ replay, timeline, index, next }) => {
    const stored = JSON.parse(JSON.stringify(timeline.slice(0, index + 1)));
    const latest = stored[index];
    const result = generateNextMatchTick({
      previousTicks: stored,
      homeLineup: latest.homePlayers,
      awayLineup: latest.awayPlayers,
      homeTeamId: replay.homeTeamId,
      simulationSeed: replay.simulationSeed,
      substitutions: latest.substitutions ?? null,
      assuredWin: replay.assuredWin ?? null,
    });
    assert.equal(hashMatchSnapshot(result.snapshot), hashMatchSnapshot(next));
  });
});
