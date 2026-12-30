const path = require("node:path");
process.env.NODE_PATH = path.resolve(__dirname, "..");
require("node:module").Module._initPaths();
require("ts-node/register");

const test = require("node:test");
const assert = require("node:assert/strict");
const {
  SHOT_TYPE_BALANCE,
  getCurlDanger,
  getCurlFit,
  getCurlQuality,
  getShotStyleWeights,
  hasRoomToStrike,
  pickShotStyle,
} = require("../src/modules/match/match-shot-type.util.ts");
const {
  MISS_WIDTH_BALANCE,
  buildShotBallPath,
  carryMissBehindGoalLine,
  chooseShotTargetPlan,
  chooseShotType,
  getShotLabel,
} = require("../src/modules/match/match-shot.util.ts");
const {
  collectAttackingSituation,
  generateAttackingOptions,
} = require("../src/modules/match/match-attacking-ai.util.ts");

// logic.md 25.56: kinds of shot.

function rng(seed) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

const still = (x, y, overrides = {}) => ({
  position: { x, y },
  velocity: { x: 0, y: 0 },
  speed: 75,
  acceleration: 75,
  ...overrides,
});
const ball = { x: 50, y: 22 };
/** A point `meters` straight goal-side of the ball. */
const ahead = (meters) => ball.y - meters / 1.05;

test("ST1: no room to strike with a man within 3 m, or one who gets there in the back-swing", () => {
  assert.equal(hasRoomToStrike(ball, []), true);
  assert.equal(hasRoomToStrike(ball, [still(50, ahead(2.9))]), false);
  assert.equal(hasRoomToStrike(ball, [still(50, ahead(3.3))]), true, "standing still he is too late");
  const closing = still(50, ahead(3.3), { velocity: { x: 0, y: 7.5 }, speed: 95, acceleration: 95 });
  assert.equal(hasRoomToStrike(ball, [closing]), false, "sprinting at him he is not");
  const away = still(50, ahead(3.3), { velocity: { x: 0, y: -7.5 }, speed: 95, acceleration: 95 });
  assert.equal(hasRoomToStrike(ball, [away]), true);
  assert.equal(hasRoomToStrike(ball, [still(50, ahead(9)), still(51, ball.y + 1)]), false, "from behind too");
});

const weights = (overrides = {}) =>
  getShotStyleWeights({
    distanceMeters: 16,
    roomMeters: 4,
    bodyAlignment: 0.9,
    hasRoomToStrike: true,
    isFirstTouch: false,
    finish: 75,
    technique: 75,
    shotPower: 75,
    ...overrides,
  });

test("ST1–ST3: the draw never gives a kind the situation rules out, and leans the way it asks", () => {
  assert.equal(weights({ hasRoomToStrike: false }).power, 0);
  assert.equal(weights({ roomMeters: SHOT_TYPE_BALANCE.curlRoomMeters - 0.1 }).placed, 0);
  assert.equal(weights({ bodyAlignment: 0.4 }).placed, 0);
  assert.equal(weights().first_time, 0);
  assert.ok(weights({ isFirstTouch: true }).first_time > 0);
  assert.ok(weights({ distanceMeters: 26 }).power > weights({ distanceMeters: 12 }).power);
  assert.ok(weights({ shotPower: 95 }).power > weights({ shotPower: 55 }).power);
  assert.ok(weights({ finish: 92, technique: 92 }).placed > weights({ finish: 55, technique: 55 }).placed);

  const marked = weights({ hasRoomToStrike: false, roomMeters: 1 });
  const free = weights();
  const seen = new Set();
  for (let roll = 0; roll < 1; roll += 0.01) {
    assert.equal(pickShotStyle(marked, roll), "normal");
    seen.add(pickShotStyle(free, roll));
  }
  assert.deepEqual([...seen].sort(), ["normal", "placed", "power"], "free, each stays a chance");
  assert.equal(pickShotStyle(free, 1), pickShotStyle(free, 0.9999999));
});

