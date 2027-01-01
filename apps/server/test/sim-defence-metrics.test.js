const path = require("node:path");
process.env.NODE_PATH = path.resolve(__dirname, "..");
require("node:module").Module._initPaths();
require("ts-node/register");

const test = require("node:test");
const assert = require("node:assert/strict");
const { EMatchEvent } = require("../src/modules/match/enums");
const {
  buildDefenceReport,
  computeDefenceMetrics,
} = require("../src/modules/match/simulation-lab/sim-defence-metrics.ts");

// logic.md 25.59: the numbers of E29–E31 on frames made by hand. Home defends
// y = 96; one unit is 0.68 m across and 1.05 m along the pitch.

const man = (id, role, x, y) => ({ userPlayerId: id, role, x, y });
const keepers = { home: man(1, "GK", 50, 94), away: man(101, "GK", 50, 6) };

function frame({ possession, owner = null, ball, home = [], away = [], presser = null, step = "play", event = null }) {
  return {
    matchStep: step,
    possession,
    durationMs: 1000,
    highlight: event ? { event } : null,
    ball: { ...ball, ownerPlayerId: owner },
    homePlayers: [keepers.home, ...home],
    awayPlayers: [keepers.away, ...away],
    tactical: { defensiveDecision: { primaryPresserId: presser } },
  };
}

/** Home loses the ball to away player 110; the nearest home player is `gap` metres away. */
function loss(gap, extra = {}) {
  const at = { x: 50, y: 50 };
  const home = [man(10, "CM", 50 + gap / 0.68, 50)];
  const away = [man(110, "CM", at.x, at.y)];
  const won = { possession: "away", owner: 110, ball: at, home, away, ...extra };
  // The loss itself, then the first later frame with the ball at a man's feet.
  return [
    frame({ possession: "home", owner: 10, ball: { x: home[0].x, y: 50 }, home, away }),
    frame({ ...won, owner: null }),
    frame(won),
  ];
}

test("E29: a loss counts as pressed within five metres of the ball", () => {
  assert.deepEqual(computeDefenceMetrics(loss(4.5)).lossPressed, [1, 1]);
  assert.deepEqual(computeDefenceMetrics(loss(5.5)).lossPressed, [0, 1]);
  const [sum, losses] = computeDefenceMetrics(loss(4.5)).lossStartMeters;
  assert.ok(losses === 1 && Math.abs(sum - 4.5) < 1e-6);
});

test("E29: a restart is no loss, a ball in the keeper's hands is kept apart", () => {
  assert.deepEqual(computeDefenceMetrics(loss(3, { step: "throw_in" })).lossPressed, [0, 0]);
  assert.deepEqual(computeDefenceMetrics(loss(3, { event: EMatchEvent.FREE_KICK })).lossPressed, [0, 0]);
  const held = computeDefenceMetrics(loss(3, { owner: 101, ball: { x: 50, y: 6 } }));
  assert.deepEqual(held.lossPressed, [0, 1]);
  assert.deepEqual(held.lossPressedOutfield, [0, 0]);
});

/** Away player 110 has the ball at (x, y) in two frames; the second one is measured. */
function carry(x, y, home, { away = [], presser = null } = {}) {
  const input = {
    possession: "away",
    owner: 110,
    ball: { x, y },
    home,
    away: [man(110, "W", x, y), ...away],
    presser,
  };
  return computeDefenceMetrics([frame(input), frame(input)]);
}

test("E30: two men within five metres, only out on the flank", () => {
  const two = (x) => [man(2, "LB", x, 63), man(6, "CM", x + 5, 61)];
  assert.deepEqual(carry(12, 60, two(12)).flankDoubled, [1, 1]);
  assert.deepEqual(carry(12, 60, [man(2, "LB", 12, 63), man(6, "CM", 30, 61)]).flankDoubled, [0, 1]);
  assert.deepEqual(carry(50, 60, two(50)).flankDoubled, [0, 0]);
  assert.deepEqual(carry(12, 20, [man(2, "LB", 12, 23)]).flankDoubled, [0, 0], "his own half");
});

test("E31: the presser stands on the line of a pass; a mate behind him covers", () => {
  const mate = man(111, "ST", 50, 68);
  const on = carry(50, 54, [man(7, "CM", 50, 58)], { away: [mate], presser: 7 });
  assert.deepEqual(on.laneCovered, [1, 1]);
  assert.deepEqual(on.presserCovered, [0, 1]);
  const beside = [man(7, "CM", 54, 57), man(3, "CB", 52, 64)];
  const off = carry(50, 54, beside, { away: [mate], presser: 7 });
  assert.deepEqual(off.laneCovered, [0, 1]);
  assert.deepEqual(off.presserCovered, [1, 1]);
  const far = carry(50, 54, [man(7, "CM", 50, 64)], { away: [mate], presser: 7 });
  assert.deepEqual(far.laneCovered, [0, 0], "ten metres off is not pressing");
});

test("the guards count hard runs off the ball and metres per second", () => {
  const before = { possession: "away", owner: 110, ball: { x: 50, y: 40 }, away: [man(110, "CM", 50, 40)] };
  const metrics = computeDefenceMetrics([
    frame({ ...before, home: [man(6, "CM", 50, 70), man(7, "CM", 60, 70)] }),
    frame({ ...before, home: [man(6, "CM", 50, 70 + 6 / 1.05), man(7, "CM", 60, 70 + 2 / 1.05)] }),
  ]);
  assert.deepEqual(metrics.hardRunsDefending, [1, 2]);
  assert.deepEqual(metrics.hardRunsAttacking, [0, 0], "the man on the ball is left out");
  assert.ok(Math.abs(metrics.offBallSpeed[0] - 8) < 1e-6 && metrics.offBallSpeed[1] === 2);
});

test("the report adds the matches up instead of averaging them", () => {
  const few = { ...computeDefenceMetrics([]), lossPressed: [1, 1] };
  const many = { ...computeDefenceMetrics([]), lossPressed: [0, 3] };
  const report = buildDefenceReport([few, many, undefined]);
  assert.equal(report.lossPressed.value, 0.25);
  assert.equal(report.lossPressed.samples, 4);
});
