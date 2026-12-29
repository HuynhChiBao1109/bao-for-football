// logic.md 25.50: the team learns during the match (TA1-TA4).
process.env.TS_NODE_TRANSPILE_ONLY = "true";
process.env.NODE_PATH = require("node:path").resolve(__dirname, "..");
require("node:module").Module._initPaths();
require("reflect-metadata");
require("ts-node/register");
const assert = require("node:assert/strict");
const test = require("node:test");

const match = (file) => require(`../src/modules/match/${file}`);
const memory = match("match-team-memory.util.ts");
const { rateTeamIdeas, chooseTeamIdea } = match("match-team-read.util.ts");
const { toClientMatchSnapshot } = match("match-client-snapshot.util.ts");
const { extractPositionState } = match("match-snapshot.util.ts");
const { collectDefensiveSituation, getDefensiveBlock } = match("match-defensive-ai.util.ts");
const { generateNextMatchTick } = match("match-simulation.util.ts");
const { appendMatchHistory, buildEngineHistory } = match("match-history.util.ts");
const { createSimReplay, hashMatchSnapshot, replayMatch } = match("simulation-lab/sim-runner.ts");
const { createSimTeam } = match("simulation-lab/sim-roster.ts");

const BALANCE = memory.TEAM_MEMORY_BALANCE;
const near = (actual, expected, label) =>
  assert.ok(Math.abs(actual - expected) < 0.01, `${label}: ${actual} against ${expected}`);

/** A frame: home attacks towards y = 4. */
function frame(extra = {}) {
  const { idea = { kind: "draw_out", flank: 0, startedAtTick: 1 }, x = 50, y = 50, shots = 0 } = extra;
  return {
    phase: "first_half",
    possession: "home",
    ball: { x, y },
    homePlayers: [{ userPlayerId: 1, role: "CM", x, y, attackingIntent: { teamIdea: idea } }],
    awayPlayers: [{ userPlayerId: 2, role: "CB", x, y: y - 6 }],
    matchStats: { home: { shots }, away: { shots: 0 } },
    ...(extra.set ?? {}),
  };
}

/** Plays the frames one after the other and gives the memory after them. */
function play(frames, start) {
  let latest = start ? { ...frames[0], teamMemory: start } : null;
  frames.forEach((next) => {
    latest = { ...next, teamMemory: memory.advanceTeamMemory(latest, next) };
  });
  return latest.teamMemory;
}

/** One attack down a side: a shot at the end, or the ball lost early. */
const attack = (x, good, idea) => [
  frame({ x, y: 48, idea }),
  frame({ x, y: good ? 20 : 46, idea }),
  good
    ? frame({ x, y: 16, idea, shots: 1 })
    : frame({ x, y: 46, idea, set: { possession: "away" } }),
  frame({ x: 50, y: 50, set: { possession: "away" } }),
];
const attacks = (count, x, good, idea, start) => {
  let state = start;
  for (let index = 0; index < count; index += 1) state = play(attack(x, good, idea), state);
  return state;
};

test("TA1: a shot, ground gained and a ball lost are remembered for the idea and the flank", () => {
  const idea = { kind: "overload_flank", flank: 1, startedAtTick: 5 };
  const good = attacks(1, 85, true, idea).home;
  near(good.ideas.overload_flank.count, 1, "one attack");
  near(good.ideas.overload_flank.score, BALANCE.shotScore, "a shot");
  near(good.right.count, 1, "down the right");
  near(good.right.score, BALANCE.flankReachShare * ((76 - BALANCE.flankStartDepth) / (BALANCE.flankFullDepth - BALANCE.flankStartDepth)) + 1 - BALANCE.flankReachShare, "how deep, and a shot");
  assert.equal(good.left.count, 0);

  const bad = attacks(1, 15, false, idea).home;
  near(bad.left.count, 1, "down the left");
  assert.ok(bad.left.score === 0 && bad.ideas.overload_flank.score < 0, "got nowhere and lost");
  assert.ok(memory.getIdeaScore({ metersGained: 25, lost: true, shot: false }) >
    memory.getIdeaScore({ metersGained: 0, lost: true, shot: false }));
});

