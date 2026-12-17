const path = require("node:path");
process.env.NODE_PATH = path.resolve(__dirname, "..");
require("node:module").Module._initPaths();
require("ts-node/register");

const test = require("node:test");
const assert = require("node:assert/strict");
const {
  collectAttackingSituation,
  generateAttackingOptions,
  scoreAttackingOptions,
} = require("../src/modules/match/match-attacking-ai.util.ts");
const {
  ONSIDE_DISCIPLINE_BALANCE,
  getOnsideReadChance,
} = require("../src/modules/match/match-simulation.util.ts");
const { toMatchRole } = require("../src/modules/match/match-roles.util.ts");
const { PlayerAiService } = require("../src/modules/player/player-ai.service.ts");
const { createBatchMatchup } = require("../src/modules/match/simulation-lab/sim-batch.ts");
const {
  createSimReplay,
  replayMatch,
} = require("../src/modules/match/simulation-lab/sim-runner.ts");

// logic.md 25.26: Loki stays onside, shoots and combines.

const NEUTRAL = { passBias: 1, dribbleBias: 1, flair: 0, riskTaking: 0.5 };

function player(id, role, x, y, overrides = {}) {
  return {
    id,
    teamId: overrides.teamId ?? 1,
    role,
    position: { x, y },
    velocity: overrides.velocity ?? { x: 0, y: 0 },
    preferredFoot: "right",
    stamina: 0.9,
    personality: overrides.personality,
    stats: {
      lowPass: 78,
      loftedPass: 76,
      vision: 80,
      finish: 75,
      heading: 72,
      jumping: 72,
      kickingPower: 74,
      balance: 76,
      dribbling: 77,
      acceleration: 78,
      speed: 78,
      stamina: 80,
      ...overrides.stats,
    },
  };
}

function scored(carrier, teammates, opponents, latestEvent = null) {
  const context = collectAttackingSituation({
    carrier,
    teammates: [carrier, ...teammates],
    opponents,
    ball: carrier.position,
    side: "home",
    tick: 40,
    possessionTicks: 5,
    latestEvent,
    lastPassStyle: null,
    tactics: { risk: 0.5, tempo: 0.6, directness: 0.6, compactness: 0.5, shootingPriority: 0.5 },
    activeCombination: null,
    actionMemory: null,
  });
  return scoreAttackingOptions(context, generateAttackingOptions(context));
}

const bestShot = (options) =>
  Math.max(...options.filter((option) => option.kind === "shoot").map((option) => option.baseScore));

test("V2: reading the offside line is a chance that rises with awareness and falls with eagerness", () => {
  const average = getOnsideReadChance({ awareness: 0.7, eagerness: 0.3 });
  assert.ok(average > 0.7 && average < 0.9, `an ordinary forward reads it most of the time: ${average}`);
  assert.ok(getOnsideReadChance({ awareness: 0.95, eagerness: 0.3 }) > average);
  assert.ok(getOnsideReadChance({ awareness: 0.7, eagerness: 0.9 }) < average);
  assert.ok(getOnsideReadChance({ awareness: 0, eagerness: 1 }) >= ONSIDE_DISCIPLINE_BALANCE.minChance);
  assert.ok(getOnsideReadChance({ awareness: 1, eagerness: 0 }) <= ONSIDE_DISCIPLINE_BALANCE.maxChance);
});

test("L1: the shooter's own shootBias lifts real attempts, hardly hopeless ones", () => {
  const opponents = [player(22, "GK", 50, 5, { teamId: 2 })];
  const mates = [player(2, "LW", 18, 40), player(3, "CM", 50, 45)];
  const clear = (shootBias) =>
    bestShot(scored(player(1, "ST", 50, 16, { personality: { ...NEUTRAL, shootBias } }), mates, opponents));
  const clearGain = clear(1.42) - clear(1);
  assert.ok(clearGain > 3, `clear chance: +${clearGain}`);

  const crowded = [
    ...opponents,
    player(20, "CB", 30, 20, { teamId: 2 }),
    player(21, "CB", 36, 16, { teamId: 2 }),
    player(23, "FB", 28, 14, { teamId: 2 }),
  ];
  const poor = (shootBias) =>
    bestShot(scored(player(1, "W", 22, 26, { personality: { ...NEUTRAL, shootBias } }), mates, crowded));
  const poorGain = poor(1.42) - poor(1);
  assert.ok(Number.isFinite(poorGain) && poorGain < clearGain, `poor chance gains less: +${poorGain}`);
});

