require("ts-node/register");

const test = require("node:test");
const assert = require("node:assert/strict");
const { getPressInterceptPoint } = require("../src/modules/match/match-defensive-ai.util.ts");
const {
  createIdleTackleState,
  evaluateTackleDecision,
} = require("../src/modules/match/match-tackle.util.ts");

// logic.md 25.32: closing down a carrier on the cut-off point of his run.

/** A carrier running across the defender's line (x+), the defender off to the side. */
const across = {
  carrier: { x: 40, y: 50 },
  run: { x: 6, y: 0 },
  defender: { x: 46, y: 58 },
  speed: 75,
};
const noReadError = { angleRoll: 0.5, speedRoll: 0.5 };

test("PA2: the presser heads for the carrier's path, not where he stands", () => {
  const point = getPressInterceptPoint({ ...across, awareness: 80, ...noReadError });
  assert.ok(point.x > across.carrier.x + 1, `led along the run: ${JSON.stringify(point)}`);
  assert.equal(point.y, across.carrier.y);
});

test("PA2: a quicker defender cuts the run off earlier on it", () => {
  const slow = getPressInterceptPoint({ ...across, speed: 60, awareness: 80, ...noReadError });
  const fast = getPressInterceptPoint({ ...across, speed: 95, awareness: 80, ...noReadError });
  assert.ok(fast.x < slow.x, `fast ${fast.x} vs slow ${slow.x}`);
});

test("PA3: everybody leads the run; awareness makes the lead longer and more accurate", () => {
  const read = (awareness) => {
    let error = 0;
    let lead = 0;
    const samples = 400;
    for (let index = 0; index < samples; index += 1) {
      const point = getPressInterceptPoint({
        ...across,
        awareness,
        angleRoll: (index * 0.618) % 1,
        speedRoll: (index * 0.382 + 0.1) % 1,
      });
      error += Math.abs(point.y - across.carrier.y);
      lead += point.x - across.carrier.x;
    }
    return { error: error / samples, lead: lead / samples };
  };
  const poor = read(20);
  const good = read(90);
  assert.ok(poor.lead > 0.5, `a poor reader still leads the run: ${poor.lead}`);
  assert.ok(good.lead > poor.lead, `lead ${good.lead} vs ${poor.lead}`);
  assert.ok(good.error < poor.error, `error ${good.error} vs ${poor.error}`);
});

test("PA4: right next to the carrier he goes straight in", () => {
  const point = getPressInterceptPoint({
    ...across,
    defender: { x: 41, y: 51 },
    awareness: 80,
    ...noReadError,
  });
  assert.deepEqual(point, across.carrier);
});

function approachInput(overrides = {}) {
  return {
    tick: 20,
    defenderId: 1,
    carrierId: 2,
    defenderSide: "home",
    defenderPosition: { x: 52, y: 56 },
    defenderVelocity: { x: 0, y: -4 },
    carrierPosition: { x: 50, y: 50 },
    carrierVelocity: { x: 6, y: 0 },
    ballPosition: { x: 50.6, y: 50 },
    ballTarget: { x: 60, y: 50 },
    defenderStats: {
      tackle: 82,
      balance: 78,
      speed: 76,
      acceleration: 75,
      stamina: 80,
      defenseAwareness: 70,
    },
    carrierStats: { dribbling: 76, balance: 74, speed: 77, acceleration: 78 },
    riskTaking: 0.5,
    hasTankTackle: false,
    state: createIdleTackleState(),
    decisionRoll: 0.99,
    ...overrides,
  };
}

const approachTarget = (overrides) => evaluateTackleDecision(approachInput(overrides)).approachTarget;
const withAwareness = (defenseAwareness) =>
  approachTarget({ defenderStats: { ...approachInput().defenderStats, defenseAwareness } });

test("PA5: the containment point leads the run, further for a better reader", () => {
  const poor = withAwareness(30);
  const good = withAwareness(90);
  assert.ok(poor.x > 50 + 2 - 0.01, `ahead of the carrier on his run: ${JSON.stringify(poor)}`);
  assert.ok(good.x > poor.x, `good ${good.x} vs poor ${poor.x}`);
});

test("PA5: the containment point steps toward the defender's own goal", () => {
  // Home defends the goal at y = 96, away the one at y = 4.
  const home = approachTarget({ defenderSide: "home" });
  const away = approachTarget({ defenderSide: "away" });
  assert.ok(home.y > away.y, `home ${home.y} vs away ${away.y}`);
});
