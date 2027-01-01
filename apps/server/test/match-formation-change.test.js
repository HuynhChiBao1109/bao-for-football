/**
 * logic.md 7.10 DO: a new formation in the middle of a match: who takes which
 * slot, nobody jumps, ten men, the way back, and the replay.
 *
 * Run: node --test test/match-formation-change.test.js
 */
const path = require("node:path");
process.env.NODE_PATH = path.resolve(__dirname, "..");
require("node:module").Module._initPaths();
require("ts-node/register");

const test = require("node:test");
const assert = require("node:assert/strict");
const {
  FORMATION_CHANGE_BALANCE,
  changeFormation,
  getFormationSlots,
  handOverShift,
  stepFormationShift,
} = require("../src/modules/match/match-formation-change.util.ts");
const { toMatchRole } = require("../src/modules/match/match-roles.util.ts");
const { createBatchMatchup } = require("../src/modules/match/simulation-lab/sim-batch.ts");
const {
  createSimReplay,
  hashMatchSnapshot,
  replayMatch,
} = require("../src/modules/match/simulation-lab/sim-runner.ts");
const { playOnFrom } = require("../src/modules/match/simulation-lab/sim-coach-metrics.ts");

const START = 90;
const matchup = createBatchMatchup({ matches: 1, seed: 20261216 }, 0);
const KICKOFF = matchup.home.formation;
const replay = createSimReplay({
  home: matchup.home,
  away: matchup.away,
  simulationSeed: matchup.simulationSeed,
});
const { timeline } = replayMatch(replay);
const lineupsAt = (frame) => ({
  homeLineup: timeline[frame].homePlayers,
  awayLineup: timeline[frame].awayPlayers,
});
const count = (players) =>
  players.reduce((all, player) => {
    const line = toMatchRole(player.role);
    return { ...all, [line]: (all[line] ?? 0) + 1 };
  }, {});
const settle = (lineup, state) => {
  let step = { lineup, state };
  while (step.state.shift) step = stepFormationShift(step.lineup, step.state);
  return step;
};
const command = (formation, frameId = START + 1, side = "home") => ({
  id: `f${formation}`,
  type: "formation",
  side,
  frameId,
  payload: { formation, startFormation: KICKOFF },
});

const LINES = { 1: [4, 4, 2], 2: [4, 3, 3], 3: [3, 5, 2], 4: [3, 4, 3], 5: [4, 5, 1], 6: [5, 4, 1] };
const TEN = { 1: [4, 4, 1], 2: [4, 3, 2], 3: [3, 5, 1], 4: [3, 4, 2], 5: [4, 4, 1], 6: [5, 3, 1] };
const backs = (slots) => slots.filter((slot) => ["CB", "FB"].includes(toMatchRole(slot.role))).length;

test("DO1 / DO5: the six formations for eleven men and for ten", () => {
  for (const formation of [1, 2, 3, 4, 5, 6]) {
    const eleven = getFormationSlots(formation);
    assert.equal(eleven.length, 11);
    assert.equal(backs(eleven), LINES[formation][0]);
    const ten = getFormationSlots(formation, 10);
    assert.equal(ten.length, 10);
    assert.equal(backs(ten), TEN[formation][0]);
    assert.equal(ten.filter((slot) => toMatchRole(slot.role) === "GK").length, 1);
    assert.equal(getFormationSlots(formation, 8).length, 8);
  }
  assert.deepEqual(getFormationSlots(9), []);
});

test("DO2: everybody gets one slot, the keeper stays, defenders stay defenders", () => {
  for (const formation of [1, 2, 3, 4, 5, 6].filter((item) => item !== KICKOFF)) {
    const before = lineupsAt(START);
    const { lineups, state } = changeFormation(before, "home", null, command(formation).payload);
    const after = settle(lineups.homeLineup, state).lineup;
    assert.equal(new Set(after.map((player) => `${player.homeX}:${player.homeY}`)).size, 11);
    assert.deepEqual(lineups.awayLineup, before.awayLineup);
    after.forEach((player, index) => {
      const old = before.homeLineup[index];
      assert.equal(player.userPlayerId, old.userPlayerId);
      if (toMatchRole(old.role) === "GK") assert.equal(toMatchRole(player.role), "GK");
      if (toMatchRole(old.role) === "CB") {
        assert.ok(["CB", "FB"].includes(toMatchRole(player.role)), `a centre back became ${player.role}`);
      }
    });
    assert.equal(
      count(after).CB + (count(after).FB ?? 0),
      LINES[formation][0],
      `back line of formation ${formation}`,
    );
  }
});

