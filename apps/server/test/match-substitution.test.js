/**
 * logic.md 7.9: substitutions in the engine (plan.md 44.1–44.6).
 *
 * - the bench: picked from a squad, generated for an opponent, built for a sim
 *   team (GD), and a match without one (TN1);
 * - when a substitution may be made: getSubstitutionStoppage against the
 *   engine's own next frame, over whole matches (TN3);
 * - the coach's order: who may go off and come on (RV), the five substitutions
 *   and three stoppages (TN2, TN4–TN6), replacing and cancelling (TN7);
 * - what the player coming on is (KH) and what the one going off leaves (NR);
 * - the sent-off goalkeeper (RV7), the AI coach (HM), the replay (TN10).
 *
 * No database. The case numbers are those of the TC table of logic.md 7.9.
 * Run: node --test test/match-substitution.test.js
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
const sub = src("modules/match/match-substitution.util.ts");
const coachAi = src("modules/match/match-substitution-ai.util.ts");
const commands = src("modules/match/match-commands.util.ts");
const { EMatchEvent } = src("modules/match/enums");
const { toMatchRole } = src("modules/match/match-roles.util.ts");
const { prepareMatchKickoffLineups, generateNextMatchTick } = src("modules/match/match-simulation.util.ts");
const { replayMatch, hashMatchSnapshot } = src("modules/match/simulation-lab/sim-runner.ts");
const { createSimTeam, createSimBench } = src("modules/match/simulation-lab/sim-roster.ts");
const { generateTeamRoster, generateTeamBench } = src("modules/campain/generated-team.util.ts");
const { toClientMatchSnapshot, withoutCoachOrders } = src("modules/match/match-client-snapshot.util.ts");
const { computeMatchExp } = src("modules/player/player-progress.util.ts");
const { buildMatchAppearance } = src("modules/team/match-appearance.util.ts");
const { RESTART_BALANCE } = src("modules/match/match-restart.util.ts");
const { createMatch, play, pickFromBench } = require("./helpers/substitution-match.js")(src);

const clone = (value) => JSON.parse(JSON.stringify(value));
const ids = (players) => players.map((player) => player.userPlayerId);
const BALANCE = sub.SUBSTITUTION_BALANCE;
/** The frames the engine sets a dead ball up in, by the stoppage that announces them (TN3). */
const SET_UP_EVENTS = {
  out_of_play: [EMatchEvent.THROW_IN, EMatchEvent.CORNER_KICK, EMatchEvent.GOAL_KICK],
  free_kick: [EMatchEvent.FREE_KICK],
  half_time: [EMatchEvent.SECOND_HALF_START],
  // The ball is brought back to the centre spot; the frame after it is the kick-off itself.
  goal: [EMatchEvent.GOAL_RESET],
};
const SET_UP_EVENT_LIST = Object.values(SET_UP_EVENTS).flat();

/** Does the frame `snapshot`, which follows `previous`, start in the stoppage the rule announced? */
function isStoppageFrame(stoppage, snapshot, previous) {
  const event = snapshot.highlight.event;
  if (SET_UP_EVENTS[stoppage.kind].includes(event)) return true;
  return stoppage.kind === "goal" && previous.highlight.event === EMatchEvent.GOAL_RESET;
}

/** The players of a lineup in a match role (GK, CB, FB, DM, CM, AM, W, ST), whatever their slot. */
const inRole = (lineup, role) => lineup.filter((player) => toMatchRole(player.role) === role);

/** An order of a coach: the first player in the match role `role` off, the best-fitting bench player on. */
function orderFor(lineups, role, side = "home") {
  const own = side === "home" ? lineups.homeLineup : lineups.awayLineup;
  const off = inRole(own, role).find((player) => player.card !== "red");
  const on = off && pickFromBench(lineups.substitutions[side], off);
  return off && on
    ? { side, payload: { offUserPlayerId: off.userPlayerId, onUserPlayerId: on.userPlayerId } }
    : null;
}

// ---------------------------------------------------------------------------
// GD: the bench
// ---------------------------------------------------------------------------

test("TN1 / TC30: teams without a bench play a match that has no substitution state", () => {
  const { replay } = createMatch(0, { bench: false });
  assert.equal("substitutions" in replay, false);
  let withField = 0;
  const { finished } = play(replay, {
    stopAfterFrame: 40,
    onFrame: (snapshot) => {
      if ("substitutions" in snapshot) withField += 1;
    },
  });
  assert.equal(finished, false);
  assert.equal(withField, 0);
  // Nobody can be substituted in it.
  const refusal = commands.checkSubstitutionCommand({
    queue: null,
    lineups: { homeLineup: replay.homeLineup, awayLineup: replay.awayLineup },
    latestSnapshot: null,
    side: "home",
    payload: { offUserPlayerId: replay.homeLineup[3].userPlayerId, onUserPlayerId: 999 },
  });
  assert.equal(refusal.reason, "no_bench");
});

test("GD5: a sim bench has seven players and leaves the XI of the seed untouched", () => {
  const options = { teamId: 1, firstPlayerId: 100, seed: 77, level: 76 };
  const plain = createSimTeam(options);
  const benched = createSimTeam({ ...options, bench: true });
  assert.deepEqual(benched.players, plain.players);
  assert.equal(plain.bench, undefined);
  assert.equal(benched.bench.length, BALANCE.benchSize);
  assert.deepEqual(benched.bench, createSimBench(options));
  assert.equal(benched.bench.filter(sub.isKeeperCard).length, 1);
  assert.deepEqual(
    ids(benched.bench),
    [120, 121, 122, 123, 124, 125, 126],
    "ids 20–26 of the team's block",
  );
  const xiIds = new Set(ids(plain.players));
  assert.ok(benched.bench.every((player) => !xiIds.has(player.userPlayerId)));
  assert.ok(benched.bench.every((player) => player.skills.length === 0));
});

test("GD4: a generated opponent's bench comes from its seed and does not change its XI", () => {
  const spec = { strength: 74, countrySlug: null, formation: null, stars: [] };
  const input = { generatedTeamId: 12, teamId: 900, seed: 4242, spec };
  const roster = generateTeamRoster({ ...input, formation: 2 });
  const bench = generateTeamBench(input);
  assert.deepEqual(generateTeamRoster({ ...input, formation: 2 }), roster);
  assert.deepEqual(generateTeamBench(input), bench, "the same seed gives the same bench");
  assert.equal(bench.length, 7);
  assert.equal(bench.filter(sub.isKeeperCard).length, 1);
  const first = 800_000_000 + 12 * 100;
  assert.deepEqual(ids(bench), [20, 21, 22, 23, 24, 25, 26].map((offset) => first + offset));
  const names = new Set(roster.map((player) => player.name));
  assert.ok(bench.every((player) => !names.has(player.name)), "no name shared with a starter");
  assert.equal(new Set(bench.map((player) => player.name)).size, 7);
  const average = (players) =>
    players.reduce((sum, player) => sum + sub.getRosterOvr(player), 0) / players.length;
  assert.ok(average(bench) < average(roster), "the bench is a little weaker than the XI");
});

