const path = require("node:path");
process.env.NODE_PATH = path.resolve(__dirname, "..");
require("node:module").Module._initPaths();
require("ts-node/register");

// issue.md 25-12-2026: fouls on a clear goal chance (logic.md 16.3), penalties
// only inside the 16.5 m area (16.4), and clear chances that are shot (25.42).
const test = require("node:test");
const assert = require("node:assert/strict");
const M = "../src/modules/match/";
const {
  getDogsoCard,
  getDogsoRedChance,
  getDogsoRestraint,
  getGoalChanceClarity,
} = require(`${M}match-dogso.util.ts`);
const { evaluateTackleDecision, resolveTackleOutcome, createIdleTackleState } = require(
  `${M}match-tackle.util.ts`,
);
const { getFoulSpot, isPenaltyFoul } = require(`${M}match-geometry.util.ts`);
const { isInOwnPenaltyArea } = require(`${M}match-challenge.util.ts`);
const { getClearShotReadChance, getClearShotShare, getPassedUpChancePenalty } = require(
  `${M}match-shot-selection.util.ts`,
);
const { runAttackingUtilityAi } = require(`${M}match-attacking-ai.util.ts`);
const { createBatchMatchup } = require(`${M}simulation-lab/sim-batch.ts`);
const { createSimReplay, replayMatch } = require(`${M}simulation-lab/sim-runner.ts`);
const { EMatchEvent } = require(`${M}enums`);

const rolls = Array.from({ length: 200 }, (_, index) => (index + 0.5) / 200);
const share = (items, test) => items.filter(test).length / items.length;

// ─── DG1–DG5: fouls on a clear goal chance ──────────────────────────────────

/** Home attacks y = 4: a spot this many metres out, straight in front. */
const out = (meters, x = 50) => ({ x, y: 4 + (meters / 105) * 100 });
const clarity = (overrides = {}) =>
  getGoalChanceClarity({
    attackingSide: "home",
    spot: out(22),
    heading: out(12),
    control: "carry",
    coveringDefenders: [],
    ...overrides,
  });

test("DG1: through on goal is a clear chance; cover, distance, a wide spot or running away make it less", () => {
  const through = clarity();
  assert.ok(through > 0.95, `through on goal: ${through}`);
  assert.ok(clarity({ coveringDefenders: [out(12)] }) < 0.3, "a man right on the run covers it");
  assert.ok(clarity({ coveringDefenders: [out(12, 95)] }) > 0.6, "one far across hardly does");
  assert.ok(clarity({ spot: out(38), heading: out(28) }) < 0.4);
  assert.equal(clarity({ spot: out(60), heading: out(50) }), 0);
  assert.ok(clarity({ spot: out(22, 90), heading: out(12, 90) }) < 0.25);
  assert.ok(clarity({ heading: out(32) }) < 0.4, "with his back to goal");
  // Both directions of play.
  const mirrored = getGoalChanceClarity({
    attackingSide: "away",
    spot: { x: 50, y: 100 - out(22).y },
    heading: { x: 50, y: 100 - out(12).y },
    control: "carry",
    coveringDefenders: [],
  });
  assert.ok(Math.abs(mirrored - through) < 1e-9);
});

test("DG3: a clear chance outside the box is nearly always a red, in the box only without an attempt at the ball", () => {
  const cards = (input) =>
    rolls.map((cardRoll) => getDogsoCard({ clarity: 1, inBox: false, attemptsBall: true, cardRoll, ...input }));
  const outside = cards({});
  assert.ok(share(outside, (card) => card === "red") >= 0.95);
  assert.ok(share(outside, (card) => card === "red") < 1, "a chance, not a certainty");
  assert.ok(share(cards({ clarity: 0.56 }), (card) => card === "red") >= 0.8);
  const attempt = cards({ inBox: true });
  assert.ok(share(attempt, (card) => card === "red") <= 0.12);
  assert.ok(share(attempt, (card) => card === "yellow") >= 0.8);
  assert.ok(share(cards({ inBox: true, attemptsBall: false }), (card) => card === "red") >= 0.85);
  assert.ok(cards({ inBox: true, currentCard: "yellow" }).every((card) => card !== "yellow"));
  // DG4: a promising attack is a booking, and an ordinary foul is left to the usual rules.
  const promising = cards({ clarity: 0.4 });
  assert.ok(share(promising, (card) => card === "yellow") > 0.5);
  assert.ok(promising.every((card) => card !== "red"));
  assert.equal(cards({ clarity: 0.1 })[0], undefined);
  assert.equal(getDogsoRedChance({ clarity: 0.4, inBox: false, attemptsBall: false }), 0);
});

