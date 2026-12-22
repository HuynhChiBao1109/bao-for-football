/**
 * logic.md 7.8: individual player instructions in a match (plan.md 40.2, 40.6).
 *
 * - the kick-off lineups: who carries instructions, the profile before and
 *   after them, the man-marking targets (PI1, PI5, PI7, PI8, MM1);
 * - the `instructions` coach command: queue, rate limit, what it does to the
 *   lineups, replay (PI9);
 * - MatchService with stubbed repository and Redis: GET /matches/:id, the
 *   command's checks, PATCH /matches/:id/instructions, a live match replayed
 *   from its log.
 *
 * No database. The matches played here are single ones (about 600 frames).
 * Run: node --test test/player-instructions-match.test.js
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

const { test } = require("node:test");
const assert = require("node:assert/strict");

const src = (file) => require(path.join(root, "src", file));
const pi = src("modules/team/player-instructions.ts");
const mi = src("modules/match/match-player-instruction.util.ts");
const commands = src("modules/match/match-commands.util.ts");
const { MatchService, MatchCommandRejectedException, MATCH_INSTRUCTION_MESSAGES } = src(
  "modules/match/match.service.ts",
);
const { EMatchEvent, EMatchStatus } = src("modules/match/enums");
const { createBatchMatchup } = src("modules/match/simulation-lab/sim-batch.ts");
const { createSimReplay, hashMatchSnapshot, replayMatch } = src(
  "modules/match/simulation-lab/sim-runner.ts",
);
const { generateNextMatchTick, prepareMatchKickoffLineups } = src(
  "modules/match/match-simulation.util.ts",
);
const { toClientMatchLineup, toClientMatchSnapshot, withoutCoachOrders } = src(
  "modules/match/match-client-snapshot.util.ts",
);
const { MatchController } = src("modules/match/match.controller.ts");

const BATCH = { matches: 1, seed: 20261216 };
const clone = (value) => JSON.parse(JSON.stringify(value));
const deepFreeze = (value) => {
  if (value && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value);
    Object.values(value).forEach(deepFreeze);
  }
  return value;
};
const man = (markTarget) => ({ marking: "man", markTarget });
const onPosition = (position) => man({ by: "position", position });

/**
 * The matchup of sim:batch match 0. Home 4-3-3, user players 100–110 in formation order
 * (GK 100, LB 101, CB 102 / 103, RB 104, CM 105 / 106 / 107, LW 108, ST 109, RW 110).
 * Away 4-4-2, 200–210 (GK 200, LB 201, CB 202 / 203, RB 204, LM 205, CM 206 / 207,
 * RM 208, ST 209 / 210). The card id of each player equals his userPlayerId here.
 */
function matchup(options = {}) {
  return createBatchMatchup({ ...BATCH, ...options }, 0);
}
const HOME = { GK: 100, LB: 101, LCB: 102, RCB: 103, RB: 104, LCM: 105, CM: 106, RCM: 107, LW: 108, ST: 109, RW: 110 };
const AWAY = { GK: 200, LB: 201, LCB: 202, RCB: 203, RB: 204, LM: 205, LCM: 206, RCM: 207, RM: 208, LST: 209, RST: 210 };

function kickoff({ homeInstructions, awayInstructions, edit, playerStyles } = {}) {
  const { home, away, simulationSeed } = matchup(playerStyles ? { playerStyles: true } : {});
  if (edit) edit(home, away);
  const lineups = prepareMatchKickoffLineups(
    homeInstructions === undefined ? home : { ...home, playerInstructions: homeInstructions },
    awayInstructions === undefined ? away : { ...away, playerInstructions: awayInstructions },
  );
  return { ...lineups, home, away, simulationSeed };
}
const playerOf = (lineup, userPlayerId) => lineup.find((player) => player.userPlayerId === userPlayerId);
const INSTRUCTION_FIELDS = ["instructions", "aiProfileBase", "markTargetId"];
const hasAnyInstructionField = (player) => INSTRUCTION_FIELDS.some((field) => field in player);

const BASE = kickoff();

test("the fixture is the matchup the tests below describe", () => {
  assert.deepEqual(BASE.homeLineup.map((player) => player.userPlayerId), Object.values(HOME));
  assert.deepEqual(BASE.awayLineup.map((player) => player.userPlayerId), Object.values(AWAY));
  assert.deepEqual(
    BASE.homeLineup.map((player) => player.displayRole),
    ["GK", "LB", "CB", "CB", "RB", "CM", "CM", "CM", "LW", "ST", "RW"],
  );
  assert.deepEqual(
    BASE.awayLineup.map((player) => player.displayRole),
    ["GK", "LB", "CB", "CB", "RB", "LM", "CM", "CM", "RM", "ST", "ST"],
  );
  // The away XI is turned round along the pitch only: its left back is still at x 18.
  assert.equal(playerOf(BASE.awayLineup, AWAY.LB).homeX, playerOf(BASE.homeLineup, HOME.LB).homeX);
  assert.ok(playerOf(BASE.awayLineup, AWAY.LB).homeY < 50);
  assert.ok(BASE.homeLineup.concat(BASE.awayLineup).every((player) => !hasAnyInstructionField(player)));
});

// ─── Kick-off lineups ────────────────────────────────────────────────────────

test("PI1: a team without instructions gets exactly the lineups of before", () => {
  const nothing = [
    undefined,
    null,
    {},
    // Players who are not in the XI, and a key that is no player at all.
    { 999: { shooting: "more" }, abc: { shooting: "more" } },
    // Stored, but no group of it works at his slot (PI7): a centre back with winger orders.
    { [HOME.LCB]: { width: "stay_wide", crossing: "more", runType: "in_behind" } },
    // A goalkeeper has the passing group only.
    { [HOME.GK]: { shooting: "more", ...onPosition("ST"), pressing: "press_more" } },
    // Broken entries are skipped.
    { [HOME.ST]: null, [HOME.LW]: "more", [HOME.RW]: { shooting: "loads" }, [HOME.CM]: { marking: "man" } },
  ];
  for (const homeInstructions of nothing) {
    for (const awayInstructions of [undefined, null, {}]) {
      const built = kickoff({ homeInstructions, awayInstructions });
      const label = JSON.stringify(homeInstructions);
      assert.deepStrictEqual(built.homeLineup, BASE.homeLineup, label);
      assert.deepStrictEqual(built.awayLineup, BASE.awayLineup, label);
      // The same bytes too: no key added, none moved.
      assert.equal(JSON.stringify(built.homeLineup), JSON.stringify(BASE.homeLineup), label);
      assert.equal(JSON.stringify(built.awayLineup), JSON.stringify(BASE.awayLineup), label);
    }
  }
});

test("PI1: in a team with instructions, the players without any are built as before", () => {
  const built = kickoff({
    homeInstructions: { [HOME.ST]: { shooting: "more" }, [HOME.LCB]: onPosition("ST") },
  });
  for (const player of built.homeLineup) {
    if (player.userPlayerId === HOME.ST || player.userPlayerId === HOME.LCB) continue;
    assert.deepStrictEqual(player, playerOf(BASE.homeLineup, player.userPlayerId));
    assert.equal(
      JSON.stringify(player),
      JSON.stringify(playerOf(BASE.homeLineup, player.userPlayerId)),
    );
  }
  // The opponents are not touched by being marked.
  assert.deepStrictEqual(built.awayLineup, BASE.awayLineup);
  assert.equal(JSON.stringify(built.awayLineup), JSON.stringify(BASE.awayLineup));
});