test("GD3 / TC31: the bench of a squad: keeper first, one per line, then the best; one version per footballer", () => {
  const { home, away } = createMatch(0, { bench: false });
  // A squad player with the stats of his position at `level` (a sim bench player of that role).
  const extra = (index, role, level, more = {}) => {
    const player = createSimBench({
      teamId: 1,
      firstPlayerId: 0,
      seed: 900 + index,
      level: level + BALANCE.benchStrengthDrop,
    }).find((item) => item.positions[0].position === role);
    return { ...player, userPlayerId: 300 + index, playerId: 300 + index, name: `${role}-${300 + index}`, ...more };
  };
  const starterIdentity = "starter-twin";
  home.players[9] = { ...home.players[9], identityKey: starterIdentity };
  const squad = [
    extra(0, "GK", 70),
    extra(1, "GK", 60),
    extra(2, "CB", 78),
    extra(3, "CM", 77),
    extra(4, "ST", 72),
    extra(5, "ST", 79, { identityKey: "twin" }),
    extra(6, "ST", 60, { identityKey: "twin" }),
    extra(7, "LW", 82, { identityKey: starterIdentity }),
    extra(8, "CM", 70),
    extra(9, "CB", 68),
    extra(10, "RB", 62),
    extra(11, "CM", 50),
  ];
  const team = {
    ...home,
    players: [...home.players, ...squad],
    playerInstructions: { 303: { pressing: "press_more" }, [home.players[4].userPlayerId]: { pressing: "hold_shape" } },
  };
  const lineups = prepareMatchKickoffLineups(team, away);
  assert.deepEqual(ids(lineups.homeLineup).sort(), ids(home.players).sort(), "the saved XI starts");

  const bench = sub.selectMatchBench(team, lineups.homeLineup);
  assert.equal(bench.length, 7);
  assert.equal(bench[0].userPlayerId, 300, "the better keeper");
  assert.deepEqual(ids(bench.slice(1, 4)), [302, 303, 305], "then the best of each line: back, midfield, attack");
  assert.deepEqual(ids(bench.slice(4)).sort(), [304, 308, 309], "then the best of the rest");
  const benchIds = ids(bench);
  assert.ok(benchIds.includes(305) && !benchIds.includes(306), "the better version keeps the seat");
  assert.ok(!benchIds.includes(307), "a second version of a starter waits outside (S2)");
  assert.ok(!benchIds.includes(311), "the weakest player has no seat");
  assert.deepEqual(bench.find((player) => player.userPlayerId === 303).instructions, {
    pressing: "press_more",
  });
  assert.ok(bench.filter((player) => player.userPlayerId !== 303).every((player) => !("instructions" in player)));

  // TC31: a player sold before the match is set up is not in the squad: the next one sits.
  const afterSale = { ...team, players: team.players.filter((player) => player.userPlayerId !== 300) };
  const benchAfterSale = sub.selectMatchBench(afterSale, lineups.homeLineup);
  assert.equal(benchAfterSale[0].userPlayerId, 301);
  assert.equal(benchAfterSale.length, 7);

  // GD2: eleven players only: an empty bench, and with both empty no state at all.
  assert.deepEqual(sub.selectMatchBench(home, lineups.homeLineup), []);
  assert.equal(sub.createKickoffSubstitutions({ home, away, lineups }), null);
  const state = sub.createKickoffSubstitutions({ home: team, away, lineups });
  assert.equal(state.home.bench.length, 7);
  assert.equal(state.away.bench.length, 0);
  assert.deepEqual(
    [state.home.subsAllowed, state.home.subWindowsAllowed, state.home.subsUsed, state.home.auto],
    [5, 3, 0, false],
  );
});

test("GD8: bench players of a generated opponent are numbered, and the XI keeps its numbers", () => {
  const { replay } = createMatch(0);
  const side = (bench) => ({ team: null, lineup: replay.awayLineup, bench, squad: [] });
  const without = buildMatchAppearance(1, side(undefined), side(undefined)).shirtNumbers.away;
  const withBench = buildMatchAppearance(
    1,
    side(replay.substitutions.away.bench),
    side(replay.substitutions.away.bench),
  ).shirtNumbers.away;
  replay.awayLineup.forEach((player) =>
    assert.equal(withBench[player.userPlayerId], without[player.userPlayerId]),
  );
  const numbers = replay.substitutions.away.bench.map((player) => withBench[player.userPlayerId]);
  assert.ok(numbers.every((number) => Number.isInteger(number) && number > 0));
  assert.equal(new Set(Object.values(withBench)).size, 18, "nobody shares a number");
});

test("TH1 / TC34: the state travels in the snapshot; a server that lost its runtime carries on from it", () => {
  const { replay } = createMatch(0);
  const base = { homeTeamId: replay.homeTeamId, simulationSeed: replay.simulationSeed };
  const first = generateNextMatchTick({
    ...base,
    previousTicks: [],
    homeLineup: replay.homeLineup,
    awayLineup: replay.awayLineup,
    substitutions: replay.substitutions,
  });
  assert.deepEqual(first.snapshot.substitutions, replay.substitutions);
  // No state handed in: the engine reads the latest snapshot's.
  const second = generateNextMatchTick({
    ...base,
    previousTicks: [first.snapshot],
    homeLineup: first.snapshot.homePlayers,
    awayLineup: first.snapshot.awayPlayers,
  });
  assert.deepEqual(second.snapshot.substitutions, replay.substitutions);
  assert.equal(second.snapshot.frameId, 1);
});

// ---------------------------------------------------------------------------
// TN3: when
// ---------------------------------------------------------------------------

test("TN3 / DT2: the stoppage rule agrees with the engine on every frame; a bench alone changes nothing", () => {
  const seen = { half_time: 0, goal: 0, free_kick: 0, out_of_play: 0 };
  const missed = [];
  for (const index of [0, 1]) {
    // The match of the same seed without a bench: the hash of every frame.
    const plainHashes = play(createMatch(index, { bench: false }).replay).hashes;

    let frame = 0;
    const benched = createMatch(index);
    const result = play(benched.replay, {
      onFrame: (snapshot, previous) => {
        const { substitutions, ...rest } = snapshot;
        assert.ok(substitutions, "every frame of a match with a bench carries the state");
        assert.equal(
          hashMatchSnapshot(rest),
          plainHashes[frame],
          `match ${index} frame ${frame}: only the substitutions field may differ`,
        );
        frame += 1;
        if (!previous) return;
        const stoppage = sub.getSubstitutionStoppage(previous);
        const event = snapshot.highlight.event;
        if (stoppage) {
          seen[stoppage.kind] += 1;
          assert.ok(
            isStoppageFrame(stoppage, snapshot, previous),
            `match ${index} frame ${snapshot.frameId}: ${stoppage.kind} announced, the engine played ${EMatchEvent[event]}`,
          );
        } else if (SET_UP_EVENT_LIST.includes(event)) {
          missed.push(`${index}:${snapshot.frameId}:${EMatchEvent[event]}`);
        }
      },
    });
    assert.equal(result.finished, true);
    assert.equal(frame, plainHashes.length);
    assert.equal(result.last.substitutions.home.subsUsed, 0);
    assert.equal(result.last.substitutions.home.bench.length, 7);
  }
  assert.deepEqual(missed, [], "no set-up frame of the engine starts without a stoppage being announced");
  assert.equal(seen.half_time, 2, "one half-time per match");
  assert.ok(seen.out_of_play >= 10, `throw-ins, goal kicks and corners (${seen.out_of_play})`);
  assert.ok(seen.free_kick >= 3, `free kicks (${seen.free_kick})`);
  assert.ok(seen.goal >= 2 && seen.goal % 2 === 0, `two frames for every goal (${seen.goal})`);
});

test("TN3: no stoppage before kick-off, after full time, with the ball in play or at a penalty", () => {
  assert.equal(sub.getSubstitutionStoppage(null), null);
  const { replay } = createMatch(0);
  const frames = [];
  play(replay, { stopAfterFrame: 6, onFrame: (snapshot) => frames.push(snapshot) });
  assert.equal(sub.getSubstitutionStoppage(frames[0]), null, "the kick-off frame");
  const live = frames.at(-1);
  const foul = (ball) => ({
    ...live,
    possession: "home",
    ball: { ...live.ball, ...ball, ownerPlayerId: null },
    highlight: { ...live.highlight, event: EMatchEvent.FOUL },
  });
  // The home side attacks the goal at y = 8.
  assert.equal(sub.getSubstitutionStoppage(foul({ x: 50, y: 12 })), null, "a penalty: not a stoppage");
  assert.deepEqual(sub.getSubstitutionStoppage(foul({ x: 50, y: 50 })), { kind: "free_kick" });
  assert.equal(
    sub.getSubstitutionStoppage({ ...live, highlight: { ...live.highlight, event: EMatchEvent.FREE_KICK } }),
    null,
    "the kick is next",
  );
  assert.equal(sub.getSubstitutionStoppage({ ...live, matchStep: "full_time", phase: "full_time" }), null);
  assert.deepEqual(
    sub.getSubstitutionStoppage({ ...live, highlight: { ...live.highlight, event: EMatchEvent.GOAL } }),
    { kind: "goal" },
  );
});

// ---------------------------------------------------------------------------
// RV: who
// ---------------------------------------------------------------------------

