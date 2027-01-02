const path = require("node:path");
process.env.NODE_PATH = path.resolve(__dirname, "..");
require("node:module").Module._initPaths();
require("ts-node/register");

// logic.md 30 (BL1, BL2, BL4): what the new challenges add to the tackle
// model. Every term is a chance that moves the right way and stays in its clamp.
const test = require("node:test");
const assert = require("node:assert/strict");
const { FOUL_RATE } = require("../src/modules/match/match-constants.ts");
const {
  TACKLE_BALANCE,
  createIdleTackleState,
  evaluateTackleDecision,
  resolveTackleOutcome,
} = require("../src/modules/match/match-tackle.util.ts");

// Away defends y = 4: a home carrier runs up the pitch at a defender in front of him.
function evaluationInput(overrides = {}) {
  return {
    tick: 20,
    defenderId: 1,
    carrierId: 2,
    defenderSide: "away",
    defenderPosition: { x: 50, y: 48.4 },
    defenderVelocity: { x: 0, y: 2 },
    carrierPosition: { x: 50, y: 50 },
    carrierVelocity: { x: 0, y: -3 },
    ballPosition: { x: 50, y: 49.6 },
    ballTarget: { x: 50, y: 43 },
    defenderStats: {
      tackle: 70,
      balance: 70,
      speed: 70,
      acceleration: 70,
      stamina: 70,
      defenseAwareness: 70,
    },
    carrierStats: { dribbling: 70, balance: 70, speed: 70, acceleration: 70 },
    riskTaking: 0.5,
    hasTankTackle: false,
    state: createIdleTackleState(),
    decisionRoll: 0,
    forceChallenge: true,
    ...overrides,
  };
}

function resolve(evaluation, overrides = {}) {
  return resolveTackleOutcome({
    evaluation,
    tick: 20,
    ballPosition: { x: 50, y: 49.6 },
    ballTarget: { x: 50, y: 43 },
    defenderPosition: { x: 50, y: 48.4 },
    carrierPosition: { x: 50, y: 50 },
    defenderTackle: 70,
    riskTaking: 0.5,
    hasTankTackle: false,
    currentCard: null,
    foulRoll: 0.999,
    successRoll: 0.999,
    controlRoll: 0.999,
    cardRoll: 0.999,
    deflectionSideRoll: 0.5,
    ...overrides,
  });
}

test("BL1: a defender who steps into the carry path reaches a ball he could not tackle from where he stands", () => {
  // 8.4 m from the ball: out of sliding reach even in a forced duel.
  const far = { defenderPosition: { x: 50, y: 41.6 }, defenderVelocity: { x: 0, y: 0 } };
  const standing = evaluateTackleDecision(evaluationInput(far));
  assert.notEqual(standing.action, "commit");
  const stepping = evaluateTackleDecision(
    evaluationInput({ ...far, stepIn: { reachMeters: 6, lateness: 0.4 } }),
  );
  assert.equal(stepping.action, "commit");
  assert.equal(stepping.lateness, 0.4);
  // Recovery and cooldown still apply to a step-in.
  const recovering = evaluateTackleDecision(
    evaluationInput({
      ...far,
      stepIn: { reachMeters: 6, lateness: 0 },
      state: { ...createIdleTackleState(), phase: "recovery", recoveryUntilTick: 30 },
    }),
  );
  assert.equal(recovering.action, "hold");
});

test("BL4: stepping in late he catches the man more often and the ball less often, within the clamps", () => {
  const at = (lateness) =>
    resolve(
      evaluateTackleDecision(evaluationInput({ stepIn: { reachMeters: 0, lateness } })),
    );
  const inTime = at(0);
  const half = at(0.5);
  const late = at(1);
  assert.ok(late.foulChance > half.foulChance && half.foulChance > inTime.foulChance);
  assert.ok(late.successChance < half.successChance && half.successChance < inTime.successChance);
  assert.ok(
    Math.abs(late.foulChance - inTime.foulChance - FOUL_RATE * TACKLE_BALANCE.lateStepInFoul) < 1e-9,
    "the whole late term at lateness 1",
  );
  for (const item of [inTime, half, late]) {
    assert.ok(item.foulChance >= FOUL_RATE * TACKLE_BALANCE.minFoulChance);
    assert.ok(item.foulChance <= TACKLE_BALANCE.maxFoulChance);
    assert.ok(item.successChance >= 0.15 && item.successChance <= 0.8);
  }
  // Lateness outside 0–1 is read as its nearest end.
  assert.equal(at(4).foulChance, late.foulChance);
  assert.equal(at(-2).foulChance, inTime.foulChance);
});

test("BL4: a late step-in that is a foul is booked more often", () => {
  const yellowShare = (lateness) => {
    const evaluation = evaluateTackleDecision(
      evaluationInput({ stepIn: { reachMeters: 0, lateness } }),
    );
    let yellow = 0;
    const samples = 400;
    for (let index = 0; index < samples; index += 1) {
      const result = resolve(evaluation, { foulRoll: 0, cardRoll: (index + 0.5) / samples });
      assert.equal(result.outcome, "foul");
      if (result.card === "yellow") yellow += 1;
    }
    return yellow / samples;
  };
  assert.ok(yellowShare(1) > yellowShare(0) + 0.02, `${yellowShare(1)} vs ${yellowShare(0)}`);
  assert.ok(yellowShare(1) < 0.6, "still mostly a free kick only");
});