test("IA: an instructed player carries his instructions, the profile before and the profile after", () => {
  const stored = deepFreeze({
    [HOME.ST]: { defensiveSupport: "stay_forward", shooting: "more" },
    [HOME.LCB]: { ...onPosition("ST"), tackling: "hard" },
  });
  const built = kickoff({ homeInstructions: stored });

  const striker = playerOf(built.homeLineup, HOME.ST);
  const before = playerOf(BASE.homeLineup, HOME.ST);
  assert.deepEqual(striker.instructions, { defensiveSupport: "stay_forward", shooting: "more" });
  assert.deepStrictEqual(striker.aiProfileBase, before.aiProfile);
  assert.deepStrictEqual(
    striker.aiProfile,
    mi.applyInstructionTendencies(before.aiProfile, striker.instructions),
  );
  assert.equal(striker.aiProfile.tendencies.shootBias, before.aiProfile.tendencies.shootBias * 1.25);
  assert.equal(striker.aiProfile.code, `${before.aiProfile.code}+instructions`);
  assert.equal("markTargetId" in striker, false, "only a man order has a target");
  // Everything else about him is as before.
  const { instructions: _i, aiProfileBase: _b, aiProfile: _p, ...rest } = striker;
  const { aiProfile: _q, ...restBefore } = before;
  assert.deepStrictEqual(rest, restBefore);

  // An instruction that changes no tendency keeps the very profile.
  const back = playerOf(built.homeLineup, HOME.LCB);
  assert.deepEqual(back.instructions, {
    marking: "man",
    markTarget: { by: "position", position: "ST" },
    tackling: "hard",
  });
  assert.deepStrictEqual(back.aiProfile, playerOf(BASE.homeLineup, HOME.LCB).aiProfile);
  assert.deepStrictEqual(back.aiProfileBase, back.aiProfile);
  assert.equal(typeof back.markTargetId, "number");
});

test("PI7: only the groups of his slot go into the match; the stored map is not changed", () => {
  const stored = deepFreeze({
    // A full back: width and crossing work, run type (W / ST) and defensive support do not.
    [HOME.LB]: { width: "stay_wide", crossing: "more", runType: "in_behind", defensiveSupport: "come_back" },
    // LCM is a central-midfield slot.
    [HOME.LCM]: { boxRuns: "into_box", forwardRuns: "get_forward", width: "cut_inside" },
    [HOME.GK]: { passing: "safe", shooting: "more" },
  });
  const before = clone(stored);
  const built = kickoff({ homeInstructions: stored });
  assert.deepEqual(playerOf(built.homeLineup, HOME.LB).instructions, { width: "stay_wide", crossing: "more" });
  assert.deepEqual(playerOf(built.homeLineup, HOME.LCM).instructions, {
    forwardRuns: "get_forward",
    boxRuns: "into_box",
  });
  assert.deepEqual(playerOf(built.homeLineup, HOME.GK).instructions, { passing: "safe" });
  assert.deepEqual(clone(stored), before);
});

test("PI8: only the starting XI takes instructions into the match, by player and not by slot", () => {
  // The second striker of the squad is not picked: his instructions stay at home.
  const benched = kickoff({
    edit: (home) => {
      home.players.push({ ...home.players[9], userPlayerId: 150, playerId: 150, savedSlotId: null });
    },
    homeInstructions: { 150: { shooting: "more" }, [HOME.ST]: { shooting: "less" } },
  });
  assert.equal(benched.homeLineup.length, 11);
  assert.equal(playerOf(benched.homeLineup, 150), undefined);
  assert.deepEqual(playerOf(benched.homeLineup, HOME.ST).instructions, { shooting: "less" });

  // The away side reads its own map, never the home one (ids are per player).
  const away = kickoff({
    homeInstructions: { [AWAY.LST]: { shooting: "more" } },
    awayInstructions: { [AWAY.LST]: { shooting: "less" }, [HOME.ST]: { shooting: "more" } },
  });
  assert.deepStrictEqual(away.homeLineup, BASE.homeLineup);
  assert.deepEqual(playerOf(away.awayLineup, AWAY.LST).instructions, { shooting: "less" });
  assert.ok(away.awayLineup.filter(hasAnyInstructionField).length === 1);
});

test("PI5: instructions go on top of the player style", () => {
  const styled = kickoff({ playerStyles: true });
  const striker = styled.homeLineup.find((player) => player.playStyle && player.role !== "GK");
  assert.ok(striker, "the fixture has a player whose style works at his slot");
  const built = kickoff({
    playerStyles: true,
    homeInstructions: { [striker.userPlayerId]: { shooting: "more", passing: "risky" } },
  });
  const instructed = playerOf(built.homeLineup, striker.userPlayerId);
  // The base is the profile the style already shaped.
  assert.deepStrictEqual(instructed.aiProfileBase, striker.aiProfile);
  assert.equal(instructed.playStyle, striker.playStyle);
  assert.equal(instructed.playStyleStrength, striker.playStyleStrength);
  assert.deepStrictEqual(
    instructed.aiProfile,
    mi.applyInstructionTendencies(striker.aiProfile, instructed.instructions),
  );
  assert.match(instructed.aiProfile.code, /\+instructions$/);
});

// ─── Man-marking targets at kick-off (MM1) ───────────────────────────────────

const targetOf = (lineup, userPlayerId) => playerOf(lineup, userPlayerId).markTargetId;

test("MM1: by position: the opponent on that position nearest to the marker's own slot", () => {
  const built = kickoff({
    homeInstructions: {
      [HOME.LCB]: onPosition("ST"),
      [HOME.RCB]: onPosition("ST"),
      [HOME.CM]: onPosition("CM"),
    },
  });
  // Two strikers: each centre back gets the one on his side.
  assert.equal(targetOf(built.homeLineup, HOME.LCB), AWAY.LST);
  assert.equal(targetOf(built.homeLineup, HOME.RCB), AWAY.RST);
  // The slots LCM / RCM show as CM: both are "the opponent on CM"; equally far, the smaller id.
  assert.equal(targetOf(built.homeLineup, HOME.CM), AWAY.LCM);
});

test("MM1 / IU2: the away side keeps the x axis, so a left back faces their left winger", () => {
  const built = kickoff({
    // No LW in a 4-4-2: the same group (LW ↔ LM), the left midfielder.
    homeInstructions: { [HOME.LB]: onPosition("LW"), [HOME.RB]: onPosition("RW") },
    awayInstructions: { [AWAY.LB]: onPosition("LW"), [AWAY.RB]: onPosition("RM") },
  });
  assert.equal(targetOf(built.homeLineup, HOME.LB), AWAY.LM);
  assert.equal(targetOf(built.homeLineup, HOME.RB), AWAY.RM);
  assert.equal(targetOf(built.awayLineup, AWAY.LB), HOME.LW);
  // No RM in a 4-3-3: the same group, the right winger.
  assert.equal(targetOf(built.awayLineup, AWAY.RB), HOME.RW);
  // Same flank: marker and target stand on the same side of the pitch.
  for (const [lineup, opponents, id] of [
    [built.homeLineup, built.awayLineup, HOME.LB],
    [built.homeLineup, built.awayLineup, HOME.RB],
    [built.awayLineup, built.homeLineup, AWAY.LB],
    [built.awayLineup, built.homeLineup, AWAY.RB],
  ]) {
    const marker = playerOf(lineup, id);
    const target = playerOf(opponents, marker.markTargetId);
    assert.equal(marker.homeX < 50, target.homeX < 50, `${id} → ${marker.markTargetId}`);
  }
});

test("MM1: the star: a special card first, then the highest OVR; never the keeper", () => {
  const star = { [HOME.CM]: man({ by: "star" }) };
  // One special card (a skill belongs to a special player only, 8.0 SP1).
  const oneSpecial = kickoff({
    homeInstructions: star,
    edit: (_home, away) => {
      away.players.forEach((player) => {
        if (player.userPlayerId !== AWAY.RB) Object.assign(player, { skills: [], skillSlugs: [] });
        else if (!player.skills.length) Object.assign(player, { skills: [1], skillSlugs: ["skill-1"] });
      });
    },
  });
  assert.equal(targetOf(oneSpecial.homeLineup, HOME.CM), AWAY.RB);

  // No special card: the best player. The keeper is the best of all and is never picked.
  const best = (stats) => Object.fromEntries(Object.keys(stats).map((key) => [key, 99]));
  const noSpecial = kickoff({
    homeInstructions: star,
    edit: (_home, away) => {
      away.players.forEach((player) => {
        Object.assign(player, { skills: [], skillSlugs: [] });
        if (player.userPlayerId === AWAY.GK) player.stats = best(player.stats);
        if (player.userPlayerId === AWAY.LM) {
          player.stats = Object.fromEntries(Object.keys(player.stats).map((key) => [key, 97]));
        }
      });
    },
  });
  assert.equal(targetOf(noSpecial.homeLineup, HOME.CM), AWAY.LM);
});

