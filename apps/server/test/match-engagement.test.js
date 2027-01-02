const path = require("node:path");
process.env.NODE_PATH = path.resolve(__dirname, "..");
require("node:module").Module._initPaths();
require("ts-node/register");

const test = require("node:test");
const assert = require("node:assert/strict");
const E = require("../src/modules/match/match-engagement.util.ts");
const Stats = require("../src/modules/player/player-stats.util.ts");
const {
  estimatePassInterceptionChance,
} = require("../src/modules/match/match-pass-interception.util.ts");
const {
  getReceptionChallengeChance,
  getReleaseChallengeChance,
} = require("../src/modules/match/match-challenge.util.ts");
const {
  chooseFreeKickTaker,
  choosePenaltyTaker,
  getFreeKickShotQuality,
} = require("../src/modules/match/match-setpiece.util.ts");
const { getOwnedStats } = require("../src/modules/player/player-owned-stats.util.ts");

// logic.md 25.66 (defensive engagement, aggression) and 25.67 (set piece taking).

const same = {
  lowPass: 70, loftedPass: 70, vision: 70, finish: 70, heading: 70, jumping: 70,
  kickingPower: 70, tackle: 70, balance: 70, dribbling: 70, acceleration: 70,
  speed: 70, stamina: 70, gkKeeping: 20, gkReflex: 20, gkDiving: 20, gkReach: 20,
};
const player = (id, role, stats = {}) => ({
  userPlayerId: id,
  side: "home",
  role,
  anchors: { x: 50, y: 50 },
  raw: { stats: { ...same, ...stats }, skills: [] },
});

test("DE1: with the same other stats forwards engage least, attacking midfielders in between", () => {
  for (const resolve of [Stats.resolveDefensiveEngagement, Stats.resolveAggression]) {
    const at = (position) => resolve(same, position);
    for (const forward of ["ST", "CF", "SS", "LW", "RW"]) {
      assert.ok(at(forward) < at("CAM") - 5, `${forward} ${at(forward)} < CAM ${at("CAM")}`);
    }
    assert.ok(at("CAM") < at("CM"));
    assert.ok(at("CM") < at("CB"));
    assert.ok(at("CM") < at("CDM"));
  }
});

test("DE1: every position code lands on the right line", () => {
  const at = (position) => Stats.resolveDefensiveEngagement(same, position);
  for (const code of ["LCB", "RCB"]) assert.equal(at(code), at("CB"));
  for (const code of ["RB", "LWB", "RWB", "FB"]) assert.equal(at(code), at("LB"));
  for (const code of ["DM", "LDM", "RDM"]) assert.equal(at(code), at("CDM"));
  for (const code of ["AM", "LAM", "RAM"]) assert.equal(at(code), at("CAM"));
  for (const code of ["LST", "RST", "CF", "SS"]) assert.equal(at(code), at("ST"));
  for (const code of ["RW", "LM", "RM"]) assert.equal(at(code), at("LW"));
});

test("a stored value wins over the formula", () => {
  assert.equal(Stats.resolveDefensiveEngagement({ ...same, defensiveEngagement: 88 }, "ST"), 88);
  assert.equal(Stats.resolveAggression({ ...same, aggression: 12 }, "CB"), 12);
  assert.equal(Stats.resolveSetPieceTaking({ ...same, setPieceTaking: 95 }), 95);
});

test("DE1: the share rises with engagement and never leaves its bounds", () => {
  const B = E.ENGAGEMENT_BALANCE;
  assert.equal(E.getEngagementShare(1), B.lowShare);
  assert.equal(E.getEngagementShare(99), B.maxShare);
  assert.ok(Math.abs(E.getEngagementShare(B.fullStat) - 1) < 1e-9);
  assert.ok(E.getEngagementShare(30) < E.getEngagementShare(50));
});

test("DE2: in the same spot a forward cuts out far fewer passes than a defender", () => {
  const chance = (extra) =>
    estimatePassInterceptionChance({
      from: { x: 50, y: 60 },
      to: { x: 50, y: 45 },
      receiverPosition: { x: 50, y: 45 },
      passStyle: "short",
      passerAccuracy: 75,
      defenders: [
        {
          id: 9, position: { x: 51, y: 52 }, velocity: { x: 0, y: 0 },
          speed: 75, acceleration: 75, ...extra,
        },
      ],
    });
  const back = chance({ tackle: 80, engagement: E.getEngagementShare(85) });
  const forward = chance({ tackle: 40, engagement: E.getEngagementShare(33) });
  assert.ok(forward > 0, "never impossible");
  assert.ok(forward < back * 0.4, `${forward} against ${back}`);
});

