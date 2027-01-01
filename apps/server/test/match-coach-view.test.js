/**
 * logic.md 7.10 YD / PH: what a coach is told about his own side (the team's
 * idea, his shout and formation, what his last change did), through
 * MatchService too: to him alone, never to the match room or the other coach.
 *
 * No database and no Redis: the fakes of test/match-commands.test.js.
 * Run: node --test test/match-coach-view.test.js
 */
const path = require("node:path");
process.env.NODE_PATH = path.resolve(__dirname, "..");
require("node:module").Module._initPaths();
require("ts-node/register");

const test = require("node:test");
const assert = require("node:assert/strict");
const {
  COACH_VIEW_BALANCE,
  advanceCoachView,
  describeTacticsChange,
  judgeReview,
} = require("../src/modules/match/match-coach-view.util.ts");
const { MatchService } = require("../src/modules/match/match.service.ts");
const { MatchController } = require("../src/modules/match/match.controller.ts");
const { EMatchStatus } = require("../src/modules/match/enums");
const { createBatchMatchup } = require("../src/modules/match/simulation-lab/sim-batch.ts");
const { prepareMatchKickoffLineups } = require("../src/modules/match/match-simulation.util.ts");

// ---------------------------------------------------------------------------
// The view itself, on hand-made frames
// ---------------------------------------------------------------------------

/** One minute of play per four frames, as in a match. */
const FRAME_MS = 240_000 / 90 / 4;
const NONE = { homeLineup: [], awayLineup: [] };

function createFeed() {
  const totals = { home: { possessionMs: 0, shots: 0 }, away: { possessionMs: 0, shots: 0 } };
  let view = null;
  let frameId = 0;
  return {
    step({ possession = "home", idea = null, y = 50, shot = null, commands = [], phase = "first_half" } = {}) {
      totals[possession].possessionMs += FRAME_MS;
      if (shot) totals[shot].shots += 1;
      const players = (side) => [
        { userPlayerId: side === "home" ? 1 : 2, ...(possession === side && idea ? { attackingIntent: { teamIdea: idea } } : {}) },
      ];
      view = advanceCoachView(view, {
        snapshot: {
          frameId,
          clockLabel: `f${frameId}`,
          phase,
          matchStep: "play",
          durationMs: FRAME_MS,
          possession,
          ball: { x: 50, y },
          homePlayers: players("home"),
          awayPlayers: players("away"),
          matchStats: structuredClone(totals),
        },
        commands: commands.map((command) => ({ id: "c", side: "home", frameId, ...command })),
        before: NONE,
        after: NONE,
      });
      frameId += 1;
      return view;
    },
    repeat(times, frame) {
      for (let index = 0; index < times; index += 1) this.step(frame);
      return view;
    },
  };
}

const LEFT = { kind: "overload_flank", flank: -1 };
const KEEP = { kind: "keep", flank: 0 };
const SHOUT = { type: "shout", payload: { shout: "push_up" } };
const shownOf = (view, side = "home") =>
  view[side].shown && { kind: view[side].shown.kind, flank: view[side].shown.flank };

test("YD2: an idea is told once it has settled, and stays long enough to be read", () => {
  const feed = createFeed();
  const { ideaSettleFrames, ideaHoldFrames } = COACH_VIEW_BALANCE;
  assert.equal(shownOf(feed.repeat(ideaSettleFrames - 1, { idea: LEFT })), null);
  assert.deepEqual(shownOf(feed.step({ idea: LEFT })), LEFT);
  assert.equal(shownOf(feed.step({ idea: LEFT }), "away"), null, "the side without the ball has none");
  // One frame of something else does not show; a settled one waits for its turn.
  assert.deepEqual(shownOf(feed.step({ idea: KEEP })), LEFT);
  assert.deepEqual(shownOf(feed.step({ idea: LEFT })), LEFT);
  assert.deepEqual(shownOf(feed.repeat(ideaHoldFrames, { idea: KEEP })), KEEP);
});

test("YD3: a short loss of the ball keeps the line, a long one takes it away", () => {
  const feed = createFeed();
  const { ideaLostFrames } = COACH_VIEW_BALANCE;
  feed.repeat(5, { idea: LEFT });
  assert.deepEqual(shownOf(feed.repeat(ideaLostFrames - 1, { possession: "away" })), LEFT);
  assert.equal(shownOf(feed.step({ possession: "away" })), null);
});