test("MM1: by player: the card id, or the id the match knows him by; else his recorded position", () => {
  const renumber = (_home, away) => {
    // Card ids that differ from the userPlayerIds, as in a real squad.
    away.players.forEach((player) => {
      player.playerId = player.userPlayerId + 5000;
    });
  };
  const built = kickoff({
    edit: renumber,
    homeInstructions: {
      [HOME.LCB]: man({ by: "player", playerId: AWAY.RST + 5000 }),
      [HOME.RCB]: man({ by: "player", playerId: AWAY.LST }),
      // He is not in their XI today: "by position" with the position recorded with him.
      [HOME.CM]: man({ by: "player", playerId: 777777, position: "RM" }),
      // Not in their XI and no position recorded: no target.
      [HOME.LCM]: man({ by: "player", playerId: 777777 }),
    },
  });
  assert.equal(targetOf(built.homeLineup, HOME.LCB), AWAY.RST);
  assert.equal(targetOf(built.homeLineup, HOME.RCB), AWAY.LST);
  assert.equal(targetOf(built.homeLineup, HOME.CM), AWAY.RM);
  assert.equal(targetOf(built.homeLineup, HOME.LCM), null);
  assert.equal("markTargetId" in playerOf(built.homeLineup, HOME.LCM), true, "null, not missing");
});

test("MM1: the limits are applied again at kick-off, in lineup order", () => {
  // Five orders reach the pitch (a lineup change after the save): the fifth is off.
  const five = kickoff({
    homeInstructions: {
      [HOME.LB]: onPosition("LM"),
      [HOME.LCB]: onPosition("ST"),
      [HOME.RCB]: onPosition("ST"),
      [HOME.RB]: onPosition("RM"),
      [HOME.CM]: onPosition("CM"),
    },
  });
  assert.deepEqual(
    [HOME.LB, HOME.LCB, HOME.RCB, HOME.RB, HOME.CM].map((id) => targetOf(five.homeLineup, id)),
    [AWAY.LM, AWAY.LST, AWAY.RST, AWAY.RM, null],
  );
  // Three orders written differently end on one opponent (the save cannot see that): the
  // third in lineup order is off.
  const three = kickoff({
    homeInstructions: {
      // Their striker nearest to the left back's slot is the left one.
      [HOME.LB]: onPosition("ST"),
      [HOME.LCB]: man({ by: "player", playerId: AWAY.LST }),
      [HOME.CM]: man({ by: "star" }),
    },
    edit: (_home, away) => {
      // Their left striker is the only special card: he is the star too.
      away.players.forEach((player) => {
        const special = player.userPlayerId === AWAY.LST;
        Object.assign(player, special ? { skills: [1], skillSlugs: ["skill-1"] } : { skills: [], skillSlugs: [] });
      });
    },
  });
  assert.deepEqual(
    [HOME.LB, HOME.LCB, HOME.CM].map((id) => targetOf(three.homeLineup, id)),
    [AWAY.LST, AWAY.LST, null],
  );
  // The order that got nobody is still his instruction: it shows as "no target".
  assert.deepEqual(playerOf(three.homeLineup, HOME.CM).instructions, man({ by: "star" }));
});

// ─── The `instructions` command (PI9) ────────────────────────────────────────

test("PI9: `instructions` is a command type of its own, applied at the next tick", () => {
  assert.equal(commands.isMatchCommandType("instructions"), true);
  assert.equal(commands.getMatchCommandApplyAt("instructions"), "next_tick");
  assert.equal(commands.isMatchCommandType("instruction"), false);
});

test("PI9: its rate limit is its own, per side", () => {
  const order = (side) => ({
    id: `c-${side}`,
    type: "instructions",
    side,
    payload: { userPlayerId: HOME.ST, instructions: { shooting: "more" } },
  });
  const tactics = { id: "t", type: "tactics", side: "home", payload: {} };

  let queue = commands.createMatchCommandQueue();
  const first = commands.enqueueMatchCommand(queue, order("home"), 10);
  assert.equal(first.ok, true);
  queue = first.queue;
  assert.deepEqual(queue.lastAcceptedFrame, { "home:instructions": 10 });

  // A tactics command and the other side's instructions are not held back by it.
  const withTactics = commands.enqueueMatchCommand(queue, tactics, 10);
  assert.equal(withTactics.ok, true);
  const otherSide = commands.enqueueMatchCommand(withTactics.queue, order("away"), 10);
  assert.equal(otherSide.ok, true);
  queue = otherSide.queue;

  // A second one from the same side inside the cooldown is refused with the wait.
  const tooSoon = commands.enqueueMatchCommand(queue, order("home"), 12);
  assert.equal(tooSoon.ok, false);
  assert.equal(tooSoon.rejection.reason, "rate_limited");
  assert.equal(tooSoon.rejection.retryAfterFrames, commands.MATCH_COMMAND_COOLDOWN_FRAMES - 2);
  const later = commands.enqueueMatchCommand(queue, order("home"), 10 + commands.MATCH_COMMAND_COOLDOWN_FRAMES);
  assert.equal(later.ok, true);

  // Due at the next tick, stamped with that frame, in acceptance order.
  const due = commands.takeDueMatchCommands(queue, null, 10);
  assert.deepEqual(
    due.commands.map(({ type, side, frameId }) => ({ type, side, frameId })),
    [
      { type: "instructions", side: "home", frameId: 10 },
      { type: "tactics", side: "home", frameId: 10 },
      { type: "instructions", side: "away", frameId: 10 },
    ],
  );
  assert.deepEqual(due.commands[0].payload, { userPlayerId: HOME.ST, instructions: { shooting: "more" } });
  assert.deepEqual(due.queue.pending, []);
});

const apply = (lineups, side, userPlayerId, instructions, frameId = 0) =>
  commands.applyMatchCommand(lineups, {
    type: "instructions",
    frameId,
    side,
    payload: { userPlayerId, instructions },
  });
const lineupsOf = (built) => ({ homeLineup: built.homeLineup, awayLineup: built.awayLineup });

test("PI9: the order gives one player his instructions; nobody else is touched", () => {
  const before = lineupsOf(kickoff());
  deepFreeze(before);
  const after = apply(before, "home", HOME.ST, { shooting: "more", defensiveSupport: "stay_forward" });

  const was = playerOf(before.homeLineup, HOME.ST);
  const now = playerOf(after.homeLineup, HOME.ST);
  assert.deepEqual(now.instructions, { defensiveSupport: "stay_forward", shooting: "more" });
  assert.equal(now.aiProfileBase, was.aiProfile, "the base is the profile he had");
  assert.deepStrictEqual(now.aiProfile, mi.applyInstructionTendencies(was.aiProfile, now.instructions));
  // Position, stamina, charges, tactics: unchanged.
  const { instructions: _i, aiProfileBase: _b, aiProfile: _p, ...rest } = now;
  const { aiProfile: _q, ...restBefore } = was;
  assert.deepStrictEqual(rest, restBefore);
  // The other players are the very same objects; the opponents' lineup is the same array.
  after.homeLineup.forEach((player, index) => {
    if (player.userPlayerId !== HOME.ST) assert.equal(player, before.homeLineup[index]);
  });
  assert.equal(after.awayLineup, before.awayLineup);
});

test("PI9: a second order recomputes from the base: tendencies never stack", () => {
  const start = lineupsOf(kickoff());
  const base = playerOf(start.homeLineup, HOME.ST).aiProfile;
  const once = apply(start, "home", HOME.ST, { shooting: "more" });
  const twice = apply(once, "home", HOME.ST, { shooting: "more" });
  assert.equal(playerOf(twice.homeLineup, HOME.ST).aiProfile.tendencies.shootBias, base.tendencies.shootBias * 1.25);
  assert.deepStrictEqual(playerOf(twice.homeLineup, HOME.ST), playerOf(once.homeLineup, HOME.ST));

  // Another order replaces the first as a whole.
  const other = apply(twice, "home", HOME.ST, { dribbling: "less" });
  const striker = playerOf(other.homeLineup, HOME.ST);
  assert.deepEqual(striker.instructions, { dribbling: "less" });
  assert.equal(striker.aiProfile.tendencies.shootBias, base.tendencies.shootBias);
  assert.equal(striker.aiProfile.tendencies.dribbleBias, base.tendencies.dribbleBias * 0.75);
  assert.deepStrictEqual(striker.aiProfileBase, base);
  assert.equal(striker.aiProfile.code, `${base.code}+instructions`, "one suffix, not two");
});

