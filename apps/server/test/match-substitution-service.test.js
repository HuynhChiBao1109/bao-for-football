/**
 * logic.md 7.9 LA / TH: substitutions through MatchService (plan.md 44.4, 44.7):
 * the order is accepted, waits for a stoppage, is applied and announced; the
 * replay log reproduces the match; an order is refused with its reason, replaced,
 * cancelled, and dropped when it no longer fits; the bench never leaves the
 * server as it is stored.
 *
 * No database and no Redis: the fakes of test/match-commands.test.js.
 * Run: node --test test/match-substitution-service.test.js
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
const { MatchService } = src("modules/match/match.service.ts");
const { EMatchStatus, EMatchEvent } = src("modules/match/enums");
const { createBatchMatchup } = src("modules/match/simulation-lab/sim-batch.ts");
const { replayMatch, hashMatchSnapshot } = src("modules/match/simulation-lab/sim-runner.ts");
const { prepareMatchKickoffLineups } = src("modules/match/match-simulation.util.ts");

const MATCH_ID = 42;
const HOME_COACH = { id: 1 };
const AWAY_COACH = { id: 2 };

function createInMemoryRedis() {
  const store = new Map();
  return {
    getJson: async (key) => (store.has(key) ? JSON.parse(store.get(key)) : null),
    setJson: async (key, value) => store.set(key, JSON.stringify(value)),
    del: async (key) => store.delete(key),
  };
}

/** A running match of two coached sim teams, each with a bench of seven. */
function createHarness(options = {}) {
  const { home, away } = createBatchMatchup({ matches: 1, seed: 20261216, subs: true }, 0);
  options.prepare?.(home, away);
  const kickoff = prepareMatchKickoffLineups(home, away);
  const homeTeam = { id: 1, userId: 1, teamName: "Home" };
  const awayTeam = { id: 2, userId: 2, teamName: "Away" };
  const match = {
    id: MATCH_ID,
    homeTeamId: 1,
    awayTeamId: 2,
    homeTeam,
    awayTeam,
    status: EMatchStatus.IN_PROGRESS,
    currentMinute: 0,
    clockSeconds: 0,
    homeScore: 0,
    awayScore: 0,
    homeLineup: [],
    awayLineup: [],
    homeBench: null,
    awayBench: null,
    timeline: [],
    latestSnapshot: null,
    replayLog: null,
  };
  const repository = {
    findMatchById: async () => ({ ...match }),
    findTeamById: async (id) => (id === 1 ? homeTeam : awayTeam),
    resetMatchProgress: async (_id, lineups) => {
      match.homeLineup = lineups.homeLineup;
      match.awayLineup = lineups.awayLineup;
      match.homeBench = lineups.homeBench ?? null;
      match.awayBench = lineups.awayBench ?? null;
      match.replayLog = null;
    },
    update: async (_id, payload) => Object.assign(match, payload),
    updateTeamTactics: async () => undefined,
    saveEvents: async () => undefined,
  };
  const redis = createInMemoryRedis();
  const packets = [];
  const service = new MatchService(
    repository,
    { emitToRoom: (packet) => packets.push(packet) },
    redis,
    {},
  );
  service.buildKickoffLineups = async () => ({
    ...kickoff,
    homeBench: options.noBench ? [] : sub.selectMatchBench(home, kickoff.homeLineup),
    awayBench: options.noBench ? [] : sub.selectMatchBench(away, kickoff.awayLineup),
  });
  service.awardPlayerExp = async () => [];
  // A fixed seed: the tests below look for a stoppage, a foul, the final whistle.
  service.createSimulationSeed = () => 987654321;
  const runtime = () => redis.getJson(`match:${MATCH_ID}:runtime`);
  const replayLog = () => redis.getJson(`match:${MATCH_ID}:replay`);
  return { service, redis, match, packets, runtime, replayLog, home, away };
}

/** Ticks until `until(tick)` is true (the tick is returned) or `limit` frames passed. */
async function tickUntil(service, until, limit = 900) {
  for (let count = 0; count < limit; count += 1) {
    const tick = await service.getNextTick(MATCH_ID, { emitSocket: true });
    if (until(tick)) return tick;
    if (tick.snapshot.highlight?.event === EMatchEvent.MATCH_END) return null;
  }
  return null;
}

