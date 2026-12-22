const path = require("node:path");
process.env.NODE_PATH = path.resolve(__dirname, "..");
require("node:module").Module._initPaths();
require("ts-node/register");

const test = require("node:test");
const assert = require("node:assert/strict");
const { EMatchEvent } = require("../src/modules/match/enums");
const { createBatchMatchup } = require("../src/modules/match/simulation-lab/sim-batch.ts");
const {
  createSimReplay,
  replayMatch,
} = require("../src/modules/match/simulation-lab/sim-runner.ts");

// logic.md 25.13: a free kick is shot, crossed or played short.

const matches = [0, 1, 2, 3, 4, 5, 6, 7].map((index) => {
  const { home, away, simulationSeed } = createBatchMatchup(
    { matches: 200, seed: 20261216 },
    index,
  );
  return replayMatch(createSimReplay({ home, away, simulationSeed })).timeline;
});

const metres = (left, right) =>
  Math.hypot((left.x - right.x) * 0.68, (left.y - right.y) * 1.05);

/** Every free kick taken: the set-up frame, the kick and its distance to goal. */
const kicks = matches.flatMap((timeline) =>
  timeline.slice(1).flatMap((kick, index) => {
    const setup = timeline[index];
    if (setup.highlight.event !== EMatchEvent.FREE_KICK) return [];
    if (kick.highlight.event === EMatchEvent.FREE_KICK) return [];
    const goal = { x: 50, y: setup.possession === "home" ? 4 : 96 };
    const label = kick.highlight.label ?? "";
    const choice = /sut phat/.test(label)
      ? "shoot"
      : /treo|pha ra/.test(label)
        ? "cross"
        : "short";
    return [{ setup, kick, choice, distance: metres(setup.ball, goal) }];
  }),
);

test("F4 / F5: nobody shoots a free kick from beyond 36 m", () => {
  const far = kicks.filter((item) => item.distance > 36);
  assert.ok(far.length > 0, "a free kick from distance was given");
  far.forEach((item) => assert.notEqual(item.choice, "shoot", `${item.distance.toFixed(1)} m`));
});

test("25.13: free kicks within crossing range are sometimes played short", () => {
  const inRange = kicks.filter((item) => item.distance > 22 && item.distance <= 45);
  const choices = new Set(inRange.map((item) => item.choice));
  assert.ok(inRange.length >= 8, `${inRange.length} free kicks between 22 and 45 m`);
  assert.ok(choices.has("short"), "a short free kick");
  assert.ok(choices.has("cross"), "a free kick crossed in");
});

test("F16: on a short free kick the receiver waits where the pass goes (no run at the kicker)", () => {
  const short = kicks.filter((item) => /da phat ngan cho/.test(item.kick.highlight.label ?? ""));
  assert.ok(short.length > 0, "a short free kick was played");
  short.forEach((item) => {
    const receiverId = item.kick.highlight.secondaryPlayerId;
    const receiver = [...item.kick.homePlayers, ...item.kick.awayPlayers].find(
      (player) => player.userPlayerId === receiverId,
    );
    assert.ok(receiver, "the receiver is on the pitch");
    assert.ok(
      metres(receiver, item.kick.ball) <= 1.5,
      `receiver ${metres(receiver, item.kick.ball).toFixed(1)} m from the pass`,
    );
  });
});

test("25.13: a short free kick goes to the team-mate waiting next to the ball", () => {
  const short = kicks.filter((item) => item.choice === "short" && item.distance <= 45);
  const lengths = short.map((item) => metres(item.setup.ball, item.kick.ball));
  short.forEach((item, index) => {
    assert.match(item.kick.highlight.label, /da phat ngan cho/);
    // F18: the free man among the team-mates within 18 units of the ball
    // (18.9 m along the pitch) may get it instead of the nearest one.
    assert.ok(lengths[index] <= 19, `short free kick of ${lengths[index].toFixed(1)} m`);
  });
  // The man waiting next to the ball is still the usual receiver.
  const near = lengths.filter((length) => length <= 14).length;
  assert.ok(near >= short.length * 0.6, `${near} of ${short.length} within 14 m`);
});
