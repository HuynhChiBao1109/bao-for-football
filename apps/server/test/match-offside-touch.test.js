const path = require("node:path");
process.env.NODE_PATH = path.resolve(__dirname, "..");
require("node:module").Module._initPaths();
require("ts-node/register");

const test = require("node:test");
const assert = require("node:assert/strict");
const { EMatchEvent } = require("../src/modules/match/enums");
const { generateNextMatchTick } = require("../src/modules/match/match-simulation.util.ts");
const { applyMatchCommandsForFrame } = require("../src/modules/match/match-commands.util.ts");
const {
  appendMatchHistory,
  buildEngineHistory,
} = require("../src/modules/match/match-history.util.ts");
const { toClientMatchSnapshot } = require("../src/modules/match/match-client-snapshot.util.ts");
const {
  OFFSIDE_TOUCH_BALANCE,
  getOffsideTouchTiming,
} = require("../src/modules/match/match-tick-offside.ts");
const { FRAMES_PER_ACTION } = require("../src/modules/match/match-constants.ts");
const { createBatchMatchup } = require("../src/modules/match/simulation-lab/sim-batch.ts");
const {
  createSimReplay,
  hashMatchSnapshot,
  replayMatch,
} = require("../src/modules/match/simulation-lab/sim-runner.ts");

// logic.md 25.39: an offside is decided when the ball is played (OF1), the pass
// frame is an ordinary pass frame (OF2), and the whistle goes in the next frame,
// when the offside player touches the ball (OF3). A pass that somebody else
// plays first is never an offside (OF5).

const TOUCH_METERS = 1.3;
const metres = (a, b) => Math.hypot((a.x - b.x) * 0.68, (a.y - b.y) * 1.05);
const everybody = (snapshot) => [...snapshot.homePlayers, ...snapshot.awayPlayers];
const playerOf = (snapshot, id) => everybody(snapshot).find((player) => player.userPlayerId === id);
const other = (side) => (side === "home" ? "away" : "home");
const clone = (value) => JSON.parse(JSON.stringify(value));
const pendingOf = (snapshot) => snapshot.ball.loose?.offside ?? null;
const label = (snapshot) => String(snapshot.highlight.label);
const RESTART_EVENTS = new Set([
  EMatchEvent.THROW_IN,
  EMatchEvent.GOAL_KICK,
  EMatchEvent.CORNER_KICK,
  EMatchEvent.FREE_KICK,
  EMatchEvent.PENALTY,
]);

function replayOf(index) {
  const { home, away, simulationSeed } = createBatchMatchup({ matches: 200, seed: 20261216 }, index);
  return createSimReplay({ home, away, simulationSeed });
}

/** One tick from `state`, the way MatchService plays it. */
function step(state, overrides = {}) {
  const snapshot = overrides.snapshot ?? state.snapshot;
  const result = generateNextMatchTick({
    previousTicks: buildEngineHistory(state.light, snapshot),
    homeLineup: overrides.homeLineup ?? snapshot.homePlayers,
    awayLineup: overrides.awayLineup ?? snapshot.awayPlayers,
    homeTeamId: state.replay.homeTeamId,
    simulationSeed: overrides.simulationSeed ?? state.replay.simulationSeed,
  });
  assert.ok(result, "the engine gives a frame");
  return result;
}

/** The state after `result`, to step on from. `state.light` does not hold `state.snapshot` yet. */
function advance(state, result, snapshot = state.snapshot) {
  return {
    replay: state.replay,
    light: appendMatchHistory(state.light, snapshot),
    snapshot: result.snapshot,
  };
}

/** Frames from `state` until the pending offside is gone (that frame included). */
function playOut(state, maxFrames = 8) {
  const frames = [];
  let current = state;
  for (let index = 0; index < maxFrames; index += 1) {
    const result = step(current);
    frames.push(result);
    if (!pendingOf(result.snapshot)) break;
    current = advance(current, result);
  }
  return frames;
}