test("BL2 / BL4: a challenge on a passer as he releases the ball is a foul more often than one on a carrier", () => {
  const carrier = resolve(evaluateTackleDecision(evaluationInput({ optionalChallenge: true, angleRoll: 0 })));
  const passer = resolve(
    evaluateTackleDecision(evaluationInput({ optionalChallenge: true, angleRoll: 0, onRelease: true })),
  );
  assert.ok(
    Math.abs(passer.foulChance - carrier.foulChance - FOUL_RATE * TACKLE_BALANCE.lateReleaseFoul) < 1e-9,
    `${passer.foulChance} vs ${carrier.foulChance}`,
  );
  assert.ok(passer.foulChance < 0.5, "most release challenges are still clean or beaten");
});

// The share of "beaten" challenges that end in a foul, over the roll that decides it.
function beatenFoulShare(evaluationOverrides = {}, resolveOverrides = {}) {
  const evaluation = evaluateTackleDecision(evaluationInput(evaluationOverrides));
  assert.equal(evaluation.action, "commit");
  let fouls = 0;
  const samples = 1000;
  for (let index = 0; index < samples; index += 1) {
    const result = resolve(evaluation, {
      controlRoll: (index + 0.5) / samples,
      ...resolveOverrides,
    });
    assert.ok(result.outcome === "foul" || result.outcome === "beaten");
    if (result.outcome === "foul") {
      assert.equal(result.afterBeaten, true);
      fouls += 1;
    }
  }
  return fouls / samples;
}

test("BL4: beaten in the challenge, he sometimes catches the man as he goes past: never always, never never", () => {
  const base = beatenFoulShare();
  // logic.md 25.62 KF1: was 0.1–0.3.
  assert.ok(base > 0.02 * FOUL_RATE && base < 0.14 * FOUL_RATE, `average defender in midfield: ${base}`);
  // Clumsy and rash defenders do it more; a good tackler who reads the game less.
  assert.ok(beatenFoulShare({}, { defenderTackle: 45 }) > base);
  assert.ok(beatenFoulShare({}, { defenderTackle: 92 }) < base);
  assert.ok(beatenFoulShare({ riskTaking: 0.9 }, { riskTaking: 0.9 }) > base);
  assert.ok(beatenFoulShare({ riskTaking: 0.1 }, { riskTaking: 0.1 }) < base);
  const aware = beatenFoulShare({
    defenderStats: { ...evaluationInput().defenderStats, defenseAwareness: 95 },
  });
  assert.ok(aware < base, `aware ${aware} vs ${base}`);
  // A trickier carrier draws more of them.
  const tricky = beatenFoulShare({
    carrierStats: { dribbling: 96, balance: 92, speed: 90, acceleration: 90 },
  });
  assert.ok(tricky > base, `tricky ${tricky} vs ${base}`);
  // A booked player holds back.
  assert.ok(beatenFoulShare({}, { currentCard: "yellow" }) < base);

  const worst = beatenFoulShare(
    {
      riskTaking: 1,
      defenderStats: { tackle: 20, balance: 40, speed: 40, acceleration: 40, stamina: 40, defenseAwareness: 20 },
      carrierStats: { dribbling: 99, balance: 99, speed: 99, acceleration: 99 },
    },
    { riskTaking: 1, defenderTackle: 20 },
  );
  const best = beatenFoulShare(
    {
      riskTaking: 0,
      defenderStats: { tackle: 99, balance: 99, speed: 99, acceleration: 99, stamina: 99, defenseAwareness: 99 },
      carrierStats: { dribbling: 30, balance: 30, speed: 30, acceleration: 30 },
    },
    { riskTaking: 0, defenderTackle: 99 },
  );
  assert.ok(worst <= FOUL_RATE * TACKLE_BALANCE.beatenFoulMax + 0.002, `never certain (${worst})`);
  assert.ok(best >= FOUL_RATE * TACKLE_BALANCE.beatenFoulMin - 0.002, `anyone can mistime it (${best})`);
});

test("BL4 / TF12: nearer his goal he hangs on more often, but in his own box far less (a penalty)", () => {
  const midfield = beatenFoulShare();
  // 32 units from his goal line: dangerous, outside the box.
  const nearGoal = beatenFoulShare({
    defenderPosition: { x: 50, y: 30.4 },
    carrierPosition: { x: 50, y: 32 },
    ballPosition: { x: 50, y: 31.6 },
    ballTarget: { x: 50, y: 26 },
  });
  const inBox = beatenFoulShare({
    defenderPosition: { x: 50, y: 16.4 },
    carrierPosition: { x: 50, y: 18 },
    ballPosition: { x: 50, y: 17.6 },
    ballTarget: { x: 50, y: 12 },
  });
  assert.ok(nearGoal > midfield, `${nearGoal} vs ${midfield}`);
  assert.ok(inBox < nearGoal * 0.6, `${inBox} vs ${nearGoal}`);
});

test("BL4: a foul after being beaten is a free kick, sometimes a booking, a second yellow is a red", () => {
  const evaluation = evaluateTackleDecision(evaluationInput());
  const plain = resolve(evaluation, { controlRoll: 0, cardRoll: 0.99 });
  assert.equal(plain.outcome, "foul");
  assert.equal(plain.card, null);
  const booked = resolve(evaluation, { controlRoll: 0, cardRoll: 0 });
  assert.equal(booked.card, "yellow");
  const second = resolve(evaluation, { controlRoll: 0, cardRoll: 0, currentCard: "yellow" });
  assert.equal(second.card, "red");
  // He got the ball or a touch: nothing changes for those outcomes.
  assert.equal(resolve(evaluation, { successRoll: 0, controlRoll: 0 }).outcome, "won");
});
