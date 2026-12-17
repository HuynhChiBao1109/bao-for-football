const path = require("node:path");
process.env.NODE_PATH = path.resolve(__dirname, "..");
require("node:module").Module._initPaths();
require("ts-node/register");

const test = require("node:test");
const assert = require("node:assert/strict");
const { createBatchMatchup } = require("../src/modules/match/simulation-lab/sim-batch.ts");
const { createSimReplay, replayMatch } = require("../src/modules/match/simulation-lab/sim-runner.ts");
const {
  getKickoffShapePosition,
  prepareMatchKickoffLineups,
} = require("../src/modules/match/match-simulation.util.ts");
const { toMatchRole } = require("../src/modules/match/match-roles.util.ts");

// logic.md 25.24: the shape at a kickoff, measured in metres from the own goal line.
const depthMeters = (player) => (player.side === "home" ? 96 - player.y : player.y - 4) * 1.05;
const inOwnBox = (player) => depthMeters(player) < 16.5 && Math.abs(player.x - 50) * 0.68 < 20.16;
const median = (values) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];

function linesOf(players) {
  const lines = {};
  for (const player of players) {
    (lines[toMatchRole(player.role)] ??= []).push(depthMeters(player));
  }
  return Object.fromEntries(Object.entries(lines).map(([role, depths]) => [role, median(depths)]));
}

test("K1–K4: the opening kickoff shape keeps the back line out of the box, at line height", () => {
  for (const index of [0, 1, 2]) {
    const { home, away } = createBatchMatchup({ matches: 3, seed: 20261216 }, index);
    const { homeLineup, awayLineup } = prepareMatchKickoffLineups(home, away);
    for (const lineup of [homeLineup, awayLineup]) {
      const outfield = lineup.filter((player) => toMatchRole(player.role) !== "GK");
      assert.equal(outfield.filter(inOwnBox).length, 0, "nobody but the keeper in his own box");
      for (const player of lineup) {
        assert.ok(depthMeters(player) <= 48.3, `${player.role} stays in his own half`);
      }
      const lines = linesOf(lineup);
      assert.ok(lines.GK < 8, `keeper ${lines.GK}`);
      assert.ok(lines.CB >= 26 && lines.CB <= 38, `centre-backs ${lines.CB}`);
      if (lines.CM != null) assert.ok(lines.CM > lines.CB + 3, `midfield ${lines.CM} ahead of ${lines.CB}`);
      if (lines.ST != null) assert.ok(lines.ST >= 42, `forwards ${lines.ST}`);
    }
  }
});

test("K2: a higher defensive line raises the back line at kickoff", () => {
  const centreBack = (defensiveLine) =>
    getKickoffShapePosition({
      side: "home",
      role: "CB",
      anchors: { x: 38, y: 79 },
      defensiveTactics: { defensiveLine },
    });
  const low = depthMeters({ side: "home", ...centreBack(0.15) });
  const high = depthMeters({ side: "home", ...centreBack(0.9) });
  assert.ok(high > low + 6, `high line ${high} vs low line ${low}`);
  // K4: even a slot drawn inside the box starts outside it.
  const deepSlot = getKickoffShapePosition({
    side: "away",
    role: "CB",
    anchors: { x: 50, y: 6 },
    defensiveTactics: { defensiveLine: 0 },
  });
  assert.ok(depthMeters({ side: "away", ...deepSlot }) >= 18);
});

test("K6: second-half and after-goal kickoffs use the same shape", () => {
  const { home, away, simulationSeed } = createBatchMatchup({ matches: 3, seed: 20261216 }, 0);
  const timeline = replayMatch(createSimReplay({ home, away, simulationSeed })).timeline;
  const kickoffs = timeline.filter((snapshot) => snapshot.highlight?.kickoffWhistle);
  assert.ok(kickoffs.length >= 2, "start and second half at least");
  for (const snapshot of kickoffs) {
    const players = [...snapshot.homePlayers, ...snapshot.awayPlayers];
    const boxed = players.filter((player) => toMatchRole(player.role) !== "GK" && inOwnBox(player));
    assert.equal(boxed.length, 0, `frame ${snapshot.frameId}: ${boxed.map((p) => p.role)}`);
  }
});

// --- logic.md 25.24 K7–K11: the back line while the team has the ball -------

const {
  getRestDefenseLineY,
  getRestPaceGap,
  keepRestDefenderOutOfBox,
} = require("../src/modules/match/match-attacking-structure.util.ts");

// Home defends y = 96; 79 is a centre back's formation slot.
const lineDepth = (ballY, overrides = {}) =>
  (96 -
    getRestDefenseLineY(
      { ball: { x: 50, y: ballY }, isTransition: false, defensiveLine: 0.5, ...overrides },
      79,
      -1,
    )) *
  1.05;

test("K7: the line follows the ball and the tactic", () => {
  const halfway = lineDepth(50);
  assert.ok(halfway >= 32 && halfway <= 40, `ball at halfway: ${halfway}`);
  // (At halfway a high line already meets K8's 10 m behind the ball, so compare further up.)
  assert.ok(lineDepth(40, { defensiveLine: 1 }) > lineDepth(40, { defensiveLine: 0.15 }) + 6);
  const finalThird = lineDepth(26);
  assert.ok(finalThird >= 42, `ball in the final third: ${finalThird}`);
  assert.ok(lineDepth(40) > halfway && halfway > lineDepth(62), "higher ball, higher line");
});

test("K8, K11: the line stays behind the ball, further right after winning it", () => {
  for (const ballY of [30, 50, 66]) {
    const ballDepth = (96 - ballY) * 1.05;
    assert.ok(ballDepth - lineDepth(ballY) >= 10, `ball ${ballY}`);
    assert.ok(lineDepth(ballY, { isTransition: true }) < lineDepth(ballY));
  }
});

test("K9: outside its own third nobody of the rest defence stands in his own box", () => {
  // A marker dropped to 12 units from goal with the ball at halfway comes back to 18.
  assert.equal(keepRestDefenderOutOfBox(96 - 12, 50, -1), 96 - 18);
  // With the ball in his own third he may drop.
  assert.equal(keepRestDefenderOutOfBox(96 - 12, 75, -1), 96 - 12);
  // Away side mirrors it.
  assert.equal(keepRestDefenderOutOfBox(4 + 12, 50, 1), 4 + 18);
});

test("K10: a quicker striker drops the line, quicker centre backs may push it up", () => {
  const quickStriker = getRestPaceGap({
    centreBacks: [{ speed: 60, acceleration: 60 }],
    forwards: [{ speed: 85, acceleration: 85 }, { speed: 60, acceleration: 60 }],
  });
  const slowStriker = getRestPaceGap({
    centreBacks: [{ speed: 80, acceleration: 80 }],
    forwards: [{ speed: 60, acceleration: 60 }],
  });
  assert.ok(quickStriker > 0.9 && slowStriker < -0.7);
  const base = lineDepth(50);
  const dropped = lineDepth(50, { paceGap: quickStriker });
  const raised = lineDepth(50, { paceGap: slowStriker });
  assert.ok(base - dropped > 3 && base - dropped <= 4.01, `dropped ${base - dropped}`);
  assert.ok(raised - base > 1 && raised - base <= 2.01, `raised ${raised - base}`);
});
