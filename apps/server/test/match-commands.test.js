const path = require("node:path");
process.env.NODE_PATH = path.resolve(__dirname, "..");
require("node:module").Module._initPaths();
require("ts-node/register");

const test = require("node:test");
const assert = require("node:assert/strict");
const {
  MATCH_COMMAND_COOLDOWN_FRAMES,
  createMatchCommandQueue,
  enqueueMatchCommand,
  takeDueMatchCommands,
} = require("../src/modules/match/match-commands.util.ts");
const { MatchService } = require("../src/modules/match/match.service.ts");
const { MatchGateway } = require("../src/modules/match/match.gateway.ts");
const { EMatchStatus } = require("../src/modules/match/enums");
const { createBatchMatchup } = require("../src/modules/match/simulation-lab/sim-batch.ts");
const {
  replayMatch,
  hashMatchSnapshot,
} = require("../src/modules/match/simulation-lab/sim-runner.ts");
const { prepareMatchKickoffLineups } = require("../src/modules/match/match-simulation.util.ts");

// plan.md 2.1: every coach command goes through one queue. It is checked when
// received, applied at the start of the next tick, and the coach is told when
// it was accepted, refused (with a reason) and applied (with the frame).

const TACTICS = {
  mentality: "ultra_attacking",
  defensiveWidth: 9,
  defensiveDepth: 10,
  buildUpPlay: "counter_attack",
  chanceCreation: "long_ball",
  attackingWidth: 10,
  playersInBox: 10,
  corners: 5,
  freeKicks: 5,
};

function tacticsCommand(side = "home", id = "c1") {
  return { id, type: "tactics", side, payload: TACTICS };
}

test("a queued command waits for the next tick and is stamped with that frame", () => {
  const accepted = enqueueMatchCommand(null, tacticsCommand(), 30);
  assert.equal(accepted.ok, true);
  assert.equal(accepted.queued.acceptedFrameId, 30);
  assert.equal(accepted.queue.pending.length, 1);

  const { queue, commands } = takeDueMatchCommands(accepted.queue, null, 31);
  assert.deepEqual(commands, [
    { id: "c1", type: "tactics", side: "home", payload: TACTICS, frameId: 31 },
  ]);
  assert.equal(queue.pending.length, 0);
  // The rate-limit memory survives the application.
  assert.equal(queue.lastAcceptedFrame["home:tactics"], 30);
});

test("one command per type and side every 5 ticks; other sides are independent", () => {
  let queue = createMatchCommandQueue();
  queue = enqueueMatchCommand(queue, tacticsCommand("home", "a"), 100).queue;

  const tooSoon = enqueueMatchCommand(queue, tacticsCommand("home", "b"), 103);
  assert.equal(tooSoon.ok, false);
  assert.equal(tooSoon.rejection.reason, "rate_limited");
  assert.equal(tooSoon.rejection.retryAfterFrames, 2);

  const otherSide = enqueueMatchCommand(queue, tacticsCommand("away", "c"), 103);
  assert.equal(otherSide.ok, true);

  const later = enqueueMatchCommand(
    queue,
    tacticsCommand("home", "d"),
    100 + MATCH_COMMAND_COOLDOWN_FRAMES,
  );
  assert.equal(later.ok, true);
});

test("several due commands apply in acceptance order", () => {
  let queue = enqueueMatchCommand(null, tacticsCommand("away", "first"), 10).queue;
  queue = enqueueMatchCommand(queue, tacticsCommand("home", "second"), 10).queue;
  const { commands } = takeDueMatchCommands(queue, null, 10);
  assert.deepEqual(
    commands.map(({ id, frameId }) => ({ id, frameId })),
    [
      { id: "first", frameId: 10 },
      { id: "second", frameId: 10 },
    ],
  );
});

// ---------------------------------------------------------------------------
// Through MatchService
// ---------------------------------------------------------------------------

function createInMemoryRedis() {
  const store = new Map();
  return {
    getJson: async (key) => (store.has(key) ? JSON.parse(store.get(key)) : null),
    setJson: async (key, value) => store.set(key, JSON.stringify(value)),
    del: async (key) => store.delete(key),
  };
}

