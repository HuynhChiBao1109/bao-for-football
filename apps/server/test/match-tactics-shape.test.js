const path = require("node:path");
process.env.NODE_PATH = path.resolve(__dirname, "..");
require("node:module").Module._initPaths();
require("ts-node/register");

// plan.md 2.6: the attacking width and players-in-box tactics move players.
const test = require("node:test");
const assert = require("node:assert/strict");
const {
  TACTICS_SHAPE_BALANCE,
  applyAttackingWidth,
  assignDeliveryBoxRuns,
  isInPenaltyArea,
} = require("../src/modules/match/match-tactics-shape.util.ts");
const { getBoxRunnerCount } = require("../src/modules/match/match-attacking-runs.util.ts");
const { toMatchRole } = require("../src/modules/match/match-roles.util.ts");
const { createBatchMatchup } = require("../src/modules/match/simulation-lab/sim-batch.ts");
const {
  createSimReplay,
  replayMatch,
} = require("../src/modules/match/simulation-lab/sim-runner.ts");
const { generateNextMatchTick } = require("../src/modules/match/match-simulation.util.ts");

const level = (value) => (value - 1) / 9;

function seeded(seed) {
  let state = seed >>> 0 || 1;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4_294_967_296;
  };
}

test("attacking width: level 5 moves nobody, wide goes out, narrow comes in", () => {
  const winger = { x: 22, y: 30 };
  assert.deepEqual(applyAttackingWidth(winger, "LW", TACTICS_SHAPE_BALANCE.neutralWidth), winger);

  const wide = applyAttackingWidth(winger, "LW", level(10));
  const narrow = applyAttackingWidth(winger, "LW", level(1));
  assert.ok(wide.x < winger.x - 8, `wide ${wide.x}`);
  assert.ok(narrow.x > winger.x + 8, `narrow ${narrow.x}`);
  assert.equal(wide.y, winger.y);

  // Monotonic in the level, on both flanks.
  const right = { x: 75, y: 40 };
  const xs = [1, 3, 5, 7, 10].map((value) => applyAttackingWidth(right, "RB", level(value)).x);
  xs.slice(1).forEach((x, index) => assert.ok(x >= xs[index], xs.join(" ")));

  // Other roles keep their line; nobody crosses the touchline margin or the centre.
  assert.deepEqual(applyAttackingWidth({ x: 30, y: 30 }, "ST", level(10)), { x: 30, y: 30 });
  assert.ok(
    applyAttackingWidth({ x: 6, y: 30 }, "LW", level(10)).x >=
      TACTICS_SHAPE_BALANCE.touchlineMargin,
  );
  const tucked = applyAttackingWidth({ x: 40, y: 30 }, "LB", level(1));
  assert.ok(tucked.x < 50 && tucked.x >= 45, `tucked ${tucked.x}`);
  // A target near the centre line hardly moves.
  assert.ok(Math.abs(applyAttackingWidth({ x: 52, y: 30 }, "RW", level(10)).x - 52) < 2);
});

test("box runners: about 2 / 3 / 5 for low / normal / high, rounded by chance", () => {
  const average = (playersInBox) => {
    let sum = 0;
    for (let index = 0; index < 1_000; index += 1) {
      const count = getBoxRunnerCount(playersInBox, (index + 0.5) / 1_000);
      assert.ok(count >= 1 && count <= 5);
      sum += count;
    }
    return sum / 1_000;
  };
  assert.ok(Math.abs(average(level(1)) - 2) < 0.05);
  assert.ok(Math.abs(average(level(5)) - 3.33) < 0.05);
  assert.ok(Math.abs(average(level(10)) - 5) < 0.05);
});

function crossScene() {
  // Home attacks toward y = 4; the cross comes from the right wing.
  return {
    side: "home",
    origin: { x: 88, y: 14 },
    delivery: { x: 46, y: 11 },
    passerId: 10,
    receiverId: 9,
    players: [
      { id: 10, role: "RW", position: { x: 88, y: 14 } },
      { id: 9, role: "ST", position: { x: 50, y: 19 } },
      { id: 11, role: "LW", position: { x: 24, y: 20 } },
      { id: 8, role: "CAM", position: { x: 55, y: 24 } },
      { id: 6, role: "CM", position: { x: 42, y: 29 } },
      { id: 4, role: "CDM", position: { x: 50, y: 33 } },
      { id: 2, role: "RB", position: { x: 80, y: 27 } },
      // Far away: cannot reach the box while the ball is in the air.
      { id: 5, role: "CM", position: { x: 50, y: 52 } },
      { id: 3, role: "LB", position: { x: 12, y: 50 } },
    ],
  };
}

test("after a cross more attackers run into the box the higher players-in-box is", () => {
  const runsFor = (playersInBox) => {
    let total = 0;
    const picked = new Map();
    for (let seed = 1; seed <= 400; seed += 1) {
      const runs = assignDeliveryBoxRuns({ ...crossScene(), playersInBox, random: seeded(seed) });
      total += runs.length;
      runs.forEach((run) => {
        picked.set(run.playerId, (picked.get(run.playerId) ?? 0) + 1);
        assert.ok(isInPenaltyArea(run.target, "home"), JSON.stringify(run));
        assert.ok(![10, 9, 5, 3].includes(run.playerId), `picked ${run.playerId}`);
      });
      // One runner per spot, and never the receiver's spot near the delivery.
      assert.equal(new Set(runs.map((run) => run.spot)).size, runs.length);
      // The ball comes down next to the far post (43, 11.5): that spot is the receiver's.
      assert.ok(!runs.some((run) => run.spot === 1), "the far post is the receiver's");
    }
    return { average: total / 400, picked };
  };
  const low = runsFor(level(1));
  const normal = runsFor(level(5));
  const high = runsFor(level(10));
  assert.ok(
    low.average < normal.average && normal.average < high.average,
    `${low.average} ${normal.average} ${high.average}`,
  );
  // The receiver counts as one box player: 2 / 3.3 / 5 total.
  assert.ok(Math.abs(low.average - 1) < 0.1, `${low.average}`);
  // Up to 4 runners, but only where a spot suits the role (a holding midfielder only takes the edge).
  assert.ok(high.average >= 2.5, `${high.average}`);
  // Everybody can be picked, but the winger arriving at the back post more often than the holding midfielder.
  assert.ok((high.picked.get(11) ?? 0) > (high.picked.get(4) ?? 0));
  assert.ok((low.picked.get(4) ?? 0) < (low.picked.get(11) ?? 0));
});

