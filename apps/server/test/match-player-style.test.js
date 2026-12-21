/**
 * logic.md 5.10 phase B: player styles in the match (PB1–PB8).
 *
 * The pure hooks (match-player-style.util.ts), the attacking AI term, the sim
 * roster and generated-team options, and the engine: a style that does not
 * work at the slot changes nothing, an active one changes the match the same
 * way every time.
 * Run: node --test test/match-player-style.test.js
 */
const path = require("node:path");
const fs = require("node:fs");

const root = fs.realpathSync.native(path.resolve(__dirname, ".."));
process.env.NODE_PATH = root;
require("node:module").Module._initPaths();
require("reflect-metadata");
require(path.join(root, "node_modules/ts-node")).register({
  transpileOnly: true,
  project: path.join(root, "tsconfig.json"),
});

const test = require("node:test");
const assert = require("node:assert/strict");

const src = (file) => require(path.join(root, "src", file));
const ps = src("modules/match/match-player-style.util.ts");
const { PLAYER_STYLES_BY_GROUP, toPlayerStyleGroup } = src("modules/player/player-style.util.ts");
const { DEFAULT_PLAYER_AI_PROFILE } = src("modules/player/player-ai.types.ts");
const { getPlayerStyleOptionTerm } = src("modules/match/match-attacking-ai.util.ts");
const { createSimTeam } = src("modules/match/simulation-lab/sim-roster.ts");
const { createBatchMatchup } = src("modules/match/simulation-lab/sim-batch.ts");
const { createSimReplay, replayMatch } = src("modules/match/simulation-lab/sim-runner.ts");
const { generateTeamRoster, pickGeneratedCoachStyle } = src("modules/campain/generated-team.util.ts");
const { KEEPER_SWEEP_BALANCE } = src("modules/match/match-keeper-claim.util.ts");
const { ETeamFormation } = src("modules/team/enums/team-formation.enum.ts");

const STATS = {
  lowPass: 80, loftedPass: 80, vision: 80, finish: 85, heading: 80, jumping: 80, kickingPower: 80,
  attackAwareness: 85, defenseAwareness: 80, tackle: 80, balance: 80, dribbling: 80,
  acceleration: 85, speed: 85, stamina: 85, gkKeeping: 85, gkReflex: 90, gkDiving: 85, gkReach: 85,
};

test("PB1: the slot decides; strength comes from the fit (ST5)", () => {
  const atStriker = ps.resolveActivePlayerStyle({ playStyle: "goal_poacher", position: "LST", stats: STATS });
  assert.equal(atStriker.style, "goal_poacher");
  assert.ok(atStriker.strength >= 0.5 && atStriker.strength <= 1);
  assert.equal(ps.resolveActivePlayerStyle({ playStyle: "goal_poacher", position: "LW", stats: STATS }), null);
  assert.equal(ps.resolveActivePlayerStyle({ playStyle: null, position: "ST", stats: STATS }), null);
  const weak = ps.resolveActivePlayerStyle({ playStyle: "goal_poacher", position: "ST", stats: { ...STATS, speed: 45, acceleration: 45, finish: 45, attackAwareness: 45 } });
  assert.equal(weak.strength, 0.5, "a poor fit does it at half strength");
});

test("PB1: tendencies scale with strength; no style returns the same profile", () => {
  const profile = DEFAULT_PLAYER_AI_PROFILE;
  assert.equal(ps.applyPlayerStyleTendencies(profile, null), profile);
  const full = ps.applyPlayerStyleTendencies(profile, { style: "destroyer", strength: 1 });
  assert.equal(full.tendencies.defensiveWorkRate, 1.25);
  assert.ok(Math.abs(full.tendencies.riskTaking - 0.6) < 1e-9);
  const half = ps.applyPlayerStyleTendencies(profile, { style: "destroyer", strength: 0.5 });
  assert.equal(half.tendencies.defensiveWorkRate, 1.125);
  const anchor = ps.applyPlayerStyleTendencies(
    { ...profile, tendencies: { ...profile.tendencies, boxInfiltrationBias: 0.4 } },
    { style: "anchor_man", strength: 1 },
  );
  assert.equal(anchor.tendencies.boxInfiltrationBias, 0, "the anchor never infiltrates at full strength");
  const orchestrator = ps.applyPlayerStyleTendencies(profile, { style: "orchestrator", strength: 1 });
  assert.equal(orchestrator.tendencies.boxInfiltrationBias, 0, "additions never go below 0");
  assert.equal(orchestrator.tendencies.comboBias, 1.15, "optional tendencies start from neutral");
  assert.equal(profile.tendencies.defensiveWorkRate, 1, "input untouched");
  for (const style of Object.keys(ps.PLAYER_STYLE_TENDENCIES)) {
    const styled = ps.applyPlayerStyleTendencies(profile, { style, strength: 1 });
    assert.match(styled.code, new RegExp(`\\+${style}$`));
  }
});

