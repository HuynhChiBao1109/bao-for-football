const path = require("node:path");
process.env.NODE_PATH = path.resolve(__dirname, "..");
require("node:module").Module._initPaths();
require("ts-node/register");

const test = require("node:test");
const assert = require("node:assert/strict");
const {
  estimateAerialDuel,
  getAttackWinChance,
  getInTimeChance,
  resolveAerialDuel,
} = require("../src/modules/match/match-aerial-duel.util.ts");
const { estimatePassInterceptionChance } = require("../src/modules/match/match-pass-interception.util.ts");

// logic.md 25.21: every step of the aerial duel is a rate driven by the
// players' stats; the tests check rates over many seeds and the direction in
// which each stat moves them, never a single fixed result.

function player(id, x, y, overrides = {}) {
  return {
    id,
    position: { x, y },
    velocity: { x: 0, y: 0 },
    speed: 70,
    acceleration: 70,
    heading: 65,
    jumping: 65,
    balance: 65,
    technique: 65,
    ...overrides,
  };
}

/** A long ball from the home half (home attacks toward y = 0) to a striker. */
function longBall(overrides = {}) {
  return {
    from: { x: 50, y: 70 },
    landing: { x: 50, y: 36 },
    passStyle: "long",
    receiver: player(9, 50, 37),
    defenders: [player(4, 51, 35)],
    attackDirection: -1,
    ...overrides,
  };
}

