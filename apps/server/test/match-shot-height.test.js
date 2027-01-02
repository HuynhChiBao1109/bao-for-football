const path = require("node:path");
process.env.NODE_PATH = path.resolve(__dirname, "..");
require("node:module").Module._initPaths();
require("ts-node/register");

const test = require("node:test");
const assert = require("node:assert/strict");
const { EMatchEvent } = require("../src/modules/match/enums");
const {
  BEATEN_KEEPER_BALANCE,
  getGoalReasonLabel,
  getShotPathGapMeters,
  getWrongWayChance,
  getWrongWayRoll,
  resolveBeatenKeeper,
} = require("../src/modules/match/match-shot-height.util.ts");
const { generateNextMatchTick } = require("../src/modules/match/match-simulation.util.ts");
const { applyMatchCommandsForFrame } = require("../src/modules/match/match-commands.util.ts");
const {
  appendMatchHistory,
  buildEngineHistory,
} = require("../src/modules/match/match-history.util.ts");
const { createBatchMatchup } = require("../src/modules/match/simulation-lab/sim-batch.ts");
const { createSimReplay } = require("../src/modules/match/simulation-lab/sim-runner.ts");

// logic.md 25.40: a goal must beat the keeper's reach where it can be seen.
// GK1: nothing here decides an outcome; only the height a shot is drawn with,
// the spot the keeper ends on in a goal frame and the label change.

const HEIGHTS = new Set(["low", "mid", "high", "chip", "over"]);
const SHOT_EVENTS = new Set([
  EMatchEvent.GOAL,
  EMatchEvent.SHOOT,
  EMatchEvent.GOALKEEPER_SAVE,
  EMatchEvent.BLOCK,
]);
const REASON = {
  high: "vao goc cao, vuot tam tay thu mon",
  chip: "lop qua dau thu mon",
  wide: "sat cot, ngoai tam voi thu mon",
  power: "sut cang, vuot tam tay thu mon",
  wrong_way: "thu mon do sai huong",
};
/** Aim zones of the engine's table (GK2) whose ball is low or mid, with that height. */
const FLAT_AIM_HEIGHT = {
  "bottom-left corner": "low",
  "bottom-right corner": "low",
  "center-low": "low",
  "across-goal finish": "low",
  "low driven shot": "low",
  "near post": "mid",
  "far post": "mid",
};
const clone = (value) => JSON.parse(JSON.stringify(value));
const metres = (a, b) => Math.hypot((a.x - b.x) * 0.68, (a.y - b.y) * 1.05);
const everybody = (snapshot) => [...snapshot.homePlayers, ...snapshot.awayPlayers];

// ---------------------------------------------------------------- GK4, pure

// Home attacks toward y = 4: a shot from the edge of the box into the far side netting.
const WIDE_PATH = [
  { x: 50, y: 24 },
  { x: 57.7, y: 2.6 },
];
const STAND = { x: 50, y: 6 };

test("GK4a: a low or mid ball wide of him: his dive stops 3.0 m from the ball's path", () => {
  const dived = { x: 54.4, y: 5.4 };
  assert.ok(getShotPathGapMeters(WIDE_PATH, STAND) >= BEATEN_KEEPER_BALANCE.reachMeters);
  assert.ok(getShotPathGapMeters(WIDE_PATH, dived) < BEATEN_KEEPER_BALANCE.bodyGapMeters);
  for (const height of ["low", "mid"]) {
    const view = resolveBeatenKeeper({ height, path: WIDE_PATH, stand: STAND, dived });
    assert.equal(view.height, height, "the height is not raised");
    assert.equal(view.reason, "wide");
    assert.ok(view.spot, "he is moved back along his dive");
    const gap = getShotPathGapMeters(WIDE_PATH, view.spot);
    assert.ok(gap >= BEATEN_KEEPER_BALANCE.bodyGapMeters, `gap ${gap}`);
    assert.ok(gap <= BEATEN_KEEPER_BALANCE.bodyGapMeters + 0.03, `not further than needed: ${gap}`);
    // Still a dive toward the ball: between where he stood and where the engine left him.
    const along = (view.spot.x - STAND.x) / (dived.x - STAND.x);
    assert.ok(along > 0 && along < 1, `share of the dive ${along}`);
    assert.ok(Math.abs(view.spot.y - (STAND.y + (dived.y - STAND.y) * along)) < 1e-6);
  }
});

test("GK4a: a dive that already ends short of the ball is left alone", () => {
  const dived = { x: 51, y: 5.8 };
  const view = resolveBeatenKeeper({ height: "low", path: WIDE_PATH, stand: STAND, dived });
  assert.equal(view.reason, "wide");
  assert.equal(view.height, "low");
  assert.equal(view.spot, null);
});

test("GK4b: a low or mid aim that passes within 3.5 m of where he stands is drawn high, reason power", () => {
  const nearPath = [
    { x: 50, y: 24 },
    { x: 53.2, y: 2.6 },
  ];
  assert.ok(getShotPathGapMeters(nearPath, STAND) < BEATEN_KEEPER_BALANCE.reachMeters);
  for (const height of ["low", "mid"]) {
    const view = resolveBeatenKeeper({
      height,
      path: nearPath,
      stand: STAND,
      dived: { x: 52, y: 5.5 },
    });
    assert.equal(view.height, "high");
    // It was not aimed at a top corner: too firm for him, it rises past his hands.
    assert.equal(view.reason, "power");
    assert.equal(view.spot, null, "he dives as the engine played it");
  }
});