test("PI9: the same works on a player instructed at kick-off", () => {
  const start = lineupsOf(kickoff({ homeInstructions: { [HOME.ST]: { shooting: "more" } } }));
  const base = playerOf(BASE.homeLineup, HOME.ST).aiProfile;
  const after = apply(start, "home", HOME.ST, { shooting: "less", passing: "safe" });
  const striker = playerOf(after.homeLineup, HOME.ST);
  assert.deepStrictEqual(striker.aiProfileBase, base);
  assert.equal(striker.aiProfile.tendencies.shootBias, base.tendencies.shootBias * 0.75);
  assert.deepStrictEqual(striker.aiProfile, mi.applyInstructionTendencies(base, striker.instructions));
});

test("PI9: null, {} or nothing that works at his slot clears him back to a player without instructions", () => {
  const start = lineupsOf(kickoff());
  const original = playerOf(start.homeLineup, HOME.LCB);
  const marked = apply(start, "home", HOME.LCB, { ...onPosition("ST"), shooting: "more" });
  assert.equal(playerOf(marked.homeLineup, HOME.LCB).markTargetId, AWAY.LST);

  for (const clearing of [null, {}, { crossing: "more", width: "stay_wide" }]) {
    const cleared = apply(marked, "home", HOME.LCB, clearing);
    const player = playerOf(cleared.homeLineup, HOME.LCB);
    assert.equal(hasAnyInstructionField(player), false, JSON.stringify(clearing));
    assert.deepStrictEqual(player, original);
    assert.equal(JSON.stringify(player), JSON.stringify(original), "the same bytes as before the first order");
    assert.equal(player.aiProfile, original.aiProfile);
  }
  // Clearing a player who has none changes nothing at all.
  assert.equal(apply(start, "home", HOME.LCB, null), start);
  assert.equal(apply(start, "home", HOME.LCB, { crossing: "more" }), start);
});

test("PI9: a player who is not on the pitch for that side: nothing changes", () => {
  const start = lineupsOf(kickoff());
  assert.equal(apply(start, "home", 999, { shooting: "more" }), start);
  // An opponent's id on the wrong side.
  assert.equal(apply(start, "home", AWAY.LST, { shooting: "more" }), start);
  assert.equal(apply(start, "away", HOME.ST, { shooting: "more" }), start);
  // Sent off.
  const sentOff = {
    ...start,
    homeLineup: start.homeLineup.map((player) =>
      player.userPlayerId === HOME.ST ? { ...player, card: "red" } : player,
    ),
  };
  assert.equal(apply(sentOff, "home", HOME.ST, { shooting: "more" }), sentOff);
  // The away side is commanded the same way.
  const away = apply(start, "away", AWAY.LST, { shooting: "more" });
  assert.deepEqual(playerOf(away.awayLineup, AWAY.LST).instructions, { shooting: "more" });
  assert.equal(away.homeLineup, start.homeLineup);
});

test("PI9 / MM1: a man order in a match is resolved against the opponents on the pitch", () => {
  const start = lineupsOf(kickoff());
  const marked = apply(start, "home", HOME.LCB, onPosition("ST"));
  assert.equal(playerOf(marked.homeLineup, HOME.LCB).markTargetId, AWAY.LST);

  // Their left striker was sent off: the order goes to the striker who is left.
  const tenMen = {
    ...start,
    awayLineup: start.awayLineup.map((player) =>
      player.userPlayerId === AWAY.LST ? { ...player, card: "red" } : player,
    ),
  };
  assert.equal(playerOf(apply(tenMen, "home", HOME.LCB, onPosition("ST")).homeLineup, HOME.LCB).markTargetId, AWAY.RST);
  // By player, on a player the client knows by his userPlayerId.
  const byId = apply(start, "home", HOME.CM, man({ by: "player", playerId: AWAY.RCM }));
  assert.equal(playerOf(byId.homeLineup, HOME.CM).markTargetId, AWAY.RCM);
  // Nobody to mark: the order is there, without a target.
  const none = apply(start, "home", HOME.CM, man({ by: "player", playerId: 777777 }));
  assert.equal(playerOf(none.homeLineup, HOME.CM).markTargetId, null);
  assert.deepEqual(playerOf(none.homeLineup, HOME.CM).instructions.markTarget, { by: "player", playerId: 777777 });
  // A man order swapped for another instruction: the target goes with it.
  const swapped = apply(marked, "home", HOME.LCB, { tackling: "hard" });
  assert.equal("markTargetId" in playerOf(swapped.homeLineup, HOME.LCB), false);
});

test("PI9 / MM2: team-mates keep their targets, and they count toward the limits", () => {
  let lineups = lineupsOf(
    kickoff({ homeInstructions: { [HOME.LCB]: man({ by: "star" }), [HOME.RCB]: man({ by: "star" }) } }),
  );
  const star = playerOf(lineups.homeLineup, HOME.LCB).markTargetId;
  assert.equal(playerOf(lineups.homeLineup, HOME.RCB).markTargetId, star);

  // A third marker on the star gets nobody; the two who have him keep him.
  const third = apply(lineups, "home", HOME.CM, man({ by: "player", playerId: star }));
  assert.equal(playerOf(third.homeLineup, HOME.CM).markTargetId, null);
  assert.equal(playerOf(third.homeLineup, HOME.LCB), playerOf(lineups.homeLineup, HOME.LCB));
  assert.equal(playerOf(third.homeLineup, HOME.RCB), playerOf(lineups.homeLineup, HOME.RCB));

  // One of the two changes his own order: he is not counted against himself.
  const moved = apply(lineups, "home", HOME.RCB, man({ by: "player", playerId: star }));
  assert.equal(playerOf(moved.homeLineup, HOME.RCB).markTargetId, star);

  // Four team-mates with a target: a fifth order has none.
  lineups = lineupsOf(
    kickoff({
      homeInstructions: {
        [HOME.LB]: onPosition("LM"),
        [HOME.LCB]: onPosition("ST"),
        [HOME.RCB]: onPosition("ST"),
        [HOME.RB]: onPosition("RM"),
      },
    }),
  );
  const fifth = apply(lineups, "home", HOME.CM, onPosition("CM"));
  assert.equal(playerOf(fifth.homeLineup, HOME.CM).markTargetId, null);
});

test("IA: what a coach reads back from a lineup", () => {
  const built = kickoff({
    homeInstructions: {
      [HOME.ST]: { shooting: "more" },
      [HOME.LCB]: onPosition("ST"),
      [HOME.CM]: man({ by: "player", playerId: 777777 }),
    },
  });
  assert.deepEqual(mi.readLineupInstructions(built.homeLineup), {
    [HOME.LCB]: { marking: "man", markTarget: { by: "position", position: "ST" }, markTargetId: AWAY.LST },
    [HOME.CM]: { marking: "man", markTarget: { by: "player", playerId: 777777 }, markTargetId: null },
    [HOME.ST]: { shooting: "more" },
  });
  assert.deepEqual(mi.readLineupInstructions(built.awayLineup), {});
  assert.deepEqual(mi.readLineupInstructions(null), {});
  assert.deepEqual(mi.readLineupInstructions(undefined), {});
});

// ─── Replay (PI1, PI9) ───────────────────────────────────────────────────────

const REPLAY_FRAMES = 200;
const COMMAND_FRAME = 120;
const replayOf = (options = {}) => {
  const { home, away, simulationSeed } = matchup();
  return createSimReplay({
    home: options.homeInstructions ? { ...home, playerInstructions: options.homeInstructions } : home,
    away,
    simulationSeed,
    commands: options.commands ?? [],
  });
};
const play = (replay, maxFrames = REPLAY_FRAMES) => replayMatch(replay, { maxFrames });
const firstDifference = (left, right) => {
  for (let index = 0; index < Math.max(left.length, right.length); index += 1) {
    if (left[index] !== right[index]) return index;
  }
  return -1;
};
const REFERENCE = play(replayOf());

test("PI1: a match without instructions hashes the same as before, frame by frame", () => {
  assert.equal(REFERENCE.frameHashes.length, REPLAY_FRAMES);
  for (const homeInstructions of [{}, { 999: { shooting: "more" } }, { [HOME.LCB]: { crossing: "more" } }]) {
    const { home, away, simulationSeed } = matchup();
    const replay = createSimReplay({ home: { ...home, playerInstructions: homeInstructions }, away, simulationSeed });
    assert.deepEqual(play(replay).frameHashes, REFERENCE.frameHashes, JSON.stringify(homeInstructions));
  }
});