test("ST3: a curled shot belongs 8–22 m out; a better finisher curls it better and is more dangerous", () => {
  const fit = (distanceMeters) => getCurlFit({ distanceMeters, roomMeters: 4, bodyAlignment: 1 });
  assert.equal(fit(15), 1);
  assert.ok(fit(25) < fit(22) && fit(25) > 0);
  assert.equal(fit(30), 0);
  const good = getCurlQuality({ finish: 92, technique: 90, footFit: 1 });
  const poor = getCurlQuality({ finish: 55, technique: 50, footFit: 0.6 });
  assert.ok(good > 1 && poor < 1);
  assert.ok(good <= 1.3 && poor >= 0.8);
  assert.ok(getCurlDanger(good) > getCurlDanger(poor) && getCurlDanger(poor) > 1);
});

function shooter(stats = {}) {
  return {
    userPlayerId: 9,
    shortName: "X",
    role: "ST",
    raw: {
      stats: {
        finish: 76, heading: 70, jumping: 70, kickingPower: 76, balance: 75, dribbling: 75,
        lowPass: 72, loftedPass: 70, speed: 78, acceleration: 78, stamina: 80, vision: 70,
        ...stats,
      },
    },
  };
}

function plan(shotType, seed, distance = 16, pressure = 0.2) {
  return chooseShotTargetPlan({
    shooter: shooter(),
    defending: [
      { ...shooter({ gkKeeping: 75, gkReflex: 75, gkDiving: 75, gkReach: 75 }), userPlayerId: 1, role: "GK" },
    ],
    ball: { x: 47, y: 4 + distance / 1.05 },
    keeperPosition: { x: 50, y: 5 },
    possession: "home",
    shotType,
    distanceToGoal: distance,
    angleScore: 0.85,
    pressure: { distance: 6, score: pressure },
    previousPositionState: { players: new Map() },
    random: rng(seed),
  });
}

test("ST2: a plain shot goes low, at body height or high; its speed lies between a curler and a driven shot", () => {
  const heights = { low: 0, mid: 0, high: 0 };
  for (let seed = 1; seed <= 300; seed += 1) heights[plan("NORMAL_SHOT", seed * 7919).height] += 1;
  for (const height of ["low", "mid", "high"]) {
    assert.ok(heights[height] > 30, `${height}: ${heights[height]} of 300`);
  }
  const speed = (type) => plan(type, 11).metadata.shotSpeed;
  assert.ok(speed("PLACED_SHOT") < speed("NORMAL_SHOT"));
  assert.ok(speed("NORMAL_SHOT") < speed("POWER_SHOT"));
  const accuracy = (pressure) => plan("NORMAL_SHOT", 11, 16, pressure).metadata.accuracy;
  assert.ok(accuracy(0.9) < accuracy(0.1), "less accurate under pressure");
});

test("ST1, ST4: without room the kind chosen is never a driven shot, and the dropped kinds are gone", () => {
  const seen = { true: new Set(), false: new Set() };
  for (const room of [true, false]) {
    for (let seed = 1; seed <= 400; seed += 1) {
      seen[room].add(
        chooseShotType({
          shooter: shooter(),
          role: "ST",
          possession: "home",
          ball: { x: 40 + (seed % 21), y: 14 + (seed % 14) },
          distanceToGoal: 11 + (seed % 14),
          angleScore: 0.8,
          pressure: { distance: 2, score: room ? 0.1 : 0.8 },
          keeperPosition: { x: 50, y: 6 },
          latestEvent: null,
          hasThunderShot: false,
          hasKaiserShot: false,
          hasRoomToStrike: room,
          random: rng(seed * 104729),
        }),
      );
    }
  }
  assert.ok(seen.true.has("POWER_SHOT"));
  assert.ok(!seen.false.has("POWER_SHOT"));
  assert.ok(seen.false.has("NORMAL_SHOT"));
  for (const type of [...seen.true, ...seen.false]) {
    assert.ok(!["NEAR_POST_SHOT", "DESPERATE_SHOT", "LOW_DRIVEN_SHOT"].includes(type), type);
  }
  assert.match(getShotLabel("PLACED_SHOT", "goal", 15), /^cua long/);
  assert.match(getShotLabel("NORMAL_SHOT", "goal", 15), /^sut ghi ban/);
});

test("ST3: a curled shot bends, and bends more off a better foot", () => {
  const bend = (shotType, curl) => {
    const from = { x: 42, y: 20 };
    const aimTarget = { x: 54, y: 4 };
    const points = buildShotBallPath({
      from, aimTarget, target: aimTarget, outcome: "goal", possession: "home",
      shotType, skill: null, random: rng(5), curl,
    });
    const length = Math.hypot(12, 16);
    return Math.max(
      ...points.map((p) => Math.abs((p.x - from.x) * -16 - (p.y - from.y) * 12) / length),
    );
  };
  assert.ok(bend("PLACED_SHOT", 1) > bend("NORMAL_SHOT", 1) + 0.5);
  assert.ok(bend("PLACED_SHOT", 1.3) > bend("PLACED_SHOT", 0.8));
});