test("PB4: shape shifts per style, in the right direction for both sides", () => {
  const target = { x: 30, y: 40 };
  const ball = { x: 40, y: 40 }; // home attacks toward y = 0; 56 units from his goal (y 96)
  const shape = (style, role, side = "home", at = ball, from = target) =>
    ps.applyPlayerStyleShape({ active: style ? { style, strength: 1 } : null, target: from, role, side, ball: at });
  assert.equal(shape(null, "ST"), target, "no style: same object");
  assert.equal(shape("goal_poacher", "GK"), target, "keepers are not moved here");
  assert.ok(shape("deep_lying_forward", "ST").y > target.y, "DLF drops (home)");
  assert.ok(shape("deep_lying_forward", "ST", "away", { x: 40, y: 60 }, { x: 30, y: 60 }).y < 60, "DLF drops (away)");
  assert.ok(shape("goal_poacher", "ST").y < target.y, "poacher pushes up");
  assert.ok(shape("anchor_man", "DM").y > target.y, "anchor stays deeper");
  assert.ok(shape("cross_specialist", "W").x < target.x, "cross specialist hugs the line");
  const roaming = shape("roaming_flank", "W", "home", ball, { x: 20, y: 40 });
  assert.ok(roaming.x > 20 && roaming.x <= 50 - 14, "roaming flank goes to the half-space, not the middle");
  assert.equal(shape("build_up", "CB"), target, "Build Up moves only in build-up");
  const buildUp = shape("build_up", "CB", "home", { x: 50, y: 80 }, { x: 40, y: 85 });
  assert.ok(buildUp.x < 40 && buildUp.y === 85, "Build Up splits wide in build-up (no drop since the A/B)");
  assert.ok(shape("offensive_fullback", "FB").y < target.y, "offensive full-back higher");
  assert.ok(shape("defensive_fullback", "FB").y > target.y, "defensive full-back deeper");
  assert.ok(shape("fullback_finisher", "FB", "home", ball, { x: 12, y: 40 }).x > 12, "finisher tucks in");
  assert.equal(ps.getSecondStrikerAnchorShift("SS"), 6);
  assert.equal(ps.getSecondStrikerAnchorShift("ST"), 0);
});

test("PB2 / PB3: stamina and press weights", () => {
  assert.equal(ps.getPlayerStyleStaminaScale(null), 1);
  assert.equal(ps.getPlayerStyleStaminaScale({ style: "box_to_box", strength: 1 }), 1.12);
  assert.equal(ps.getPlayerStyleStaminaScale({ style: "goal_poacher", strength: 1 }), 1);
  assert.equal(ps.getPlayerStylePressScale({ style: "destroyer", strength: 0.5 }), 1.2);
  assert.ok(ps.getPlayerStylePressScale({ style: "anchor_man", strength: 1 }) < 1);
  assert.equal(ps.getPlayerStylePressScale(null), 1);
});

