const path = require("node:path");
process.env.NODE_PATH = path.resolve(__dirname, "..");
require("node:module").Module._initPaths();
require("ts-node/register");

const test = require("node:test");
const assert = require("node:assert/strict");
const { FOUL_RATE } = require("../src/modules/match/match-constants.ts");
const { createDeterministicSkillRandom } = require("../src/modules/match/match-random.util.ts");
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

/**
 * The rolls of one duel, drawn in the engine's order from its own generator.
 * They must not depend on each other: with rolls a fixed step apart every rare
 * foul (a low control roll) also got a low card roll, and a yellow.
 */
function drawRolls(index) {
  const random = createDeterministicSkillRandom(index * 7 + 1, 2);
  return {
    foulRoll: random(),
    successRoll: random(),
    controlRoll: random(),
    cardRoll: random(),
    deflectionSideRoll: random(),
  };
}

function rates({ dribbling = 75, tackle = 75, currentCard = null, defenderY = 47 } = {}) {
  // foul_after_beaten / yellow_after_beaten: logic.md 30 BL4, counted in foul / yellow too.
  const counts = {
    won: 0,
    loose_ball: 0,
    beaten: 0,
    foul: 0,
    yellow: 0,
    foul_after_beaten: 0,
    yellow_after_beaten: 0,
  };
  const samples = 3000;
  for (let index = 0; index < samples; index += 1) {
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
      ...drawRolls(index),
    });
    counts[resolution.outcome] += 1;
    if (resolution.card === "yellow") counts.yellow += 1;
    if (resolution.afterBeaten) {
      counts.foul_after_beaten += 1;
      if (resolution.card === "yellow") counts.yellow_after_beaten += 1;
    }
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

test("logic.md 25.22 TF5: a clean duel from the front is rarely a foul and most fouls are not booked", () => {
  const even = rates();
  // The tackle's own foul (TF5); the foul after being beaten is BL4, below.
  const tackleFoul = even.foul - even.foul_after_beaten;
  const tackleYellow = even.yellow - even.yellow_after_beaten;
  // logic.md 25.62 KF1: a duel he does not win is a duel.
  assert.ok(tackleFoul > 0 && tackleFoul < 0.06 * FOUL_RATE, `foul ${tackleFoul}`);
  assert.ok(tackleYellow / tackleFoul < 0.3, `yellow share ${tackleYellow / tackleFoul}`);
  // logic.md 30 BL4: beaten, he sometimes still catches the man; most fouls stay unbooked.
  assert.ok(
    even.foul_after_beaten > 0 && even.foul_after_beaten < 0.25 * FOUL_RATE,
    `after beaten ${even.foul_after_beaten}`,
  );
  assert.ok(even.foul < 0.35 * FOUL_RATE, `all fouls ${even.foul}`);
  assert.ok(even.yellow / even.foul < 0.4, `yellow share of all fouls ${even.yellow / even.foul}`);
});

test("TF5: a better tackler fouls less, a trickier carrier draws more fouls", () => {
  assert.ok(rates({ tackle: 90 }).foul < rates({ tackle: 55 }).foul);
  assert.ok(rates({ dribbling: 92, tackle: 65 }).foul > rates().foul);
});

test("a booked defender commits fewer fouls", () => {
  const foulChance = (currentCard) =>
    resolveTackleOutcome({
      evaluation: evaluate({ forceChallenge: true }),
      tick: 10,
      ballPosition: { x: 50, y: 50 },
      ballTarget: { x: 50, y: 44 },
      defenderPosition: { x: 50, y: 47 },
      carrierPosition: { x: 50, y: 50 },
      defenderTackle: 75,
      riskTaking: 0.5,
      hasTankTackle: false,
      currentCard,
      foulRoll: 0.99,
      successRoll: 0.99,
      controlRoll: 0.99,
      cardRoll: 0.99,
      deflectionSideRoll: 0.5,
    }).foulChance;
  assert.ok(foulChance("yellow") <= foulChance(null) * 0.7 + 1e-9);
});

test("TF5 / TF6: from behind is a foul far more often, and a beaten defender on a counter may foul on purpose", () => {
  const rearFoul = (counterThreat) => {
    let fouls = 0;
    const samples = 2000;
    for (let index = 0; index < samples; index += 1) {
      const evaluation = evaluate({
        defenderPosition: { x: 50, y: 52 },
        forceChallenge: true,
        counterThreat,
      });
      const resolution = resolveTackleOutcome({
        evaluation,
        tick: 10,
        ballPosition: { x: 50, y: 50 },
        ballTarget: { x: 50, y: 44 },
        defenderPosition: { x: 50, y: 52 },
        carrierPosition: { x: 50, y: 50 },
        defenderTackle: 75,
        riskTaking: 0.5,
        hasTankTackle: false,
        ...drawRolls(index),
      });
      // The tackle's own foul; the foul after being beaten (BL4) is not what TF5 compares.
      if (resolution.outcome === "foul" && !resolution.afterBeaten) fouls += 1;
    }
    return fouls / samples;
  };
  const frontRates = rates();
  const front = frontRates.foul - frontRates.foul_after_beaten;
  const behind = rearFoul(0);
  assert.ok(behind > front * 2.5, `behind ${behind} vs front ${front}`);
  assert.ok(behind > 0.2 * FOUL_RATE && behind < 0.42 * FOUL_RATE, `behind ${behind}`);
  assert.ok(rearFoul(1) > behind, `counter ${rearFoul(1)} vs ${behind}`);
});