test("TA1: a new idea settles the one before it, a lost ball only the attack under way", () => {
  const state = play([
    frame({ y: 60, idea: { kind: "keep", flank: 0, startedAtTick: 1 } }),
    frame({ y: 60, idea: { kind: "keep", flank: 0, startedAtTick: 1 } }),
    frame({ y: 45, idea: { kind: "counter", flank: 0, startedAtTick: 9 } }),
  ]);
  near(state.home.ideas.keep.score, (15 * 1.05) / BALANCE.progressMeters, "ground gained by keep");
  assert.equal(state.home.ideas.counter, undefined, "still going on");
  assert.deepEqual(state.away.ideas, {}, "the other side did nothing");
});

test("TA1: after a shot the end of the move is no lost ball, a second shot counts", () => {
  const shot = [frame({ x: 85, y: 25 }), frame({ x: 85, y: 16, shots: 1 })];
  const cleared = play([...shot, frame({ shots: 1, set: { possession: "away" } })]).home;
  near(cleared.right.count, 1, "one attack");
  const again = play([...shot, frame({ x: 85, y: 12, shots: 2 })]).home;
  near(again.right.count, 1 + BALANCE.flankFade, "two attacks");
});

test("TA1: old attacks fade, and the memory stays small however long the match", () => {
  const idea = { kind: "switch", flank: -1, startedAtTick: 3 };
  const bad = attacks(12, 15, false, idea);
  const turned = attacks(6, 15, true, idea, bad);
  const value = (state) => state.home.left.score / state.home.left.count;
  assert.ok(value(bad) < 0.01 && value(turned) > 0.3, "the last six count for more than the first twelve");
  const long = attacks(300, 15, true, idea, bad);
  assert.ok(long.home.left.count <= 1 / (1 - BALANCE.flankFade) + 0.1);
  assert.ok(JSON.stringify(long).length < 1_200, `${JSON.stringify(long).length} characters`);
});

test("TA1: an attack equal on both flanks and never central gives numbers, not NaN", () => {
  const state = play([frame({ x: 15, y: 40 }), frame({ x: 85, y: 40 }), frame({ set: { possession: "away" } })]);
  near(state.home.centre.count, 1, "counts as the middle");
  assert.ok(Number.isFinite(state.home.centre.score));
});

test("TA1: neither frame is changed", () => {
  const latest = { ...frame({ x: 85, y: 30 }), teamMemory: attacks(2, 85, true) };
  const copy = JSON.stringify(latest);
  memory.advanceTeamMemory(latest, frame({ x: 85, y: 20, shots: 1 }));
  assert.equal(JSON.stringify(latest), copy);
});

const ratings = (value = 0.5) =>
  Object.fromEntries(
    ["counter", "overload_flank", "switch", "draw_out", "attack_box", "keep"].map((kind) => [
      kind,
      { value, flank: kind === "overload_flank" ? 1 : 0 },
    ]),
  );
/** Mixed attacks: the right works, the left does not, others in between keep it fresh. */
function mixed() {
  let state;
  const good = { kind: "overload_flank", flank: 1, startedAtTick: 2 };
  const bad = { kind: "draw_out", flank: 0, startedAtTick: 2 };
  for (let index = 0; index < 5; index += 1) {
    state = attacks(1, 85, true, good, state);
    state = attacks(1, 15, false, bad, state);
  }
  return state;
}

test("TA2: the team leans to the idea and the flank that work, never past the cap", () => {
  const lean = memory.getAttackLean(mixed(), "home", 1);
  assert.ok(lean.ideas.overload_flank > 0 && lean.ideas.draw_out < 0);
  assert.ok(lean.flank > 0.2 && lean.flank <= 1);
  const leaned = memory.leanTeamIdeas(ratings(), lean);
  assert.ok(leaned.overload_flank.value > 0.5 && leaned.draw_out.value < 0.5);
  assert.equal(leaned.switch.value, 0.5, "never tried: no opinion");
  const most = BALANCE.ideaCap + BALANCE.flankIdeaShare;
  assert.ok(leaned.overload_flank.value - 0.5 <= most + 1e-9);
  assert.equal(memory.leanTeamIdeas(ratings(0), lean).overload_flank.value, 0, "not on stays off");
});

test("TA2: one way only wears off, however well it goes", () => {
  const idea = { kind: "overload_flank", flank: 1, startedAtTick: 2 };
  const lean = memory.getAttackLean(attacks(25, 85, true, idea), "home", 1);
  assert.equal(lean.ideas.overload_flank, 0);
  assert.equal(lean.flank, 0);
});

