const path = require("node:path");
process.env.NODE_PATH = path.resolve(__dirname, "..");
require("node:module").Module._initPaths();
require("ts-node/register");

const test = require("node:test");
const assert = require("node:assert/strict");
const {
  PASS_INTERCEPTION_BALANCE,
  estimatePassInterceptionChance,
  getMisplacedPassChance,
  getMisplacedPassTarget,
  resolvePassBlock,
  resolvePassInterception,
} = require("../src/modules/match/match-pass-interception.util.ts");

// plan.md 1.5: interceptions come from where defenders really are and whether
// they can reach the ball before it passes, not from proximity to the lane.

function defender(id, x, y, overrides = {}) {
  return {
    id,
    position: { x, y },
    velocity: { x: 0, y: 0 },
    speed: 75,
    acceleration: 75,
    tackle: 75,
    ...overrides,
  };
}

function pass(overrides = {}) {
  return {
    from: { x: 50, y: 60 },
    to: { x: 50, y: 45 },
    receiverPosition: { x: 50, y: 45 },
    passStyle: "short",
    passerAccuracy: 75,
    defenders: [],
    ...overrides,
  };
}

test("a marker standing behind the receiver rarely wins a short pass to feet", () => {
  const chance = estimatePassInterceptionChance(pass({ defenders: [defender(9, 50, 42.5)] }));
  assert.ok(chance < 0.15, `marker chance ${chance}`);
});

test("a defender standing in the middle of the lane usually cuts the pass out", () => {
  const chance = estimatePassInterceptionChance(pass({ defenders: [defender(9, 51, 52)] }));
  assert.ok(chance > 0.5, `lane chance ${chance}`);
});

test("a defender too far from the lane to get there in time cannot intercept", () => {
  const chance = estimatePassInterceptionChance(pass({ defenders: [defender(9, 70, 52)] }));
  assert.equal(chance, 0);
});

test("a defender closer to a through ball's landing spot than the runner can read it", () => {
  const through = pass({
    to: { x: 50, y: 30 },
    receiverPosition: { x: 50, y: 40 },
    passStyle: "through",
  });
  const goalSide = estimatePassInterceptionChance({ ...through, defenders: [defender(9, 50, 32)] });
  // Left behind by the runner and off the ball's path.
  const beaten = estimatePassInterceptionChance({ ...through, defenders: [defender(9, 58, 50)] });
  assert.ok(goalSide > 0.5, `goal side ${goalSide}`);
  assert.ok(beaten < 0.1, `beaten ${beaten}`);
});

test("lofted passes fly over defenders in the lane and are only contested at the landing point", () => {
  const long = pass({
    from: { x: 50, y: 80 },
    to: { x: 50, y: 40 },
    receiverPosition: { x: 50, y: 40 },
    passStyle: "long",
  });
  const inLane = estimatePassInterceptionChance({ ...long, defenders: [defender(9, 50, 62)] });
  const atLanding = estimatePassInterceptionChance({ ...long, defenders: [defender(9, 50, 38)] });
  assert.ok(inLane < 0.05, `lane defender vs lofted pass ${inLane}`);
  assert.ok(atLanding > 0.3, `landing defender ${atLanding}`);
});

test("the resolver returns the defender who wins the ball, deterministically", () => {
  const input = pass({ defenders: [defender(9, 51, 52), defender(10, 50, 42.5)] });
  const first = resolvePassInterception({ ...input, random: () => 0.1 });
  const again = resolvePassInterception({ ...input, random: () => 0.1 });
  assert.deepEqual(first, again);
  assert.equal(first.defenderId, 9);
  assert.equal(first.kind, "lane");
  assert.equal(resolvePassInterception({ ...input, random: () => 0.99 }), null);
});

// logic.md 25.4: what else can happen to a pass (P2–P6).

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

/** Share of cut-out passes the defender controls instead of only touching. */
function controlledShare(input) {
  const random = seededRandom(5);
  let won = 0;
  let controlled = 0;
  for (let index = 0; index < 6000; index += 1) {
    const result = resolvePassInterception({ ...input, random });
    if (!result) continue;
    won += 1;
    if (result.isControlled) controlled += 1;
  }
  assert.ok(won > 100, `only ${won} interceptions`);
  return controlled / won;
}

test("P2: only an opponent right in front of the passer charges a ground pass down", () => {
  const block = (x, y, overrides = {}) =>
    resolvePassBlock({
      ...pass({ defenders: [defender(9, x, y)] }),
      random: () => 0,
      ...overrides,
    });
  const hit = block(50.5, 57.5);
  assert.equal(hit.defenderId, 9);
  assert.deepEqual(hit.point, { x: 50, y: 57.5 }, "the contact point is on the pass line");
  assert.equal(block(50, 53), null, "too far away");
  assert.equal(block(53, 57.5), null, "not in the way");
  assert.equal(block(50, 62), null, "behind the passer");
  assert.equal(block(50.5, 57.5, { passStyle: "lob" }), null, "a lofted pass goes over him");
  assert.equal(block(50.5, 57.5, { random: () => 0.99 }), null, "most passes get past him");
});

