const path = require("node:path");
process.env.NODE_PATH = path.resolve(__dirname, "..");
require("node:module").Module._initPaths();
require("ts-node/register");

const test = require("node:test");
const assert = require("node:assert/strict");
const {
  FOOT_BALANCE,
  WEAK_FOOT_LEVELS,
  getExpectedFootFit,
  getStrongFootShiftChance,
  getTowardWeakSide,
  getWeakFootLevel,
  getWeakFootShotShare,
  resolveShotFoot,
  scaleWeakFootPassShare,
} = require("../src/modules/match/match-foot.util.ts");
const {
  WEAK_FOOT_LEVEL_NAMES,
  deriveAge,
  derivePreferredFoot,
  deriveWeakFoot,
  resolveAge,
  resolvePreferredFoot,
  resolveWeakFoot,
} = require("../src/modules/player/player-stats.util.ts");

// logic.md 25.38: preferred foot and weak-foot level.

/** Deterministic uniform stream for rate tests. */
function seeded(seed) {
  let state = seed >>> 0 || 1;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

const settled = { pressure: 0.2, firstTime: false, towardWeak: 0.3, dribbling: 75, composure: 75 };

test("25.38: five named levels; a lower level misses more, hits softer and is worth less", () => {
  assert.deepEqual(
    [1, 2, 3, 4, 5].map((level) => WEAK_FOOT_LEVEL_NAMES[level]),
    ["Một chân", "Yếu", "Trung bình", "Khá", "Hai chân"],
  );
  for (let level = 1; level < 5; level += 1) {
    const low = WEAK_FOOT_LEVELS[level];
    const high = WEAK_FOOT_LEVELS[level + 1];
    assert.ok(low.error > high.error, `error ${level}`);
    assert.ok(low.power < high.power, `power ${level}`);
    assert.ok(low.quality < high.quality, `quality ${level}`);
    assert.ok(low.passError > high.passError, `pass error ${level}`);
  }
  assert.equal(WEAK_FOOT_LEVELS[5].error, 1);
  assert.equal(WEAK_FOOT_LEVELS[5].power, 1);
  assert.equal(getWeakFootLevel(null), FOOT_BALANCE.defaultLevel);
  assert.equal(getWeakFootLevel(9), FOOT_BALANCE.defaultLevel);
});

test("WF1: the weak foot is used more under pressure, first time and toward the weak side", () => {
  const base = getWeakFootShotShare({ pressure: 0, firstTime: false, towardWeak: 0 });
  assert.ok(getWeakFootShotShare({ pressure: 0.8, firstTime: false, towardWeak: 0 }) > base);
  assert.ok(getWeakFootShotShare({ pressure: 0, firstTime: true, towardWeak: 0 }) > base);
  assert.ok(getWeakFootShotShare({ pressure: 0, firstTime: false, towardWeak: 1 }) > base);
  const most = getWeakFootShotShare({ pressure: 1, firstTime: true, towardWeak: 1 });
  assert.ok(most <= FOOT_BALANCE.maxWeakShare && base >= FOOT_BALANCE.minWeakShare);
});

test("WF2: the shift onto the strong foot rises with dribbling and composure, falls with pressure", () => {
  const shift = (patch) => getStrongFootShiftChance({ ...settled, ...patch });
  assert.ok(shift({ dribbling: 90 }) > shift({ dribbling: 50 }));
  assert.ok(shift({ composure: 90 }) > shift({ composure: 50 }));
  assert.ok(shift({ pressure: 0.8 }) < shift({ pressure: 0.1 }));
  assert.equal(shift({ firstTime: true }), 0, "no time to shift on a first-time shot");
  // Every outcome stays a chance (logic.md 0.2).
  assert.ok(shift({ dribbling: 99, composure: 99, pressure: 0 }) < 1);
  assert.ok(shift({ dribbling: 30, composure: 30, pressure: 1 }) > 0);
});

test("WF1–WF3: over many shots a weak-foot strike is less accurate and softer, never certain", () => {
  const random = seeded(20261219);
  let weak = 0;
  let shifted = 0;
  const runs = 4000;
  for (let index = 0; index < runs; index += 1) {
    const strike = resolveShotFoot({ ...settled, weakFoot: 2, random });
    if (strike.shifted) shifted += 1;
    if (strike.foot === "weak") {
      weak += 1;
      assert.equal(strike.errorScale, WEAK_FOOT_LEVELS[2].error);
      assert.equal(strike.powerScale, WEAK_FOOT_LEVELS[2].power);
    } else {
      assert.equal(strike.errorScale, 1);
      assert.equal(strike.powerScale, 1);
    }
  }
  assert.ok(weak / runs > 0.05 && weak / runs < 0.4, `weak share ${(weak / runs).toFixed(3)}`);
  assert.ok(shifted / runs > 0.3 && shifted / runs < 0.95, `shift share ${(shifted / runs).toFixed(3)}`);
});

test("WF2: a good dribbler shifts more and so strikes with his weak foot less often", () => {
  const share = (dribbling) => {
    const random = seeded(7);
    let weak = 0;
    for (let index = 0; index < 3000; index += 1) {
      if (resolveShotFoot({ ...settled, dribbling, weakFoot: 3, random }).foot === "weak") weak += 1;
    }
    return weak / 3000;
  };
  assert.ok(share(92) < share(45));
});

test("WF5: the AI prices a lower weak-foot level lower, and a two-footed player at 1", () => {
  const fit = (weakFoot) => getExpectedFootFit({ ...settled, towardWeak: 0.8, weakFoot });
  for (let level = 1; level < 5; level += 1) assert.ok(fit(level) < fit(level + 1), `level ${level}`);
  assert.equal(fit(5), 1);
  assert.ok(fit(1) > 0.5, "a one-footed player still shoots");
});

test("WF4: the lofted-pass weak-foot share scales with the level", () => {
  assert.ok(scaleWeakFootPassShare(0.5, 1) > scaleWeakFootPassShare(0.5, 3));
  assert.ok(scaleWeakFootPassShare(0.5, 3) > scaleWeakFootPassShare(0.5, 5));
  assert.equal(scaleWeakFootPassShare(0.5, null), 0.5);
});

test("25.38: the weak side is the side away from the strong foot", () => {
  // Attacking toward y = 0: his right is +x.
  const fromCentre = { from: { x: 50, y: 30 }, attackDirection: -1 };
  assert.ok(getTowardWeakSide({ ...fromCentre, to: { x: 30, y: 25 }, preferredFoot: "right" }) > 0.5);
  assert.equal(getTowardWeakSide({ ...fromCentre, to: { x: 70, y: 25 }, preferredFoot: "right" }), 0);
  assert.ok(getTowardWeakSide({ ...fromCentre, to: { x: 70, y: 25 }, preferredFoot: "left" }) > 0.5);
});

test("WF6 / 5.0: stored values win; the fallbacks are stable and in range", () => {
  const player = { id: 41, positions: [{ position: "CM" }], dribbling: 80, lowPass: 82 };
  assert.equal(resolvePreferredFoot({ ...player, preferredFoot: "left" }), "left");
  assert.equal(resolveWeakFoot({ ...player, weakFoot: 5 }), 5);
  assert.equal(resolveAge({ ...player, age: 29 }), 29);
  assert.equal(resolvePreferredFoot({ ...player, preferredFoot: null }), derivePreferredFoot(player));
  assert.equal(resolveWeakFoot({ ...player, weakFoot: null }), deriveWeakFoot(player));
  assert.equal(resolveAge({ ...player, age: null }), deriveAge(player));
  assert.equal(derivePreferredFoot({ id: 2, positions: [{ position: "LB" }] }), "left");
  assert.equal(derivePreferredFoot({ id: 2, positions: [{ position: "RW" }] }), "right");
  for (let id = 1; id <= 400; id += 1) {
    const source = { id, positions: [{ position: "CM" }], dribbling: 40 + (id % 55), lowPass: 70 };
    assert.equal(deriveWeakFoot(source), deriveWeakFoot(source));
    assert.ok(deriveWeakFoot(source) >= 1 && deriveWeakFoot(source) <= 5);
    assert.ok(deriveAge({ id }) >= 18 && deriveAge({ id }) <= 33);
  }
  // Better technique gives a better weak foot on average.
  const average = (dribbling) => {
    let sum = 0;
    for (let id = 1; id <= 300; id += 1) sum += deriveWeakFoot({ id, dribbling, lowPass: dribbling });
    return sum / 300;
  };
  assert.ok(average(90) > average(60));
});
