const path = require("node:path");
process.env.NODE_PATH = path.resolve(__dirname, "..");
require("node:module").Module._initPaths();
require("ts-node/register");

// logic.md 30 BL7: who gets to a corner first and what the header is worth.
const test = require("node:test");
const assert = require("node:assert/strict");
const {
  CORNER_DUEL_BALANCE,
  getCornerDefenceFirstChance,
  getCornerHeaderGoalChance,
} = require("../src/modules/match/match-corner-duel.util.ts");
const {
  REBOUND_BALANCE,
  getClearanceBehindChance,
  getDeflectionBehindChance,
  resolveClearanceTarget,
  resolveDeflectedPass,
} = require("../src/modules/match/match-rebound.util.ts");

function seededRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

test("BL7: the defence heads most corners away, less often against a better-placed, better header of the ball", () => {
  const at = (attackerScore, defenderScore) =>
    getCornerDefenceFirstChance({ attackerScore, defenderScore });
  assert.equal(at(70, 70), CORNER_DUEL_BALANCE.defenceFirstBase);
  assert.ok(at(70, 70) > 0.5, "a corner is the defence's ball more often than not");
  assert.ok(at(85, 70) < at(70, 70), "the attacker's edge");
  assert.ok(at(70, 85) > at(70, 70), "the defender's edge");
  // One more point for the attacker never raises the defence's chance.
  let previous = 1;
  for (let gap = -60; gap <= 90; gap += 5) {
    const chance = at(70 + gap, 70);
    assert.ok(chance <= previous + 1e-12);
    assert.ok(chance >= CORNER_DUEL_BALANCE.defenceFirstMin - 1e-12, "the defence is never sure to lose it");
    assert.ok(chance <= CORNER_DUEL_BALANCE.defenceFirstMax + 1e-12, "nor sure to win it");
    previous = chance;
  }
  assert.equal(at(500, 0), CORNER_DUEL_BALANCE.defenceFirstMin);
  assert.equal(at(0, 500), CORNER_DUEL_BALANCE.defenceFirstMax);
});

test("BL7: a header on target is worth a share of the same shot; edges and pressure move it", () => {
  const at = (overrides = {}) =>
    getCornerHeaderGoalChance({
      onTargetShotChance: 0.42,
      aerialEdge: 0.04,
      qualityEdge: 0.03,
      pressure: 0.5,
      ...overrides,
    });
  const base = at();
  assert.ok(base < 0.42, `a header scores less often than the shot (${base})`);
  assert.ok(base > 0.1 && base < 0.25, `a free header on target is still a real chance (${base})`);
  assert.ok(at({ onTargetShotChance: 0.5 }) > base);
  assert.ok(at({ onTargetShotChance: 0.2 }) < base);
  assert.ok(at({ aerialEdge: 0.16 }) > base && at({ aerialEdge: -0.08 }) < base);
  assert.ok(at({ qualityEdge: 0.14 }) > base && at({ qualityEdge: -0.04 }) < base);
  assert.ok(at({ pressure: 1 }) < base && at({ pressure: 0 }) > base);

  const best = at({ onTargetShotChance: 1, aerialEdge: 0.16, qualityEdge: 0.14, pressure: 0 });
  const worst = at({ onTargetShotChance: 0.01, aerialEdge: -0.08, qualityEdge: -0.04, pressure: 1 });
  assert.ok(best <= CORNER_DUEL_BALANCE.headerGoalMax + 1e-12, `never a certain goal (${best})`);
  assert.ok(worst >= CORNER_DUEL_BALANCE.headerGoalMin - 1e-12, `on target it can always go in (${worst})`);
});

