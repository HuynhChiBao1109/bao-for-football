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
  estimateSkillShotGoalChance,
  getArcCrossSpreadShare,
  getEagleEyePlayChance,
  getSkillShotRangeShare,
  isSkillShotWorthIt,
  SKILL_SHOT_USE,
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
const {
  collectAttackingSituation,
  generateAttackingOptions,
  scoreAttackingOptions,
} = require("../src/modules/match/match-attacking-ai.util.ts");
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

// --- logic.md 8.2 SK9–SK12: strategic use of the skills (issue.md item 2) -----------

const THUNDER = EPlayerSkill.SHOOT_THUNDER;
const KAISER = EPlayerSkill.KAISER_SHOT;
const CRESCENT = EPlayerSkill.CRESCENT_SHOT;

test("SK9: a skill shot is worth it on a good chance, never on a hopeful long shot", () => {
  for (const skill of [THUNDER, KAISER, CRESCENT]) {
    const close = { skill, expectedGoal: 0.18, distanceToGoal: 14, coverage: 0 };
    const far = { skill, expectedGoal: 0.02, distanceToGoal: 33, coverage: 0 };
    assert.ok(isSkillShotWorthIt(close), `close ${skill}`);
    assert.equal(isSkillShotWorthIt(far), false, `far ${skill}`);
    // Closer, clearer, better-rated shots are better chances.
    assert.ok(
      estimateSkillShotGoalChance({ ...close, distanceToGoal: 30 }) <
        estimateSkillShotGoalChance({ ...close, distanceToGoal: 18 }),
    );
    assert.ok(
      estimateSkillShotGoalChance({ ...close, coverage: 0.6 }) < estimateSkillShotGoalChance(close),
    );
    assert.ok(
      estimateSkillShotGoalChance({ ...close, expectedGoal: 0.05 }) < estimateSkillShotGoalChance(close),
    );
  }
  // Thunder is the strongest from the same spot; the curler goes through bodies worst.
  const spot = { expectedGoal: 0.08, distanceToGoal: 22, coverage: 0.3 };
  assert.ok(
    estimateSkillShotGoalChance({ ...spot, skill: THUNDER }) >
      estimateSkillShotGoalChance({ ...spot, skill: CRESCENT }),
  );
  assert.ok(SKILL_SHOT_USE.minGoalChance >= 0.2 && SKILL_SHOT_USE.minGoalChance <= 0.3);
});

test("SK8 / SK9: Crescent keeps its full bonus to the edge of the box, the others fade from 20 m", () => {
  assert.equal(getSkillShotRangeShare(27, CRESCENT), 1);
  assert.ok(getSkillShotRangeShare(27, THUNDER) < 1);
  assert.equal(getSkillShotRangeShare(18, THUNDER), 1);
  assert.equal(getSkillShotRangeShare(60, THUNDER), SKILL_SHOT_USE.minRangeShare);
});

test("SK9: the estimate the AI and the engine share stays in step with the engine's SK8 balance", () => {
  const {
    SHOT_CONVERSION_BALANCE,
    SHOT_SKILL_BALANCE,
  } = require("../src/modules/match/match-simulation.util.ts");
  const share = SHOT_CONVERSION_BALANCE.skillBonusShare;
  const close = (a, b) => Math.abs(a - b) < 1e-9;
  // The engine's common bonus is at its cap for every real shooter: 0.24 / 0.22.
  assert.ok(close(SKILL_SHOT_USE.bonus[THUNDER], share * 0.24 + SHOT_SKILL_BALANCE.thunderGoalBonus));
  assert.ok(close(SKILL_SHOT_USE.bonus[KAISER], share * 0.22 + SHOT_SKILL_BALANCE.kaiserGoalBonus));
  assert.ok(close(SKILL_SHOT_USE.bonus[CRESCENT], CRESCENT_SHOT_BALANCE.goalBonus));
  assert.equal(SKILL_SHOT_USE.blockShare[THUNDER], SHOT_SKILL_BALANCE.thunderBlockShare);
  assert.equal(SKILL_SHOT_USE.blockShare[KAISER], SHOT_SKILL_BALANCE.kaiserBlockShare);
  assert.equal(SKILL_SHOT_USE.blockPerCoverage, SHOT_CONVERSION_BALANCE.blockPerCoverage);
  assert.equal(SKILL_SHOT_USE.maxBlockChance, SHOT_CONVERSION_BALANCE.maxBlockChance);
  assert.equal(SKILL_SHOT_USE.rangeFullMeters, SHOT_SKILL_BALANCE.maxMeters + 4);
  assert.equal(SKILL_SHOT_USE.rangeFadeMeters, SHOT_SKILL_BALANCE.bonusRangeMeters);
  assert.equal(SKILL_SHOT_USE.minRangeShare, SHOT_SKILL_BALANCE.minBonusRangeShare);
});

function aiPlayer(id, role, x, y, overrides = {}) {
  return {
    id,
    teamId: overrides.teamId ?? 1,
    role,
    position: { x, y },
    velocity: { x: 0, y: 0 },
    preferredFoot: "right",
    stamina: 0.9,
    stats: {
      lowPass: 78, loftedPass: 76, vision: 80, finish: 80, heading: 72, jumping: 72,
      kickingPower: 78, balance: 76, dribbling: 77, acceleration: 78, speed: 78, stamina: 80,
    },
    ...(overrides.personality ? { personality: overrides.personality } : {}),
  };
}