test("RV1–RV4 / TC18–TC21: who may go off and who may come on", () => {
  const { replay } = createMatch(0);
  const lineup = replay.homeLineup;
  const state = replay.substitutions.home;
  const keeper = lineup.find((player) => player.role === "GK");
  const striker = lineup.find((player) => player.role === "ST");
  const benchKeeper = state.bench.find(sub.isKeeperCard);
  const benchStriker = state.bench.find((player) => player.positions[0].position === "ST");
  const check = (offUserPlayerId, onUserPlayerId, more = {}) =>
    sub.checkSubstitutionPair({ lineup, side: state, offUserPlayerId, onUserPlayerId, ...more })?.reason ?? null;

  assert.equal(check(striker.userPlayerId, benchStriker.userPlayerId), null);
  assert.equal(check(keeper.userPlayerId, benchKeeper.userPlayerId), null, "keeper for keeper");
  assert.equal(check(999, benchStriker.userPlayerId), "player_not_on_pitch");
  assert.equal(check(striker.userPlayerId, lineup[5].userPlayerId), "player_not_on_bench");
  assert.equal(check(keeper.userPlayerId, benchStriker.userPlayerId), "keeper_required");
  assert.equal(check(striker.userPlayerId, benchKeeper.userPlayerId), "keeper_only_in_goal");
  assert.equal(check(striker.userPlayerId, benchStriker.userPlayerId, { pending: 5 }), "no_substitutions_left");

  const sentOff = lineup.map((player) => (player === striker ? { ...player, card: "red" } : player));
  assert.equal(
    sub.checkSubstitutionPair({
      lineup: sentOff,
      side: state,
      offUserPlayerId: striker.userPlayerId,
      onUserPlayerId: benchStriker.userPlayerId,
    }).reason,
    "player_sent_off",
  );

  // TC19: with no keeper left on the bench an outfield player may go in goal.
  const noKeeper = { ...state, bench: state.bench.filter((player) => !sub.isKeeperCard(player)) };
  assert.equal(
    sub.checkSubstitutionPair({
      lineup,
      side: noKeeper,
      offUserPlayerId: keeper.userPlayerId,
      onUserPlayerId: benchStriker.userPlayerId,
    }),
    null,
  );
  // RV5: an outfield player may take any outfield slot; the fit says how well.
  const centreBack = lineup.find((player) => player.role === "CB");
  assert.equal(check(centreBack.userPlayerId, benchStriker.userPlayerId), null);
  assert.equal(sub.getSlotFit(benchStriker, "ST"), 1);
  assert.equal(sub.getSlotFit(benchStriker, "LW"), 1, "the lineup table lets a striker play on the wing");
  assert.equal(sub.getSlotFit(benchStriker, "LM"), BALANCE.offPositionFit.sameLine);
  assert.equal(sub.getSlotFit(benchStriker, "CB"), BALANCE.offPositionFit.other);

  // The messages reach the coach in Vietnamese.
  assert.match(sub.rejectSubstitution("keeper_required").message, /thủ môn/);
});

test("LA: a payload is a pair of two players or the assistant switch", () => {
  assert.deepEqual(sub.normalizeSubstitutionOrder({ offUserPlayerId: "4", onUserPlayerId: 21, extra: 1 }), {
    offUserPlayerId: 4,
    onUserPlayerId: 21,
  });
  assert.deepEqual(sub.normalizeSubstitutionOrder({ assistant: true }), { assistant: true });
  for (const bad of [null, 5, {}, { offUserPlayerId: 4 }, { offUserPlayerId: 4, onUserPlayerId: 4 }, { offUserPlayerId: -1, onUserPlayerId: 3 }, { assistant: "yes" }]) {
    assert.equal(sub.normalizeSubstitutionOrder(bad), null, JSON.stringify(bad));
  }
});

// ---------------------------------------------------------------------------
// TN7 / LA2: the queue
// ---------------------------------------------------------------------------

test("TN7 / LA2 / TC23–TC26: a new order replaces the queued one that names the same player; cancel; the cap", () => {
  const order = (id, off, on, side = "home") => ({
    id,
    type: "substitution",
    side,
    payload: { offUserPlayerId: off, onUserPlayerId: on },
  });
  let result = commands.enqueueMatchCommand(null, order("a", 1, 21), 10);
  assert.equal(result.ok, true);
  assert.equal(result.replacedIds, undefined);
  // No frame cooldown: a second pair for the same stoppage is accepted at once.
  result = commands.enqueueMatchCommand(result.queue, order("b", 2, 22), 10);
  assert.equal(result.ok, true);
  assert.equal(result.queue.pending.length, 2);
  // TC23: the same player going off.
  result = commands.enqueueMatchCommand(result.queue, order("c", 1, 23), 11);
  assert.deepEqual(result.replacedIds, ["a"]);
  assert.deepEqual(result.queue.pending.map((queued) => queued.id), ["b", "c"]);
  // TC24: the same player coming on.
  result = commands.enqueueMatchCommand(result.queue, order("d", 3, 22), 11);
  assert.deepEqual(result.replacedIds, ["b"]);
  // The other side's orders are its own.
  result = commands.enqueueMatchCommand(result.queue, order("e", 1, 23, "away"), 11);
  assert.equal(result.replacedIds, undefined);
  assert.deepEqual(commands.getPendingSubstitutions(result.queue, "home"), [
    { commandId: "c", offUserPlayerId: 1, onUserPlayerId: 23 },
    { commandId: "d", offUserPlayerId: 3, onUserPlayerId: 22 },
  ]);

  // TC25 / TC26.
  const cancelled = commands.cancelSubstitutionCommand(result.queue, "home", "c");
  assert.equal(cancelled.ok, true);
  assert.deepEqual(commands.getPendingSubstitutions(cancelled.queue, "home").map((item) => item.commandId), ["d"]);
  assert.equal(commands.cancelSubstitutionCommand(cancelled.queue, "home", "c").rejection.reason, "command_not_found");
  assert.equal(commands.cancelSubstitutionCommand(cancelled.queue, "home", "e").rejection.reason, "command_not_found", "not the other side's order");

  // LA2: at most 20 accepted per side and match, replaced ones included.
  let queue = null;
  for (let index = 0; index < BALANCE.maxAcceptedPerSide; index += 1) {
    const next = commands.enqueueMatchCommand(queue, order(`x${index}`, 1, 21 + (index % 2)), index);
    assert.equal(next.ok, true);
    queue = next.queue;
  }
  const over = commands.enqueueMatchCommand(queue, order("over", 1, 21), 99);
  assert.equal(over.ok, false);
  assert.equal(over.rejection.reason, "rate_limited");
  assert.equal(commands.enqueueMatchCommand(queue, order("away", 1, 21, "away"), 99).ok, true);

  assert.equal(commands.getMatchCommandApplyAt("substitution"), "dead_ball");
  assert.equal(commands.isMatchCommandType("substitution"), true);
});

// ---------------------------------------------------------------------------
// A coach's substitution in a match
// ---------------------------------------------------------------------------