function createHarness() {
  const { home, away } = createBatchMatchup({ matches: 1, seed: 20261216 }, 0);
  const kickoff = prepareMatchKickoffLineups(home, away);
  const homeTeam = { id: 1, userId: 1, teamName: "Home" };
  const awayTeam = { id: 2, userId: 2, teamName: "Away" };
  const match = {
    id: 42,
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
    timeline: [],
    latestSnapshot: null,
    replayLog: null,
  };
  const teamWrites = [];
  const repository = {
    findMatchById: async () => ({ ...match }),
    findTeamById: async (id) => (id === 1 ? homeTeam : awayTeam),
    resetMatchProgress: async (_id, lineups) => {
      match.homeLineup = lineups.homeLineup;
      match.awayLineup = lineups.awayLineup;
      match.replayLog = null;
    },
    update: async (_id, payload) => Object.assign(match, payload),
    updateTeamTactics: async (teamId, payload) => teamWrites.push({ teamId, payload }),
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
  service.buildKickoffLineups = async () => kickoff;
  service.awardPlayerExp = async () => [];
  return { service, redis, match, packets, teamWrites };
}

async function playFrames(service, count) {
  let tick = null;
  for (let index = 0; index < count; index += 1) {
    tick = await service.getNextTick(42, { emitSocket: true });
  }
  return tick;
}

test("POST /commands: accepted now, applied at the next tick, recorded for replay", async () => {
  const { service, redis, match, packets, teamWrites } = createHarness();
  await service.resetMatch(42);
  const before = await playFrames(service, 12);

  const receipt = await service.submitCommand(42, { id: 1 }, { type: "tactics", payload: TACTICS });
  assert.equal(receipt.type, "tactics");
  assert.equal(receipt.side, "home");
  assert.equal(receipt.teamId, 1);
  assert.equal(receipt.applyAt, "next_tick");
  assert.equal(receipt.acceptedFrameId, 12);
  assert.equal(receipt.payload.mentality, "ultra_attacking");
  assert.equal(teamWrites.length, 1, "the team keeps the new tactics");

  const accepted = packets.find((packet) => packet.event === "match:command_accepted");
  assert.equal(accepted.roomId, "user:1");
  assert.equal(accepted.data.commandId, receipt.commandId);

  // Not applied until the next frame is generated.
  const runtime = await redis.getJson("match:42:runtime");
  assert.equal(runtime.commandQueue.pending.length, 1);
  assert.deepEqual(
    runtime.latestSnapshot.homePlayers.map((player) => player.teamTactics),
    before.snapshot.homePlayers.map((player) => player.teamTactics),
  );

  packets.length = 0;
  const applied = await service.getNextTick(42, { emitSocket: true });
  assert.equal(applied.snapshot.frameId, 12);
  assert.deepEqual(
    applied.appliedCommands.map(({ id, frameId }) => ({ id, frameId })),
    [{ id: receipt.commandId, frameId: 12 }],
  );
  assert.ok(
    applied.snapshot.homePlayers.every(
      (player, index) =>
        JSON.stringify(player.teamTactics) !==
        JSON.stringify(before.snapshot.homePlayers[index].teamTactics),
    ),
    "frame 12 already plays with the new tactics",
  );
  assert.deepEqual(
    applied.snapshot.awayPlayers.map((player) => player.teamTactics),
    before.snapshot.awayPlayers.map((player) => player.teamTactics),
  );

  const appliedPacket = packets.find((packet) => packet.event === "match:command_applied");
  assert.equal(appliedPacket.roomId, "match:42");
  assert.equal(appliedPacket.data.commandId, receipt.commandId);
  assert.equal(appliedPacket.data.frameId, 12);
  // Sent before the frame it applies to.
  assert.ok(
    packets.indexOf(appliedPacket) <
      packets.findIndex((packet) => packet.event === "match:snapshot"),
  );

  const afterRuntime = await redis.getJson("match:42:runtime");
  assert.equal(afterRuntime.commandQueue.pending.length, 0);
  const replay = await redis.getJson("match:42:replay");
  assert.deepEqual(
    replay.commands.map(({ type, side, frameId }) => ({ type, side, frameId })),
    [{ type: "tactics", side: "home", frameId: 12 }],
  );
  assert.deepEqual(match.replayLog, replay, "the database copy follows");

  // The replay log reproduces the live frames up to here.
  const replayed = replayMatch(replay, { maxFrames: 13 });
  assert.equal(hashMatchSnapshot(replayed.timeline[12]), hashMatchSnapshot(applied.snapshot));
});

test("refused commands are not queued and the coach gets the reason", async () => {
  const { service, redis, packets } = createHarness();
  await service.resetMatch(42);
  await playFrames(service, 3);

  await service.submitCommand(42, { id: 1 }, { type: "tactics", payload: TACTICS });
  await assert.rejects(
    service.submitCommand(42, { id: 1 }, { type: "tactics", payload: TACTICS }),
    (error) => error.getStatus() === 429 && error.rejection.reason === "rate_limited",
  );
  await assert.rejects(
    service.submitCommand(42, { id: 1 }, { type: "teleport", payload: {} }),
    (error) => error.getStatus() === 400 && error.rejection.reason === "unsupported_type",
  );
  await assert.rejects(
    service.submitCommand(42, { id: 1 }, { type: "tactics", payload: ["ultra_attacking"] }),
    (error) => error.rejection.reason === "invalid_payload",
  );
  await assert.rejects(
    service.submitCommand(42, { id: 99 }, { type: "tactics", payload: TACTICS }),
    (error) => error.rejection.reason === "not_your_match",
  );

  const runtime = await redis.getJson("match:42:runtime");
  assert.equal(runtime.commandQueue.pending.length, 1, "only the first command is queued");
  const rejected = packets.filter((packet) => packet.event === "match:command_rejected");
  assert.deepEqual(
    rejected.map((packet) => [packet.roomId, packet.data.reason]),
    [
      ["user:1", "rate_limited"],
      ["user:1", "unsupported_type"],
      ["user:1", "invalid_payload"],
      ["user:99", "not_your_match"],
    ],
  );
  assert.equal(rejected[0].data.retryAfterFrames, MATCH_COMMAND_COOLDOWN_FRAMES);

  // The away coach is rate limited separately.
  const away = await service.submitCommand(42, { id: 2 }, { type: "tactics", payload: TACTICS });
  assert.equal(away.side, "away");
});

test("PATCH /tactics stays an alias of a tactics command", async () => {
  const { service, redis } = createHarness();
  await service.resetMatch(42);
  const result = await service.updateTactics(42, { id: 2 }, { mentality: "defensive" });
  assert.equal(result.side, "away");
  assert.equal(result.teamId, 2);
  assert.equal(result.mentality, "defensive");
  assert.equal(result.type, "tactics");
  const runtime = await redis.getJson("match:42:runtime");
  assert.equal(runtime.commandQueue.pending[0].payload.mentality, "defensive");
});

test("match:command socket message answers in the ack", async () => {
  const { service } = createHarness();
  await service.resetMatch(42);
  const gateway = new MatchGateway(service);
  const client = { data: { claims: { id: 1, userName: "coach", isAdmin: false } } };

  const ok = await gateway.handleCommand(
    { matchId: "42", type: "tactics", payload: TACTICS },
    client,
  );
  assert.equal(ok.ok, true);
  assert.equal(ok.side, "home");
  assert.equal(ok.applyAt, "next_tick");

  const limited = await gateway.handleCommand(
    { matchId: 42, type: "tactics", payload: TACTICS },
    client,
  );
  assert.deepEqual(
    { ok: limited.ok, reason: limited.reason },
    { ok: false, reason: "rate_limited" },
  );

  const anonymous = await gateway.handleCommand({ matchId: 42, type: "tactics" }, { data: {} });
  assert.equal(anonymous.reason, "unauthorized");
});