function seeded(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function sample(input, runs = 4000) {
  const counts = { none: 0 };
  for (let run = 0; run < runs; run += 1) {
    const result = resolveAerialDuel(input, seeded(run * 7919 + 13));
    const key = result ? result.outcome : "none";
    counts[key] = (counts[key] ?? 0) + 1;
  }
  const rate = (...keys) => keys.reduce((sum, key) => sum + (counts[key] ?? 0), 0) / runs;
  return {
    counts,
    contested: 1 - rate("none"),
    attackWins: rate("attack_control", "attack_header", "attack_knock_down"),
    defenceWins: rate("defence_clear", "defence_keep", "defence_knock_down"),
    fouls: rate("foul_by_attacker", "foul_by_defender"),
    rate,
  };
}

test("AD1: being in time is a smooth rate of the seconds to spare", () => {
  assert.ok(Math.abs(getInTimeChance(0) - 0.5) < 1e-9);
  assert.ok(getInTimeChance(0.2) > 0.7 && getInTimeChance(0.2) < 0.76);
  assert.ok(getInTimeChance(-0.6) < 0.06 && getInTimeChance(-0.6) > 0);
  assert.ok(getInTimeChance(0.1) > getInTimeChance(0) && getInTimeChance(0) > getInTimeChance(-0.1));
});

test("AD2: a ball nobody can reach is easy, a marker under it makes a duel likely", () => {
  const free = sample(longBall({ defenders: [player(4, 85, 70)] }));
  assert.ok(free.contested < 0.03, `free ${free.contested}`);
  const marked = sample(longBall());
  assert.ok(marked.contested > 0.85, `marked ${marked.contested}`);
  // Never certain either way.
  assert.ok(marked.contested < 1);
});

test("AD3 / AD18: equal players arriving together: the attacker, his back to the ball, wins about one in three", () => {
  const duel = sample(longBall());
  const share = duel.attackWins / (duel.attackWins + duel.defenceWins);
  assert.ok(share > 0.24 && share < 0.4, `attack share ${share}`);
  // A ball from the side is seen by both: close to even, as before.
  const side = sample(longBall({ from: { x: 5, y: 36 } }));
  const sideShare = side.attackWins / (side.attackWins + side.defenceWins);
  assert.ok(sideShare > 0.38 && sideShare < 0.56, `from the side ${sideShare}`);
});

test("AD3: heading, jumping and balance shift the odds, never to a sure win", () => {
  const base = longBall();
  const chanceWith = (receiverStats, defenderStats = {}) =>
    getAttackWinChance({
      receiver: { ...base.receiver, ...receiverStats },
      defender: { ...base.defenders[0], ...defenderStats },
      receiverSpare: 0.3,
      defenderSpare: 0.3,
      landing: base.landing,
      attackDirection: -1,
    });
  const even = chanceWith({});
  assert.ok(chanceWith({ heading: 85 }) > even);
  assert.ok(chanceWith({ jumping: 85 }) > even);
  assert.ok(chanceWith({ balance: 85 }) > even);
  assert.ok(chanceWith({}, { heading: 85, jumping: 85 }) < even);
  const tower = chanceWith({ heading: 95, jumping: 95, balance: 95 }, { heading: 45, jumping: 45, balance: 45 });
  assert.ok(tower > 0.9 && tower < 1, `tower ${tower}`);
  const weak = chanceWith({ heading: 45, jumping: 45, balance: 45 }, { heading: 95, jumping: 95, balance: 95 });
  assert.ok(weak < 0.1 && weak > 0, `weak ${weak}`);
});

test("AD3: the one who gets under it first has the edge", () => {
  const late = sample(longBall({ receiver: player(9, 50, 44) }));
  const early = sample(longBall({ defenders: [player(4, 51, 30)] }));
  const share = (duel) => duel.attackWins / Math.max(1e-9, duel.attackWins + duel.defenceWins);
  assert.ok(share(late) < share(sample(longBall())));
  assert.ok(share(early) > share(sample(longBall())));
});

test("AD4 / AD5: outcomes are mixed; winning clearly gives cleaner results", () => {
  const even = sample(longBall());
  for (const key of [
    "attack_control",
    "attack_header",
    "attack_knock_down",
    "defence_clear",
    "defence_keep",
    "defence_knock_down",
  ]) {
    assert.ok((even.counts[key] ?? 0) > 0, `${key} never happens`);
  }
  const strong = sample(
    longBall({ receiver: player(9, 50, 37, { heading: 92, jumping: 92, balance: 90 }) }),
  );
  const cleanShare = (duel) =>
    duel.rate("attack_control") / Math.max(1e-9, duel.attackWins);
  assert.ok(cleanShare(strong) > cleanShare(even), "a clear win is controlled more often");
});

test("AD5: near his own goal the defender heads it away more often", () => {
  const midfield = sample(longBall());
  const box = sample(
    longBall({
      from: { x: 20, y: 30 },
      landing: { x: 50, y: 10 },
      passStyle: "cross",
      receiver: player(9, 50, 11),
      defenders: [player(4, 51, 9)],
    }),
  );
  const clearShare = (duel) => duel.rate("defence_clear") / Math.max(1e-9, duel.defenceWins);
  assert.ok(clearShare(box) > clearShare(midfield));
});

test("AD6: fouls are a small share of contested duels", () => {
  const duel = sample(longBall(), 8000);
  const share = duel.fouls / duel.contested;
  assert.ok(share > 0.025 && share < 0.09, `foul share ${share}`);
});

test("AD9: the passer prices a strong aerial defender at the landing point", () => {
  const free = estimateAerialDuel(longBall({ defenders: [player(4, 85, 70)] }));
  const even = estimateAerialDuel(longBall());
  const giant = estimateAerialDuel(
    longBall({ defenders: [player(4, 51, 35, { heading: 95, jumping: 95, balance: 92 })] }),
  );
  const targetMan = estimateAerialDuel(
    longBall({ receiver: player(9, 50, 37, { heading: 95, jumping: 95, balance: 92 }) }),
  );
  assert.ok(free.lossChance < 0.03);
  assert.ok(giant.lossChance > even.lossChance);
  assert.ok(targetMan.lossChance < even.lossChance);
  assert.ok(even.lossChance > 0.2 && even.lossChance < 0.7, `even ${even.lossChance}`);
});

test("AD9: the interception estimate uses the duel when it knows the receiver", () => {
  const input = longBall();
  const estimate = estimatePassInterceptionChance({
    from: input.from,
    to: input.landing,
    receiverPosition: input.receiver.position,
    passStyle: "long",
    passerAccuracy: 75,
    defenders: input.defenders.map((item) => ({ ...item, tackle: 65 })),
    receiver: input.receiver,
    attackDirection: -1,
  });
  assert.ok(Math.abs(estimate - estimateAerialDuel(input).lossChance) < 1e-9);
});

test("AD9 / AD16 agree: the drop-point duel's loss rate matches the passer's estimate", () => {
  const { predictDropGap, resolveAerialDuelAtDrop, getFlightSeconds } = require("../src/modules/match/match-aerial-duel.util.ts");
  const input = longBall();
  const flight = getFlightSeconds(input);
  const gaps = new Map(input.defenders.map((item) => [item.id, predictDropGap(item, input.landing, flight)]));
  const receiverGap = predictDropGap(input.receiver, input.landing, flight);
  const runs = 8000;
  let settledLoss = 0;
  for (let run = 0; run < runs; run += 1) {
    const result = resolveAerialDuelAtDrop({ ...input, receiverGap, defenderGaps: gaps }, seeded(run * 7919 + 13));
    if (result && ["defence_clear", "defence_keep", "foul_by_attacker"].includes(result.outcome)) settledLoss += 1;
  }
  const estimate = estimateAerialDuel(input);
  // Knock-downs are split between the sides by the next race, so compare
  // the outcomes that settle possession at once.
  assert.ok(settledLoss / runs < estimate.lossChance + 0.05);
  assert.ok(settledLoss / runs > estimate.lossChance - 0.2);
});

test("AD16: who is really at the drop decides the duel", () => {
  const { getDropPresenceChance, resolveAerialDuelAtDrop } = require("../src/modules/match/match-aerial-duel.util.ts");
  assert.ok(getDropPresenceChance(0.3) > 0.9);
  assert.ok(getDropPresenceChance(2.2) > 0.45 && getDropPresenceChance(2.2) < 0.55);
  assert.ok(getDropPresenceChance(5) < 0.02);
  const drop = (receiverGap, defenderGap, runs = 4000) => {
    const counts = { none: 0, attack: 0, defence: 0, foul: 0 };
    for (let run = 0; run < runs; run += 1) {
      const result = resolveAerialDuelAtDrop(
        { ...longBall(), receiverGap, defenderGaps: new Map([[4, defenderGap]]) },
        seeded(run * 3571 + 9),
      );
      const key = !result ? "none" : /^attack/.test(result.outcome) ? "attack" : /^defence/.test(result.outcome) ? "defence" : "foul";
      counts[key] += 1;
    }
    return counts;
  };
  const nobody = drop(0.5, 8);
  assert.ok(nobody.none / 4000 > 0.97, "nobody near: no duel");
  const both = drop(0.5, 0.5);
  const attackShare = both.attack / (both.attack + both.defence);
  assert.ok(attackShare > 0.22 && attackShare < 0.42, `even ${attackShare}`);
  const receiverLate = drop(5, 0.5);
  assert.ok(receiverLate.defence / 4000 > 0.85, "defender alone at the ball wins it");
  const closer = drop(0.3, 1.8);
  assert.ok(closer.attack / Math.max(1, closer.attack + closer.defence) > attackShare, "the one first under it has the edge");
});

// --- LP1–LP5: accuracy and first touch of lofted passes -------------------

const {
  estimateLoftedDeliveryLoss,
  estimateLoftedOffTargetChance,
  getDroppingBallTouchFailChance,
  getLoftedLandingSpread,
  getWeakFootShare,
  sampleLoftedLanding,
} = require("../src/modules/match/match-lofted-pass.util.ts");

function spreadInput(overrides = {}) {
  return {
    from: { x: 50, y: 80 },
    to: { x: 50, y: 42 },
    passStyle: "long",
    loftedPass: 70,
    vision: 70,
    pressure: 0,
    weakFoot: 0,
    passerSpeed: 0,
    ...overrides,
  };
}

function landingErrors(input, runs = 3000) {
  const errors = [];
  for (let run = 0; run < runs; run += 1) {
    errors.push(sampleLoftedLanding(input, seeded(run * 104729 + 7)).errorMeters);
  }
  errors.sort((a, b) => a - b);
  return {
    mean: errors.reduce((sum, value) => sum + value, 0) / runs,
    over4m: errors.filter((value) => value > 4).length / runs,
  };
}

test("LP1: a 40 m ball misses its spot by a few metres fairly often", () => {
  const average = landingErrors(spreadInput());
  assert.ok(average.mean > 1.5 && average.mean < 3.5, `mean ${average.mean}`);
  assert.ok(average.over4m > 0.08 && average.over4m < 0.3, `over 4 m ${average.over4m}`);
  const elite = landingErrors(spreadInput({ loftedPass: 95, vision: 92 }));
  assert.ok(elite.mean < average.mean, "a top passer is more precise");
  assert.ok(elite.mean > 0.8, "but never perfect");
});

test("LP1: error grows with distance, pressure, weak foot and running; shrinks with skill", () => {
  const sigma = (overrides) => getLoftedLandingSpread(spreadInput(overrides)).along;
  const base = sigma({});
  assert.ok(sigma({ to: { x: 50, y: 20 } }) > base);
  assert.ok(sigma({ pressure: 0.8 }) > base);
  assert.ok(sigma({ weakFoot: 1 }) > base);
  assert.ok(sigma({ passerSpeed: 7 }) > base);
  assert.ok(sigma({ loftedPass: 90 }) < base);
  assert.ok(sigma({ vision: 90 }) < base);
});

test("LP1: across the body to the weak side counts, toward the strong side does not", () => {
  const from = { x: 50, y: 60 };
  // Home attacks toward y = 0: a right-footer's right is +x.
  assert.ok(getWeakFootShare({ from, to: { x: 20, y: 40 }, preferredFoot: "right", attackDirection: -1 }) > 0.5);
  assert.equal(getWeakFootShare({ from, to: { x: 80, y: 40 }, preferredFoot: "right", attackDirection: -1 }), 0);
  // Away attacks toward y = 100: his right is -x.
  assert.equal(getWeakFootShare({ from, to: { x: 20, y: 80 }, preferredFoot: "right", attackDirection: 1 }), 0);
});

test("LP3: a dropping ball is harder to control the longer it is and under pressure", () => {
  const touch = (overrides) =>
    getDroppingBallTouchFailChance({
      passLengthMeters: 40,
      pressure: 0,
      dribbling: 65,
      lowPass: 65,
      balance: 65,
      heading: 65,
      ...overrides,
    });
  const average = touch({});
  assert.ok(average > 0.08 && average < 0.2, `average ${average}`);
  assert.ok(touch({ passLengthMeters: 18 }) < average);
  assert.ok(touch({ pressure: 1 }) > average);
  const skilled = touch({ dribbling: 92, lowPass: 88, balance: 85, heading: 80 });
  assert.ok(skilled < average && skilled >= 0.02);
  assert.ok(touch({ pressure: 1, dribbling: 35, lowPass: 35, balance: 35, heading: 35 }) <= 0.4);
});

test("LP5: the AI sees long balls fail more often than short lofted ones", () => {
  const loss = (overrides, touch = {}) =>
    estimateLoftedDeliveryLoss({
      spread: spreadInput(overrides),
      touch: {
        passLengthMeters: 40,
        pressure: 0,
        dribbling: 65,
        lowPass: 65,
        balance: 65,
        heading: 65,
        ...touch,
      },
    });
  const short = loss({ to: { x: 50, y: 62 } }, { passLengthMeters: 19 });
  const long = loss({});
  assert.ok(long > short);
  assert.ok(loss({ loftedPass: 92, vision: 90 }) < long);
  assert.ok(loss({}, { pressure: 1 }) > long);
  assert.ok(estimateLoftedOffTargetChance(spreadInput({ pressure: 1, passerSpeed: 7 })) >
    estimateLoftedOffTargetChance(spreadInput()));
});

// --- AD12–AD14: defenders read the flight and attack the drop ---------------

const {
  getLateReadSeconds,
  getLoftedReadChance,
  planLoftedBallDefence,
} = require("../src/modules/match/match-aerial-duel.util.ts");

function reader(id, x, y, overrides = {}) {
  return { ...player(id, x, y), awareness: 60, ...overrides };
}

function readPlan(defenders, overrides = {}) {
  return {
    from: { x: 50, y: 75 },
    landing: { x: 50, y: 35 },
    receiver: player(9, 50, 37),
    defenders,
    attackDirection: -1,
    ...overrides,
  };
}

function tally(input, runs = 3000) {
  const goer = {};
  const cover = {};
  for (let run = 0; run < runs; run += 1) {
    const plan = planLoftedBallDefence(input, seeded(run * 6151 + 3));
    goer[plan.goerId] = (goer[plan.goerId] ?? 0) + 1;
    cover[plan.coverId] = (cover[plan.coverId] ?? 0) + 1;
  }
  return { goer: (id) => (goer[id] ?? 0) / runs, cover: (id) => (cover[id] ?? 0) / runs };
}

test("AD12: a ball dropping on him is read by almost anyone; far away it takes awareness", () => {
  assert.ok(getLoftedReadChance({ distanceMeters: 0.5, awareness: 20 }) > 0.93);
  assert.ok(getLoftedReadChance({ distanceMeters: 0.5, awareness: 95 }) > 0.95);
  const far = (awareness) => getLoftedReadChance({ distanceMeters: 18, awareness });
  assert.ok(far(90) > far(60) && far(60) > far(30));
  assert.ok(far(30) > 0.2 && far(90) < 0.99, "never certain either way");
  assert.ok(getLateReadSeconds(90) < getLateReadSeconds(30));
});

test("AD13: the best-placed defender attacks the drop, the next one covers goal-side", () => {
  const input = readPlan([reader(4, 52, 38), reader(5, 40, 30), reader(6, 70, 60)]);
  const result = tally(input);
  assert.ok(result.goer(4) > 0.8, `goer ${result.goer(4)}`);
  const plan = planLoftedBallDefence(input, seeded(11));
  if (plan.coverPoint) {
    // Home attacks toward y = 0, so the defenders' goal is at y = 0.
    assert.ok(plan.coverPoint.y < input.landing.y);
  }
});

test("AD13: the receiver's tight marker stays with him and is never the cover", () => {
  const input = readPlan([reader(4, 48, 30), reader(5, 51, 38), reader(6, 60, 40)], {
    receiver: player(9, 51, 39.5),
  });
  const result = tally(input);
  assert.equal(result.cover(5), 0);
});

test("AD12–AD13: awareness and pace make a defender the one who goes, as a tendency", () => {
  // Two defenders the same distance from the drop, 14 m away; swap who has the edge.
  const goes = (left, right) => tally(readPlan([reader(4, 37, 35, left), reader(5, 63, 35, right)])).goer(4);
  const sharp = goes({ awareness: 95 }, { awareness: 35 });
  const dull = goes({ awareness: 35 }, { awareness: 95 });
  assert.ok(sharp > dull + 0.15, `sharp ${sharp} dull ${dull}`);
  const quick = goes({ speed: 92, acceleration: 92 }, { speed: 55, acceleration: 55 });
  const slow = goes({ speed: 55, acceleration: 55 }, { speed: 92, acceleration: 92 });
  assert.ok(quick > slow + 0.15, `quick ${quick} slow ${slow}`);
  assert.ok(sharp < 1 && dull > 0, "never a sure thing");
});

test("AD14: a late read makes the same defender contest less often", () => {
  const onTime = sample(longBall({ defenders: [player(4, 46, 30)] }));
  const late = sample(longBall({ defenders: [player(4, 46, 30, { readDelaySeconds: 0.7 })] }));
  assert.ok(late.contested < onTime.contested, `late ${late.contested} vs ${onTime.contested}`);
});

test("AD17: the receiver reads his own pass: easy when it drops on him, awareness when it is off", () => {
  const lateShare = (receiver, receiverAwareness, runs = 3000) => {
    let late = 0;
    for (let run = 0; run < runs; run += 1) {
      const plan = planLoftedBallDefence(
        readPlan([reader(4, 70, 60)], { receiver, receiverAwareness }),
        seeded(run * 4049 + 1),
      );
      if (plan.receiverDelay > 0) late += 1;
    }
    return late / runs;
  };
  // The drop is at (50, 35).
  assert.ok(lateShare(player(9, 50, 35.5), 30) < 0.08, "a ball on his head is read by anyone");
  const offSharp = lateShare(player(9, 30, 35), 90);
  const offDull = lateShare(player(9, 30, 35), 30);
  assert.ok(offDull > offSharp + 0.15, `dull ${offDull} sharp ${offSharp}`);
  assert.ok(offSharp > 0, "never certain");
});

// --- logic.md 25.63: height, who faces the ball, and the passer's judgement ---

const {
  AERIAL_SENSE_BALANCE,
  getAerialDuelRating,
  getAerialLossChance,
  getAerialSensePenalty,
  getFacingEdge,
} = require("../src/modules/match/match-aerial-duel.util.ts");
const { getJumpReach, JUMP_REACH_BALANCE } = require("../src/modules/match/match-jump-reach.util.ts");

test("JR1: height adds to the jump; unknown is the reference", () => {
  assert.equal(getJumpReach({ jumping: 70 }), 70);
  assert.equal(getJumpReach({ jumping: 70, height: null }), 70);
  assert.equal(getJumpReach({ jumping: 70, height: 190 }), 70 + 10 * JUMP_REACH_BALANCE.pointsPerCm);
  assert.ok(getJumpReach({ jumping: 70, height: 170 }) < 70);
  // A good leap can beat height.
  assert.ok(getJumpReach({ jumping: 90, height: 175 }) > getJumpReach({ jumping: 65, height: 190 }));
  const at = (height) => getAerialDuelRating(player(1, 50, 50, { height }));
  assert.ok(at(195) > at(185) && at(185) > at(172));
});

test("JR1: the taller man wins more of them, never all", () => {
  const share = (receiver, defender) => {
    const duel = sample(
      longBall({ receiver: player(9, 50, 37, receiver), defenders: [player(4, 51, 35, defender)] }),
    );
    return duel.attackWins / (duel.attackWins + duel.defenceWins);
  };
  const even = share({ height: 183 }, { height: 183 });
  const tower = share({ height: 197 }, { height: 176 });
  const small = share({ height: 168 }, { height: 192 });
  assert.ok(tower > even && even > small, `${small} < ${even} < ${tower}`);
  assert.ok(small > 0.05 && tower < 0.8);
});

test("AD18: the defender's edge is for a ball forward, not one from the side, back or over his head", () => {
  const edge = (overrides = {}) =>
    getFacingEdge({
      from: { x: 50, y: 70 },
      landing: { x: 50, y: 36 },
      defender: player(4, 50, 35),
      attackDirection: -1,
      ...overrides,
    });
  assert.ok(edge() > 0.95);
  assert.ok(edge({ from: { x: 5, y: 36 } }) < 0.05, "a cross");
  assert.equal(edge({ from: { x: 50, y: 10 } }), 0, "a ball back");
  assert.equal(edge({ defender: player(4, 50, 46) }), 0, "it drops behind him");
  const back = edge({ defender: player(4, 50, 35, { velocity: { x: 0, y: -7 } }) });
  assert.ok(back > 0 && back < 0.6, `running back ${back}`);
  // The other way round for the away side.
  assert.ok(
    edge({ from: { x: 50, y: 30 }, landing: { x: 50, y: 64 }, defender: player(4, 50, 65), attackDirection: 1 }) > 0.95,
  );
});

test("AD19: a passer who sees the game leaves the ball he would lose in the air", () => {
  const cost = (aerialLoss, vision = 80, directness = 0.5) =>
    getAerialSensePenalty({ aerialLoss, vision, directness });
  assert.equal(cost(AERIAL_SENSE_BALANCE.freeLoss), 0);
  assert.ok(cost(0.7) > cost(0.5));
  assert.ok(cost(0.7, 90) > cost(0.7, 50));
  assert.ok(cost(0.7, 20) > 0);
  assert.ok(cost(0.7, 80, 1) < cost(0.7, 80, 0));
  const against = (defender) =>
    getAerialLossChance(longBall({ defenders: [player(4, 51, 35, defender)] }));
  assert.ok(against({ height: 196 }) > against({ height: 172 }));
  assert.ok(getAerialLossChance(longBall({ defenders: [player(4, 5, 90)] })) < 0.05, "nobody near");
});