test("TC1 / TC2 / KH / NR / TC42: an order waits for the stoppage; the new player takes the slot and walks in; the replay is the same", () => {
  const { replay } = createMatch(0);
  let sent = null;
  let appliedFrame = null;
  let framesWaited = 0;
  let before = null;
  let incomingCard = null;
  const checks = [];
  const result = play(replay, {
    coach: ({ frameId, latest, lineups }) => {
      // Sent with the ball in play: it has to wait (TC1).
      if (sent || frameId < 60 || !latest || sub.getSubstitutionStoppage(latest)) return [];
      sent = orderFor(lineups, "ST");
      incomingCard = lineups.substitutions.home.bench.find(
        (player) => player.userPlayerId === sent.payload.onUserPlayerId,
      );
      return [sent];
    },
    onFrame: (snapshot, previous) => {
      if (!sent || !previous) return;
      const state = snapshot.substitutions.home;
      if (appliedFrame == null && state.subsUsed === 0) {
        framesWaited += 1;
        assert.equal(sub.getSubstitutionStoppage(previous), null, "no stoppage was let go by");
        return;
      }
      if (appliedFrame == null) {
        appliedFrame = snapshot.frameId;
        before = previous;
        checks.push(() => {
          const off = previous.homePlayers.find((player) => player.userPlayerId === sent.payload.offUserPlayerId);
          const on = snapshot.homePlayers.find((player) => player.userPlayerId === sent.payload.onUserPlayerId);
          const stoppage = sub.getSubstitutionStoppage(previous);
          assert.ok(stoppage, "applied in a stoppage");
          assert.ok(isStoppageFrame(stoppage, snapshot, previous), "the frame is the engine's own dead-ball frame (TN11)");
          assert.equal(snapshot.homePlayers.length, 11);
          assert.equal(snapshot.homePlayers.some((player) => player.userPlayerId === off.userPlayerId), false);
          // KH1: the slot. KH3–KH5, KH11: his own card, a full tank, no charge, no card.
          assert.deepEqual(
            [on.role, on.displayRole, on.homeX, on.homeY, on.teamId, on.side],
            [off.role, off.displayRole, off.homeX, off.homeY, off.teamId, off.side],
          );
          assert.equal(snapshot.homePlayers.indexOf(on), previous.homePlayers.indexOf(off), "the same place in the lineup");
          assert.deepEqual(on.stats, incomingCard.stats);
          assert.equal(on.name, incomingCard.name);
          assert.ok(on.stamina <= incomingCard.stats.stamina && on.stamina > incomingCard.stats.stamina - 2, `his own full tank (${on.stamina})`);
          assert.equal(on.card ?? null, null);
          assert.deepEqual(on.teamTactics, off.teamTactics, "KH2: the tactics in force");
          // TH2 / NR2 / NR3: the record and the departed player.
          assert.equal(state.subsUsed, 1);
          assert.equal(state.subWindowsUsed, 1);
          assert.equal(state.bench.length, 6);
          assert.equal(state.bench.some((player) => player.userPlayerId === on.userPlayerId), false);
          const [record] = state.made;
          assert.deepEqual(
            [record.frameId, record.offId, record.onId, record.role, record.window, record.by, record.minute, record.second],
            [snapshot.frameId, off.userPlayerId, on.userPlayerId, off.role, 1, "coach", snapshot.minute, snapshot.second],
          );
          const [departed] = state.off;
          assert.deepEqual(
            [departed.userPlayerId, departed.name, departed.role, departed.stamina, departed.offSecond, departed.frameId],
            [off.userPlayerId, off.name, off.role, off.stamina, snapshot.second, snapshot.frameId],
          );
          // KH13 / TH3: he starts on the touchline level with the slot, and is on his way.
          assert.equal(record.entry.y, off.homeY);
          assert.ok(record.entry.x === BALANCE.entryInset || record.entry.x === 100 - BALANCE.entryInset);
          assert.equal(record.entry.x < 50, off.homeX < 50, "the nearer touchline");
          assert.deepEqual([record.exit.fromX, record.exit.fromY], [off.x, off.y]);
          assert.ok(record.exit.toX === 0 || record.exit.toX === 100);
          const run = Math.hypot(on.x - record.entry.x, on.y - record.entry.y);
          const reach = (Math.max(RESTART_BALANCE.runSpeed, RESTART_BALANCE.takerSpeed) * snapshot.durationMs) / 1000;
          assert.ok(run <= reach + 0.5, `no teleport: ${run.toFixed(1)} units in ${snapshot.durationMs} ms`);
        });
        return;
      }
      // Afterwards: he plays on, the other never comes back, the counters stay.
      assert.equal(snapshot.homePlayers.some((player) => player.userPlayerId === sent.payload.offUserPlayerId), false);
      if (snapshot.matchStep !== "full_time") {
        assert.ok(snapshot.homePlayers.some((player) => player.userPlayerId === sent.payload.onUserPlayerId));
      }
      assert.equal(state.subsUsed, 1);
    },
  });
  checks.forEach((check) => check());
  assert.ok(appliedFrame > 60, `applied at frame ${appliedFrame}`);
  assert.ok(framesWaited >= 1, "it waited while the ball was in play");
  assert.ok(before);
  assert.equal(result.finished, true);
  assert.deepEqual(result.dropped, []);
  assert.equal(result.applied.length, 1);
  assert.equal(result.applied[0].frameId, appliedFrame);

  // NR3: minutes. The starter who went off, his replacement, a player who played it all.
  const seconds = sub.getSecondsPlayed(result.last);
  const record = result.last.substitutions.home.made[0];
  assert.equal(seconds.get(record.offId), record.second);
  // logic.md 25.43: up to 90:00, added time counts for nobody.
  assert.ok(result.last.second > 240);
  assert.equal(seconds.get(record.onId), 240 - record.second);
  assert.equal(seconds.get(result.last.awayPlayers[0].userPlayerId), 240);
  // In minutes of the match: the two halves of the swap add up to the ninety.
  const minutes = sub.getMinutesPlayed(result.last);
  const whole = minutes.get(result.last.awayPlayers[0].userPlayerId);
  assert.ok(whole > 89 && whole <= 90, `a whole match is ninety minutes (${whole})`);
  assert.ok(Math.abs(minutes.get(record.offId) + minutes.get(record.onId) - whole) < 1e-6);
  assert.ok(Math.abs(minutes.get(record.offId) - record.minute) < 1.01, "the minute the app shows");

  // TC42 / TN10: the kick-off state and the applied command reproduce the match.
  const replayed = replayMatch({ ...replay, commands: result.applied }, { keepTimeline: false });
  assert.deepEqual(replayed.frameHashes, result.hashes);
});

test("TN2 / TN4–TN6 / TC3–TC9 / TC28: five substitutions, three stoppages, half-time free", () => {
  const { replay } = createMatch(1);
  const log = [];
  const freshOrders = (lineups, count, skip = new Set()) => {
    const orders = [];
    const usedOff = new Set(skip);
    const usedOn = new Set();
    for (const player of lineups.homeLineup) {
      if (orders.length >= count) break;
      if (player.role === "GK" || usedOff.has(player.userPlayerId)) continue;
      const on = lineups.substitutions.home.bench.find(
        (candidate) =>
          !usedOn.has(candidate.userPlayerId) &&
          sub.canTakeSlot(lineups.substitutions.home.bench, candidate, player.role) === "ok",
      );
      if (!on) continue;
      usedOff.add(player.userPlayerId);
      usedOn.add(on.userPlayerId);
      orders.push({ side: "home", payload: { offUserPlayerId: player.userPlayerId, onUserPlayerId: on.userPlayerId } });
    }
    return orders;
  };
  let stage = 0;
  let firstHalfLate = null;
  const result = play(replay, {
    coach: ({ frameId, latest, lineups, queue }) => {
      if (!latest) return [];
      const state = lineups.substitutions.home;
      const pending = commands.getPendingSubstitutions(queue, "home").length;
      // Not in the stoppage of the last substitution (TC4): the next order is to cost a new one.
      if (state.lastWindowFrameId != null && frameId - state.lastWindowFrameId <= 1) return [];
      // Stage 0: two orders at once: one stoppage (TC3).
      if (stage === 0 && frameId >= 10) {
        stage = 1;
        return freshOrders(lineups, 2);
      }
      // Stages 1–2: one order each: stoppages two and three.
      if (stage === 1 && state.subsUsed === 2 && pending === 0) {
        stage = 2;
        return freshOrders(lineups, 1);
      }
      if (stage === 2 && state.subsUsed === 3 && pending === 0) {
        stage = 3;
        assert.equal(state.subWindowsUsed, 2);
        return freshOrders(lineups, 1);
      }
      // Stage 3: the stoppages are used up in the first half: the order is accepted and waits (TC6).
      if (stage === 3 && state.subsUsed === 4 && pending === 0 && latest.phase === "first_half") {
        stage = 4;
        assert.equal(state.subWindowsUsed, 3);
        firstHalfLate = frameId;
        // TC8: the fifth is the last one; a sixth is refused while the fifth waits.
        return freshOrders(lineups, 2);
      }
      return [];
    },
    onFrame: (snapshot, previous) => {
      const state = snapshot.substitutions.home;
      const made = state.made.filter((record) => record.frameId === snapshot.frameId);
      if (made.length) {
        log.push({
          frameId: snapshot.frameId,
          count: made.length,
          windows: state.subWindowsUsed,
          window: made[0].window,
          event: snapshot.highlight.event,
          phase: previous.phase,
        });
      }
      assert.ok(state.subsUsed <= 5 && state.subWindowsUsed <= 3);
      if (made.length) assert.equal(snapshot.homePlayers.length, previous.homePlayers.length, "one off, one on");
      // TN8: nobody who went off is on the pitch.
      const gone = new Set(state.off.map((player) => player.userPlayerId));
      assert.ok(snapshot.homePlayers.every((player) => !gone.has(player.userPlayerId)));
    },
  });
  assert.equal(result.finished, true);
  assert.ok(firstHalfLate != null, "the three stoppages were used in the first half");
  assert.deepEqual(
    log.map((entry) => [entry.count, entry.windows, entry.window]),
    [
      [2, 1, 1],
      [1, 2, 2],
      [1, 3, 3],
      [1, 3, null],
    ],
    "2 + 1 + 1 in three stoppages, the fifth at half-time without a stoppage",
  );
  assert.equal(log[3].event, EMatchEvent.SECOND_HALF_START);
  assert.ok(log.slice(0, 3).every((entry) => entry.phase === "first_half"));
  const refusals = result.refused.map((item) => item.rejection.reason);
  assert.deepEqual(refusals, ["no_substitutions_left"], "TC8: the sixth order");
  const final = result.last.substitutions.home;
  assert.deepEqual([final.subsUsed, final.subWindowsUsed, final.bench.length, final.off.length], [5, 3, 2, 5]);
  assert.equal(result.applied.find((command) => command.halfTime)?.frameId, log[3].frameId, "the half-time order is stamped for the replay");

  // TC7: in the second half, with no stoppage left, an order is refused at once.
  const off = result.last.homePlayers.find((player) => player.role !== "GK");
  const refusal = commands.checkSubstitutionCommand({
    queue: null,
    lineups: { homeLineup: result.last.homePlayers, awayLineup: result.last.awayPlayers, substitutions: { ...result.last.substitutions, home: { ...final, subsUsed: 4 } } },
    latestSnapshot: { ...result.last, phase: "second_half", matchStep: "play" },
    side: "home",
    payload: { offUserPlayerId: off.userPlayerId, onUserPlayerId: final.bench.find((player) => !sub.isKeeperCard(player)).userPlayerId },
  });
  assert.equal(refusal.reason, "no_windows_left");

  const replayed = replayMatch({ ...replay, commands: result.applied }, { keepTimeline: false });
  assert.deepEqual(replayed.frameHashes, result.hashes);
});