test("GK4b: a high aim gives reason high and a chip reason chip, wherever they pass", () => {
  for (const pathPoints of [WIDE_PATH, [{ x: 50, y: 24 }, { x: 50.5, y: 2.6 }]]) {
    const high = resolveBeatenKeeper({ height: "high", path: pathPoints, stand: STAND, dived: STAND });
    assert.deepEqual([high.height, high.reason, high.spot], ["high", "high", null]);
    const chip = resolveBeatenKeeper({ height: "chip", path: pathPoints, stand: STAND, dived: STAND });
    assert.deepEqual([chip.height, chip.reason, chip.spot], ["chip", "chip", null]);
  }
});

test("GK4: a keeper who does not dive (Kaiser Shot) is not moved", () => {
  const wide = resolveBeatenKeeper({ height: "low", path: WIDE_PATH, stand: STAND, dived: null });
  assert.deepEqual([wide.height, wide.reason, wide.spot], ["low", "wide", null]);
  const near = resolveBeatenKeeper({
    height: "mid",
    path: [{ x: 50, y: 24 }, { x: 51, y: 2.6 }],
    stand: STAND,
    dived: null,
  });
  assert.deepEqual([near.height, near.reason, near.spot], ["high", "power", null]);
});

test("GK5: a dive the engine did not play (free kick) is shown, short of the ball", () => {
  const diveTarget = { x: 56, y: 5 };
  const flat = resolveBeatenKeeper({
    height: "mid",
    path: WIDE_PATH,
    stand: STAND,
    dived: null,
    diveTarget,
  });
  assert.equal(flat.reason, "wide");
  assert.ok(flat.spot);
  assert.ok(flat.spot.x > STAND.x, "toward the ball");
  assert.ok(metres(flat.spot, STAND) <= BEATEN_KEEPER_BALANCE.shownDiveMeters + 1e-6);
  assert.ok(getShotPathGapMeters(WIDE_PATH, flat.spot) >= BEATEN_KEEPER_BALANCE.bodyGapMeters);

  const curled = resolveBeatenKeeper({
    height: "high",
    path: WIDE_PATH,
    stand: STAND,
    dived: null,
    diveTarget,
  });
  assert.equal(curled.reason, "high");
  assert.ok(curled.spot);
  assert.ok(Math.abs(metres(curled.spot, STAND) - BEATEN_KEEPER_BALANCE.shownDiveMeters) < 1e-6);
});

test("GK6: the reason a goal label ends with", () => {
  assert.equal(getGoalReasonLabel("high"), REASON.high);
  assert.equal(getGoalReasonLabel("chip"), REASON.chip);
  assert.equal(getGoalReasonLabel("wide"), REASON.wide);
  assert.equal(getGoalReasonLabel("power"), REASON.power);
  // A ball that was aimed low or mid is never said to go into a top corner.
  assert.ok(!/goc cao/.test(REASON.power));
  // One spelling style per label: unaccented, like the rest of the engine's labels.
  assert.equal(getGoalReasonLabel("wrong_way"), REASON.wrong_way);
  for (const reason of ["high", "chip", "wide", "power", "wrong_way"]) {
    assert.match(getGoalReasonLabel(reason), /^[a-z ,]+$/);
  }
});

// ---------------------------------------------------------------- GK7, pure

// A shot from the edge of the box that passes about 1.8 m from where he stands.
const NEAR_PATH = [
  { x: 50, y: 24 },
  { x: 53.2, y: 2.6 },
];
const NEAR_DIVE = { x: 52, y: 5.5 };
/** A roll of 0 is under every chance; one of 0.999 is over every chance. */
const SENT = { finishing: 80, reflexes: 80, roll: 0, sideRoll: 0 };
const NOT_SENT = { ...SENT, roll: 0.999 };
const lateralMetres = (a, b) => Math.abs(a.x - b.x) * 0.68;

test("GK7: the chance of a wrong-way dive falls with the gap, rises with finishing over reflexes, stays in its clamp", () => {
  const balance = BEATEN_KEEPER_BALANCE;
  const even = (standGapMeters) => getWrongWayChance({ standGapMeters, finishing: 80, reflexes: 80 });
  let previous = Infinity;
  for (let gap = 0; gap <= balance.reachMeters + 1e-9; gap += 0.05) {
    const chance = even(gap);
    assert.ok(chance <= previous + 1e-12, `gap ${gap}: ${chance} after ${previous}`);
    previous = chance;
  }
  // 0.55 up to 1.2 m, falling evenly to 0.25 at 3.5 m.
  assert.equal(even(0), 0.55);
  assert.equal(even(1.2), 0.55);
  assert.ok(Math.abs(even(2.35) - 0.4) < 1e-9, String(even(2.35)));
  assert.ok(Math.abs(even(3.5) - 0.25) < 1e-9, String(even(3.5)));
  assert.ok(even(1.3) < even(1.2) && even(3.4) > even(3.5));

  for (const gap of [0.5, 2, 3.4]) {
    previous = -Infinity;
    for (let difference = -80; difference <= 80; difference += 4) {
      const chance = getWrongWayChance({
        standGapMeters: gap,
        finishing: 60 + difference / 2,
        reflexes: 60 - difference / 2,
      });
      assert.ok(chance >= previous - 1e-12, `gap ${gap}, difference ${difference}`);
      assert.ok(chance >= balance.wrongWayMinChance && chance <= balance.wrongWayMaxChance);
      previous = chance;
    }
  }
  // 25 points more finishing than reflexes: +0.10; 25 fewer: -0.10.
  assert.ok(Math.abs(getWrongWayChance({ standGapMeters: 2.35, finishing: 90, reflexes: 65 }) - 0.5) < 1e-9);
  assert.ok(Math.abs(getWrongWayChance({ standGapMeters: 2.35, finishing: 65, reflexes: 90 }) - 0.3) < 1e-9);
  assert.equal(getWrongWayChance({ standGapMeters: 0, finishing: 99, reflexes: 20 }), balance.wrongWayMaxChance);
  assert.equal(getWrongWayChance({ standGapMeters: 3.4, finishing: 20, reflexes: 99 }), balance.wrongWayMinChance);
});