/** Away's striker runs at the goal home defends (y = 96); the defender is level with him. */
function challenge(chanceClarity, stats = {}, overrides = {}) {
  return evaluateTackleDecision({
    tick: 20,
    defenderId: 1,
    carrierId: 2,
    defenderSide: "home",
    defenderPosition: { x: 50, y: 71 },
    defenderVelocity: { x: 0, y: 5 },
    carrierPosition: { x: 50, y: 73 },
    carrierVelocity: { x: 0, y: 5 },
    ballPosition: { x: 50, y: 73.5 },
    ballTarget: { x: 50, y: 82 },
    defenderStats: { tackle: 75, balance: 75, speed: 75, acceleration: 75, stamina: 80, defenseAwareness: 75, ...stats },
    carrierStats: { dribbling: 78, balance: 75, speed: 78, acceleration: 78 },
    riskTaking: 0.5,
    hasTankTackle: false,
    state: createIdleTackleState(),
    decisionRoll: 0,
    styleRoll: 0.99,
    angleRoll: 0,
    counterThreat: 1,
    chanceClarity,
    ...overrides,
  });
}

function resolve(evaluation, overrides = {}) {
  return resolveTackleOutcome({
    evaluation: { ...evaluation, action: "commit", style: "standing" },
    tick: 20,
    ballPosition: { x: 50, y: 73.5, trajectory: [] },
    ballTarget: { x: 50, y: 82 },
    defenderPosition: { x: 50, y: 71 },
    carrierPosition: { x: 50, y: 73 },
    defenderTackle: 75,
    riskTaking: 0.5,
    hasTankTackle: false,
    currentCard: null,
    foulRoll: 0.99,
    successRoll: 0.99,
    controlRoll: 0.99,
    cardRoll: 0.5,
    deflectionSideRoll: 0.5,
    ...overrides,
  });
}

test("DG5: the last man goes in, fouls and pulls less often, more so when he reads the game; never not at all", () => {
  const plain = challenge(0);
  const last = challenge(1);
  assert.ok(last.goInChance < plain.goInChance * 0.7, `${last.goInChance} vs ${plain.goInChance}`);
  assert.ok(last.goInChance >= 0.05);
  assert.ok(resolve(last).foulChance < resolve(plain).foulChance * 0.8);
  assert.ok(resolve(last).foulChance > 0);
  const pulls = (evaluation) =>
    share(rolls, (controlRoll) => resolve(evaluation, { controlRoll }).tactical === true);
  assert.ok(pulls(last) > 0 && pulls(last) < pulls(plain) * 0.7, `${pulls(last)} vs ${pulls(plain)}`);

  const weighs = (overrides) =>
    getDogsoRestraint({ clarity: 1, defenseAwareness: 70, tackle: 70, riskTaking: 0.5, ...overrides });
  assert.ok(weighs({ defenseAwareness: 92 }) > weighs({ defenseAwareness: 50 }));
  assert.ok(weighs({ tackle: 92 }) > weighs({ tackle: 50 }));
  assert.ok(weighs({ riskTaking: 1 }) < weighs({ riskTaking: 0.2 }));
  assert.equal(weighs({ clarity: 0 }), 0);
  assert.ok(weighs({ defenseAwareness: 99, tackle: 99, riskTaking: 0 }) < 1);
});