// Matches of the sim batch, played until they hold offside passes of every kind used below.
const FIRST_MATCHES = [12, 38, 66, 53, 6, 20];
const MATCHES = [...FIRST_MATCHES, ...Array.from({ length: 30 }, (_, index) => 70 + index)];
const passes = []; // pass frames that carry a pending offside, with the state to step on from
const cutOut = []; // OF5: offside passes a defender cut out at the pass
const allFrames = [];
function isGroundPass({ snapshot: { ball } }) {
  const inside = (value) => value > 15 && value < 85;
  return !ball.loose.aerialDrop && ball.loose.rollSpeed == null && inside(ball.x) && inside(ball.y);
}
const hasEveryKind = () =>
  passes.length >= 9 &&
  cutOut.length >= 1 &&
  passes.some(isGroundPass) &&
  passes.some((pass) => pass.snapshot.ball.loose.rollSpeed != null);
for (const [played, index] of MATCHES.entries()) {
  if (played >= FIRST_MATCHES.length && hasEveryKind()) break;
  const replay = replayOf(index);
  let light = [];
  let latest = null;
  let lineups = { homeLineup: replay.homeLineup, awayLineup: replay.awayLineup };
  for (let frameId = 0; frameId < 4_000; frameId += 1) {
    lineups = applyMatchCommandsForFrame(lineups, replay.commands, frameId);
    const result = generateNextMatchTick({
      previousTicks: buildEngineHistory(light, latest),
      homeLineup: lineups.homeLineup,
      awayLineup: lineups.awayLineup,
      homeTeamId: replay.homeTeamId,
      simulationSeed: replay.simulationSeed,
    });
    if (!result) break;
    const { snapshot, event } = result;
    const previous = latest;
    allFrames.push({ match: index, snapshot, previous, event });
    if (previous) light = appendMatchHistory(light, previous);
    // `light` now holds every frame before `snapshot`, as buildEngineHistory wants it.
    if (pendingOf(snapshot) && snapshot.highlight.event === EMatchEvent.PASS) {
      passes.push({ match: index, replay, light, snapshot, previous });
    }
    if (event.event === EMatchEvent.INTERCEPTION && event.payload?.offsideNotCalled) {
      cutOut.push({ match: index, snapshot, previous, event });
    }
    latest = snapshot;
    lineups = { homeLineup: snapshot.homePlayers, awayLineup: snapshot.awayPlayers };
    if (event.event === EMatchEvent.MATCH_END) break;
  }
}
const called = passes
  .map((pass) => ({ pass, frames: playOut(pass) }))
  .filter(({ frames }) => frames.at(-1).snapshot.highlight.event === EMatchEvent.OFFSIDE);
/** A ground pass well inside the pitch, the simplest one to move players around. */
const groundPass = passes.find(isGroundPass) ?? null;

/** A copy of the pass frame with players moved: `place(player)` returns a new spot or nothing. */
function rearranged(pass, place) {
  const snapshot = clone(pass.snapshot);
  for (const player of everybody(snapshot)) {
    const spot = place(player);
    if (!spot) continue;
    Object.assign(player, { x: spot.x, y: spot.y, vx: 0, vy: 0, targetX: spot.x, targetY: spot.y });
  }
  return snapshot;
}
/** A spot far from the ball, on the pitch. */
function farFrom(ball, index = 0) {
  return { x: ball.x < 50 ? 80 + (index % 4) * 3 : 8 + (index % 4) * 3, y: ball.y < 50 ? 78 + (index % 5) * 3 : 10 + (index % 5) * 3 };
}

test("the matches hold offside passes to test with", () => {
  assert.ok(passes.length >= 5, `${passes.length} pending offside passes`);
  assert.ok(called.length >= 4, `${called.length} of them are called`);
  assert.ok(groundPass, "a ground pass in the middle of the pitch");
});

test("OF1 / OF2: the pass frame is an ordinary pass frame; the offside is decided, not announced", () => {
  for (const { snapshot, previous } of passes) {
    const pending = pendingOf(snapshot);
    const offender = playerOf(snapshot, pending.playerId);
    const passer = playerOf(snapshot, pending.passerId);
    assert.equal(snapshot.highlight.event, EMatchEvent.PASS);
    assert.ok(!/viet vi/.test(label(snapshot)), label(snapshot));
    assert.equal(snapshot.highlight.whistleAtMs, undefined);
    assert.equal(snapshot.highlight.actorPlayerId, pending.passerId);
    assert.equal(snapshot.highlight.passStyle, pending.passStyle, "the same kind of pass");
    // The attacking side still has the ball and still attacks.
    assert.equal(offender.side, passer.side);
    assert.equal(snapshot.possession, passer.side);
    assert.equal(snapshot.ball.ownerPlayerId, null);
    assert.equal(snapshot.ball.loose.source, "pass");
    assert.equal(snapshot.ball.loose.side, passer.side);
    assert.ok(
      !["INTERCEPT", "RETREAT", "PRESS_BALL", "MARK_MAN", "RECOVER_DEFENSE"].includes(offender.aiState),
      `the offside player is not defending: ${offender.aiState}`,
    );
    // The ball left the passer's feet in this frame (or he played a loose ball first time).
    assert.ok(
      previous.ball.ownerPlayerId === pending.passerId || previous.ball.ownerPlayerId == null,
      `owner before the pass: ${previous.ball.ownerPlayerId}`,
    );
  }
});

