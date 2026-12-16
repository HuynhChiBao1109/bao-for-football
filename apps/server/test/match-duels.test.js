const path = require("node:path");
process.env.NODE_PATH = path.resolve(__dirname, "..");
require("node:module").Module._initPaths();
require("ts-node/register");

const test = require("node:test");
const assert = require("node:assert/strict");
const {
  createIdleTackleState,
  evaluateTackleDecision,
  resolveTackleOutcome,
} = require("../src/modules/match/match-tackle.util.ts");

// plan.md 1.6: take-ons and tight challenges are real duels whose outcome
// depends on the players, with fouls and cards at realistic rates.

function evaluate(overrides = {}) {
  return evaluateTackleDecision({
    tick: 10,
    defenderId: 2,
    carrierId: 1,
    defenderSide: "away",
    defenderPosition: { x: 50, y: 47 },
    defenderVelocity: { x: 0, y: 0 },
    carrierPosition: { x: 50, y: 50 },
    carrierVelocity: { x: 0, y: -4 },
    ballPosition: { x: 50, y: 50 },
    ballTarget: { x: 50, y: 44 },
    defenderStats: { tackle: 75, balance: 75, speed: 75, acceleration: 75, stamina: 75 },
    carrierStats: { dribbling: 75, balance: 75, speed: 75, acceleration: 75 },
    riskTaking: 0.5,
    hasTankTackle: false,
    state: null,
    decisionRoll: 0.99,
    ...overrides,
  });
}

function rates({ dribbling = 75, tackle = 75, currentCard = null, defenderY = 47 } = {}) {
  const counts = { won: 0, loose_ball: 0, beaten: 0, foul: 0, yellow: 0 };
  const samples = 3000;
  for (let index = 0; index < samples; index += 1) {
    const roll = (salt) => ((index * 9301 + salt * 49297) % 233280) / 233280;
    const evaluation = evaluate({
      defenderPosition: { x: 50, y: defenderY },
      defenderStats: { tackle, balance: 75, speed: 75, acceleration: 75, stamina: 75 },
      carrierStats: { dribbling, balance: 75, speed: 75, acceleration: 75 },
      forceChallenge: true,
    });
    const resolution = resolveTackleOutcome({
      evaluation,
      tick: 10,
      ballPosition: { x: 50, y: 50 },
      ballTarget: { x: 50, y: 44 },
      defenderPosition: { x: 50, y: defenderY },
      carrierPosition: { x: 50, y: 50 },
      defenderTackle: tackle,
      riskTaking: 0.5,
      hasTankTackle: false,
      currentCard,
      foulRoll: roll(2),
      successRoll: roll(3),
      controlRoll: roll(4),
      cardRoll: roll(5),
      deflectionSideRoll: roll(6),
    });
    counts[resolution.outcome] += 1;
    if (resolution.card === "yellow") counts.yellow += 1;
  }
  return Object.fromEntries(Object.entries(counts).map(([key, value]) => [key, value / samples]));
}

test("an unforced defender in reach may still wait for a better touch", () => {
  const evaluation = evaluate();
  assert.equal(evaluation.action, "approach");
  assert.equal(evaluation.reason, "wait_for_touch");
});

test("a forced duel makes the defender commit, a few metres further out too", () => {
  assert.equal(evaluate({ forceChallenge: true }).action, "commit");
  // ~5.4 m away: out of normal reach, inside the reach of a duel the carrier runs into.
  const further = evaluate({ forceChallenge: true, defenderPosition: { x: 50, y: 45 } });
  assert.equal(further.action, "commit");
  assert.equal(further.forced, true);
});

test("a forced duel still respects the defender's cooldown", () => {
  const evaluation = evaluate({
    forceChallenge: true,
    state: { ...createIdleTackleState(), cooldownUntilTick: 20 },
  });
  assert.equal(evaluation.action, "hold");
  assert.equal(evaluation.reason, "cooldown");
});

test("the carrier wins more duels the better he dribbles relative to the tackler", () => {
  const weak = rates({ dribbling: 60, tackle: 85 });
  const even = rates();
  const strong = rates({ dribbling: 90, tackle: 65 });
  const carrierKeeps = (r) => r.beaten + r.loose_ball / 2 + r.foul;
  assert.ok(carrierKeeps(weak) < carrierKeeps(even));
  assert.ok(carrierKeeps(even) < carrierKeeps(strong));
  assert.ok(carrierKeeps(even) > 0.4 && carrierKeeps(even) < 0.65, `even ${carrierKeeps(even)}`);
});

test("about one duel in five is a foul and most fouls are not booked", () => {
  const even = rates();
  assert.ok(even.foul > 0.12 && even.foul < 0.32, `foul ${even.foul}`);
  assert.ok(even.yellow / even.foul < 0.3, `yellow share ${even.yellow / even.foul}`);
});

test("a booked defender commits fewer fouls", () => {
  assert.ok(rates({ currentCard: "yellow" }).foul < rates().foul * 0.7);
});