test("TA2: passes to the flank that works gain points, back from it lose them", () => {
  const lean = { ideas: {}, flank: 0.5 };
  const from = { x: 50, y: 50 };
  const right = memory.getFlankPassBonus({ lean, from, to: { x: 85, y: 45 } });
  const left = memory.getFlankPassBonus({ lean, from, to: { x: 15, y: 45 } });
  assert.ok(right > 0 && left < 0 && right <= BALANCE.flankPassPoints);
  assert.equal(memory.getFlankPassBonus({ lean: null, from, to: from }), 0);
});

const picture = {
  phase: "progress", isTransition: false, pressure: 0.2, ballDepth: 55, ballFlank: 0, goalDepth: 40,
  block: { lineDepth: 28, depthMeters: 13, widthMeters: 40, behindBall: 0.8 },
  flanks: { left: { own: 2, opponents: 2, control: 0 }, right: { own: 2, opponents: 2, control: 0 } },
  restSafety: 1, bestSpace: null, controlAt: () => 0,
};

test("TA2: with the ball in the middle the team goes to the side that has worked", () => {
  assert.equal(rateTeamIdeas(picture, null, 0.4).overload_flank.flank, 1);
  assert.equal(rateTeamIdeas(picture, null, -0.4).overload_flank.flank, -1);
  const share = (lean) => {
    let picked = 0;
    for (let index = 0; index < 400; index += 1) {
      const roll = (index + 0.5) / 400;
      const idea = chooseTeamIdea({ picture, previous: null, tick: 1, teamRead: 0.6, lean, random: () => roll });
      picked += idea.kind === "overload_flank" ? 1 : 0;
    }
    return picked / 400;
  };
  const plain = share(null);
  const learnt = share(memory.getAttackLean(mixed(), "home", 0.6));
  assert.ok(learnt > plain + 0.03, `${learnt} against ${plain}`);
  assert.ok(learnt < 0.9, "still a chance, not a rule");
});

test("TA3: the defending side leans to the flank it is attacked on and leaves the other", () => {
  const state = mixed();
  const lean = memory.getDefensiveFlankLean(state, "away", 0.8);
  assert.ok(lean > 0);
  assert.equal(memory.getDefensiveFlankLean(state, "home", 0.8), 0, "away has not attacked");
  const defender = (id, role, x) => ({
    id, side: "away", role, position: { x, y: 22 }, velocity: { x: 0, y: 0 }, homePosition: { x, y: 22 },
    stamina: 90, stats: { awareness: 80, positioning: 80, composure: 80, workRate: 70, tackle: 70, stamina: 80, teamwork: 70, speed: 70, acceleration: 70, aggression: 60 },
  });
  const block = (flankLean) =>
    getDefensiveBlock(
      collectDefensiveSituation({
        tick: 5, defendingSide: "away", possessionSide: "home", previousPossession: "home", possessionTicks: 20,
        ball: { position: { x: 50, y: 55 }, velocity: { x: 0, y: 0 }, ownerPlayerId: null, intendedReceiverId: null, isLoose: false },
        carrier: null, attackers: [],
        defenders: [defender(1, "RB", 20), defender(2, "CB", 40), defender(3, "CB", 60), defender(4, "LB", 80), defender(5, "LW", 80)],
        tactics: { pressingIntensity: 0.5, defensiveLine: 0.5, compactness: 0.5, markingStyle: "hybrid", counterPress: 0.5, riskTolerance: 0.5 },
        flankLean,
      }),
    ).slots;
  const before = block(undefined);
  const after = block(1);
  [1, 2, 3, 4, 5].forEach((id) => {
    const moved = after.get(id).x - before.get(id).x;
    assert.ok(moved > 0 && moved <= BALANCE.blockShift + 1e-9, `player ${id} moved ${moved}`);
  });
  assert.deepEqual([...block(0)], [...before], "no lean, the block of before");
});

