require("ts-node/register");

const test = require("node:test");
const assert = require("node:assert/strict");
const { FOUL_RATE } = require("../src/modules/match/match-constants.ts");
const {
  advanceTackleState,
  createCommittedTackleState,
  createIdleTackleState,
  evaluateTackleDecision,
  TACKLE_BALANCE,
  resolveTackleOutcome,
} = require("../src/modules/match/match-tackle.util.ts");

function createEvaluationInput(overrides = {}) {
  return {
    tick: 20,
    defenderId: 1,
    carrierId: 2,
    defenderSide: "home",
    defenderPosition: { x: 50, y: 51.4 },
    defenderVelocity: { x: 0, y: -4 },
    carrierPosition: { x: 50, y: 50 },
    carrierVelocity: { x: 0, y: -3 },
    ballPosition: { x: 50, y: 49.5 },
    ballTarget: { x: 50, y: 43 },
    defenderStats: { tackle: 82, balance: 78, speed: 76, acceleration: 75, stamina: 80 },
    carrierStats: { dribbling: 76, balance: 74, speed: 77, acceleration: 78 },
    riskTaking: 0.5,
    hasTankTackle: false,
    state: createIdleTackleState(),
    decisionRoll: 0,
    ...overrides,
  };
}

test("defender holds shape when too far away", () => {
  const result = evaluateTackleDecision(
    createEvaluationInput({ defenderPosition: { x: 50, y: 68 } }),
  );

  assert.equal(result.action, "hold");
  assert.equal(result.reason, "too_far");
});

test("defender contains the carrier before entering tackle range", () => {
  const result = evaluateTackleDecision(
    createEvaluationInput({ defenderPosition: { x: 50, y: 57 } }),
  );

  assert.equal(result.action, "approach");
  assert.equal(result.reason, "contain");
  assert.ok(result.approachTarget.y < 50);
});

test("balanced AI avoids a tackle from behind", () => {
  // logic.md 25.22 TF2: from behind in harmless play he goes in ~25 % of the time.
  const result = evaluateTackleDecision(createEvaluationInput({ angleRoll: 0.6 }));

  assert.equal(result.fromBehind, true);
  assert.equal(result.action, "approach");
  assert.equal(result.reason, "bad_angle");
});

test("close front challenge uses a standing tackle", () => {
  const result = evaluateTackleDecision(
    createEvaluationInput({
      defenderPosition: { x: 50, y: 48.7 },
      defenderVelocity: { x: 0, y: 3 },
    }),
  );

  assert.equal(result.action, "commit");
  assert.equal(result.style, "standing");
});

test("logic.md 25.62 KF2: out of reach in harmless play he never slides, whatever the roll; he stays on his feet", () => {
  for (const defenderPosition of [{ x: 50, y: 46.6 }, { x: 50, y: 48.2 }]) {
    const result = evaluateTackleDecision(
      createEvaluationInput({ defenderPosition, defenderVelocity: { x: 0, y: 4 }, styleRoll: 0 }),
    );
    assert.ok(result.danger < TACKLE_BALANCE.slideFromDanger);
    assert.notEqual(result.style, "sliding");
  }
});

test("KF3: a slide from behind is the worst foul: nearly always a card", () => {
  const cards = (style, fromBehind) => {
    const evaluation = {
      ...evaluateTackleDecision(
        createEvaluationInput({ defenderPosition: { x: 50, y: 48.7 }, defenderVelocity: { x: 0, y: 3 } }),
      ),
      style,
      fromBehind,
    };
    let booked = 0;
    let sentOff = 0;
    for (let index = 0; index < 200; index += 1) {
      const result = resolveTackleOutcome({
        evaluation,
        ballPosition: { x: 50, y: 50 },
        ballTarget: { x: 50, y: 45 },
        defenderPosition: { x: 50, y: 48.7 },
        defenderTackle: 70,
        riskTaking: 0.5,
        foulRoll: 0,
        cardRoll: (index + 0.5) / 200,
        successRoll: 0.5,
        controlRoll: 0.5,
        currentCard: null,
      });
      assert.equal(result.outcome, "foul");
      if (result.card) booked += 1;
      if (result.card === "red") sentOff += 1;
    }
    return { booked: booked / 200, sentOff: sentOff / 200 };
  };
  const rearSlide = cards("sliding", true);
  assert.ok(rearSlide.booked >= 0.75, JSON.stringify(rearSlide));
  assert.ok(rearSlide.sentOff > 0.05 && rearSlide.sentOff < 0.4, JSON.stringify(rearSlide));
  for (const other of [cards("sliding", false), cards("standing", true), cards("standing", false)]) {
    assert.ok(other.booked < rearSlide.booked && other.sentOff < rearSlide.sentOff);
  }
});

// logic.md 25.22 TF4: a slide is a last resort, common only when it is dangerous.
function slideShare(overrides) {
  let slides = 0;
  const samples = 400;
  for (let index = 0; index < samples; index += 1) {
    const result = evaluateTackleDecision(
      createEvaluationInput({ styleRoll: (index + 0.5) / samples, ...overrides }),
    );
    if (result.action === "commit" && result.style === "sliding") slides += 1;
  }
  return slides / samples;
}

