const path = require("node:path");
process.env.NODE_PATH = path.resolve(__dirname, "..");
require("node:module").Module._initPaths();
require("ts-node/register");

const test = require("node:test");
const assert = require("node:assert/strict");
const { MatchService } = require("../src/modules/match/match.service.ts");
const { EMatchEvent, EMatchStatus } = require("../src/modules/match/enums");
const { appendMatchHistory, buildEngineHistory } = require("../src/modules/match/match-history.util.ts");
const { createBatchMatchup } = require("../src/modules/match/simulation-lab/sim-batch.ts");
const {
  createSimReplay,
  hashMatchSnapshot,
  replayMatch,
} = require("../src/modules/match/simulation-lab/sim-runner.ts");
const {
  generateNextMatchTick,
  prepareMatchKickoffLineups,
} = require("../src/modules/match/match-simulation.util.ts");
const { extractPositionState } = require("../src/modules/match/match-snapshot.util.ts");

// plan.md Phase 0.2: the same seed + the same coach commands must give the
// same match, and a command must change only what comes after it.

const BATCH = { matches: 1, seed: 20261216 };
const COMMAND_FRAME = 120;
const AGGRESSIVE_TACTICS = {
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

function baseReplay(commands = []) {
  const { home, away, simulationSeed } = createBatchMatchup(BATCH, 0);
  return createSimReplay({ home, away, simulationSeed, commands });
}

function firstDifference(left, right) {
  const length = Math.max(left.length, right.length);
  for (let index = 0; index < length; index += 1) {
    if (left[index] !== right[index]) return index;
  }
  return -1;
}

const reference = replayMatch(baseReplay(), { keepTimeline: false });

test("the same seed and lineups replay to an identical match, frame by frame", () => {
  const again = replayMatch(baseReplay(), { keepTimeline: false });

  assert.equal(reference.finished, true);
  assert.ok(reference.frameHashes.length > 300);
  assert.deepEqual(again.frameHashes, reference.frameHashes);
});

test("a frame that has been stored as JSON plays on like the one in memory", () => {
  // A key that is there but undefined is gone after JSON: it must not overwrite anything either.
  const intent = { playerId: 1, runType: "SUPPORT", midfieldDuty: undefined };
  const snapshot = structuredClone(replayMatch(baseReplay()).timeline[30]);
  snapshot.homePlayers[5].attackingIntent = intent;
  const [kept] = extractPositionState(snapshot).attackingIntents.filter((item) => item.playerId === 1);
  assert.deepEqual(Object.keys(kept), ["playerId", "runType"]);

  for (const index of [2, 5]) {
    const { home, away, simulationSeed } = createBatchMatchup({ matches: 999, seed: BATCH.seed }, index);
    const replay = createSimReplay({ home, away, simulationSeed });
    const hashes = [];
    let light = [];
    let latest = null;
    let lineups = { homeLineup: replay.homeLineup, awayLineup: replay.awayLineup };
    for (let frame = 0; frame < 4_000; frame += 1) {
      const result = generateNextMatchTick({
        previousTicks: buildEngineHistory(light, latest),
        ...lineups,
        homeTeamId: replay.homeTeamId,
        simulationSeed: replay.simulationSeed,
      });
      if (latest) light = appendMatchHistory(light, latest);
      hashes.push(hashMatchSnapshot(result.snapshot));
      latest = JSON.parse(JSON.stringify(result.snapshot));
      light = JSON.parse(JSON.stringify(light));
      lineups = { homeLineup: latest.homePlayers, awayLineup: latest.awayPlayers };
      if (result.event.event === EMatchEvent.MATCH_END) break;
    }
    assert.equal(firstDifference(hashes, replayMatch(replay, { keepTimeline: false }).frameHashes), -1);
  }
});

test("a different simulation seed produces a different match", () => {
  const replay = baseReplay();
  const other = replayMatch(
    { ...replay, simulationSeed: replay.simulationSeed + 1 },
    { keepTimeline: false },
  );

  assert.notEqual(firstDifference(other.frameHashes, reference.frameHashes), -1);
});

test("a coach command changes only the frames from the one it is stamped for", () => {
  const command = {
    type: "tactics",
    frameId: COMMAND_FRAME,
    side: "home",
    payload: AGGRESSIVE_TACTICS,
  };
  const commanded = replayMatch(baseReplay([command]));
  const divergence = firstDifference(commanded.frameHashes, reference.frameHashes);

  assert.deepEqual(
    commanded.frameHashes.slice(0, COMMAND_FRAME),
    reference.frameHashes.slice(0, COMMAND_FRAME),
    "frames before the command must not change: nothing is pre-simulated",
  );
  assert.ok(divergence >= COMMAND_FRAME, `diverged at ${divergence}`);

  const frame = commanded.timeline[COMMAND_FRAME];
  const before = commanded.timeline[COMMAND_FRAME - 1];
  assert.ok(
    frame.homePlayers.every(
      (player, index) =>
        JSON.stringify(player.teamTactics) !==
        JSON.stringify(before.homePlayers[index].teamTactics),
    ),
    "the frame the command is stamped for already carries the new tactics",
  );
  assert.deepEqual(
    frame.awayPlayers.map((player) => player.teamTactics),
    before.awayPlayers.map((player) => player.teamTactics),
    "the opponent's tactics are untouched",
  );
});

// ---------------------------------------------------------------------------
// End to end through MatchService: live ticks + a live tactics change must be
// reproducible from the replay log the service records.
// ---------------------------------------------------------------------------

const RUNTIME_KEY = "match:42:runtime";
const REPLAY_KEY = "match:42:replay";

function createInMemoryRedis() {
  const store = new Map();
  // Same JSON round trip as the real RedisService.
  return {
    getJson: async (key) => (store.has(key) ? JSON.parse(store.get(key)) : null),
    setJson: async (key, value) => store.set(key, JSON.stringify(value)),
    del: async (key) => store.delete(key),
    byteLength: (key) => Buffer.byteLength(store.get(key) ?? ""),
  };
}

function createServiceHarness() {
  const { home, away } = createBatchMatchup(BATCH, 0);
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
  const updates = [];
  const repository = {
    findMatchById: async () => ({ ...match }),
    findTeamById: async (id) => (id === 1 ? homeTeam : awayTeam),
    resetMatchProgress: async (_id, lineups) => {
      match.homeLineup = lineups.homeLineup;
      match.awayLineup = lineups.awayLineup;
      match.replayLog = null;
    },
    update: async (_id, payload) => {
      updates.push(payload);
      Object.assign(match, payload);
    },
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
  service.buildKickoffLineups = async () => kickoff;
  // Determinism only: player EXP (logic.md 5.8) has its own tests and needs
  // repository calls this fake does not provide.
  service.awardPlayerExp = async () => [];
  return { service, redis, match, updates, packets };
}

test("light engine history gives exactly the same match as the full timeline", () => {
  const command = {
    type: "tactics",
    frameId: COMMAND_FRAME,
    side: "home",
    payload: AGGRESSIVE_TACTICS,
  };
  const light = replayMatch(baseReplay([command]), { keepTimeline: false });
  const full = replayMatch(baseReplay([command]), { keepTimeline: false, history: "full" });

  assert.equal(light.finished, true);
  assert.deepEqual(light.frameHashes, full.frameHashes);
});

test("trimmed history stays small and keeps every frame the engine can read", () => {
  const timeline = replayMatch(baseReplay()).timeline;
  let history = [];
  let longest = 0;
  timeline.forEach((snapshot) => {
    history = appendMatchHistory(history, snapshot);
    longest = Math.max(longest, history.length);
    // The latest possession run must be fully retained.
    const latest = history.at(-1);
    let run = 0;
    for (let index = timeline.indexOf(snapshot); index >= 0; index -= 1) {
      if (timeline[index].possession !== latest.possession) break;
      run += 1;
    }
    assert.ok(history.length >= run);
  });

  assert.ok(longest < timeline.length / 2, `history grew to ${longest} of ${timeline.length}`);
});

test("a full live match through MatchService replays exactly, with a bounded runtime cache", async () => {
  const { service, redis, match, packets } = createServiceHarness();
  await service.resetMatch(42);

  const liveHashes = [];
  let largestRuntimeBytes = 0;
  let finished = false;
  for (let frame = 0; frame < 4_000 && !finished; frame += 1) {
    if (frame === COMMAND_FRAME) {
      const applied = await service.updateTactics(42, { id: 1 }, AGGRESSIVE_TACTICS);
      assert.equal(applied.side, "home");
    }
    const tick = await service.getNextTick(42, { emitSocket: frame === 300 });
    liveHashes.push(hashMatchSnapshot(tick.snapshot));
    largestRuntimeBytes = Math.max(largestRuntimeBytes, redis.byteLength(RUNTIME_KEY));
    finished = tick.snapshot.highlight.event === EMatchEvent.MATCH_END;
  }

  assert.equal(finished, true);
  // The old cache held every snapshot (~50 MB at full time); now it is the
  // latest snapshot plus a few light frames.
  assert.ok(largestRuntimeBytes < 400_000, `runtime cache reached ${largestRuntimeBytes} bytes`);

  const replayLog = match.replayLog;
  assert.ok(replayLog, "the finished match persists its replay log");
  assert.deepEqual(
    replayLog.commands.map(({ type, frameId, side }) => ({ type, frameId, side })),
    [{ type: "tactics", frameId: COMMAND_FRAME, side: "home" }],
  );
  const replayed = replayMatch(replayLog, { keepTimeline: false });
  assert.deepEqual(replayed.frameHashes, liveHashes);

  // Socket packets carry slim client snapshots.
  const snapshotPacket = packets.find(
    (packet) => packet.event === "match:snapshot" || packet.data?.snapshot,
  );
  assert.ok(snapshotPacket, "a snapshot packet was emitted");
  const sent = snapshotPacket.data.snapshot;
  assert.equal(sent.tactical, undefined);
  assert.equal(sent.homePlayers[0].aiProfile, undefined);
  assert.equal(sent.homePlayers[0].runTiming, undefined);
  assert.equal(typeof sent.homePlayers[0].x, "number");
});

test("a legacy full-timeline runtime cache is upgraded and finishes identically", async () => {
  const { service, redis, match, updates } = createServiceHarness();
  await service.resetMatch(42);
  const runtime = await redis.getJson(RUNTIME_KEY);
  const recorded = await redis.getJson(REPLAY_KEY);
  const command = {
    type: "tactics",
    frameId: COMMAND_FRAME,
    side: "home",
    payload: AGGRESSIVE_TACTICS,
  };
  const replay = { ...recorded, commands: [command] };
  await redis.setJson(REPLAY_KEY, replay);

  // Write the cache the way the previous server version did, one frame before full time.
  const full = replayMatch(replay);
  const beforeEnd = full.timeline.slice(0, -1);
  const last = beforeEnd.at(-1);
  const { history: _history, ...legacy } = runtime;
  await redis.setJson(RUNTIME_KEY, {
    ...legacy,
    timeline: beforeEnd,
    latestSnapshot: last,
    homeLineup: last.homePlayers,
    awayLineup: last.awayPlayers,
  });

  const tick = await service.getNextTick(42, { emitSocket: false });

  assert.equal(tick.snapshot.highlight.event, EMatchEvent.MATCH_END);
  assert.equal(hashMatchSnapshot(tick.snapshot), full.frameHashes.at(-1));
  const finishUpdate = updates.find((payload) => payload.status === EMatchStatus.FINISHED);
  assert.ok(finishUpdate, "the match is marked finished");
  assert.deepEqual(finishUpdate.replayLog, replay);
  assert.deepEqual(match.replayLog, replay);
  const upgraded = await redis.getJson(RUNTIME_KEY);
  assert.equal(upgraded.timeline, undefined);
  assert.ok(Array.isArray(upgraded.history));
});
