const path = require("node:path");
process.env.NODE_PATH = path.resolve(__dirname, "..");
require("node:module").Module._initPaths();
require("ts-node/register");

const test = require("node:test");
const assert = require("node:assert/strict");
const { EMatchEvent } = require("../src/modules/match/enums");
const {
  RESTART_BALANCE,
  assignNearestSlots,
  chooseGoalKick,
  chooseThrowIn,
  getRestartRunStep,
  getRestartSetupDurationMs,
  getRunUpMs,
  getRunUpSpot,
  planGoalKick,
  planMidfieldFreeKick,
  planPenalty,
  planThrowIn,
  shouldPlayShortCorner,
} = require("../src/modules/match/match-restart.util.ts");
const { createBatchMatchup } = require("../src/modules/match/simulation-lab/sim-batch.ts");
const {
  createSimReplay,
  replayMatch,
} = require("../src/modules/match/simulation-lab/sim-runner.ts");

// logic.md 25.9 (T1–T3, T6): nobody is placed on his restart position, players
// run there. Home attacks toward y = 4 (direction -1), away toward y = 96.

const NEAR = 22;
const CROWD_LIMIT = 4;
const TEAM_GAP = 7;

const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const share = (items, accept) => items.filter(accept).length / Math.max(1, items.length);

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

// 4-3-3 of the side attacking toward y = 4; the other side is its mirror image.
const FORMATION = [
  ["GK", 50, 92],
  ["FB", 14, 72],
  ["CB", 38, 76],
  ["CB", 62, 76],
  ["FB", 86, 72],
  ["CM", 28, 56],
  ["DM", 50, 62],
  ["CM", 72, 56],
  ["W", 16, 36],
  ["ST", 50, 30],
  ["W", 84, 36],
];

function team({ firstId, attacksUp, shift = { x: 0, y: 0 }, squeeze = null }) {
  return FORMATION.map(([role, x, y], index) => {
    const anchor = attacksUp ? { x, y } : { x: 100 - x, y: 100 - y };
    const position = { x: anchor.x + shift.x, y: anchor.y + shift.y };
    if (squeeze && role !== "GK") {
      position.x += (squeeze.x - position.x) * squeeze.share;
      position.y += (squeeze.y - position.y) * squeeze.share;
    }
    return { id: firstId + index, role, anchor, position, aerial: role === "ST" ? 80 : 60 };
  });
}

const targetOf = (plan, player) => plan.get(player.id)?.target ?? player.position;

function minimumGap(points) {
  let gap = 99;
  points.forEach((point, index) =>
    points.slice(index + 1).forEach((other) => {
      gap = Math.min(gap, distance(point, other));
    }),
  );
  return gap;
}

// --- running to the position -----------------------------------------------

test("a player runs at most runSpeed during the stoppage and keeps running", () => {
  const step = getRestartRunStep({
    from: { x: 20, y: 50 },
    target: { x: 80, y: 50 },
    durationMs: 1000,
    isTaker: false,
  });
  assert.equal(step.arrived, false);
  assert.ok(Math.abs(step.position.x - (20 + RESTART_BALANCE.runSpeed)) < 1e-9);
  assert.ok(step.velocity.x > 0);
});

test("a player who is close enough arrives and stands still", () => {
  const step = getRestartRunStep({
    from: { x: 20, y: 50 },
    target: { x: 25, y: 50 },
    durationMs: 1000,
    isTaker: false,
  });
  assert.deepEqual(step, { position: { x: 25, y: 50 }, velocity: { x: 0, y: 0 }, arrived: true });
});

test("the stoppage follows the distances, inside its limits", () => {
  const duration = (gap) =>
    getRestartSetupDurationMs({
      kind: "corner",
      runs: Array.from({ length: 10 }, () => ({ distance: gap, isTaker: false })),
    });
  const [shortest, longest] = RESTART_BALANCE.setupMs.corner;
  assert.equal(duration(0), shortest);
  assert.ok(duration(22) > shortest && duration(22) < longest);
  assert.equal(duration(90), longest);
});