test("DG3: pulling down a man through on goal is a red; the same foul with cover is at most a yellow", () => {
  const pull = (chanceClarity) =>
    rolls.map((cardRoll) => resolve(challenge(chanceClarity), { controlRoll: 0, cardRoll }));
  assert.ok(pull(1).every((result) => result.outcome === "foul"));
  assert.ok(share(pull(1), (result) => result.card === "red") >= 0.95);
  assert.equal(share(pull(0), (result) => result.card === "red"), 0);
});

// ─── 16.4: penalties ────────────────────────────────────────────────────────

test("16.4: a foul is a penalty only inside the 16.5 m area the fouled side attacks", () => {
  const depth = (16.5 / 105) * 100; // 15.71 units from the goal line
  const half = (20.16 / 68) * 100; // 29.65 units either side of the middle
  for (const [side, at] of [
    ["home", (d) => 4 + d],
    ["away", (d) => 96 - d],
  ]) {
    assert.equal(isPenaltyFoul(side, { x: 50, y: at(depth - 0.1) }), true);
    assert.equal(isPenaltyFoul(side, { x: 50, y: at(depth + 0.1) }), false, "just outside in length");
    // 17.9 m out: the old area (22 units) gave a penalty here.
    assert.equal(isPenaltyFoul(side, { x: 50, y: at(17) }), false);
    assert.equal(isPenaltyFoul(side, { x: 50 - half + 0.1, y: at(5) }), true);
    assert.equal(isPenaltyFoul(side, { x: 50 - half - 0.1, y: at(5) }), false, "just outside in width");
    assert.equal(isPenaltyFoul(side, { x: 50 + half + 0.1, y: at(5) }), false);
    // The other end is the fouled side's own box: a free kick.
    assert.equal(isPenaltyFoul(side === "home" ? "away" : "home", { x: 50, y: at(5) }), false);
    // The defender's own view of the same box.
    const defending = side === "home" ? "away" : "home";
    for (const d of [5, depth - 0.1, depth + 0.1, 20]) {
      assert.equal(
        isInOwnPenaltyArea(defending, { x: 60, y: at(d) }),
        isPenaltyFoul(side, { x: 60, y: at(d) }),
      );
    }
  }
});

test("16.4: the foul is given where he was caught, not where the ball ran on to", () => {
  // Caught 16.8 m out on his way into the box: a free kick.
  const caught = { x: 50, y: 96 - 16 };
  const input = { ballPosition: caught, ballTarget: { x: 50, y: 90 } };
  const fouls = [
    resolve(challenge(1), { ...input, foulRoll: 0 }),
    resolve(challenge(1), { ...input, controlRoll: 0 }),
  ];
  for (const foul of fouls) {
    assert.equal(foul.outcome, "foul");
    assert.deepEqual(foul.target, caught);
    assert.equal(isPenaltyFoul("away", foul.target), false);
  }
});

test("16.4: in simulated matches a foul leads to a penalty exactly when it was in the area", () => {
  let fouls = 0;
  // 4–6 fouls a match (logic.md 25.53): eight matches for a sample.
  for (let index = 0; index < 8; index += 1) {
    const matchup = createBatchMatchup({ matches: 8, seed: 20261225 }, index);
    const { timeline } = replayMatch(
      createSimReplay({ home: matchup.home, away: matchup.away, simulationSeed: matchup.simulationSeed }),
    );
    timeline.forEach((snapshot, frame) => {
      const next = timeline[frame + 1];
      if (snapshot.highlight?.event !== EMatchEvent.FOUL || !next) return;
      if (![EMatchEvent.PENALTY, EMatchEvent.FREE_KICK].includes(next.highlight?.event)) return;
      fouls += 1;
      // Called back after an advantage (25.52 LT5) the ball has moved on: the spot is the foul's.
      const spot = getFoulSpot(snapshot);
      const depth = (Math.abs(spot.y - (snapshot.possession === "home" ? 4 : 96)) / 100) * 105;
      const across = (Math.abs(spot.x - 50) / 100) * 68;
      assert.equal(
        next.highlight.event === EMatchEvent.PENALTY,
        depth <= 16.5 && across <= 20.16,
        `foul ${depth.toFixed(1)} m out, ${across.toFixed(1)} m across`,
      );
    });
  }
  assert.ok(fouls > 20, `only ${fouls} fouls`);
});