test("OF2: clients get the pass frame without the pending offside, and nothing else changes", () => {
  const { snapshot } = passes[0];
  const sent = toClientMatchSnapshot(snapshot);
  assert.equal(sent.ball.loose.offside, undefined);
  assert.ok(pendingOf(snapshot), "the engine's own snapshot keeps it");
  const { offside: _pending, ...loose } = snapshot.ball.loose;
  assert.deepEqual(sent.ball, { ...snapshot.ball, loose });
  assert.deepEqual(sent.highlight, snapshot.highlight);
  // A frame without a pending offside is passed on as it is.
  const plain = allFrames.find(({ snapshot: frame }) => frame.ball.loose && !pendingOf(frame)).snapshot;
  assert.equal(toClientMatchSnapshot(plain).ball, plain.ball);
});

test("OF3: the whistle goes in the frame he touches the ball; the ball stops at his feet", () => {
  const balance = OFFSIDE_TOUCH_BALANCE;
  for (const { pass, frames } of called) {
    const pending = pendingOf(pass.snapshot);
    const offside = frames.at(-1).snapshot;
    const before = frames.length > 1 ? frames.at(-2).snapshot : pass.snapshot;
    const offender = playerOf(offside, pending.playerId);
    const { highlight, ball } = offside;

    // The frame before is the pass, or the ball still rolling with nobody on it (B9).
    assert.ok(pendingOf(before), "the frame before still carries it");
    assert.ok(
      before.highlight.event === EMatchEvent.PASS || before.highlight.outcome === "B9",
      label(before),
    );
    assert.equal(before.ball.ownerPlayerId, null);

    assert.match(label(offside), /viet vi khi nhan/);
    assert.equal(highlight.secondaryPlayerId, pending.playerId);
    assert.equal(highlight.teamSide, other(offender.side), "the free kick goes to the defending side");
    assert.equal(offside.possession, other(offender.side));
    assert.equal(ball.ownerPlayerId, null);
    assert.equal(ball.loose, null);

    // About 1.2 s, with the touch inside it.
    assert.ok(offside.durationMs >= balance.minFrameMs && offside.durationMs <= balance.maxFrameMs, `${offside.durationMs} ms`);
    assert.ok(highlight.whistleAtMs > 0 && highlight.whistleAtMs < offside.durationMs, `${highlight.whistleAtMs} ms`);
    // From the whistle to the end of the frame everybody stands (the web's hold, T10).
    assert.equal(highlight.restartHoldMs, offside.durationMs - highlight.whistleAtMs);

    // He is at the ball; it reached that spot at the whistle and rests there.
    assert.ok(metres(ball, offender) <= TOUCH_METERS, `${metres(ball, offender)} m from his feet`);
    const contactIndex = Math.round((highlight.whistleAtMs / offside.durationMs) * FRAMES_PER_ACTION);
    assert.equal(ball.trajectory.length, FRAMES_PER_ACTION);
    for (let index = contactIndex - 1; index < FRAMES_PER_ACTION; index += 1) {
      assert.ok(metres(ball.trajectory[index], ball) < 0.02, `path point ${index + 1} is the touch spot`);
    }
    if (metres({ x: ball.fromX, y: ball.fromY }, ball) > 1) {
      assert.ok(metres(ball.trajectory[0], ball) > 0.02 || contactIndex === 1, "before the touch it is still coming");
    }
    // Everybody has stopped by the end of the frame, a short way on from where he was.
    for (const player of everybody(offside)) {
      assert.equal(player.vx, 0, `${player.shortName} stands`);
      assert.equal(player.vy, 0, `${player.shortName} stands`);
      const was = playerOf(before, player.userPlayerId);
      assert.ok(metres(player, was) <= 12, `${player.shortName} ran ${metres(player, was)} m`);
    }
  }
});