test("only the taker can extend the stoppage, and he never exceeds his own speed", () => {
  Object.keys(RESTART_BALANCE.setupMs).forEach((kind) => {
    const durationMs = getRestartSetupDurationMs({ kind, runs: [{ distance: 60, isTaker: true }] });
    assert.ok(
      60 / (durationMs / 1000) <= RESTART_BALANCE.takerSpeed + 0.05,
      `${kind}: ${durationMs} ms for 60 units`,
    );
  });
});

test("slots go to whoever is close; crossing runs are swapped", () => {
  const players = [
    { id: 1, position: { x: 40, y: 50 } },
    { id: 2, position: { x: 50, y: 50 } },
  ];
  const slots = [
    { x: 48, y: 50 },
    { x: 90, y: 50 },
  ];
  const result = assignNearestSlots(players, slots);
  assert.equal(result.find((item) => item.player.id === 1).slot.x, 48);
  assert.equal(result.find((item) => item.player.id === 2).slot.x, 90);
});

// --- T1: throw-in ------------------------------------------------------------

function throwInSituation({ spot, direction, crowded = false }) {
  const attacksUp = direction < 0;
  const squeeze = crowded ? { x: spot.x, y: spot.y, share: 0.55 } : null;
  const shift = { x: spot.x < 50 ? -6 : 6, y: 0 };
  const attackers = team({ firstId: 1, attacksUp, shift, squeeze });
  const defenders = team({ firstId: 101, attacksUp: !attacksUp, shift, squeeze });
  const taker = attackers
    .filter((player) => !["GK", "CB"].includes(player.role))
    .sort((left, right) => distance(left.position, spot) - distance(right.position, spot))[0];
  const input = { spot, direction, attackers, defenders, takerId: taker.id };
  return { ...input, plan: planThrowIn(input) };
}

const THROW_INS = [2, 98].flatMap((x) =>
  [6, 12, 25, 40, 55, 70, 85, 94].flatMap((y) =>
    [-1, 1].flatMap((direction) =>
      [false, true].map((crowded) => ({ spot: { x, y }, direction, crowded })),
    ),
  ),
);
const describeThrow = ({ spot, direction, crowded }) =>
  `throw at ${spot.x},${spot.y} direction ${direction}${crowded ? " from a crowd" : ""}`;

test("T1: at most four players of each side end up around the throw", () => {
  THROW_INS.forEach((item) => {
    const { spot, attackers, defenders, plan } = throwInSituation(item);
    [attackers, defenders].forEach((side) => {
      const close = side.filter(
        (player) =>
          player.role !== "GK" &&
          plan.get(player.id)?.role !== "box" &&
          distance(targetOf(plan, player), spot) <= NEAR,
      );
      assert.ok(close.length <= CROWD_LIMIT, `${describeThrow(item)}: ${close.length} players`);
    });
  });
});

test("T1: three options in different directions, seven units apart", () => {
  THROW_INS.forEach((item) => {
    const { spot, attackers, plan } = throwInSituation(item);
    const options = attackers.filter((player) => plan.get(player.id)?.role === "support");
    const points = options.map((player) => plan.get(player.id).target);
    assert.equal(options.length, 3, describeThrow(item));
    assert.ok(minimumGap([spot, ...points]) >= TEAM_GAP, describeThrow(item));
    const progress = points.map((point) => (point.y - spot.y) * item.direction);
    if (spot.y >= 25 && spot.y <= 75) {
      assert.ok(Math.max(...progress) > 8, `${describeThrow(item)}: nobody down the line`);
      assert.ok(Math.min(...progress) < -5, `${describeThrow(item)}: nobody behind the ball`);
    }
  });
});

