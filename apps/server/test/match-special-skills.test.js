const path = require("node:path");
process.env.NODE_PATH = path.resolve(__dirname, "..");
require("node:module").Module._initPaths();
require("ts-node/register");

const test = require("node:test");
const assert = require("node:assert/strict");
const {
  EPlayerSkill,
  getPlayerSkillSlug,
} = require("../src/modules/player/enum/player-skill.enum.ts");
const {
  ARC_CROSS_BALANCE,
  CRESCENT_SHOT_BALANCE,
  EAGLE_EYE_PLAY,
  getArcCrossSpreadShare,
  getEagleEyePlayChance,
  getCrescentCurve,
  getIronGripCatchChance,
  getIronGripRescueChance,
  getTankReceiveStealChance,
  isArcCrossSpot,
  SKILL_CHARGE_RULES,
  TANK_RECEIVE_BALANCE,
  isCrescentShotSpot,
  tryActivateSkill,
} = require("../src/modules/match/match-skills.util.ts");
const { sampleLoftedLanding } = require("../src/modules/match/match-lofted-pass.util.ts");
const { resolveAerialDuel } = require("../src/modules/match/match-aerial-duel.util.ts");
const { PlayerAiService } = require("../src/modules/player/player-ai.service.ts");
const specialPlayers = require("../src/database/migrations/special_player.json").players;