test("PI9: an instructions command changes only the frames from the one it is stamped for, and replays", () => {
  const command = {
    type: "instructions",
    frameId: COMMAND_FRAME,
    side: "home",
    payload: { userPlayerId: HOME.ST, instructions: { shooting: "more", dribbling: "more" } },
  };
  const commanded = play(replayOf({ commands: [command] }));
  assert.deepEqual(
    commanded.frameHashes.slice(0, COMMAND_FRAME),
    REFERENCE.frameHashes.slice(0, COMMAND_FRAME),
    "frames before the command must not change",
  );
  assert.equal(firstDifference(commanded.frameHashes, REFERENCE.frameHashes), COMMAND_FRAME);
  // The same replay again is the same match.
  assert.deepEqual(play(replayOf({ commands: [command] })).frameHashes, commanded.frameHashes);

  // From that frame on his profile carries the tendencies; before it, and for everyone else, nothing changed.
  const profileAt = (result, frame, id) => playerOf(result.timeline[frame].homePlayers, id).aiProfile;
  const before = profileAt(REFERENCE, COMMAND_FRAME, HOME.ST);
  assert.deepStrictEqual(profileAt(commanded, COMMAND_FRAME - 1, HOME.ST), before);
  for (const frame of [COMMAND_FRAME, COMMAND_FRAME + 1, REPLAY_FRAMES - 1]) {
    assert.deepStrictEqual(
      profileAt(commanded, frame, HOME.ST),
      mi.applyInstructionTendencies(before, { shooting: "more", dribbling: "more" }),
      `frame ${frame}`,
    );
    assert.deepStrictEqual(profileAt(commanded, frame, HOME.LW), profileAt(REFERENCE, frame, HOME.LW));
  }
});

test("PI8: instructions from kick-off shape the whole match, and it replays", () => {
  const homeInstructions = { [HOME.ST]: { shooting: "more" }, [HOME.LCB]: onPosition("ST") };
  const first = play(replayOf({ homeInstructions }));
  assert.equal(firstDifference(first.frameHashes, REFERENCE.frameHashes), 0);
  assert.deepEqual(play(replayOf({ homeInstructions })).frameHashes, first.frameHashes);
  const profile = playerOf(first.timeline[REPLAY_FRAMES - 1].homePlayers, HOME.ST).aiProfile;
  assert.match(profile.code, /\+instructions$/);
});

// The engine builds every frame's players from a fixed list of fields
// (match-projection.util.ts); the three instruction fields are in it.
test("IA: the engine carries instructions, aiProfileBase and markTargetId through a whole match", () => {
  const homeInstructions = {
    [HOME.LCB]: { ...onPosition("ST"), shooting: "more" },
    [HOME.ST]: { defensiveSupport: "stay_forward" },
    // A man order without a target keeps its null.
    [HOME.CM]: man({ by: "player", playerId: 777777 }),
  };
  const awayInstructions = { [AWAY.RM]: { width: "cut_inside" } };
  const built = kickoff({ homeInstructions, awayInstructions });
  const carried = (player) => ({
    instructions: player.instructions,
    aiProfileBase: player.aiProfileBase,
    ...("markTargetId" in player ? { markTargetId: player.markTargetId } : {}),
  });
  const instructed = new Map(
    [...built.homeLineup, ...built.awayLineup]
      .filter(hasAnyInstructionField)
      .map((player) => [player.userPlayerId, clone(carried(player))]),
  );
  assert.deepEqual([...instructed.keys()].sort(), [HOME.LCB, HOME.CM, HOME.ST, AWAY.RM].sort());
  assert.equal(instructed.get(HOME.CM).markTargetId, null);

  // Kick-offs, restarts, half time and full time included.
  const result = replayMatch(
    createSimReplay({
      home: { ...built.home, playerInstructions: homeInstructions },
      away: { ...built.away, playerInstructions: awayInstructions },
      simulationSeed: built.simulationSeed,
    }),
  );
  assert.equal(result.finished, true);
  let checked = 0;
  result.timeline.forEach((snapshot, frameId) => {
    for (const player of [...snapshot.homePlayers, ...snapshot.awayPlayers]) {
      const expected = instructed.get(player.userPlayerId);
      if (!expected) {
        assert.equal(hasAnyInstructionField(player), false, `frame ${frameId}, player ${player.userPlayerId}`);
        continue;
      }
      assert.deepEqual(clone(carried(player)), expected, `frame ${frameId}, player ${player.userPlayerId}`);
      assert.equal("markTargetId" in player, "markTargetId" in expected);
      checked += 1;
    }
  });
  assert.ok(checked >= result.timeline.length * 3, "the instructed players are in the frames");
});

test("IA: nothing sent to a client carries a coach's orders on a player", () => {
  const built = kickoff({
    homeInstructions: { [HOME.LCB]: { ...onPosition("ST"), shooting: "more" } },
    awayInstructions: { [AWAY.RM]: { width: "cut_inside" } },
  });
  const noOrders = (players) => assert.deepEqual(players.filter(hasAnyInstructionField), []);

  // A lineup and a frame as clients get them.
  const sent = playerOf(toClientMatchLineup(built.homeLineup), HOME.LCB);
  assert.equal("aiProfile" in sent, false);
  noOrders(toClientMatchLineup(built.homeLineup));
  const frame = generateNextMatchTick({
    previousTicks: [],
    homeLineup: built.homeLineup,
    awayLineup: built.awayLineup,
    homeTeamId: built.home.id,
    simulationSeed: built.simulationSeed,
  }).snapshot;
  assert.equal(hasAnyInstructionField(playerOf(frame.homePlayers, HOME.LCB)), true, "the engine keeps them");
  const sentFrame = toClientMatchSnapshot(frame);
  noOrders([...sentFrame.homePlayers, ...sentFrame.awayPlayers]);
  assert.equal(hasAnyInstructionField(playerOf(frame.homePlayers, HOME.LCB)), true, "the engine's frame is untouched");

  // A response that sends its lineups whole: only the orders come off.
  const payload = { matchId: "42", homeLineup: [...built.homeLineup], awayLineup: [...built.awayLineup] };
  const stripped = withoutCoachOrders(payload);
  assert.equal(stripped, payload);
  noOrders([...stripped.homeLineup, ...stripped.awayLineup]);
  const { instructions: _i, aiProfileBase: _b, markTargetId: _t, ...rest } = playerOf(built.homeLineup, HOME.LCB);
  assert.deepStrictEqual(playerOf(stripped.homeLineup, HOME.LCB), rest, "everything else is still there");
  assert.equal(playerOf(stripped.homeLineup, HOME.ST), playerOf(built.homeLineup, HOME.ST), "a player without orders is not copied");
  assert.equal(hasAnyInstructionField(playerOf(built.homeLineup, HOME.LCB)), true, "the source lineup is untouched");
  assert.deepEqual(withoutCoachOrders({ homeLineup: null, awayLineup: undefined }), { homeLineup: null, awayLineup: undefined });
  assert.equal(withoutCoachOrders(null), null);
});

test("IA: the campaign start and reset responses send their lineups without the orders", async () => {
  const built = kickoff({ homeInstructions: { [HOME.LCB]: { ...onPosition("ST"), shooting: "more" } } });
  const answer = () => ({ matchId: "42", homeLineup: [...built.homeLineup], awayLineup: [...built.awayLineup] });
  const controller = new MatchController({
    startCampaignMatch: async () => answer(),
    resetMatch: async () => ({ id: 42, ...answer() }),
  });
  for (const response of [await controller.start({ id: 1 }, 7), await controller.resetMatch(42)]) {
    assert.equal(response.homeLineup.length, 11);
    assert.deepEqual([...response.homeLineup, ...response.awayLineup].filter(hasAnyInstructionField), []);
    assert.ok(playerOf(response.homeLineup, HOME.LCB).aiProfile, "the rest of the player is still sent");
  }
});

// ─── MatchService ────────────────────────────────────────────────────────────

const MATCH_ID = 42;
const HOME_COACH = { id: 1 };
const AWAY_COACH = { id: 2 };
const RUNTIME_KEY = `match:${MATCH_ID}:runtime`;

