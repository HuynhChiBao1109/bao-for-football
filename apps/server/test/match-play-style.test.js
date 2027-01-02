/**
 * logic.md 7.7: the coach's play styles.
 *
 * PS1–PS2 normalisation, null = unchanged, PS4 profiles and biases, PS7 option
 * points in the attacking AI, PS8 shape shifts.
 * Run: node --test test/match-play-style.test.js
 */
const path = require("node:path");
process.env.NODE_PATH = path.resolve(__dirname, "..");
require("node:module").Module._initPaths();
require("ts-node/register");

const test = require("node:test");
const assert = require("node:assert/strict");
const {
  COACH_PLAY_STYLES,
  DEFAULT_TEAM_TACTICS,
  normalizeCoachPlayStyle,
  normalizeTeamTactics,
} = require("../src/modules/team/team-tactics.ts");
const {
  applyTeamTacticsToLineup,
  getSimulationTeamAttackingTactics,
  getSimulationTeamDefensiveTactics,
} = require("../src/modules/match/match-simulation.util.ts");
const {
  COACH_STYLE_TUNING,
  applyPlayStyleShape,
  styleQuality,
} = require("../src/modules/match/match-play-style.util.ts");
const {
  collectAttackingSituation,
  generateAttackingOptions,
  scoreAttackingOptions,
} = require("../src/modules/match/match-attacking-ai.util.ts");

function team(overrides = {}) {
  return { passRatio: 50, shotRatio: 50, pressure: 50, ...DEFAULT_TEAM_TACTICS, ...overrides };
}

function player(id, role, x, y, overrides = {}) {
  return {
    id,
    teamId: overrides.teamId ?? 1,
    role,
    position: { x, y },
    velocity: overrides.velocity ?? { x: 0, y: 0 },
    preferredFoot: overrides.preferredFoot ?? "right",
    stamina: 0.9,
    stats: {
      lowPass: 80,
      loftedPass: 80,
      vision: 80,
      finish: 75,
      heading: 80,
      jumping: 80,
      kickingPower: 74,
      balance: 76,
      dribbling: 78,
      acceleration: 82,
      speed: 82,
      stamina: 80,
      ...overrides.stats,
    },
  };
}

function situation({ carrier, teammates, opponents, possessionTicks = 20, playStyle = null }) {
  return collectAttackingSituation({
    carrier,
    teammates,
    opponents,
    ball: carrier.position,
    side: "home",
    tick: 40,
    possessionTicks,
    latestEvent: null,
    lastPassStyle: null,
    tactics: getSimulationTeamAttackingTactics(team({ playStyle })),
    activeCombination: null,
    actionMemory: null,
  });
}

function scored(input) {
  const context = situation(input);
  return scoreAttackingOptions(context, generateAttackingOptions(context));
}

const codesOf = (options) => options.flatMap((option) => option.pass?.buildUpCodes ?? []);

test("PS2: a missing style keeps the current one, null / '' / 'none' clear it, junk keeps it", () => {
  assert.equal(normalizeCoachPlayStyle(undefined, "overload"), "overload");
  assert.equal(normalizeCoachPlayStyle(null, "overload"), null);
  assert.equal(normalizeCoachPlayStyle("", "overload"), null);
  assert.equal(normalizeCoachPlayStyle("none", "overload"), null);
  assert.equal(normalizeCoachPlayStyle("tiki_taka", "out_wide"), "out_wide");
  assert.equal(normalizeCoachPlayStyle(" Long_Ball ", null), "long_ball");
  assert.equal(normalizeTeamTactics({}).playStyle, null);
  assert.equal(normalizeTeamTactics({ playStyle: "quick_counter" }).playStyle, "quick_counter");
  assert.equal(normalizeTeamTactics({ mentality: "attacking" }, { playStyle: "out_wide" }).playStyle, "out_wide");
  assert.equal(COACH_PLAY_STYLES.length, 6);
});