function aiSituation({ carrier, teammates = [], opponents, isSkillAssist = false }) {
  return collectAttackingSituation({
    carrier,
    teammates: [carrier, ...teammates],
    opponents: opponents ?? [
      aiPlayer(20, "CB", 30, 30, { teamId: 2 }),
      aiPlayer(21, "CB", 70, 30, { teamId: 2 }),
      aiPlayer(22, "GK", 50, 5, { teamId: 2 }),
    ],
    ball: carrier.position,
    side: "home",
    tick: 40,
    possessionTicks: 5,
    latestEvent: null,
    lastPassStyle: null,
    tactics: { risk: 0.5, tempo: 0.6, directness: 0.6, compactness: 0.5, shootingPriority: 0.5 },
    activeCombination: null,
    actionMemory: null,
    isSkillAssist,
  });
}

const scoreOf = (context, predicate) =>
  scoreAttackingOptions(context, generateAttackingOptions(context)).find(predicate)?.baseScore ?? null;

test("SK6 / SK9: the charged-shot bonus goes only to a shot worth the skill", () => {
  const charged = { shotSkillReady: true, readyShotSkill: THUNDER };
  const shot = (option) => option.kind === "shoot";
  // ~15 m, central and open: worth the Thunder.
  const near = scoreOf(aiSituation({ carrier: aiPlayer(9, "ST", 50, 18, { personality: charged }) }), shot);
  const nearPlain = scoreOf(aiSituation({ carrier: aiPlayer(9, "ST", 50, 18, { personality: {} }) }), shot);
  assert.ok(near != null && nearPlain != null);
  // The bonus, and S1 no longer trades the shot for "carry on, then shoot".
  assert.ok(near - nearPlain >= SKILL_CHARGE_RULES.readyShotBonus - 1e-6, `${near} vs ${nearPlain}`);
  // ~33 m: the bar is kept, the shot gets nothing extra (if it is on at all).
  const far = scoreOf(aiSituation({ carrier: aiPlayer(9, "ST", 50, 35, { personality: charged }) }), shot);
  const farPlain = scoreOf(aiSituation({ carrier: aiPlayer(9, "ST", 50, 35, { personality: {} }) }), shot);
  assert.equal(far, farPlain);
});

test("SK10: a charged dribble skill gets its bonus only on a 1v1 with space", () => {
  const charged = { dribbleSkillReady: true };
  const dribble = (option) => option.kind === "dribble";
  const keeper = aiPlayer(22, "GK", 50, 5, { teamId: 2 });
  const marker = aiPlayer(20, "CB", 50, 40, { teamId: 2 });
  const carrierAt = (personality) => aiPlayer(9, "ST", 50, 45, { personality });
  const open = aiSituation({ carrier: carrierAt(charged), opponents: [marker, keeper] });
  const target = generateAttackingOptions(open).find(dribble).target;
  const cover = aiPlayer(21, "CB", target.x, target.y, { teamId: 2 });
  const gain = (opponents) =>
    scoreOf(aiSituation({ carrier: carrierAt(charged), opponents }), dribble) -
    scoreOf(aiSituation({ carrier: carrierAt({}), opponents }), dribble);
  assert.ok(Math.abs(gain([marker, keeper]) - SKILL_CHARGE_RULES.readyDribbleBonus) < 1e-6);
  // A second defender waiting where he would go: no push to use the skill.
  assert.equal(gain([marker, cover, keeper]), 0);
});

test("SK11: a pass that puts a charged shooter into his skill spot is preferred", () => {
  const passer = aiPlayer(5, "CM", 50, 50, { personality: {} });
  const toStriker = (option) => option.kind === "pass" && option.receiverId === 9;
  const striker = (personality) => aiPlayer(9, "ST", 50, 20, { personality });
  // A deep back line, so that the striker is onside.
  const opponents = [
    aiPlayer(20, "CB", 35, 14, { teamId: 2 }),
    aiPlayer(21, "CB", 65, 14, { teamId: 2 }),
    aiPlayer(22, "GK", 50, 5, { teamId: 2 }),
  ];
  const charged = scoreOf(
    aiSituation({
      carrier: passer,
      teammates: [striker({ shotSkillReady: true, readyShotSkill: THUNDER })],
      opponents,
    }),
    toStriker,
  );
  const plain = scoreOf(aiSituation({ carrier: passer, teammates: [striker({})], opponents }), toStriker);
  assert.ok(charged != null && plain != null);
  assert.ok(charged > plain, `${charged} vs ${plain}`);
  assert.ok(charged - plain <= SKILL_CHARGE_RULES.readyFeedBonus + 1e-6);
});

test("SK12: with the skill charged he carries the ball toward a spot where it is worth it", () => {
  const carry = (option) => option.kind === "carry_ball";
  const charged = scoreOf(
    aiSituation({ carrier: aiPlayer(9, "ST", 50, 26, { personality: { shotSkillReady: true, readyShotSkill: THUNDER } }) }),
    carry,
  );
  const plain = scoreOf(aiSituation({ carrier: aiPlayer(9, "ST", 50, 26, { personality: {} }) }), carry);
  assert.ok(charged != null && plain != null);
  assert.ok(charged > plain && charged - plain <= SKILL_CHARGE_RULES.readyCarryToShotBonus + 1e-6);
});

test("EE3+: an Eagle Eye ball is struck first time even when defenders have closed the lane", () => {
  const carrier = aiPlayer(9, "ST", 50, 20, { personality: {} });
  const wall = [
    aiPlayer(20, "CB", 47, 16, { teamId: 2 }),
    aiPlayer(21, "CB", 50, 15, { teamId: 2 }),
    aiPlayer(23, "CB", 53, 16, { teamId: 2 }),
    aiPlayer(22, "GK", 50, 5, { teamId: 2 }),
  ];
  const hasShot = (isSkillAssist) =>
    generateAttackingOptions(aiSituation({ carrier, opponents: wall, isSkillAssist })).some(
      (option) => option.kind === "shoot",
    );
  assert.equal(hasShot(false), false);
  assert.equal(hasShot(true), true);
});
