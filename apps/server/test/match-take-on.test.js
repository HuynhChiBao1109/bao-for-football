const path = require("node:path");
process.env.NODE_PATH = path.resolve(__dirname, "..");
require("node:module").Module._initPaths();
require("ts-node/register");

// logic.md 25.35: carrying into open space and taking a man on 1 v 1.
const test = require("node:test");
const assert = require("node:assert/strict");
const {
  TAKE_ON_AI_BALANCE,
  collectAttackingSituation,
  generateAttackingOptions,
  scoreAttackingOptions,
  hasOpenSpaceAhead,
  getOpenSpaceCarryBonus,
  getOpenSpaceSidePassPenalty,
} = require("../src/modules/match/match-attacking-ai.util.ts");

function player(id, role, x, y, quality = 75, overrides = {}) {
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
      tackle: quality,
      ...overrides.stats,
    },
    personality: overrides.personality,
    runMemory: null,
  };
}

/** Home attacks toward y = 4. The carrier is a CM in midfield unless told otherwise. */
function situationFor({ carrier, teammates = [], opponents }) {
  return collectAttackingSituation({
    carrier,
    teammates: [carrier, ...teammates],
    opponents: [player(20, "GK", 50, 5, 75), ...opponents],
    ball: carrier.position,
    side: "home",
    tick: 40,
    possessionTicks: 6,
    latestEvent: null,
    lastPassStyle: null,
    tactics: { risk: 0.5, tempo: 0.6, directness: 0.6, compactness: 0.5, shootingPriority: 0.5 },
    activeCombination: null,
    actionMemory: null,
  });
}

function dribbleOf(situation) {
  return generateAttackingOptions(situation).find((option) => option.kind === "dribble");
}

test("DR1: an open corridor ahead is seen; a defender in it closes it", () => {
  const carrier = player(1, "CM", 50, 50);
  assert.equal(hasOpenSpaceAhead(situationFor({ carrier, opponents: [player(21, "CB", 70, 30)] })), true);
  assert.equal(hasOpenSpaceAhead(situationFor({ carrier, opponents: [player(21, "CB", 52, 43)] })), false);
  // Behind him or far aside does not count.
  assert.equal(hasOpenSpaceAhead(situationFor({ carrier, opponents: [player(21, "CM", 50, 54)] })), true);
});

test("DR1: in open space a forward carry gains, a square pass loses; not in the own third", () => {
  const quick = player(1, "CM", 50, 50, 75, { stats: { speed: 92, dribbling: 88 } });
  const slow = player(1, "CM", 50, 50, 75, { stats: { speed: 55, dribbling: 55 } });
  const far = [player(21, "CB", 75, 25)];
  const forward = { kind: "carry_ball", target: { x: 50, y: 44 } };
  const sideways = { kind: "carry_ball", target: { x: 56, y: 50 } };
  const quickBonus = getOpenSpaceCarryBonus(situationFor({ carrier: quick, opponents: far }), forward);
  const slowBonus = getOpenSpaceCarryBonus(situationFor({ carrier: slow, opponents: far }), forward);
  assert.ok(quickBonus > slowBonus && slowBonus > 0, `${quickBonus} / ${slowBonus}`);
  assert.ok(quickBonus <= TAKE_ON_AI_BALANCE.openCarryBonus);
  assert.equal(getOpenSpaceCarryBonus(situationFor({ carrier: quick, opponents: far }), sideways), 0);
  const ownThird = player(1, "CB", 50, 80, 75);
  assert.equal(getOpenSpaceCarryBonus(situationFor({ carrier: ownThird, opponents: far }), forward), 0);
  const blocked = [player(21, "CB", 51, 44)];
  assert.equal(getOpenSpaceCarryBonus(situationFor({ carrier: quick, opponents: blocked }), forward), 0);

  const open = situationFor({ carrier: quick, opponents: far });
  const plainPass = { lineBreakValue: 0.1, switchPlayValue: 0.1 };
  const square = { kind: "pass", passStyle: "short", receiverId: 2, target: { x: 62, y: 51 } };
  const ahead = { kind: "pass", passStyle: "short", receiverId: 2, target: { x: 55, y: 38 } };
  assert.ok(getOpenSpaceSidePassPenalty(open, square, { ...plainPass, progression: -0.01 }) > 0);
  assert.equal(getOpenSpaceSidePassPenalty(open, ahead, { ...plainPass, progression: 0.3 }), 0);
  assert.equal(
    getOpenSpaceSidePassPenalty(open, { ...square, passStyle: "switch" }, { ...plainPass, progression: 0 }),
    0,
    "a switch of play is never penalised",
  );
  assert.equal(
    getOpenSpaceSidePassPenalty(open, square, { ...plainPass, lineBreakValue: 0.5, progression: 0 }),
    0,
    "a line-breaking ball is never penalised",
  );
});

