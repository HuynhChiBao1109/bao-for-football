const path = require("node:path");
process.env.NODE_PATH = path.resolve(__dirname, "..");
require("node:module").Module._initPaths();
require("ts-node/register");

const test = require("node:test");
const assert = require("node:assert/strict");
const M = "../src/modules/match/";
const play = require(M + "match-movement-play.util.ts");
const wide = require(M + "match-wide-attack.util.ts");
const rotation = require(M + "match-rotation.util.ts");
const team = require(M + "match-team-read.util.ts");
const { createBatchMatchup } = require(M + "simulation-lab/sim-batch.ts");
const { createSimReplay, replayMatch } = require(M + "simulation-lab/sim-runner.ts");

// logic.md 25.44, 25.46–25.48. The home side attacks towards y = 4.

const player = (id, role, x, y, extra = {}) => ({
  id, role, position: { x, y }, attackAwareness: 80, speed: 80, staminaRatio: 0.9, ...extra,
});
const share = (runs, fn) => {
  let hits = 0;
  for (let i = 0; i < runs; i += 1) hits += fn(i) ? 1 : 0;
  return hits / runs;
};
/** Fixed sequence in place of a random source. */
const sequence = (...values) => {
  let index = 0;
  return () => values[index++ % values.length];
};

const opponents = [
  player(100, "GK", 50, 5), player(101, "LCB", 44, 24), player(102, "RCB", 56, 24),
  player(103, "LB", 80, 26), player(104, "RB", 20, 26), player(105, "CM", 45, 42),
  player(106, "CM", 56, 42), player(107, "LW", 78, 46), player(108, "RW", 22, 46),
  player(109, "ST", 48, 66), player(110, "ST", 55, 68),
];
const mates = (extra = {}) => [
  player(1, "GK", 50, 94), player(2, "LCB", 42, 74), player(3, "RCB", 58, 74),
  player(4, "LB", 16, 60, extra), player(5, "RB", 84, 60, extra),
  player(6, "CDM", 50, 60, extra), player(7, "LCM", 40, 48, extra), player(8, "RCM", 60, 48, extra),
  player(9, "LW", 24, 34, extra), player(10, "RW", 76, 34, extra), player(11, "ST", 46, 28, extra),
];
const playInput = (extra = {}) => ({
  side: "home", tick: 40, ball: { x: 58, y: 48 }, carrierId: 8, teammates: mates(),
  opponents, zone: "progress", closePressure: 0.1, isTransition: false,
  random: sequence(0.3, 0), ...extra,
});

test("MP1-MP2 a play has a decoy with a marker near him and another man as runner", () => {
  const found = play.listMovementPlays(playInput());
  assert.ok(new Set(found.map((item) => item.kind)).size >= 3, "several plays are possible");
  for (const item of found) {
    assert.notEqual(item.decoy.id, item.runner.id);
    assert.ok(![item.decoy.id, item.runner.id].includes(8), "never the carrier");
  }
  const started = play.findMovementPlay(playInput());
  assert.ok(started);
  assert.equal(started.expiresAtTick - started.startedAtTick, play.MOVEMENT_PLAY_BALANCE.durationTicks);
});

test("MP1 better readers start plays more often, pressure and a counter make them rarer", () => {
  const base = {
    decoyAwareness: 85, runnerAwareness: 85, fit: 1, closePressure: 0.1, isTransition: false,
  };
  const good = play.getPlayStartChance(base);
  const poor = play.getPlayStartChance({ ...base, decoyAwareness: 50, runnerAwareness: 50 });
  assert.ok(good > poor && poor > 0);
  assert.ok(play.getPlayStartChance({ ...base, closePressure: 0.9 }) < good);
  assert.ok(play.getPlayStartChance({ ...base, isTransition: true }) < good);
});

test("MP2 the team's idea decides which play is picked", () => {
  const count = (only) =>
    share(300, (i) => {
      const found = play.findMovementPlay(
        playInput({
          teamWeight: (kind) => (kind === only ? 2.4 : 0.4),
          random: sequence((i + 0.5) / 300, 0),
        }),
      );
      return found?.kind === "wide_drag";
    });
  assert.ok(count("wide_drag") > count("drop_and_run") + 0.3);
});