test("GK7: finishing 95 against reflexes 60 sends him the wrong way more often than 60 against 95", () => {
  const standGapMeters = getShotPathGapMeters(NEAR_PATH, STAND);
  const strong = getWrongWayChance({ standGapMeters, finishing: 95, reflexes: 60 });
  const weak = getWrongWayChance({ standGapMeters, finishing: 60, reflexes: 95 });
  assert.ok(strong > weak + 0.2, `${strong} against ${weak}`);
  // The same path, the same rolls: only the two players differ.
  const sent = { strong: 0, weak: 0 };
  for (let frame = 0; frame < 400; frame += 1) {
    const rolls = { roll: getWrongWayRoll(900 + frame * 3, frame, 31), sideRoll: 0 };
    const draw = (finishing, reflexes) =>
      resolveBeatenKeeper({
        height: "low",
        path: NEAR_PATH,
        stand: STAND,
        dived: NEAR_DIVE,
        wrongWay: { finishing, reflexes, ...rolls },
      }).reason;
    const reasons = [draw(95, 60), draw(60, 95)];
    if (reasons[0] === "wrong_way") sent.strong += 1;
    if (reasons[1] === "wrong_way") sent.weak += 1;
    // A roll that sends him the wrong way against the weaker shooter does so against the better one.
    if (reasons[1] === "wrong_way") assert.equal(reasons[0], "wrong_way");
    assert.ok(reasons.every((reason) => reason === "wrong_way" || reason === "power"));
  }
  assert.ok(Math.abs(sent.strong / 400 - strong) < 0.08, `${sent.strong} of 400 at ${strong}`);
  assert.ok(Math.abs(sent.weak / 400 - weak) < 0.08, `${sent.weak} of 400 at ${weak}`);
  assert.ok(sent.strong > sent.weak + 60, JSON.stringify(sent));
});

test("GK7: a wrong-way dive ends 3.0 m from the path, on the far side of where he stood, the aimed height kept", () => {
  const balance = BEATEN_KEEPER_BALANCE;
  let seen = 0;
  let longer = 0;
  for (const targetX of [44.5, 46.5, 48, 49.4, 50.6, 52, 53.2, 55.5]) {
    for (const standX of [48, 50, 52]) {
      const pathPoints = [
        { x: 50, y: 24 },
        { x: targetX, y: 2.6 },
      ];
      const stand = { x: standX, y: 6 };
      if (getShotPathGapMeters(pathPoints, stand) >= balance.reachMeters) continue;
      // Where the ball passes his depth, and the engine's dive: 68 % of the way to the target.
      const ballX = 50 + ((targetX - 50) * (24 - stand.y)) / (24 - 2.6);
      const dived = { x: standX + (targetX - standX) * 0.68, y: 5.6 };
      const engineMetres = lateralMetres(dived, stand);
      for (const height of ["low", "mid"]) {
        const view = resolveBeatenKeeper({ height, path: pathPoints, stand, dived, wrongWay: SENT });
        assert.equal(view.reason, "wrong_way", `target ${targetX}, stand ${standX}`);
        seen += 1;
        assert.equal(view.height, height, "the ball keeps the height it was aimed with");
        const gap = getShotPathGapMeters(pathPoints, view.spot);
        assert.ok(gap >= balance.bodyGapMeters, `gap ${gap}`);
        if (lateralMetres({ x: ballX }, stand) >= balance.wrongWayCentreMeters) {
          assert.equal(Math.sign(view.spot.x - standX), -Math.sign(ballX - standX), "away from the ball");
        }
        const diveMetres = lateralMetres(view.spot, stand);
        const shortest = Math.max(engineMetres, balance.wrongWayMinDiveMeters);
        assert.ok(diveMetres >= shortest - 1e-9, `${diveMetres} m, the engine's dive was ${engineMetres} m`);
        assert.ok(diveMetres <= balance.wrongWayMaxDiveMeters + 1e-9, `${diveMetres} m`);
        assert.equal(view.spot.y, dived.y, "along the goal line, at the depth of his dive");
        if (diveMetres > shortest + 1e-6) {
          longer += 1;
          assert.ok(gap <= balance.bodyGapMeters + 0.03, `no longer than the gap needs: ${gap}`);
        }
      }
    }
  }
  assert.ok(seen >= 30 && longer >= 6, `${seen} dives, ${longer} lengthened`);
});