test("T1: centre backs and the far flank are not called to the touchline", () => {
  THROW_INS.filter((item) => !item.crowded).forEach((item) => {
    const { spot, attackers, defenders, plan } = throwInSituation(item);
    [...attackers, ...defenders].forEach((player) => {
      const isFar = ["FB", "W"].includes(player.role) && Math.abs(player.anchor.x - spot.x) > 60;
      if (player.role !== "CB" && !isFar) return;
      const target = targetOf(plan, player);
      assert.ok(
        distance(target, spot) > NEAR,
        `${describeThrow(item)}: ${player.role} ${player.id} comes over`,
      );
      if (isFar) assert.ok((target.x - 50) * (player.anchor.x - 50) > 0, describeThrow(item));
    });
  });
});

test("T1: the nearest players come, measured from where they are now", () => {
  const spot = { x: 2, y: 50 };
  const attackers = team({ firstId: 1, attacksUp: true });
  const defenders = team({ firstId: 101, attacksUp: false });
  // The right winger has wandered inside; the left central midfielder is far away.
  const striker = attackers[9];
  striker.position = { x: 13, y: 49 };
  attackers[5].position = { x: 60, y: 84 };
  const plan = planThrowIn({ spot, direction: -1, attackers, defenders, takerId: attackers[1].id });
  assert.equal(plan.get(striker.id)?.role, "support");
  assert.notEqual(plan.get(attackers[5].id)?.role, "support");
});

test("T1: the throw goes to a near option, or long into the box in the last third", () => {
  const kinds = { near: new Set(), far: new Set() };
  for (let seed = 1; seed <= 300; seed += 1) {
    const deep = seed % 2 === 0;
    const spot = { x: seed % 4 < 2 ? 2 : 98, y: deep ? 16 : 52 };
    const situation = throwInSituation({ spot, direction: -1 });
    const settle = (player) => ({ ...player, position: targetOf(situation.plan, player) });
    const option = chooseThrowIn({
      ...situation,
      attackers: situation.attackers.map(settle),
      defenders: situation.defenders.map(settle),
      random: seededRandom(seed),
    });
    (deep ? kinds.near : kinds.far).add(option.kind);
    assert.notEqual(option.receiverId, situation.takerId);
    const length = distance(option.target, spot);
    if (option.kind === "long") {
      assert.ok(Math.abs(option.target.x - 50) < 25 && option.target.y <= 17);
    } else {
      assert.ok(length <= RESTART_BALANCE.throwIn.maxThrow, `${option.kind} of ${length}`);
    }
  }
  assert.ok(kinds.near.has("long"), "a long throw is possible near the goal line");
  assert.ok(kinds.near.size > 1, "it is not the only choice there");
  assert.equal(kinds.far.has("long"), false, "no long throw from the halfway line");
});

// --- T2: goal kick -----------------------------------------------------------

function goalKickSituation({ pressing, press = false, directness = 0.4 }) {
  const spot = { x: 50, y: 90 };
  const attackers = team({ firstId: 1, attacksUp: true });
  const defenders = team({ firstId: 101, attacksUp: false });
  const plan = planGoalKick({
    spot,
    direction: -1,
    attackers,
    defenders,
    takerId: attackers[0].id,
    pressing,
  });
  const settle = (player) => ({ ...player, position: targetOf(plan, player) });
  const settled = { attackers: attackers.map(settle), defenders: defenders.map(settle) };
  if (press) {
    // Three forwards stand on the centre backs and the holding midfielder.
    [2, 3, 6].forEach((index, order) => {
      const opponent = settled.defenders.filter((player) => ["W", "ST"].includes(player.role))[order];
      const marked = settled.attackers[index].position;
      opponent.position = { x: marked.x, y: marked.y - 3 };
    });
  }
  return {
    plan,
    ...settled,
    choose: (seed) =>
      chooseGoalKick({
        spot,
        direction: -1,
        attackers: settled.attackers,
        defenders: settled.defenders,
        takerId: attackers[0].id,
        directness,
        random: seededRandom(seed),
      }),
  };
}