test("MP3 the runner waits until the marker has been pulled away", () => {
  const started = { ...play.findMovementPlay(playInput()), kind: "drop_and_run" };
  const next = (markerAt, tick, roll) =>
    play.advanceMovementPlay({
      play: started, tick, side: "home", ball: { x: 58, y: 48 }, carrierId: 8, teammates: mates(),
      opponents: opponents.map((item) =>
        item.id === started.markerId ? { ...item, position: markerAt } : item,
      ),
      random: () => roll,
    });
  const from = started.markerFrom;
  const pulled = {
    x: from.x + (started.decoySpot.x - from.x) * 0.8,
    y: from.y + (started.decoySpot.y - from.y) * 0.8,
  };
  assert.equal(next(from, 41, 0).runnerStarted, false, "the marker stands still");
  assert.equal(next(pulled, 41, 0.99).runnerStarted, true, "the marker went along");
  assert.equal(next(from, 43, 0).runnerStarted, true, "later he may go on his own reading");
  assert.equal(next(from, 43, 0.999).runnerStarted, false);
  assert.equal(next(from, 60, 0), null, "the play is over");
});

test("MP4 a good defender is fooled less often, never never and never always", () => {
  const chance = (markerAwareness, markingStyle = "hybrid", decoyAwareness = 75) =>
    play.getDecoyFollowChance({ markerAwareness, decoyAwareness, markingStyle });
  assert.ok(chance(0.95) < chance(0.45));
  assert.ok(chance(0.7, "man") > chance(0.7, "zonal"));
  assert.ok(chance(0.7, "hybrid", 95) > chance(0.7, "hybrid", 50));
  for (const value of [chance(1, "zonal", 0), chance(0, "man", 100)]) {
    assert.ok(value >= 0.12 && value <= 0.92);
  }
});

test("MP5 the pass goes to the runner in the room, or to the decoy nobody followed", () => {
  const item = {
    ...play.findMovementPlay(playInput()), decoyId: 11, runnerId: 10, runnerStarted: true,
  };
  const bonus = (receiverId, target, extra = {}) =>
    play.getPlayPassBonus({ play: { ...item, ...extra }, receiverId, target, carrierId: 8, opponents });
  assert.ok(bonus(10, { x: 66, y: 34 }) > 5, "open room");
  assert.ok(bonus(10, { x: 56, y: 24.5 }) < 1, "a defender is standing there");
  assert.equal(bonus(10, { x: 66, y: 34 }, { runnerStarted: false }), 0);
  assert.ok(bonus(11, { x: 66, y: 34 }) > 0, "a free decoy");
  assert.ok(bonus(11, { x: 44, y: 24.5 }) < 0, "a marked decoy");
  assert.equal(bonus(9, { x: 24, y: 34 }), 0, "nobody else");
});

const wideInput = (extra = {}) => ({
  side: "home", tick: 0, ball: { x: 78, y: 34 }, carrier: { id: 10, role: "RW" },
  teammates: mates().map((item) =>
    item.id === 5 ? { ...item, position: { x: 84, y: 46 } } : item,
  ),
  opponents, risk: 0.5, busyIds: new Set(), ...extra,
});
const wideShare = (kinds, extra) =>
  share(400, (i) =>
    wide
      .planWideAttack(wideInput({ tick: i * wide.WIDE_ATTACK_BALANCE.holdTicks, ...extra }))
      .some((run) => kinds.includes(run.kind)),
  );

test("WA1 the full back goes by chance: legs, reading, orders and the team's idea", () => {
  const usual = wideShare(["overlap", "underlap"]);
  assert.ok(usual > 0.3 && usual < 0.95);
  const tired = wide.getFullBackRunChance({ attackAwareness: 50, staminaRatio: 0.2, risk: 0.3 });
  const fresh = wide.getFullBackRunChance({ attackAwareness: 90, staminaRatio: 1, risk: 0.7 });
  assert.ok(tired > 0 && fresh > tired + 0.2);
  assert.ok(wideShare(["overlap", "underlap"], { teamWeight: 0.35 }) < usual - 0.2);
});