test("DR2: with the defender in front the take-on ends behind him, on the side with room", () => {
  const carrier = player(1, "CM", 50, 50);
  const defender = player(21, "CM", 52, 45);
  const dribble = dribbleOf(situationFor({ carrier, opponents: [defender] }));
  assert.ok(dribble.dribble.goesPast);
  // Home attacks toward y = 4: behind him means a smaller y.
  assert.ok(dribble.target.y < defender.position.y - 1, JSON.stringify(dribble.target));
  assert.ok(dribble.target.x < defender.position.x, "past him on the carrier's side");
  // A defender beside / behind keeps the old sidestep.
  const beside = dribbleOf(situationFor({ carrier, opponents: [player(21, "CM", 54, 53)] }));
  assert.equal(beside.dribble.goesPast, false);
});

test("DR3: a defender rushing in, or with nobody covering him, is easier to beat", () => {
  const carrier = player(1, "CM", 50, 50);
  const still = dribbleOf(situationFor({ carrier, opponents: [player(21, "CM", 52, 45)] }));
  const rushing = dribbleOf(
    situationFor({ carrier, opponents: [player(21, "CM", 52, 45, 75, { velocity: { x: -1.5, y: 6 } })] }),
  );
  const covered = dribbleOf(
    situationFor({ carrier, opponents: [player(21, "CM", 52, 45), player(22, "CB", 53, 39)] }),
  );
  assert.ok(rushing.dribble.successProbability > still.dribble.successProbability);
  assert.ok(still.dribble.successProbability > covered.dribble.successProbability);
  assert.ok(still.dribble.successProbability < 0.95, "never a sure thing");
  assert.equal(still.dribble.isOneVOne, true);
  assert.equal(covered.dribble.isOneVOne, false);
});

test("DR4: in a 1 v 1 the take-on gains with the dribbler's skill and up the pitch", () => {
  const scoreOfDribble = (carrier, defenderY) => {
    const situation = situationFor({ carrier, opponents: [player(21, "CM", carrier.position.x + 2, defenderY)] });
    return scoreAttackingOptions(situation, generateAttackingOptions(situation)).find(
      (option) => option.kind === "dribble",
    ).baseScore;
  };
  const good = scoreOfDribble(player(1, "CM", 50, 50, 75, { stats: { dribbling: 92 } }), 45);
  const poor = scoreOfDribble(player(1, "CM", 50, 50, 75, { stats: { dribbling: 55 } }), 45);
  assert.ok(good > poor, `${good} / ${poor}`);
  const finalThird = scoreOfDribble(player(1, "CAM", 50, 30, 80), 25);
  const ownThird = scoreOfDribble(player(1, "CM", 50, 80, 80), 75);
  assert.ok(finalThird > ownThird, `${finalThird} / ${ownThird}`);
});

test("DR7: one man to beat in the final third: a good dribbler gains, his square pass loses, a real shot comes first", () => {
  // The bonus and the penalty alone: the same options scored with and without a covering defender's 1 v 1.
  const scoresOf = (dribbling, y = 26, x = 20) => {
    const carrier = player(1, "W", x, y, 75, { stats: { dribbling } });
    const situation = situationFor({
      carrier,
      teammates: [player(2, "CM", x + 16, y + 6)],
      opponents: [player(21, "FB", x + 2, y - 5)],
    });
    const scored = scoreAttackingOptions(situation, generateAttackingOptions(situation));
    const dribble = scored.find((option) => option.kind === "dribble");
    assert.equal(situation.possessionZone, "finish");
    assert.equal(dribble.dribble.isOneVOne, true);
    const back = scored.filter(
      (option) =>
        option.kind === "pass" &&
        option.pass.progression < TAKE_ON_AI_BALANCE.openSideMaxProgression &&
        !["one_two", "switch", "cross"].includes(option.passStyle),
    );
    return { dribble: dribble.baseScore, back: Math.max(...back.map((option) => option.baseScore)) };
  };
  const good = scoresOf(92);
  const average = scoresOf(72);
  const poor = scoresOf(50);
  assert.ok(good.dribble > average.dribble && average.dribble > poor.dribble);
  assert.ok(good.back < poor.back, `${good.back} / ${poor.back}`);
  assert.ok(TAKE_ON_AI_BALANCE.shotFadeTo > TAKE_ON_AI_BALANCE.shotFadeFrom);
  // In front of goal the shot is the chance: no extra points for the take-on.
  const central = player(1, "ST", 50, 17, 75, { stats: { dribbling: 92 } });
  const situation = situationFor({ carrier: central, opponents: [player(21, "CB", 55, 14)] });
  const scored = scoreAttackingOptions(situation, generateAttackingOptions(situation));
  const best = (kind) =>
    Math.max(...scored.filter((option) => option.kind === kind).map((option) => option.baseScore));
  assert.ok(best("shoot") > best("dribble"), `${best("shoot")} / ${best("dribble")}`);
});