test("PS1: without a style the engine tactics are exactly as before and carry no style key", () => {
  const before = getSimulationTeamAttackingTactics(team());
  const explicitNull = getSimulationTeamAttackingTactics(team({ playStyle: null }));
  assert.deepEqual(explicitNull, before);
  assert.ok(!("playStyle" in before), "no key, so old snapshots hash the same");
  assert.deepEqual(
    getSimulationTeamDefensiveTactics(team({ playStyle: null })),
    getSimulationTeamDefensiveTactics(team()),
  );
  const lineup = applyTeamTacticsToLineup([{ userPlayerId: 1 }], normalizeTeamTactics({}));
  assert.ok(!("playStyle" in lineup[0].teamTactics));
});

test("PS1: the in-match tactics command (7.4) switches the style on the lineup", () => {
  const plain = applyTeamTacticsToLineup([{ userPlayerId: 1 }], normalizeTeamTactics({}))[0];
  const counter = applyTeamTacticsToLineup(
    [{ userPlayerId: 1 }],
    normalizeTeamTactics({ playStyle: "quick_counter" }),
  )[0];
  assert.equal(counter.teamTactics.playStyle, "quick_counter");
  assert.ok(counter.defensiveTactics.defensiveLine > plain.defensiveTactics.defensiveLine);
  assert.ok(counter.teamTactics.directness > plain.teamTactics.directness);
});

test("PS3–PS4: each style sets its profile and shifts the sliders", () => {
  const attack = (playStyle) => getSimulationTeamAttackingTactics(team({ playStyle }));
  const defence = (playStyle) => getSimulationTeamDefensiveTactics(team({ playStyle }));
  assert.equal(attack("overload").playStyle, "overload");
  assert.ok(attack("long_ball").directness > attack("possession_game").directness + 0.4);
  assert.ok(attack("out_wide").width > attack(null).width + 0.3, "Out Wide stands wider");
  assert.ok(attack("overload").width < attack(null).width, "Overload is narrow");
  assert.ok(attack("overload").compactness > attack("out_wide").compactness);
  assert.ok(defence("quick_counter").defensiveLine > defence(null).defensiveLine + 0.25);
  assert.ok(defence("quick_counter").counterPress > defence(null).counterPress + 0.3);
  assert.ok(defence("long_ball_counter").defensiveLine < defence(null).defensiveLine - 0.2);
  assert.ok(defence("overload").compactness > defence(null).compactness + 0.15);
  // The sliders still count on top of the style.
  const deep = getSimulationTeamDefensiveTactics(team({ playStyle: "quick_counter", defensiveDepth: 1 }));
  assert.ok(deep.defensiveLine < defence("quick_counter").defensiveLine);
  for (const style of COACH_PLAY_STYLES) assert.ok(COACH_STYLE_TUNING[style], style);
});

test("PS5: Q maps 55 → 0 and 95 → 1, clamped", () => {
  assert.equal(styleQuality(55), 0);
  assert.equal(styleQuality(95), 1);
  assert.equal(styleQuality(75), 0.5);
  assert.equal(styleQuality(30), 0);
  assert.equal(styleQuality(undefined), 0.25);
});

test("PS7: without a style no option gets a style code", () => {
  const carrier = player(1, "CB", 45, 86);
  const input = {
    carrier,
    teammates: [carrier, player(2, "ST", 50, 40), player(3, "CM", 50, 70), player(4, "RB", 80, 80)],
    opponents: [player(20, "CB", 44, 30, { teamId: 2 }), player(22, "GK", 50, 5, { teamId: 2 })],
  };
  const codes = codesOf(scored(input));
  for (const code of ["PG1", "PG2", "PG3", "PG4", "QC1", "LC1", "OW1", "OW2", "OW3", "LB1", "LB2", "OV1", "OV2"]) {
    assert.ok(!codes.includes(code), code);
  }
});