test("TC4 / TC5 / KH13: the two frames after a goal are one stoppage; each side uses its own; at the kick-off he stands in the shape", () => {
  // The first match of the batch, from match 2 on, with a goal.
  let stage = 0;
  let made = [];
  for (let index = 2; index < 7 && made.length !== 3; index += 1) {
    stage = 0;
    made = [];
    playGoalMatch(createMatch(index).replay);
  }
  function playGoalMatch(replay) {
    play(replay, {
      coach: ({ latest, lineups }) => {
        if (!latest) return [];
        // Sent as the goal goes in: applied in the frame that brings the ball back (GOAL_RESET).
        if (stage === 0 && latest.highlight.event === EMatchEvent.GOAL) {
          stage = 1;
          return [orderFor(lineups, "ST"), orderFor(lineups, "ST", "away")];
        }
        // Sent during the celebration: applied in the kick-off frame.
        if (stage === 1 && latest.highlight.event === EMatchEvent.GOAL_RESET) {
          stage = 2;
          return [orderFor(lineups, "CB")];
        }
        return [];
      },
      onFrame: (snapshot, previous) => {
        for (const side of ["home", "away"]) {
          const players = side === "home" ? snapshot.homePlayers : snapshot.awayPlayers;
          const before = side === "home" ? previous?.homePlayers : previous?.awayPlayers;
          snapshot.substitutions[side].made
            .filter((record) => record.frameId === snapshot.frameId)
            .forEach((record) =>
              made.push({
                side,
                record,
                event: snapshot.highlight.event,
                previousEvent: previous.highlight.event,
                durationMs: snapshot.durationMs,
                on: players.find((player) => player.userPlayerId === record.onId),
                off: before.find((player) => player.userPlayerId === record.offId),
                /** How far his team-mates move in that frame. */
                runs: players.flatMap((player) => {
                  const from = before.find((item) => item.userPlayerId === player.userPlayerId);
                  return from ? [Math.hypot(player.x - from.x, player.y - from.y)] : [];
                }),
              }),
            );
        }
        return !(stage === 2 && made.length === 3 && snapshot.frameId > made[2].record.frameId + 3);
      },
    });
  }
  assert.equal(made.length, 3, "a goal in one of the matches, and the three orders applied");
  const home = made.filter((item) => item.side === "home");
  const away = made.filter((item) => item.side === "away");
  assert.equal(home.length, 2);
  assert.equal(home[0].event, EMatchEvent.GOAL_RESET);
  assert.equal(home[1].previousEvent, EMatchEvent.GOAL_RESET, "the kick-off frame");
  assert.equal(home[1].record.frameId, home[0].record.frameId + 1);
  assert.deepEqual(home.map((item) => item.record.window), [1, 1], "TC4: one stoppage");
  assert.deepEqual(away.map((item) => item.record.window), [1], "TC5: the other side used its own");
  assert.equal(away[0].record.frameId, home[0].record.frameId);
  // KH13: in the kick-off frame he starts where the player he replaced stood, not on the touchline.
  const kickoffSub = home[1];
  assert.deepEqual(kickoffSub.record.entry, { x: kickoffSub.off.x, y: kickoffSub.off.y });
  const reach = (RESTART_BALANCE.takerSpeed * kickoffSub.durationMs) / 1000 + 6;
  const moved = Math.hypot(kickoffSub.on.x - kickoffSub.off.x, kickoffSub.on.y - kickoffSub.off.y);
  assert.ok(
    moved <= Math.max(reach, ...kickoffSub.runs),
    "he plays on from that place, back to the shape like the others",
  );
});

test("TN9 / TC12 / TC13 / TC22 / TC27 / TC29: an order is checked again when it is applied", () => {
  const { replay } = createMatch(0);
  const kickoff = { homeLineup: replay.homeLineup, awayLineup: replay.awayLineup, substitutions: replay.substitutions };
  const order = orderFor(kickoff, "ST");
  const apply = (lineups, more = {}) =>
    sub.applySubstitutionOrder(lineups, { side: "home", payload: order.payload, frameId: 100, ...more });
  const withCard = (card) => ({
    ...kickoff,
    homeLineup: kickoff.homeLineup.map((player) =>
      player.userPlayerId === order.payload.offUserPlayerId ? { ...player, card } : player,
    ),
  });

  // TC12: sent off in the meantime: dropped, nothing changes, the bench player stays available.
  const red = apply(withCard("red"));
  assert.equal(red.rejection.reason, "player_sent_off");
  assert.equal(red.lineups.substitutions, kickoff.substitutions);
  // TC13: a yellow card goes off with him.
  const yellow = apply(withCard("yellow"));
  assert.equal(yellow.rejection, null);
  assert.equal(yellow.lineups.substitutions.home.off[0].card, "yellow");
  assert.equal(yellow.lineups.homeLineup.find((player) => player.userPlayerId === order.payload.onUserPlayerId).card, null);

  // TC22 / TC21: the same order again: he is gone, and the substitute is not on the bench.
  const once = apply(kickoff);
  assert.equal(once.rejection, null);
  assert.equal(apply(once.lineups).rejection.reason, "player_not_on_pitch");
  const back = sub.applySubstitutionOrder(once.lineups, {
    side: "home",
    frameId: 300,
    payload: { offUserPlayerId: order.payload.onUserPlayerId, onUserPlayerId: order.payload.offUserPlayerId },
  });
  assert.equal(back.rejection.reason, "player_not_on_bench", "TN8: no way back on");
  // TC28: the substitute may be taken off again; it costs another substitution.
  const again = sub.applySubstitutionOrder(once.lineups, {
    side: "home",
    frameId: 300,
    payload: {
      offUserPlayerId: order.payload.onUserPlayerId,
      onUserPlayerId: once.lineups.substitutions.home.bench.find((player) => player.positions[0].position === "LW").userPlayerId,
    },
  });
  assert.equal(again.rejection, null);
  assert.deepEqual([again.lineups.substitutions.home.subsUsed, again.lineups.substitutions.home.subWindowsUsed], [2, 2]);

  // TC27: ten men stay ten.
  const ten = { ...kickoff, homeLineup: kickoff.homeLineup.filter((player) => player.role !== "CB") };
  const short = apply(ten);
  assert.equal(short.lineups.homeLineup.length, ten.homeLineup.length);

  // The stoppages: a fourth is refused, the same stoppage and half-time are not.
  const usedUp = { ...kickoff, substitutions: { ...kickoff.substitutions, home: { ...kickoff.substitutions.home, subsUsed: 3, subWindowsUsed: 3, lastWindowFrameId: 50 } } };
  assert.equal(apply(usedUp).rejection.reason, "no_windows_left");
  assert.equal(apply(usedUp, { frameId: 51 }).rejection, null, "the frame after the side's last substitution");
  const atHalfTime = apply(usedUp, { halfTime: true });
  assert.equal(atHalfTime.rejection, null);
  assert.equal(atHalfTime.lineups.substitutions.home.subWindowsUsed, 3);
  assert.equal(atHalfTime.lineups.substitutions.home.made[0].window, null);
  const noneLeft = { ...kickoff, substitutions: { ...kickoff.substitutions, home: { ...kickoff.substitutions.home, subsUsed: 5 } } };
  assert.equal(apply(noneLeft).rejection.reason, "no_substitutions_left");

  // TC35 / KH2: the tactics were changed in the same stoppage, before the substitution: he plays the new ones.
  const tactics = commands.applyMatchCommandWithResult(kickoff, {
    type: "tactics",
    side: "home",
    frameId: 100,
    payload: { ...kickoff.homeLineup[1].teamTactics, mentality: "ultra_attacking", defensiveDepth: 10 },
  });
  const afterBoth = commands.applyMatchCommandWithResult(tactics.lineups, {
    type: "substitution",
    side: "home",
    frameId: 100,
    payload: order.payload,
  });
  assert.equal(afterBoth.rejection, null);
  const newcomer = afterBoth.lineups.homeLineup.find((player) => player.userPlayerId === order.payload.onUserPlayerId);
  assert.deepEqual(newcomer.teamTactics, afterBoth.lineups.homeLineup[1].teamTactics);
  assert.notDeepEqual(newcomer.teamTactics, kickoff.homeLineup[1].teamTactics);

  // The assistant switch (LA5) needs no stoppage and changes only the flag.
  const assistant = sub.applySubstitutionOrder(kickoff, { side: "home", payload: { assistant: true }, frameId: 7 });
  assert.equal(assistant.rejection, null);
  assert.deepEqual([assistant.lineups.substitutions.home.auto, assistant.lineups.substitutions.home.assistant], [true, true]);
  assert.equal(assistant.lineups.substitutions.away.auto, false);
  assert.equal(assistant.lineups.homeLineup, kickoff.homeLineup);
});

