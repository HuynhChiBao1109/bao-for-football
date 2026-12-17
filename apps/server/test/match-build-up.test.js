const path = require("node:path");
process.env.NODE_PATH = path.resolve(__dirname, "..");
require("node:module").Module._initPaths();
require("ts-node/register");

const test = require("node:test");
const assert = require("node:assert/strict");
const {
  assignMidfieldDuties,
  findSupportPocket,
  getLaneClearance,
  getMidfieldBasePoint,
  getMidfieldDutyTarget,
  getPossessionZone,
} = require("../src/modules/match/match-midfield.util.ts");
const {
  evaluateBoxCrowd,
  evaluateBuildUpPass,
  evaluateClearance,
  getCrowdedShotPenalty,
  getRecycleBonus,
} = require("../src/modules/match/match-build-up.util.ts");
const {
  evaluateAttackingStructure,
  getRestDefenseLineY,
} = require("../src/modules/match/match-attacking-structure.util.ts");
const {
  collectAttackingSituation,
  createAttackingIntentions,
  runAttackingUtilityAi,
} = require("../src/modules/match/match-attacking-ai.util.ts");

const player = (id, role, x, y, overrides = {}) => ({
  id,
  teamId: id >= 20 ? 2 : 1,
  role,
  position: { x, y },
  formationAnchor: overrides.formationAnchor ?? { x, y },
  velocity: overrides.velocity ?? { x: 0, y: 0 },
  facing: { x: 0, y: -1 },
  preferredFoot: "right",
  stamina: 0.9,
  stats: {
    lowPass: 80,
    loftedPass: 78,
    vision: 80,
    finish: 78,
    balance: 78,
    dribbling: 76,
    acceleration: 78,
    speed: 79,
    stamina: 82,
    longShots: 70,
    shotPower: 76,
    technique: 78,
    composure: 80,
    ...overrides.stats,
  },
});

const threeMidfielders = () => [
  player(5, "LCM", 35, 58),
  player(6, "CM", 50, 64),
  player(7, "RCM", 65, 56),
];

const basePass = (overrides = {}) => ({
  zone: "launch",
  carrierRole: "CB",
  receiverRole: "ST",
  receiverDuty: null,
  isLofted: true,
  isSwitch: false,
  passMeters: 42,
  forwardMeters: 40,
  completion: 0.6,
  receiverGap: 6,
  targetOwnDepth: 60,
  targetOffCentre: 8,
  closePressure: 0.1,
  directness: 0.45,
  prefersPossession: false,
  hasTimedRun: false,
  bestShortCompletion: 0.85,
  bestMidfieldCompletion: 0.8,
  ...overrides,
});

test("26.2: possession zones follow the distance from the own goal line", () => {
  assert.equal(getPossessionZone("home", 90), "launch");
  assert.equal(getPossessionZone("home", 50), "progress");
  assert.equal(getPossessionZone("home", 20), "finish");
  assert.equal(getPossessionZone("away", 10), "launch");
  assert.equal(getPossessionZone("away", 80), "finish");
});

test("N6/N8/N10: three plain CMs still share the three midfield duties", () => {
  const duties = assignMidfieldDuties({
    side: "home",
    ball: { x: 25, y: 60 },
    carrierId: 99,
    players: [...threeMidfielders(), player(9, "ST", 50, 30), player(3, "CB", 40, 80)],
  });
  assert.equal(duties.get(6), "anchor");
  assert.equal(duties.get(5), "connector");
  assert.equal(duties.get(7), "advanced");
  assert.equal(duties.size, 3);
});

test("N6: the anchor never stands ahead of the ball in Z2 and Z3", () => {
  for (const side of ["home", "away"]) {
    const direction = side === "home" ? -1 : 1;
    for (const depth of [36, 45, 58, 66, 78, 88]) {
      for (const x of [10, 35, 50, 80]) {
        const ball = { x, y: side === "home" ? 96 - depth : 4 + depth };
        const base = getMidfieldBasePoint({
          duty: "anchor",
          side,
          ball,
          carrierRole: "ST",
          player: player(6, "CM", 50, 60),
        });
        assert.ok((base.y - ball.y) * direction <= -7, `${side} depth ${depth}`);
      }
    }
  }
});

