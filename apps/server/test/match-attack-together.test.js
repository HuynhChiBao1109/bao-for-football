const path = require("node:path");
process.env.NODE_PATH = path.resolve(__dirname, "..");
require("node:module").Module._initPaths();
require("ts-node/register");

// logic.md 25.58 (AF1–AF11): keeping the ball, one-touch passes, the byline and
// the cut-back, sharing out the box, the midfielder on the flank, long shots.
const test = require("node:test");
const assert = require("node:assert/strict");
const load = (name) => require(`../src/modules/match/${name}.ts`);
const {
  getBlockedCarryPenalty,
  getKeepBallReadChance,
  getRiskyPassPenalty,
  getSafeForwardBonus,
  getShieldBonus,
} = load("match-ball-keeping.util");
const {
  getOneTouchChanceBonus,
  getOneTouchGoalShare,
  getOneTouchMateShare,
  getOneTouchSkill,
  hasOpenRun,
} = load("match-one-touch.util");
const { getFirstTouchPlayChance } = load("match-loose-ball.util");
const { getBylineChance, getBylineLane, getCutBackBonus } = load("match-byline.util");
const { countCrossTargets, getCrossFillPoints, isCrossComing, shareBoxPlaces } = load(
  "match-box-split.util",
);
const { getBoxPassBonus } = load("match-box-entry.util");
const { getCrowdedLongShotShare, getHaveAGoChance } = load("match-shot-selection.util");
const { getMidfieldDutyTarget } = load("match-midfield.util");
const { getInvolvedPace } = load("match-projection.util");
const { metersBetween } = load("match-pitch.util");
const {
  collectAttackingSituation,
  generateAttackingOptions,
  scoreAttackingOptions,
  selectAttackingAction,
} = load("match-attacking-ai.util");
const { computeAttackMetrics, buildAttackReport, getBoxPlacesTaken } = load(
  "simulation-lab/sim-attack-metrics",
);
const { createBatchMatchup } = load("simulation-lab/sim-batch");
const { createSimReplay, replayMatch } = load("simulation-lab/sim-runner");

