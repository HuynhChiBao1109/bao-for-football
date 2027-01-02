const path = require("node:path");
process.env.NODE_PATH = path.resolve(__dirname, "..");
require("node:module").Module._initPaths();
require("ts-node/register");

const test = require("node:test");
const assert = require("node:assert/strict");
const {
  BALL_FLIGHT_BALANCE,
  BALL_TOUCH_BALANCE,
  getCutOutTouch,
  getKickedClearanceDurationMs,
  getLoftedFlightSeconds,
  getPunchClearanceSpeed,
  getTouchBodySpot,
  getTouchRunSeconds,
  metersBetween,
  planTouchAtBall,
} = require("../src/modules/match/match-ball-flight.util.ts");
const { TANK_CHARGE_BALANCE } = require("../src/modules/match/match-tank-charge.util.ts");
const { createBatchMatchup } = require("../src/modules/match/simulation-lab/sim-batch.ts");
const { createSimReplay, replayMatch } = require("../src/modules/match/simulation-lab/sim-runner.ts");

// logic.md 25.51: clearances, cut-outs and corners that can be followed.

const PASS = 35;
const INTERCEPTION = 40;
const TACKLE = 42;
const AWAY = /^(A[346]|C5)$/;
const everybody = (frame) => [...frame.homePlayers, ...frame.awayPlayers];

let cached = null;
/** Frames of a few whole matches, each with the frame before and after it. */
function getFrames() {
  if (cached) return cached;
  cached = [];
  for (let index = 0; index < 16; index += 1) {
    const matchup = createBatchMatchup({ matches: 999, seed: 20261229 }, index);
    const frames = [];
    replayMatch(
      createSimReplay({
        home: matchup.home,
        away: matchup.away,
        simulationSeed: matchup.simulationSeed,
      }),
      { keepTimeline: false, onFrame: (frame) => frames.push(frame) },
    );
    frames.forEach((frame, at) => {
      if (at > 0) cached.push({ previous: frames[at - 1], frame, next: frames[at + 1] ?? null });
    });
  }
  return cached;
}

test("CB2: a kicked clearance is slower than it was, and a longer reach punches harder", () => {
  assert.ok(BALL_FLIGHT_BALANCE.kickedSpeedMax <= 18 && BALL_FLIGHT_BALANCE.headerSpeedMax <= 13);
  // 36 m from an average strike hangs for over two seconds.
  assert.ok(getKickedClearanceDurationMs(36, 15.5) >= 2_300);
  // CB5: it takes longer when it ends over the line, where it slows down.
  assert.ok(getKickedClearanceDurationMs(36, 15.5, true) > getKickedClearanceDurationMs(36, 15.5));
  const middle = () => 0.5;
  assert.ok(getPunchClearanceSpeed(0.9, middle) > getPunchClearanceSpeed(0.4, middle));
});

test("CB7: a man further from the ball needs longer, a quick man less, never above a real run", () => {
  const point = { x: 50, y: 50 };
  const near = { x: 52, y: 50 };
  const far = { x: 60, y: 50 };
  assert.equal(getTouchRunSeconds({ from: { x: 50.4, y: 50 }, point, sprintSpeed: 7 }), 0);
  const seconds = (from, sprintSpeed) => getTouchRunSeconds({ from, point, sprintSpeed });
  assert.ok(seconds(far, 7) > seconds(near, 7));
  assert.ok(seconds(far, 5.5) > seconds(far, 7));
  const run = metersBetween(far, point) - BALL_TOUCH_BALANCE.bodyMeters;
  assert.ok(run / seconds(far, 20) <= BALL_TOUCH_BALANCE.maxRunSpeed);
  assert.ok(
    Math.abs(metersBetween(getTouchBodySpot(far, point), point) - BALL_TOUCH_BALANCE.bodyMeters) < 1e-6,
  );
});

test("CB9: a ball already at the duel flies on towards the man who gets there first", () => {
  const ball = { x: 50, y: 12 };
  for (const from of [
    { x: 50.3, y: 12 },
    { x: 53, y: 13 },
    { x: 50, y: 7 },
    { x: 61, y: 12 },
  ]) {
    const touch = planTouchAtBall({ ball, from, sprintSpeed: 7 });
    const drift = metersBetween(ball, touch.point);
    const run = metersBetween(from, touch.point) - BALL_TOUCH_BALANCE.bodyMeters;
    assert.ok(drift / touch.seconds <= BALL_TOUCH_BALANCE.maxDriftSpeed + 1e-6);
    assert.ok(run / touch.seconds <= BALL_TOUCH_BALANCE.maxRunSpeed + 1e-6, JSON.stringify(touch));
    assert.ok(metersBetween(from, touch.point) <= metersBetween(from, ball) + 1e-6);
  }
});

