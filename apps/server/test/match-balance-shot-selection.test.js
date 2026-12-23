const path = require("node:path");
process.env.NODE_PATH = path.resolve(__dirname, "..");
require("node:module").Module._initPaths();
require("ts-node/register");

// logic.md 30 BL11–BL13: the chance that a carrier with a shot on takes it now,
// that it stays under the bar, and that a defender closing him down blocks it.
const test = require("node:test");
const assert = require("node:assert/strict");
const {
  SHOT_SELECTION_BALANCE,
  SHOT_BLOCK_BALANCE,
  getHaveAGoChance,
  getCloseDownBlockChance,
} = require("../src/modules/match/match-shot-selection.util.ts");
const {
  SHOT_CONVERSION_BALANCE,
  estimateShotUnderBarShare,
  getShotHeightErrorShare,
} = require("../src/modules/match/match-shot.util.ts");

function chance(overrides = {}) {
  return getHaveAGoChance({
    expectedGoal: 0.08,
    distanceMeters: 17,
    longShotQuality: 0.6,
    finish: 70,
    ...overrides,
  });
}

test("BL11: the better the chance, the more often he has a go; anyone has a go at a good one", () => {
  const values = [0.004, 0.01, 0.03, 0.06, 0.12, 0.25, 0.4, 0.7].map((expectedGoal) =>
    chance({ expectedGoal }),
  );
  for (let index = 1; index < values.length; index += 1) {
    assert.ok(values[index] >= values[index - 1], `rises with xG: ${values.join(", ")}`);
  }
  assert.ok(values[0] < 0.05, "a hopeless shot is almost never taken");
  // An easy action is there for anyone: a poor finisher has a go at a big chance about as
  // often as a good one. (The curve flattens above xG 0.05: there the shot wins the normal
  // decision anyway, and a higher chance here only took the shot before a better one.)
  assert.ok(chance({ expectedGoal: 0.4, finish: 40 }) > 0.25);
  assert.ok(chance({ expectedGoal: 0.4, finish: 40 }) > 0.7 * chance({ expectedGoal: 0.4, finish: 95 }));
  assert.equal(chance({ expectedGoal: 0 }), 0);
});

test("BL11: shooters, a shoot-first team and good finishers have a go more often", () => {
  const base = chance();
  assert.ok(chance({ shootBias: 1.4 }) > base);
  assert.ok(chance({ shootBias: 0.7 }) < base);
  assert.ok(chance({ shootingPriority: 0.9 }) > base);
  assert.ok(chance({ shootingPriority: 0.1 }) < base);
  assert.ok(chance({ finish: 92 }) > chance({ finish: 50 }));
  // The tendency is bounded: an extreme bias is read as the bound.
  assert.equal(chance({ shootBias: 9 }), chance({ shootBias: SHOT_SELECTION_BALANCE.shootBiasMax }));
});

test("BL11: from distance the long-range strikers shoot more often than the rest", () => {
  const far = (longShotQuality) =>
    chance({ expectedGoal: 0.03, distanceMeters: 26, longShotQuality });
  assert.ok(far(0.9) > far(0.5) && far(0.5) > far(0.1));
  // Inside the range the long-shot rating plays no part.
  assert.equal(
    chance({ distanceMeters: 15, longShotQuality: 0.1 }),
    chance({ distanceMeters: 15, longShotQuality: 0.9 }),
  );
});

test("BL11: pressure makes it now or never; a better-placed team-mate or an open run holds it back", () => {
  const base = chance();
  assert.ok(chance({ closePressure: 0.8 }) > base);
  assert.ok(chance({ bestPassChanceXg: 0.3 }) < base, "a team-mate has the better chance");
  assert.equal(chance({ bestPassChanceXg: 0.05 }), base, "a worse chance for a team-mate changes nothing");
  assert.ok(chance({ carryToShoot: 0.5 }) < base, "he can run on to a better shot");
  assert.ok(chance({ carryToShoot: 0.5 }) > 0, "but he may still hit it");
});

test("BL11: the chance stays inside its clamp for every input", () => {
  const xgs = [0.001, 0.01, 0.05, 0.2, 0.6, 1];
  const extremes = [
    { shootBias: 3, shootingPriority: 1, finish: 99, closePressure: 1, longShotQuality: 1 },
    {
      shootBias: 0,
      shootingPriority: 0,
      finish: 1,
      longShotQuality: 0,
      distanceMeters: 33,
      bestPassChanceXg: 0.9,
      carryToShoot: 1,
    },
  ];
  for (const expectedGoal of xgs) {
    for (const extreme of extremes) {
      const value = chance({ expectedGoal, ...extreme });
      assert.ok(value >= SHOT_SELECTION_BALANCE.minChance - 1e-12, `${value}`);
      assert.ok(value <= SHOT_SELECTION_BALANCE.maxChance + 1e-12, `${value}`);
    }
  }
});

function block(overrides = {}) {
  return getCloseDownBlockChance({
    distanceMeters: 4,
    lineCosine: 0.95,
    defender: { tackle: 70, defenseAwareness: 70 },
    shooter: { finish: 70, dribbling: 70, balance: 70 },
    shotType: "PLACED_SHOT",
    ...overrides,
  });
}