/** An order of `side`: the first player with `role` off, the first fitting bench player on. */
function orderOf(state, side, role) {
  const lineups = sideLineups(state);
  const off = lineups[side].find((player) => player.role === role && player.card !== "red");
  const bench = lineups.substitutions[side].bench;
  const on = bench.find((player) => sub.canTakeSlot(bench, player, off.role) === "ok");
  return { offUserPlayerId: off.userPlayerId, onUserPlayerId: on.userPlayerId };
}

function sideLineups(state) {
  const latest = state.latestSnapshot;
  return {
    home: latest ? latest.homePlayers : state.homeLineup,
    away: latest ? latest.awayPlayers : state.awayLineup,
    substitutions: latest ? latest.substitutions : state.substitutions,
  };
}

const inPlay = (tick) => sub.getSubstitutionStoppage(tick.snapshot) === null;

test("TC1 / LA1 / TH5: accepted now, applied at the next stoppage, announced before the frame, recorded for the replay", async () => {
  const { service, packets, runtime, replayLog, match } = createHarness();
  const reset = await service.resetMatch(MATCH_ID);
  assert.equal(reset.homeBench, undefined, "TH6: the stored bench is not in the answer");
  assert.equal(match.homeBench.length, 7, "GD1: it is stored with the lineups");
  const kickoffState = await runtime();
  assert.equal(kickoffState.substitutions.home.bench.length, 7);
  assert.equal(kickoffState.substitutions.home.auto, false, "HM1: a coached side has no AI coach");
  assert.equal(kickoffState.substitutions.away.auto, false);
  assert.equal((await replayLog()).substitutions.away.bench.length, 7, "LA4: the replay log starts with the benches");

  // Before the first frame the coach already reads his bench.
  const beforeKickoff = await service.getById(MATCH_ID, HOME_COACH);
  assert.equal(beforeKickoff.substitutions.home.bench.length, 7);
  assert.equal(beforeKickoff.homeBench, undefined);
  assert.deepEqual(beforeKickoff.pendingSubstitutions, []);

  let frames = 0;
  await tickUntil(service, (tick) => (frames += 1) >= 25 && inPlay(tick));
  const state = await runtime();
  const order = orderOf(state, "home", "ST");
  packets.length = 0;
  const receipt = await service.submitSubstitution(MATCH_ID, HOME_COACH, order);
  assert.deepEqual(
    [receipt.type, receipt.side, receipt.teamId, receipt.applyAt, receipt.acceptedFrameId],
    ["substitution", "home", 1, "dead_ball", state.latestSnapshot.frameId + 1],
  );
  assert.deepEqual(receipt.payload, order);
  assert.equal(receipt.replacedCommandIds, undefined);
  const accepted = packets.find((packet) => packet.event === "match:command_accepted");
  assert.equal(accepted.roomId, "user:1");
  assert.equal(accepted.data.commandId, receipt.commandId);

  // GET /matches/:id: the coach sees his waiting order, the other coach does not.
  const mine = await service.getById(MATCH_ID, HOME_COACH);
  assert.deepEqual(mine.pendingSubstitutions, [{ commandId: receipt.commandId, ...order }]);
  assert.deepEqual((await service.getById(MATCH_ID, AWAY_COACH)).pendingSubstitutions, []);
  assert.deepEqual(Object.keys(mine.substitutions.home.bench[0]).sort(), [
    "name", "ovr", "playerId", "position", "positions", "shortName", "slug", "stamina", "userPlayerId",
  ]);
  assert.equal(mine.latestSnapshot.substitutions.home.bench[0].stats, undefined, "TH6: the snapshot too");

  // It waits while the ball is in play.
  packets.length = 0;
  let waited = 0;
  const applied = await tickUntil(service, (tick) => {
    if (tick.appliedCommands.length) return true;
    waited += 1;
    assert.equal(tick.snapshot.substitutions.home.subsUsed, 0);
    return false;
  });
  assert.ok(applied, "a stoppage came");
  assert.ok(waited >= 1, "not applied at the next tick like a tactics command");
  const frameId = applied.snapshot.frameId;
  assert.deepEqual(
    applied.appliedCommands.map(({ id, type, frameId: stamped }) => ({ id, type, stamped })),
    [{ id: receipt.commandId, type: "substitution", stamped: frameId }],
  );
  assert.deepEqual(applied.droppedCommands, []);
  const home = applied.snapshot.homePlayers;
  assert.ok(home.some((player) => player.userPlayerId === order.onUserPlayerId));
  assert.ok(!home.some((player) => player.userPlayerId === order.offUserPlayerId));
  assert.equal(applied.snapshot.substitutions.home.subsUsed, 1);

  // TH5: command_applied, then the substitution, then the frame.
  const appliedPacket = packets.find((packet) => packet.event === "match:command_applied");
  assert.equal(appliedPacket.roomId, `match:${MATCH_ID}`);
  assert.equal(appliedPacket.data.commandId, receipt.commandId);
  const announced = packets.filter((packet) => packet.event === "match:substitution");
  assert.equal(announced.length, 1);
  assert.equal(announced[0].roomId, `match:${MATCH_ID}`);
  assert.deepEqual(
    {
      frameId: announced[0].data.frameId,
      side: announced[0].data.side,
      by: announced[0].data.by,
      window: announced[0].data.window,
      off: announced[0].data.off.id,
      on: announced[0].data.on.id,
      subsUsed: announced[0].data.subsUsed,
      subWindowsUsed: announced[0].data.subWindowsUsed,
    },
    {
      frameId,
      side: "home",
      by: "coach",
      window: 1,
      off: order.offUserPlayerId,
      on: order.onUserPlayerId,
      subsUsed: 1,
      subWindowsUsed: 1,
    },
  );
  assert.ok(announced[0].data.off.name && announced[0].data.on.name);
  const snapshotPackets = packets.filter((packet) => packet.event === "match:snapshot");
  const framePacket = snapshotPackets.at(-1);
  assert.ok(packets.indexOf(appliedPacket) < packets.indexOf(announced[0]));
  assert.ok(packets.indexOf(announced[0]) < packets.indexOf(framePacket));
  // TH6: the frame sent to clients carries the trimmed bench.
  const sent = framePacket.data.snapshot ?? framePacket.data;
  assert.equal(sent.substitutions.home.bench.length, 6);
  assert.equal(sent.substitutions.home.bench[0].stats, undefined);
  assert.equal(sent.substitutions.home.made[0].onId, order.onUserPlayerId);

  // LA4: kick-off state + the command reproduce the live frame.
  const log = await replayLog();
  assert.deepEqual(
    log.commands.map(({ type, side, frameId: stamped, payload }) => ({ type, side, stamped, payload })),
    [{ type: "substitution", side: "home", stamped: frameId, payload: order }],
  );
  assert.deepEqual(match.replayLog, log, "the database copy follows");
  const replayed = replayMatch(log, { maxFrames: frameId + 1, keepTimeline: false });
  assert.equal(replayed.frameHashes[frameId], hashMatchSnapshot(applied.snapshot));
  assert.deepEqual((await service.getById(MATCH_ID, HOME_COACH)).pendingSubstitutions, []);
});

