const path = require("node:path");
process.env.NODE_PATH = path.resolve(__dirname, "..");
require("node:module").Module._initPaths();
require("ts-node/register");

const test = require("node:test");
const assert = require("node:assert/strict");
const { MatchService } = require("../src/modules/match/match.service.ts");
const { ETeamType } = require("../src/modules/team/enums/team-type.enum.ts");
const {
  getFrameRealMs,
  getPlaybackRefusal,
  MATCH_PLAYBACK,
  parsePlaybackSpeed,
  rescaleRemainingMs,
} = require("../src/modules/match/match-playback.util.ts");
const { toClientMatchSnapshot } = require("../src/modules/match/match-client-snapshot.util.ts");

// logic.md 21.4 TD: the same match, played at x1 or x2. The engine never knows.

const COACH = { id: 7 };
const settle = async () => {
  for (let index = 0; index < 20; index += 1) await Promise.resolve();
};

/** Starts the match: its first tick is due at once. */
async function start(t, live) {
  await live.service.startAutoTick(42);
  t.mock.timers.tick(0);
  await settle();
}

/** A service whose ticks are made up: `frames` are the lengths, 1000 ms when they run out. */
function createLiveMatch({ homeUserId = 7, awayUserId = null, awayType, status = "in_progress", frames = [] } = {}) {
  const match = {
    id: 42,
    status,
    homeTeam: { id: 1, userId: homeUserId },
    awayTeam: { id: 2, userId: awayUserId, type: awayType },
    homeLineup: [],
    awayLineup: [],
    timeline: [],
    latestSnapshot: null,
  };
  const packets = [];
  const service = new MatchService(
    { findMatchById: async () => match },
    { emitToRoom: (packet) => packets.push(packet) },
    { getJson: async () => null, setJson: async () => undefined, del: async () => undefined },
    {},
  );
  const ticks = [];
  let computeMs = 0;
  let onTick = null;
  service.getNextTick = async () => {
    const frameId = ticks.length + 1;
    ticks.push(Date.now());
    if (onTick) await onTick(frameId);
    if (computeMs) await new Promise((resolve) => setTimeout(resolve, computeMs));
    return {
      snapshot: { frameId, tick: frameId, minute: 1, durationMs: frames[frameId - 1] ?? 1000, highlight: null },
      campaignCompletion: null,
    };
  };
  const snapshots = () => packets.filter((packet) => packet.event === "match:snapshot");
  return {
    match,
    service,
    packets,
    snapshots,
    ticks,
    slowTicks: (ms) => (computeMs = ms),
    duringTick: (hook) => (onTick = hook),
  };
}

test("TD2: a frame takes its time divided by the speed, and never less than the floor", () => {
  assert.equal(getFrameRealMs(1000, 1, 400), 1000);
  assert.equal(getFrameRealMs(1000, 2, 400), 500);
  assert.equal(getFrameRealMs(200, 2, 400), MATCH_PLAYBACK.minFrameRealMs);
  assert.equal(getFrameRealMs(30_000, 1, 400), MATCH_PLAYBACK.maxFrameMs);
  assert.equal(getFrameRealMs(30_000, 2, 400), MATCH_PLAYBACK.maxFrameMs / 2);
  for (const missing of [undefined, null, NaN, 0, -5]) assert.equal(getFrameRealMs(missing, 2, 400), 200);
});

test("TD1: x1 and x2 are the only speeds: nothing slower, nothing else", () => {
  assert.equal(parsePlaybackSpeed(1), 1);
  assert.equal(parsePlaybackSpeed(2), 2);
  for (const other of [0, 0.5, 1.5, 3, -1, "2", null, undefined, {}, [2]]) {
    assert.equal(parsePlaybackSpeed(other), null);
  }
});