test("CB8: he takes the ball on the way he was running and towards his attack", () => {
  const point = { x: 50, y: 50 };
  const touch = getCutOutTouch({ from: { x: 44, y: 50 }, point, attackDirection: -1 });
  assert.ok(touch.ball.x > point.x && touch.ball.y < point.y);
  assert.ok(metersBetween(point, touch.ball) <= BALL_TOUCH_BALANCE.controlMeters + 1e-6);
  const standing = getCutOutTouch({ from: point, point, attackDirection: 1 });
  assert.ok(standing.ball.y > point.y);
});

test("CB6–CB8: whoever meets the ball gets there at a running pace and is at the ball", () => {
  let cuts = 0;
  let rebounds = 0;
  for (const { previous, frame } of getFrames()) {
    const { contact, actorPlayerId } = frame.highlight;
    if (!contact) continue;
    assert.ok(contact.atMs >= 0 && contact.atMs < frame.durationMs, JSON.stringify(contact));
    const from = everybody(previous).find((player) => player.userPlayerId === actorPlayerId);
    const to = everybody(frame).find((player) => player.userPlayerId === actorPlayerId);
    assert.ok(from && to, "the man who meets it is the actor of the frame");
    const body = frame.highlight.outcome === "A6" ? 1 : 0.5;
    const run = Math.max(0, metersBetween(from, contact) - body);
    // logic.md 8.5 TT3: a Tank Tackle comes in faster than anybody else.
    const limit = /Tank Tackle/.test(frame.highlight.label)
      ? TANK_CHARGE_BALANCE.maxPace
      : BALL_TOUCH_BALANCE.maxRunSpeed;
    assert.ok(
      run / Math.max(0.05, contact.atMs / 1000) <= limit + 0.1,
      `${frame.highlight.label}: ${run} m in ${contact.atMs} ms`,
    );
    if (frame.ball.ownerPlayerId != null) {
      cuts += 1;
      assert.equal(frame.ball.ownerPlayerId, actorPlayerId);
      // TT3: the tank runs on through the man, with the ball a stride ahead of him.
      const carry = /Tank Tackle/.test(frame.highlight.label)
        ? TANK_CHARGE_BALANCE.throughMeters + 0.7
        : 2.6;
      assert.ok(metersBetween(contact, frame.ball) <= carry, frame.highlight.label);
      assert.ok(frame.durationMs - contact.atMs >= 380, "a beat to take it on");
    } else {
      rebounds += 1;
    }
  }
  assert.ok(cuts >= 10 && rebounds >= 20, `${cuts} cut-outs, ${rebounds} rebounds`);
});

test("CB1–CB3: every ball headed or punched away has its own pace and rolls on", () => {
  const seen = new Set();
  for (const { frame } of getFrames()) {
    const { event, outcome, contact } = frame.highlight;
    if (!contact || frame.ball.loose?.source !== "clearance" || !AWAY.test(outcome ?? "")) continue;
    seen.add(`${event}/${outcome}`);
    const seconds = (frame.durationMs - contact.atMs) / 1000;
    const speed = metersBetween(contact, frame.ball) / seconds;
    assert.ok(speed <= 21, `${frame.highlight.label}: ${speed} m/s`);
    if (outcome !== "C5") assert.ok(speed <= 15.5, `${frame.highlight.label}: ${speed} m/s`);
    assert.ok(frame.ball.loose.rollSpeed > 2, "it does not stop where it lands");
  }
  assert.ok(seen.has(`${INTERCEPTION}/A3`) && seen.has(`${TACKLE}/A3`), [...seen].join(", "));
});

test("CB3–CB5: a cleared ball nobody has reached keeps rolling until it is slow", () => {
  let rolls = 0;
  for (const { frame, next } of getFrames()) {
    const rollSpeed = frame.ball.loose?.source === "clearance" ? frame.ball.loose.rollSpeed : null;
    if (rollSpeed == null || rollSpeed < 2 || next?.highlight.outcome !== "B9") continue;
    if (frame.ball.x < 5 || frame.ball.x > 95 || frame.ball.y < 5 || frame.ball.y > 95) continue;
    rolls += 1;
    assert.ok(metersBetween(frame.ball, next.ball) > 0.3, next.highlight.label);
    assert.ok(next.ball.loose.rollSpeed < rollSpeed, "it slows down");
  }
  assert.ok(rolls >= 3, `${rolls} rolling balls`);
});

test("CB11: a corner hangs like any other lofted ball", () => {
  let corners = 0;
  for (const { frame } of getFrames()) {
    const { event, label, passStyle, runUpMs = 0 } = frame.highlight;
    if (event !== PASS || passStyle !== "cross" || !/phat goc/i.test(label)) continue;
    corners += 1;
    const meters = metersBetween({ x: frame.ball.fromX, y: frame.ball.fromY }, frame.ball);
    const seconds = (frame.durationMs - runUpMs) / 1000;
    const usual = getLoftedFlightSeconds(meters, "lofted");
    // BF11: the taker's kick shifts it, a driven one most.
    assert.ok(seconds >= usual * 0.7 && seconds <= usual * 1.2, `${meters} m in ${seconds} s`);
    assert.ok(meters / seconds <= 28, `${meters / seconds} m/s`);
  }
  assert.ok(corners >= 5, `${corners} corners`);
});