test("LA6 / TN7 / TC17–TC26: refusals carry their reason; a new order replaces; a waiting one is cancelled", async () => {
  const { service, packets, runtime } = createHarness();
  await service.resetMatch(MATCH_ID);
  let frames = 0;
  await tickUntil(service, (tick) => (frames += 1) >= 12 && inPlay(tick));
  const state = await runtime();
  const lineups = sideLineups(state);
  const bench = lineups.substitutions.home.bench;
  const keeper = lineups.home.find((player) => player.role === "GK");
  const striker = lineups.home.find((player) => player.role === "ST");
  const benchKeeper = bench.find(sub.isKeeperCard);
  const outfield = bench.filter((player) => !sub.isKeeperCard(player));
  const send = (payload, user = HOME_COACH) => service.submitSubstitution(MATCH_ID, user, payload);
  const refused = (reason, status = 400) => (error) =>
    error.getStatus() === status && error.rejection.reason === reason && error.rejection.message.length > 0;

  // TC36: an instruction for a player who still sits on the bench is refused, as before.
  await assert.rejects(
    service.submitCommand(MATCH_ID, HOME_COACH, {
      type: "instructions",
      payload: { userPlayerId: outfield[0].userPlayerId, instructions: { passing: "safe" } },
    }),
    refused("invalid_payload"),
  );

  packets.length = 0;
  await assert.rejects(send({ offUserPlayerId: striker.userPlayerId }), refused("invalid_payload"));
  await assert.rejects(send({ offUserPlayerId: 7, onUserPlayerId: 7 }), refused("invalid_payload"));
  await assert.rejects(send({ offUserPlayerId: 999, onUserPlayerId: outfield[0].userPlayerId }), refused("player_not_on_pitch"));
  await assert.rejects(send({ offUserPlayerId: striker.userPlayerId, onUserPlayerId: 999 }), refused("player_not_on_bench"));
  // TC17: a player of the other team is not "on the pitch" for this coach.
  await assert.rejects(
    send({ offUserPlayerId: lineups.away[5].userPlayerId, onUserPlayerId: outfield[0].userPlayerId }),
    refused("player_not_on_pitch"),
  );
  await assert.rejects(send({ offUserPlayerId: keeper.userPlayerId, onUserPlayerId: outfield[0].userPlayerId }), refused("keeper_required"));
  await assert.rejects(send({ offUserPlayerId: striker.userPlayerId, onUserPlayerId: benchKeeper.userPlayerId }), refused("keeper_only_in_goal"));
  await assert.rejects(send({ offUserPlayerId: striker.userPlayerId, onUserPlayerId: outfield[0].userPlayerId }, { id: 99 }), refused("not_your_match"));
  const rejected = packets.filter((packet) => packet.event === "match:command_rejected");
  assert.deepEqual(
    rejected.map((packet) => [packet.roomId, packet.data.type, packet.data.reason]),
    [
      ["user:1", "substitution", "invalid_payload"],
      ["user:1", "substitution", "invalid_payload"],
      ["user:1", "substitution", "player_not_on_pitch"],
      ["user:1", "substitution", "player_not_on_bench"],
      ["user:1", "substitution", "player_not_on_pitch"],
      ["user:1", "substitution", "keeper_required"],
      ["user:1", "substitution", "keeper_only_in_goal"],
      ["user:99", "substitution", "not_your_match"],
    ],
  );
  assert.equal((await runtime()).commandQueue.pending.length, 0, "nothing was queued");

  // No frame cooldown between substitution orders; TC23: the same player off replaces.
  const others = lineups.home.filter((player) => player.role !== "GK" && player !== striker);
  const first = await send({ offUserPlayerId: striker.userPlayerId, onUserPlayerId: outfield[0].userPlayerId });
  const second = await send({ offUserPlayerId: others[0].userPlayerId, onUserPlayerId: outfield[1].userPlayerId });
  const third = await send({ offUserPlayerId: striker.userPlayerId, onUserPlayerId: outfield[2].userPlayerId });
  assert.deepEqual(third.replacedCommandIds, [first.commandId]);
  assert.equal(second.replacedCommandIds, undefined);
  let pending = (await service.getById(MATCH_ID, HOME_COACH)).pendingSubstitutions;
  assert.deepEqual(pending.map((item) => item.commandId), [second.commandId, third.commandId]);

  // TC8: used + waiting may not pass five.
  const more = [];
  for (let step = 0; step < 3; step += 1) {
    more.push(await send({ offUserPlayerId: others[1 + step].userPlayerId, onUserPlayerId: outfield[3 + step].userPlayerId }));
  }
  await assert.rejects(
    send({ offUserPlayerId: others[5].userPlayerId, onUserPlayerId: outfield[0].userPlayerId }),
    refused("no_substitutions_left"),
  );

  // TC25: cancel a waiting order; TC26: twice, or somebody else's, is not found.
  packets.length = 0;
  await assert.rejects(service.cancelCommand(MATCH_ID, AWAY_COACH, third.commandId), refused("command_not_found", 404));
  const cancelled = await service.cancelCommand(MATCH_ID, HOME_COACH, third.commandId);
  assert.deepEqual(cancelled, { matchId: MATCH_ID, commandId: third.commandId, type: "substitution", side: "home" });
  const notice = packets.find((packet) => packet.event === "match:command_cancelled");
  assert.equal(notice.roomId, "user:1");
  assert.equal(notice.data.commandId, third.commandId);
  await assert.rejects(service.cancelCommand(MATCH_ID, HOME_COACH, third.commandId), refused("command_not_found", 404));
  await assert.rejects(service.cancelCommand(MATCH_ID, { id: 99 }, second.commandId), refused("not_your_match"));
  pending = (await service.getById(MATCH_ID, HOME_COACH)).pendingSubstitutions;
  assert.deepEqual(pending.map((item) => item.commandId), [second.commandId, ...more.map((item) => item.commandId)]);
  // The place is free again.
  const again = await send({ offUserPlayerId: striker.userPlayerId, onUserPlayerId: outfield[2].userPlayerId });
  assert.ok(again.commandId);

  // All five go on in one stoppage: one of the three is used.
  const applied = await tickUntil(service, (tick) => tick.appliedCommands.length > 0);
  assert.equal(applied.appliedCommands.length, 5);
  const side = applied.snapshot.substitutions.home;
  assert.deepEqual([side.subsUsed, side.subWindowsUsed, side.bench.length], [5, 1, 2]);
  assert.equal(applied.snapshot.homePlayers.length, 11);
  // TC8 once more, now with nothing waiting.
  const left = applied.snapshot.homePlayers.find((player) => player.role !== "GK");
  await assert.rejects(
    send({ offUserPlayerId: left.userPlayerId, onUserPlayerId: side.bench.find((player) => !sub.isKeeperCard(player)).userPlayerId }),
    refused("no_substitutions_left"),
  );
});