test("PB6: keeper hooks (G5 sweep, G6 rush, 11.3 spot, chips, close saves)", () => {
  const balance = { maxDepth: KEEPER_SWEEP_BALANCE.maxDepth, halfWidth: KEEPER_SWEEP_BALANCE.halfWidth, chance: KEEPER_SWEEP_BALANCE.chance };
  assert.equal(ps.getKeeperStyleSweep(balance, null, 80), balance);
  const offensive = ps.getKeeperStyleSweep(balance, { style: "offensive_goalkeeper", strength: 1 }, 90);
  assert.equal(offensive.maxDepth, 30);
  assert.ok(offensive.chance > balance.chance, "a quick sweeper keeper wins more of them");
  const slowOffensive = ps.getKeeperStyleSweep(balance, { style: "offensive_goalkeeper", strength: 1 }, 50);
  assert.ok(slowOffensive.chance < balance.chance, "a slow one comes out and loses more");
  const defensive = ps.getKeeperStyleSweep(balance, { style: "defensive_goalkeeper", strength: 1 }, 80);
  assert.ok(defensive.maxDepth < balance.maxDepth && defensive.chance < balance.chance);
  assert.equal(ps.getKeeperStyleRushOut(null), 12);
  assert.equal(ps.getKeeperStyleRushOut({ style: "offensive_goalkeeper", strength: 1 }), 14);
  assert.equal(ps.getKeeperStyleRushOut({ style: "defensive_goalkeeper", strength: 1 }), 9);
  assert.equal(ps.getKeeperStyleHoldShift(null, 0.8), 0);
  assert.equal(ps.getKeeperStyleHoldShift({ style: "offensive_goalkeeper", strength: 1 }, 0.8), 3.5);
  assert.equal(ps.getKeeperStyleHoldShift({ style: "defensive_goalkeeper", strength: 1 }, 0.8), -1);
  assert.equal(ps.getKeeperStyleChipExposure(null), 1);
  assert.ok(Math.abs(ps.getKeeperStyleChipExposure({ style: "offensive_goalkeeper", strength: 1 }) - 1.3) < 1e-9);
  const close = (style, meters, reflex = 95) =>
    ps.applyKeeperStyleCloseSave({ goalChance: 0.4, active: style ? { style, strength: 1 } : null, distanceMeters: meters, reflex });
  assert.equal(close(null, 8), 0.4);
  assert.equal(close("offensive_goalkeeper", 8), 0.4);
  assert.equal(close("defensive_goalkeeper", 20), 0.4, "only close range");
  assert.ok(close("defensive_goalkeeper", 8) < 0.4 && close("defensive_goalkeeper", 8) >= 0.36 - 1e-9);
  assert.ok(close("defensive_goalkeeper", 8, 60) > close("defensive_goalkeeper", 8, 95), "reflexes decide");
});

function aiPlayer(id, overrides = {}) {
  return {
    id, teamId: 1, role: "ST", position: { x: 50, y: 20 }, velocity: { x: 0, y: 0 }, preferredFoot: "right",
    stamina: 90, stats: { lowPass: 80, loftedPass: 80, vision: 85, finish: 85, balance: 80, dribbling: 80, acceleration: 80, speed: 85, stamina: 80, heading: 88, jumping: 86 },
    ...overrides,
  };
}