test("TC10: an order still waiting at the final whistle is not applied and changes nothing", () => {
  const { replay } = createMatch(0);
  let sentAt = null;
  // The length of this match, to send the order when only the final whistle is left.
  const full = play(replay);
  const lastFrame = full.hashes.length - 1;
  const result = play(replay, {
    coach: ({ frameId, lineups }) => {
      if (frameId !== lastFrame) return [];
      sentAt = frameId;
      return [orderFor(lineups, "ST")];
    },
  });
  assert.equal(sentAt, lastFrame);
  assert.equal(result.finished, true);
  assert.equal(result.applied.length, 0);
  assert.equal(commands.getPendingSubstitutions(result.queue, "home").length, 1, "still queued: the service drops it with match_ended");
  assert.equal(result.last.substitutions.home.subsUsed, 0);
  assert.deepEqual(result.hashes, full.hashes, "an order that is never applied changes nothing");
});

// ---------------------------------------------------------------------------
// KH7–KH9: instructions
// ---------------------------------------------------------------------------

test("KH7–KH9 / TC37–TC39: the substitute brings his own instructions; markers of the player who left look again", () => {
  const { replay } = createMatch(0, {
    prepare: (home, away) => {
      const striker = home.bench.find((player) => player.positions[0].position === "ST");
      // A striker's orders: one group that works at ST, one that does not (PI7), a man order.
      home.playerInstructions = {
        [striker.userPlayerId]: {
          defensiveSupport: "stay_forward",
          crossing: "more",
          marking: "man",
          markTarget: { by: "position", position: "CB" },
        },
        // A starter's orders stay his own.
        [home.players.find((player) => player.savedSlotId === "st" || player.positions[0].position === "ST").userPlayerId]: {
          shooting: "more",
        },
      };
      // The away centre backs mark the home striker: by position, and by name.
      const backs = away.players.filter((player) => player.positions[0].position === "CB");
      const homeStriker = home.players.find((player) => player.positions[0].position === "ST");
      away.playerInstructions = {
        [backs[0].userPlayerId]: { marking: "man", markTarget: { by: "position", position: "ST" } },
        [backs[1].userPlayerId]: { marking: "man", markTarget: { by: "player", playerId: homeStriker.playerId, position: "ST" } },
      };
    },
  });
  const kickoff = { homeLineup: replay.homeLineup, awayLineup: replay.awayLineup, substitutions: replay.substitutions };
  const off = kickoff.homeLineup.find((player) => player.role === "ST");
  const benchStriker = kickoff.substitutions.home.bench.find((player) => player.positions[0].position === "ST");
  assert.deepEqual(Object.keys(benchStriker.instructions).sort(), ["crossing", "defensiveSupport", "markTarget", "marking"]);
  assert.deepEqual(off.instructions, { shooting: "more" });
  const markers = kickoff.awayLineup.filter((player) => player.instructions?.marking === "man");
  assert.equal(markers.length, 2);
  assert.ok(markers.every((player) => player.markTargetId === off.userPlayerId), "both mark the starting striker");

  const { lineups, rejection } = sub.applySubstitutionOrder(kickoff, {
    side: "home",
    frameId: 120,
    payload: { offUserPlayerId: off.userPlayerId, onUserPlayerId: benchStriker.userPlayerId },
  });
  assert.equal(rejection, null);
  const on = lineups.homeLineup.find((player) => player.userPlayerId === benchStriker.userPlayerId);
  // KH7: his own, the groups of the slot only; not the instructions of the player who left.
  assert.deepEqual(Object.keys(on.instructions).sort(), ["defensiveSupport", "markTarget", "marking"]);
  assert.equal(on.instructions.shooting, undefined);
  assert.ok(on.aiProfileBase, "the profile before the instructions is kept for later orders");
  assert.notDeepEqual(on.aiProfile.tendencies, on.aiProfileBase.tendencies);
  // KH8: his man order points at an away centre back.
  const awayBacks = ids(lineups.awayLineup.filter((player) => player.role === "CB"));
  assert.ok(awayBacks.includes(on.markTargetId), `marks ${on.markTargetId}`);
  // KH9: the markers of the old striker now mark the new one (same slot).
  const after = lineups.awayLineup.filter((player) => player.instructions?.marking === "man");
  assert.deepEqual(after.map((player) => player.markTargetId), [on.userPlayerId, on.userPlayerId]);
  // Nobody else was touched.
  lineups.homeLineup.forEach((player, index) => {
    if (player !== on) assert.equal(player, kickoff.homeLineup[index]);
  });

  // The engine carries all of it on.
  let seen = 0;
  play({ ...replay, commands: [] }, {
    stopAfterFrame: 200,
    coach: ({ frameId }) => (frameId === 20 ? [{ side: "home", payload: { offUserPlayerId: off.userPlayerId, onUserPlayerId: benchStriker.userPlayerId } }] : []),
    onFrame: (snapshot) => {
      const player = snapshot.homePlayers.find((item) => item.userPlayerId === benchStriker.userPlayerId);
      if (!player) return;
      seen += 1;
      assert.equal(player.instructions.defensiveSupport, "stay_forward");
      assert.ok(player.aiProfileBase);
      assert.ok(snapshot.awayPlayers.filter((item) => item.markTargetId === player.userPlayerId).length === 2);
    },
  });
  assert.ok(seen > 20, `the substitute played ${seen} frames with his instructions`);
});

// ---------------------------------------------------------------------------
// RV7: the sent-off goalkeeper
// ---------------------------------------------------------------------------