test("DO3: places move in even steps and nobody runs faster than he otherwise does", () => {
  const meters = (from, to) => Math.hypot((to.x - from.x) * 0.74, (to.y - from.y) * 1.14);
  const speeds = (frames) =>
    frames.slice(1).flatMap((frame, index) =>
      frame.matchStep === "play" && frames[index].matchStep === "play"
        ? frame.homePlayers.map((player) => {
            const old = frames[index].homePlayers.find((item) => item.userPlayerId === player.userPlayerId);
            return old ? meters(old, player) / (Math.max(1, frame.durationMs) / 1000) : 0;
          })
        : [],
    );
  const normal = Math.max(...speeds(timeline));
  for (const formation of [1, 2, 3, 4, 5, 6].filter((item) => item !== KICKOFF)) {
    const frames = playOnFrom({ replay, timeline, frameId: START, frames: 30, commands: [command(formation)] });
    const moving = frames.filter((frame) => frame.coachOrders.home.formation.shift);
    assert.equal(moving.length, FORMATION_CHANGE_BALANCE.shiftFrames - 1);
    const fastest = Math.max(...speeds([timeline[START], ...frames]));
    assert.ok(fastest <= normal + 0.01, `formation ${formation}: ${fastest} > ${normal}`);
    assert.equal(backs(frames.at(-1).homePlayers), LINES[formation][0]);
  }
});

test("DO4: back to the kick-off formation means the coach's own drawing", () => {
  const other = KICKOFF === 1 ? 2 : 1;
  const before = lineupsAt(START);
  const away = changeFormation(before, "home", null, command(other).payload);
  const there = settle(away.lineups.homeLineup, away.state);
  const back = changeFormation(
    { ...away.lineups, homeLineup: there.lineup },
    "home",
    there.state,
    command(KICKOFF).payload,
  );
  const home = settle(back.lineups.homeLineup, back.state).lineup;
  const places = (players) =>
    players.map((player) => `${player.role}:${player.homeX}:${player.homeY}`).sort();
  assert.deepEqual(places(home), places(before.homeLineup));
});

test("DO5: with a man sent off the ten others are placed and the move ends at once", () => {
  const before = lineupsAt(START);
  const sentOff = before.homeLineup.findIndex((player) => toMatchRole(player.role) === "CM");
  const homeLineup = before.homeLineup.map((player, index) =>
    index === sentOff ? { ...player, card: "red" } : player,
  );
  const { lineups, state } = changeFormation({ ...before, homeLineup }, "home", null, command(6).payload);
  assert.deepEqual(lineups.homeLineup[sentOff], homeLineup[sentOff]);
  const first = stepFormationShift(lineups.homeLineup, state);
  assert.equal(first.state.shift, undefined);
  assert.equal(backs(first.lineup.filter((player) => player.card !== "red")), 5);
});

test("DO7: a substitute goes on with the move of the man he replaced", () => {
  const { state } = changeFormation(lineupsAt(START), "home", null, command(3).payload);
  const offId = Number(Object.keys(state.shift.to)[4]);
  const target = state.shift.to[offId];
  const next = handOverShift(state, [{ offId, onId: 999999 }]);
  assert.deepEqual(next.shift.to["999999"], target);
  assert.equal(next.shift.to[String(offId)], undefined);
});

test("DO1: the change replays to the same frames, also from a frame stored as JSON", () => {
  const other = KICKOFF === 3 ? 1 : 3;
  const commands = [command(other), command(6, START + 40, "away")];
  const live = replayMatch({ ...replay, commands });
  const again = replayMatch({ ...replay, commands });
  assert.equal(hashMatchSnapshot(again.timeline.at(-1)), hashMatchSnapshot(live.timeline.at(-1)));
  // In the middle of the move.
  const stored = JSON.parse(JSON.stringify(live.timeline.slice(0, START + 5)));
  playOnFrom({ replay, timeline: stored, frameId: stored.length - 1, frames: 30, commands: [] }).forEach(
    (frame) => assert.equal(hashMatchSnapshot(frame), hashMatchSnapshot(live.timeline[frame.frameId])),
  );
});