test("GK7: a ball that comes straight at him: the hash picks the side", () => {
  const straight = [
    { x: 50, y: 24 },
    { x: 50, y: 2.6 },
  ];
  const draw = (sideRoll) =>
    resolveBeatenKeeper({
      height: "low",
      path: straight,
      stand: STAND,
      dived: STAND,
      wrongWay: { ...SENT, sideRoll },
    });
  const one = draw(0.2);
  const other = draw(0.8);
  assert.deepEqual([one.reason, other.reason], ["wrong_way", "wrong_way"]);
  assert.equal(Math.sign(one.spot.x - STAND.x), -Math.sign(other.spot.x - STAND.x));
  for (const view of [one, other]) {
    assert.ok(getShotPathGapMeters(straight, view.spot) >= BEATEN_KEEPER_BALANCE.bodyGapMeters);
  }
});

test("GK7: falls back to power when the roll is over the chance or no wrong-way dive leaves the gap", () => {
  const power = ["high", "power", null];
  const overTheChance = resolveBeatenKeeper({
    height: "low",
    path: NEAR_PATH,
    stand: STAND,
    dived: NEAR_DIVE,
    wrongWay: NOT_SENT,
  });
  assert.deepEqual([overTheChance.height, overTheChance.reason, overTheChance.spot], power);

  // A ball across the face of goal: a dive along the line never gets 3.0 m away from it.
  const across = [
    { x: 24, y: 8.2 },
    { x: 57.5, y: 2.6 },
  ];
  assert.ok(getShotPathGapMeters(across, STAND) < BEATEN_KEEPER_BALANCE.reachMeters);
  const tooLong = resolveBeatenKeeper({
    height: "mid",
    path: across,
    stand: STAND,
    dived: { x: 51.5, y: 5.6 },
    wrongWay: SENT,
  });
  assert.deepEqual([tooLong.height, tooLong.reason, tooLong.spot], power);

  // He stands at his post and the ball goes inside him: the other way ends more than 1 m outside the goal.
  const atThePost = { x: 58, y: 6 };
  const inside = [
    { x: 50, y: 24 },
    { x: 55.6, y: 2.6 },
  ];
  assert.ok(getShotPathGapMeters(inside, atThePost) < BEATEN_KEEPER_BALANCE.reachMeters);
  const outside = resolveBeatenKeeper({
    height: "low",
    path: inside,
    stand: atThePost,
    dived: { x: 56.4, y: 5.6 },
    wrongWay: SENT,
  });
  assert.deepEqual([outside.height, outside.reason, outside.spot], power);
  // One step in from the post the same dive stays inside the margin and is drawn.
  const inFromThePost = resolveBeatenKeeper({
    height: "low",
    path: inside,
    stand: { x: 56.5, y: 6 },
    dived: { x: 55.9, y: 5.6 },
    wrongWay: SENT,
  });
  assert.equal(inFromThePost.reason, "wrong_way");
  assert.ok(inFromThePost.spot.x > 58.5 && inFromThePost.spot.x < 60, String(inFromThePost.spot.x));

  // Not asked for (a penalty he guessed right): always the ball over his hands.
  const penalty = resolveBeatenKeeper({ height: "mid", path: NEAR_PATH, stand: STAND, dived: NEAR_DIVE });
  assert.deepEqual([penalty.height, penalty.reason, penalty.spot], power);
});

test("GK7: only a keeper who dives goes the wrong way (not one frozen by a Kaiser Shot)", () => {
  const frozen = resolveBeatenKeeper({
    height: "low",
    path: NEAR_PATH,
    stand: STAND,
    dived: null,
    wrongWay: SENT,
  });
  assert.deepEqual([frozen.height, frozen.reason, frozen.spot], ["high", "power", null]);
  // A direct free kick: the engine played no dive, the frame shows one, so it can be the wrong one.
  const freeKick = resolveBeatenKeeper({
    height: "mid",
    path: NEAR_PATH,
    stand: STAND,
    dived: null,
    diveTarget: { x: 53, y: 5.4 },
    wrongWay: SENT,
  });
  assert.deepEqual([freeKick.height, freeKick.reason], ["mid", "wrong_way"]);
  assert.ok(freeKick.spot.x < STAND.x, "away from the ball");
  assert.ok(getShotPathGapMeters(NEAR_PATH, freeKick.spot) >= BEATEN_KEEPER_BALANCE.bodyGapMeters);
  // A high ball and a chip are never a wrong-way dive, and a ball out of his reach is wide as before.
  for (const height of ["high", "chip"]) {
    const view = resolveBeatenKeeper({ height, path: NEAR_PATH, stand: STAND, dived: NEAR_DIVE, wrongWay: SENT });
    assert.equal(view.reason, height);
  }
  const wide = resolveBeatenKeeper({
    height: "low",
    path: WIDE_PATH,
    stand: STAND,
    dived: { x: 54.4, y: 5.4 },
    wrongWay: SENT,
  });
  assert.equal(wide.reason, "wide");
});