/** Deterministic uniform stream for rate tests. */
function seeded(seed) {
  let state = seed >>> 0 || 1;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

const charged = (skill) => [{ skill, charge: 100 }];

// --- enum and data -----------------------------------------------------------

test("8.5: existing skill numbers never change, the new ones are appended", () => {
  assert.equal(EPlayerSkill.SHOOT_THUNDER, 1);
  assert.equal(EPlayerSkill.DRIBBLE_MAGIC, 2);
  assert.equal(EPlayerSkill.TANK_TACKLE, 3);
  assert.equal(EPlayerSkill.LIGHTNING_DRIBBLE, 4);
  assert.equal(EPlayerSkill.KAISER_SHOT, 5);
  assert.equal(EPlayerSkill.EAGLE_EYE, 6);
  assert.equal(EPlayerSkill.IRON_GRIP, 7);
  assert.equal(EPlayerSkill.ARC_CROSS, 8);
  assert.equal(EPlayerSkill.CRESCENT_SHOT, 9);
  assert.equal(getPlayerSkillSlug(EPlayerSkill.IRON_GRIP), "iron-grip");
  assert.equal(getPlayerSkillSlug(EPlayerSkill.ARC_CROSS), "arc-cross");
  assert.equal(getPlayerSkillSlug(EPlayerSkill.CRESCENT_SHOT), "crescent-shot");
});

test("8.5: the four special players exist with their skill, and only Loki / Isagi reach 99 attack awareness", () => {
  const byName = new Map(specialPlayers.map((player) => [player.name, player]));
  const expected = [
    ["Oren Kastell", "GK", EPlayerSkill.IRON_GRIP],
    ["Dario Brask", "CB", EPlayerSkill.TANK_TACKLE],
    ["Tiago Marlen", "RB", EPlayerSkill.ARC_CROSS],
    ["Caio Venturim", "LW", EPlayerSkill.CRESCENT_SHOT],
  ];
  for (const [name, position, skill] of expected) {
    const player = byName.get(name);
    assert.ok(player, name);
    assert.equal(player.positions[0].position, position);
    assert.deepEqual(player.skills, [skill]);
    assert.ok(player.attackAwareness < 99, `${name} attackAwareness ${player.attackAwareness}`);
  }
  const service = new PlayerAiService();
  assert.equal(service.getProfileForPlayer({ name: "Caio Venturim" }).tendencies.cutInsideBias, 1.7);
  assert.ok(service.getProfileForPlayer({ name: "Tiago Marlen" }).tendencies.crossBias > 1);
});

// --- activation gate ----------------------------------------------------------

test("8.5: each new skill fires only in its own situation and role", () => {
  const gate = (skill, role, phase) =>
    tryActivateSkill({ skills: [skill], charges: charged(skill), role, phase });
  assert.equal(gate(EPlayerSkill.IRON_GRIP, "GK", "save"), EPlayerSkill.IRON_GRIP);
  assert.equal(gate(EPlayerSkill.IRON_GRIP, "CB", "save"), null);
  assert.equal(gate(EPlayerSkill.IRON_GRIP, "GK", "shoot"), null);
  assert.equal(gate(EPlayerSkill.ARC_CROSS, "RB", "cross"), EPlayerSkill.ARC_CROSS);
  assert.equal(gate(EPlayerSkill.ARC_CROSS, "CB", "cross"), null);
  assert.equal(gate(EPlayerSkill.CRESCENT_SHOT, "LW", "shoot"), EPlayerSkill.CRESCENT_SHOT);
  assert.equal(gate(EPlayerSkill.CRESCENT_SHOT, "CB", "shoot"), null);
  assert.equal(gate(EPlayerSkill.TANK_TACKLE, "CB", "tackle"), EPlayerSkill.TANK_TACKLE);
  // Not charged: never.
  assert.equal(
    tryActivateSkill({
      skills: [EPlayerSkill.IRON_GRIP],
      charges: [{ skill: EPlayerSkill.IRON_GRIP, charge: 99 }],
      role: "GK",
      phase: "save",
    }),
    null,
  );
});

// --- Iron Grip ----------------------------------------------------------------

test("IG3 / IG5: the rescue chance grows with the keeper, is never certain, and skill shots beat it more", () => {
  const weak = getIronGripRescueChance({ keeperQuality: 65 });
  const good = getIronGripRescueChance({ keeperQuality: 80 });
  const elite = getIronGripRescueChance({ keeperQuality: 95 });
  assert.ok(weak < good && good < elite);
  // IG3 (2026-12-17): 0.08–0.45, lowered once the skill fires ≥ 2× a match.
  assert.ok(weak >= 0.08 && elite <= 0.45);
  assert.ok(
    getIronGripRescueChance({ keeperQuality: 95, shotSkill: EPlayerSkill.SHOOT_THUNDER }) < elite,
  );
  assert.ok(
    getIronGripRescueChance({ keeperQuality: 95, shotSkill: EPlayerSkill.KAISER_SHOT }) < elite,
  );
});

test("IG4: Iron Grip raises the catch chance, more for a better handler, never to certainty", () => {
  for (const base of [0.1, 0.4, 0.7]) {
    const average = getIronGripCatchChance(base, 70);
    const great = getIronGripCatchChance(base, 95);
    assert.ok(average > base && great > average && great < 1);
  }
});

// --- Arc Cross ----------------------------------------------------------------

test("AC2: Arc Cross needs a wide passer and a ball landing in front of goal", () => {
  assert.ok(isArcCrossSpot({ ballX: 85, goalMeters: 40, targetGoalMeters: 12 }));
  assert.ok(!isArcCrossSpot({ ballX: 55, goalMeters: 40, targetGoalMeters: 12 }));
  assert.ok(!isArcCrossSpot({ ballX: 85, goalMeters: 40, targetGoalMeters: ARC_CROSS_BALANCE.maxTargetGoalMeters + 5 }));
  // AC2: an early cross or a diagonal from wide in the attacking half counts too.
  assert.ok(isArcCrossSpot({ ballX: 80, goalMeters: 55, targetGoalMeters: 30 }));
  assert.ok(!isArcCrossSpot({ ballX: 85, goalMeters: ARC_CROSS_BALANCE.maxGoalMeters + 5, targetGoalMeters: 12 }));
});

test("AC3: an Arc Cross lands much closer to its aim, more so for a better passer", () => {
  assert.ok(getArcCrossSpreadShare(95) < getArcCrossSpreadShare(70));
  assert.ok(getArcCrossSpreadShare(95) < 0.4);
  const input = {
    from: { x: 88, y: 30 },
    to: { x: 52, y: 10 },
    passStyle: "cross",
    loftedPass: 90,
    vision: 85,
    pressure: 0.3,
    weakFoot: 0,
    passerSpeed: 0,
  };
  const meanError = (spreadShare) => {
    const random = seeded(4242);
    let total = 0;
    for (let index = 0; index < 600; index += 1) {
      total += sampleLoftedLanding({ ...input, spreadShare }, random).errorMeters;
    }
    return total / 600;
  };
  const normal = meanError(1);
  const skill = meanError(getArcCrossSpreadShare(95));
  assert.ok(skill < normal * 0.45, `skill ${skill.toFixed(2)} m vs normal ${normal.toFixed(2)} m`);
});

test("AC4: the duel bonus makes the attacker win more aerial duels, not all of them", () => {
  const player = (id, x, y, extra = {}) => ({
    id,
    position: { x, y },
    velocity: { x: 0, y: -2 },
    speed: 75,
    acceleration: 75,
    heading: 75,
    jumping: 75,
    balance: 75,
    ...extra,
  });
  const base = {
    from: { x: 88, y: 30 },
    landing: { x: 52, y: 10 },
    passStyle: "cross",
    receiver: player(1, 52, 12, { technique: 75 }),
    defenders: [player(2, 51, 10)],
    attackDirection: -1,
  };
  const rate = (attackBonus) => {
    const random = seeded(777);
    let duels = 0;
    let wins = 0;
    for (let index = 0; index < 1500; index += 1) {
      const duel = resolveAerialDuel({ ...base, attackBonus }, random);
      if (!duel || !duel.receiverInTime) continue;
      duels += 1;
      if (String(duel.outcome).startsWith("attack")) wins += 1;
    }
    return wins / Math.max(1, duels);
  };
  const plain = rate(0);
  const arc = rate(ARC_CROSS_BALANCE.duelBonus);
  assert.ok(arc > plain + 0.05, `arc ${arc.toFixed(2)} vs plain ${plain.toFixed(2)}`);
  assert.ok(arc < 0.95);
});

// --- Crescent Shot ------------------------------------------------------------

test("TV1: the curler is a shot from the inside channel or the flank, not straight in front", () => {
  assert.ok(isCrescentShotSpot({ ballX: 32, goalMeters: 20 }));
  assert.ok(!isCrescentShotSpot({ ballX: 51, goalMeters: 20 }));
  assert.ok(!isCrescentShotSpot({ ballX: 30, goalMeters: CRESCENT_SHOT_BALANCE.maxMeters + 2 }));
});

test("TV4: the ball bulges out beyond the far post and bends back in (a D)", () => {
  // Home attacks toward y = 4; a left winger at x 32 aims for the far post at x 57.
  const from = { x: 32, y: 24 };
  const aim = { x: 57, y: 4 };
  const curve = getCrescentCurve({ from, aim });
  assert.equal(curve.curveSide, 1, "bulges toward the far side");
  assert.ok(
    curve.curveStrength >= CRESCENT_SHOT_BALANCE.minBulge &&
      curve.curveStrength <= CRESCENT_SHOT_BALANCE.maxBulge,
  );
  // Mid-flight the ball is wide of the straight line, beyond the far post side.
  const mid = { x: (from.x + aim.x) / 2 + curve.curveSide * curve.curveStrength, y: (from.y + aim.y) / 2 };
  assert.ok(mid.x > (from.x + aim.x) / 2 + 4);
  // Mirrored for the other wing / direction.
  assert.equal(getCrescentCurve({ from: { x: 68, y: 76 }, aim: { x: 43, y: 96 } }).curveSide, -1);
});

// --- Tank Tackle (TT1 / TT2) ----------------------------------------------------

test("TT2: a tank's step-in wins the ball more often against a weaker receiver, never always", () => {
  const strong = getTankReceiveStealChance({ tackle: 96, receiverControl: 60 });
  const even = getTankReceiveStealChance({ tackle: 75, receiverControl: 75 });
  const weak = getTankReceiveStealChance({ tackle: 55, receiverControl: 92 });
  assert.ok(strong > even && even > weak);
  assert.ok(weak >= TANK_RECEIVE_BALANCE.minSteal && strong <= TANK_RECEIVE_BALANCE.maxSteal);
  // logic.md 8.2 SK1: a full bar is used at once; the outcome stays a chance.
  assert.equal(TANK_RECEIVE_BALANCE.attemptChance, 1);
});

test("TT1: a charged tank goes in more readily and from further", () => {
  const tackle = require("../src/modules/match/match-tackle.util.ts");
  assert.ok(tackle.TANK_TACKLE_GO_IN_BONUS > 0.05);
  assert.ok(tackle.TANK_TACKLE_REACH_UNITS > 0);
});

// --- logic.md 8.2: rage bar -------------------------------------------------------

test("SK2 / SK4: every skill fills by time within ~2 minutes and has a cooldown after use", () => {
  for (const skill of [1, 2, 3, 4, 5, 6, 7, 8, 9]) {
    const perSecond = SKILL_CHARGE_RULES.passivePerSecond[skill];
    assert.ok(perSecond > 0, `skill ${skill}`);
    // From the cooldown floor to full by time alone fits 2+ uses into 300 s.
    assert.ok((100 + SKILL_CHARGE_RULES.cooldownCharge) / perSecond <= 150, `skill ${skill}`);
  }
  assert.ok(SKILL_CHARGE_RULES.cooldownCharge > 0);
});

test("SK6: the AI sees a full bar for every kind of skill", () => {
  for (const key of ["readyShotBonus", "readyDribbleBonus", "readyCrossBonus"]) {
    assert.ok(SKILL_CHARGE_RULES[key] > 0, key);
  }
});

test("EE7: a charged Eagle Eye is usually played at once, more so for better passers and chances", () => {
  const base = { vision: 70, attackAwareness: 70, expectedGoal: 0.1 };
  const chance = getEagleEyePlayChance(base);
  assert.ok(chance >= 0.65 && chance <= 0.8, `base ${chance}`);
  assert.ok(getEagleEyePlayChance({ ...base, vision: 95 }) > chance);
  assert.ok(getEagleEyePlayChance({ ...base, attackAwareness: 95 }) > chance);
  assert.ok(getEagleEyePlayChance({ ...base, expectedGoal: 0.35 }) > chance);
  // Never certain, never unlikely.
  assert.ok(getEagleEyePlayChance({ vision: 99, attackAwareness: 99, expectedGoal: 0.9 }) <= EAGLE_EYE_PLAY.max);
  assert.ok(getEagleEyePlayChance({ vision: 30, attackAwareness: 30, expectedGoal: 0.1 }) >= EAGLE_EYE_PLAY.min);
  assert.ok(EAGLE_EYE_PLAY.max < 1 && EAGLE_EYE_PLAY.min >= 0.5);
});
