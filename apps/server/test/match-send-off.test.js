const path = require("node:path");
process.env.NODE_PATH = path.resolve(__dirname, "..");
require("node:module").Module._initPaths();
require("ts-node/register");

const test = require("node:test");
const assert = require("node:assert/strict");
const { generateNextMatchTick } = require("../src/modules/match/match-simulation.util.ts");
const { resolveMatchFlow } = require("../src/modules/match/match-flow.util.ts");
const { createBatchMatchup } = require("../src/modules/match/simulation-lab/sim-batch.ts");
const { createSimReplay } = require("../src/modules/match/simulation-lab/sim-runner.ts");

// plan.md 1.1: a red card sends the player off; his team plays on with ten
// and patches the hole in its shape.

const RED_AT_FRAME = 80;
const FRAMES_AFTER = 60;

function playWithRedCard(pickVictim) {
  const { home, away, simulationSeed } = createBatchMatchup({ matches: 1, seed: 20261216 }, 0);
  const replay = createSimReplay({ home, away, simulationSeed });
  let homeLineup = replay.homeLineup;
  let awayLineup = replay.awayLineup;
  const timeline = [];
  let victim = null;
  for (let frame = 0; frame < RED_AT_FRAME + FRAMES_AFTER; frame += 1) {
    if (frame === RED_AT_FRAME) {
      victim = pickVictim(homeLineup);
      homeLineup = homeLineup.map((player) =>
        player.userPlayerId === victim.userPlayerId ? { ...player, card: "red" } : player,
      );
    }
    const result = generateNextMatchTick({
      previousTicks: timeline,
      homeLineup,
      awayLineup,
      homeTeamId: replay.homeTeamId,
      simulationSeed,
    });
    timeline.push(result.snapshot);
    homeLineup = result.snapshot.homePlayers;
    awayLineup = result.snapshot.awayPlayers;
  }
  return { timeline, victim };
}

test("a red-carded defender leaves and a midfielder drops into his slot", () => {
  const { timeline, victim } = playWithRedCard((lineup) => lineup.find((p) => p.role === "CB"));
  const after = timeline.slice(RED_AT_FRAME);

  assert.ok(after.every((snapshot) => snapshot.homePlayers.length === 10));
  assert.ok(after.every((snapshot) => snapshot.awayPlayers.length === 11));
  assert.ok(
    after.every(
      (snapshot) => !snapshot.homePlayers.some((p) => p.userPlayerId === victim.userPlayerId),
    ),
  );
  const filler = after[0].homePlayers.find(
    (p) => p.role === "CB" && p.homeX === victim.homeX && p.homeY === victim.homeY,
  );
  assert.ok(filler, "someone holds the vacated centre-back slot");
  assert.notEqual(filler.userPlayerId, victim.userPlayerId);
});

test("when the keeper is sent off an outfield player goes in goal", () => {
  const { timeline, victim } = playWithRedCard((lineup) => lineup.find((p) => p.role === "GK"));
  const after = timeline.slice(RED_AT_FRAME);
  const keepers = after[0].homePlayers.filter((p) => p.role === "GK");

  assert.equal(after[0].homePlayers.length, 10);
  assert.equal(keepers.length, 1);
  assert.notEqual(keepers[0].userPlayerId, victim.userPlayerId);
  assert.ok(
    after.every((snapshot) => snapshot.homePlayers.filter((p) => p.role === "GK").length === 1),
  );
});

test("a side playing short-handed presses less and stays more compact", () => {
  const base = { side: "home", minute: 40, homeScore: 0, awayScore: 0 };
  const even = resolveMatchFlow(base);
  const short = resolveMatchFlow({ ...base, playerDeficit: 1 });
  assert.ok(short.pressingDelta < even.pressingDelta);
  assert.ok(short.compactnessDelta > even.compactnessDelta);
});