test("GK7: the roll is a hash of seed-shifted tick, frame and shooter: same inputs, same choice", () => {
  const roll = getWrongWayRoll(1_234, 210, 77);
  assert.equal(roll, getWrongWayRoll(1_234, 210, 77));
  assert.ok(roll >= 0 && roll < 1);
  for (const other of [
    getWrongWayRoll(1_235, 210, 77),
    getWrongWayRoll(1_234, 211, 77),
    getWrongWayRoll(1_234, 210, 78),
    getWrongWayRoll(1_234, 210, 77, 1),
  ]) {
    assert.notEqual(other, roll);
    assert.ok(other >= 0 && other < 1);
  }
  // Even enough to be read as a chance.
  const rolls = [];
  for (let frame = 0; frame < 4_000; frame += 1) {
    rolls.push(getWrongWayRoll(400 + frame * 3, frame, 1_000 + (frame % 22)));
  }
  const mean = rolls.reduce((sum, value) => sum + value, 0) / rolls.length;
  const under = rolls.filter((value) => value < 0.4).length / rolls.length;
  assert.ok(Math.abs(mean - 0.5) < 0.02, `mean ${mean}`);
  assert.ok(Math.abs(under - 0.4) < 0.03, `${under} under 0.4`);
  // The same inputs draw the same goal.
  const input = {
    height: "low",
    path: NEAR_PATH,
    stand: STAND,
    dived: NEAR_DIVE,
    wrongWay: { finishing: 84, reflexes: 80, roll, sideRoll: getWrongWayRoll(1_234, 210, 77, 1) },
  };
  assert.deepEqual(resolveBeatenKeeper(clone(input)), resolveBeatenKeeper(clone(input)));
});

// ------------------------------------------------------------- in a match

/** Plays matchup `index` like MatchService does; `visit` may stop it by returning true. */
function play(index, visit, maxFrames = 4_000) {
  const { home, away, simulationSeed } = createBatchMatchup({ matches: 200, seed: 20261216 }, index);
  const replay = createSimReplay({ home, away, simulationSeed });
  let light = [];
  let latest = null;
  let lineups = { homeLineup: replay.homeLineup, awayLineup: replay.awayLineup };
  for (let frameId = 0; frameId < maxFrames; frameId += 1) {
    lineups = applyMatchCommandsForFrame(lineups, replay.commands, frameId);
    const history = buildEngineHistory(light, latest);
    const result = generateNextMatchTick({
      previousTicks: history,
      homeLineup: lineups.homeLineup,
      awayLineup: lineups.awayLineup,
      homeTeamId: replay.homeTeamId,
      simulationSeed: replay.simulationSeed,
    });
    if (!result) break;
    const stop = visit({
      snapshot: result.snapshot,
      event: result.event,
      previous: latest,
      history,
      lineups,
      replay,
      frameId,
    });
    latest = result.snapshot;
    light = appendMatchHistory(light, result.snapshot);
    lineups = { homeLineup: result.snapshot.homePlayers, awayLineup: result.snapshot.awayPlayers };
    if (stop || result.event.event === EMatchEvent.MATCH_END) break;
  }
}

/** The kick that follows a set-up frame, once for each seed (the seed moves every draw of the kick). */
function kicksAfter(setup, seeds) {
  const kicks = [];
  for (let seed = 0; seed < seeds; seed += 1) {
    const result = generateNextMatchTick({
      previousTicks: setup.history,
      homeLineup: setup.snapshot.homePlayers,
      awayLineup: setup.snapshot.awayPlayers,
      homeTeamId: setup.replay.homeTeamId,
      simulationSeed: seed,
    });
    if (result) kicks.push(result.snapshot);
  }
  return kicks;
}

function keeperView(snapshot, previous) {
  const keeper = everybody(snapshot).find(
    (player) => player.side !== snapshot.highlight.teamSide && player.role === "GK",
  );
  const stand = everybody(previous).find((player) => player.userPlayerId === keeper.userPlayerId);
  const pathPoints = [{ x: snapshot.ball.fromX, y: snapshot.ball.fromY }, ...snapshot.ball.trajectory];
  return {
    keeper,
    stand,
    gap: getShotPathGapMeters(pathPoints, keeper),
    standGap: getShotPathGapMeters(pathPoints, stand),
  };
}

const shotFrames = [];
/** Matches are played until every kind of open-play goal the tests below need has been seen. */
function hasEveryGoalKind() {
  const goals = shotFrames.filter(
    ({ snapshot, aimZone }) => snapshot.highlight.event === EMatchEvent.GOAL && aimZone,
  );
  const reasons = new Set(goals.map(({ snapshot }) => snapshot.highlight.goalReason));
  return goals.length >= 5 && ["power", "high", "wrong_way"].every((reason) => reasons.has(reason));
}
for (const index of [1, 2, 14, ...Array.from({ length: 24 }, (_, extra) => 20 + extra)]) {
  if (hasEveryGoalKind()) break;
  play(index, ({ snapshot, previous, event, history, lineups, replay }) => {
    if (!SHOT_EVENTS.has(snapshot.highlight.event)) return;
    // Shots and headers say which zone of the goal they were aimed at; set kicks do not.
    const aimZone = event.payload?.shotMetadata?.targetZone ?? null;
    const isGoal = snapshot.highlight.event === EMatchEvent.GOAL;
    // What the frame was generated from, to generate a goal again (GK7: determinism).
    const input = isGoal ? { history, lineups, replay } : null;
    shotFrames.push({ snapshot, previous, aimZone, input });
  });
}

