// logic.md 25.43: added time, and the promised win that has to fit in it (1.8 S15).
process.env.TS_NODE_TRANSPILE_ONLY = "true";
process.env.NODE_PATH = require("node:path").resolve(__dirname, "..");
require("node:module").Module._initPaths();
require("reflect-metadata");
require("ts-node/register");
const assert = require("node:assert/strict");
const test = require("node:test");

const match = (file) => require(`../src/modules/match/${file}`);
const added = match("match-added-time.util.ts");
const clock = match("match-clock.util.ts");
const { MATCH_CLOCK_SECONDS } = match("match-constants.ts");
const { EMatchEvent } = match("enums");
const { createSimReplay, replayMatch } = match("simulation-lab/sim-runner.ts");
const { createSimTeam } = match("simulation-lab/sim-roster.ts");

const BALANCE = added.ADDED_TIME_BALANCE;
const MINUTE = MATCH_CLOCK_SECONDS / 90;
const frame = (extra = {}) => ({
  tick: 10,
  durationMs: 400,
  matchStep: "play",
  phase: "second_half",
  second: 200,
  homeScore: 0,
  awayScore: 0,
  possession: "home",
  ball: { x: 50, y: 50, ownerPlayerId: 1 },
  highlight: { event: EMatchEvent.PASS },
  homePlayers: [{ userPlayerId: 1, role: "CM", x: 50, y: 50 }],
  awayPlayers: [{ userPlayerId: 2, role: "CB", x: 50, y: 20 }],
  ...extra,
});

test("BG1: goals, cards, substitutions and dead balls cost time, each of them once", () => {
  const before = frame();
  assert.equal(added.getLostSeconds(before, frame()), 0);
  assert.equal(added.getLostSeconds(before, frame({ homeScore: 1 })), BALANCE.goal);
  const foul = frame({
    highlight: { event: EMatchEvent.FOUL },
    awayPlayers: [{ userPlayerId: 2, role: "CB", x: 50, y: 20, card: "yellow" }],
  });
  assert.equal(added.getLostSeconds(before, foul), BALANCE.foul + BALANCE.yellowCard);
  assert.equal(added.getLostSeconds(foul, foul), 0, "the same foul, a frame later");
  const windows = (home) => ({ home: { subWindowsUsed: home }, away: { subWindowsUsed: 0 } });
  assert.equal(
    added.getLostSeconds(frame({ substitutions: windows(0) }), frame({ substitutions: windows(1) })),
    BALANCE.substitutionWindow,
  );
});

test("BG2: the board shows whole minutes inside the limits of the half, more for more time lost", () => {
  for (const [half, [fewest, most]] of [[1, BALANCE.firstHalf], [2, BALANCE.secondHalf]]) {
    assert.equal(added.getBoardMinutes(half, 0, 0), fewest);
    assert.equal(added.getBoardMinutes(half, 5_000, 1), most);
    assert.ok(added.getBoardMinutes(half, 260, 0.5) > added.getBoardMinutes(half, 100, 0.5));
  }
});

test("BG3: the board goes up at 90:00 and nobody blows before its minutes are played", () => {
  const next = clock.resolveMatchLifecycleAction;
  const end = MATCH_CLOCK_SECONDS;
  // 90:00 without a board: play goes on, and the frame gets the board.
  assert.equal(next(frame({ second: end - 0.1 }), 11, end + 0.1), null);
  const shown = added.advanceAddedTime(
    frame({ second: end - 0.1, addedTime: { half: 2, lostSeconds: 150, minutes: null } }),
    frame({ second: end + 0.1 }),
    7,
  );
  assert.ok(shown.minutes >= 2 && shown.minutes <= 4, JSON.stringify(shown));
  const late = frame({ second: end + 1, addedTime: { half: 2, lostSeconds: 150, minutes: 3 } });
  assert.equal(next(late, 11, end + 3 * MINUTE - 0.1), null);
  assert.equal(next(late, 11, end + 3 * MINUTE).event, EMatchEvent.MATCH_END);
  // E2 / E7: an attack is let finish, but for two more minutes at most.
  const attack = { ...late, ball: { x: 50, y: 12, ownerPlayerId: 1 } };
  assert.equal(next(attack, 11, end + 3 * MINUTE + 0.1), null);
  assert.equal(next(attack, 11, end + 5 * MINUTE).event, EMatchEvent.MATCH_END);
  // The first half's board says nothing about the second.
  assert.equal(next({ ...late, addedTime: { half: 1, lostSeconds: 0, minutes: 1 } }, 11, end + 20), null);
});

test("BG4: the clock stands at 45:00 / 90:00 and the minute past it is counted beside it", () => {
  assert.equal(clock.getDisplayMatchClock(MATCH_CLOCK_SECONDS / 2 + 2 * MINUTE, "first_half"), "45:00");
  assert.equal(clock.getDisplayMatchMinute(MATCH_CLOCK_SECONDS / 2 + 2 * MINUTE, "first_half"), 45);
  assert.equal(clock.getDisplayMatchClock(MATCH_CLOCK_SECONDS + MINUTE, "second_half"), "90:00");
  assert.equal(Math.round(clock.getDisplayMatchClockSecond(MATCH_CLOCK_SECONDS + MINUTE)), 91 * 60);
  assert.equal(added.getMatchMinuteLabel(MATCH_CLOCK_SECONDS + 1.5 * MINUTE, "second_half"), "90+2");
  assert.equal(added.getMatchMinuteLabel(MATCH_CLOCK_SECONDS / 2 + 0.5 * MINUTE, "first_half"), "45+1");
  assert.equal(added.getMatchMinuteLabel(34.5 * MINUTE, "first_half"), "34");
});

test("S15 / BG3: a promised win by three comes inside the board's time, and full time does not wait", () => {
  for (const [level, simulationSeed] of [[63, 31], [50, 32]]) {
    const replay = {
      ...createSimReplay({
        home: createSimTeam({ teamId: 1, firstPlayerId: 100, seed: simulationSeed, level }),
        away: createSimTeam({ teamId: 2, firstPlayerId: 300, seed: simulationSeed + 50, level: 43 }),
        simulationSeed,
      }),
      assuredWin: { side: "home", by: 3 },
    };
    let end = null;
    const boards = {};
    replayMatch(replay, {
      keepTimeline: false,
      onFrame: (snapshot) => {
        end = snapshot;
        if (snapshot.addedTime.minutes != null) boards[snapshot.addedTime.half] = snapshot.addedTime.minutes;
      },
    });
    assert.ok(end.homeScore - end.awayScore >= 3, `${end.homeScore}-${end.awayScore}`);
    assert.ok(boards[1] >= 1 && boards[2] >= 2, JSON.stringify(boards));
    const over = (end.second - MATCH_CLOCK_SECONDS) / MINUTE - boards[2];
    // E7 allows two minutes for an attack; a frame is at most 3 clock seconds.
    assert.ok(over >= -0.01 && over <= 2 + 3 / MINUTE, `${over} minutes past the board`);
  }
});
