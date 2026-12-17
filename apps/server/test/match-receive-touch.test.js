const path = require("node:path");
process.env.NODE_PATH = path.resolve(__dirname, "..");
require("node:module").Module._initPaths();
require("ts-node/register");

const test = require("node:test");
const assert = require("node:assert/strict");
const {
  resolveReceiveTouch,
  RECEIVE_TOUCH_BALANCE,
} = require("../src/modules/match/match-simulation.util.ts");

// logic.md 25.25: a clean receive is a directional first touch.

function lcg(seed) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

const meters = (a, b) => Math.hypot((a.x - b.x) * 0.68, (a.y - b.y) * 1.05);

/** Home attacks toward y = 4; a pass played forward from (50, 70) to (50, 55). */
function sampleTouches({ technique, opponent, samples = 400, landing = { x: 50, y: 55 } }) {
  const random = lcg(7 + technique * 13 + (opponent ? Math.round(opponent.y * 10) : 0));
  return Array.from({ length: samples }, () =>
    resolveReceiveTouch({
      landing,
      from: { x: landing.x, y: landing.y + 15 },
      receiver: { x: landing.x, y: landing.y + 0.5, vx: 0, vy: -2 },
      nearestOpponent: opponent,
      attackDirection: -1,
      technique,
      random,
    }),
  ).map((ball) => ({ ball, meters: meters(ball, landing) }));
}

const mean = (values) => values.reduce((sum, value) => sum + value, 0) / values.length;

test("F1/F3: with space the touch carries the ball on, mostly forward", () => {
  const touches = sampleTouches({ technique: 75, opponent: null });
  const landing = { x: 50, y: 55 };
  const moved = touches.filter((touch) => touch.meters > RECEIVE_TOUCH_BALANCE.deadStopMeters + 0.05);
  assert.ok(moved.length / touches.length > 0.85, `directional share ${moved.length / touches.length}`);
  const average = mean(moved.map((touch) => touch.meters));
  assert.ok(average > 1.7 && average < 2.5, `touch length ${average}`);
  // Forward for home is toward y = 4.
  assert.ok(mean(moved.map((touch) => landing.y - touch.ball.y)) > 0.8);
});

test("F2/F3: a close opponent makes the touch short and away from him", () => {
  const landing = { x: 50, y: 55 };
  const opponent = { x: 53, y: 55 }; // ≈ 2 m to the receiver's right
  const touches = sampleTouches({ technique: 75, opponent });
  const moved = touches.filter((touch) => touch.meters > RECEIVE_TOUCH_BALANCE.deadStopMeters + 0.05);
  assert.ok(mean(moved.map((touch) => touch.meters)) < 1, "pressed touch is short");
  // Away from the opponent means toward smaller x.
  assert.ok(mean(moved.map((touch) => landing.x - touch.ball.x)) > 0.1);
});

test("F4: better technique touches cleanly more often and closer to the line", () => {
  const opponent = { x: 52, y: 57 };
  const spread = (technique) => {
    const touches = sampleTouches({ technique, opponent });
    const moved = touches.filter((touch) => touch.meters > RECEIVE_TOUCH_BALANCE.deadStopMeters + 0.05);
    const angles = moved.map((touch) => Math.atan2(touch.ball.y - 55, touch.ball.x - 50));
    const average = mean(angles);
    return {
      clean: moved.length / touches.length,
      spread: Math.sqrt(mean(angles.map((angle) => (angle - average) ** 2))),
    };
  };
  const poor = spread(30);
  const good = spread(90);
  assert.ok(good.clean > poor.clean, `clean ${good.clean} vs ${poor.clean}`);
  assert.ok(good.spread < poor.spread, `spread ${good.spread} vs ${poor.spread}`);
  // Easy for everybody: even a poor, pressed receiver mostly gets a directional touch.
  assert.ok(poor.clean > 0.65, `poor clean ${poor.clean}`);
});

test("F6: the touch never takes the ball out of play", () => {
  const touches = sampleTouches({ technique: 40, opponent: null, landing: { x: 2.5, y: 3.5 } });
  touches.forEach(({ ball }) => {
    assert.ok(ball.x >= RECEIVE_TOUCH_BALANCE.edgeUnits && ball.x <= 100 - RECEIVE_TOUCH_BALANCE.edgeUnits);
    assert.ok(ball.y >= RECEIVE_TOUCH_BALANCE.edgeUnits && ball.y <= 100 - RECEIVE_TOUCH_BALANCE.edgeUnits);
  });
});