test("GK2: every shot frame carries the height it is drawn with", () => {
  assert.ok(shotFrames.length > 20, `${shotFrames.length} shot frames`);
  const seen = new Set();
  for (const { snapshot } of shotFrames) {
    const height = snapshot.highlight.shotHeight;
    assert.ok(HEIGHTS.has(height), `${snapshot.highlight.label}: ${height}`);
    seen.add(height);
    // `over` is a miss over the bar and nothing else (a skill shot's label does not say it).
    if (height === "over") assert.equal(snapshot.highlight.event, EMatchEvent.SHOOT);
    if (/vot xa ngang/.test(snapshot.highlight.label)) assert.equal(height, "over");
  }
  assert.ok(seen.has("low") && seen.has("high"), [...seen].join(","));
});

test("GK4 / GK6: every open-play goal beats the keeper's reach and says how", () => {
  // Penalties and direct free kicks have their own tests below (GK5).
  const goals = shotFrames.filter(
    ({ snapshot, aimZone }) => snapshot.highlight.event === EMatchEvent.GOAL && aimZone,
  );
  assert.ok(goals.length >= 5, `${goals.length} goals`);
  const reasons = { wide: 0, high: 0, chip: 0, power: 0, wrong_way: 0 };
  for (const { snapshot, previous, aimZone } of goals) {
    const { highlight } = snapshot;
    const view = keeperView(snapshot, previous);
    assert.ok(highlight.goalReason, highlight.label);
    assert.ok(highlight.label.endsWith(`, ${REASON[highlight.goalReason]}`), highlight.label);
    reasons[highlight.goalReason] += 1;
    if (highlight.shotHeight === "low" || highlight.shotHeight === "mid") {
      // A low or mid ball in the net is out of his reach: wide of him, or he went the other way (GK7).
      assert.equal(highlight.shotHeight, FLAT_AIM_HEIGHT[aimZone], `${highlight.label} (${aimZone})`);
      assert.ok(view.gap >= BEATEN_KEEPER_BALANCE.bodyGapMeters - 1e-6, `ended ${view.gap} m away`);
      if (view.standGap >= BEATEN_KEEPER_BALANCE.reachMeters) {
        assert.equal(highlight.goalReason, "wide");
      } else {
        assert.equal(highlight.goalReason, "wrong_way", `stood ${view.standGap} m away`);
      }
    } else if (highlight.shotHeight === "chip") {
      assert.equal(highlight.goalReason, "chip");
    } else if (aimZone in FLAT_AIM_HEIGHT) {
      // GK4b raised it: drawn high, but nothing says it was a top corner.
      assert.equal(highlight.shotHeight, "high");
      assert.equal(highlight.goalReason, "power", `${highlight.label} (${aimZone})`);
      assert.ok(view.standGap < BEATEN_KEEPER_BALANCE.reachMeters, `stood ${view.standGap} m away`);
      assert.ok(!/goc cao/.test(highlight.label), highlight.label);
    } else {
      assert.equal(highlight.goalReason, "high", `${highlight.label} (${aimZone})`);
    }
  }
  assert.ok(reasons.power >= 1 && reasons.high >= 1 && reasons.wrong_way >= 1, JSON.stringify(reasons));
});

test("GK7: in a match a wrong-way dive ends on the far side of where he stood, 3.0 m from the ball's path", () => {
  const wrongWay = shotFrames.filter(
    ({ snapshot, aimZone }) => snapshot.highlight.goalReason === "wrong_way" && aimZone,
  );
  assert.ok(wrongWay.length >= 1, `${wrongWay.length} wrong-way goals`);
  for (const { snapshot, previous, aimZone } of wrongWay) {
    const { highlight } = snapshot;
    const { keeper, stand, gap, standGap } = keeperView(snapshot, previous);
    assert.equal(highlight.event, EMatchEvent.GOAL);
    assert.equal(highlight.shotHeight, FLAT_AIM_HEIGHT[aimZone], "the aimed height is kept");
    assert.ok(standGap < BEATEN_KEEPER_BALANCE.reachMeters, `stood ${standGap} m away`);
    assert.ok(gap >= BEATEN_KEEPER_BALANCE.bodyGapMeters - 1e-6, `ended ${gap} m away`);
    assert.equal(keeper.aiState, "KEEPER_DIVE");
    // Further from every point of the ball's path than where he stood: he went away from it.
    const pathPoints = [{ x: snapshot.ball.fromX, y: snapshot.ball.fromY }, ...snapshot.ball.trajectory];
    const atHisDepth = pathPoints.reduce((best, point) =>
      Math.abs(point.y - stand.y) < Math.abs(best.y - stand.y) ? point : best,
    );
    if (Math.abs(atHisDepth.x - stand.x) * 0.68 > 0.5) {
      assert.equal(Math.sign(keeper.x - stand.x), -Math.sign(atHisDepth.x - stand.x), highlight.label);
    }
    const dive = Math.abs(keeper.x - stand.x) * 0.68;
    assert.ok(dive >= BEATEN_KEEPER_BALANCE.wrongWayMinDiveMeters - 0.02, `${dive} m`);
    assert.ok(dive <= BEATEN_KEEPER_BALANCE.wrongWayMaxDiveMeters + 0.02, `${dive} m`);
  }
});