test("PS7 Long Ball: long balls to a strong header earn LB1, short build-up at the back LB2", () => {
  const carrier = player(1, "CB", 45, 86);
  const input = {
    carrier,
    teammates: [
      carrier,
      player(2, "ST", 50, 42, { stats: { heading: 92, jumping: 90, balance: 85 } }),
      player(3, "CM", 50, 76),
      player(4, "RB", 80, 82),
      player(5, "LW", 18, 48),
    ],
    opponents: [
      // logic.md 25.63 AD19: with a marker on him the passer would not try it at all.
      player(20, "CB", 40, 26, { teamId: 2 }),
      player(21, "CM", 56, 62, { teamId: 2 }),
      player(22, "GK", 50, 5, { teamId: 2 }),
    ],
    playStyle: "long_ball",
  };
  const options = scored(input);
  const codes = codesOf(options);
  assert.ok(codes.includes("LB1"), `LB1 in ${codes}`);
  assert.ok(codes.includes("LB2"), `LB2 in ${codes}`);
  const plain = scored({ ...input, playStyle: null });
  const long = options.find((option) => option.pass?.buildUpCodes?.includes("LB1"));
  const same = plain.find((option) => option.id === long.id);
  assert.ok(long.baseScore > same.baseScore, "the long ball is worth more with the style");
  // Stat-driven: a weak header gets fewer points.
  const weak = scored({
    ...input,
    teammates: input.teammates.map((mate) =>
      mate.id === 2 ? player(2, "ST", 50, 42, { stats: { heading: 55, jumping: 55, balance: 55 } }) : mate,
    ),
  }).find((option) => option.id === long.id);
  if (weak) assert.ok(weak.baseScore < long.baseScore);
});

test("PS7 Possession Game: safe short passes earn PG1, long balls lose PG4", () => {
  const carrier = player(1, "CM", 50, 58);
  const options = scored({
    carrier,
    teammates: [
      carrier,
      player(2, "CM", 38, 52),
      player(3, "ST", 52, 22),
      player(4, "RW", 86, 30),
      player(5, "LB", 15, 62),
    ],
    opponents: [player(20, "CB", 48, 18, { teamId: 2 }), player(22, "GK", 50, 5, { teamId: 2 })],
    playStyle: "possession_game",
  });
  const codes = codesOf(options);
  assert.ok(codes.includes("PG1"), `PG1 in ${codes}`);
  assert.ok(codes.includes("PG4"), `PG4 in ${codes}`);
});

test("PS6–PS7 Quick Counter: forward balls right after a high regain earn QC1, not later", () => {
  const carrier = player(1, "CM", 50, 42);
  const input = {
    carrier,
    teammates: [carrier, player(2, "ST", 52, 22, { velocity: { x: 0, y: -5 } }), player(3, "RW", 80, 28)],
    opponents: [player(20, "CB", 45, 16, { teamId: 2 }), player(22, "GK", 50, 5, { teamId: 2 })],
    playStyle: "quick_counter",
  };
  assert.ok(codesOf(scored({ ...input, possessionTicks: 2 })).includes("QC1"));
  assert.ok(!codesOf(scored({ ...input, possessionTicks: 20 })).includes("QC1"));
  // The carry forward is worth more right after the regain too.
  const carry = (ticks, playStyle) =>
    scored({ ...input, possessionTicks: ticks, playStyle }).find((option) => option.kind === "carry_ball");
  const withStyle = carry(2, "quick_counter");
  const without = carry(2, null);
  if (withStyle && without) assert.ok(withStyle.baseScore > without.baseScore);
});

test("PS6–PS7 Long Ball Counter: after a deep regain a ball into space for the forward earns LC1", () => {
  const carrier = player(1, "CM", 50, 74);
  const input = {
    carrier,
    teammates: [
      carrier,
      player(2, "ST", 55, 44, { velocity: { x: 0, y: -6 }, stats: { speed: 92, acceleration: 92 } }),
      player(3, "LW", 20, 50),
    ],
    opponents: [
      player(20, "CB", 40, 36, { teamId: 2 }),
      player(21, "CM", 50, 62, { teamId: 2 }),
      player(22, "GK", 50, 5, { teamId: 2 }),
    ],
    playStyle: "long_ball_counter",
  };
  assert.ok(codesOf(scored({ ...input, possessionTicks: 2 })).includes("LC1"));
  assert.ok(!codesOf(scored({ ...input, possessionTicks: 20 })).includes("LC1"));
});

