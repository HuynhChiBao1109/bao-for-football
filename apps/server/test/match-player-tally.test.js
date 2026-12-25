// logic.md 22.2: goals, assists, passes and men dribbled past, counted per player.
process.env.TS_NODE_TRANSPILE_ONLY = "true";
process.env.NODE_PATH = require("node:path").resolve(__dirname, "..");
require("node:module").Module._initPaths();
require("reflect-metadata");
require("ts-node/register");
const assert = require("node:assert/strict");
const test = require("node:test");

const match = (file) => require(`../src/modules/match/${file}`);
const { cloneMatchSummary, updateMatchSummary } = match("match-stats.util.ts");
const { getMatchGoals } = match("match-player-tally.util.ts");
const { toClientMatchSnapshot, toStoredMatchSnapshot } = match("match-client-snapshot.util.ts");
const { EMatchEvent } = match("enums");
const { createSimReplay, replayMatch } = match("simulation-lab/sim-runner.ts");
const { createSimTeam } = match("simulation-lab/sim-roster.ts");

const player = (userPlayerId, side, role) => ({ userPlayerId, side, role, name: `P${userPlayerId}` });
const homeLineup = [player(1, "home", "GK"), player(2, "home", "CM"), player(3, "home", "ST"), player(4, "home", "LW")];
const awayLineup = [player(11, "away", "GK"), player(12, "away", "CB")];
const E = EMatchEvent;

/** Plays frames written as [event, side, actor, second, extra] on an empty summary. */
function play(frames) {
  return frames.reduce(
    (previous, [event, teamSide, actorPlayerId, secondaryPlayerId = null, extra = {}]) =>
      updateMatchSummary({
        previous,
        durationMs: 400,
        matchStep: "play",
        phase: "first_half",
        possession: teamSide,
        second: 60,
        highlight: { event, teamSide, actorPlayerId, secondaryPlayerId, outcome: extra.outcome },
        homeLineup,
        awayLineup,
        passCredit: extra.passCredit,
        beatsMan: extra.beatsMan,
      }),
    undefined,
  );
}
const assistOf = (...frames) => play(frames).goals.at(-1).assistId;

test("TK2 / TK3: the assist is the last pass to the scorer, however long he keeps the ball", () => {
  const pass = [E.PASS, "home", 2, 3];
  const goal = [E.GOAL, "home", 3, 11];
  const carry = [E.DRIBBLE, "home", 3];
  assert.equal(assistOf(pass, goal), 2);
  assert.equal(assistOf(pass, ...Array(9).fill(carry), goal), 2);
  assert.equal(assistOf(pass, [E.TACKLE, "home", 12, null, { outcome: "B8" }], carry, goal), 2, "a scramble decides nothing");
  assert.equal(assistOf(pass, [E.DRIBBLE, "home", 4], [E.GOAL, "home", 4, 11]), 2, "a team-mate got to the pass first");
  // Nobody set these up.
  assert.equal(assistOf(goal), null);
  assert.equal(assistOf(pass, [E.FOUL, "home", 3, 12], [E.PENALTY, "home", 3, 11], goal), null, "a penalty");
  assert.equal(assistOf(pass, [E.GOALKEEPER_SAVE, "home", 3, 11], goal), null, "a rebound");
  assert.equal(assistOf(pass, [E.TACKLE, "away", 12, 3], [E.DRIBBLE, "home", 3], goal), null, "he lost it in between");
  assert.equal(assistOf([E.PASS, "home", 3, 4], [E.DRIBBLE, "home", 3], goal), null, "his own pass");
  assert.equal(assistOf([E.PASS, "home", 2, null, { passCredit: { side: "home", attempted: 0, completed: 0 } }], goal), null, "a clearance");

  const { goals, players } = play([pass, goal]);
  assert.deepEqual(goals, [{ side: "home", minute: "22", playerId: 3, name: "P3", assistId: 2, assistName: "P2" }]);
  assert.deepEqual([players[3].goals, players[2].assists, players[3].assists], [1, 1, 0]);
});