test("WA1 with an overload in mind he leaves before the ball is out there, off his winger", () => {
  const inside = { ball: { x: 56, y: 46 }, carrier: { id: 8, role: "RCM" } };
  assert.equal(wideShare(["overlap", "underlap"], inside), 0);
  assert.ok(wideShare(["overlap"], { ...inside, overloadFlank: 1 }) > 0.3);
  const run = Array.from({ length: 50 }, (_, i) =>
    wide.planWideAttack(wideInput({ ...inside, overloadFlank: 1, tick: i * 8 })),
  ).flat().find((item) => item.kind === "overlap");
  assert.equal(run.playerId, 5, "the full back of that flank");
  assert.ok(run.target.y <= 40, "close behind the winger at y = 34, not level with the ball");
});

test("WA2 outside a winger who came in, inside one who hugs the line", () => {
  assert.ok(wide.getOverlapShare(24) > 0.8);
  assert.ok(wide.getOverlapShare(42) < 0.2);
});

test("WA3 a midfielder covers most of the runs; a second one is asked when the first misses it", () => {
  const covered = (extra) => {
    let runs = 0;
    let covers = 0;
    for (let i = 0; i < 400; i += 1) {
      const plan = wide.planWideAttack(wideInput({ tick: i * 8, ...extra }));
      if (!plan.some((run) => /lap$/.test(run.kind))) continue;
      runs += 1;
      covers += plan.some((run) => run.kind === "cover") ? 1 : 0;
    }
    return covers / runs;
  };
  const all = covered({});
  assert.ok(all > covered({ busyIds: new Set([6, 7]) }));
  assert.ok(all > 0.85);
});

test("WA4 near post run only close to goal", () => {
  assert.ok(wideShare(["near_post"], { ball: { x: 80, y: 20 } }) > 0.4);
  assert.equal(wideShare(["near_post"], { ball: { x: 80, y: 46 } }), 0);
});

test("WA5, WA7 wait for him while he comes, use him when he is there and free", () => {
  const wait = (metersBehind, closePressure = 0) =>
    wide.getOverlapWaitBonus({ metersBehind, closePressure });
  assert.ok(wait(8) > wait(8, 0.4) && wait(8, 0.4) > 0);
  assert.equal(wait(8, 0.9), 0, "nobody waits with a man on him");
  assert.equal(wait(30), 0);
  assert.equal(wait(-2), 0, "he is already there");
  const bonus = (y, x = 92) =>
    wide.getOverlapPassBonus({ side: "home", ball: { x: 74, y: 34 }, fullBack: { x, y }, opponents });
  assert.ok(bonus(32) > 5);
  assert.equal(bonus(46), 0, "still behind the ball");
  assert.equal(bonus(26, 80), 0, "a defender stands on him");
});

test("RO1-RO3 two players swap when it saves both the run", () => {
  const spots = new Map([[10, { x: 78, y: 32 }], [11, { x: 52, y: 26 }]]);
  const find = (first, second, extra = {}) =>
    rotation.findRotation({
      tick: 10, players: [first, second], spotOf: (id) => spots.get(id) ?? null,
      excludedIds: new Set(), random: () => 0.05, ...extra,
    });
  const winger = { id: 10, role: "RW", position: { x: 58, y: 28 }, read: 0.8 };
  const forward = { id: 11, role: "ST", position: { x: 72, y: 30 }, read: 0.8 };
  const swap = find(winger, forward);
  assert.deepEqual([swap.firstId, swap.secondId], [10, 11]);
  assert.equal(find(winger, forward, { random: () => 0.99 }), null, "a chance, not a rule");
  assert.equal(find(winger, { ...forward, role: "RCB" }), null, "not with a centre back");
  assert.equal(find({ ...winger, position: spots.get(10) }, { ...forward, position: spots.get(11) }), null);
  const swapped = rotation.applyRotation(
    [{ id: 10, role: "RW", formationAnchor: { x: 80, y: 30 } }, { id: 11, role: "ST", formationAnchor: { x: 50, y: 25 } }],
    swap,
  );
  assert.deepEqual(swapped.map((item) => item.role), ["ST", "RW"]);
  assert.deepEqual(swapped[0].formationAnchor, { x: 50, y: 25 });
});

const picture = (extra = {}) =>
  team.readTeamPicture({
    side: "home", ball: { x: 58, y: 48 }, own: mates(), opponents, phase: "progress",
    isTransition: false, pressure: 0.1, ...extra,
  });