test("GK7: determinism: a goal generated again, from a JSON round trip too, is the same frame", () => {
  const goals = shotFrames.filter(({ input }) => input);
  assert.ok(goals.length >= 5, `${goals.length} goals`);
  const reasons = new Set();
  for (const { snapshot, input } of goals) {
    reasons.add(snapshot.highlight.goalReason);
    const generate = (copy) =>
      generateNextMatchTick({
        previousTicks: copy(input.history),
        homeLineup: copy(input.lineups.homeLineup),
        awayLineup: copy(input.lineups.awayLineup),
        homeTeamId: input.replay.homeTeamId,
        simulationSeed: input.replay.simulationSeed,
      }).snapshot;
    assert.deepEqual(clone(generate((value) => value)), clone(snapshot), snapshot.highlight.label);
    assert.deepEqual(clone(generate(clone)), clone(snapshot), snapshot.highlight.label);
  }
  assert.ok(reasons.has("wrong_way") && reasons.has("power"), [...reasons].join(","));
});

test("GK2: frames that are not shots carry no shot height", () => {
  play(
    1,
    ({ snapshot }) => {
      if (!SHOT_EVENTS.has(snapshot.highlight.event)) {
        assert.equal(snapshot.highlight.shotHeight, undefined, snapshot.highlight.label);
        assert.equal(snapshot.highlight.goalReason, undefined, snapshot.highlight.label);
      }
    },
    150,
  );
});

// ------------------------------------------------------------ GK5: penalty

/** The set-up frame of a restart of `event` whose kick matches `accept`, with the engine history that leads to the kick. */
function findKickInput(index, event, accept, maxFrames) {
  let found = null;
  play(
    index,
    (frame) => {
      if (
        frame.previous?.highlight.event === event &&
        accept(frame.snapshot)
      ) {
        found = { snapshot: frame.previous, history: frame.history, replay: frame.replay };
        return true;
      }
      return false;
    },
    maxFrames,
  );
  return found;
}

/** The match named first, as long as it has such a kick early on; otherwise the first match that has one. */
function findKickInAnyMatch(hint, event, accept) {
  const early = findKickInput(hint, event, accept, 60);
  if (early) return early;
  for (let index = 0; index < 60; index += 1) {
    const found = findKickInput(index, event, accept);
    if (found) return found;
  }
  return null;
}

const penaltySetup = findKickInAnyMatch(33, EMatchEvent.PENALTY, (kick) => /penalty/.test(kick.highlight.label));
const penalties = penaltySetup ? kicksAfter(penaltySetup, 400) : [];

test("GK5: a penalty that is saved or missed comes at mid height", () => {
  assert.ok(penaltySetup, "a match with a penalty");
  const notGoals = penalties.filter((kick) => kick.highlight.event !== EMatchEvent.GOAL);
  assert.ok(notGoals.length >= 20, `${notGoals.length} saved or missed`);
  for (const kick of notGoals) {
    assert.equal(kick.highlight.shotHeight, "mid", kick.highlight.label);
    assert.equal(kick.highlight.goalReason, undefined);
  }
});

test("GK5 / GK7: penalty goals: wrong guess is wrong_way at mid height, right guess wide or too firm for him", () => {
  const goals = penalties.filter((kick) => kick.highlight.event === EMatchEvent.GOAL);
  const kinds = { wrong: 0, wide: 0, power: 0 };
  for (const kick of goals) {
    const { keeper, stand, gap } = keeperView(kick, penaltySetup.snapshot);
    const ballSide = Math.sign(kick.ball.x - 50);
    const diveSide = Math.sign(keeper.x - stand.x);
    assert.notEqual(ballSide, 0);
    if (diveSide !== ballSide) {
      // Wrong guess: mid, he is on the other side as the engine sent him; the goal says so (GK7).
      kinds.wrong += 1;
      assert.equal(kick.highlight.shotHeight, "mid", kick.highlight.label);
      assert.equal(kick.highlight.goalReason, "wrong_way");
      assert.ok(kick.highlight.label.endsWith(`, ${REASON.wrong_way}`), kick.highlight.label);
      // The drawing is the engine's own dive, on the side he guessed: not a GK7 dive.
      assert.equal(keeper.aiState, "KEEPER_DIVE");
      continue;
    }
    const corner = Math.abs(kick.ball.x - 50) > 5;
    if (corner) {
      kinds.wide += 1;
      assert.equal(kick.highlight.shotHeight, "mid", kick.highlight.label);
      assert.equal(kick.highlight.goalReason, "wide");
      assert.ok(kick.highlight.label.endsWith(REASON.wide), kick.highlight.label);
      assert.ok(gap >= BEATEN_KEEPER_BALANCE.bodyGapMeters - 1e-6, `keeper ${gap} m from the path`);
    } else {
      // A penalty is struck at mid height: near the middle it is raised (GK4b).
      kinds.power += 1;
      assert.equal(kick.highlight.shotHeight, "high", kick.highlight.label);
      assert.equal(kick.highlight.goalReason, "power");
      assert.ok(kick.highlight.label.endsWith(REASON.power), kick.highlight.label);
    }
  }
  assert.ok(kinds.wrong >= 10 && kinds.wide >= 5 && kinds.power >= 5, JSON.stringify(kinds));
});