test("TD3: only the coach of the match, and only without a second person on the other bench", () => {
  assert.equal(getPlaybackRefusal(7, [7, null]), null);
  assert.equal(getPlaybackRefusal("7", [null, 7]), null);
  assert.equal(getPlaybackRefusal(7, [7, 7]), null);
  assert.equal(getPlaybackRefusal(7, [7, 8]), "second_coach");
  assert.equal(getPlaybackRefusal(9, [7, null]), "not_your_match");
  assert.equal(getPlaybackRefusal(undefined, [null, null]), "not_your_match");
});

test("TD4: what is left of a frame is played at the new speed", () => {
  assert.equal(rescaleRemainingMs(800, 1, 2), 400);
  assert.equal(rescaleRemainingMs(400, 2, 1), 800);
  assert.equal(rescaleRemainingMs(-20, 1, 2), 0);
});

test("TD4: a change in the middle of a frame moves the next tick, once, and changes no frame", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  const live = createLiveMatch();
  await start(t, live);
  assert.deepEqual(live.ticks, [0]);

  t.mock.timers.tick(400);
  assert.deepEqual(await live.service.setPlaybackSpeed(42, COACH, 2), { matchId: "42", speed: 2 });
  // 600 ms of the frame were left: 300 at x2.
  t.mock.timers.tick(299);
  await settle();
  assert.equal(live.ticks.length, 1);
  t.mock.timers.tick(1);
  await settle();
  assert.deepEqual(live.ticks, [0, 700]);
  t.mock.timers.tick(500);
  await settle();
  assert.deepEqual(live.ticks, [0, 700, 1200]);

  t.mock.timers.tick(100);
  await live.service.setPlaybackSpeed(42, COACH, 1);
  t.mock.timers.tick(799);
  await settle();
  assert.equal(live.ticks.length, 3);
  t.mock.timers.tick(1);
  await settle();
  assert.deepEqual(live.ticks, [0, 700, 1200, 2100]);
  assert.deepEqual(
    live.snapshots().map((packet) => [packet.data.frameId, packet.data.playbackSpeed]),
    [
      [1, 1],
      [2, 2],
      [3, 2],
      [4, 1],
    ],
  );
  await live.service.stopAutoTick(42);
});

test("TD4: the same speed asked for again does not push the next tick away", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  const live = createLiveMatch();
  await start(t, live);
  for (let index = 0; index < 9; index += 1) {
    t.mock.timers.tick(100);
    await live.service.setPlaybackSpeed(42, COACH, 1);
  }
  t.mock.timers.tick(100);
  await settle();
  assert.deepEqual(live.ticks, [0, 1000]);
  await live.service.stopAutoTick(42);
});

test("TD4: a change while a tick is being computed counts for that tick's own frame", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  const live = createLiveMatch();
  live.duringTick((frameId) => (frameId === 1 ? live.service.setPlaybackSpeed(42, COACH, 2) : null));
  await start(t, live);
  t.mock.timers.tick(500);
  await settle();
  assert.deepEqual(live.ticks, [0, 500]);
  await live.service.stopAutoTick(42);
});

test("TD2: a tick slower than its frame is followed by the next at once, not by two", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  const live = createLiveMatch({ frames: [400, 400, 400] });
  live.slowTicks(350);
  await live.service.setPlaybackSpeed(42, COACH, 2);
  await start(t, live);
  for (let index = 0; index < 1100; index += 1) {
    t.mock.timers.tick(1);
    await settle();
  }
  // Each tick takes 350 ms of the 200 its frame has: they follow one another without a pause or an overlap.
  const gaps = live.ticks.slice(1).map((at, index) => at - live.ticks[index]);
  assert.ok(gaps.length >= 3 && gaps.every((gap) => gap >= 350 && gap <= 352), `gaps ${gaps}`);
  await Promise.all([live.service.stopAutoTick(42), (async () => t.mock.timers.tick(400))()]);
});

test("TD4: a stopped match keeps its speed, and a change meanwhile does not start it", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  const live = createLiveMatch();
  await start(t, live);
  await live.service.stopAutoTick(42);
  await live.service.setPlaybackSpeed(42, COACH, 2);
  t.mock.timers.tick(5000);
  await settle();
  assert.equal(live.ticks.length, 1);
  await start(t, live);
  t.mock.timers.tick(500);
  await settle();
  assert.deepEqual(live.ticks, [0, 5000, 5500]);
  await live.service.stopAutoTick(42);
});