test("PH2: ten minutes before the change against ten minutes after it", () => {
  const feed = createFeed();
  feed.repeat(60, { possession: "away", y: 80 });
  const opened = feed.step({ possession: "away", y: 80, commands: [SHOUT] }).home.review;
  assert.equal(opened.status, "running");
  assert.equal(opened.minutes, 10);
  assert.equal(opened.before.possession, 0);
  assert.equal(opened.before.territory, 0);
  feed.repeat(30, { possession: "home", y: 20 });
  assert.equal(feed.step({ y: 20 }).home.review.status, "running");
  const { review } = feed.repeat(12, { y: 20 }).home;
  assert.equal(review.status, "done");
  assert.equal(review.minutes, 10);
  assert.ok(review.after.possession > 0.9 && review.after.territory > 0.9);
  assert.equal(review.verdict, "better");
});

test("PH3: the same play before and after is never called an effect", () => {
  const feed = createFeed();
  const mixed = (times) => {
    for (let index = 0; index < times; index += 1) {
      feed.step({ possession: index % 2 ? "home" : "away", y: index % 2 ? 20 : 80 });
    }
  };
  mixed(60);
  feed.step({ commands: [SHOUT] });
  mixed(50);
  const { review } = feed.step().home;
  assert.equal(review.verdict, "unclear");
  assert.equal(review.reason, "close");
});

test("PH2 / PH4: too little play on either side says so; the whistle closes a review", () => {
  const early = createFeed();
  early.repeat(8, {});
  early.step({ commands: [SHOUT] });
  const first = early.repeat(30, {}).home.review;
  assert.deepEqual([first.verdict, first.reason], ["unclear", "short"]);

  const late = createFeed();
  late.repeat(60, {});
  late.step({ commands: [SHOUT] });
  late.repeat(6, {});
  const last = late.step({ phase: "full_time" }).home.review;
  assert.deepEqual([last.status, last.verdict, last.reason], ["done", "unclear", "short"]);
});

test("PH5: a new change replaces the review of the one before", () => {
  const feed = createFeed();
  feed.repeat(60, {});
  feed.step({ commands: [SHOUT] });
  feed.repeat(10, {});
  const view = feed.step({
    commands: [{ id: "f", type: "formation", payload: { formation: 1, startFormation: 2 } }],
  });
  assert.equal(view.home.review.id, "f");
  assert.deepEqual(view.home.review.formation, { from: 2, to: 1 });
  assert.equal(view.away.review, null);
});

test("PH3: a shout is judged by what it is for; fewer minutes need a larger difference", () => {
  const before = { possession: 0.4, territory: 0.4, shots: 1, shotsAgainst: 1 };
  const more = { ...before, possession: 0.4 + COACH_VIEW_BALANCE.noise.possession * 2.5 };
  assert.equal(judgeReview(before, more, 10, "keep_ball").verdict, "better");
  assert.equal(judgeReview(before, more, 10, "push_up").verdict, "unclear");
  assert.equal(judgeReview(more, before, 10, "keep_ball").verdict, "worse");
  assert.equal(judgeReview(before, more, 5, "keep_ball").verdict, "unclear");
});

test("PH1: the largest differences of two sets of tactics, in order", () => {
  const player = (defensiveLine, risk) => [
    { teamTactics: { risk, tempo: 0.5 }, defensiveTactics: { defensiveLine, pressingIntensity: 0.5 } },
  ];
  assert.deepEqual(describeTacticsChange(player(0.3, 0.6), player(0.8, 0.4)), [
    { key: "line", direction: 1 },
    { key: "risk", direction: -1 },
  ]);
  assert.deepEqual(describeTacticsChange(player(0.3, 0.6), player(0.31, 0.6)), []);
});

// ---------------------------------------------------------------------------
// Through MatchService
// ---------------------------------------------------------------------------