// ---------------------------------------------------- GK5: direct free kick

const isFreeKickShot = (kick) => /sut phat/.test(kick.highlight.label);
/** A free kick from a spot where he mostly shoots, whatever the seed, with enough shots of this kind to look at. */
function findShootingFreeKick(hint, pattern) {
  for (let index = 0; index < 80; index += 1) {
    const setup = findKickInput(index === 0 ? hint : index - 1, EMatchEvent.FREE_KICK, isFreeKickShot);
    if (!setup) continue;
    const shots = kicksAfter(setup, 60).filter(isFreeKickShot);
    const ofThisKind = shots.filter((kick) => pattern.test(kick.highlight.label));
    if (shots.length >= 20 && ofThisKind.length >= 3) return setup;
  }
  return null;
}
const curledSetup = findShootingFreeKick(27, /sut phat xoay/);
const drivenSetup = findShootingFreeKick(90, /sut phat cang/);

test("GK5: a curled free kick is high, a driven one mid; a goal beats the keeper as in GK4", () => {
  assert.ok(curledSetup, "a match with a curled direct free kick");
  assert.ok(drivenSetup, "a match with a driven direct free kick");
  let goals = 0;
  const reasons = { wide: 0, high: 0, power: 0, wrong_way: 0 };
  const seen = { high: 0, mid: 0 };
  for (const setup of [curledSetup, drivenSetup]) {
    // The seed also moves the aim, so the same set-up gives curled and driven kicks.
    const shots = kicksAfter(setup, 500).filter(isFreeKickShot);
    assert.ok(shots.length >= 100, `${shots.length} direct shots`);
    for (const kick of shots) {
      const { highlight } = kick;
      const expected = /sut phat xoay/.test(highlight.label)
        ? "high"
        : /sut phat cang/.test(highlight.label)
          ? "mid"
          : null;
      if (highlight.event !== EMatchEvent.GOAL) {
        // A kick into the wall, onto the post or wide does not say how it was struck.
        if (expected) assert.equal(highlight.shotHeight, expected, highlight.label);
        else assert.ok(["high", "mid"].includes(highlight.shotHeight), highlight.label);
        seen[highlight.shotHeight] += 1;
        continue;
      }
      assert.ok(expected, highlight.label);
      goals += 1;
      const { keeper, stand, gap, standGap } = keeperView(kick, setup.snapshot);
      assert.ok(highlight.label.endsWith(`, ${REASON[highlight.goalReason]}`), highlight.label);
      assert.equal(keeper.aiState, "KEEPER_DIVE", "the frame shows a dive");
      reasons[highlight.goalReason] += 1;
      if (highlight.goalReason === "wrong_way") {
        // GK7: a driven kick inside his reach; it stays at mid height and he goes the other way.
        assert.equal(expected, "mid", highlight.label);
        assert.equal(highlight.shotHeight, "mid");
        assert.ok(standGap < BEATEN_KEEPER_BALANCE.reachMeters, `stood ${standGap} m away`);
        assert.ok(gap >= BEATEN_KEEPER_BALANCE.bodyGapMeters - 1e-6, `keeper ${gap} m from the path`);
        const dive = Math.abs(keeper.x - stand.x) * 0.68;
        assert.ok(dive <= BEATEN_KEEPER_BALANCE.wrongWayMaxDiveMeters + 0.02, `${dive} m`);
        continue;
      }
      // Snapshots round positions to 0.01 units.
      assert.ok(metres(keeper, stand) <= BEATEN_KEEPER_BALANCE.shownDiveMeters + 0.02);
      if (expected === "mid" && standGap >= BEATEN_KEEPER_BALANCE.reachMeters) {
        assert.equal(highlight.shotHeight, "mid");
        assert.equal(highlight.goalReason, "wide");
        assert.ok(gap >= BEATEN_KEEPER_BALANCE.bodyGapMeters - 1e-6, `keeper ${gap} m from the path`);
      } else {
        assert.equal(highlight.shotHeight, "high");
        // Curled: aimed high. Driven inside his reach: raised, so too firm for him.
        assert.equal(highlight.goalReason, expected === "mid" ? "power" : "high", highlight.label);
      }
    }
  }
  assert.ok(goals >= 5, `${goals} free-kick goals`);
  assert.ok(reasons.high >= 1, JSON.stringify(reasons));
  assert.ok(seen.high >= 20 && seen.mid >= 20, JSON.stringify(seen));
});

test("GK1: the keeper's stamina after a free-kick goal is what it is without the shown dive", () => {
  // The dive of a free-kick goal is drawing only: his effort is the one of a
  // keeper who was not given an action, so nothing later in the match changes.
  const goal = kicksAfter(curledSetup, 500)
    .filter(isFreeKickShot)
    .find((kick) => kick.highlight.event === EMatchEvent.GOAL);
  assert.ok(goal);
  const { keeper, stand } = keeperView(goal, curledSetup.snapshot);
  assert.ok(keeper.stamina <= stand.stamina + 0.05);
  assert.ok(stand.stamina - keeper.stamina < 0.2, "no sprint was charged for the shown dive");
});