test("TD3: who may not change the speed is told so, and nothing moves", async () => {
  const live = createLiveMatch({ awayUserId: 8 });
  await assert.rejects(live.service.setPlaybackSpeed(42, COACH, 2), { status: 403 });
  await assert.rejects(live.service.setPlaybackSpeed(42, { id: 99 }, 2), { status: 403 });
  await assert.rejects(createLiveMatch().service.setPlaybackSpeed(42, COACH, 3), { status: 400 });
  await assert.rejects(createLiveMatch({ status: "finished" }).service.setPlaybackSpeed(42, COACH, 2), {
    status: 400,
  });
  assert.deepEqual(live.packets, []);
});

test("TD3: a BOT team belongs to the admin account, but is no second coach", async () => {
  const live = createLiveMatch({ awayUserId: 1, awayType: ETeamType.BOT });
  assert.equal((await live.service.getById(42, COACH)).playback.canChange, true);
  assert.equal((await live.service.setPlaybackSpeed(42, COACH, 2)).speed, 2);
  // The admin account does not coach it either.
  await assert.rejects(live.service.setPlaybackSpeed(42, { id: 1 }, 1), { status: 403 });
});

test("TD5: everybody in the match room is told, and who opens the match reads the speed and his right", async () => {
  const live = createLiveMatch();
  assert.deepEqual((await live.service.getById(42, COACH)).playback, { speed: 1, canChange: true });
  await live.service.setPlaybackSpeed(42, COACH, 2);
  assert.deepEqual(live.packets, [
    { roomId: "match:42", event: "match:playback", data: { matchId: "42", speed: 2 } },
  ]);
  assert.deepEqual((await live.service.getById(42, COACH)).playback, { speed: 2, canChange: true });
  assert.deepEqual((await live.service.getById(42, { id: 99 })).playback, { speed: 2, canChange: false });
});

test("TD4: the speed is forgotten with the final whistle", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  const live = createLiveMatch();
  live.service.getNextTick = async () => ({
    snapshot: { frameId: 9, tick: 9, minute: 90, durationMs: 1000, highlight: { event: 6 } },
    campaignCompletion: null,
  });
  await live.service.setPlaybackSpeed(42, COACH, 2);
  await start(t, live);
  assert.equal(live.service.playbackSpeeds.size, 0);
  assert.equal(live.service.nextAutoTicks.size, 0);
  assert.equal(live.service.autoTickTimers.size, 0);
});

test("TD14: the client reads how a shot was struck, only on the shot's own frame", () => {
  const frame = (event, decision, actorPlayerId = 9) => ({
    frameId: 1,
    ball: { x: 50, y: 50 },
    highlight: { event, label: "", actorPlayerId },
    homePlayers: [],
    awayPlayers: [],
    tactical: decision ? { attackingDecision: decision } : undefined,
  });
  const shot = { kind: "shoot", shotStyle: "power", actorPlayerId: 9 };
  for (const event of [7, 36, 37, 38]) {
    assert.equal(toClientMatchSnapshot(frame(event, shot)).highlight.shotStyle, "power");
  }
  // The decision to shoot, before the shot: nothing is given away.
  for (const event of [35, 39, 42, 47]) {
    assert.equal("shotStyle" in toClientMatchSnapshot(frame(event, shot)).highlight, false);
  }
  assert.equal("shotStyle" in toClientMatchSnapshot(frame(36, shot, 10)).highlight, false);
  assert.equal("shotStyle" in toClientMatchSnapshot(frame(36, null)).highlight, false);
  // The stored frame, which the engine goes on from, is not touched.
  const stored = frame(36, shot);
  toClientMatchSnapshot(stored);
  assert.equal("shotStyle" in stored.highlight, false);
});
