const path = require("node:path");
process.env.NODE_PATH = path.resolve(__dirname, "..");
require("node:module").Module._initPaths();
require("ts-node/register");

const test = require("node:test");
const assert = require("node:assert/strict");
const {
  findDropRunners,
  getOffBallPaceLimit,
  OFF_BALL_PACE_BALANCE: B,
} = require("../src/modules/match/match-off-ball-pace.util.ts");
const { getSprintMetersPerSecond } = require("../src/modules/match/match-ball-flight.util.ts");
const { updatePlayerMovement } = require("../src/modules/match/match-movement.util.ts");

// logic.md 25.60: how fast a man without the ball runs.

test("NP1–NP2: racing is his own sprint, a run is less, the rest jogs", () => {
  const at = (races, runs) => getOffBallPaceLimit({ speed: 80, races, runs });
  assert.equal(at(true, true), getSprintMetersPerSecond(80) * B.raceShare);
  assert.ok(at(true, true) > at(false, true));
  assert.ok(at(false, true) > at(false, false));
  assert.equal(at(false, false), B.jogMps);
  assert.ok(
    getOffBallPaceLimit({ speed: 95, races: false, runs: true }) >
      getOffBallPaceLimit({ speed: 50, races: false, runs: true }),
  );
});

test("NP3: only two men of a side go to where a lofted ball drops", () => {
  const drop = { x: 50, y: 50 };
  const players = [1, 2, 3, 4, 5].map((id) => ({ id, position: { x: 50, y: 50 + id * 3 } }));
  assert.deepEqual([...findDropRunners({ drop, players, committedIds: [] })], [1, 2]);
  // The ones the play names come first.
  assert.deepEqual(
    [...findDropRunners({ drop, players, committedIds: [5, null, undefined] })].sort(),
    [1, 5],
  );
  assert.deepEqual(
    [...findDropRunners({ drop, players, committedIds: [3, 4, 5] })].sort(),
    [3, 4, 5],
  );
  const far = [{ id: 9, position: { x: 50, y: 50 + (B.dropReachMeters + 2) / 1.05 } }];
  assert.equal(findDropRunners({ drop, players: far, committedIds: [] }).size, 0);
});

test("the limit holds in metres, whichever way he runs", () => {
  for (const target of [{ x: 90, y: 50 }, { x: 50, y: 90 }, { x: 90, y: 90 }]) {
    const player = {
      id: 1,
      role: "CM",
      position: { x: 50, y: 50 },
      velocity: { x: 0, y: 0 },
      targetPosition: target,
      speed: 90,
      acceleration: 90,
      stamina: 100,
      involvedPace: "fast",
      paceLimitMps: 4.8,
      stats: {},
    };
    let fastest = 0;
    for (let step = 0; step < 16; step += 1) {
      const from = player.position;
      updatePlayerMovement(player, 0.25, 3);
      const moved = Math.hypot(
        (player.position.x - from.x) * 0.68,
        (player.position.y - from.y) * 1.05,
      );
      fastest = Math.max(fastest, moved / 0.25);
    }
    assert.ok(fastest <= 4.8 + 0.05, `ran ${fastest.toFixed(2)} m/s`);
    assert.ok(fastest > 3.5, `only ${fastest.toFixed(2)} m/s`);
  }
});