test("OF6: the pass counts once, as not completed; the attacking side gets one offside", () => {
  for (const { pass, frames } of called) {
    const side = playerOf(pass.snapshot, pendingOf(pass.snapshot).playerId).side;
    const before = frames.length > 1 ? frames.at(-2).snapshot : pass.snapshot;
    const now = frames.at(-1).snapshot.matchStats;
    const then = before.matchStats;
    assert.equal(now[side].offsides, then[side].offsides + 1);
    assert.equal(now[other(side)].offsides, then[other(side)].offsides);
    assert.equal(now[side].passesAttempted, then[side].passesAttempted, "not counted again");
    assert.equal(
      now[side].passesCompleted,
      then[side].passesCompleted - (pass.snapshot.ball.loose.passPending ? 0 : 1),
      "the completion credited at the pass is taken back once",
    );
    assert.equal(now[other(side)].passesAttempted, then[other(side)].passesAttempted);
    // The pass itself was counted when it was played.
    const atPass = pass.snapshot.matchStats[side];
    assert.equal(atPass.passesAttempted, pass.previous.matchStats[side].passesAttempted + 1);
  }
});

test("OF6: a misplaced pass he gets to is an offside too, with no completion to take back", () => {
  const snapshot = clone(groundPass.snapshot);
  snapshot.ball.loose.passPending = true;
  const offenderId = pendingOf(snapshot).playerId;
  const offender = playerOf(snapshot, offenderId);
  Object.assign(offender, { x: snapshot.ball.x, y: snapshot.ball.y, vx: 0, vy: 0 });
  // Nobody else is near enough to win it before he touches it.
  for (const player of everybody(snapshot)) {
    if (player.side !== offender.side && metres(player, snapshot.ball) < 15) {
      player.x = snapshot.ball.x > 50 ? 15 : 85;
    }
  }
  const result = step(groundPass, { snapshot });
  assert.equal(result.snapshot.highlight.event, EMatchEvent.OFFSIDE);
  const side = offender.side;
  assert.equal(result.snapshot.matchStats[side].passesCompleted, snapshot.matchStats[side].passesCompleted);
  assert.equal(result.snapshot.matchStats[side].passesAttempted, snapshot.matchStats[side].passesAttempted);
  assert.equal(result.snapshot.matchStats[side].offsides, snapshot.matchStats[side].offsides + 1);
});

test("OF4: an indirect free kick for the defending side where he touched the ball, off the lines", () => {
  let restarts = 0;
  for (const { pass, frames } of called) {
    const offside = frames.at(-1);
    // logic.md 25.52: play is called back for an earlier foul instead.
    if (offside.snapshot.advantage?.status === "lost") continue;
    let state = pass;
    for (const frame of frames) state = advance(state, frame);
    const restart = step(state).snapshot;
    // The whistle for half-time or full time came first: no free kick is taken.
    if ([EMatchEvent.FIRST_HALF_END, EMatchEvent.MATCH_END].includes(restart.highlight.event)) continue;
    restarts += 1;
    const spot = {
      x: Math.min(94, Math.max(6, offside.snapshot.ball.x)),
      y: Math.min(94, Math.max(6, offside.snapshot.ball.y)),
    };
    assert.equal(restart.highlight.event, EMatchEvent.FREE_KICK);
    assert.equal(restart.restart.kind, "indirect_free_kick");
    assert.equal(restart.restart.source, "offside");
    assert.ok(metres(restart.restart.spot, spot) < 0.02, "at the touch");
    assert.equal(restart.possession, offside.snapshot.possession);
    assert.ok(metres(restart.restart.spot, offside.snapshot.ball) <= 3, "the touch spot, moved in from a line at most");
  }
  assert.ok(restarts >= 1, "at least one free kick was seen");
  // OF4: a touch right on a line is taken 6 units in.
  const snapshot = clone(groundPass.snapshot);
  const offender = playerOf(snapshot, pendingOf(snapshot).playerId);
  Object.assign(snapshot.ball, { x: 4.8, y: 50, fromX: 30, fromY: 50 });
  Object.assign(offender, { x: 4.9, y: 50, vx: 0, vy: 0 });
  const offside = step(groundPass, { snapshot });
  assert.equal(offside.snapshot.highlight.event, EMatchEvent.OFFSIDE);
  assert.ok(metres(offside.snapshot.ball, playerOf(offside.snapshot, offender.userPlayerId)) <= TOUCH_METERS);
  const restart = step(advance(groundPass, offside, snapshot)).snapshot;
  assert.equal(restart.highlight.event, EMatchEvent.FREE_KICK);
  assert.equal(restart.restart.spot.x, 6);
});

