const path = require("node:path");
process.env.NODE_PATH = path.resolve(__dirname, "..");
require("node:module").Module._initPaths();
require("ts-node/register");

const test = require("node:test");
const assert = require("node:assert/strict");
const {
  BALL_FLIGHT_BALANCE,
  getDeflectionSpeed,
  getHeaderClearanceSpeed,
  getKickedClearanceDurationMs,
  getKickedClearanceSpeed,
  getLoftedBounceKeep,
  getLoftedReceiveMeeting,
  getReboundFlightTiming,
  metersBetween,
  rollBall,
  rollDistance,
} = require("../src/modules/match/match-ball-flight.util.ts");
const { createBatchMatchup } = require("../src/modules/match/simulation-lab/sim-batch.ts");
const {
  createSimReplay,
  replayMatch,
} = require("../src/modules/match/simulation-lab/sim-runner.ts");

// logic.md 25.23 BF1–BF8: how lofted balls, clearances and rebounds move.

function seeded(seed) {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

function mean(count, sample) {
  let total = 0;
  for (let index = 0; index < count; index += 1) total += sample(index);
  return total / count;
}

test("BF2: a stronger header sends the clearance away faster, with some spread", () => {
  const random = seeded(7);
  const weak = mean(400, () => getHeaderClearanceSpeed(0.2, random));
  const strong = mean(400, () => getHeaderClearanceSpeed(0.9, random));
  assert.ok(strong > weak + 2, `strong ${strong} vs weak ${weak}`);
  const samples = Array.from({ length: 200 }, () => getHeaderClearanceSpeed(0.5, random));
  assert.ok(Math.min(...samples) >= BALL_FLIGHT_BALANCE.headerSpeedMin * 0.84);
  assert.ok(Math.max(...samples) <= BALL_FLIGHT_BALANCE.headerSpeedMax * 1.16);
  assert.ok(Math.max(...samples) - Math.min(...samples) > 1, "not one fixed speed");
});

test("BF2: a ball off a leg keeps only part of its pace", () => {
  const random = seeded(11);
  for (let index = 0; index < 100; index += 1) {
    const speed = getDeflectionSpeed(20, random);
    assert.ok(speed >= 20 * 0.25 - 1e-9 && speed <= 20 * 0.45 + 1e-9, `${speed}`);
  }
});

test("BF3: a cleaner strike flies faster; the frame is contact plus flight", () => {
  const random = seeded(3);
  const poor = mean(400, () => getKickedClearanceSpeed(0.2, random));
  const clean = mean(400, () => getKickedClearanceSpeed(0.9, random));
  assert.ok(clean > poor + 3, `clean ${clean} vs poor ${poor}`);
  assert.equal(
    getKickedClearanceDurationMs(40, 20),
    Math.round((BALL_FLIGHT_BALANCE.kickedContactSeconds + 2) * 1000),
  );
  // A 30 m clearance is no longer a 1 s rocket.
  assert.ok(getKickedClearanceDurationMs(30, 20) >= 1500);
});

test("BF1: the frame holds both legs and the touch; a slow rebound takes the larger share", () => {
  const fast = getReboundFlightTiming({
    incomingMeters: 28,
    incomingSpeed: 28,
    outgoingMeters: 16,
    outgoingSpeed: 16,
  });
  assert.equal(fast.durationMs, Math.round((1 + BALL_FLIGHT_BALANCE.contactSeconds + 1) * 1000));
  assert.ok(Math.abs(fast.contactShare - 0.5) < 0.05);
  const slow = getReboundFlightTiming({
    incomingMeters: 28,
    incomingSpeed: 28,
    outgoingMeters: 16,
    outgoingSpeed: 8,
  });
  assert.ok(slow.durationMs > fast.durationMs);
  assert.ok(slow.contactShare < fast.contactShare);
});

test("BF6: a good lofted passer makes the ball sit up; a poor one sees it skid on", () => {
  const random = seeded(19);
  const poor = mean(500, () => getLoftedBounceKeep(35, random));
  const good = mean(500, () => getLoftedBounceKeep(90, random));
  assert.ok(good < poor - 0.1, `good ${good} vs poor ${poor}`);
  const samples = Array.from({ length: 200 }, () => getLoftedBounceKeep(60, random));
  assert.ok(Math.max(...samples) - Math.min(...samples) > 0.08, "not one fixed share");
});

test("BF7: a loose ball slows down, stops, and rolls the same in steps or at once", () => {
  const start = 10;
  const once = rollDistance(start, 10);
  const stopMeters = (start * start) / (2 * BALL_FLIGHT_BALANCE.rollDeceleration);
  assert.ok(Math.abs(once.meters - stopMeters) < 1e-6);
  assert.equal(once.speed, 0);
  const first = rollDistance(start, 0.46);
  const second = rollDistance(first.speed, 0.46);
  assert.ok(first.meters > second.meters, "it slows down");
  assert.ok(first.speed > 0 && second.speed < first.speed);
  assert.equal(rollDistance(BALL_FLIGHT_BALANCE.stopSpeed * 0.5, 1).meters, 0);
  const rolled = rollBall({ from: { x: 50, y: 50 }, heading: { x: 0, y: 1 }, speed: start, seconds: 0.46 });
  assert.ok(Math.abs(metersBetween({ x: 50, y: 50 }, rolled.point) - first.meters) < 1e-6);
  assert.ok(rolled.point.y > 50 && Math.abs(rolled.point.x - 50) < 1e-9);
});

test("BF5: the receiver meets the ball beyond where it landed, never pulls it back", () => {
  const passOrigin = { x: 30, y: 70 };
  const landing = { x: 40, y: 45 };
  const heading = { x: (landing.x - passOrigin.x) * 0.68, y: (landing.y - passOrigin.y) * 1.05 };
  const along = (point) =>
    ((point.x - landing.x) * 0.68 * heading.x + (point.y - landing.y) * 1.05 * heading.y) /
    Math.hypot(heading.x, heading.y);
  for (const receiver of [
    { x: 39, y: 47.5 },
    { x: 43, y: 46 },
    { x: 40, y: 42.5 },
    // Far behind with a lively bounce: it runs on only as far as he can meet it.
    { x: 37, y: 50 },
  ]) {
    const meeting = getLoftedReceiveMeeting({
      passOrigin,
      landing,
      receiver,
      receiverSpeed: 7,
      bounceSpeed: 8,
    });
    assert.ok(meeting, "a receiver off the spot runs to it");
    assert.ok(along(meeting.ball) >= -1e-6, "the ball is not pulled back");
    assert.ok(metersBetween(meeting.receiverAt, meeting.ball) <= 0.6);
    assert.ok(meeting.durationMs >= BALL_FLIGHT_BALANCE.minReceiveMs);
    assert.ok(meeting.durationMs <= BALL_FLIGHT_BALANCE.maxReceiveMs);
  }
  const behind = { x: 39, y: 47.5 };
  const slow = getLoftedReceiveMeeting({ passOrigin, landing, receiver: behind, receiverSpeed: 5.6, bounceSpeed: 4 });
  const quick = getLoftedReceiveMeeting({ passOrigin, landing, receiver: behind, receiverSpeed: 8.4, bounceSpeed: 4 });
  assert.ok(quick.durationMs <= slow.durationMs);
  assert.ok(along(quick.ball) <= along(slow.ball), "a quick receiver lets it run on less");
  const dead = getLoftedReceiveMeeting({ passOrigin, landing, receiver: behind, receiverSpeed: 7, bounceSpeed: 2 });
  const lively = getLoftedReceiveMeeting({ passOrigin, landing, receiver: behind, receiverSpeed: 7, bounceSpeed: 6 });
  assert.ok(along(lively.ball) > along(dead.ball), "a livelier bounce runs on further");
  assert.equal(
    getLoftedReceiveMeeting({ passOrigin, landing, receiver: landing, receiverSpeed: 7, bounceSpeed: 8 }),
    null,
  );
  // Out of reach of one receive frame: the usual race decides it.
  assert.equal(
    getLoftedReceiveMeeting({ passOrigin, landing, receiver: { x: 30, y: 60 }, receiverSpeed: 7, bounceSpeed: 8 }),
    null,
  );
});

const {
  LOFTED_FLIGHT_BALANCE,
  getKickFlightScale,
  getLoftedFlightSeconds,
} = require("../src/modules/match/match-ball-flight.util.ts");
const {
  getMatchActionDurationMs,
  getMatchMovementDeltaSeconds,
} = require("../src/modules/match/match-flow.util.ts");
const { getFlightSeconds } = require("../src/modules/match/match-aerial-duel.util.ts");

test("BF10: a lofted ball hangs ~1.5–2 s over 30 m and ~2.5–3.5 s over 50–60 m", () => {
  const thirty = getLoftedFlightSeconds(30, "lofted");
  const fifty = getLoftedFlightSeconds(50, "lofted");
  const goalKick = getLoftedFlightSeconds(60, "keeper");
  assert.ok(thirty >= 1.5 && thirty <= 2, `30 m ${thirty}`);
  assert.ok(fifty >= 2.4 && fifty <= 3.2, `50 m ${fifty}`);
  assert.ok(goalKick >= 3 && goalKick <= 3.6, `goal kick 60 m ${goalKick}`);
  assert.ok(getLoftedFlightSeconds(30, "cross") < thirty, "a cross is whipped in quicker");
  assert.ok(getLoftedFlightSeconds(40, "keeper") > getLoftedFlightSeconds(40, "lofted"));
  assert.equal(getLoftedFlightSeconds(500, "keeper"), LOFTED_FLIGHT_BALANCE.maxSeconds);
});

test("BF11: a stronger kick flies flatter and quicker; a good lofted passer is more even", () => {
  const random = seeded(23);
  const weak = mean(600, () => getKickFlightScale({ kickingPower: 30, loftedPass: 60, random }));
  const strong = mean(600, () => getKickFlightScale({ kickingPower: 90, loftedPass: 60, random }));
  assert.ok(strong < weak - 0.08, `strong ${strong} vs weak ${weak}`);
  const spreadOf = (loftedPass) => {
    const passRandom = seeded(loftedPass + 1);
    const values = Array.from({ length: 400 }, () =>
      getKickFlightScale({ kickingPower: 0, loftedPass, random: passRandom }),
    );
    // kickingPower 0 still drives some balls: compare only the floated ones.
    const floated = values.filter((value) => value > 0.98);
    return Math.max(...floated) - Math.min(...floated);
  };
  assert.ok(spreadOf(95) < spreadOf(20), "a precise passer weights it more evenly");
});

test("BF10/BF14: the pass frame follows the flight; a ground pass stays much quicker", () => {
  const lofted = getMatchActionDurationMs({ kind: "pass", distance: 40, style: "long", meters: 40 });
  const ground = getMatchActionDurationMs({ kind: "pass", distance: 40, style: "short" });
  assert.equal(lofted, Math.round(getLoftedFlightSeconds(40, "lofted") * 1000));
  assert.ok(ground < lofted * 0.6, `ground ${ground} vs lofted ${lofted}`);
  const keeper = getMatchActionDurationMs({ kind: "pass", distance: 55, style: "long", meters: 55, isKeeper: true });
  assert.ok(keeper > 2900, `keeper long kick ${keeper}`);
});

test("BF12: players keep running for the whole flight of a long ball", () => {
  const flight = getMatchMovementDeltaSeconds({ durationMs: 3000, isOpenPlay: true, baseTickSeconds: 0.1, isBallFlight: true });
  const other = getMatchMovementDeltaSeconds({ durationMs: 3000, isOpenPlay: true, baseTickSeconds: 0.1 });
  assert.ok(flight > 2 && other <= 0.9, `flight ${flight} other ${other}`);
});

test("BF15: players run for the whole flight of a lofted ball, 72 % of other frames", () => {
  const base = { durationMs: 1600, isOpenPlay: true, baseTickSeconds: 0.1, isBallFlight: true };
  assert.equal(getMatchMovementDeltaSeconds({ ...base, isLoftedFlight: true }), 1.6);
  assert.ok(Math.abs(getMatchMovementDeltaSeconds(base) - 1.152) < 1e-9);
  assert.equal(
    getMatchMovementDeltaSeconds({ ...base, durationMs: 3600, isLoftedFlight: true }),
    3.6,
  );
});

const {
  ROLLING_RECEIVE_BALANCE,
  getGroundPassArrivalSpeed,
  getRollingReceiveMeeting,
} = require("../src/modules/match/match-ball-flight.util.ts");

test("LB1–LB2: a rolling ball is met on its own line, never behind where it is", () => {
  const ball = { x: 50, y: 50 };
  const heading = { x: 0, y: -1 }; // running toward y = 0
  const along = (point) => -(point.y - ball.y) * 1.05;
  // Behind the ball (it rolls away from him): he chases it a little further on.
  const chase = getRollingReceiveMeeting({ ball, heading, ballSpeed: 8, receiver: { x: 50, y: 52 }, receiverSpeed: 7 });
  assert.ok(chase && along(chase.ball) >= 0, "never pulled back");
  const direct = (2 * 1.05) / 7;
  assert.ok(chase.runSeconds <= direct + ROLLING_RECEIVE_BALANCE.maxLateSeconds + 0.03);
  // In front of it (it rolls toward him): they meet between, he hardly runs.
  const toward = getRollingReceiveMeeting({ ball, heading, ballSpeed: 8, receiver: { x: 50, y: 47 }, receiverSpeed: 7 });
  assert.ok(toward && along(toward.ball) > 0 && toward.ball.y > 47 - 1e-9);
  assert.ok(toward.runSeconds < (3 * 1.05) / 7);
  // A still ball: he goes to it.
  const still = getRollingReceiveMeeting({ ball, heading: null, ballSpeed: 0, receiver: { x: 53, y: 50 }, receiverSpeed: 7 });
  assert.deepEqual(still.ball, ball);
  // Already at it, or out of one frame's reach: unchanged.
  assert.equal(getRollingReceiveMeeting({ ball, heading, ballSpeed: 8, receiver: ball, receiverSpeed: 7 }), null);
  assert.equal(getRollingReceiveMeeting({ ball, heading, ballSpeed: 8, receiver: { x: 50, y: 70 }, receiverSpeed: 7 }), null);
});

test("LB2: a longer ground pass still has more pace at its target", () => {
  assert.ok(getGroundPassArrivalSpeed(30) > getGroundPassArrivalSpeed(10));
  assert.ok(getGroundPassArrivalSpeed(5) >= 6 && getGroundPassArrivalSpeed(80) <= 12);
});

test("BF13: the aerial duel reads the same flight time as the pass frame", () => {
  const from = { x: 50, y: 90 };
  const landing = { x: 50, y: 52 };
  const meters = Math.hypot(0, (landing.y - from.y) * 1.05);
  assert.equal(getFlightSeconds({ from, landing, flightSeconds: 2.4 }), 2.4);
  assert.ok(Math.abs(getFlightSeconds({ from, landing, passStyle: "long" }) - getLoftedFlightSeconds(meters, "lofted")) < 1e-9);
});

// --- whole matches ----------------------------------------------------------

const LOFTED = new Set(["long", "lob", "cross", "switch"]);
const meters = (left, right) => Math.hypot((left.x - right.x) * 0.68, (left.y - right.y) * 1.05);
const matches = [0, 1, 2].map((index) => {
  const { home, away, simulationSeed } = createBatchMatchup({ matches: 200, seed: 20261216 }, index);
  return replayMatch(createSimReplay({ home, away, simulationSeed })).timeline;
});

test("BF5 in play: a received lofted pass is not pulled back to the receiver", () => {
  let received = 0;
  let pulledBack = 0;
  for (const timeline of matches) {
    for (let index = 1; index < timeline.length - 1; index += 1) {
      const pass = timeline[index];
      const next = timeline[index + 1];
      if (pass.highlight.event !== 35 || !LOFTED.has(String(pass.highlight.passStyle ?? ""))) continue;
      if (/^C/.test(String(pass.highlight.outcome ?? ""))) continue;
      if (next.ball.ownerPlayerId == null || next.highlight.event !== 39) continue;
      // Only the plain control: a first-time turn or dribble may go back on purpose.
      if (!/nhan bong|khong che/.test(String(next.highlight.label ?? ""))) continue;
      const from = { x: pass.ball.fromX, y: pass.ball.fromY };
      const landing = { x: pass.ball.x, y: pass.ball.y };
      const length = meters(from, landing);
      if (length < 1) continue;
      const alongOf = (point) =>
        ((point.x - landing.x) * 0.68 * (landing.x - from.x) * 0.68 +
          (point.y - landing.y) * 1.05 * (landing.y - from.y) * 1.05) /
        length;
      // A receiver already at the ball may take his first touch back the way it
      // came; since logic.md 25.21 AD17 he usually meets the drop, so every
      // plain control counts and only the ones from further away can be pulled.
      const receiver = [...pass.homePlayers, ...pass.awayPlayers].find(
        (player) => player.userPlayerId === next.ball.ownerPlayerId,
      );
      if (!receiver) continue;
      received += 1;
      if (meters(receiver, landing) > 1 && alongOf(next.ball) < -1) pulledBack += 1;
    }
  }
  assert.ok(received > 20, `received ${received}`);
  assert.ok(pulledBack / received <= 0.05, `${pulledBack}/${received} pulled back`);
});

test("LB1 in play: a ball being taken never goes back before he touches it", () => {
  let taken = 0;
  let pulledBack = 0;
  for (const timeline of matches) {
    for (let index = 1; index < timeline.length - 1; index += 1) {
      const before = timeline[index];
      const frame = timeline[index + 1];
      if (before.ball.ownerPlayerId != null || frame.ball.ownerPlayerId == null) continue;
      if (![39, 40].includes(frame.highlight.event)) continue;
      const trajectory = frame.ball.trajectory ?? [];
      if (trajectory.length < 2) continue;
      const start = { x: before.ball.x, y: before.ball.y };
      // Already at the ball: whatever it does next is his touch.
      const taker = [...before.homePlayers, ...before.awayPlayers].find(
        (player) => player.userPlayerId === frame.ball.ownerPlayerId,
      );
      if (!taker || meters(taker, start) <= 1) continue;
      const previousPath = [
        { x: before.ball.fromX ?? start.x, y: before.ball.fromY ?? start.y },
        ...(before.ball.trajectory ?? []),
      ];
      const last = [...previousPath].reverse().find((point) => meters(point, start) > 0.05);
      if (!last) continue;
      const heading = { x: (start.x - last.x) * 0.68, y: (start.y - last.y) * 1.05 };
      const headingLength = Math.hypot(heading.x, heading.y);
      // The leg up to where he meets it: the path's turn, or all of it.
      const path = [start, ...trajectory];
      let meet = path.length - 1;
      for (let step = 1; step < path.length - 1; step += 1) {
        const inX = path[step].x - path[step - 1].x;
        const inY = path[step].y - path[step - 1].y;
        const outX = path[step + 1].x - path[step].x;
        const outY = path[step + 1].y - path[step].y;
        const lengths = Math.hypot(inX, inY) * Math.hypot(outX, outY);
        if (lengths > 1e-9 && (inX * outX + inY * outY) / lengths < 0.85) {
          meet = step;
          break;
        }
      }
      taken += 1;
      const back = Math.max(
        ...path.slice(0, meet + 1).map(
          (point) =>
            -(((point.x - start.x) * 0.68 * heading.x + (point.y - start.y) * 1.05 * heading.y) /
              headingLength),
        ),
      );
      if (back > 1) pulledBack += 1;
    }
  }
  assert.ok(taken > 100, `${taken} balls taken`);
  assert.ok(pulledBack / taken <= 0.03, `${pulledBack}/${taken} pulled back before the touch`);
});

test("LB5 in play: a keeper's catch is made with his hands at the ball", () => {
  let catches = 0;
  for (const timeline of matches) {
    for (const frame of timeline) {
      if (frame.highlight.event !== 38 || frame.ball.ownerPlayerId == null) continue;
      const keeper = [...frame.homePlayers, ...frame.awayPlayers].find(
        (player) => player.userPlayerId === frame.ball.ownerPlayerId,
      );
      const contact = frame.ball.trajectory?.[4];
      if (!keeper || !contact) continue;
      catches += 1;
      assert.ok(meters(keeper, contact) <= 1.2, `frame ${frame.frameId}: ${meters(keeper, contact)} m`);
    }
  }
  assert.ok(catches > 0, "some shots were caught");
});

test("BF7 in play: an unclaimed clearance or lofted ball keeps rolling while it has pace", () => {
  let rolls = 0;
  let deadWhileMoving = 0;
  // logic.md 25.37 LB2: most loose balls are now met in the next frame, so the
  // unclaimed rolls need a wider sample.
  const more = [3, 4, 5].map((index) => {
    const { home, away, simulationSeed } = createBatchMatchup({ matches: 200, seed: 20261216 }, index);
    return replayMatch(createSimReplay({ home, away, simulationSeed })).timeline;
  });
  for (const timeline of [...matches, ...more]) {
    for (let index = 1; index < timeline.length; index += 1) {
      const frame = timeline[index];
      const previous = timeline[index - 1];
      // logic.md 25.36: with players in the play sprinting, a rolling ball is
      // often contested at once (not an event-42 roll any more), so the rule is
      // checked on every frame that follows a ball still rolling with pace.
      const startSpeed = previous.ball.loose?.rollSpeed ?? 0;
      if (previous.ball.ownerPlayerId != null || startSpeed <= 1.5) continue;
      if (frame.ball.ownerPlayerId != null || !frame.ball.loose || frame.matchStep !== "play") continue;
      rolls += 1;
      const moved = meters(previous.ball, frame.ball);
      if (moved < 0.1) deadWhileMoving += 1;
    }
  }
  assert.ok(rolls > 0, "some balls ran loose");
  assert.equal(deadWhileMoving, 0);
});
