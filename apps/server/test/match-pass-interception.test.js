const path = require("node:path");
process.env.NODE_PATH = path.resolve(__dirname, "..");
require("node:module").Module._initPaths();
require("ts-node/register");

const test = require("node:test");
const assert = require("node:assert/strict");
const {
  estimatePassInterceptionChance,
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