test("OF5: a pass cut out at once is an interception, never an offside", () => {
  assert.ok(cutOut.length >= 1, `${cutOut.length} offside passes were cut out in these matches`);
  for (const { snapshot, previous, event } of cutOut) {
    assert.equal(snapshot.highlight.event, EMatchEvent.INTERCEPTION);
    assert.equal(event.payload.receiverWasOffsideAtPass, true);
    assert.equal(pendingOf(snapshot), null, "nothing is left pending");
    assert.equal(snapshot.highlight.whistleAtMs, undefined);
    for (const side of ["home", "away"]) {
      assert.equal(snapshot.matchStats[side].offsides, previous.matchStats[side].offsides);
    }
  }
});

test("OF5: a defender who gets to the ball first plays on; the offside is gone", () => {
  const ball = groundPass.snapshot.ball;
  const pending = pendingOf(groundPass.snapshot);
  const attackingSide = playerOf(groundPass.snapshot, pending.playerId).side;
  const defender = everybody(groundPass.snapshot)
    .filter((player) => player.side !== attackingSide && player.role !== "GK")
    .sort((a, b) => metres(a, ball) - metres(b, ball))[0];
  const snapshot = rearranged(groundPass, (player) =>
    player.userPlayerId === defender.userPlayerId
      ? { x: ball.x, y: ball.y }
      : player.userPlayerId === pending.playerId
        ? farFrom(ball)
        : null,
  );
  const frames = playOut({ ...groundPass, snapshot });
  const last = frames.at(-1).snapshot;
  assert.ok(frames.every((frame) => frame.snapshot.highlight.event !== EMatchEvent.OFFSIDE));
  assert.equal(pendingOf(last), null);
  assert.equal(last.ball.ownerPlayerId, defender.userPlayerId, label(last));
  assert.equal(last.highlight.event, EMatchEvent.INTERCEPTION);
  assert.equal(last.matchStats[attackingSide].offsides, snapshot.matchStats[attackingSide].offsides);
});

test("a team-mate who was onside and gets there first plays on; no offside", () => {
  const ball = groundPass.snapshot.ball;
  const pending = pendingOf(groundPass.snapshot);
  const attackingSide = playerOf(groundPass.snapshot, pending.playerId).side;
  const mate = everybody(groundPass.snapshot)
    .filter(
      (player) =>
        player.side === attackingSide &&
        player.role !== "GK" &&
        player.userPlayerId !== pending.playerId &&
        player.userPlayerId !== pending.passerId,
    )
    .sort((a, b) => metres(a, ball) - metres(b, ball))[0];
  let moved = 0;
  const snapshot = rearranged(groundPass, (player) => {
    if (player.userPlayerId === mate.userPlayerId) return { x: ball.x, y: ball.y };
    if (player.userPlayerId === pending.playerId) return farFrom(ball);
    // Opponents near the ball step away, so it is the team-mate's ball.
    if (player.side !== attackingSide && player.role !== "GK" && metres(player, ball) < 25) {
      moved += 1;
      return farFrom(ball, moved);
    }
    return null;
  });
  const frames = playOut({ ...groundPass, snapshot });
  const last = frames.at(-1).snapshot;
  assert.ok(frames.every((frame) => frame.snapshot.highlight.event !== EMatchEvent.OFFSIDE));
  assert.equal(pendingOf(last), null);
  assert.equal(last.ball.ownerPlayerId, mate.userPlayerId, label(last));
  assert.equal(last.possession, attackingSide);
  assert.equal(last.matchStats[attackingSide].offsides, snapshot.matchStats[attackingSide].offsides);
});