function createHarness({ awayUserId = 2 } = {}) {
  const { home, away } = createBatchMatchup({ matches: 1, seed: 20261216 }, 0);
  const kickoff = prepareMatchKickoffLineups(home, away);
  const homeTeam = { id: 1, userId: 1, teamName: "Home", formation: home.formation };
  const awayTeam = { id: 2, userId: awayUserId, teamName: "Away", formation: away.formation };
  const match = {
    id: 42,
    homeTeamId: 1,
    awayTeamId: 2,
    homeTeam,
    awayTeam,
    status: EMatchStatus.IN_PROGRESS,
    homeLineup: [],
    awayLineup: [],
    timeline: [],
    latestSnapshot: null,
    replayLog: null,
  };
  const teamWrites = [];
  const store = new Map();
  const redis = {
    getJson: async (key) => (store.has(key) ? JSON.parse(store.get(key)) : null),
    setJson: async (key, value) => store.set(key, JSON.stringify(value)),
    del: async (key) => store.delete(key),
  };
  const repository = {
    findMatchById: async () => ({ ...match }),
    findTeamById: async (id) => (Number(id) === 1 ? homeTeam : awayTeam),
    resetMatchProgress: async (_id, lineups) => Object.assign(match, lineups),
    update: async (_id, payload) => Object.assign(match, payload),
    updateTeamTactics: async (...args) => teamWrites.push(args),
    saveEvents: async () => undefined,
  };
  const packets = [];
  const service = new MatchService(
    repository,
    { emitToRoom: (packet) => packets.push(packet) },
    redis,
    {},
  );
  service.buildKickoffLineups = async () => kickoff;
  service.awardPlayerExp = async () => [];
  service.createSimulationSeed = () => 987654321;
  const play = async (count) => {
    let tick = null;
    for (let index = 0; index < count; index += 1) tick = await service.getNextTick(42);
    return tick;
  };
  const runtime = () => redis.getJson("match:42:runtime");
  return { service, redis, match, packets, teamWrites, play, runtime, homeTeam, awayTeam };
}

const COACH = { id: 1 };
const coachPackets = (packets, userId) =>
  packets.filter((packet) => packet.event === "match:coach" && packet.roomId === `user:${userId}`);

test("YD5: the idea goes to its own coach only, before the frame, and only when it changed", async () => {
  const { service, packets, play } = createHarness();
  await service.resetMatch(42);
  await play(90);

  const all = packets.filter((packet) => packet.event === "match:coach");
  assert.ok(all.every((packet) => /^user:[12]$/.test(packet.roomId)));
  for (const userId of [1, 2]) {
    const own = coachPackets(packets, userId);
    const side = userId === 1 ? "home" : "away";
    assert.ok(own.length > 1 && own.length < 60, `${own.length} messages in 90 frames`);
    assert.ok(own.every((packet) => packet.data.coach.side === side));
    assert.ok(own.some((packet) => packet.data.coach.idea));
    own.slice(1).forEach((packet, index) => assert.notDeepEqual(packet.data.coach, own[index].data.coach));
  }
  // Nothing of it reaches the match room: no idea, no order, no view.
  const room = JSON.stringify(packets.filter((packet) => packet.roomId.startsWith("match:")));
  for (const word of ["teamIdea", "coachOrders", "coachView", "overload_flank", "shoutReadyFrame"]) {
    assert.ok(!room.includes(word), word);
  }
  const first = all[0];
  const snapshotIndex = packets.findIndex(
    (packet) => packet.event === "match:snapshot" && packet.data.frameId === first.data.frameId,
  );
  assert.ok(packets.indexOf(first) < snapshotIndex, "told before the frame it belongs to");
});

test("YD5: a team nobody coaches is told nothing", async () => {
  const { service, packets, play } = createHarness({ awayUserId: null });
  await service.resetMatch(42);
  await play(40);
  assert.ok(coachPackets(packets, 1).length > 0);
  assert.equal(packets.filter((packet) => packet.event === "match:coach").length, coachPackets(packets, 1).length);
});