// ---------------------------------------------------------------------------
// In real matches (batch matchups, tactic set for both teams)
// ---------------------------------------------------------------------------

function playMatches(count, tactics, onFrame) {
  for (let index = 0; index < count; index += 1) {
    const matchup = createBatchMatchup({ matches: count, seed: 20261216 }, index);
    Object.assign(matchup.home, tactics);
    Object.assign(matchup.away, tactics);
    let previous = null;
    replayMatch(
      createSimReplay({
        home: matchup.home,
        away: matchup.away,
        simulationSeed: matchup.simulationSeed,
      }),
      {
        keepTimeline: false,
        onFrame: (snapshot) => {
          onFrame(snapshot, previous);
          previous = snapshot;
        },
      },
    );
  }
}

function outfield(snapshot, side) {
  return (side === "home" ? snapshot.homePlayers : snapshot.awayPlayers).filter(
    (player) => toMatchRole(player.role) !== "GK",
  );
}

test("a wide attacking width makes the team wider in possession than a narrow one", () => {
  const widthFor = (attackingWidth) => {
    let sum = 0;
    let frames = 0;
    playMatches(3, { attackingWidth }, (snapshot) => {
      if (snapshot.matchStep !== "play") return;
      const side = snapshot.possession;
      const advance = side === "home" ? 50 - snapshot.ball.y : snapshot.ball.y - 50;
      if (advance < 6) return;
      const xs = outfield(snapshot, side).map((player) => player.x);
      sum += Math.max(...xs) - Math.min(...xs);
      frames += 1;
    });
    return sum / frames;
  };
  const narrow = widthFor(1);
  const wide = widthFor(10);
  // ≈ 55 vs 70 units (37 vs 47 m) when measured.
  assert.ok(wide - narrow >= 8, `narrow ${narrow.toFixed(1)} wide ${wide.toFixed(1)}`);
});

test("on the same cross, a high players-in-box sends more runners into the box", () => {
  // Paired: the frame before each cross is replayed with only the attacking
  // side's players-in-box changed, so both versions start from the same state.
  const lowRatio = level(1);
  const highRatio = level(10);
  const totals = { pairs: 0, low: 0, high: 0, lowRunners: 0, highRunners: 0 };
  // 40 crosses: with 12 or 20 the margin hung on which crosses came first (0.4–0.58
  // a pair over the first ones, 0.65–0.8 over 80 crosses of these matches).
  for (let index = 0; index < 8 && totals.pairs < 40; index += 1) {
    const matchup = createBatchMatchup({ matches: 4, seed: 20261216 }, index);
    const timeline = replayMatch(
      createSimReplay({
        home: matchup.home,
        away: matchup.away,
        simulationSeed: matchup.simulationSeed,
      }),
    ).timeline;
    timeline.forEach((snapshot, frame) => {
      const style = snapshot.highlight?.passStyle;
      if ((style !== "cross" && style !== "cut_back") || frame === 0 || totals.pairs >= 40) return;
      const side = snapshot.highlight.teamSide;
      const before = timeline[frame - 1];
      const replayWith = (playersInBox) => {
        const withTactic = (players, playerSide) =>
          playerSide === side
            ? players.map((player) => ({
                ...player,
                teamTactics: { ...player.teamTactics, playersInBox },
              }))
            : players;
        return generateNextMatchTick({
          previousTicks: timeline.slice(0, frame),
          homeLineup: withTactic(before.homePlayers, "home"),
          awayLineup: withTactic(before.awayPlayers, "away"),
          homeTeamId: matchup.home.id,
          simulationSeed: matchup.simulationSeed,
        }).snapshot;
      };
      const low = replayWith(lowRatio);
      const high = replayWith(highRatio);
      if (low.highlight?.passStyle !== style || high.highlight?.passStyle !== style) return;
      const count = (result) =>
        outfield(result, side).filter((player) => isInPenaltyArea(player, side)).length;
      const runners = (result) =>
        outfield(result, side).filter((player) =>
          ["ATTACK_SPACE", "BACK_POST_RUN"].includes(player.aiState),
        ).length;
      totals.pairs += 1;
      totals.low += count(low);
      totals.high += count(high);
      totals.lowRunners += runners(low);
      totals.highRunners += runners(high);
    });
  }
  const detail = JSON.stringify(totals);
  assert.ok(totals.pairs >= 8, detail);
  // More runs into the box once the ball is played...
  assert.ok(totals.highRunners - totals.lowRunners >= totals.pairs * 0.5, detail);
  // ...but in the second the ball is in the air only those close to the box
  // get in, so who stood near the box before the cross decides most of it.
  // Over 80 crosses high leads by 1–3 players; over these 40 it can be a few short.
  assert.ok(totals.high >= totals.low - totals.pairs * 0.1, detail);
});