test("T2: centre backs split, opponents stay outside the box and step up with their press", () => {
  const low = goalKickSituation({ pressing: 0.2 });
  const high = goalKickSituation({ pressing: 0.9 });
  const backs = low.attackers.filter((player) => player.role === "CB");
  assert.ok(Math.abs(backs[0].position.x - backs[1].position.x) >= 40);
  const front = ({ defenders }) =>
    Math.max(
      ...defenders.filter((player) => player.role !== "GK").map((player) => player.position.y),
    );
  assert.ok(front(high) > front(low) + 10, `${front(high)} vs ${front(low)}`);
  assert.ok(front(high) <= 96 - 18, "outside the box");
});

test("T2: short to a free centre back when nobody presses, long when he is marked", () => {
  const seeds = Array.from({ length: 400 }, (_, index) => index + 1);
  const shortShare = (situation) =>
    share(
      seeds.map((seed) => situation.choose(seed)),
      (option) => option.kind === "short",
    );
  const free = goalKickSituation({ pressing: 0.2 });
  assert.ok(shortShare(free) > 0.9, `${shortShare(free)}`);
  const receiver = free.attackers.find((player) => player.id === free.choose(1).receiverId);
  assert.equal(receiver.role, "CB");

  const pressed = goalKickSituation({ pressing: 0.9, press: true });
  assert.ok(shortShare(pressed) < shortShare(free) - 0.2, `${shortShare(pressed)}`);
  const direct = goalKickSituation({ pressing: 0.2, directness: 0.9 });
  assert.ok(shortShare(direct) < shortShare(free) - 0.3, `${shortShare(direct)}`);

  const long = seeds.map((seed) => pressed.choose(seed)).find((option) => option.kind === "long");
  const depth = 96 - long.target.y;
  assert.ok(
    depth >= RESTART_BALANCE.goalKick.longMinDepth && depth <= RESTART_BALANCE.goalKick.longMaxDepth,
  );
});

// --- free kick, penalty, short corner ----------------------------------------

test("a free kick in midfield moves only the players around it", () => {
  const spot = { x: 40, y: 55 };
  const attackers = team({ firstId: 1, attacksUp: true });
  const defenders = team({ firstId: 101, attacksUp: false });
  defenders[6].position = { x: 42, y: 52 };
  const plan = planMidfieldFreeKick({
    spot,
    direction: -1,
    attackers,
    defenders,
    takerId: attackers[5].id,
  });
  assert.ok(plan.size <= 6, `${plan.size} players react`);
  const retired = plan.get(defenders[6].id).target;
  assert.ok(distance(retired, spot) >= RESTART_BALANCE.freeKick.opponentDistance);
});

test("T6: only taker and goalkeeper are in the box, and no two players share a spot", () => {
  [-1, 1].forEach((direction) => {
    const goalY = direction < 0 ? 4 : 96;
    const attackers = team({ firstId: 1, attacksUp: direction < 0 });
    const defenders = team({ firstId: 101, attacksUp: direction > 0 });
    const plan = planPenalty({
      spot: { x: 50, y: goalY - direction * 11 },
      direction,
      attackers,
      defenders,
      takerId: attackers[9].id,
      keeperId: defenders[0].id,
    });
    const waiting = [...plan].filter(([id]) => id !== attackers[9].id).map(([, item]) => item);
    assert.equal(waiting.length, 19, "everybody else has a position");
    waiting.forEach(({ target }) =>
      assert.ok(Math.abs(target.y - goalY) >= 18 || Math.abs(target.x - 50) > 30),
    );
    assert.ok(minimumGap(waiting.map((item) => item.target)) >= 3);
  });
});

test("T3: a short corner needs a man who is left alone", () => {
  const defenders = team({ firstId: 101, attacksUp: false });
  const option = { x: 14, y: 8 };
  const played = (players) =>
    Array.from({ length: 200 }, (_, seed) =>
      shouldPlayShortCorner({ option, defenders: players, random: seededRandom(seed) }),
    ).filter(Boolean).length;
  assert.ok(played(defenders) > 0);
  const marked = defenders.map((player) =>
    player.role === "CB" ? { ...player, position: { x: 16, y: 9 } } : player,
  );
  assert.equal(played(marked), 0);
});

