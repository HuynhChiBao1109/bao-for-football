const path = require("node:path");
process.env.NODE_PATH = path.resolve(__dirname, "..");
require("node:module").Module._initPaths();
require("ts-node/register");

// logic.md 25.30: the attacking funnel (FN1–FN2b).
const test = require("node:test");
const assert = require("node:assert/strict");
const { evaluateAttackingRunTiming } = require("../src/modules/match/match-attacking-runs.util.ts");
const {
  FUNNEL_PASS_BALANCE,
  collectAttackingSituation,
  generateAttackingOptions,
  getRunTriggerReadChance,
  isRunTriggeredByPass,
} = require("../src/modules/match/match-attacking-ai.util.ts");

function player(id, role, x, y, quality = 80, overrides = {}) {
  return {
    id,
    teamId: id >= 20 ? 2 : 1,
    role,
    position: { x, y },
    velocity: overrides.velocity ?? { x: 0, y: 0 },
    facing: overrides.facing ?? { x: 0, y: -1 },
    preferredFoot: "right",
    stamina: 0.9,
    stats: {
      lowPass: quality,
      loftedPass: quality,
      dribbling: quality,
      finish: quality,
      acceleration: quality,
      speed: quality,
      vision: quality,
      balance: quality,
      stamina: quality,
      composure: quality,
      anticipation: quality,
      offTheBall: quality,
      ...overrides.stats,
    },
    runMemory: null,
  };
}

test("FN2: reading a ball in behind is a chance that rises with awareness and the passer's vision", () => {
  const low = getRunTriggerReadChance({ runnerAwareness: 30, passerVision: 40 });
  const aware = getRunTriggerReadChance({ runnerAwareness: 95, passerVision: 40 });
  const seen = getRunTriggerReadChance({ runnerAwareness: 30, passerVision: 95 });
  assert.ok(aware > low && seen > low, `${low} ${aware} ${seen}`);
  for (const chance of [low, aware, seen, getRunTriggerReadChance({ runnerAwareness: 0, passerVision: 0 })]) {
    assert.ok(chance >= FUNNEL_PASS_BALANCE.triggerReadMin && chance <= FUNNEL_PASS_BALANCE.triggerReadMax);
  }
  // Nobody reads every ball, nobody misses every one.
  assert.ok(getRunTriggerReadChance({ runnerAwareness: 100, passerVision: 100 }) < 1);
  assert.ok(getRunTriggerReadChance({ runnerAwareness: 0, passerVision: 0 }) > 0);
});

test("FN1: from a crossing position a box runner keeps attacking although the ground lane to him is blocked", () => {
  // Home attacks toward y = 4. The winger is wide on the right, 20 units out.
  const carrier = player(1, "RW", 84, 24, 82, { facing: { x: -1, y: -0.4 } });
  const striker = player(2, "ST", 50, 21, 84);
  const defenders = [
    player(20, "GK", 50, 3, 75),
    player(21, "CB", 45, 18, 75),
    player(22, "CB", 55, 18, 75),
    // Two men right on the ground line from the winger to the striker.
    player(23, "RB", 70, 22.6, 75),
    player(24, "CM", 62, 22.3, 75),
  ];
  const timing = evaluateAttackingRunTiming({
    tick: 40,
    side: "home",
    ball: carrier.position,
    ballVelocity: { x: 0, y: 0 },
    carrier,
    runners: [carrier, striker],
    defenders,
    pressure: 0.2,
    possessionTicks: 5,
    tactics: { tempo: 0.7, directness: 0.6, compactness: 0.5, riskTolerance: 0.6, playersInBox: 0.6 },
  });
  const decision = timing.decisions.find((item) => item.playerId === striker.id);
  assert.ok(decision, "the striker has a run decision");
  assert.equal(decision.carrierCanRelease, true);
  assert.notEqual(decision.state, "AbortRun");
});

test("FN2: a runner waiting on the line is started by the ball in behind, more often when he reads the game", () => {
  const situation = (tick) => ({ goal: { x: 50, y: 4 }, tick, carrier: { stats: { vision: 70 } } });
  const waiting = { state: "PrepareRun", currentStatus: "near_line", safeLineY: 28 };
  const share = (attackAwareness, runTiming = waiting) => {
    let triggered = 0;
    for (let tick = 1; tick <= 600; tick += 1) {
      if (isRunTriggeredByPass(situation(tick), { id: 9, stats: { vision: 70, attackAwareness } }, runTiming)) {
        triggered += 1;
      }
    }
    return triggered / 600;
  };
  const unaware = share(20);
  const aware = share(98);
  const expected = (awareness) => getRunTriggerReadChance({ runnerAwareness: awareness, passerVision: 70 });
  assert.ok(aware > unaware + 0.15, `aware ${aware} vs unaware ${unaware}`);
  assert.ok(Math.abs(aware - expected(98)) < 0.06 && Math.abs(unaware - expected(20)) < 0.06);
  // Already beyond the line, or no room behind it: never.
  assert.equal(share(98, { ...waiting, currentStatus: "offside" }), 0);
  assert.equal(share(98, { ...waiting, safeLineY: 9 }), 0);
  // Only a runner who is waiting is started by the pass (a running one has his own run).
  assert.equal(share(98, { ...waiting, state: "AbortRun" }), 0);
});

test("FN1–FN2 smoke check: a striker on the line in the final third stays a passing option", () => {
  const carrier = player(1, "CM", 50, 40, 84);
  const striker = player(2, "ST", 46, 24, 84, { velocity: { x: 0, y: -2 }, stats: { attackAwareness: 90 } });
  const situation = collectAttackingSituation({
    carrier,
    teammates: [carrier, striker, player(3, "LW", 16, 30, 80)],
    opponents: [player(20, "GK", 50, 3, 75), player(21, "CB", 40, 23, 75), player(22, "CB", 60, 23, 75)],
    ball: carrier.position,
    side: "home",
    tick: 12,
    possessionTicks: 4,
    latestEvent: null,
    lastPassStyle: null,
    tactics: { risk: 0.6, tempo: 0.7, directness: 0.7, compactness: 0.5, shootingPriority: 0.5 },
    activeCombination: null,
    actionMemory: null,
  });
  const styles = generateAttackingOptions(situation)
    .filter((option) => option.kind === "pass" && option.receiverId === striker.id)
    .map((option) => option.passStyle);
  assert.ok(styles.length > 0, "the striker is an option");
});