test("N8: with a forward on the ball the connector offers the lay-off within 17 m", () => {
  const ball = { x: 58, y: 42 };
  const target = getMidfieldDutyTarget({
    duty: "connector",
    side: "home",
    ball,
    carrierRole: "ST",
    player: player(5, "CM", 45, 60),
    opponents: [{ x: 60, y: 38 }],
  });
  const meters = Math.hypot((target.x - ball.x) * 0.68, (target.y - ball.y) * 1.05);
  assert.ok(meters <= 17, `${meters}`);
  assert.ok(target.y > ball.y, "behind the ball");
});

test("26.3: the pocket search leaves a blocked lane", () => {
  const from = { x: 50, y: 70 };
  const base = { x: 50, y: 56 };
  const opponents = [{ x: 50, y: 62 }];
  const pocket = findSupportPocket({ base, from, opponents });
  assert.ok(
    getLaneClearance(from, pocket, opponents) > getLaneClearance(from, base, opponents) + 1,
  );
  assert.deepEqual(findSupportPocket({ base, from, opponents: [] }), base);
});

test("U8: a long ball loses more the safer the short option is", () => {
  const safe = evaluateBuildUpPass(basePass());
  const unsafe = evaluateBuildUpPass(basePass({ bestShortCompletion: 0.5 }));
  assert.ok(safe.adjustment < unsafe.adjustment);
  assert.ok(safe.adjustment <= -20);
  assert.ok(safe.codes.includes("U8"));
});

test("L1–L3: timed run, no short option under pressure and direct tactics keep it open", () => {
  assert.equal(evaluateBuildUpPass(basePass({ hasTimedRun: true })).adjustment, 0);
  const pressed = evaluateBuildUpPass(
    basePass({ bestShortCompletion: 0.4, closePressure: 0.7 }),
  );
  assert.ok(pressed.adjustment > -6);
  const direct = evaluateBuildUpPass(basePass({ directness: 0.95 }));
  assert.ok(direct.adjustment > evaluateBuildUpPass(basePass()).adjustment / 2);
});

test("U1: no pass of a few metres to a marked man in front of the own goal", () => {
  const short = { isLofted: false, passMeters: 4, forwardMeters: 1, targetOwnDepth: 10 };
  const marked = evaluateBuildUpPass(
    basePass({ ...short, receiverRole: "CB", receiverGap: 2, targetOffCentre: 5 }),
  );
  const free = evaluateBuildUpPass(
    basePass({
      isLofted: false,
      passMeters: 15,
      forwardMeters: 6,
      receiverRole: "FB",
      receiverGap: 12,
      targetOwnDepth: 20,
      targetOffCentre: 40,
      completion: 0.9,
    }),
  );
  assert.ok(marked.adjustment <= -15);
  assert.ok(free.adjustment > 0);
});

test("V1/V2: a forward does not play the ball back over the midfield", () => {
  const back = basePass({
    zone: "progress",
    carrierRole: "ST",
    receiverRole: "CB",
    isLofted: false,
    passMeters: 32,
    forwardMeters: -30,
    completion: 0.95,
  });
  const overMidfield = evaluateBuildUpPass(back);
  const layOff = evaluateBuildUpPass({
    ...back,
    receiverRole: "CM",
    receiverDuty: "connector",
    passMeters: 11,
    forwardMeters: -8,
    closePressure: 0.6,
  });
  assert.ok(overMidfield.adjustment <= -30);
  assert.deepEqual(overMidfield.codes, ["V1", "V2"]);
  assert.ok(layOff.adjustment > 0);
  assert.ok(layOff.codes.includes("H1"));
  // V4: closed down with nothing else on, the pass back is allowed.
  const trapped = evaluateBuildUpPass({
    ...back,
    closePressure: 0.8,
    bestShortCompletion: 0.3,
    bestMidfieldCompletion: 0.2,
  });
  assert.ok(trapped.adjustment > overMidfield.adjustment / 2);
});