test("TR1-TR2 the picture counts both teams and knows whose space it is", () => {
  const seen = picture({ ball: { x: 78, y: 34 } });
  assert.equal(seen.ballFlank, 1);
  assert.ok(seen.flanks.right.own >= 1 && seen.flanks.right.opponents >= 1);
  assert.ok(seen.controlAt({ x: 60, y: 74 }) > 0.3, "next to the own centre back");
  assert.ok(seen.controlAt({ x: 55, y: 22 }) < -0.3, "next to theirs");
  assert.ok(seen.bestSpace);
});

test("TR3 winning the ball is a counter only while they are not back", () => {
  const upfield = opponents.map((item, index) =>
    index > 2 ? { ...item, position: { ...item.position, y: 78 } } : item,
  );
  const rate = (list) =>
    team.rateTeamIdeas(picture({ isTransition: true, opponents: list })).counter.value;
  const set = opponents.map((item) => ({ ...item, position: { ...item.position, y: Math.min(item.position.y, 40) } }));
  assert.ok(rate(upfield) > rate(set) + 0.5);
  const settled = team.rateTeamIdeas(picture({ isTransition: true, opponents: set }));
  assert.ok(settled.counter.value < Math.max(...Object.values(settled).map((item) => item.value)));
});

test("TR3 the idea is held, dropped when the picture turns, and picked better by good readers", () => {
  const seen = picture({ ball: { x: 78, y: 34 } });
  const choose = (extra) =>
    team.chooseTeamIdea({ picture: seen, previous: null, tick: 10, teamRead: 0.8, random: () => 0.5, ...extra });
  const held = choose({});
  assert.equal(choose({ previous: held, tick: 14, random: () => 0.99 }), held);
  const turned = choose({ previous: { ...held, value: held.value + 0.3 }, tick: 14 });
  assert.equal(turned.startedAtTick, 14, "it fits much worse than when it was picked");
  assert.equal(choose({ previous: held, tick: 18 }).startedAtTick, 18, "its time is up");
  const ratings = team.rateTeamIdeas(seen);
  const best = Object.entries(ratings).sort((a, b) => b[1].value - a[1].value)[0][0];
  const right = (teamRead) =>
    share(400, (i) => choose({ teamRead, random: () => (i + 0.5) / 400 }).kind === best);
  assert.ok(right(1) > right(0) + 0.1);
  assert.ok(right(1) < 1, "even good readers vary");
});

test("TR4 with nobody spare behind the ball fewer players leave their place", () => {
  assert.ok(team.getRestSafetyShare({ restSafety: -1 }) < team.getRestSafetyShare({ restSafety: 2 }));
  assert.ok(team.getRestSafetyShare({ restSafety: -9 }) > 0);
  assert.ok(team.IDEA_FULL_BACK_WEIGHT.overload_flank > team.IDEA_FULL_BACK_WEIGHT.keep);
});

test("a whole match plays the team's ideas and is the same every time", () => {
  const { home, away, simulationSeed } = createBatchMatchup({ matches: 999, seed: 20261216 }, 0);
  const run = () => {
    const seen = { ideas: new Set(), plays: new Set(), wide: 0, frames: [] };
    replayMatch(createSimReplay({ home, away, simulationSeed }), {
      keepTimeline: false,
      onFrame: (frame) => {
        const attacking = frame.possession === "home" ? frame.homePlayers : frame.awayPlayers;
        const ideas = new Set();
        for (const item of attacking) {
          const intent = item.attackingIntent;
          if (intent?.teamIdea) ideas.add(intent.teamIdea.kind);
          if (intent?.play) seen.plays.add(intent.play.kind);
          if (intent?.wideRun) seen.wide += 1;
        }
        assert.ok(ideas.size <= 1, "one idea for the whole team");
        ideas.forEach((kind) => seen.ideas.add(kind));
        seen.frames.push(JSON.stringify([frame.ball, attacking.map((item) => [item.x, item.y])]));
      },
    });
    return seen;
  };
  const first = run();
  assert.ok(first.ideas.size >= 4);
  assert.ok(first.plays.size >= 3);
  assert.ok(first.wide > 0);
  assert.deepEqual(run().frames, first.frames);
});
