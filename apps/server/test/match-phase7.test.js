const path = require("node:path");
process.env.NODE_PATH = path.resolve(__dirname, "..");
require("node:module").Module._initPaths();
require("ts-node/register");

const test = require("node:test");
const assert = require("node:assert/strict");
const { EMatchEvent } = require("../src/modules/match/enums");
const { estimateShotExpectedGoal } = require("../src/modules/match/match-attacking-ai.util.ts");
const { resolveMatchFlow } = require("../src/modules/match/match-flow.util.ts");
const { createBatchMatchup } = require("../src/modules/match/simulation-lab/sim-batch.ts");
const {
  createSimReplay,
  replayMatch,
} = require("../src/modules/match/simulation-lab/sim-runner.ts");

// plan.md Phase 7: realism fixes reported from watching matches.

const matches = [0, 1, 2, 3, 4, 5, 6, 7].map((index) => {
  const { home, away, simulationSeed } = createBatchMatchup(
    { matches: 200, seed: 20261216 },
    index,
  );
  return replayMatch(createSimReplay({ home, away, simulationSeed })).timeline;
});

test("mistimed runs get caught offside", () => {
  const offsides = matches
    .flat()
    .filter((snapshot) => snapshot.highlight.event === EMatchEvent.OFFSIDE);
  assert.ok(offsides.length > 0, "at least one offside in eight matches");
});

test("the tighter the shooting angle, the lower the xG at the same distance", () => {
  const xg = (lateral, depth) =>
    estimateShotExpectedGoal({
      distanceToGoal: Math.hypot(lateral, depth),
      lateralMeters: lateral,
      depthMeters: depth,
      sight: 1,
      pressure: 0,
      finishing: 0.75,
      keeperExposure: 0.5,
      footFit: 1,
      style: "normal",
    });
  const central = xg(0, 12);
  const angled = xg(8.5, 8.5);
  const byline = xg(11.8, 2);
  assert.ok(central > angled, `central ${central} > angled ${angled}`);
  assert.ok(angled > byline * 1.5, `angled ${angled} > byline ${byline}`);
  assert.ok(byline < central * 0.35, `byline ${byline} is far below central ${central}`);
});

test("at a corner markers stand goal-side and nobody waits on the goal line", () => {
  const setups = matches
    .flat()
    .filter((snapshot) => snapshot.highlight.event === EMatchEvent.CORNER_KICK);
  assert.ok(setups.length > 0, "a corner was awarded");
  setups.forEach((snapshot) => {
    const attackingSide = snapshot.possession;
    const goalY = attackingSide === "home" ? 4 : 96;
    const attackers = attackingSide === "home" ? snapshot.homePlayers : snapshot.awayPlayers;
    const takerId = snapshot.highlight.actorPlayerId;
    const depth = (player) => Math.abs((player.targetY ?? player.y) - goalY);
    attackers
      .filter((player) => player.role !== "GK" && player.userPlayerId !== takerId)
      .forEach((player) =>
        assert.ok(
          depth(player) >= 7,
          `${player.role} targets ${depth(player).toFixed(1)} from goal`,
        ),
      );
  });
});

test("a side behind pushes earlier and sends more players into the box", () => {
  const behind = resolveMatchFlow({ side: "home", minute: 50, homeScore: 0, awayScore: 1 });
  const level = resolveMatchFlow({ side: "home", minute: 50, homeScore: 0, awayScore: 0 });
  const ahead = resolveMatchFlow({ side: "home", minute: 70, homeScore: 1, awayScore: 0 });
  assert.ok(behind.urgency >= 0.18);
  assert.ok(behind.boxPresenceDelta > level.boxPresenceDelta);
  assert.ok(ahead.boxPresenceDelta < 0);
});
