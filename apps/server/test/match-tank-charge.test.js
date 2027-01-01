const path = require("node:path");
process.env.NODE_PATH = path.resolve(__dirname, "..");
require("node:module").Module._initPaths();
require("ts-node/register");

const test = require("node:test");
const assert = require("node:assert/strict");
const {
  buildTankCharge,
  getTankContact,
  isInTankChargeReach,
  TANK_CHARGE_BALANCE: B,
} = require("../src/modules/match/match-tank-charge.util.ts");

// logic.md 8.5 TT3: the tank runs in and takes the ball off the man.

const meters = (a, b) => Math.hypot((a.x - b.x) * 0.68, (a.y - b.y) * 1.05);
const man = (id, side, x, y) => ({
  userPlayerId: id,
  side,
  role: "CB",
  x,
  y,
  raw: { stats: { speed: 75 } },
});
const scene = (tankAt) => {
  const tank = man(7, "away", tankAt.x, tankAt.y);
  const victim = man(1, "home", 50, 50);
  const positionState = {
    players: new Map([
      [7, { x: tankAt.x, y: tankAt.y }],
      [1, { x: 50, y: 50 }],
    ]),
  };
  const ball = { x: 50, y: 49.5 };
  const contact = getTankContact({ ball, ballTarget: { x: 50, y: 40 }, victim, positionState });
  return { tank, victim, positionState, ball, contact };
};

test("only from near the carrier is it a tank tackle", () => {
  assert.equal(isInTankChargeReach({ x: 50, y: 45 }, { x: 50, y: 50 }), true);
  assert.equal(isInTankChargeReach({ x: 50, y: 40 }, { x: 50, y: 50 }), false);
});

test("the carrier keeps the ball where he is; the tank comes to it", () => {
  const s = scene({ x: 50, y: 43 });
  assert.ok(meters(s.ball, s.contact.point) <= B.carrierRunMeters + 0.01);
  const charge = buildTankCharge({ ...s, wins: true });
  assert.equal(charge.ballTouch.playerId, 7);
  assert.deepEqual(charge.ballTouch.point, s.contact.point);
  const run = meters({ x: 50, y: 43 }, charge.contact);
  assert.ok(run > 4, `ran ${run.toFixed(1)} m`);
  assert.ok((run - B.bodyMeters) / (charge.ballTouch.atMs / 1000) <= B.maxPace + 0.01);
  assert.ok(charge.durationMs > charge.ballTouch.atMs);
  // Through the man, and out on the other side with the ball.
  assert.ok(charge.targets.get(7).target.y > s.contact.point.y);
  assert.ok(meters(charge.ball, charge.targets.get(7).target) < 1);
  // The man he hit does not run off with him.
  assert.ok(meters(charge.targets.get(1).target, { x: 50, y: 50 }) < 2.5);
});

test("a ball knocked loose goes on ahead of him, never back the way he came", () => {
  const s = scene({ x: 50, y: 43 });
  for (const knock of [null, { x: 3, y: -6 }, { x: -3, y: 6 }]) {
    const charge = buildTankCharge({ ...s, wins: false, knock });
    assert.ok((charge.ball.y - s.contact.point.y) * 1.05 >= B.knockMinMeters - 0.01);
  }
});
