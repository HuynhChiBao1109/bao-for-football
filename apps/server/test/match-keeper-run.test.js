const path = require("node:path");
process.env.NODE_PATH = path.resolve(__dirname, "..");
require("node:module").Module._initPaths();
require("ts-node/register");

const test = require("node:test");
const assert = require("node:assert/strict");
const {
  canKeeperBeThere,
  getKeeperAerialClaimChance,
  getKeeperRunMps,
} = require("../src/modules/match/match-keeper-claim.util.ts");
const { getSprintMetersPerSecond } = require("../src/modules/match/match-ball-flight.util.ts");

// logic.md 25.65: the pace of a keeper who comes out.

test("TM2: a keeper comes out slower than an outfield player sprints, a quick one faster", () => {
  for (const speed of [20, 50, 80, 99]) {
    assert.ok(getKeeperRunMps(speed) < getSprintMetersPerSecond(speed));
    assert.ok(getKeeperRunMps(speed) <= 6);
  }
  assert.ok(getKeeperRunMps(80) > getKeeperRunMps(40));
});

test("TM1: he leaves a ball he cannot be at in time", () => {
  assert.equal(canKeeperBeThere({ meters: 5, seconds: 1.4, speed: 50 }), true);
  assert.equal(canKeeperBeThere({ meters: 10, seconds: 1.2, speed: 50 }), false);
  // Right next to him he only has to put his hands out.
  assert.equal(canKeeperBeThere({ meters: 1, seconds: 0.1, speed: 50 }), true);
});

test("TM1: the chance to claim a high ball is nil when he would be late, else unchanged", () => {
  const ball = { reach: 0.7, travel: 6, depth: 6, lateral: 3, crowd: 1 };
  const chance = getKeeperAerialClaimChance(ball);
  assert.ok(chance > 0);
  assert.equal(
    getKeeperAerialClaimChance({ ...ball, run: { meters: 5, seconds: 1.5, speed: 50 } }),
    chance,
  );
  assert.equal(
    getKeeperAerialClaimChance({ ...ball, run: { meters: 9, seconds: 0.8, speed: 50 } }),
    0,
  );
});