test("BL13: a defender close in front of the shooter sometimes blocks the shot, the nearer and the more on its line the more", () => {
  const base = block();
  assert.ok(base > 0.15 && base < 0.45, `often not: ${base}`);
  assert.ok(block({ distanceMeters: 1 }) > base && block({ distanceMeters: 6.5 }) < base);
  assert.equal(block({ distanceMeters: SHOT_BLOCK_BALANCE.closeDownMeters + 0.1 }), 0, "too far to get there");
  assert.ok(block({ lineCosine: 1 }) > base && block({ lineCosine: 0.6 }) < base);
  assert.equal(block({ lineCosine: SHOT_BLOCK_BALANCE.closeDownMinCosine }), 0, "beside the shooter he is not in the way");
  assert.equal(block({ lineCosine: -0.5 }), 0, "behind him even less");
});

test("BL13: good tacklers who read the game block more; a quick release and a first-time shot beat him more often", () => {
  const base = block();
  assert.ok(block({ defender: { tackle: 92, defenseAwareness: 70 } }) > base);
  assert.ok(block({ defender: { tackle: 45, defenseAwareness: 70 } }) < base);
  assert.ok(block({ defender: { tackle: 70, defenseAwareness: 92 } }) > base);
  assert.ok(block({ defender: { tackle: 70, defenseAwareness: 45 } }) < base);
  assert.ok(block({ shooter: { finish: 95, dribbling: 92, balance: 90 } }) < base);
  assert.ok(block({ shooter: { finish: 45, dribbling: 45, balance: 45 } }) > base);
  assert.ok(block({ shotType: "FIRST_TIME_SHOT" }) < base);
  assert.ok(block({ shotType: "CHIP_SHOT" }) < base);
  assert.ok(block({ shotType: "POWER_SHOT" }) > base, "a wind-up gives him time");

  const best = block({
    distanceMeters: 0.5,
    lineCosine: 1,
    defender: { tackle: 99, defenseAwareness: 99 },
    shooter: { finish: 20, dribbling: 20, balance: 20 },
    shotType: "POWER_SHOT",
  });
  assert.ok(best <= SHOT_BLOCK_BALANCE.closeDownMax + 1e-12, `never certain (${best})`);
  const worst = block({
    distanceMeters: 1,
    lineCosine: 1,
    defender: { tackle: 1, defenseAwareness: 1 },
    shooter: { finish: 99, dribbling: 99, balance: 99 },
    shotType: "CHIP_SHOT",
  });
  assert.ok(worst > 0, `anyone right in the way can get a block (${worst})`);
});

test("BL12: a shot stays under the bar less often the bigger its aim error, the higher it is aimed and the further out it is struck", () => {
  const under = (shortOfLine, errorRadius, distanceToGoal = 20) =>
    estimateShotUnderBarShare({ shortOfLine, errorRadius, distanceToGoal });
  // A small error never goes over, whatever the aim.
  assert.equal(under(0.9, 1), 1);
  assert.equal(under(-0.4, 1), 1);
  // A long, hurried shot (big radius) goes over more; aimed high more than aimed low.
  assert.ok(under(0.9, 6.5) < under(0.9, 4.5), "bigger error, more over the bar");
  assert.ok(under(0.9, 4.5) < under(-0.4, 4.5), "aimed high has less room");
  assert.ok(under(1.5, 4.5) < under(0.9, 4.5), "a chip even less");
  // The same error of aim climbs further over a longer distance.
  assert.ok(under(0.9, 4.5, 28) < under(0.9, 4.5, 20));
  assert.ok(under(0.9, 4.5, 20) < under(0.9, 4.5, 10));
  // Close in the height error is the old one: an easy shot stays down for anyone.
  assert.equal(getShotHeightErrorShare(3), SHOT_CONVERSION_BALANCE.heightErrorShareMin);
  assert.equal(under(-0.4, 6, 6), 1);
  assert.equal(getShotHeightErrorShare(200), SHOT_CONVERSION_BALANCE.heightErrorShareMax);
  let last = 0;
  for (const metres of [2, 6, 10, 14, 18, 22, 26, 30, 34, 40]) {
    const share = getShotHeightErrorShare(metres);
    assert.ok(share >= last, `never smaller further out (${metres} m: ${share})`);
    last = share;
  }
  for (const radius of [0, 1, 3, 5, 8, 12, 30]) {
    for (const aim of [-0.4, 0.9, 1.5]) {
      for (const metres of [4, 11, 20, 33]) {
        const share = under(aim, radius, metres);
        assert.ok(share >= 0.5 - 1e-12 && share <= 1, `at least half stay under the bar (${share})`);
      }
    }
  }
  // The share is the uniform height error applyShotError draws (the engine's clamp rounds to 0.01).
  const radius = 5;
  const halfRange = (radius * getShotHeightErrorShare(20)) / 2;
  assert.ok(Math.abs(under(0.9, radius) - (0.5 + (3.6 - 0.9) / (2 * halfRange))) < 0.006);
});