test("RV7 / TC14–TC16: a sent-off keeper is replaced by the bench keeper; somebody else makes way", () => {
  const sendOffKeeper = (options = {}) => {
    const { replay } = createMatch(0);
    const frames = {};
    const result = play(replay, {
      stopAfterFrame: 130,
      tamper: (lineups, frameId) => {
        if (frameId !== 90) return lineups;
        const keeper = lineups.homeLineup.find((player) => player.role === "GK");
        frames.keeper = keeper;
        const state = lineups.substitutions.home;
        return {
          ...lineups,
          homeLineup: lineups.homeLineup.map((player) => (player === keeper ? { ...player, card: "red" } : player)),
          substitutions: {
            ...lineups.substitutions,
            home: {
              ...state,
              ...(options.noBenchKeeper ? { bench: state.bench.filter((player) => !sub.isKeeperCard(player)) } : {}),
              ...(options.noSubsLeft ? { subsUsed: 5 } : {}),
              ...(options.noWindowsLeft ? { subWindowsUsed: 3, lastWindowFrameId: 10 } : {}),
            },
          },
        };
      },
      onFrame: (snapshot, previous) => {
        if (snapshot.frameId === 90) Object.assign(frames, { at: snapshot, before: previous });
        if (snapshot.frameId > 90) {
          assert.equal(snapshot.homePlayers.length, 10);
          assert.equal(snapshot.homePlayers.filter((player) => player.role === "GK").length, 1);
        }
      },
    });
    return { ...frames, last: result.last };
  };

  const changed = sendOffKeeper();
  const state = changed.at.substitutions.home;
  const benchKeeper = changed.before.substitutions.home.bench.find(sub.isKeeperCard);
  const inGoal = changed.at.homePlayers.find((player) => player.role === "GK");
  assert.equal(inGoal.userPlayerId, benchKeeper.userPlayerId, "the bench keeper is in goal");
  assert.equal(changed.at.homePlayers.length, 10);
  assert.deepEqual([state.subsUsed, state.subWindowsUsed], [1, 1]);
  const [record] = state.made;
  assert.equal(record.by, "keeper");
  assert.equal(record.onId, benchKeeper.userPlayerId);
  assert.equal(record.role, "GK");
  const sacrificed = changed.before.homePlayers.find((player) => player.userPlayerId === record.offId);
  assert.notEqual(sacrificed.role, "GK");
  assert.equal(state.off.length, 1);
  assert.equal(state.off[0].userPlayerId, sacrificed.userPlayerId);
  assert.equal(state.off.some((player) => player.userPlayerId === changed.keeper.userPlayerId), false, "the keeper was sent off, not substituted");
  assert.deepEqual([record.entry.x, record.entry.y], [changed.keeper.homeX, changed.keeper.homeY], "he starts on his line");
  // Nobody was moved into goal: the other nine keep their slots.
  changed.at.homePlayers
    .filter((player) => player.userPlayerId !== benchKeeper.userPlayerId)
    .forEach((player) => {
      const earlier = changed.before.homePlayers.find((item) => item.userPlayerId === player.userPlayerId);
      // (A midfielder drops into the slot of a defender who made way, as after a red card.)
      if (["CB", "FB"].includes(toMatchRole(sacrificed.role))) return;
      assert.equal(player.role, earlier.role);
    });

  // TC16: without a bench keeper, a substitution or a stoppage left: as before, a centre back in goal.
  for (const options of [{ noBenchKeeper: true }, { noSubsLeft: true }, { noWindowsLeft: true }]) {
    const fallback = sendOffKeeper(options);
    const standIn = fallback.at.homePlayers.find((player) => player.role === "GK");
    const wasBefore = fallback.before.homePlayers.find((player) => player.userPlayerId === standIn.userPlayerId);
    assert.ok(wasBefore, `${JSON.stringify(options)}: an outfield player of the XI stands in`);
    assert.notEqual(wasBefore.role, "GK");
    assert.equal(fallback.at.substitutions.home.made.length, 0);
  }

  // Who makes way is a chance, weighted by position: mostly forwards, hardly ever a centre back.
  const kickoff = { homeLineup: changed.before.homePlayers, awayLineup: changed.before.awayPlayers, substitutions: changed.before.substitutions };
  const keeperId = changed.keeper.userPlayerId;
  const withRed = { ...kickoff, homeLineup: kickoff.homeLineup.map((player) => (player.userPlayerId === keeperId ? { ...player, card: "red" } : player)) };
  const tally = {};
  const draws = 400;
  for (let tick = 0; tick < draws; tick += 1) {
    const next = sub.applyEmergencyKeeper(withRed, { side: "home", frameId: 91, halfTime: false, actionTick: 1000 + tick * 7 });
    const offId = next.substitutions.home.made[0].offId;
    const role = toMatchRole(kickoff.homeLineup.find((player) => player.userPlayerId === offId).role);
    tally[role] = (tally[role] ?? 0) + 1;
  }
  const share = (roles) => roles.reduce((sum, role) => sum + (tally[role] ?? 0), 0) / draws;
  assert.ok(Object.keys(tally).length >= 3, `several players can be the one: ${JSON.stringify(tally)}`);
  assert.ok(share(["ST", "W", "AM"]) > 0.5, JSON.stringify(tally));
  assert.ok(share(["CB"]) < 0.08, JSON.stringify(tally));
  assert.equal(tally.GK, undefined);
  // Deterministic: the same tick, the same choice.
  const one = sub.applyEmergencyKeeper(withRed, { side: "home", frameId: 91, halfTime: false, actionTick: 1234 });
  const two = sub.applyEmergencyKeeper(withRed, { side: "home", frameId: 91, halfTime: false, actionTick: 1234 });
  assert.deepEqual(one.substitutions.home.made, two.substitutions.home.made);
  // A side with its keeper on the pitch is not touched.
  assert.equal(sub.applyEmergencyKeeper(kickoff, { side: "home", frameId: 91, halfTime: false, actionTick: 5 }), kickoff);
  // TC17: the coach's own "keeper off, bench keeper on" was waiting: it is dropped, RV7 brings him on.
  const benchKeeperId = withRed.substitutions.home.bench.find(sub.isKeeperCard).userPlayerId;
  const waiting = sub.applySubstitutionOrder(withRed, {
    side: "home",
    frameId: 91,
    payload: { offUserPlayerId: keeperId, onUserPlayerId: benchKeeperId },
  });
  assert.equal(waiting.rejection.reason, "player_sent_off");
  const afterDrop = sub.applyEmergencyKeeper(waiting.lineups, { side: "home", frameId: 91, halfTime: false, actionTick: 1234 });
  assert.deepEqual([afterDrop.substitutions.home.made[0].onId, afterDrop.substitutions.home.made[0].by], [benchKeeperId, "keeper"]);
});

// ---------------------------------------------------------------------------
// HM: the AI coach
// ---------------------------------------------------------------------------

test("HM3–HM5: the need to change a player grows with fatigue, the minute, a booking and the score; never a switch", () => {
  const { replay } = createMatch(0);
  const striker = replay.homeLineup.find((player) => player.role === "ST");
  const back = replay.homeLineup.find((player) => player.role === "CB");
  const keeper = replay.homeLineup.find((player) => player.role === "GK");
  const natural = striker.stats.stamina;
  const floor = Math.max(28, natural * 0.42);
  // `share` of what the AI coach reads as a spent player (BALANCE.ai.fatigueFull of the way to the floor).
  const tired = (player, share) => {
    const top = player.stats.stamina;
    const low = Math.max(28, top * 0.42);
    return { ...player, stamina: top - (top - low) * share * BALANCE.ai.fatigueFull };
  };
  const need = (player, minute, scoreDifference = 0) => coachAi.getSubstitutionNeed(player, { minute, scoreDifference });

  assert.equal(sub.getFatigue({ ...striker, stamina: natural }), 0);
  assert.equal(sub.getFatigue({ ...striker, stamina: floor }), 1);
  assert.equal(need(striker, 80), 0, "a fresh player without a card: no need at all");
  // Smooth in fatigue and in the minute: every step up raises it.
  const byFatigue = [0.2, 0.4, 0.6, 0.8, 1].map((share) => need(tired(striker, share), 70));
  const byMinute = [10, 30, 45, 60, 75, 90].map((minute) => need(tired(striker, 0.7), minute));
  for (const series of [byFatigue, byMinute.slice(1, 5)]) {
    series.slice(1).forEach((value, index) => assert.ok(value > series[index], JSON.stringify(series)));
  }
  assert.ok(byMinute[0] > 0, "early in the match the need is small, not zero");
  assert.ok(byMinute[0] < byMinute[4] * 0.3);
  // Past "spent" the need does not grow any more; it never becomes a certainty either (HM5).
  assert.equal(need(tired(striker, 2), 70), need(tired(striker, 1), 70));
  assert.ok(BALANCE.ai.perStoppage * need(tired(striker, 1), 90, -2) * BALANCE.ai.gain.max < BALANCE.ai.maxChance);
  // A booking adds its own need, more for a defender; the score adds for the line that matters.
  assert.ok(need({ ...tired(striker, 0.5), card: "yellow" }, 70) > need(tired(striker, 0.5), 70));
  assert.ok(need({ ...back, card: "yellow" }, 70) > need({ ...striker, card: "yellow" }, 70));
  assert.equal(need({ ...back, card: "yellow" }, 10), 0, "an early booking is no reason yet");
  assert.ok(need(tired(striker, 0.6), 75, -1) > need(tired(striker, 0.6), 75, 0), "losing: fresh legs up front");
  assert.equal(need(tired(striker, 0.6), 75, 1), need(tired(striker, 0.6), 75, 0));
  assert.ok(need(tired(back, 0.6), 75, 1) > need(tired(back, 0.6), 75, 0), "leading: fresh legs at the back");
  // HM7: the keeper, almost never.
  assert.ok(need(tired(keeper, 0.8), 80) < need(tired(striker, 0.8), 80) * 0.1);

  // HM4: the replacement is drawn; the best fit most often, the others sometimes; RV4 always.
  const bench = replay.substitutions.home.bench;
  const picks = {};
  for (let step = 0; step < 200; step += 1) {
    const pick = coachAi.pickReplacement(bench, striker, (step + 0.5) / 200);
    picks[pick.positions[0].position] = (picks[pick.positions[0].position] ?? 0) + 1;
  }
  assert.ok(picks.ST > 80, JSON.stringify(picks));
  assert.ok(Object.keys(picks).length >= 3, `others are possible: ${JSON.stringify(picks)}`);
  assert.equal(picks.GK, undefined, "the bench keeper never plays outfield");
  assert.equal(coachAi.pickReplacement(bench, keeper, 0.4).positions[0].position, "GK");
  assert.equal(coachAi.pickReplacement([], striker, 0.4), null);
  // The gain: a like-for-like change is worth about one; a poor fit less, never nothing.
  const like = coachAi.getSubstitutionGain(striker, bench.find((player) => player.positions[0].position === "ST"));
  const poor = coachAi.getSubstitutionGain(striker, bench.find((player) => player.positions[0].position === "CB"));
  assert.ok(like > 0.85 && like <= BALANCE.ai.gain.max, String(like));
  assert.ok(poor < like && poor >= BALANCE.ai.gain.min, String(poor));
});