test("HH / PH: a shout through the service: in force next frame, told, and refused while the wait lasts", async () => {
  const { service, packets, play, match } = createHarness();
  await service.resetMatch(42);
  await play(50);
  const receipt = await service.submitCommand(42, COACH, { type: "shout", payload: { shout: "push_up" } });
  assert.equal(receipt.applyAt, "next_tick");
  packets.length = 0;
  const tick = await play(1);
  assert.equal(tick.appliedCommands.length, 1);
  const [told] = coachPackets(packets, 1);
  assert.equal(told.data.coach.shout.kind, "push_up");
  assert.equal(told.data.coach.shoutReadyFrame, 50 + 80);
  assert.equal(told.data.coach.review.status, "running");
  assert.equal(told.data.coach.review.shout, "push_up");
  // The other coach learns from the room that something was shouted at most, never what.
  assert.ok(!JSON.stringify(packets.filter((packet) => packet.roomId !== "user:1")).includes("push_up"));

  await assert.rejects(
    service.submitCommand(42, COACH, { type: "shout", payload: { shout: "keep_ball" } }),
    (error) => error.getStatus() === 429 && error.rejection.retryAfterFrames > 70,
  );
  await assert.rejects(
    service.submitCommand(42, { id: 2 }, { type: "shout", payload: { shout: "louder" } }),
    (error) => error.rejection.reason === "invalid_payload",
  );
  assert.equal(match.replayLog.commands.at(-1).type, "shout");

  await play(45);
  const last = coachPackets(packets, 1).at(-1).data.coach;
  assert.equal(last.shout, null);
  assert.equal(last.review.status, "done");
  assert.ok(["better", "worse", "unclear"].includes(last.review.verdict));
});

test("DO: a formation through the service: this match only, by its name, not the one already played", async () => {
  const { service, packets, play, teamWrites, homeTeam } = createHarness();
  await service.resetMatch(42);
  await play(30);
  const kickoff = homeTeam.formation;
  const names = { 1: "4-4-2", 2: "4-3-3", 3: "3-5-2", 4: "3-4-3", 5: "4-5-1", 6: "5-4-1" };
  const target = kickoff === 3 ? 1 : 3;
  const order = (formation) => service.submitCommand(42, COACH, { type: "formation", payload: { formation } });
  await assert.rejects(order("4-2-4"), (error) => error.rejection.reason === "invalid_payload");
  await assert.rejects(order(names[kickoff]), (error) => error.rejection.reason === "invalid_payload");
  // The saved formation is changed elsewhere meanwhile: the match remembers its own.
  homeTeam.formation = target;
  const receipt = await order(names[target]);
  assert.deepEqual(receipt.payload, { formation: target, startFormation: kickoff });
  packets.length = 0;
  await play(1);
  const report = coachPackets(packets, 1)[0].data.coach;
  assert.equal(report.formation, target);
  assert.deepEqual(report.review.formation, { from: kickoff, to: target });
  assert.equal(teamWrites.length, 0, "the saved team is not touched");
});

test("YD6: GET gives the coach the last message again, and the other side only its own", async () => {
  const { service, packets, play, match, runtime } = createHarness();
  await service.resetMatch(42);
  await play(50);
  await service.submitCommand(42, COACH, { type: "shout", payload: { shout: "press_now" } });
  await play(20);
  const last = coachPackets(packets, 1).at(-1).data.coach;
  const own = await service.getById(42, COACH);
  assert.deepEqual(JSON.parse(JSON.stringify(own.coach)), JSON.parse(JSON.stringify(last)));
  const other = await service.getById(42, { id: 2 });
  assert.equal(other.coach.side, "away");
  const stranger = await service.getById(42, { id: 9 });
  assert.equal(stranger.coach, null);
  for (const answer of [other, stranger]) {
    const { homeTeam: _home, awayTeam: _away, ...body } = answer;
    const text = JSON.stringify(body);
    assert.ok(!text.includes("press_now") && !text.includes("teamIdea") && !text.includes("coachOrders"));
  }
  assert.equal(match.replayLog.commands.length, 1);
  assert.ok(JSON.stringify((await runtime()).coachView).length < 8_000, "small enough for every tick");
});

test("YD5: POST /next-tick does not hand out what each coach is told", async () => {
  const { service } = createHarness();
  await service.resetMatch(42);
  const controller = new MatchController(service);
  const answer = JSON.parse(JSON.stringify(await controller.getNextTick(42)));
  assert.equal(answer.coachMessages, undefined);
});

test("YD5: what the coach is told changes no frame", async () => {
  const told = createHarness();
  const silent = createHarness();
  silent.service.readMatchCoaches = async () => null;
  const strip = ({ simulationRunId: _run, ...snapshot }) => JSON.stringify(snapshot);
  await told.service.resetMatch(42);
  await silent.service.resetMatch(42);
  assert.equal(strip((await told.play(60)).snapshot), strip((await silent.play(60)).snapshot));
  assert.equal(silent.packets.filter((packet) => packet.event === "match:coach").length, 0);
});