test("BL6: a clearance goes behind more often the deeper and the more hurried it is, never from far out", () => {
  const at = (overrides = {}) =>
    getClearanceBehindChance({ depth: 8, kind: "header", error: 0.5, ...overrides });
  const base = at();
  assert.ok(base > 0.1 && base < 0.35, `sometimes, not usually (${base})`);
  assert.ok(at({ depth: 4 }) > base && at({ depth: 15 }) < base);
  assert.equal(at({ depth: REBOUND_BALANCE.clearBehindMaxDepth }), 0);
  assert.equal(at({ depth: 40 }), 0);
  assert.equal(at({ depth: 2 }), at({ depth: REBOUND_BALANCE.clearBehindFullDepth }));
  assert.ok(at({ error: 0.9 }) > base && at({ error: 0.1 }) < base);
  assert.ok(at({ kind: "foot" }) < base, "a kick is easier to direct than a header");
  assert.ok(at({ kind: "punch" }) < at({ kind: "foot" }));
  // The worst case is still a minority of clearances.
  assert.ok(at({ depth: 0, error: 0.95 }) < 0.5);
  // A ball put into touch on purpose keeps the old rule.
  assert.equal(at({ kind: "sideline", depth: 18 }), 0);
});

test("BL6: headers away from the edge of the six-yard box sometimes concede a corner", () => {
  const random = seededRandom(20261216);
  let behind = 0;
  const draws = 4000;
  for (let index = 0; index < draws; index += 1) {
    const result = resolveClearanceTarget({
      from: { x: 46, y: 88 },
      ownGoalY: 96,
      kind: "header",
      quality: 0.7,
      pressure: 0.6,
      random,
    });
    if (result.result === "C13") {
      behind += 1;
      assert.ok(result.target.y >= 95.8, "behind his own goal line");
      assert.ok(Math.abs(result.target.x - 50) >= 11, "never an own goal");
    }
  }
  const share = behind / draws;
  assert.ok(share > 0.12 && share < 0.3, `share ${share}`);
});

test("BL6: a pass a defender gets a foot to deep in his own third often goes behind, in midfield never", () => {
  assert.equal(getDeflectionBehindChance(40), 0);
  assert.equal(getDeflectionBehindChance(REBOUND_BALANCE.deflectionBehindMaxDepth), 0);
  assert.equal(getDeflectionBehindChance(3), REBOUND_BALANCE.deflectionBehindShare);
  assert.ok(getDeflectionBehindChance(12) > getDeflectionBehindChance(18));
  assert.ok(REBOUND_BALANCE.deflectionBehindShare < 0.6, "most blocked crosses stay in play");

  const behindShare = (contact, ownGoalY) => {
    const random = seededRandom(7);
    let behind = 0;
    const draws = 3000;
    for (let index = 0; index < draws; index += 1) {
      const result = resolveDeflectedPass({
        from: { x: contact.x + 6, y: contact.y + 2 },
        contact,
        atPasser: false,
        random,
        ownGoalY,
      });
      assert.equal(result.outcome, "P4");
      const isBehind = ownGoalY === 4 ? result.target.y <= 4.2 : result.target.y >= 95.8;
      if (isBehind) {
        behind += 1;
        assert.ok(Math.abs(result.target.x - 50) >= 11, "wide of the posts");
      }
    }
    return behind / draws;
  };
  // A cross blocked near the byline (away defends y = 4; home defends y = 96).
  assert.ok(behindShare({ x: 22, y: 9 }, 4) > 0.3);
  assert.ok(behindShare({ x: 78, y: 91 }, 96) > 0.3);
  // The same touch in midfield stays in play.
  assert.equal(behindShare({ x: 22, y: 50 }, 4), 0);
});

test("BL6: without a goal line given a deflection is drawn exactly as before", () => {
  const draw = (extra) => {
    const random = seededRandom(99);
    return Array.from({ length: 50 }, () =>
      resolveDeflectedPass({
        from: { x: 30, y: 60 },
        contact: { x: 34, y: 52 },
        atPasser: false,
        random,
        ...extra,
      }),
    );
  };
  // Midfield: the goal line changes nothing, not even the random draws.
  assert.deepEqual(draw({ ownGoalY: 4 }), draw({}));
});