test("B9: while nobody is on the ball the offside stays pending; his touch then calls it", () => {
  const ball = groundPass.snapshot.ball;
  const pending = pendingOf(groundPass.snapshot);
  let moved = 0;
  const empty = rearranged(groundPass, (player) => {
    if (player.role === "GK" || metres(player, ball) >= 30) return null;
    moved += 1;
    return farFrom(ball, moved);
  });
  const rolling = step(groundPass, { snapshot: empty });
  assert.equal(rolling.snapshot.highlight.outcome, "B9", label(rolling.snapshot));
  assert.deepEqual(pendingOf(rolling.snapshot), pending, "carried on in the snapshot");
  assert.equal(rolling.snapshot.highlight.whistleAtMs, undefined);
  assert.equal(rolling.snapshot.possession, empty.possession);

  const reached = clone(rolling.snapshot);
  const offender = playerOf(reached, pending.playerId);
  Object.assign(offender, { x: reached.ball.x, y: reached.ball.y, vx: 0, vy: 0 });
  const state = advance({ ...groundPass, snapshot: empty }, rolling, empty);
  const offside = step(state, { snapshot: reached }).snapshot;
  assert.equal(offside.highlight.event, EMatchEvent.OFFSIDE);
  assert.equal(offside.highlight.secondaryPlayerId, pending.playerId);
  assert.ok(metres(offside.ball, playerOf(offside, pending.playerId)) <= TOUCH_METERS);
});

test("a ball that goes out of play is a throw-in, goal kick or corner, not an offside", () => {
  const snapshot = clone(groundPass.snapshot);
  snapshot.ball.x = 97.5;
  const frames = playOut({ ...groundPass, snapshot }, 4);
  assert.ok(frames.every((frame) => frame.snapshot.highlight.event !== EMatchEvent.OFFSIDE));
  assert.equal(pendingOf(frames[0].snapshot), null);
  assert.ok(
    [EMatchEvent.THROW_IN, EMatchEvent.GOAL_KICK, EMatchEvent.CORNER_KICK].includes(
      frames[0].snapshot.highlight.event,
    ),
    label(frames[0].snapshot),
  );
});

test("the half-time or full-time whistle between the two frames ends it: no offside", () => {
  for (const phase of ["first_half", "second_half"]) {
    const snapshot = clone(groundPass.snapshot);
    snapshot.phase = phase;
    snapshot.second = phase === "first_half" ? 122.66 : 245.32;
    // logic.md 25.43: the added time (1 and 2 minutes) is about to run out.
    snapshot.addedTime = phase === "first_half" ? { half: 1, lostSeconds: 0, minutes: 1 } : { half: 2, lostSeconds: 0, minutes: 2 };
    // logic.md 25.16 E2: with the ball near a goal the referee lets the attack
    // finish (the offside is then called first). In midfield he blows on time.
    snapshot.ball.y = 50;
    snapshot.ball.fromY = 50;
    const whistle = step(groundPass, { snapshot });
    assert.equal(
      whistle.snapshot.highlight.event,
      phase === "first_half" ? EMatchEvent.FIRST_HALF_END : EMatchEvent.MATCH_END,
      label(whistle.snapshot),
    );
    assert.equal(pendingOf(whistle.snapshot), null);
    const side = playerOf(snapshot, pendingOf(snapshot).playerId).side;
    assert.equal(whistle.snapshot.matchStats[side].offsides, snapshot.matchStats[side].offsides);
    if (phase === "first_half") {
      // The second half starts clean.
      let state = advance(groundPass, whistle, snapshot);
      for (let index = 0; index < 6; index += 1) {
        const next = step(state);
        assert.notEqual(next.snapshot.highlight.event, EMatchEvent.OFFSIDE);
        assert.equal(pendingOf(next.snapshot), null);
        state = advance(state, next);
      }
    }
  }
});

