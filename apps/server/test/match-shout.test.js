/**
 * logic.md 7.10 HH: a shout from the touchline works for a while, costs legs,
 * ends by itself and leaves the coach's tactics and orders as he set them.
 *
 * Run: node --test test/match-shout.test.js
 */
const path = require("node:path");
process.env.NODE_PATH = path.resolve(__dirname, "..");
require("node:module").Module._initPaths();
require("ts-node/register");

const test = require("node:test");
const assert = require("node:assert/strict");
const {
  MATCH_SHOUTS,
  SHOUT_BALANCE,
  getActiveShout,
  settleShout,
  startShout,
  withShout,
} = require("../src/modules/match/match-shout.util.ts");
const {
  enqueueMatchCommand,
  getShoutReadyFrame,
  takeDueMatchCommands,
} = require("../src/modules/match/match-commands.util.ts");
const { createBatchMatchup } = require("../src/modules/match/simulation-lab/sim-batch.ts");
const {
  createSimReplay,
  hashMatchSnapshot,
  replayMatch,
} = require("../src/modules/match/simulation-lab/sim-runner.ts");
const { playOnFrom } = require("../src/modules/match/simulation-lab/sim-coach-metrics.ts");

const START = 60;
const shoutCommand = (shout, side = "home", frameId = START + 1) => ({
  id: `s-${shout}`,
  type: "shout",
  side,
  frameId,
  payload: { shout },
});

const matchup = createBatchMatchup({ matches: 1, seed: 20261216 }, 0);
const replay = createSimReplay({
  home: matchup.home,
  away: matchup.away,
  simulationSeed: matchup.simulationSeed,
});
const { timeline } = replayMatch(replay);
const ordersOf = (players) =>
  players.map(({ userPlayerId, teamTactics, defensiveTactics, aiProfile, instructions }) => ({
    userPlayerId,
    teamTactics,
    defensiveTactics,
    aiProfile,
    instructions,
  }));

test("HH2: a shout works for its frames and no longer", () => {
  const shout = startShout("push_up", 100);
  assert.equal(getActiveShout(shout, 99), null);
  assert.equal(getActiveShout(shout, 100), shout);
  assert.equal(getActiveShout(shout, 100 + SHOUT_BALANCE.durationFrames - 1), shout);
  assert.equal(getActiveShout(shout, 100 + SHOUT_BALANCE.durationFrames), null);
});

test("HH3: one shout per cooldown for a side, whichever of the three it is", () => {
  const first = enqueueMatchCommand(null, shoutCommand("push_up"), 100);
  assert.equal(first.ok, true);
  assert.equal(takeDueMatchCommands(first.queue, null, 100).commands.length, 1);
  const again = enqueueMatchCommand(first.queue, shoutCommand("keep_ball"), 120);
  assert.equal(again.ok, false);
  assert.equal(again.rejection.reason, "rate_limited");
  assert.equal(again.rejection.retryAfterFrames, SHOUT_BALANCE.cooldownFrames - 20);
  assert.equal(enqueueMatchCommand(first.queue, shoutCommand("keep_ball", "away"), 120).ok, true);

  const ready = 100 + SHOUT_BALANCE.cooldownFrames;
  assert.equal(getShoutReadyFrame(first.queue, "home", 120), ready);
  assert.equal(getShoutReadyFrame(first.queue, "home", ready), null);
  assert.equal(getShoutReadyFrame(first.queue, "away", 120), null);
  assert.equal(enqueueMatchCommand(first.queue, shoutCommand("keep_ball"), ready).ok, true);
  assert.ok(SHOUT_BALANCE.cooldownFrames > SHOUT_BALANCE.durationFrames, "never two at once");
});

test("HH4: each shout pulls the tactics its own way", () => {
  const before = timeline[START].homePlayers;
  const read = (players) => ({ attack: players[5].teamTactics, defence: players[5].defensiveTactics });
  const base = read(before);
  const pushUp = read(withShout(before, "push_up"));
  assert.ok(pushUp.defence.defensiveLine > base.defence.defensiveLine);
  assert.ok(pushUp.attack.playersInBox > (base.attack.playersInBox ?? 0.5));
  const keep = read(withShout(before, "keep_ball"));
  assert.ok(keep.attack.risk < base.attack.risk);
  assert.ok(keep.attack.tempo < base.attack.tempo);
  const press = read(withShout(before, "press_now"));
  assert.ok(press.defence.pressingIntensity > base.defence.pressingIntensity);
  assert.ok(press.defence.counterPress > base.defence.counterPress);
});

test("HH4: a player's own instruction beats the shout", () => {
  const lineup = timeline[START].homePlayers.map((player) =>
    player.role === "GK" ? player : { ...player, instructions: { pressing: "hold_shape" } },
  );
  const shouted = withShout(lineup, "press_now").filter((player) => player.role !== "GK");
  assert.ok(shouted.every((player) => player.instructions.pressing === "hold_shape"));
});

test("HH5: the lineup after the frame is the coach's again, a little more tired", () => {
  const base = timeline[START].homePlayers;
  const played = withShout(base, "press_now").map((player) => ({
    ...player,
    stamina: player.stamina - 0.1,
  }));
  const settled = settleShout(played, base, "press_now");
  assert.deepEqual(ordersOf(settled), ordersOf(base));
  assert.ok(settled.every((player) => !("shoutTempo" in player)));
  const load = SHOUT_BALANCE.deltas.press_now.fatigueLoad;
  settled.forEach((player, index) =>
    assert.ok(Math.abs(base[index].stamina - player.stamina - 0.1 * load) < 0.002),
  );
});

test("HH2 / HH5: in a match it changes play, ends by itself and leaves nothing behind", () => {
  const last = START + SHOUT_BALANCE.durationFrames;
  for (const kind of MATCH_SHOUTS) {
    const frames = playOnFrom({
      replay,
      timeline,
      frameId: START,
      frames: SHOUT_BALANCE.durationFrames + 5,
      commands: [shoutCommand(kind)],
    });
    assert.equal(frames[0].coachOrders.home.shout.kind, kind);
    assert.equal(frames[0].coachOrders.away, undefined);
    assert.notEqual(hashMatchSnapshot(frames[20]), hashMatchSnapshot(timeline[START + 21]));
    for (const frame of frames) {
      assert.deepEqual(ordersOf(frame.homePlayers), ordersOf(timeline[START].homePlayers), kind);
      assert.equal(Boolean(frame.coachOrders), frame.frameId <= last, `${kind} at ${frame.frameId}`);
    }
  }
});

test("HH1: the same shout replays to the same frames, also from a frame stored as JSON", () => {
  const commands = [shoutCommand("push_up"), { ...shoutCommand("keep_ball", "away", START + 9) }];
  const live = replayMatch({ ...replay, commands });
  const again = replayMatch({ ...replay, commands });
  assert.equal(hashMatchSnapshot(again.timeline.at(-1)), hashMatchSnapshot(live.timeline.at(-1)));
  assert.notEqual(hashMatchSnapshot(live.timeline.at(-1)), hashMatchSnapshot(timeline.at(-1)));

  const stored = JSON.parse(JSON.stringify(live.timeline.slice(0, START + 15)));
  const resumed = playOnFrom({
    replay,
    timeline: stored,
    frameId: stored.length - 1,
    frames: 60,
    commands: [],
  });
  resumed.forEach((frame) =>
    assert.equal(hashMatchSnapshot(frame), hashMatchSnapshot(live.timeline[frame.frameId])),
  );
});
