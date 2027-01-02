const path = require("node:path");
process.env.NODE_PATH = path.resolve(__dirname, "..");
require("node:module").Module._initPaths();
require("ts-node/register");

const test = require("node:test");
const assert = require("node:assert/strict");
const {
  TURN_BACK_BALANCE: B,
  findTurnLane,
  getShutWay,
  getShutWayPassShift,
  getShutWaySeenChance,
  getTurnScore,
  keepInsideGoalLines,
} = require("../src/modules/match/match-turn-back.util.ts");

// logic.md 25.64: turning back when there is no way forward. Home attacks y = 4.

const still = { x: 0, y: 0 };
const home = { velocity: still, goalLineY: 4, direction: -1 };
const way = (carrier, opponents, extra = {}) =>
  getShutWay({ ...home, carrier, opponents, ...extra });

test("QD1: near the goal line beside the goal there is no way on, marked or not", () => {
  assert.equal(way({ x: 90, y: 10 }, []), "byline");
  // In front of the goal he shoots, and further out he can still run.
  assert.equal(way({ x: 52, y: 10 }, []), null);
  assert.equal(way({ x: 90, y: 22 }, []), null);
  assert.equal(way({ x: 10, y: 90 }, [], { goalLineY: 96, direction: 1 }), "byline");
});

test("QD1: two men in front are a wall; one man, or men behind or far away, are not", () => {
  const me = { x: 50, y: 50 };
  const ahead = [{ x: 49, y: 45 }, { x: 53, y: 44 }];
  assert.equal(way(me, ahead), "wall");
  assert.equal(way(me, ahead.slice(0, 1)), null);
  assert.equal(way(me, [{ x: 49, y: 55 }, { x: 53, y: 56 }]), null);
  assert.equal(way(me, [{ x: 20, y: 45 }, { x: 80, y: 44 }]), null);
});

test("QD1: once he has turned he does not turn round again a step later", () => {
  const back = { velocity: { x: 0, y: 4 } };
  assert.equal(way({ x: 90, y: 20 }, []), null);
  assert.equal(way({ x: 90, y: 20 }, [], back), "byline");
  const men = [{ x: 49, y: 38.5 }, { x: 53, y: 38.5 }];
  assert.equal(way({ x: 50, y: 50 }, men), null);
  assert.equal(way({ x: 50, y: 50 }, men, back), "wall");
});

test("QD1: the line he always sees, the wall more often with vision and composure", () => {
  assert.equal(getShutWaySeenChance("byline", 20, 20), 1);
  const poor = getShutWaySeenChance("wall", 45, 45);
  const good = getShutWaySeenChance("wall", 90, 90);
  assert.ok(poor < good && poor >= 0.3 && good <= B.seeMax);
});

test("QD2: he turns back or across to the side with room, never on, never off the pitch", () => {
  const carrier = { x: 50, y: 50 };
  const opponents = [{ x: 49, y: 45 }, { x: 53, y: 44 }, { x: 57, y: 53 }];
  const turn = findTurnLane({ carrier, direction: -1, opponents });
  assert.ok(turn);
  assert.ok(turn.target.y >= carrier.y);
  assert.ok(turn.target.x <= carrier.x, "away from the man on the right");
  const corner = findTurnLane({ carrier: { x: 95, y: 6 }, direction: -1, opponents: [] });
  assert.ok(corner.target.y > 6 && corner.target.x <= 94);
});

test("QD2: shut in all round there is no turn, and more room is worth more", () => {
  const carrier = { x: 50, y: 50 };
  const ring = [[-4, 0], [4, 0], [0, 4], [0, -4], [-4, 4], [4, 4]].map(([x, y]) => ({
    x: 50 + x,
    y: 50 + y,
  }));
  assert.equal(findTurnLane({ carrier, direction: -1, opponents: ring }), null);
  assert.ok(getTurnScore(1) > getTurnScore(0));
});

test("QD3: a safe ball back gains, a forced one forward loses, a cross and a real chance do not", () => {
  const pass = {
    progression: -0.1,
    deliveryChance: 0.95,
    receiverGap: 10,
    expectedChanceXg: 0,
    isDelivery: false,
  };
  assert.equal(getShutWayPassShift(pass), B.resetPassPoints);
  assert.equal(getShutWayPassShift({ ...pass, receiverGap: 2 }), 0);
  const forced = { ...pass, progression: 0.3, deliveryChance: 0.5 };
  assert.equal(getShutWayPassShift(forced), -B.forcedPassPoints);
  assert.equal(getShutWayPassShift({ ...forced, isDelivery: true }), 0);
  assert.equal(getShutWayPassShift({ ...forced, expectedChanceXg: 0.12 }), 0);
});

test("QD4: nothing he plans for himself ends over a goal line", () => {
  assert.ok(keepInsideGoalLines(2) > 4);
  assert.ok(keepInsideGoalLines(99) < 96);
  assert.equal(keepInsideGoalLines(40), 40);
});
