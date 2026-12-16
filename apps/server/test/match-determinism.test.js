const path = require("node:path");
process.env.NODE_PATH = path.resolve(__dirname, "..");
require("node:module").Module._initPaths();
require("ts-node/register");

const test = require("node:test");
const assert = require("node:assert/strict");
const { MatchService } = require("../src/modules/match/match.service.ts");
const { EMatchStatus } = require("../src/modules/match/enums");
const { createBatchMatchup } = require("../src/modules/match/simulation-lab/sim-batch.ts");
const {
  createSimReplay,
  hashMatchSnapshot,
  replayMatch,
} = require("../src/modules/match/simulation-lab/sim-runner.ts");
const { prepareMatchKickoffLineups } = require("../src/modules/match/match-simulation.util.ts");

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

function createInMemoryRedis() {
  const store = new Map();
  // Same JSON round trip as the real RedisService.
  return {
    getJson: async (key) => (store.has(key) ? JSON.parse(store.get(key)) : null),
    setJson: async (key, value) => store.set(key, JSON.stringify(value)),
    del: async (key) => store.delete(key),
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
  const service = new MatchService(repository, { emitToRoom: () => undefined }, redis, {});
  service.buildKickoffLineups = async () => kickoff;
  return { service, redis, match, updates };
}

// The runtime cache stores the whole timeline, so every tick re-serialises it
// (as production does). 260 frames keep the test fast while still covering
// frames before, at and well after the command.
const LIVE_FRAMES = 260;

test("live ticks with a coach command replay exactly from the recorded replay log", async () => {
  const { service, redis } = createServiceHarness();
  await service.resetMatch(42);

  const liveHashes = [];
  for (let frame = 0; frame < LIVE_FRAMES; frame += 1) {
    if (frame === COMMAND_FRAME) {
      const applied = await service.updateTactics(42, { id: 1 }, AGGRESSIVE_TACTICS);
      assert.equal(applied.side, "home");
    }
    const tick = await service.getNextTick(42, { emitSocket: false });
    liveHashes.push(hashMatchSnapshot(tick.snapshot));
  }

  const { replay } = await redis.getJson("match:42:runtime");
  assert.ok(replay, "a run started from kickoff records a replay log");
  assert.deepEqual(
    replay.commands.map(({ type, frameId, side }) => ({ type, frameId, side })),
    [{ type: "tactics", frameId: COMMAND_FRAME, side: "home" }],
  );

  const replayed = replayMatch(replay, { keepTimeline: false, maxFrames: LIVE_FRAMES });
  assert.deepEqual(replayed.frameHashes, liveHashes);
});

test("the final tick persists the replay log with the finished match", async () => {
  const { service, redis, match, updates } = createServiceHarness();
  await service.resetMatch(42);
  const runtimeKey = "match:42:runtime";
  const runtime = await redis.getJson(runtimeKey);
  const command = {
    type: "tactics",
    frameId: COMMAND_FRAME,
    side: "home",
    payload: AGGRESSIVE_TACTICS,
  };
  const replay = { ...runtime.replay, commands: [command] };

  // Jump to one frame before full time using the reference engine run.
  const full = replayMatch(replay);
  const beforeEnd = full.timeline.slice(0, -1);
  const last = beforeEnd.at(-1);
  await redis.setJson(runtimeKey, {
    ...runtime,
    timeline: beforeEnd,
    latestSnapshot: last,
    homeLineup: last.homePlayers,
    awayLineup: last.awayPlayers,
    replay,
  });

  const tick = await service.getNextTick(42, { emitSocket: false });

  assert.equal(tick.snapshot.highlight.event, 6); // EMatchEvent.MATCH_END
  assert.equal(hashMatchSnapshot(tick.snapshot), full.frameHashes.at(-1));
  const finishUpdate = updates.find((payload) => payload.status === EMatchStatus.FINISHED);
  assert.ok(finishUpdate, "the match is marked finished");
  assert.deepEqual(finishUpdate.replayLog, replay);
  assert.deepEqual(match.replayLog, replay);
});