// --- whole matches -------------------------------------------------------------

const replay = (index) => {
  const { home, away, simulationSeed } = createBatchMatchup(
    { matches: 200, seed: 20261216 },
    index,
  );
  return replayMatch(createSimReplay({ home, away, simulationSeed }));
};
const replays = [0, 1, 2, 3, 4, 5].map(replay);
const matches = replays.map((item) => item.timeline);

const SETUP_EVENTS = new Set([
  EMatchEvent.THROW_IN,
  EMatchEvent.CORNER_KICK,
  EMatchEvent.GOAL_KICK,
  EMatchEvent.PENALTY,
  EMatchEvent.FREE_KICK,
]);
const everybody = (snapshot) => [...snapshot.homePlayers, ...snapshot.awayPlayers];

/** Calls back with every restart set-up frame, the one before and those after. */
function eachSetup(events, callback, timelines = matches) {
  timelines.forEach((timeline, match) =>
    timeline.forEach((snapshot, index) => {
      if (index === 0 || snapshot.matchStep !== "play" || timeline[index - 1].matchStep !== "play") {
        return;
      }
      if (!events.has(snapshot.highlight.event)) return;
      callback({ snapshot, previous: timeline[index - 1], timeline, index, match });
    }),
  );
}

test("nobody teleports to a restart, and the taker is on the ball", () => {
  let setups = 0;
  eachSetup(SETUP_EVENTS, ({ snapshot, previous, match }) => {
    setups += 1;
    const seconds = snapshot.durationMs / 1000;
    const before = new Map(everybody(previous).map((player) => [player.userPlayerId, player]));
    everybody(snapshot).forEach((player) => {
      const start = before.get(player.userPlayerId);
      if (!start) return;
      const speed = distance(player, start) / seconds;
      const limit =
        player.userPlayerId === snapshot.highlight.actorPlayerId
          ? RESTART_BALANCE.takerSpeed
          : RESTART_BALANCE.runSpeed;
      assert.ok(
        speed <= limit + 0.2,
        `match ${match} frame ${snapshot.frameId}: ${player.role} runs ${speed.toFixed(1)} units/s`,
      );
    });
  });
  assert.ok(setups >= 30, `${setups} restarts in six matches`);
});

test("T1 in a match: nobody crowds the thrower, and the ball goes to a near option", () => {
  const gaps = [];
  const crowds = [];
  const throws = [];
  // logic.md 25.36 (third version) / 25.41: with the carrier running on, the
  // six shared matches happen to hold only three throw-ins (1.5 a match over
  // forty, as before), so this check reads six more.
  const sample = [...matches, ...[6, 7, 8, 9, 10, 11].map((index) => replay(index).timeline)];
  eachSetup(new Set([EMatchEvent.THROW_IN]), ({ snapshot, timeline, index, match }) => {
    const spot = { x: snapshot.ball.x, y: snapshot.ball.y };
    const execution = timeline[index + 1];
    throws.push(execution);
    // logic.md 25.36: players in the play now sprint, so when the throw is
    // contested they converge on the loose ball during the frame; the crowd
    // rule is for the set-up and a clean throw (T1).
    const frames = execution.highlight.outcome === "T1" ? [snapshot, execution] : [snapshot];
    frames.forEach((frame) =>
      [frame.homePlayers, frame.awayPlayers].forEach((side) => {
        const close = side.filter(
          (player) => player.role !== "GK" && distance(player, spot) <= NEAR,
        );
        // The set-up calls the thrower and three options (the planThrowIn test
        // above). A fifth man inside the radius is somebody standing in his own
        // shape (a centre back 21.8 units away, logic.md 28): the exception,
        // and never more than one.
        assert.ok(
          close.length <= CROWD_LIMIT + 1,
          `match ${match} frame ${frame.frameId}: ${close.length} players at the throw`,
        );
        crowds.push(close.length);
        gaps.push(minimumGap(close));
      }),
    );
    assert.ok(distance(execution.ball, spot) <= 60);
  }, sample);
  // logic.md 25.21 AD17: receivers now meet a dropping lofted ball, so fewer
  // run out for a throw; twelve matches give enough of them to check.
  assert.ok(throws.length >= 6, `${throws.length} throw-ins in twelve matches`);
  assert.ok(
    share(crowds, (count) => count > CROWD_LIMIT) < 0.05,
    "more than four at the throw is the exception",
  );
  assert.ok(share(gaps, (gap) => gap < TEAM_GAP) < 0.1, "team-mates keep their distance");
  assert.ok(share(throws, (frame) => frame.highlight.outcome === "T1") > 0.7);
});