test("a coach command between the two frames does not lose the offside", () => {
  const { pass, frames } = called.find(({ frames: list }) => list.length === 1);
  const pending = pendingOf(pass.snapshot);
  const attackingSide = playerOf(pass.snapshot, pending.playerId).side;
  const command = {
    type: "tactics",
    frameId: pass.snapshot.frameId + 1,
    side: attackingSide,
    payload: {
      mentality: "ultra_attacking",
      defensiveWidth: 9,
      defensiveDepth: 10,
      buildUpPlay: "counter_attack",
      chanceCreation: "long_ball",
      attackingWidth: 10,
      playersInBox: 10,
      corners: 5,
      freeKicks: 5,
    },
  };
  const lineups = applyMatchCommandsForFrame(
    { homeLineup: pass.snapshot.homePlayers, awayLineup: pass.snapshot.awayPlayers },
    [command],
    command.frameId,
  );
  const commanded = step(pass, lineups).snapshot;
  const plain = frames[0].snapshot;
  assert.notDeepEqual(
    playerOf(commanded, pending.playerId).teamTactics,
    playerOf(pass.snapshot, pending.playerId).teamTactics,
    "the command is applied in this frame",
  );
  assert.equal(commanded.highlight.event, EMatchEvent.OFFSIDE);
  assert.equal(commanded.highlight.secondaryPlayerId, pending.playerId);
  assert.equal(commanded.highlight.whistleAtMs, plain.highlight.whistleAtMs);
  assert.deepEqual(
    { x: commanded.ball.x, y: commanded.ball.y },
    { x: plain.ball.x, y: plain.ball.y },
    "the same touch",
  );
});

test("the pending offside lives in the snapshot: a stored frame replays to the same call", () => {
  for (const { pass, frames } of called) {
    // What Redis does to the latest snapshot and the history.
    const stored = { ...pass, snapshot: clone(pass.snapshot), light: clone(pass.light) };
    const again = playOut(stored);
    assert.deepEqual(
      again.map((frame) => hashMatchSnapshot(frame.snapshot)),
      frames.map((frame) => hashMatchSnapshot(frame.snapshot)),
    );
  }
  // And a whole match with offsides is the same match twice, with light or full history.
  const replay = replayOf(MATCHES[0]);
  const light = replayMatch(replay, { keepTimeline: false });
  const full = replayMatch(replay, { keepTimeline: false, history: "full" });
  assert.equal(light.finished, true);
  assert.deepEqual(light.frameHashes, full.frameHashes);
});

test("restarts are never offside: only an open-play pass carries a pending offside", () => {
  let carried = 0;
  for (const { snapshot, previous } of allFrames) {
    if (!pendingOf(snapshot)) continue;
    carried += 1;
    const { event, outcome } = snapshot.highlight;
    assert.ok(!RESTART_EVENTS.has(event), label(snapshot));
    if (event === EMatchEvent.PASS) {
      assert.ok(!/phat goc|nem bien|phat bong len/.test(label(snapshot)), label(snapshot));
      assert.ok(!RESTART_EVENTS.has(previous.highlight.event), `after ${label(previous)}`);
    } else {
      assert.equal(outcome, "B9", label(snapshot));
    }
  }
  assert.ok(carried >= passes.length);
  // Every whistle follows a frame that carried it: never on the pass frame itself.
  for (const { snapshot, previous } of allFrames) {
    if (snapshot.highlight.event !== EMatchEvent.OFFSIDE) continue;
    assert.ok(pendingOf(previous), `whistle without a pending offside: ${label(snapshot)}`);
    assert.equal(previous.ball.ownerPlayerId, null, "the ball was already on its way");
  }
});

test("lofted ball with an aerial duel: his header is an offside, the defender's is not", () => {
  const lofted = passes.find((pass) => pass.snapshot.ball.loose.rollSpeed != null);
  assert.ok(lofted, "a lofted offside pass");
  const pending = pendingOf(lofted.snapshot);
  const ball = lofted.snapshot.ball;
  const attackingSide = playerOf(lofted.snapshot, pending.playerId).side;
  const defender = everybody(lofted.snapshot)
    .filter((player) => player.side !== attackingSide && player.role !== "GK")
    .sort((a, b) => metres(a, ball) - metres(b, ball))[0];
  // Both are under the ball as it drops: the duel of logic.md 25.21 is played.
  const snapshot = rearranged(lofted, (player) =>
    player.userPlayerId === pending.playerId
      ? { x: ball.x + 0.4, y: ball.y }
      : player.userPlayerId === defender.userPlayerId
        ? { x: ball.x - 0.4, y: ball.y }
        : null,
  );
  snapshot.ball.loose.aerialDrop = { goerId: defender.userPlayerId, attackBonus: 0 };
  const seen = { offside: 0, defence: 0, other: 0 };
  for (let seed = 0; seed < 240; seed += 1) {
    const result = step(lofted, { snapshot, simulationSeed: seed }).snapshot;
    const event = result.highlight.event;
    if (event === EMatchEvent.OFFSIDE) {
      seen.offside += 1;
      assert.equal(result.highlight.secondaryPlayerId, pending.playerId);
      assert.ok(metres(result.ball, playerOf(result, pending.playerId)) <= TOUCH_METERS);
      assert.equal(result.matchStats[attackingSide].offsides, snapshot.matchStats[attackingSide].offsides + 1);
      continue;
    }
    // Anything else: the defender played it, or the attacker fouled him. No offside, nothing pending.
    assert.equal(pendingOf(result), null, label(result));
    assert.equal(result.matchStats[attackingSide].offsides, snapshot.matchStats[attackingSide].offsides);
    assert.ok(!/viet vi/.test(label(result)));
    const byDefence =
      result.highlight.teamSide !== attackingSide || result.ball.lastTouchSide !== attackingSide;
    if (byDefence) seen.defence += 1;
    else seen.other += 1;
    // The offside player never comes away with the ball.
    assert.notEqual(result.ball.ownerPlayerId, pending.playerId, label(result));
  }
  assert.ok(seen.offside >= 20 && seen.defence >= 20, JSON.stringify(seen));
  assert.equal(seen.other, 0, JSON.stringify(seen));
});

