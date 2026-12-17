const path = require("node:path");
process.env.NODE_PATH = path.resolve(__dirname, "..");
require("node:module").Module._initPaths();
require("ts-node/register");

// logic.md 25.33: wingers, crosses and the keeper.
const test = require("node:test");
const assert = require("node:assert/strict");
const {
  getKeeperAerialClaimChance,
  estimateKeeperSweepChance,
} = require("../src/modules/match/match-keeper-claim.util.ts");
const {
  WING_PLAY_BALANCE,
  collectAttackingSituation,
  generateAttackingOptions,
  getEarlyCrossPenalty,
  getTightAngleShotPenalty,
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
    personality: overrides.personality,
    runMemory: null,
  };
}

/** Home attacks toward y = 4: a minimal situation for the pure WG3 / WG6 helpers. */
function wideSituation({ x = 84, y = 30, opponents = [], personality, speed = 80 } = {}) {
  return {
    carrier: { position: { x, y }, stats: { speed, dribbling: speed }, personality },
    goal: { x: 50, y: 4 },
    direction: -1,
    opponents,
  };
}

test("WG2: the keeper's claim is the engine's: only in his area, less far out and in a crowd", () => {
  const near = getKeeperAerialClaimChance({ reach: 0.7, travel: 3, depth: 6, lateral: 4, crowd: 1 });
  const far = getKeeperAerialClaimChance({ reach: 0.7, travel: 12, depth: 6, lateral: 4, crowd: 1 });
  const crowded = getKeeperAerialClaimChance({ reach: 0.7, travel: 3, depth: 6, lateral: 4, crowd: 5 });
  const good = getKeeperAerialClaimChance({ reach: 0.95, travel: 3, depth: 6, lateral: 4, crowd: 1 });
  assert.ok(near > far && near > crowded && good > near);
  assert.equal(getKeeperAerialClaimChance({ reach: 0.9, travel: 3, depth: 14, lateral: 4, crowd: 0 }), 0);
  assert.ok(good <= 0.5, "never a sure thing");
});

test("WG5: a high ball reached before it drops is contested, not swept by the keeper", () => {
  const base = { keeperSeconds: 0.4, depth: 8, lateral: 5 };
  const inTime = estimateKeeperSweepChance({ ...base, receiverSeconds: 1.1, flightSeconds: 1.5 });
  const late = estimateKeeperSweepChance({ ...base, receiverSeconds: 2.4, flightSeconds: 1.5 });
  const ground = estimateKeeperSweepChance({ ...base, receiverSeconds: 1.1 });
  assert.equal(inTime, 0);
  assert.ok(late > 0.6, `late ${late}`);
  assert.ok(ground > 0.6, `a ground ball he is first to is still his (${ground})`);
});

test("WG3: with the flank open an early cross loses points; closed flank, a deep spot or a crosser by taste less", () => {
  const open = getEarlyCrossPenalty(wideSituation());
  const blocked = getEarlyCrossPenalty(
    wideSituation({ opponents: [{ role: "RB", position: { x: 85, y: 27 } }] }),
  );
  const deep = getEarlyCrossPenalty(wideSituation({ y: 15 }));
  const crosser = getEarlyCrossPenalty(wideSituation({ personality: { crossBias: 1.3 } }));
  const slow = getEarlyCrossPenalty(wideSituation({ speed: 40 }));
  assert.ok(open > 5, `open ${open}`);
  assert.equal(blocked, 0);
  assert.equal(deep, 0);
  assert.ok(crosser < open && slow < open);
  assert.ok(open <= WING_PLAY_BALANCE.maxPenalty);
});

test("WG6: a low-value shot from a tight angle loses points, a fair angle or a good chance does not", () => {
  const tight = getTightAngleShotPenalty(wideSituation({ x: 72, y: 13 }), 0.04);
  const tightButGood = getTightAngleShotPenalty(wideSituation({ x: 72, y: 13 }), 0.2);
  const central = getTightAngleShotPenalty(wideSituation({ x: 52, y: 14 }), 0.04);
  assert.ok(tight > 10, `tight ${tight}`);
  assert.equal(tightButGood, 0);
  assert.equal(central, 0);
});

test("WG1: a cross is never aimed into the keeper's own area, even to a forward sprinting at goal", () => {
  const carrier = player(1, "RW", 85, 22, 82, { facing: { x: -1, y: -0.3 } });
  const striker = player(2, "ST", 52, 12, 86, { velocity: { x: 0, y: -5 } });
  const situation = collectAttackingSituation({
    carrier,
    teammates: [carrier, striker],
    // The centre-back deeper than the striker: he is onside.
    opponents: [player(20, "GK", 50, 5, 75), player(21, "CB", 46, 10, 75)],
    ball: carrier.position,
    side: "home",
    tick: 9,
    possessionTicks: 4,
    latestEvent: null,
    lastPassStyle: null,
    tactics: { risk: 0.6, tempo: 0.7, directness: 0.7, compactness: 0.5, shootingPriority: 0.5 },
    activeCombination: null,
    actionMemory: null,
  });
  const lofted = generateAttackingOptions(situation).filter(
    (option) => option.kind === "pass" && ["cross", "long", "switch", "lob"].includes(option.passStyle),
  );
  assert.ok(lofted.length > 0, "a lofted ball in is an option");
  for (const option of lofted) {
    if (Math.abs(option.target.x - 50) > WING_PLAY_BALANCE.boxHalfWidth) continue;
    assert.ok(option.target.y - 4 >= WING_PLAY_BALANCE.keeperZoneDepth - 1e-9, JSON.stringify(option.target));
  }
});