function createInMemoryRedis() {
  const store = new Map();
  // Same JSON round trip as the real RedisService.
  return {
    getJson: async (key) => (store.has(key) ? JSON.parse(store.get(key)) : null),
    setJson: async (key, value) => store.set(key, JSON.stringify(value)),
    del: async (key) => store.delete(key),
  };
}

/**
 * MatchService over the fixture matchup. The kick-off lineups are built by the
 * service itself from two team rows (only the squad query is stubbed), so the
 * way a team's stored instructions reach the lineup is part of what is tested.
 */
function createHarness({ homeInstructions = null, awayInstructions = null } = {}) {
  const { home, away } = matchup();
  const toTeamRow = (team, userId, playerInstructions) => {
    const { players: _players, name, ...columns } = team;
    return { ...columns, userId, teamName: name, playerInstructions };
  };
  const homeTeam = toTeamRow(home, HOME_COACH.id, homeInstructions);
  const awayTeam = toTeamRow(away, AWAY_COACH.id, awayInstructions);
  const match = {
    id: MATCH_ID,
    homeTeamId: home.id,
    awayTeamId: away.id,
    status: EMatchStatus.IN_PROGRESS,
    currentMinute: 0,
    clockSeconds: 0,
    homeScore: 0,
    awayScore: 0,
    homeLineup: [],
    awayLineup: [],
    timeline: [],
    latestSnapshot: null,
    replayLog: null,
  };
  const teamWrites = [];
  const repository = {
    findMatchById: async () => ({ ...match, homeTeam, awayTeam }),
    findTeamById: async (id) => (id === home.id ? homeTeam : awayTeam),
    resetMatchProgress: async (_id, lineups) => {
      match.homeLineup = lineups.homeLineup;
      match.awayLineup = lineups.awayLineup;
      match.replayLog = null;
    },
    update: async (_id, payload) => Object.assign(match, payload),
    updateTeamTactics: async (...args) => teamWrites.push(args),
    saveEvents: async () => undefined,
  };
  const redis = createInMemoryRedis();
  const packets = [];
  const service = new MatchService(repository, { emitToRoom: (packet) => packets.push(packet) }, redis, {});
  service.buildRosterForTeam = async (team) => (team.id === home.id ? home.players : away.players);
  // Player EXP (logic.md 5.8) has its own tests and needs repository calls this fake lacks.
  service.awardPlayerExp = async () => [];
  return { service, redis, match, packets, teamWrites, home, away, homeTeam, awayTeam };
}

const order = (userPlayerId, instructions) => ({ type: "instructions", payload: { userPlayerId, instructions } });
const tick = (service) => service.getNextTick(MATCH_ID, { emitSocket: false });

/** The command is refused: HTTP status, reason code and the reason sent to the coach. */
async function refusedCommand(promise, { status = 400, reason = "invalid_payload", message }) {
  await assert.rejects(promise, (error) => {
    assert.ok(error instanceof MatchCommandRejectedException, String(error));
    assert.equal(error.getStatus(), status);
    assert.equal(error.rejection.reason, reason);
    if (message !== undefined) assert.equal(error.rejection.message, message);
    return true;
  });
}

test("PI8: the service takes a team's stored instructions into the kick-off lineups", async () => {
  const homeInstructions = {
    [HOME.ST]: { shooting: "more" },
    [HOME.LCB]: onPosition("ST"),
    // Not owned any more / broken: read tolerantly, never an error.
    999: { shooting: "more" },
    [HOME.RW]: { shooting: "loads" },
  };
  const { service, match, home, away } = createHarness({ homeInstructions });
  await service.resetMatch(MATCH_ID);
  const expected = prepareMatchKickoffLineups({ ...home, playerInstructions: homeInstructions }, away);
  assert.deepStrictEqual(clone(match.homeLineup), clone(expected.homeLineup));
  assert.deepStrictEqual(clone(match.awayLineup), clone(expected.awayLineup));
  assert.deepEqual(playerOf(match.homeLineup, HOME.ST).instructions, { shooting: "more" });
  assert.equal(playerOf(match.homeLineup, HOME.LCB).markTargetId, AWAY.LST);

  // A team without instructions (NULL, or a JSON text some drivers hand back) is built as before.
  for (const stored of [null, undefined, {}, "{}", "not json"]) {
    const plain = createHarness({ homeInstructions: stored });
    await plain.service.resetMatch(MATCH_ID);
    assert.equal(JSON.stringify(plain.match.homeLineup), JSON.stringify(BASE.homeLineup), String(stored));
    assert.equal(JSON.stringify(plain.match.awayLineup), JSON.stringify(BASE.awayLineup), String(stored));
  }
});

test("IA GET /matches/:id: a coach reads the instructions of his own side, with the resolved targets", async () => {
  const homeInstructions = {
    [HOME.ST]: { shooting: "more" },
    [HOME.LCB]: onPosition("ST"),
    [HOME.CM]: man({ by: "player", playerId: 777777 }),
  };
  const awayInstructions = { [AWAY.LST]: { runType: "in_behind" } };
  const { service, homeTeam, awayTeam } = createHarness({ homeInstructions, awayInstructions });
  await service.resetMatch(MATCH_ID);

  const expectedHome = {
    [HOME.LCB]: { marking: "man", markTarget: { by: "position", position: "ST" }, markTargetId: AWAY.LST },
    [HOME.CM]: { marking: "man", markTarget: { by: "player", playerId: 777777 }, markTargetId: null },
    [HOME.ST]: { shooting: "more" },
  };
  const forHome = await service.getById(MATCH_ID, HOME_COACH);
  assert.deepEqual(forHome.instructions, expectedHome);
  const forAway = await service.getById(MATCH_ID, AWAY_COACH);
  assert.deepEqual(forAway.instructions, { [AWAY.LST]: { runType: "in_behind" } });
  // Somebody else, or nobody: no instructions.
  assert.deepEqual((await service.getById(MATCH_ID, { id: 99 })).instructions, {});
  assert.deepEqual((await service.getById(MATCH_ID)).instructions, {});

  // The team rows in the answer: his own stored instructions, never the other team's.
  assert.deepEqual(forHome.homeTeam.playerInstructions, homeInstructions);
  assert.equal(forHome.awayTeam.playerInstructions, undefined);
  assert.equal(forAway.homeTeam.playerInstructions, undefined);
  assert.deepEqual(forAway.awayTeam.playerInstructions, awayInstructions);
  assert.equal((await service.getById(MATCH_ID)).homeTeam.playerInstructions, undefined);
  assert.equal(forAway.homeTeam.teamName, homeTeam.teamName, "the rest of the team row is still there");
  // The rows the repository holds are not changed by hiding.
  assert.deepEqual(homeTeam.playerInstructions, homeInstructions);
  assert.deepEqual(awayTeam.playerInstructions, awayInstructions);

  // No player in the answer carries the orders, and the replay log (both coaches' commands) stays on the server.
  const noOrders = (answer) =>
    assert.deepEqual([...answer.homeLineup, ...answer.awayLineup].filter(hasAnyInstructionField), []);
  noOrders(forHome);
  noOrders(forAway);
  assert.equal(forHome.homeLineup.length, 11);
  assert.equal(forHome.replayLog, undefined);

  // The same answer once the match runs: the engine carries the fields from frame to frame.
  await tick(service);
  await tick(service);
  const running = await service.getById(MATCH_ID, HOME_COACH);
  assert.deepEqual(running.instructions, expectedHome);
  noOrders(running);
  noOrders({ homeLineup: running.latestSnapshot.homePlayers, awayLineup: running.latestSnapshot.awayPlayers });
  assert.equal(running.replayLog, undefined);
  assert.deepEqual((await service.getById(MATCH_ID, AWAY_COACH)).instructions, {
    [AWAY.LST]: { runType: "in_behind" },
  });
});