test("TN9 / TC12 / LA7: an order whose player was sent off in the meantime is dropped, and the coach is told", async () => {
  const { service, redis, packets, runtime, replayLog } = createHarness();
  await service.resetMatch(MATCH_ID);
  // A foul outside the box: the next frame sets up the free kick (a stoppage).
  const foul = await tickUntil(
    service,
    (tick) =>
      tick.snapshot.highlight.event === EMatchEvent.FOUL &&
      sub.getSubstitutionStoppage(tick.snapshot)?.kind === "free_kick",
  );
  assert.ok(foul, "a foul in this match");
  const state = await runtime();
  const order = orderOf(state, "home", "ST");
  const receipt = await service.submitSubstitution(MATCH_ID, HOME_COACH, order);

  // The referee shows him the red card for that foul.
  state.commandQueue = (await runtime()).commandQueue;
  state.latestSnapshot.homePlayers = state.latestSnapshot.homePlayers.map((player) =>
    player.userPlayerId === order.offUserPlayerId ? { ...player, card: "red" } : player,
  );
  await redis.setJson(`match:${MATCH_ID}:runtime`, state);

  packets.length = 0;
  const tick = await service.getNextTick(MATCH_ID, { emitSocket: true });
  assert.deepEqual(tick.appliedCommands, []);
  assert.deepEqual(
    tick.droppedCommands.map(({ command, rejection }) => [command.id, command.frameId, rejection.reason]),
    [[receipt.commandId, tick.snapshot.frameId, "player_sent_off"]],
  );
  const side = tick.snapshot.substitutions.home;
  assert.deepEqual([side.subsUsed, side.subWindowsUsed, side.bench.length], [0, 0, 7], "nothing was used");
  assert.equal(tick.snapshot.homePlayers.length, 10, "he left with his red card");
  assert.ok(!tick.snapshot.homePlayers.some((player) => player.userPlayerId === order.onUserPlayerId));
  const dropped = packets.filter((packet) => packet.event === "match:command_rejected");
  assert.deepEqual(
    dropped.map((packet) => [packet.roomId, packet.data.commandId, packet.data.type, packet.data.reason]),
    [["user:1", receipt.commandId, "substitution", "player_sent_off"]],
  );
  assert.ok(dropped[0].data.message.length > 0);
  assert.equal(packets.filter((packet) => packet.event === "match:command_applied").length, 0);
  assert.equal(packets.filter((packet) => packet.event === "match:substitution").length, 0);
  assert.deepEqual((await replayLog()).commands, [], "a dropped command is not in the replay log");
  assert.equal((await runtime()).commandQueue.pending.length, 0);
  // The bench player is still available for another order.
  const other = tick.snapshot.homePlayers.find((player) => player.role !== "GK");
  const next = await service.submitSubstitution(MATCH_ID, HOME_COACH, {
    offUserPlayerId: other.userPlayerId,
    onUserPlayerId: order.onUserPlayerId,
  });
  assert.equal(next.type, "substitution");
});