test("TF4 / TF12: out of standing reach he rarely slides in harmless midfield, often on a counter, less in his own box", () => {
  const harmless = slideShare({
    defenderPosition: { x: 50, y: 46.6 },
    defenderVelocity: { x: 0, y: 4 },
  });
  const dangerous = slideShare({
    defenderPosition: { x: 50, y: 83.6 },
    defenderVelocity: { x: 0, y: 4 },
    carrierPosition: { x: 50, y: 87 },
    ballPosition: { x: 50, y: 86.5 },
    ballTarget: { x: 50, y: 92 },
    carrierVelocity: { x: 0, y: 3 },
    // He has decided to go in despite the angle (TF2); this measures the slide.
    angleRoll: 0,
  });
  const counter = slideShare({
    defenderPosition: { x: 50, y: 46.6 },
    defenderVelocity: { x: 0, y: 4 },
    counterThreat: 1,
  });
  // "dangerous" is inside his own box: a foul there is a penalty (TF12).
  assert.ok(harmless < 0.25, `harmless ${harmless}`);
  assert.ok(counter > 0.6, `counter ${counter}`);
  assert.ok(dangerous > harmless * 5, `in box ${dangerous} vs harmless ${harmless}`);
  assert.ok(dangerous < counter, `in box ${dangerous} vs counter ${counter}`);
});

test("TF2: a presser behind the carrier mostly contains in harmless play, goes in on a counter", () => {
  const goIn = (overrides) => {
    let commits = 0;
    const samples = 400;
    for (let index = 0; index < samples; index += 1) {
      const result = evaluateTackleDecision(
        createEvaluationInput({
          forceChallenge: true,
          optionalChallenge: true,
          angleRoll: (index + 0.5) / samples,
          styleRoll: 0.99,
          ...overrides,
        }),
      );
      if (result.action === "commit") commits += 1;
    }
    return commits / samples;
  };
  const harmlessBehind = goIn({});
  const counterBehind = goIn({ counterThreat: 1 });
  const harmlessFront = goIn({
    defenderPosition: { x: 50, y: 48.7 },
    defenderVelocity: { x: 0, y: 3 },
  });
  const aggressive = goIn({ riskTaking: 0.95 });
  assert.ok(harmlessBehind > 0.1 && harmlessBehind < 0.35, `behind ${harmlessBehind}`);
  assert.ok(counterBehind > 0.5, `counter ${counterBehind}`);
  assert.ok(harmlessFront > 0.65, `front ${harmlessFront}`);
  assert.ok(aggressive > harmlessBehind, `aggressive ${aggressive}`);
});

test("clean tackle wins possession then enters recovery and cooldown", () => {
  const evaluation = evaluateTackleDecision(
    createEvaluationInput({
      defenderPosition: { x: 50, y: 48.7 },
      defenderVelocity: { x: 0, y: 3 },
    }),
  );
  assert.equal(evaluation.action, "commit");

  const resolution = resolveTackleOutcome({
    evaluation,
    tick: 20,
    ballPosition: { x: 50, y: 49.5 },
    ballTarget: { x: 50, y: 43 },
    defenderPosition: { x: 50, y: 48.7 },
    carrierPosition: { x: 50, y: 50 },
    defenderTackle: 82,
    riskTaking: 0.5,
    hasTankTackle: false,
    foulRoll: 0.99,
    successRoll: 0,
    controlRoll: 0,
    cardRoll: 0.99,
    deflectionSideRoll: 0.5,
  });
  const committed = createCommittedTackleState(undefined, resolution, 2, 20);

  assert.equal(resolution.outcome, "won");
  assert.equal(committed.phase, "commit");
  assert.ok(committed.cooldownUntilTick > committed.recoveryUntilTick);
  assert.equal(advanceTackleState(committed, 21, 2).phase, "recovery");
});

test("high-risk sliding tackle from behind can produce a card", () => {
  const evaluation = evaluateTackleDecision(
    createEvaluationInput({
      defenderPosition: { x: 50, y: 77 },
      carrierPosition: { x: 50, y: 80 },
      ballPosition: { x: 50, y: 80.4 },
      ballTarget: { x: 50, y: 90 },
      defenderVelocity: { x: 0, y: 8 },
      carrierVelocity: { x: 0, y: 4 },
      riskTaking: 0.95,
      angleRoll: 0,
      styleRoll: 0,
    }),
  );
  assert.equal(evaluation.action, "commit");

  const resolution = resolveTackleOutcome({
    evaluation: { ...evaluation, style: "sliding" },
    tick: 20,
    ballPosition: { x: 50, y: 80.4 },
    ballTarget: { x: 50, y: 90 },
    defenderPosition: { x: 50, y: 77 },
    carrierPosition: { x: 50, y: 80 },
    defenderTackle: 60,
    riskTaking: 0.95,
    hasTankTackle: false,
    foulRoll: 0,
    successRoll: 0.99,
    controlRoll: 0.99,
    cardRoll: 0,
    deflectionSideRoll: 0.5,
  });

  assert.equal(resolution.outcome, "foul");
  assert.ok(resolution.card === "yellow" || resolution.card === "red");
});