function player(id, role, x, y, overrides = {}) {
  return {
    id,
    teamId: overrides.teamId ?? 1,
    role,
    position: { x, y },
    velocity: overrides.velocity ?? { x: 0, y: 0 },
    preferredFoot: "right",
    stamina: 0.9,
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

/** How often each action is chosen over many ticks. */
function countChoices({ carrier, teammates, opponents, ticks = 400, ...rest }) {
  const counts = {};
  for (let tick = 1; tick <= ticks; tick += 1) {
    const context = collectAttackingSituation({
      carrier,
      teammates: [carrier, ...teammates],
      opponents,
      ball: carrier.position,
      side: "home",
      tick,
      possessionTicks: 12,
      latestEvent: null,
      lastPassStyle: null,
      tactics: {
        risk: 0.5,
        tempo: 0.6,
        directness: 0.5,
        compactness: 0.5,
        shootingPriority: 0.5,
      },
      activeCombination: null,
      actionMemory: null,
      ...rest,
    });
    const scored = scoreAttackingOptions(context, generateAttackingOptions(context));
    let state = tick;
    const random = () => ((state = (state * 16807) % 2147483647) / 2147483647);
    const chosen = selectAttackingAction(scored, random, context);
    const key = chosen.passStyle ?? chosen.kind;
    counts[key] = (counts[key] ?? 0) + 1;
    if (chosen.receiverId != null) {
      counts[`to ${chosen.receiverId}`] = (counts[`to ${chosen.receiverId}`] ?? 0) + 1;
    }
  }
  return counts;
}

test("AF1: seeing that nothing is on is a chance from vision and composure, never certain for a poor reader", () => {
  const chance = (vision, composure, closePressure = 0, justWonBall = false) =>
    getKeepBallReadChance({ vision, composure, closePressure, justWonBall });
  assert.ok(chance(85, 85) > chance(60, 60));
  assert.ok(chance(70, 70, 0.8) < chance(70, 70, 0));
  assert.ok(chance(45, 45, 0.5, true) > chance(45, 45, 0.5));
  assert.ok(chance(40, 40) > 0.2 && chance(40, 40) < 0.8);
});

test("AF1: the risky pass loses points, the safe one, the chance and the final third little or nothing", () => {
  const penalty = (overrides) =>
    getRiskyPassPenalty({
      deliveryChance: 0.55,
      expectedChanceXg: 0,
      isFinalThird: false,
      hasSafeOutlet: true,
      ...overrides,
    });
  assert.ok(penalty({}) > 15);
  assert.equal(penalty({ deliveryChance: 0.9 }), 0);
  assert.ok(penalty({ deliveryChance: 0.75 }) < penalty({}));
  assert.ok(penalty({ expectedChanceXg: 0.1 }) < penalty({}) * 0.6);
  assert.ok(penalty({ isFinalThird: true }) < penalty({}) * 0.3);
  assert.ok(penalty({ hasSafeOutlet: false }) < penalty({}));
});

test("AF1: a safe pass forward to a free man gains, a square or marked one does not", () => {
  const bonus = (progression, receiverGap = 12, deliveryChance = 0.92) =>
    getSafeForwardBonus({ progression, receiverGap, deliveryChance });
  assert.ok(bonus(0.3) > bonus(0.1));
  assert.ok(bonus(0.1) > 0);
  assert.equal(bonus(-0.2), 0);
  assert.equal(bonus(0.3, 2), 0);
  assert.equal(bonus(0.3, 12, 0.6), 0);
});

test("AF1: running into a man costs points only when a safe pass is on", () => {
  assert.ok(getBlockedCarryPenalty({ blockerUnits: 2, hasSafeOutlet: true }) > 4);
  assert.equal(getBlockedCarryPenalty({ blockerUnits: 20, hasSafeOutlet: true }), 0);
  assert.equal(getBlockedCarryPenalty({ blockerUnits: 2, hasSafeOutlet: false }), 0);
});

test("AF2: a strong man shields it more, nobody does with a safe pass on or for long", () => {
  const bonus = (strength, overrides = {}) =>
    getShieldBonus({
      closePressure: 0.5,
      strength,
      hasSafeOutlet: false,
      wasHolding: false,
      ...overrides,
    });
  assert.ok(bonus(88) > bonus(55) && bonus(55) > 0);
  assert.equal(bonus(88, { hasSafeOutlet: true }), 0);
  assert.equal(bonus(88, { closePressure: 0 }), 0);
  assert.ok(bonus(88, { wasHolding: true }) < bonus(88) * 0.5);
});

test("AF3: the man a pass is meant for nearly always sets off to meet it", () => {
  const starts = (isIntendedReceiver) => {
    let count = 0;
    for (let seed = 1; seed <= 500; seed += 1) {
      let state = seed * 7919;
      const random = () => ((state = (state * 16807) % 2147483647) / 2147483647);
      random();
      const result = getInvolvedPace({
        onAttack: true,
        aiState: isIntendedReceiver ? "RECEIVE_PASS" : "THIRD_MAN_RUN",
        ballMeters: 15,
        isIntendedReceiver,
        isPress: false,
        runType: isIntendedReceiver ? "RECEIVE" : "THIRD_MAN_RUN",
        sprintingBack: false,
        stamina: 70,
        workRate: 1,
        running: false,
        targetMeters: 12,
        jogReachMeters: 3,
        random,
      });
      if (result.pace === "fast") count += 1;
    }
    return count / 500;
  };
  assert.ok(starts(true) > 0.8 && starts(true) < 1, `${starts(true)}`);
  assert.ok(starts(true) > starts(false) + 0.15, `${starts(true)} ${starts(false)}`);
});

test("AF4: the one-touch pass needs a free man near, and comes more often from good feet", () => {
  const from = { x: 50, y: 50 };
  const share = (mate, opponents = []) => getOneTouchMateShare({ from, mate, opponents });
  assert.equal(share({ x: 50, y: 42 }), 1);
  assert.equal(share({ x: 50, y: 20 }), 0, "too far");
  assert.equal(share({ x: 50, y: 42 }, [{ x: 51, y: 41 }]), 0, "marked");
  assert.ok(share({ x: 50, y: 40 }, [{ x: 50.5, y: 46 }]) < 0.3, "the lane is closed");

  const chance = (skill, hasOpenRun = false) =>
    getOneTouchChanceBonus({ mateShare: 1, skill, hasOpenRun });
  const good = getOneTouchSkill({ lowPass: 88, dribbling: 82, vision: 86 });
  const poor = getOneTouchSkill({ lowPass: 50, dribbling: 50, vision: 50 });
  assert.ok(chance(good) > chance(poor) && chance(poor) > 0);
  assert.ok(chance(good, true) < chance(good) * 0.5, "open ground: he takes it with him");
  const play = (oneTouchBonus) =>
    getFirstTouchPlayChance({
      passStyle: "short",
      isCombination: false,
      isOpponentClose: false,
      goalMeters: 50,
      technique: 0.75,
      oneTouchBonus,
    });
  assert.ok(play(chance(good)) > play(0));
  assert.ok(play(chance(good)) < 0.5, "still mostly controlled first");
  assert.equal(getOneTouchGoalShare(14), 0, "near goal the shot comes first");
  assert.equal(getOneTouchGoalShare(40), 1);
});

test("AF4: open ground is the corridor of DR1", () => {
  assert.equal(hasOpenRun({ x: 50, y: 50 }, [], -1), true);
  assert.equal(hasOpenRun({ x: 50, y: 50 }, [{ x: 51, y: 44 }], -1), false);
  assert.equal(hasOpenRun({ x: 50, y: 50 }, [{ x: 51, y: 56 }], -1), true);
  assert.equal(hasOpenRun({ x: 50, y: 50 }, [{ x: 75, y: 44 }], -1), true);
});

const LONE_CM = { id: 6, role: "CM", position: { x: 50, y: 50 } };
const dutyGap = (duty, ball, carrierRole) =>
  metersBetween(
    getMidfieldDutyTarget({
      duty,
      side: "home",
      ball,
      carrierRole,
      player: LONE_CM,
      opponents: [],
    }),
    ball,
  );

test("AF5: with the winger on the flank the holding midfielder comes across, otherwise he holds", () => {
  for (const y of [42, 26]) {
    const ball = { x: 84, y };
    assert.ok(dutyGap("anchor", ball, "LW") <= 15, `${dutyGap("anchor", ball, "LW")}`);
    assert.ok(dutyGap("anchor", ball, "CB") > dutyGap("anchor", ball, "LW"));
  }
});

test("AF5: the connector waits on the side the ball can go to next", () => {
  const spot = getMidfieldDutyTarget({
    duty: "connector",
    side: "home",
    ball: { x: 40, y: 55 },
    carrierRole: "CB",
    player: LONE_CM,
    opponents: [],
  });
  assert.ok(spot.x < 34, `${spot.x}`);
});

const runner = (x, y, overrides = {}) => ({
  position: { x, y },
  speed: 78,
  acceleration: 78,
  dribbling: 78,
  ...overrides,
});

test("AF6: the way outside is open with the full back inside, shut with him in it", () => {
  const lane = (opponents, carrier = runner(84, 26)) =>
    getBylineLane({ carrier, opponents, direction: -1 });
  const inside = lane([runner(66, 20)]);
  const blocked = lane([runner(89, 22)]);
  assert.ok(inside.openness > 0.6, `${inside.openness}`);
  assert.ok(blocked.openness < inside.openness, `${blocked.openness}`);
  assert.ok(Math.abs(inside.target.x - 50) >= 30 && inside.target.y <= 13);
  assert.equal(lane([], runner(55, 26)).target, null, "not from the middle");
  assert.equal(lane([], runner(84, 60)).target, null, "not from midfield");
});

test("AF6: a quick dribbler goes outside more, one who loves to come inside less", () => {
  const chance = (rating, cutInsideBias = 1) =>
    getBylineChance({
      openness: 1,
      speed: rating,
      dribbling: rating,
      attackAwareness: rating,
      cutInsideBias,
    });
  assert.ok(chance(85) > chance(60));
  assert.ok(chance(75, 1.5) < chance(75));
  assert.ok(chance(99) < 1 && chance(30) > 0);
  assert.equal(
    getBylineChance({ openness: 0, speed: 90, dribbling: 90, attackAwareness: 90 }),
    0,
  );
});

test("AF7: the cut-back is worth the chance at the other end, and a good eye sees it more", () => {
  const bonus = (expectedChanceXg, vision = 75) => getCutBackBonus({ expectedChanceXg, vision });
  assert.ok(bonus(0.04) > bonus(0.01));
  assert.ok(bonus(0.04, 88) > bonus(0.04, 55));
  assert.equal(bonus(0), 0);
});

test("AF7: from the byline the man who arrives behind the line is found often, not every time", () => {
  const counts = countChoices({
    carrier: player(7, "RW", 82, 9),
    teammates: [
      player(9, "ST", 50, 9),
      player(8, "CM", 53, 18, { velocity: { x: 0, y: -1 } }),
    ],
    opponents: [
      player(20, "CB", 53, 8, { teamId: 2 }),
      player(21, "CB", 47, 9, { teamId: 2 }),
      player(23, "LB", 78, 13, { teamId: 2 }),
      player(22, "GK", 50, 5, { teamId: 2 }),
    ],
  });
  assert.ok((counts.cut_back ?? 0) > 200, JSON.stringify(counts));
  assert.ok((counts.cut_back ?? 0) < 400, JSON.stringify(counts));
  assert.ok(counts["to 8"] > (counts["to 9"] ?? 0), JSON.stringify(counts));
});

test("AF8: one man each, the nearest man his role allows", () => {
  const spots = [
    { x: 56, y: 10 },
    { x: 43, y: 11 },
    { x: 50, y: 15 },
    { x: 42, y: 19 },
    { x: 50, y: 8 },
  ];
  const places = shareBoxPlaces({
    spots,
    players: [
      { id: 9, position: { x: 54, y: 20 }, preference: [0, 4, 1, 2, 3] },
      { id: 10, position: { x: 42, y: 20 }, preference: [0, 4, 1, 2, 3] },
      { id: 8, position: { x: 50, y: 24 }, preference: [2, 3, 4, 1, 0] },
      { id: 6, position: { x: 44, y: 30 }, preference: [3, 2, 1, 4, 0] },
    ],
  });
  assert.equal(places.size, 4);
  assert.deepEqual([...places.values()].sort(), [0, 1, 2, 3], "near, far, spot and edge");
  assert.equal(places.get(9), 0);
  assert.equal(places.get(10), 1, "the second striker takes the far post");
  const taken = shareBoxPlaces({
    spots,
    taken: new Set([0]),
    players: [{ id: 9, position: { x: 54, y: 20 }, preference: [0, 4, 1, 2, 3] }],
  });
  assert.notEqual(taken.get(9), 0);
});

test("AF8: the cross waits for the box to fill", () => {
  const men = (players) => countCrossTargets({ players, goalLineY: 4 });
  const at = (x, y, vy = 0) => ({ position: { x, y }, velocity: { x: 0, y: vy } });
  assert.equal(men([at(50, 14), at(50, 45), at(85, 12)]), 1);
  assert.equal(men([at(50, 26)]), 0);
  assert.equal(men([at(50, 26, -7)]), 1, "his run takes him there");
  const points = (count, vision = 80) => getCrossFillPoints({ men: count, vision });
  assert.ok(points(0) < 0 && points(2) === 0 && points(4) > 0);
  assert.ok(points(0, 90) < points(0, 50), "a good eye waits more");
  assert.equal(isCrossComing({ x: 85, y: 20 }, 4), true);
  assert.equal(isCrossComing({ x: 55, y: 20 }, 4), false);
  assert.equal(isCrossComing({ x: 85, y: 60 }, 4), false);
});

test("AF9: from range a man without room has a go less, a free one as before", () => {
  const share = (distanceMeters, roomMeters, longShotQuality = 0.7) =>
    getCrowdedLongShotShare({ distanceMeters, roomMeters, longShotQuality });
  assert.equal(share(12, 1), 0, "near goal it never counts");
  assert.equal(share(25, 12), 0, "free");
  assert.ok(share(25, 2) > share(25, 5) && share(25, 5) > 0);
  assert.ok(share(25, 2, 0.95) < share(25, 2, 0.5));
  const go = (crowdedLongShot) =>
    getHaveAGoChance({
      expectedGoal: 0.04,
      distanceMeters: 24,
      longShotQuality: 0.7,
      finish: 75,
      crowdedLongShot,
    });
  assert.ok(go(share(25, 2)) < go(0));
  assert.ok(go(1) > 0);
});

test("AF10: a man with room in the box is worth looking for", () => {
  const bonus = (receiverGap, deliveryChance) => getBoxPassBonus({ receiverGap, deliveryChance });
  assert.ok(bonus(8, 0.85) > bonus(4, 0.85));
  assert.ok(bonus(8, 0.85) > bonus(8, 0.55));
  assert.equal(bonus(1, 0.9), 0);
  assert.equal(bonus(8, 0.3), 0);
});

test("AF11: near goal a good chance is taken at once more often than a half chance", () => {
  const go = (expectedGoal, finish = 75) =>
    getHaveAGoChance({ expectedGoal, distanceMeters: 11, longShotQuality: 0.6, finish });
  assert.ok(go(0.2) > go(0.1) && go(0.1) > go(0.05));
  assert.ok(go(0.2, 90) > go(0.2, 60));
  assert.ok(go(0.35) < 1);
});

test("attack metrics: the four places of the box are told apart", () => {
  const places = getBoxPlacesTaken(
    [
      { x: 57, y: 10 },
      { x: 42, y: 10 },
      { x: 50, y: 15 },
      { x: 48, y: 22 },
      { x: 50, y: 60 },
    ],
    "home",
    1,
  );
  assert.deepEqual([...places].sort(), ["edge", "farPost", "nearPost", "spot"]);
  assert.equal(getBoxPlacesTaken([{ x: 50, y: 60 }], "home", 1).size, 0);
});

test("attack metrics: a real match gives numbers that fit together", () => {
  const matchup = createBatchMatchup({ matches: 2, seed: 20261216 }, 0);
  const { timeline } = replayMatch(
    createSimReplay({
      home: matchup.home,
      away: matchup.away,
      simulationSeed: matchup.simulationSeed,
    }),
  );
  const before = JSON.stringify(timeline.at(-1));
  const metrics = computeAttackMetrics(timeline);
  assert.equal(JSON.stringify(timeline.at(-1)), before, "reading it changes nothing");
  const report = buildAttackReport([metrics]);
  assert.ok(metrics.possessions > 10);
  assert.equal(
    metrics.possessionDecisions,
    timeline.filter((frame, index) => index > 0 && frame.tactical?.attackingDecision).length,
  );
  assert.ok(metrics.passDecisions + metrics.carryDecisions <= metrics.possessionDecisions);
  assert.ok(metrics.oneTouchPasses <= metrics.passDecisions);
  assert.ok(
    Math.abs(report.decisionsPerPossession - metrics.possessionDecisions / metrics.possessions) <
      1e-3,
  );
  for (const [key, value] of Object.entries(report)) assert.ok(Number.isFinite(value), key);
});