test("K1/K5/K6: long shots into a packed box are dropped, free and close ones are not", () => {
  const goal = { x: 50, y: 4 };
  const shooter = { x: 50, y: 24 };
  const packed = [
    { x: 49, y: 17 },
    { x: 51, y: 12 },
    { x: 42, y: 12 },
    { x: 58, y: 13 },
    { x: 62, y: 10 },
    { x: 37, y: 11 },
  ];
  const crowd = evaluateBoxCrowd({ shooter, goal, opponents: packed });
  assert.ok(crowd.isCrowded);
  assert.equal(crowd.boxPlayers, 6);
  assert.ok(crowd.laneBlockers >= 2);
  assert.ok(getCrowdedShotPenalty({ crowd, shotMeters: 21, expectedGoal: 0.03 }) >= 25);
  assert.equal(getCrowdedShotPenalty({ crowd, shotMeters: 11, expectedGoal: 0.1 }), 0);

  const open = evaluateBoxCrowd({ shooter, goal, opponents: packed.slice(2) });
  assert.equal(open.isCrowded, false);
  assert.equal(getCrowdedShotPenalty({ crowd: open, shotMeters: 21, expectedGoal: 0.05 }), 0);
});

test("K1/K2: a packed box makes the free man at the rim and on the far side worth more", () => {
  const crowd = { boxPlayers: 6, laneBlockers: 2, isCrowded: true };
  const rim = getRecycleBonus({
    crowd,
    carrierGoalMeters: 20,
    receiverGap: 8,
    targetGoalMeters: 24,
    lateralUnits: 8,
    completion: 0.85,
  });
  const marked = getRecycleBonus({
    crowd,
    carrierGoalMeters: 20,
    receiverGap: 2,
    targetGoalMeters: 24,
    lateralUnits: 8,
    completion: 0.85,
  });
  assert.ok(rim > 8);
  assert.equal(marked, 0);
  assert.equal(
    getRecycleBonus({
      crowd: { ...crowd, isCrowded: false },
      carrierGoalMeters: 20,
      receiverGap: 8,
      targetGoalMeters: 24,
      lateralUnits: 40,
      completion: 0.85,
    }),
    0,
  );
});

const clearanceInput = (overrides = {}) => ({
  ownDepth: 12,
  offCentre: 10,
  closePressure: 0.7,
  bestOutlet: 0.4,
  isFirstTouchAfterScramble: false,
  isKeeper: false,
  prefersPossession: false,
  minute: 40,
  lead: 0,
  ...overrides,
});

test("C1/C5: the ball is cleared near the own goal only when pressed without a safe pass", () => {
  assert.equal(evaluateClearance(clearanceInput()).code, "C1");
  assert.equal(evaluateClearance(clearanceInput({ isKeeper: true })).code, "C5");
  assert.equal(evaluateClearance(clearanceInput({ bestOutlet: 0.8 })), null);
  assert.equal(evaluateClearance(clearanceInput({ closePressure: 0.1 })), null);
  assert.equal(evaluateClearance(clearanceInput({ ownDepth: 45 })), null);
});

test("C2/C3/C6: one-touch after a scramble, out of play on the touchline, protecting a lead", () => {
  const scramble = clearanceInput({
    isFirstTouchAfterScramble: true,
    closePressure: 0.3,
    bestOutlet: 0.65,
  });
  assert.equal(evaluateClearance(scramble).code, "C2");
  assert.equal(evaluateClearance({ ...scramble, isFirstTouchAfterScramble: false }), null);
  const trapped = clearanceInput({ ownDepth: 34, offCentre: 43, closePressure: 0.8, bestOutlet: 0.3 });
  assert.deepEqual(evaluateClearance(trapped), { code: "C3", kind: "sideline" });
  const late = clearanceInput({ ownDepth: 30, closePressure: 0.5, bestOutlet: 0.6 });
  assert.equal(evaluateClearance(late), null);
  assert.equal(evaluateClearance({ ...late, minute: 86, lead: 1 }).code, "C6");
  assert.equal(evaluateClearance({ ...late, minute: 86, lead: -1 }), null);
});

const fullTeam = () => [
  player(1, "GK", 50, 92),
  player(2, "LB", 12, 74),
  player(3, "CB", 38, 80),
  player(4, "CB", 62, 80),
  player(5, "RB", 88, 74),
  player(6, "CM", 50, 64),
  player(7, "CM", 36, 55),
  player(8, "CM", 64, 52),
  player(9, "LW", 10, 38),
  player(10, "RW", 90, 38),
  player(11, "ST", 50, 27),
];