test("recovery and cooldown prevent tackle spam", () => {
  const recoveryState = {
    ...createIdleTackleState(),
    phase: "recovery",
    recoveryUntilTick: 25,
    cooldownUntilTick: 30,
  };

  assert.equal(
    evaluateTackleDecision(createEvaluationInput({ state: recoveryState, tick: 22 })).reason,
    "recovering",
  );
  assert.equal(
    evaluateTackleDecision(createEvaluationInput({ state: recoveryState, tick: 27 })).reason,
    "cooldown",
  );
});

// logic.md 25.22 TF9: defenseAwareness shifts the chances, it never decides alone.
test("TF9: an aware defender goes in from behind less, slides less when harmless and fouls less", () => {
  const stats = (defenseAwareness) => ({
    tackle: 82,
    balance: 78,
    speed: 76,
    acceleration: 75,
    stamina: 80,
    defenseAwareness,
  });
  const rate = (overrides, accept) => {
    let hits = 0;
    const samples = 400;
    for (let index = 0; index < samples; index += 1) {
      const roll = (index + 0.5) / samples;
      if (accept(evaluateTackleDecision(createEvaluationInput({ ...overrides, angleRoll: roll, styleRoll: roll })))) {
        hits += 1;
      }
    }
    return hits / samples;
  };
  const goInBehind = (awareness) =>
    rate(
      { forceChallenge: true, optionalChallenge: true, defenderStats: stats(awareness) },
      (result) => result.action === "commit",
    );
  assert.ok(goInBehind(90) < goInBehind(70), `aware ${goInBehind(90)} vs ${goInBehind(70)}`);
  assert.ok(goInBehind(40) > goInBehind(70));
  assert.ok(goInBehind(90) > 0, "even an aware defender sometimes goes in");

  const harmlessSlide = (awareness) =>
    rate(
      { defenderPosition: { x: 50, y: 46.6 }, defenderVelocity: { x: 0, y: 4 }, defenderStats: stats(awareness) },
      (result) => result.style === "sliding",
    );
  assert.ok(harmlessSlide(95) <= harmlessSlide(40));

  const foulChance = (awareness) => {
    const evaluation = evaluateTackleDecision(
      createEvaluationInput({
        defenderPosition: { x: 50, y: 48.7 },
        defenderVelocity: { x: 0, y: 3 },
        defenderStats: stats(awareness),
      }),
    );
    return resolveTackleOutcome({
      evaluation,
      tick: 20,
      ballPosition: { x: 50, y: 49.5 },
      ballTarget: { x: 50, y: 43 },
      defenderPosition: { x: 50, y: 48.7 },
      carrierPosition: { x: 50, y: 50 },
      defenderTackle: 82,
      riskTaking: 0.5,
      hasTankTackle: false,
      foulRoll: 0.99,
      successRoll: 0.99,
      controlRoll: 0.99,
      cardRoll: 0.99,
      deflectionSideRoll: 0.5,
    }).foulChance;
  };
  assert.ok(foulChance(90) < foulChance(50), `aware ${foulChance(90)} vs ${foulChance(50)}`);
});

// logic.md 25.22 TF10 / TF12: late chases foul more; in his own box he stays on his feet.
test("TF10 / TF12: a late chase on a runner at goal fouls more, the same tackle in his own box far less", () => {
  const foulChanceAt = (ballY, overrides = {}) => {
    const carrier = { x: 50, y: ballY + 0.5 };
    const input = createEvaluationInput({
      defenderPosition: { x: 50, y: ballY - 1.4 },
      defenderVelocity: { x: 0, y: 6 },
      carrierPosition: carrier,
      carrierVelocity: { x: 0, y: 4 },
      ballPosition: { x: 50, y: ballY },
      ballTarget: { x: 50, y: ballY + 6 },
      forceChallenge: true,
      angleRoll: 0,
      styleRoll: 0.99,
      ...overrides,
    });
    const evaluation = evaluateTackleDecision(input);
    assert.equal(evaluation.action, "commit");
    return resolveTackleOutcome({
      evaluation,
      tick: 20,
      ballPosition: input.ballPosition,
      ballTarget: input.ballTarget,
      defenderPosition: input.defenderPosition,
      carrierPosition: carrier,
      defenderTackle: 82,
      riskTaking: 0.5,
      hasTankTackle: false,
      foulRoll: 0.99,
      successRoll: 0.99,
      controlRoll: 0.99,
      cardRoll: 0.99,
      deflectionSideRoll: 0.5,
    }).foulChance;
  };
  // Home defender, own goal at y 96: the carrier runs at it, the defender chases.
  const edgeOfBox = foulChanceAt(72);
  const inBox = foulChanceAt(84);
  const harmless = foulChanceAt(45);
  assert.ok(edgeOfBox > harmless + 0.1 * FOUL_RATE, `edge ${edgeOfBox} vs harmless ${harmless}`);
  assert.ok(inBox < edgeOfBox * 0.6, `in box ${inBox} vs edge ${edgeOfBox}`);
});