test("T2 in a match: goal kicks are played on the frame after the set-up", () => {
  const kicks = [];
  eachSetup(new Set([EMatchEvent.GOAL_KICK]), ({ timeline, index }) => {
    kicks.push(timeline[index + 1]);
  });
  assert.ok(kicks.length >= 2, `${kicks.length} goal kicks in six matches`);
  assert.ok(kicks.some((frame) => frame.highlight.outcome === "T2"));
});

test("restarts are deterministic", () => {
  assert.deepEqual(replay(0).frameHashes, replays[0].frameHashes);
});

// --- T12: run-up ------------------------------------------------------------

const metres = (a, b) => Math.hypot((a.x - b.x) * 0.68, (a.y - b.y) * 1.05);

test("T12: the taker waits behind the ball, away from where he kicks", () => {
  const spot = { x: 50, y: 25 };
  const goal = { x: 50, y: 4 };
  const runUp = getRunUpSpot({ spot, aim: goal, kickingPower: 70, isPenalty: false, foot: "right", random: 0.5 });
  assert.ok(runUp.y > spot.y, `behind the ball: ${JSON.stringify(runUp)}`);
  assert.ok(Math.abs(runUp.x - spot.x) > 0.3, "a little to the side of his kicking foot");
  const left = getRunUpSpot({ spot, aim: goal, kickingPower: 70, isPenalty: false, foot: "left", random: 0.5 });
  assert.ok(Math.sign(left.x - spot.x) !== Math.sign(runUp.x - spot.x), "the other foot, the other side");
});

test("T12: stronger kickers take a longer run-up, penalties longer still, each one varies", () => {
  const spot = { x: 50, y: 25 };
  const aim = { x: 50, y: 4 };
  const length = (kickingPower, isPenalty = false, random = 0.5) =>
    metres(spot, getRunUpSpot({ spot, aim, kickingPower, isPenalty, foot: "right", random }));
  assert.ok(length(90) > length(40));
  assert.ok(length(70, true) > length(70));
  assert.ok(length(70, false, 0) < length(70, false, 1));
  assert.ok(length(0, false, 0) >= 1.5 && length(100, true, 1) <= 6);
});

test("T12: the run-up takes about half a second and is capped", () => {
  const spot = { x: 50, y: 25 };
  const ms = getRunUpMs({ x: 50, y: 28.5 }, spot);
  assert.ok(ms > 400 && ms < 800, `${ms}`);
  assert.equal(getRunUpMs({ x: 50, y: 60 }, spot), RESTART_BALANCE.runUp.maxMs);
});

test("the penalty is taken 11 m from the goal line, on the spot the app draws", () => {
  // logic.md 16.4.
  const { getPenaltySpot } = require("../src/modules/match/match-setpiece.util.ts");
  const { distanceToGoalMeters, isInPenaltyArea } = require("../src/modules/match/match-pitch.util.ts");
  for (const side of ["home", "away"]) {
    const spot = getPenaltySpot(side);
    assert.ok(Math.abs(distanceToGoalMeters(spot, side) - 11) < 1e-9, side);
    assert.ok(isInPenaltyArea(spot, side));
  }
  const drawn = require("node:fs").readFileSync(
    path.resolve(__dirname, "../../mobile/src/match/PitchSurface.tsx"),
    "utf8",
  );
  assert.match(drawn, /SPOT_Y = EDGE \+ 11 \/ 1\.05/);
});