const structureFor = (ball, carrierId, carrierRole, opponents = []) =>
  evaluateAttackingStructure({
    side: "home",
    ball,
    carrierId,
    carrierRole,
    players: fullTeam(),
    pressure: 0.3,
    compactness: 0.5,
    directness: 0.45,
    isTransition: false,
    opponents,
  });

test("26.4: in the first phase full backs stay level with the ball and the midfield staggers", () => {
  const ball = { x: 40, y: 84 };
  const structure = structureFor(ball, 3, "CB");
  const of = (id) => structure.assignments.find((item) => item.playerId === id);
  for (const id of [2, 5]) {
    const ahead = ball.y - of(id).target.y;
    assert.ok(ahead >= -2 && ahead <= 14, `full back ${id} ${ahead}`);
    assert.ok(Math.abs(of(id).target.x - 50) >= 30);
  }
  const depths = [6, 7, 8].map((id) => ball.y - of(id).target.y).sort((a, b) => a - b);
  assert.ok(depths[0] > 4 && depths[2] - depths[0] >= 6, depths.join());
});

test("X5: the rest defence puts a centre back goal-side of the striker, one covers deeper", () => {
  const ball = { x: 40, y: 40 };
  const striker = { id: 29, role: "ST", position: { x: 66, y: 66 } };
  const structure = structureFor(ball, 7, "CM", [striker]);
  const marker = structure.assignments.find((item) => item.playerId === 4);
  const cover = structure.assignments.find((item) => item.playerId === 3);
  assert.ok(Math.abs(marker.target.x - striker.position.x) <= 4);
  assert.ok(cover.lineOffset > 0);
  const line = getRestDefenseLineY({ ball, isTransition: false, defensiveLine: undefined }, 80, -1);
  assert.ok(marker.target.y >= line - 0.01, "never in front of the line");
  // X9: a striker far beyond the line is offside and ignored in depth.
  const offside = structureFor(ball, 7, "CM", [
    { ...striker, position: { x: 66, y: 88 } },
  ]).assignments.find((item) => item.playerId === 4);
  assert.equal(offside.lineOffset, 0);
});

const situation = (overrides = {}) => {
  const teammates = overrides.teammates ?? fullTeam();
  const carrier = teammates.find((item) => item.id === overrides.carrierId);
  return collectAttackingSituation({
    carrier,
    teammates,
    opponents: overrides.opponents ?? [player(20, "GK", 50, 4), player(21, "CB", 42, 22)],
    ball: carrier.position,
    side: "home",
    tick: 30,
    possessionTicks: 14,
    latestEvent: null,
    lastPassStyle: null,
    tactics: { risk: 0.45, tempo: 0.55, directness: 0.45, compactness: 0.5, shootingPriority: 0.45 },
    activeCombination: null,
    actionMemory: null,
    previousPasserId: overrides.previousPasserId ?? null,
  });
};

test("N23: anchor and connector keep supporting, only another player runs beyond", () => {
  const context = situation({ carrierId: 11 });
  const selected = { kind: "hold", target: context.ball, reasons: [] };
  const intents = createAttackingIntentions(context, selected);
  const support = intents.filter((item) => ["anchor", "connector"].includes(item.midfieldDuty));
  assert.equal(support.length, 2);
  support.forEach((intent) => {
    assert.notEqual(intent.runType, "THIRD_MAN_RUN");
    assert.ok(intent.target.y >= context.ball.y - 2, "stays behind or level with the striker");
  });
});

test("U8 end to end: a free centre back builds up instead of hitting the striker", () => {
  const context = situation({
    carrierId: 3,
    opponents: [
      player(20, "GK", 50, 4),
      player(21, "CB", 44, 30),
      player(22, "CB", 56, 30),
      player(23, "ST", 50, 66),
    ],
  });
  for (const noise of [0.1, 0.5, 0.9]) {
    const { selected } = runAttackingUtilityAi({ ...context }, () => noise);
    if (selected.kind !== "pass") continue;
    assert.notEqual(selected.receiverId, 11, "not straight to the striker");
    assert.ok(Math.hypot(selected.target.x - 38, selected.target.y - 80) <= 45);
  }
});