test("PB5: attacking AI points for passes to / by a player of a style", () => {
  const carrier = aiPlayer(1, { role: "CM", position: { x: 50, y: 50 } });
  const targetMan = aiPlayer(2, { playStyle: "target_man", playStyleStrength: 1 });
  const situation = { carrier, teammates: [carrier, targetMan], goal: { x: 50, y: 0 } };
  const pass = (style, receiverId = 2) => ({ kind: "pass", receiverId, passStyle: style, target: { x: 50, y: 20 } });
  assert.ok(getPlayerStyleOptionTerm(situation, pass("long")) > 3, "lofted ball to the target man");
  assert.equal(getPlayerStyleOptionTerm(situation, pass("short")), 0, "a short pass to him: nothing");
  const plain = { carrier, teammates: [carrier, aiPlayer(2)], goal: { x: 50, y: 0 } };
  assert.equal(getPlayerStyleOptionTerm(plain, pass("long")), 0, "no style anywhere: 0");
  const playmaker = { ...situation, carrier: { ...carrier, playStyle: "creative_playmaker", playStyleStrength: 1 } };
  assert.ok(getPlayerStyleOptionTerm(playmaker, pass("through", 3)) > 0, "playmaker likes the through ball");
  const fox = aiPlayer(4, { playStyle: "fox_in_the_box", playStyleStrength: 1, position: { x: 50, y: 10 } });
  assert.ok(getPlayerStyleOptionTerm({ carrier: fox, teammates: [fox], goal: { x: 50, y: 0 } }, { kind: "shoot", target: { x: 50, y: 0 } }) > 0);
  const farFox = { ...fox, position: { x: 50, y: 40 } };
  assert.equal(getPlayerStyleOptionTerm({ carrier: farFox, teammates: [farFox], goal: { x: 50, y: 0 } }, { kind: "shoot", target: { x: 50, y: 0 } }), 0, "outside the box: nothing");
  // A pass reaching the Fox inside the box.
  const toFox = { carrier, teammates: [carrier, fox], goal: { x: 50, y: 0 } };
  assert.ok(getPlayerStyleOptionTerm(toFox, { kind: "pass", receiverId: 4, passStyle: "short", target: { x: 50, y: 10 } }) > 0);
  assert.equal(getPlayerStyleOptionTerm(toFox, { kind: "pass", receiverId: 4, passStyle: "short", target: { x: 50, y: 40 } }), 0);
  // Prolific Winger: a shot in the final third, a carry toward the centre.
  const winger = aiPlayer(5, { role: "LW", playStyle: "prolific_winger", playStyleStrength: 1, position: { x: 20, y: 22 } });
  const wingerSituation = { carrier: winger, teammates: [winger], goal: { x: 50, y: 0 } };
  assert.ok(getPlayerStyleOptionTerm(wingerSituation, { kind: "shoot", target: { x: 50, y: 0 } }) > 0);
  assert.ok(getPlayerStyleOptionTerm(wingerSituation, { kind: "carry_ball", target: { x: 30, y: 20 } }) > 0, "cuts inside");
  assert.equal(getPlayerStyleOptionTerm(wingerSituation, { kind: "carry_ball", target: { x: 12, y: 18 } }), 0, "down the line: nothing");
});

test("PB9: run and box-runner tables only touch players with a style", () => {
  const runs = src("modules/match/match-attacking-runs.util.ts");
  assert.ok(runs.STYLE_RUN_BONUS.goal_poacher.TriggerRun > 0);
  assert.ok(runs.STYLE_RUN_BONUS.deep_lying_forward.OfferSupport > 0);
  assert.ok(runs.STYLE_RUN_BONUS.defensive_fullback.TriggerRun < 0);
  assert.ok(runs.STYLE_BOX_WEIGHT.fox_in_the_box > 1 && runs.STYLE_BOX_WEIGHT.anchor_man < 1);
  for (const table of Object.values(runs.STYLE_RUN_BONUS)) {
    for (const value of Object.values(table)) assert.ok(Math.abs(value) <= 14, "a tilt, never an order");
  }
});

test("PB8: sim rosters get styles only with the option; generated teams always, from the seed", () => {
  const plain = createSimTeam({ teamId: 1, firstPlayerId: 100, seed: 42 });
  assert.ok(plain.players.every((player) => !("playStyle" in player)), "off by default");
  const styled = createSimTeam({ teamId: 1, firstPlayerId: 100, seed: 42, playerStyles: true });
  assert.deepEqual(
    styled.players.map(({ playStyle, ...rest }) => rest),
    plain.players,
    "the rest of the roster is the same",
  );
  for (const player of styled.players) {
    const group = toPlayerStyleGroup(player.positions[0].position);
    assert.ok(PLAYER_STYLES_BY_GROUP[group].includes(player.playStyle), `${player.name} ${player.playStyle}`);
  }
  assert.deepEqual(createSimTeam({ teamId: 1, firstPlayerId: 100, seed: 42, playerStyles: true }), styled);

  const spec = { strength: 70, countrySlug: "vietnam", formation: null, stars: [] };
  const roster = generateTeamRoster({ generatedTeamId: 4, teamId: 4, seed: 901, spec, formation: ETeamFormation.F433 });
  assert.ok(roster.every((player) => player.playStyle), "every generated player has a style");
  assert.deepEqual(
    generateTeamRoster({ generatedTeamId: 4, teamId: 4, seed: 901, spec, formation: ETeamFormation.F433 }).map((p) => p.playStyle),
    roster.map((p) => p.playStyle),
    "the same team for every user",
  );
});