test("DE3: he counts as further away as a presser, at most the set cost", () => {
  assert.equal(E.getEngagementPressCost(1), 0);
  assert.equal(E.getEngagementPressCost(1.1), 0);
  assert.ok(E.getEngagementPressCost(0.4) > E.getEngagementPressCost(0.8));
  assert.ok(E.getEngagementPressCost(0) <= E.ENGAGEMENT_BALANCE.pressCost);
});

test("DE4: fewer challenges at the first touch and at the release", () => {
  const defender = (engagement) => ({ tackle: 70, defenseAwareness: 70, engagement });
  const passer = { lowPass: 60, dribbling: 60, balance: 60 };
  const reception = (engagement) =>
    getReceptionChallengeChance({
      distanceMeters: 0.8, riskTaking: 0.5, defender: defender(engagement), receiver: passer,
    });
  const release = (engagement) =>
    getReleaseChallengeChance({ distanceMeters: 0.8, defender: defender(engagement), passer });
  assert.ok(reception(0.4) < reception(1));
  assert.ok(release(0.4) < release(1));
  assert.equal(reception(undefined), reception(1));
});

test("DE5: aggression moves the risk he takes, within 0 and 1", () => {
  assert.equal(E.applyAggressionRisk(0.5, E.ENGAGEMENT_BALANCE.aggressionMiddle), 0.5);
  assert.ok(E.applyAggressionRisk(0.5, 90) > 0.5);
  assert.ok(E.applyAggressionRisk(0.5, 30) < 0.5);
  assert.equal(E.applyAggressionRisk(1, 99), 1);
});

test("DE6: a man who does not engage sets off later for the other side's pass", () => {
  assert.equal(E.getPassRaceDelay(1), 0);
  assert.ok(E.getPassRaceDelay(0.4) > 0.2);
});

test("FK2: the set-piece man takes free kicks and corners; the penalty is not his business", () => {
  const specialist = player(1, "CM", { setPieceTaking: 95, finish: 62 });
  const finisher = player(2, "CM", { setPieceTaking: 50, finish: 92 });
  const state = { players: new Map() };
  for (const spot of [{ x: 50, y: 24 }, { x: 5, y: 5 }, { x: 50, y: 60 }]) {
    assert.equal(chooseFreeKickTaker([finisher, specialist], spot, state).userPlayerId, 1);
  }
  assert.equal(choosePenaltyTaker([specialist, finisher]).userPlayerId, 2);
  const without = player(1, "CM", { setPieceTaking: 20, finish: 62 });
  assert.equal(choosePenaltyTaker([without, finisher]).userPlayerId, 2);
});

test("FK3: a direct free kick goes by set piece taking first, then finishing", () => {
  const quality = (setPieceTaking, finish) =>
    getFreeKickShotQuality(player(1, "CM", { setPieceTaking, finish }));
  assert.ok(quality(90, 60) > quality(60, 90));
  assert.ok(quality(80, 80) > quality(80, 60));
});

test("owned players carry the three stats, with the group bonus and their levels", () => {
  const template = { ...same, height: 180, positions: [{ position: "ST" }] };
  const none = {
    bonusAttack: 0, bonusDefense: 0, bonusAgility: 0, bonusPass: 0, bonusGoalkeeping: 0,
    statGrowth: null,
  };
  const plain = getOwnedStats(template, none);
  assert.equal(plain.defensiveEngagement, Stats.resolveDefensiveEngagement(same, "ST"));
  const grown = getOwnedStats(template, {
    ...none, bonusDefense: 3, bonusPass: 2, statGrowth: { aggression: 4 },
  });
  assert.equal(grown.defensiveEngagement, plain.defensiveEngagement + 3);
  assert.equal(grown.aggression, plain.aggression + 7);
  assert.equal(grown.setPieceTaking, plain.setPieceTaking + 2);
});

test("FK5: the best deliverer takes the corner, a centre back stays for the header", () => {
  const { chooseCornerTaker } = require("../src/modules/match/match-setpiece.util.ts");
  const lineup = [
    player(1, "GK", { setPieceTaking: 99, loftedPass: 99 }),
    player(2, "CB", { setPieceTaking: 85, loftedPass: 80 }),
    player(3, "LW", { setPieceTaking: 80, loftedPass: 78 }),
    player(4, "CM", { setPieceTaking: 60, loftedPass: 70 }),
  ];
  assert.equal(chooseCornerTaker(lineup).userPlayerId, 3);
});