test("TC10 / LA5 / TC30: an order still waiting at the final whistle is dropped; the assistant switch; a match without a bench", async () => {
  // The length of this match (the seed is fixed): the replay log played to the end.
  const probe = createHarness();
  await probe.service.resetMatch(MATCH_ID);
  const full = replayMatch(await probe.replayLog(), { keepTimeline: false });
  assert.equal(full.finished, true);
  const lastFrame = full.frameHashes.length - 1;

  const { service, packets, runtime, replayLog, match } = createHarness();
  await service.resetMatch(MATCH_ID);

  // LA5: the assistant is switched on before kick-off and off again a few frames later.
  const on = await service.submitSubstitution(MATCH_ID, AWAY_COACH, { assistant: true });
  assert.deepEqual([on.side, on.applyAt], ["away", "dead_ball"]);
  assert.deepEqual(on.payload, { assistant: true });
  const first = await service.getNextTick(MATCH_ID, { emitSocket: true });
  assert.equal(first.snapshot.substitutions.away.auto, false, "the first frame has no state to switch yet");
  const second = await service.getNextTick(MATCH_ID, { emitSocket: true });
  assert.deepEqual(second.appliedCommands.map((command) => command.id), [on.commandId]);
  assert.deepEqual(
    [second.snapshot.substitutions.away.auto, second.snapshot.substitutions.away.assistant, second.snapshot.substitutions.home.auto],
    [true, true, false],
  );
  const off = await service.submitSubstitution(MATCH_ID, AWAY_COACH, { assistant: false });
  const third = await service.getNextTick(MATCH_ID, { emitSocket: true });
  assert.deepEqual(third.appliedCommands.map((command) => command.id), [off.commandId]);
  assert.equal(third.snapshot.substitutions.away.auto, false);

  let latest = third;
  while (latest.snapshot.frameId < lastFrame - 1) {
    latest = await service.getNextTick(MATCH_ID, { emitSocket: false });
  }
  const order = orderOf(await runtime(), "home", "ST");
  const receipt = await service.submitSubstitution(MATCH_ID, HOME_COACH, order);
  packets.length = 0;
  const final = await service.getNextTick(MATCH_ID, { emitSocket: true });
  assert.equal(final.snapshot.highlight.event, EMatchEvent.MATCH_END);
  assert.deepEqual(final.appliedCommands, []);
  assert.deepEqual(
    final.droppedCommands.map(({ command, rejection }) => [command.id, rejection.reason]),
    [[receipt.commandId, "match_ended"]],
  );
  const notice = packets.find((packet) => packet.event === "match:command_rejected");
  assert.deepEqual([notice.roomId, notice.data.commandId, notice.data.reason], ["user:1", receipt.commandId, "match_ended"]);
  assert.equal((await runtime()).commandQueue.pending.length, 0);
  assert.equal(match.status, EMatchStatus.FINISHED);
  // The two assistant switches are the whole command log, and it replays the match.
  // logic.md 22.2 TK7: once the match is over only the database has it.
  const log = match.replayLog;
  assert.equal(await replayLog(), null);
  assert.deepEqual(log.commands.map((command) => command.id), [on.commandId, off.commandId]);
  assert.deepEqual(match.replayLog.commands.map((command) => command.id), [on.commandId, off.commandId]);
  const replayed = replayMatch(log, { keepTimeline: false });
  assert.equal(replayed.frameHashes.at(-1), hashMatchSnapshot(final.snapshot));
  // The stored match: the final state goes out trimmed, with nothing waiting.
  const stored = await service.getById(MATCH_ID, HOME_COACH);
  assert.equal(stored.substitutions.home.bench.length, 7);
  assert.equal(stored.substitutions.home.bench[0].stats, undefined);
  assert.equal(stored.homeBench, undefined);
  assert.deepEqual(stored.pendingSubstitutions, []);

  // TC30: without a bench there is no state, and an order is refused with the reason.
  const plain = createHarness({ noBench: true });
  await plain.service.resetMatch(MATCH_ID);
  assert.equal((await plain.runtime()).substitutions, undefined);
  assert.equal("substitutions" in (await plain.replayLog()), false);
  const tick = await plain.service.getNextTick(MATCH_ID, { emitSocket: true });
  assert.equal("substitutions" in tick.snapshot, false);
  await assert.rejects(
    plain.service.submitSubstitution(MATCH_ID, HOME_COACH, { offUserPlayerId: 103, onUserPlayerId: 120 }),
    (error) => error.getStatus() === 400 && error.rejection.reason === "no_bench",
  );
  await assert.rejects(
    plain.service.submitSubstitution(MATCH_ID, HOME_COACH, { assistant: true }),
    (error) => error.rejection.reason === "no_bench",
  );
  assert.equal((await plain.service.getById(MATCH_ID, HOME_COACH)).substitutions, null);
});