// ─── 25.42 CC1–CC4: clear chances ───────────────────────────────────────────

function player(id, role, x, y, overrides = {}) {
  return {
    id,
    teamId: overrides.teamId ?? 1,
    role,
    position: { x, y },
    velocity: { x: 0, y: 0 },
    preferredFoot: "right",
    stamina: 0.9,
    stats: {
      lowPass: 78, loftedPass: 76, vision: 80, finish: 75, heading: 72, jumping: 72, kickingPower: 74,
      balance: 76, dribbling: 77, acceleration: 78, speed: 78, stamina: 80, attackAwareness: 76,
      ...overrides.stats,
    },
  };
}

function choices({ carrier, mates, opponents }) {
  return Array.from({ length: 150 }, (_, index) => {
    const decision = runAttackingUtilityAi(
      {
        carrier,
        teammates: [carrier, ...mates],
        opponents,
        ball: carrier.position,
        side: "home",
        tick: 40 + index,
        possessionTicks: 5,
        latestEvent: null,
        lastPassStyle: null,
        tactics: { risk: 0.5, tempo: 0.6, directness: 0.6, compactness: 0.5, shootingPriority: 0.5 },
        activeCombination: null,
        actionMemory: null,
      },
      () => 0.5,
    );
    return { kind: decision.selected.kind, receiverId: decision.selected.receiverId ?? null };
  });
}

test("CC1–CC3: a pass that gives up a clear chance for a worse one loses points; a clearly better one does not", () => {
  assert.equal(getClearShotShare(0.1), 0);
  assert.equal(getClearShotShare(0.3), 1);
  assert.ok(getPassedUpChancePenalty({ shotXg: 0.45, passChanceXg: 0.15 }) >= 39);
  assert.equal(getPassedUpChancePenalty({ shotXg: 0.3, passChanceXg: 0.4 }), 0);
  assert.equal(getPassedUpChancePenalty({ shotXg: 0.08, passChanceXg: 0 }), 0, "no clear chance: as before");
  const reads = (overrides) => getClearShotReadChance({ finish: 70, attackAwareness: 70, ...overrides });
  assert.ok(reads({ finish: 40, attackAwareness: 40 }) > 0.75, "anyone sees an open goal");
  assert.ok(reads({ finish: 95, attackAwareness: 95 }) > reads({ finish: 55, attackAwareness: 55 }));
  assert.ok(reads({ finish: 99, attackAwareness: 99 }) < 1);
  assert.ok(reads({ assistBias: 1.5 }) < reads({}));
});

test("CC1–CC4: in front of goal with only the keeper to beat he shoots instead of passing back", () => {
  for (const finish of [55, 75, 92]) {
    const carrier = player(1, "ST", 50, 13, { stats: { finish } });
    const picks = choices({
      carrier,
      // Two free team-mates further out, the passes he used to pick.
      mates: [player(2, "CM", 42, 24), player(3, "RW", 66, 18)],
      opponents: [
        player(22, "GK", 50, 6, { teamId: 2 }),
        player(20, "CB", 53, 16, { teamId: 2 }),
        player(21, "CB", 36, 16, { teamId: 2 }),
      ],
    });
    const shots = share(picks, (pick) => pick.kind === "shoot");
    assert.ok(shots >= 0.9, `finish ${finish}: ${shots}`);
  }
});

test("CC3: a team-mate with the goal open is still found when his own angle is poor", () => {
  const carrier = player(1, "RW", 68, 9);
  const picks = choices({
    carrier,
    mates: [player(2, "ST", 48, 9), player(3, "CM", 50, 26)],
    opponents: [player(22, "GK", 60, 5.5, { teamId: 2 }), player(20, "CB", 74, 14, { teamId: 2 })],
  });
  assert.ok(share(picks, (pick) => pick.kind === "pass" && pick.receiverId === 2) >= 0.4, JSON.stringify(picks[0]));
});