test("a 50-50 with a defender: his touch or a shared touch is an offside, the defender's win is not", () => {
  const ball = groundPass.snapshot.ball;
  const pending = pendingOf(groundPass.snapshot);
  const attackingSide = playerOf(groundPass.snapshot, pending.playerId).side;
  // A defender still getting up from a tackle cannot contest anything.
  const defender = everybody(groundPass.snapshot)
    .filter(
      (player) =>
        player.side !== attackingSide &&
        player.role !== "GK" &&
        player.aiState !== "TACKLE_RECOVERY",
    )
    .sort((a, b) => metres(a, ball) - metres(b, ball))[0];
  // Both equally near a misplaced pass: nobody has the receiver's priority (B7 / B8).
  const snapshot = rearranged(groundPass, (player) =>
    player.userPlayerId === pending.playerId
      ? { x: ball.x + 0.3, y: ball.y }
      : player.userPlayerId === defender.userPlayerId
        ? { x: ball.x - 0.3, y: ball.y }
        : null,
  );
  snapshot.ball.loose.passPending = true;
  Object.assign(snapshot.ball, { fromX: ball.x, fromY: ball.y });
  const seen = { offside: 0, defender: 0 };
  for (let seed = 0; seed < 200; seed += 1) {
    const result = step(groundPass, { snapshot, simulationSeed: seed }).snapshot;
    if (result.highlight.event === EMatchEvent.OFFSIDE) {
      seen.offside += 1;
      assert.ok(metres(result.ball, playerOf(result, pending.playerId)) <= TOUCH_METERS);
      continue;
    }
    // Never a scramble frame (B8) with the offside player in it, never his ball.
    assert.equal(result.highlight.event, EMatchEvent.INTERCEPTION, label(result));
    assert.equal(result.ball.ownerPlayerId, defender.userPlayerId);
    assert.equal(pendingOf(result), null);
    seen.defender += 1;
  }
  assert.ok(seen.offside >= 20 && seen.defender >= 20, JSON.stringify(seen));
});

test("OF3: the touch falls on a point of the ball's path and the frame lasts about 1.2 s", () => {
  const balance = OFFSIDE_TOUCH_BALANCE;
  for (let touchMs = 0; touchMs <= 2_400; touchMs += 25) {
    const timing = getOffsideTouchTiming(touchMs);
    assert.ok(timing.contactIndex >= 1 && timing.contactIndex <= FRAMES_PER_ACTION - 1);
    assert.ok(timing.durationMs >= balance.minFrameMs && timing.durationMs <= balance.maxFrameMs);
    assert.equal(
      timing.whistleAtMs,
      Math.round((timing.durationMs * timing.contactIndex) / FRAMES_PER_ACTION),
    );
    assert.ok(timing.whistleAtMs < timing.durationMs);
    // Everybody has at least a third of a second to slow down and stand.
    assert.ok(timing.durationMs - timing.whistleAtMs >= 160, `${touchMs}: ${JSON.stringify(timing)}`);
    if (touchMs >= 400 && touchMs <= 1_000) {
      assert.ok(Math.abs(timing.whistleAtMs - touchMs) <= 60, `${touchMs}: ${JSON.stringify(timing)}`);
    }
  }
});
