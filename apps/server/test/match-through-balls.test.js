const path = require("node:path");
process.env.NODE_PATH = path.resolve(__dirname, "..");
require("node:module").Module._initPaths();
require("ts-node/register");

// logic.md 25.31: through balls, balls over the top and lofted passes that lead a runner.
const test = require("node:test");
const assert = require("node:assert/strict");
const {
  LOB_THROUGH_BALANCE,
  collectAttackingSituation,
  generateAttackingOptions,
  getLobSeenChance,
} = require("../src/modules/match/match-attacking-ai.util.ts");

function player(id, role, x, y, quality = 80, overrides = {}) {
  return {
    id,
    teamId: id >= 20 ? 2 : 1,
    role,
    position: { x, y },
    velocity: overrides.velocity ?? { x: 0, y: 0 },
    facing: overrides.facing ?? { x: 0, y: -1 },
    preferredFoot: "right",
    stamina: 0.9,
    stats: {
      lowPass: quality,
      loftedPass: quality,
      dribbling: quality,
      finish: quality,
      acceleration: quality,
      speed: quality,
      vision: quality,
      balance: quality,
      stamina: quality,
      composure: quality,
      anticipation: quality,
      offTheBall: quality,
      ...overrides.stats,
    },
    runMemory: null,
  };
}

const TACTICS = { risk: 0.6, tempo: 0.7, directness: 0.7, compactness: 0.5, shootingPriority: 0.5 };

function situationAt(tick, { carrier, teammates, opponents }) {
  return collectAttackingSituation({
    carrier,
    teammates,
    opponents,
    ball: carrier.position,
    side: "home",
    tick,
    possessionTicks: 4,
    latestEvent: null,
    lastPassStyle: null,
    tactics: TACTICS,
    activeCombination: null,
    actionMemory: null,
  });
}

/** Home attacks toward y = 4: a centre-back deep, a striker running in behind a high line. */
function overTheTopScene(tick, passerQuality) {
  const carrier = player(1, "CB", 50, 78, passerQuality);
  const striker = player(2, "ST", 52, 47, 86, { velocity: { x: 0, y: -4 } });
  return situationAt(tick, {
    carrier,
    teammates: [carrier, striker, player(3, "CM", 40, 62, 80)],
    opponents: [
      player(20, "GK", 50, 4, 75),
      player(21, "CB", 44, 45, 75),
      player(22, "CB", 58, 45, 75),
      player(23, "CM", 50, 58, 75),
    ],
  });
}

test("TB2: seeing the ball over the top is a chance that rises with vision and loftedPass", () => {
  const poor = getLobSeenChance({ vision: 40, loftedPass: 40 });
  const visionary = getLobSeenChance({ vision: 95, loftedPass: 40 });
  const technician = getLobSeenChance({ vision: 40, loftedPass: 95 });
  assert.ok(visionary > poor && technician > poor);
  for (const chance of [poor, visionary, technician, getLobSeenChance({ vision: 100, loftedPass: 100 })]) {
    assert.ok(chance >= LOB_THROUGH_BALANCE.seeMin && chance <= LOB_THROUGH_BALANCE.seeMax);
  }
});

test("TB2: the ball over the top is offered now and then, more by a better passer, into the space behind the line", () => {
  const share = (quality) => {
    let offered = 0;
    for (let tick = 1; tick <= 300; tick += 1) {
      const lob = generateAttackingOptions(overTheTopScene(tick, quality)).find(
        (option) => option.kind === "pass" && option.receiverId === 2 && option.passStyle === "lob",
      );
      if (!lob) continue;
      offered += 1;
      // Beyond the centre-backs (y 45), short of the goal line.
      assert.ok(lob.target.y < 44 && lob.target.y > 8, `target ${JSON.stringify(lob.target)}`);
    }
    return offered / 300;
  };
  const average = share(60);
  const elite = share(95);
  assert.ok(elite > average, `elite ${elite} vs average ${average}`);
  assert.ok(elite > 0 && elite <= LOB_THROUGH_BALANCE.seeMax + 0.05, `elite ${elite}`);
});

test("TB1: a long ball to a man on the move is played ahead of him, to a man standing still at his feet", () => {
  const longTarget = (velocity) => {
    const carrier = player(1, "CB", 50, 78, 85);
    const winger = player(2, "LW", 18, 46, 84, { velocity });
    const options = generateAttackingOptions(
      situationAt(7, {
        carrier,
        teammates: [carrier, winger],
        opponents: [player(20, "GK", 50, 4, 75), player(21, "RB", 30, 40, 75)],
      }),
    ).filter((option) => option.kind === "pass" && option.receiverId === 2 && option.passStyle === "long");
    assert.ok(options.length > 0, "a long ball to the winger is an option");
    return options[0].target;
  };
  const standing = longTarget({ x: 0, y: 0 });
  const running = longTarget({ x: 0, y: -4 });
  // Running toward goal (y falls): the ball comes down further up than for the man standing still.
  assert.ok(running.y < standing.y - 3, `running ${running.y} vs standing ${standing.y}`);
  assert.ok(Math.abs(standing.y - 46) < 2, `standing ${standing.y}`);
});