test("IA GET /matches/:id: a stored match (no runtime) answers the same way", async () => {
  const homeInstructions = { [HOME.ST]: { shooting: "more" }, [HOME.LCB]: onPosition("ST") };
  const { service, redis, match } = createHarness({ homeInstructions });
  await service.resetMatch(MATCH_ID);
  match.replayLog = { simulationSeed: 1, homeLineup: match.homeLineup, awayLineup: match.awayLineup, commands: [] };
  await redis.del(RUNTIME_KEY);

  const stored = await service.getById(MATCH_ID, HOME_COACH);
  assert.deepEqual(stored.instructions, {
    [HOME.LCB]: { marking: "man", markTarget: { by: "position", position: "ST" }, markTargetId: AWAY.LST },
    [HOME.ST]: { shooting: "more" },
  });
  assert.equal(stored.homeLineup.length, 11);
  assert.deepEqual([...stored.homeLineup, ...stored.awayLineup].filter(hasAnyInstructionField), []);
  assert.ok(playerOf(stored.homeLineup, HOME.ST).aiProfile, "a stored lineup is still sent whole otherwise");
  assert.equal(stored.replayLog, undefined);
  // The row the repository holds keeps the orders: the next kick-off needs them.
  assert.equal(hasAnyInstructionField(playerOf(match.homeLineup, HOME.LCB)), true);
  assert.deepEqual((await service.getById(MATCH_ID, AWAY_COACH)).instructions, {});
});

test("PI9: an accepted command is queued, applied at the next tick and written to the replay log, not to the team", async () => {
  const { service, redis, packets, teamWrites, homeTeam } = createHarness();
  await service.resetMatch(MATCH_ID);
  await tick(service);
  await tick(service);

  const receipt = await service.submitCommand(
    MATCH_ID,
    HOME_COACH,
    order(HOME.LCB, { ...onPosition("st"), tackling: "hard", shooting: "more" }),
  );
  assert.equal(receipt.type, "instructions");
  assert.equal(receipt.side, "home");
  assert.equal(receipt.applyAt, "next_tick");
  assert.equal(receipt.acceptedFrameId, 2);
  assert.equal(typeof receipt.commandId, "string");
  // The payload as it was checked and cleaned (the position code in upper case).
  assert.deepEqual(receipt.payload, {
    userPlayerId: HOME.LCB,
    instructions: {
      marking: "man",
      markTarget: { by: "position", position: "ST" },
      tackling: "hard",
      shooting: "more",
    },
  });
  // Not applied yet: the coach still reads the old state.
  assert.deepEqual((await service.getById(MATCH_ID, HOME_COACH)).instructions, {});

  const next = await service.getNextTick(MATCH_ID, { emitSocket: true });
  assert.deepEqual(
    next.appliedCommands.map(({ type, side, frameId, id }) => ({ type, side, frameId, id })),
    [{ type: "instructions", side: "home", frameId: 2, id: receipt.commandId }],
  );
  assert.equal(next.snapshot.frameId, 2);
  // The frame it is stamped for already plays with his new profile.
  assert.match(playerOf(next.snapshot.homePlayers, HOME.LCB).aiProfile.code, /\+instructions$/);
  assert.deepEqual((await service.getById(MATCH_ID, HOME_COACH)).instructions, {
    [HOME.LCB]: {
      marking: "man",
      markTarget: { by: "position", position: "ST" },
      tackling: "hard",
      shooting: "more",
      markTargetId: AWAY.LST,
    },
  });
  assert.deepEqual((await service.getById(MATCH_ID, AWAY_COACH)).instructions, {});

  const replayLog = await redis.getJson(`match:${MATCH_ID}:replay`);
  assert.deepEqual(
    replayLog.commands.map(({ type, side, frameId, payload }) => ({ type, side, frameId, payload })),
    [{ type: "instructions", side: "home", frameId: 2, payload: receipt.payload }],
  );
  // Only the match changed.
  assert.deepEqual(teamWrites, []);
  assert.equal(homeTeam.playerInstructions, null);
  // The coach is told on his own channel; the room only learns that a command was applied.
  const accepted = packets.find((packet) => packet.event === "match:command:accepted" || packet.data === receipt);
  assert.ok(accepted, "the receipt is sent to the coach");
  const applied = packets.filter((packet) => packet.data?.commandId === receipt.commandId && packet.data !== receipt);
  assert.equal(applied.length, 1);
  assert.equal(applied[0].data.type, "instructions");
  assert.equal("payload" in applied[0].data, false, "the room does not get the instructions");
});

test("PI9: PATCH /matches/:id/instructions is the same command", async () => {
  const { service } = createHarness();
  await service.resetMatch(MATCH_ID);
  const receipt = await service.updateInstructions(MATCH_ID, AWAY_COACH, {
    userPlayerId: AWAY.LST,
    instructions: { runType: "in_behind" },
  });
  assert.equal(receipt.type, "instructions");
  assert.equal(receipt.side, "away");
  assert.deepEqual(receipt.payload, { userPlayerId: AWAY.LST, instructions: { runType: "in_behind" } });
  await tick(service);
  assert.deepEqual((await service.getById(MATCH_ID, AWAY_COACH)).instructions, {
    [AWAY.LST]: { runType: "in_behind" },
  });
  // The body is the payload: a body without the fields is refused like the command.
  await refusedCommand(service.updateInstructions(MATCH_ID, AWAY_COACH, {}), {
    message: MATCH_INSTRUCTION_MESSAGES.missingPlayer,
  });
});

test("PI9: null or {} clears a player in the match", async () => {
  const { service } = createHarness({ homeInstructions: { [HOME.LCB]: { ...onPosition("ST"), tackling: "hard" } } });
  await service.resetMatch(MATCH_ID);
  await tick(service);
  assert.equal(Object.keys((await service.getById(MATCH_ID, HOME_COACH)).instructions).length, 1);
  const receipt = await service.submitCommand(MATCH_ID, HOME_COACH, order(HOME.LCB, {}));
  assert.deepEqual(receipt.payload, { userPlayerId: HOME.LCB, instructions: null });
  await tick(service);
  assert.deepEqual((await service.getById(MATCH_ID, HOME_COACH)).instructions, {});
});

test("PI10: a command that breaks a rule is refused with its reason and nothing is queued", async () => {
  const { service, redis } = createHarness({
    homeInstructions: {
      [HOME.LB]: onPosition("LM"),
      [HOME.LCB]: man({ by: "star" }),
      [HOME.RCB]: man({ by: "star" }),
      [HOME.RB]: onPosition("RM"),
    },
  });
  await service.resetMatch(MATCH_ID);
  await tick(service);
  const M = pi.PLAYER_INSTRUCTION_MESSAGES;
  const send = (payload) => service.submitCommand(MATCH_ID, HOME_COACH, { type: "instructions", payload });

  const cases = [
    // The payload itself.
    [undefined, MATCH_INSTRUCTION_MESSAGES.malformed],
    [[HOME.ST], MATCH_INSTRUCTION_MESSAGES.malformed],
    [{ instructions: { shooting: "more" } }, MATCH_INSTRUCTION_MESSAGES.missingPlayer],
    [{ userPlayerId: "abc", instructions: null }, MATCH_INSTRUCTION_MESSAGES.missingPlayer],
    [{ userPlayerId: HOME.ST }, MATCH_INSTRUCTION_MESSAGES.missingInstructions],
    // One player's instructions (the same checks as on save).
    [{ userPlayerId: HOME.ST, instructions: "more" }, M.notAnObject],
    [{ userPlayerId: HOME.ST, instructions: { roam: "free" } }, 'Nhóm chỉ đạo "roam" không tồn tại.'],
    [{ userPlayerId: HOME.ST, instructions: { marking: "man" } }, M.manNeedsTarget],
    [{ userPlayerId: HOME.ST, instructions: onPosition("GK") }, M.targetGoalkeeper],
    [{ userPlayerId: HOME.CM, instructions: { forwardRuns: "stay_back", boxRuns: "into_box" } }, M.contradictoryRuns],
    // The player must be on the pitch for the coach's own side.
    [{ userPlayerId: 999, instructions: { shooting: "more" } }, MATCH_INSTRUCTION_MESSAGES.notOnPitch],
    [{ userPlayerId: AWAY.LST, instructions: { shooting: "more" } }, MATCH_INSTRUCTION_MESSAGES.notOnPitch],
    // The team limits, against the orders the side has now.
    [
      { userPlayerId: HOME.CM, instructions: onPosition("CM") },
      "Mỗi đội chỉ được tối đa 4 lệnh kèm 1 đối 1 (đang có 5): khối phòng ngự cần đủ người giữ hàng.",
    ],
  ];
  for (const [payload, message] of cases) {
    await refusedCommand(send(payload), { message });
    assert.match(message, /[À-ỹ]/, message);
  }
  assert.deepEqual((await redis.getJson(RUNTIME_KEY)).commandQueue.pending, []);

  // A marker changing his own order is not counted twice, and two markers on the star stay two.
  const receipt = await send({ userPlayerId: HOME.LCB, instructions: onPosition("ST") });
  assert.equal(receipt.type, "instructions");
  assert.equal((await redis.getJson(RUNTIME_KEY)).commandQueue.pending.length, 1);
});

