const path = require("node:path");
process.env.NODE_PATH = path.resolve(__dirname, "..");
require("node:module").Module._initPaths();
require("ts-node/register");

const test = require("node:test");
const assert = require("node:assert/strict");
const {
  getShotRangeMeters,
  SHOT_RANGE_BY_ROLE_M,
} = require("../src/modules/match/match-shot-range.util.ts");
const {
  distanceToGoalMeters,
  attackingGoalCenter,
} = require("../src/modules/match/match-pitch.util.ts");
const { estimateShotExpectedGoal } = require("../src/modules/match/match-attacking-ai.util.ts");

// plan.md 1.3: one shooting-range table in metres and an xG calibrated on
// real football.

test("goal lines are where the ball goes out: y = 4 for home, y = 96 for away", () => {
  assert.deepEqual(attackingGoalCenter("home"), { x: 50, y: 4 });
  assert.deepEqual(attackingGoalCenter("away"), { x: 50, y: 96 });
  assert.ok(Math.abs(distanceToGoalMeters({ x: 50, y: 14 }, "home") - 10.5) < 1e-9);
  assert.ok(Math.abs(distanceToGoalMeters({ x: 50, y: 86 }, "away") - 10.5) < 1e-9);
});

test("shooting range is ordered by role and centre backs only shoot from close range", () => {
  const range = (role) => getShotRangeMeters({ role, longShots: 60 });
  assert.ok(range("ST") > range("W"));
  assert.ok(range("W") > range("CM"));
  assert.ok(range("CM") > range("DM"));
  assert.ok(range("DM") > range("LB"));
  assert.ok(range("LB") > range("CB"));
  assert.equal(range("CB"), SHOT_RANGE_BY_ROLE_M.CB);
  assert.ok(range("CB") <= 11);
  assert.equal(range("GK"), 0);
});

test("long-shot ability adds at most 4 m and a power-shot skill 3 m more", () => {
  const base = getShotRangeMeters({ role: "ST", longShots: 60 });
  const elite = getShotRangeMeters({ role: "ST", longShots: 100 });
  const skill = getShotRangeMeters({ role: "ST", longShots: 100, hasPowerShotSkill: true });
  assert.equal(elite - base, 4);
  assert.equal(skill - elite, 3);
});

function xg(distanceToGoal, overrides = {}) {
  return estimateShotExpectedGoal({
    distanceToGoal,
    lateralMeters: 0,
    depthMeters: distanceToGoal,
    sight: 1,
    pressure: 0,
    finishing: 0.75,
    keeperExposure: 0.5,
    footFit: 1,
    style: "normal",
    ...overrides,
  });
}

test("xG of an open central shot follows real-football values by distance", () => {
  // Fully open = a clear chance (logic.md 25.20 C1, C6): only the keeper to beat.
  const close = xg(6);
  const spot = xg(11);
  const edge = xg(16.5);
  const twenty = xg(20);
  const long = xg(25);
  assert.ok(close > 0.6 && close < 0.8, `6 m ${close}`);
  assert.ok(spot > 0.4 && spot < 0.6, `11 m ${spot}`);
  // logic.md 25.54 VC5: a free shot from the edge of the box counts as a clear chance in full.
  assert.ok(edge > 0.24 && edge < 0.32, `16.5 m ${edge}`);
  assert.ok(twenty > 0.06 && twenty < 0.12, `20 m ${twenty}`);
  assert.ok(long > 0.02 && long < 0.05, `25 m ${long}`);
});

test("C1: a clear chance is worth more than the same shot under pressure or covered", () => {
  const clear = xg(11);
  const pressed = xg(11, { pressure: 1 });
  const covered = xg(11, { sight: 0.5 });
  assert.ok(pressed < clear * 0.75, `pressed ${pressed} vs clear ${clear}`);
  assert.ok(covered < clear * 0.5, `covered ${covered} vs clear ${clear}`);
  // From 22 m on, an open shot is no clear chance: carrying closer is better (O2).
  assert.ok(xg(23) < xg(23, { pressure: 1 }) * 1.3);
});

test("angle, blockers, pressure and headers reduce xG", () => {
  const open = xg(12);
  assert.ok(xg(12, { lateralMeters: 10, depthMeters: 7.5 }) < open * 0.7);
  assert.ok(xg(12, { sight: 0.2 }) < open * 0.6);
  assert.ok(xg(12, { pressure: 1 }) < open * 0.85);
  assert.ok(xg(12, { style: "header" }) < open * 0.7);
});