test("L2 / L3: comboBias favours the one-two, assistBias marks down setting others up", () => {
  const mates = [
    player(2, "ST", 52, 15, { velocity: { x: 0, y: -2 } }),
    player(3, "LW", 12, 25),
    player(4, "CM", 55, 24),
    player(5, "RB", 82, 28),
    player(6, "RW", 84, 4),
  ];
  const opponents = [player(22, "GK", 50, 4, { teamId: 2 })];
  const options = (personality) => scored(player(1, "RW", 88, 10, { personality }), mates, opponents, "PASS");
  const neutral = options({ ...NEUTRAL, comboBias: 1, assistBias: 1 });
  const loki = options({ ...NEUTRAL, comboBias: 1.5, assistBias: 0.6 });
  const score = (list, style) =>
    Math.max(...list.filter((option) => option.passStyle === style).map((option) => option.baseScore));

  assert.ok(score(loki, "one_two") > score(neutral, "one_two"), "the one-two weighs more");
  // The cut-back to the striker in front of goal is someone else's shot.
  assert.ok(score(loki, "cut_back") < score(neutral, "cut_back"), "setting others up weighs less");
});

test("V1 / V5: a fast forward with Loki's profile no longer sprints on while offside", () => {
  const loki = new PlayerAiService().getProfileForPlayer({ name: "Loki", slug: "loki" });
  let attackFrames = 0;
  let offsideFrames = 0;
  let runningOn = 0;
  for (const index of [0, 1, 2]) {
    const matchup = createBatchMatchup({ matches: 200, seed: 20261216 }, index);
    const team = index % 2 === 0 ? matchup.home : matchup.away;
    const side = index % 2 === 0 ? "home" : "away";
    const direction = side === "home" ? -1 : 1;
    const striker = team.players.find((item) => toMatchRole(item.positions[0].position) === "ST");
    // Loki's real attackAwareness (logic.md 25.27): the sim roster now sets it, so
    // raising vision no longer raises it through the fallback.
    striker.stats = {
      ...striker.stats,
      speed: 99,
      acceleration: 99,
      vision: 91,
      balance: 93,
      attackAwareness: 99,
    };
    striker.aiProfile = loki;
    const timeline = replayMatch(
      createSimReplay({ home: matchup.home, away: matchup.away, simulationSeed: matchup.simulationSeed }),
    ).timeline;
    const depth = (y) => (direction < 0 ? y : 100 - y);
    for (const snapshot of timeline) {
      if (snapshot.matchStep !== "play" || snapshot.possession !== side) continue;
      if (snapshot.ball.ownerPlayerId === striker.userPlayerId) continue;
      const players = [...snapshot.homePlayers, ...snapshot.awayPlayers];
      // Offside only matters while a team-mate has the ball and can play it to him.
      // A ball already played in behind (through / over the top, logic.md 25.31)
      // was judged when it was played; chasing it beyond the line is legal.
      const owner = players.find((item) => item.userPlayerId === snapshot.ball.ownerPlayerId);
      if (!owner || owner.side !== side) continue;
      const me = players.find((item) => item.userPlayerId === striker.userPlayerId);
      if (!me) continue;
      const secondLast = players
        .filter((item) => item.side !== side)
        .map((item) => depth(item.y))
        .sort((a, b) => a - b)[1];
      attackFrames += 1;
      const offside =
        depth(me.y) < secondLast - 0.5 && depth(me.y) < depth(snapshot.ball.y) - 0.5 && depth(me.y) < 50;
      if (!offside) continue;
      offsideFrames += 1;
      if ((me.vy ?? 0) * direction > 0.5) runningOn += 1;
    }
  }
  const share = offsideFrames / attackFrames;
  assert.ok(attackFrames > 150, `attack frames ${attackFrames}`);
  // Over 10 matches the share is ~0.11–0.12 (per match 0.07–0.20; Tank Tackle
  // TT1/TT2, logic.md 8.5, adds turnovers and so transitions). Before V1–V3 it was ~0.22.
  assert.ok(share <= 0.14, `offside position share ${share.toFixed(3)} (was ~0.22)`);
  assert.ok(runningOn / Math.max(1, offsideFrames) < 0.4, `still sprinting on ${runningOn}/${offsideFrames}`);
});