test("PI10: a third marker on one target is refused in a match too", async () => {
  const { service } = createHarness({
    homeInstructions: { [HOME.LCB]: man({ by: "star" }), [HOME.RCB]: man({ by: "star" }) },
  });
  await service.resetMatch(MATCH_ID);
  await refusedCommand(service.submitCommand(MATCH_ID, HOME_COACH, order(HOME.CM, man({ by: "star" }))), {
    message: 'Tối đa 2 cầu thủ cùng kèm một mục tiêu. Đang có 3 lệnh kèm "Ngôi sao của họ".',
  });
  // The limits are the side's own: the opponents' orders do not count.
  const receipt = await service.submitCommand(MATCH_ID, AWAY_COACH, order(AWAY.LCB, man({ by: "star" })));
  assert.equal(receipt.side, "away");
});

test("PI9: a sent-off player takes no command", async () => {
  const { service, redis } = createHarness();
  await service.resetMatch(MATCH_ID);
  const runtime = await redis.getJson(RUNTIME_KEY);
  runtime.homeLineup = runtime.homeLineup.map((player) =>
    player.userPlayerId === HOME.ST ? { ...player, card: "red" } : player,
  );
  await redis.setJson(RUNTIME_KEY, runtime);
  await refusedCommand(service.submitCommand(MATCH_ID, HOME_COACH, order(HOME.ST, { shooting: "more" })), {
    message: MATCH_INSTRUCTION_MESSAGES.notOnPitch,
  });
});

test("PI9: one instructions command per side every 5 ticks; other commands are not held back", async () => {
  const { service } = createHarness();
  await service.resetMatch(MATCH_ID);
  await service.submitCommand(MATCH_ID, HOME_COACH, order(HOME.ST, { shooting: "more" }));
  await refusedCommand(service.submitCommand(MATCH_ID, HOME_COACH, order(HOME.LW, { dribbling: "more" })), {
    status: 429,
    reason: "rate_limited",
  });
  // The other coach, and a tactics command of the same coach, are accepted in the same frame.
  await service.submitCommand(MATCH_ID, AWAY_COACH, order(AWAY.LST, { shooting: "more" }));
  await service.updateTactics(MATCH_ID, HOME_COACH, { mentality: "attacking" });
  for (let frame = 0; frame < 5; frame += 1) await tick(service);
  const receipt = await service.submitCommand(MATCH_ID, HOME_COACH, order(HOME.LW, { dribbling: "more" }));
  assert.equal(receipt.acceptedFrameId, 5);
});

test("PI9: who may command", async () => {
  const { service, match } = createHarness();
  await service.resetMatch(MATCH_ID);
  await refusedCommand(service.submitCommand(MATCH_ID, { id: 99 }, order(HOME.ST, { shooting: "more" })), {
    reason: "not_your_match",
  });
  await refusedCommand(service.submitCommand(MATCH_ID, HOME_COACH, { type: "instruction", payload: {} }), {
    reason: "unsupported_type",
  });
  // A tactics command is checked as before.
  await refusedCommand(service.submitCommand(MATCH_ID, HOME_COACH, { type: "tactics", payload: null }), {
    message: "Invalid tactics command payload",
  });
  match.status = EMatchStatus.FINISHED;
  await refusedCommand(service.submitCommand(MATCH_ID, HOME_COACH, order(HOME.ST, { shooting: "more" })), {
    reason: "not_in_progress",
  });
});

test("PI9: an order deep into a match is recomputed from the profile he had before any instruction", async () => {
  const homeInstructions = {
    [HOME.ST]: { shooting: "more" },
    [HOME.LCB]: { ...onPosition("ST"), tackling: "hard" },
  };
  const { service } = createHarness({ homeInstructions });
  await service.resetMatch(MATCH_ID);
  const base = playerOf(BASE.homeLineup, HOME.ST).aiProfile;
  const striker = async () => playerOf((await tick(service)).snapshot.homePlayers, HOME.ST);
  for (let index = 0; index < 12; index += 1) await tick(service);
  const before = await striker();
  assert.equal(before.aiProfile.tendencies.shootBias, base.tendencies.shootBias * 1.25);
  assert.deepStrictEqual(clone(before.aiProfileBase), clone(base), "the base is still with him after 13 frames");

  // × 0.75 of the base, not of the × 1.25 he has been playing with.
  assert.equal((await service.submitCommand(MATCH_ID, HOME_COACH, order(HOME.ST, { shooting: "less" }))).type, "instructions");
  const changed = await striker();
  assert.equal(changed.aiProfile.tendencies.shootBias, base.tendencies.shootBias * 0.75);
  assert.deepEqual(changed.instructions, { shooting: "less" });
  assert.deepStrictEqual(clone(changed.aiProfileBase), clone(base));

  // Cleared later on: the player he was before any instruction, with none of the three fields.
  for (let index = 0; index < 5; index += 1) await tick(service);
  await service.submitCommand(MATCH_ID, HOME_COACH, order(HOME.ST, null));
  const cleared = await striker();
  assert.equal(hasAnyInstructionField(cleared), false);
  assert.deepStrictEqual(clone(cleared.aiProfile), clone(base));
  assert.deepEqual(Object.keys((await service.getById(MATCH_ID, HOME_COACH)).instructions), [String(HOME.LCB)]);

  // A man order given during the match: resolved, counted against the team-mates' targets, and kept.
  for (let index = 0; index < 5; index += 1) await tick(service);
  await service.submitCommand(MATCH_ID, HOME_COACH, order(HOME.CM, man({ by: "player", playerId: AWAY.LST })));
  for (let index = 0; index < 3; index += 1) await tick(service);
  const view = (await service.getById(MATCH_ID, HOME_COACH)).instructions;
  assert.equal(view[HOME.LCB].markTargetId, AWAY.LST);
  assert.equal(view[HOME.CM].markTargetId, AWAY.LST, "the second marker of the same striker");
});

test("PI9: a live match with instructions and two commands replays exactly from its log", async () => {
  const { service, match, teamWrites } = createHarness({
    homeInstructions: { [HOME.ST]: { defensiveSupport: "stay_forward" }, [HOME.LCB]: onPosition("ST") },
    awayInstructions: { [AWAY.RM]: { width: "cut_inside", shooting: "more" } },
  });
  await service.resetMatch(MATCH_ID);

  const liveHashes = [];
  let finished = false;
  for (let frame = 0; frame < 4_000 && !finished; frame += 1) {
    if (frame === COMMAND_FRAME) {
      await service.submitCommand(MATCH_ID, HOME_COACH, order(HOME.LW, { width: "cut_inside", shooting: "more" }));
    }
    if (frame === COMMAND_FRAME + 60) {
      await service.updateInstructions(MATCH_ID, AWAY_COACH, {
        userPlayerId: AWAY.LCB,
        instructions: man({ by: "player", playerId: HOME.ST }),
      });
    }
    const result = await tick(service);
    liveHashes.push(hashMatchSnapshot(result.snapshot));
    finished = result.snapshot.highlight.event === EMatchEvent.MATCH_END;
  }
  assert.equal(finished, true);
  assert.ok(liveHashes.length > 300);

  const replayLog = match.replayLog;
  assert.ok(replayLog, "the finished match persists its replay log");
  assert.deepEqual(
    replayLog.commands.map(({ type, frameId, side }) => ({ type, frameId, side })),
    [
      { type: "instructions", frameId: COMMAND_FRAME, side: "home" },
      { type: "instructions", frameId: COMMAND_FRAME + 60, side: "away" },
    ],
  );
  // The log starts from the kick-off lineups, with what the instructed players carry.
  assert.deepEqual(playerOf(replayLog.homeLineup, HOME.ST).instructions, { defensiveSupport: "stay_forward" });
  assert.equal(playerOf(replayLog.homeLineup, HOME.LCB).markTargetId, AWAY.LST);
  const replayed = replayMatch(replayLog, { keepTimeline: false });
  assert.deepEqual(replayed.frameHashes, liveHashes);
  assert.deepEqual(teamWrites, [], "in-match instructions never reach the team");
});