test("PS7 Out Wide: passes to the flank earn OW1, crosses from wide OW2", () => {
  const carrier = player(1, "RW", 86, 24);
  const crossing = scored({
    carrier,
    teammates: [carrier, player(2, "ST", 50, 10), player(3, "LW", 40, 12), player(4, "RB", 88, 40)],
    opponents: [player(20, "CB", 48, 9, { teamId: 2 }), player(22, "GK", 50, 5, { teamId: 2 })],
    playStyle: "out_wide",
  });
  assert.ok(codesOf(crossing).includes("OW2"), `OW2 in ${codesOf(crossing)}`);
  const builder = player(1, "CM", 50, 50);
  const wide = scored({
    carrier: builder,
    teammates: [builder, player(2, "RW", 86, 40), player(3, "ST", 50, 25)],
    opponents: [player(20, "CB", 48, 20, { teamId: 2 }), player(22, "GK", 50, 5, { teamId: 2 })],
    playStyle: "out_wide",
  });
  assert.ok(codesOf(wide).includes("OW1"), `OW1 in ${codesOf(wide)}`);
});

test("PS7 Overload: short ball-side passes earn OV1, the switch to the isolated far winger OV2", () => {
  const carrier = player(1, "CM", 62, 50);
  const input = {
    carrier,
    teammates: [
      carrier,
      player(2, "RW", 80, 42),
      player(3, "RB", 76, 58),
      player(4, "CM", 56, 46),
      player(5, "ST", 64, 34),
      player(6, "LW", 26, 40),
    ],
    opponents: [
      player(20, "CB", 62, 26, { teamId: 2 }),
      player(21, "CM", 68, 47, { teamId: 2 }),
      player(22, "GK", 50, 5, { teamId: 2 }),
    ],
    playStyle: "overload",
  };
  const options = scored(input);
  const codes = codesOf(options);
  assert.ok(codes.includes("OV1"), `OV1 in ${codes}`);
  assert.ok(codes.includes("OV2"), `OV2 in ${codes}`);
  // Without the crowd on the ball side there is nothing to isolate.
  const spread = scored({
    ...input,
    teammates: [carrier, player(5, "ST", 64, 34), player(6, "LW", 26, 40)],
  });
  assert.ok(!codesOf(spread).includes("OV2"));
});

test("PS8: shape shifts per style; nothing without a style or for GK / CB", () => {
  const base = { target: { x: 20, y: 50 }, side: "home", ball: { x: 80, y: 50 }, attackAwareness: 75 };
  assert.deepEqual(applyPlayStyleShape({ ...base, style: null, role: "CM" }), base.target);
  assert.deepEqual(applyPlayStyleShape({ ...base, style: "overload", role: "CB" }), base.target);
  assert.deepEqual(applyPlayStyleShape({ ...base, style: "out_wide", role: "CM" }), base.target);

  const overloaded = applyPlayStyleShape({ ...base, style: "overload", role: "CM" });
  assert.ok(overloaded.x > base.target.x + 10, "toward the ball side");
  assert.ok(overloaded.x < base.ball.x, "not onto the ball");
  assert.equal(overloaded.y, base.target.y);
  const farWinger = applyPlayStyleShape({ ...base, style: "overload", role: "W" });
  assert.deepEqual(farWinger, base.target, "the far winger stays wide for the switch");
  const reader = applyPlayStyleShape({ ...base, style: "overload", role: "CM", attackAwareness: 95 });
  assert.ok(reader.x > overloaded.x, "a better reader of the game moves more");

  const pulled = applyPlayStyleShape({ ...base, style: "possession_game", role: "CM" });
  const gap = (point) => Math.hypot(point.x - base.ball.x, point.y - base.ball.y);
  assert.ok(gap(pulled) < gap(base.target), "closer support");
  const near = { ...base, target: { x: 70, y: 50 } };
  assert.deepEqual(applyPlayStyleShape({ ...near, style: "possession_game", role: "CM" }), near.target);

  const own = { target: { x: 50, y: 70 }, side: "home", ball: { x: 50, y: 85 }, attackAwareness: 75 };
  const pushed = applyPlayStyleShape({ ...own, style: "long_ball", role: "CM", forwardLineY: 45 });
  assert.ok(pushed.y < own.target.y, "pushed up toward the forward (home attacks to y = 0)");
  const capped = applyPlayStyleShape({ ...own, style: "long_ball", role: "CM", forwardLineY: 66 });
  assert.ok(capped.y >= 66 + 3 - 1e-9 || capped.y === own.target.y, "never past the forward line");
  const late = { ...own, ball: { x: 50, y: 30 } };
  assert.deepEqual(applyPlayStyleShape({ ...late, style: "long_ball", role: "CM", forwardLineY: 20 }), late.target);
});