function player(id, role, x, y, teamId = 1, stats = {}) {
  return {
    id, teamId, role,
    position: { x, y },
    velocity: { x: 0, y: 0 },
    preferredFoot: "right",
    stamina: 0.9,
    stats: {
      lowPass: 78, loftedPass: 76, vision: 80, finish: 80, heading: 80, jumping: 78,
      kickingPower: 82, balance: 76, dribbling: 80, acceleration: 78, speed: 78, stamina: 80,
      ...stats,
    },
  };
}

function shotStyles({ y = 16, lastPassStyle = null, isFirstTouch = false, marker = null }) {
  const carrier = player(1, "ST", 50, y);
  const situation = collectAttackingSituation({
    carrier,
    teammates: [carrier, player(2, "CM", 45, y + 14)],
    opponents: [
      player(20, "CB", 30, 20, 2),
      ...(marker ? [player(21, "CB", marker.x, marker.y, 2)] : []),
      player(22, "GK", 50, 5, 2),
    ],
    ball: carrier.position,
    side: "home",
    tick: 40,
    possessionTicks: isFirstTouch ? 1 : 5,
    latestEvent: null,
    isFirstTouch,
    lastPassStyle,
    tactics: { risk: 0.5, tempo: 0.6, directness: 0.6, compactness: 0.5, shootingPriority: 0.5 },
    activeCombination: null,
    actionMemory: null,
  });
  return generateAttackingOptions(situation)
    .filter((option) => option.kind === "shoot")
    .map((option) => option.shotStyle);
}

test("ST1: the AI has no driven shot to choose with a man on him, and has one when free", () => {
  const free = shotStyles({});
  const marked = shotStyles({ marker: { x: 52.5, y: 16.5 } });
  assert.ok(free.includes("power") && free.includes("placed") && free.includes("normal"), `${free}`);
  assert.ok(marked.includes("normal"), `${marked}`);
  assert.ok(!marked.includes("power") && !marked.includes("long_range"), `${marked}`);
});

test("ST5: a ball still in the air is only headed, and only from close in; a ground ball is shot as before", () => {
  const first = { isFirstTouch: true };
  for (const lastPassStyle of ["cross", "lob"]) {
    assert.deepEqual(shotStyles({ ...first, y: 13, lastPassStyle }), ["header"], lastPassStyle);
    assert.deepEqual(shotStyles({ ...first, y: 23, lastPassStyle }), [], `${lastPassStyle} from 20 m`);
  }
  const ground = shotStyles({ ...first, y: 13, lastPassStyle: "short" });
  assert.ok(ground.includes("first_time") && !ground.includes("header"), `${ground}`);
});

test("a miss crosses the goal line near the goal, never by the corner flag", () => {
  const wide = (from, aim, side, type) => {
    const end = carryMissBehindGoalLine(from, aim, side, type);
    const goalY = side === "home" ? 4 : 96;
    const line = from.x + ((end.x - from.x) * (goalY - from.y)) / (end.y - from.y);
    assert.ok(side === "home" ? end.y < goalY : end.y > goalY, "behind the line");
    assert.equal(Math.sign(end.x - 50), Math.sign(aim.x - 50), "on the side it was going");
    return (Math.abs(line - 50) - 3.66 / 0.68) * 0.68;
  };
  assert.ok(wide({ x: 44.9, y: 13.3 }, { x: 72, y: 9 }, "home", "HEADER_SHOT") <= MISS_WIDTH_BALANCE.headerMeters);
  assert.ok(wide({ x: 60.6, y: 90.4 }, { x: 28, y: 93.5 }, "away", "NORMAL_SHOT") <= MISS_WIDTH_BALANCE.shotMeters);
  // A miss that was near the post already goes where it went.
  const from = { x: 50, y: 24 };
  const end = carryMissBehindGoalLine(from, { x: 58, y: 4 }, "home", "NORMAL_SHOT");
  assert.ok(Math.abs(end.x - 58.8) < 1e-9 && end.y === 2);
});