test("1.7 T8: generated coach styles vary by team; bosses lean to the strongest shapes", () => {
  const count = (isBoss) => {
    const counts = {};
    for (let seed = 1; seed <= 3000; seed += 1) {
      const style = pickGeneratedCoachStyle(seed * 7919, isBoss);
      counts[style] = (counts[style] ?? 0) + 1;
    }
    return counts;
  };
  const ordinary = count(false);
  const boss = count(true);
  assert.equal(Object.keys(ordinary).length, 6, "every style appears");
  const strong = (counts) => ((counts.possession_game ?? 0) + (counts.out_wide ?? 0) + (counts.overload ?? 0)) / 3000;
  assert.ok(strong(ordinary) > 0.4 && strong(ordinary) < 0.6, `ordinary ${strong(ordinary)}`);
  assert.ok(strong(boss) > 0.65, `boss ${strong(boss)}`);
  assert.equal(pickGeneratedCoachStyle(12345, true), pickGeneratedCoachStyle(12345, true));
});

function replay(mutate) {
  const mu = createBatchMatchup({ matches: 50, seed: 20261216 }, 4);
  mutate?.(mu.home);
  const result = replayMatch(createSimReplay({ home: mu.home, away: mu.away, simulationSeed: mu.simulationSeed }));
  return { hash: result.frameHashes.at(-1), timeline: result.timeline, home: mu.home };
}

test("engine: an inactive style changes nothing; an active one is carried and deterministic", () => {
  const base = replay();
  const keeper = base.home.players.find((player) => player.positions[0].position === "GK");
  const inactive = replay((team) => {
    team.players.find((player) => player.userPlayerId === keeper.userPlayerId).playStyle = "goal_poacher";
  });
  assert.equal(inactive.hash, base.hash, "a striker's style on the keeper does nothing (ST3)");
  const onKeeper = (team) => {
    team.players.find((player) => player.userPlayerId === keeper.userPlayerId).playStyle = "offensive_goalkeeper";
  };
  const active = replay(onKeeper);
  const first = active.timeline[0].homePlayers.find((player) => player.userPlayerId === keeper.userPlayerId);
  assert.equal(first.playStyle, "offensive_goalkeeper", "carried on the render player");
  assert.ok(first.playStyleStrength >= 0.5 && first.playStyleStrength <= 1);
  assert.match(first.aiProfile.code, /\+offensive_goalkeeper$/);
  const last = active.timeline.at(-1).homePlayers.find((player) => player.userPlayerId === keeper.userPlayerId);
  assert.equal(last.playStyle, "offensive_goalkeeper", "still there at the end");
  assert.notEqual(active.hash, base.hash, "an active style changes the match");
  assert.equal(replay(onKeeper).hash, active.hash, "the same every time");
  const others = active.timeline[0].homePlayers.filter((player) => player.userPlayerId !== keeper.userPlayerId);
  assert.ok(others.every((player) => !("playStyle" in player)), "nobody else gets a style");
});

test("engine: SS stands ~6 units deeper than the ST slot", () => {
  const plain = replay();
  const striker = plain.home.players.find((player) => ["ST", "LST", "RST"].includes(player.positions[0].position));
  const ss = replay((team) => {
    team.players.find((player) => player.userPlayerId === striker.userPlayerId).savedPosition = "SS";
  });
  const before = plain.timeline[0].homePlayers.find((player) => player.userPlayerId === striker.userPlayerId);
  const after = ss.timeline[0].homePlayers.find((player) => player.userPlayerId === striker.userPlayerId);
  assert.equal(after.role, "SS");
  assert.ok(Math.abs(Number(after.homeY) - Number(before.homeY) - 6) < 1e-9, `${before.homeY} → ${after.homeY}`);
});