test("TK4: a pass counts for the passer; one lost afterwards is taken back from him", () => {
  const { players, home } = play([
    [E.PASS, "home", 2, 3],
    [E.PASS, "home", 3, 4],
    // Lost in the race for the ball: the correction is about the last pass (3's).
    [E.INTERCEPTION, "away", 12, 4, { passCredit: { side: "home", attempted: 0, completed: -1 } }],
    // Cut out on its way: the passer is the second player of the frame.
    [E.INTERCEPTION, "away", 12, 2, { passCredit: { side: "home", attempted: 1, completed: 0 } }],
  ]);
  assert.deepEqual([players[2].passes, players[2].passesCompleted], [2, 1]);
  assert.deepEqual([players[3].passes, players[3].passesCompleted], [1, 0]);
  assert.deepEqual([home.passesAttempted, home.passesCompleted], [3, 1]);
  assert.equal(players[12].passes, 0);
});

test("TK1 / TK5: everybody on the pitch is listed; a save is the keeper's; a man beaten is a dribble", () => {
  const { players } = play([
    [E.DRIBBLE, "home", 3, 12, { beatsMan: true }],
    [E.DRIBBLE, "home", 3],
    [E.GOALKEEPER_SAVE, "home", 3, 11],
  ]);
  assert.deepEqual(Object.keys(players), ["1", "2", "3", "4", "11", "12"]);
  assert.equal(players[3].dribbles, 1);
  assert.deepEqual([players[11].saves, players[3].saves], [1, 0]);
});

test("a match begun before the goals were listed keeps them, in order and without an assist", () => {
  const old = {
    scorers: [
      { playerId: 3, name: "P3", side: "home", goals: 2, minutes: [10, 90], minuteLabels: ["10", "90+2"] },
      { playerId: 12, name: "P12", side: "away", goals: 1, minutes: [40] },
    ],
  };
  assert.deepEqual(getMatchGoals(old).map((goal) => [goal.playerId, goal.minute, goal.assistId]), [
    [3, "10", null], [12, "40", null], [3, "90+2", null],
  ]);
  assert.equal(cloneMatchSummary(old).goals.length, 3);
  assert.deepEqual(getMatchGoals(null), []);
});

test("whole matches: the players' numbers add up to the team's; who receives them", () => {
  let goals = 0;
  let assists = 0;
  let dribbles = 0;
  for (const seed of [7104, 7403, 90377]) {
    const replay = createSimReplay({
      home: createSimTeam({ teamId: 1, firstPlayerId: 100, seed, level: 72 }),
      away: createSimTeam({ teamId: 2, firstPlayerId: 300, seed: seed + 5, level: 72 }),
      simulationSeed: seed * 7,
    });
    let end;
    replayMatch(replay, { keepTimeline: false, onFrame: (snapshot) => (end = snapshot) });
    const { players } = end.matchStats;
    for (const side of ["home", "away"]) {
      const own = Object.entries(players).filter(([id]) => (Number(id) < 300) === (side === "home"));
      const sum = (key) => own.reduce((total, [, tally]) => total + tally[key], 0);
      assert.equal(sum("goals"), end[`${side}Score`]);
      assert.equal(sum("passes"), end.matchStats[side].passesAttempted, `${seed} ${side} passes`);
      assert.equal(sum("passesCompleted"), end.matchStats[side].passesCompleted, `${seed} ${side} completed`);
      assert.equal(sum("saves"), end.matchStats[side].saves);
      goals += sum("goals");
      assists += sum("assists");
      dribbles += sum("dribbles");
    }
    // TK7: the app gets the goals, the database the players too, nobody the AI's data.
    const client = toClientMatchSnapshot(end).matchStats;
    assert.equal(client.players, undefined);
    assert.equal(client.passTrail, undefined);
    assert.equal(client.goals.length, end.homeScore + end.awayScore);
    const stored = toStoredMatchSnapshot(end);
    assert.deepEqual(stored.matchStats.players, players);
    assert.equal(stored.tactical, undefined);
    assert.equal(stored.homePlayers[0].aiProfile, undefined);
    assert.ok(JSON.stringify(stored).length < JSON.stringify(end).length / 2);
    assert.ok(end.tactical && end.homePlayers[0].aiProfile, "the frame itself is left alone");
  }
  assert.ok(assists > 0 && assists <= goals, `${assists} assists of ${goals} goals`);
  assert.ok(dribbles > 0);
});