test("P2: the nearer the opponent, the more passes he charges down", () => {
  const share = (y) => {
    const random = seededRandom(9);
    const input = pass({ defenders: [defender(9, 50, y)] });
    let blocked = 0;
    for (let index = 0; index < 6000; index += 1) {
      if (resolvePassBlock({ ...input, random })) blocked += 1;
    }
    return blocked / 6000;
  };
  assert.ok(share(59) > share(56.5), `${share(59)} > ${share(56.5)}`);
  assert.ok(share(59) <= PASS_INTERCEPTION_BALANCE.blockChance + 0.02);
});

test("P3 / P4: time to spare means control, a last-ditch stretch only touches the ball", () => {
  const long = {
    from: { x: 50, y: 80 },
    to: { x: 50, y: 50 },
    receiverPosition: { x: 50, y: 50 },
  };
  const inPosition = controlledShare(pass({ ...long, defenders: [defender(9, 50, 60)] }));
  const stretching = controlledShare(pass({ ...long, defenders: [defender(9, 55, 66)] }));
  assert.ok(inPosition > stretching + 0.1, `${inPosition} > ${stretching}`);
  assert.ok(inPosition < 1 && stretching > 0.2, "both outcomes stay possible");
});

test("P4: nipping in ahead of the receiver does not always win the ball cleanly", () => {
  const share = controlledShare(
    pass({ receiverPosition: { x: 50, y: 41 }, defenders: [defender(9, 50.5, 45)] }),
  );
  assert.ok(
    Math.abs(share - PASS_INTERCEPTION_BALANCE.cleanReceptionShare) < 0.05,
    `controlled ${share}`,
  );
});

test("P5: passes go astray more with poor technique, under pressure and over distance", () => {
  const chance = (overrides = {}) =>
    getMisplacedPassChance({
      passerAccuracy: 78,
      pressure: 0.2,
      passDistance: 16,
      passStyle: "short",
      ...overrides,
    });
  const neverFalls = (values) =>
    values.forEach((value, index) =>
      assert.ok(index === 0 || value >= values[index - 1], values.join(" <= ")),
    );
  neverFalls([95, 85, 75, 65, 50].map((passerAccuracy) => chance({ passerAccuracy })));
  neverFalls([0, 0.25, 0.5, 0.75, 1].map((pressure) => chance({ pressure })));
  neverFalls([8, 18, 30, 45, 63].map((passDistance) => chance({ passDistance })));
  assert.ok(chance({ passerAccuracy: 60 }) > chance({ passerAccuracy: 85 }));
  assert.ok(chance({ pressure: 1 }) > chance({ pressure: 0 }));
  assert.ok(chance({ passDistance: 50 }) > chance());
  assert.ok(chance({ passStyle: "cross" }) > chance({ passStyle: "short" }));
  assert.ok(chance() < 0.06, `an easy pass ${chance()}`);
  assert.ok(
    chance({ passerAccuracy: 30, pressure: 1, passDistance: 80, passStyle: "cross" }) <=
      PASS_INTERCEPTION_BALANCE.maxMisplacedChance,
  );
});

test("P5: a misplaced pass lands a few units off, further the longer the pass", () => {
  const meanError = (to) => {
    const random = seededRandom(13);
    const draws = 4000;
    let total = 0;
    for (let index = 0; index < draws; index += 1) {
      const landing = getMisplacedPassTarget({ from: { x: 50, y: 80 }, to, random });
      const error = Math.hypot(landing.x - to.x, landing.y - to.y);
      assert.ok(error <= 13, `error ${error}`);
      total += error;
    }
    return total / draws;
  };
  const short = meanError({ x: 50, y: 68 });
  const long = meanError({ x: 50, y: 35 });
  assert.ok(short > 3 && short < 7, `short ${short}`);
  assert.ok(long > short + 1 && long < 9, `long ${long} vs short ${short}`);
});

test("P6: near the touchline a misplaced pass can go out of play", () => {
  const random = seededRandom(17);
  const landings = Array.from({ length: 2000 }, () =>
    getMisplacedPassTarget({ from: { x: 20, y: 60 }, to: { x: 7, y: 45 }, random }),
  );
  const out = landings.filter((point) => point.x <= 4.2).length / landings.length;
  assert.ok(out > 0.1 && out < 0.6, `out ${out}`);
  landings.forEach((point) => assert.ok(point.x >= 1.5 && point.y >= 1.5));
});