test("TA4: good readers learn faster from the same match, both with and without the ball", () => {
  // The right a little better than usual, the left a little worse.
  const usual = BALANCE.usualFlankScore;
  const state = memory.createTeamMemory();
  state.home.right = { count: 4, score: 4 * (usual + 0.06) };
  state.home.left = { count: 3, score: 3 * (usual - 0.06) };
  state.home.centre = { count: 4, score: 4 * usual };
  state.home.ideas = {
    overload_flank: { count: 4, score: 4 * (BALANCE.usualIdeaScore.overload_flank + 0.2) },
    draw_out: { count: 5, score: 5 * (BALANCE.usualIdeaScore.draw_out - 0.2) },
  };
  const poor = memory.getAttackLean(state, "home", 0.1);
  const good = memory.getAttackLean(state, "home", 0.9);
  assert.ok(good.flank > poor.flank && poor.flank > 0);
  assert.ok(good.ideas.overload_flank > poor.ideas.overload_flank);
  assert.ok(good.ideas.draw_out < poor.ideas.draw_out);
  assert.ok(memory.getDefensiveFlankLean(state, "away", 0.9) > memory.getDefensiveFlankLean(state, "away", 0.1));
  assert.ok(memory.getMemoryTrust(1, 0.5) < memory.getMemoryTrust(8, 0.5), "more matches the eye, more belief");
  assert.equal(memory.getMemoryTrust(0, 1), 0);
});

// Whole matches.
const createReplay = () =>
  createSimReplay({
    home: createSimTeam({ teamId: 1, firstPlayerId: 100, seed: 4101, level: 76 }),
    away: createSimTeam({ teamId: 2, firstPlayerId: 200, seed: 4102, level: 74 }),
    simulationSeed: 25_50,
  });
let played;
const getPlayed = () => (played ??= replayMatch(createReplay()));

/** Goes on from a stored frame, the way the service does after a restart. */
function resume(from, frames, edit = (snapshot) => snapshot) {
  const { timeline } = getPlayed();
  let history = timeline.slice(0, from).reduce((list, item) => appendMatchHistory(list, item), []);
  let latest = edit(JSON.parse(JSON.stringify(timeline[from - 1])));
  const hashes = [];
  const snapshots = [];
  for (let index = 0; index < frames; index += 1) {
    const next = generateNextMatchTick({
      previousTicks: buildEngineHistory(history, latest),
      homeLineup: latest.homePlayers,
      awayLineup: latest.awayPlayers,
      homeTeamId: createReplay().homeTeamId,
      simulationSeed: createReplay().simulationSeed,
      substitutions: latest.substitutions ?? null,
      assuredWin: null,
    });
    latest = next.snapshot;
    history = appendMatchHistory(history, latest);
    snapshots.push(latest);
    hashes.push(hashMatchSnapshot(latest));
  }
  return { hashes, snapshots };
}

test("TA1: both sides learn in a real match, and the same seed gives the same match", () => {
  const { timeline, frameHashes, finished } = getPlayed();
  assert.ok(finished);
  const last = timeline.at(-1).teamMemory;
  ["home", "away"].forEach((side) => {
    assert.ok(Object.keys(last[side].ideas).length >= 2, side);
    const flanks = last[side].left.count + last[side].right.count + last[side].centre.count;
    assert.ok(flanks > 3, `${side}: ${flanks}`);
  });
  assert.equal(JSON.stringify(last).includes("null,"), false, "no NaN has turned into null");
  assert.deepEqual(replayMatch(createReplay(), { keepTimeline: false }).frameHashes, frameHashes);
});

test("TA4: a match stored half-way goes on with exactly the same frames", () => {
  const { frameHashes } = getPlayed();
  const from = Math.floor(frameHashes.length / 2);
  assert.deepEqual(resume(from, 60).hashes, frameHashes.slice(from, from + 60));
});

test("TA4: a match stored before the memory existed still goes on, and starts to learn", () => {
  const { snapshots } = resume(150, 60, ({ teamMemory: _memory, ...old }) => old);
  assert.equal(snapshots.length, 60);
  assert.ok(snapshots.at(-1).teamMemory.home && snapshots.at(-1).teamMemory.away);
  assert.equal(extractPositionState({ ...snapshots[0], teamMemory: undefined }).teamMemory, undefined);
});

test("the app never receives the memory", () => {
  const snapshot = getPlayed().timeline.at(-1);
  assert.ok(snapshot.teamMemory);
  assert.equal("teamMemory" in toClientMatchSnapshot(snapshot), false);
});