test("HM / TC43–TC46 / DT3: matches coached by the AI keep every rule and replay to the same frames", () => {
  const totals = { subs: 0, sides: 0, windows: 0 };
  const minutes = [];
  for (const index of [0, 1, 2]) {
    const { replay } = createMatch(index, { auto: { home: true, away: true } });
    assert.equal(replay.substitutions.home.auto, true);
    const result = play(replay, {
      onFrame: (snapshot, previous) => {
        for (const side of ["home", "away"]) {
          const state = snapshot.substitutions[side];
          const players = side === "home" ? snapshot.homePlayers : snapshot.awayPlayers;
          assert.ok(state.subsUsed <= state.subsAllowed && state.subWindowsUsed <= state.subWindowsAllowed);
          assert.equal(state.subsUsed, state.made.length);
          assert.equal(state.bench.length + state.made.length, 7);
          const gone = new Set(state.off.map((player) => player.userPlayerId));
          assert.ok(players.every((player) => !gone.has(player.userPlayerId)), "TN8");
          assert.equal(new Set(ids(players)).size, players.length);
          assert.equal(players.filter((player) => player.role === "GK").length, 1);
          const now = state.made.filter((record) => record.frameId === snapshot.frameId);
          // (A sent-off keeper's replacement, RV7, needs no stoppage and is not the AI coach's.)
          const byCoach = now.filter((record) => record.by !== "keeper");
          if (byCoach.length) {
            assert.ok(sub.getSubstitutionStoppage(previous), `match ${index} frame ${snapshot.frameId}: in a stoppage`);
            assert.ok(byCoach.every((record) => record.by === "ai"));
          }
          now.forEach((record) => minutes.push(record.minute));
        }
      },
    });
    assert.equal(result.finished, true);
    for (const side of ["home", "away"]) {
      const state = result.last.substitutions[side];
      totals.subs += state.subsUsed;
      totals.windows += state.subWindowsUsed;
      totals.sides += 1;
    }
    // The AI coach's choices are in the engine: the kick-off state alone replays them.
    const replayed = replayMatch(replay, { keepTimeline: false });
    assert.deepEqual(replayed.frameHashes, result.hashes);
  }
  assert.ok(totals.subs > 0, "the AI coach substitutes");
  assert.ok(minutes.length === totals.subs);
});

test("LA5 / TC46: the assistant takes over a coached side from the stoppage after the switch", () => {
  // The first match of the batch in which the assistant makes a substitution (it is a chance, HM2).
  let found = null;
  for (let index = 0; index < 5 && !found?.by.length; index += 1) found = playWithAssistant(createMatch(index).replay);
  assert.ok(found.by.length > 0, "the assistant substitutes");
  assert.ok(found.by.every((value) => value === "assistant" || value === "keeper"), JSON.stringify(found.by));
});

function playWithAssistant(replay) {
  let switched = null;
  const by = [];
  const result = play(replay, {
    coach: ({ frameId }) => (frameId === 150 ? [{ side: "home", payload: { assistant: true } }] : []),
    onFrame: (snapshot) => {
      if (switched == null && snapshot.substitutions.home.auto) switched = snapshot.frameId;
      snapshot.substitutions.home.made
        .filter((record) => record.frameId === snapshot.frameId)
        .forEach((record) => by.push(record.by));
      assert.ok(
        snapshot.substitutions.away.made.every((record) => record.by === "keeper"),
        "the other side has no assistant",
      );
      if (snapshot.frameId < 150) assert.equal(snapshot.substitutions.home.made.length, 0);
    },
  });
  assert.equal(switched, 150, "the switch needs no stoppage");
  assert.equal(result.applied.length, 1);
  const replayed = replayMatch({ ...replay, commands: result.applied }, { keepTimeline: false });
  assert.deepEqual(replayed.frameHashes, result.hashes);
  return { by };
}

// ---------------------------------------------------------------------------
// TH6, NR5
// ---------------------------------------------------------------------------

test("TH6: clients get the bench without ratings, AI profile, skills or stored instructions", () => {
  const { replay } = createMatch(0, {
    prepare: (home) => {
      home.playerInstructions = { [home.bench[3].userPlayerId]: { pressing: "press_more" } };
    },
  });
  let snapshot = null;
  play(replay, { stopAfterFrame: 3, onFrame: (frame) => (snapshot = frame) });
  assert.ok(snapshot.substitutions.home.bench[3].instructions);
  const client = toClientMatchSnapshot(snapshot);
  assert.notEqual(client.substitutions, snapshot.substitutions);
  for (const side of ["home", "away"]) {
    const state = client.substitutions[side];
    assert.deepEqual(
      Object.keys(state).sort(),
      ["auto", "bench", "lastWindowFrameId", "made", "off", "subWindowsAllowed", "subWindowsUsed", "subsAllowed", "subsUsed"],
    );
    assert.equal(state.bench.length, 7);
    state.bench.forEach((player, index) => {
      assert.deepEqual(
        Object.keys(player).sort(),
        ["name", "ovr", "playerId", "position", "positions", "shortName", "slug", "stamina", "userPlayerId"],
      );
      const full = snapshot.substitutions[side].bench[index];
      assert.equal(player.userPlayerId, full.userPlayerId);
      assert.equal(player.stamina, full.stats.stamina);
      assert.equal(player.position, full.positions[0].position);
      assert.ok(player.ovr > 30 && player.ovr < 100);
    });
  }
  assert.ok(snapshot.substitutions.home.bench[0].stats, "the engine's snapshot keeps the card data");
  // A snapshot of a match without a bench gets no field.
  const { substitutions: _dropped, ...plain } = snapshot;
  assert.equal("substitutions" in toClientMatchSnapshot(plain), false);
  assert.equal(sub.toClientSubstitutions(null), null);
  // A stored match (campaign start, reset) goes out without its benches.
  const stored = withoutCoachOrders({ homeLineup: [], awayLineup: [], homeBench: [{ userPlayerId: 1 }], awayBench: null });
  assert.deepEqual([stored.homeBench, stored.awayBench], [undefined, undefined]);
  assert.equal("homeBench" in withoutCoachOrders({ homeLineup: [], awayLineup: [] }), false);
});

test("NR5: the appearance and the result are earned by the minute up to 45; what he did counts in full", () => {
  const base = { played: true, result: "win", goals: 0, assists: 0, saves: 0, cleanSheet: true, position: "CB", seed: 7 };
  const full = computeMatchExp(base);
  assert.equal(computeMatchExp({ ...base, minutesPlayed: 90 }), full);
  assert.equal(computeMatchExp({ ...base, minutesPlayed: 45 }), full, "45 minutes are a full appearance");
  const half = computeMatchExp({ ...base, minutesPlayed: 22.5 });
  const cameo = computeMatchExp({ ...base, minutesPlayed: 1 });
  const bench = computeMatchExp({ ...base, played: false });
  assert.ok(full > half && half > cameo && cameo > bench, JSON.stringify({ full, half, cameo, bench }));
  assert.ok(cameo - bench <= 3, "a minute on the pitch is worth little more than the bench");
  // A goal is a goal, however short the appearance.
  const scorer = computeMatchExp({ ...base, minutesPlayed: 5, goals: 1 }) - computeMatchExp({ ...base, minutesPlayed: 5 });
  const fullScorer = computeMatchExp({ ...base, goals: 1 }) - full;
  assert.ok(Math.abs(scorer - fullScorer) <= 1);
  // The clean sheet needs 45 minutes.
  const noSheet = { ...base, cleanSheet: false };
  assert.ok(computeMatchExp({ ...base, minutesPlayed: 44 }) < computeMatchExp({ ...base, minutesPlayed: 45 }) - 5);
  assert.equal(computeMatchExp({ ...noSheet, minutesPlayed: 0, result: "loss" }), bench);
});

test("NR3: a change in added time of the first half counts from 45:00", () => {
  const player = (userPlayerId) => ({ userPlayerId });
  const seconds = sub.getSecondsPlayed({
    second: 246,
    homePlayers: [player(1), player(12)],
    awayPlayers: [],
    substitutions: {
      home: { made: [{ offId: 2, onId: 12, minute: 45, second: 125 }], off: [player(2)] },
      away: { made: [], off: [] },
    },
  });
  assert.equal(seconds.get(1), 240);
  assert.equal(seconds.get(2), 120);
  assert.equal(seconds.get(12), 120);
});
