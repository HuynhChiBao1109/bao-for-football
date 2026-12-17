const path = require("node:path");
process.env.NODE_PATH = path.resolve(__dirname, "..");
require("node:module").Module._initPaths();
require("ts-node/register");

const test = require("node:test");
const assert = require("node:assert/strict");
const {
  deriveAttackAwareness,
  deriveDefenseAwareness,
  resolveAttackAwareness,
  resolveDefenseAwareness,
} = require("../src/modules/player/player-stats.util.ts");
const { getSpaceReadError } = require("../src/modules/match/match-attacking-runs.util.ts");
const {
  getPerceivedThreatScore,
  getRunNoticeChance,
} = require("../src/modules/match/match-defensive-ai.util.ts");

// logic.md 25.27: attackAwareness / defenseAwareness.

const base = { vision: 70, finish: 70, dribbling: 70, acceleration: 70, tackle: 70, balance: 70 };

test("5.0 / 25.27: the fallbacks follow the stats they come from", () => {
  assert.equal(deriveAttackAwareness(base), 70);
  assert.equal(deriveDefenseAwareness(base), 70);
  assert.ok(deriveAttackAwareness({ ...base, vision: 95 }) > deriveAttackAwareness(base));
  assert.ok(deriveAttackAwareness({ ...base, finish: 95 }) > deriveAttackAwareness(base));
  assert.ok(deriveDefenseAwareness({ ...base, tackle: 95 }) > deriveDefenseAwareness(base));
  assert.ok(deriveDefenseAwareness({ ...base, vision: 95 }) > deriveDefenseAwareness(base));
  // Vision weighs most for attack, tackling for defence.
  assert.ok(
    deriveAttackAwareness({ ...base, vision: 90 }) > deriveAttackAwareness({ ...base, dribbling: 90 }),
  );
  assert.ok(
    deriveDefenseAwareness({ ...base, tackle: 90 }) > deriveDefenseAwareness({ ...base, balance: 90 }),
  );
});

test("25.27: a stored value wins over the fallback, NULL falls back", () => {
  assert.equal(resolveAttackAwareness({ ...base, attackAwareness: 99 }), 99);
  assert.equal(resolveDefenseAwareness({ ...base, defenseAwareness: 41 }), 41);
  assert.equal(resolveAttackAwareness({ ...base, attackAwareness: null }), 70);
  assert.equal(resolveDefenseAwareness({ ...base }), 70);
});

const runner = (attackAwareness) => ({
  id: 9,
  role: "ST",
  position: { x: 50, y: 30 },
  velocity: { x: 0, y: 0 },
  stamina: 1,
  stats: { acceleration: 75, speed: 75, vision: 75, balance: 75, attackAwareness },
});

const meanReadError = (awareness) => {
  let total = 0;
  for (let tick = 1; tick <= 600; tick += 1) {
    const error = getSpaceReadError(runner(awareness), tick, "TriggerRun");
    total += Math.abs(error.space) + Math.abs(error.lane);
  }
  return total / 1200;
};

test("AA2: the more aware the runner, the smaller his misjudgement of space", () => {
  const low = meanReadError(55);
  const mid = meanReadError(75);
  const high = meanReadError(95);
  assert.ok(low > mid && mid > high, `${low} > ${mid} > ${high}`);
  assert.ok(high < 0.02, `95 nearly perfect: ${high}`);
  assert.ok(low > 0.05 && low < 0.1, `55 misjudges sometimes: ${low}`);
  assert.equal(meanReadError(100), 0);
});

const share = (lineAwareness) => {
  const dangerous = { attackerId: 7, score: 0.72 };
  const lesser = { attackerId: 8, score: 0.6 };
  let right = 0;
  for (let tick = 1; tick <= 1000; tick += 1) {
    if (
      getPerceivedThreatScore(tick, dangerous, lineAwareness) >
      getPerceivedThreatScore(tick, lesser, lineAwareness)
    ) {
      right += 1;
    }
  }
  return right / 1000;
};

test("DA2: an aware line sees the most dangerous runner first more often", () => {
  const low = share(0.4);
  const high = share(0.9);
  assert.ok(high > low + 0.1, `${high} vs ${low}`);
  assert.ok(high > 0.95, `easy read for an aware line: ${high}`);
  assert.ok(low > 0.55, `still right more often than not: ${low}`);
  assert.equal(share(1), 1);
  // A clear gap is read right by everybody.
  let clear = 0;
  for (let tick = 1; tick <= 500; tick += 1) {
    if (
      getPerceivedThreatScore(tick, { attackerId: 7, score: 0.9 }, 0.3) >
      getPerceivedThreatScore(tick, { attackerId: 8, score: 0.4 }, 0.3)
    ) {
      clear += 1;
    }
  }
  assert.equal(clear, 500);
});

test("DA3: a run is seen more often by an aware defender, and more when it is in front", () => {
  const chance = (awareness, inFront) => getRunNoticeChance({ awareness, inFront });
  assert.ok(chance(0.9, false) > chance(0.5, false));
  assert.ok(chance(0.6, true) > chance(0.6, false));
  assert.ok(chance(0, false) >= 0.4 && chance(1, true) <= 0.98);
  // Nobody is blind and nobody is perfect.
  assert.ok(chance(0.3, false) > 0.6 && chance(1, true) < 1);
});
