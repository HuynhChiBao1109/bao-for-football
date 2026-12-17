const path = require("node:path");
process.env.NODE_PATH = path.resolve(__dirname, "..");
require("node:module").Module._initPaths();
require("ts-node/register");

const test = require("node:test");
const assert = require("node:assert/strict");
const {
  PASS_AND_MOVE_BALANCE,
  createPassAndMoveRandom,
  findPassAndMoveSpot,
  getPassAndMoveChance,
  getStillOnPassLineShare,
} = require("../src/modules/match/match-pass-and-move.util.ts");
const {
  ATTACKING_AI_BALANCE,
  collectAttackingSituation,
  createAttackingIntentions,
  generateAttackingOptions,
  scoreAttackingOptions,
} = require("../src/modules/match/match-attacking-ai.util.ts");

// logic.md 26.10: pass and move. Every rule is a chance or a weighted score,
// so the tests check rates over many seeds and the direction stats push them.

const SAMPLES = 300;
const meters = (a, b) => Math.hypot((a.x - b.x) * 0.68, (a.y - b.y) * 1.05);
const angleAt = (centre, a, b) => {
  const u = { x: (a.x - centre.x) * 0.68, y: (a.y - centre.y) * 1.05 };
  const v = { x: (b.x - centre.x) * 0.68, y: (b.y - centre.y) * 1.05 };
  const cos = (u.x * v.x + u.y * v.y) / (Math.hypot(u.x, u.y) * Math.hypot(v.x, v.y));
  return (Math.acos(Math.max(-1, Math.min(1, cos))) * 180) / Math.PI;
};
const laneGap = (point, from, to) => {
  const f = { x: from.x * 0.68, y: from.y * 1.05 };
  const t = { x: to.x * 0.68, y: to.y * 1.05 };
  const p = { x: point.x * 0.68, y: point.y * 1.05 };
  const dx = t.x - f.x;
  const dy = t.y - f.y;
  const share = Math.max(0, Math.min(1, ((p.x - f.x) * dx + (p.y - f.y) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(p.x - (f.x + dx * share), p.y - (f.y + dy * share));
};
const mean = (values) => values.reduce((sum, value) => sum + value, 0) / Math.max(1, values.length);

const opponents = [
  { position: { x: 50, y: 46 } }, // closes the receiver down from the front
  { position: { x: 38, y: 40 } },
  { position: { x: 62, y: 40 } },
  { position: { x: 44, y: 28 } },
  { position: { x: 56, y: 28 } },
  { position: { x: 50, y: 5 } },
];
const origin = { x: 50, y: 62 };
const receiveSpot = { x: 50, y: 52 };

function spots(overrides = {}) {
  const found = [];
  for (let seed = 1; seed <= SAMPLES; seed += 1) {
    const spot = findPassAndMoveSpot({
      side: "home",
      passerId: 1,
      passerRole: "CM",
      origin,
      receiverId: 2,
      receiveSpot,
      teammates: [{ id: 3, position: { x: 20, y: 50 } }],
      opponents,
      vision: 70,
      acceleration: 70,
      staminaRatio: 1,
      random: createPassAndMoveRandom(seed * 7919),
      ...overrides,
    });
    found.push(spot);
  }
  return found;
}

const quality = (spot, from = origin, at = receiveSpot) =>
  Math.min(1, angleAt(at, from, spot) / 90) +
  Math.min(1, Math.min(...opponents.map((opponent) => laneGap(opponent.position, at, spot))) / 6);

test("PM1: after a short pass nearly every fresh player runs to a new, open angle", () => {
  const found = spots();
  const moved = found.filter(Boolean);
  const rate = moved.length / SAMPLES;
  assert.ok(rate >= 0.85 && rate <= 0.97, `move rate ${rate}`);
  const support = moved.map((spot) => meters(spot, receiveSpot));
  assert.ok(Math.min(...support) >= 9.5 && Math.max(...support) <= 18.5);
  assert.ok(mean(moved.map((spot) => angleAt(receiveSpot, origin, spot))) >= 50, "a new angle on average");
  const blocked = moved.filter((spot) =>
    opponents.some((opponent) => laneGap(opponent.position, receiveSpot, spot) < 1.5),
  ).length;
  assert.ok(blocked / moved.length <= 0.1, `blocked lanes ${blocked}`);
});

test("PM1: fatigue and a long pass make the run less likely; the keeper never makes it", () => {
  const fresh = getPassAndMoveChance({ passerRole: "CM", passMeters: 12, staminaRatio: 1 });
  const tired = getPassAndMoveChance({ passerRole: "CM", passMeters: 12, staminaRatio: 0.2 });
  const long = getPassAndMoveChance({ passerRole: "CM", passMeters: 36, staminaRatio: 1 });
  assert.ok(fresh > tired && fresh > long);
  assert.ok(fresh >= 0.9, "easy: almost everybody does it");
  assert.equal(getPassAndMoveChance({ passerRole: "GK", passMeters: 12, staminaRatio: 1 }), 0);
  const tiredRate = spots({ staminaRatio: 0.2 }).filter(Boolean).length / SAMPLES;
  const freshRate = spots().filter(Boolean).length / SAMPLES;
  assert.ok(tiredRate < freshRate, `${tiredRate} < ${freshRate}`);
});

test("PM1: vision makes the chosen angle better on average", () => {
  const low = spots({ vision: 30 }).filter(Boolean).map((spot) => quality(spot));
  const high = spots({ vision: 95 }).filter(Boolean).map((spot) => quality(spot));
  assert.ok(mean(high) > mean(low), `${mean(high)} > ${mean(low)}`);
});

test("PM2: a centre-back mostly moves across, a midfielder more often goes up", () => {
  const from = { x: 40, y: 82 };
  const at = { x: 46, y: 70 };
  const forwardOf = (role) =>
    spots({ passerRole: role, origin: from, receiveSpot: at, opponents: [{ position: { x: 46, y: 64 } }, { position: { x: 50, y: 5 } }] })
      .filter(Boolean)
      .map((spot) => (from.y - spot.y) * 1.05);
  const centreBack = forwardOf("CB");
  const midfielder = forwardOf("CM");
  assert.ok(mean(centreBack) < mean(midfielder), `${mean(centreBack)} < ${mean(midfielder)}`);
  const farUp = centreBack.filter((metres) => metres > PASS_AND_MOVE_BALANCE.deepRoleForwardMeters + 2);
  assert.ok(farUp.length / centreBack.length <= 0.15, `CB far up ${farUp.length}`);
});

test("PM1: the new spot is very rarely offside", () => {
  const line = [{ position: { x: 40, y: 30 } }, { position: { x: 60, y: 30 } }, { position: { x: 50, y: 5 } }];
  const found = spots({
    passerRole: "ST",
    origin: { x: 50, y: 40 },
    receiveSpot: { x: 50, y: 35 },
    opponents: line,
  }).filter(Boolean);
  const offside = found.filter((spot) => spot.y < 30 - 0.5).length;
  assert.ok(offside / found.length <= 0.05, `offside ${offside}/${found.length}`);
});

test("PM3: the further he has moved from where he passed, the less he is on the old line", () => {
  const at = (metres) => getStillOnPassLineShare({ x: 50, y: 62 - metres / 1.05 }, { x: 50, y: 62 });
  assert.equal(at(0), 1);
  assert.ok(at(2) > at(5) && at(5) > at(7));
  assert.equal(at(PASS_AND_MOVE_BALANCE.movedAwayMeters + 1), 0);
});

function player(id, role, x, y, stats = {}, teamId = 1) {
  return {
    id,
    teamId,
    role,
    position: { x, y },
    velocity: { x: 0, y: 0 },
    preferredFoot: "right",
    stamina: 0.9,
    stats: {
      lowPass: 78,
      loftedPass: 76,
      vision: 50,
      finish: 70,
      balance: 76,
      dribbling: 77,
      acceleration: 78,
      speed: 78,
      stamina: 80,
      ...stats,
    },
  };
}

const calmOpponents = [
  player(20, "CM", 50, 46, {}, 2),
  player(21, "CM", 36, 44, {}, 2),
  player(22, "CM", 64, 44, {}, 2),
  player(23, "CB", 44, 26, {}, 2),
  player(24, "CB", 56, 26, {}, 2),
  player(25, "GK", 50, 5, {}, 2),
];

function contextFor(carrier, extra = {}) {
  const { passerAt, ...rest } = extra;
  return collectAttackingSituation({
    carrier,
    teammates: [
      carrier,
      player(2, "CM", passerAt?.x ?? 50, passerAt?.y ?? 62),
      player(3, "LB", 15, 60),
      player(4, "RB", 85, 60),
      player(5, "ST", 50, 32),
    ],
    opponents: calmOpponents,
    ball: carrier.position,
    side: "home",
    tick: 40,
    possessionTicks: 5,
    tactics: { risk: 0.5, tempo: 0.6, directness: 0.5, compactness: 0.5, shootingPriority: 0.5 },
    ...rest,
  });
}

test("PM1 / PM6: after a short pass the passer usually gets a sprint to a new angle", () => {
  let withRun = 0;
  let total = 0;
  for (let tick = 10; tick < 10 + 60; tick += 1) {
    const teammates = [
      player(1, "CM", 50, 52),
      player(2, "CM", 50, 62),
      player(3, "LB", 15, 60),
      player(4, "RB", 85, 60),
      player(5, "ST", 50, 32),
    ];
    const ctx = collectAttackingSituation({
      carrier: teammates[1],
      teammates,
      opponents: calmOpponents,
      ball: teammates[1].position,
      side: "home",
      tick,
      possessionTicks: 5,
      tactics: { risk: 0.5, tempo: 0.6, directness: 0.5, compactness: 0.5, shootingPriority: 0.5 },
    });
    const options = scoreAttackingOptions(ctx, generateAttackingOptions(ctx));
    const pass = options.find((option) => option.kind === "pass" && option.receiverId === 1 && option.passStyle !== "one_two");
    if (!pass) continue;
    total += 1;
    const own = createAttackingIntentions(ctx, pass).find((intent) => intent.playerId === 2);
    if (own?.passAndMove) {
      withRun += 1;
      assert.ok(own.isUrgent, "pass and go is a sprint");
      assert.ok(meters(own.target, { x: 50, y: 62 }) >= 3, "he leaves the spot he passed from");
    }
  }
  assert.ok(total > 0);
  assert.ok(withRun / total >= 0.8, `run rate ${withRun}/${total}`);
});

const returnScore = (carrier, extra) => {
  const context = contextFor(carrier, { previousPasserId: 2, ...extra });
  const options = scoreAttackingOptions(context, generateAttackingOptions(context));
  return options.find((option) => option.kind === "pass" && option.receiverId === 2 && option.passStyle !== "one_two")
    ?.baseScore;
};

test("PM3: the return to a passer who has not moved costs more than to one who has", () => {
  const carrier = player(1, "CM", 50, 52);
  const pass = { from: { x: 50, y: 62 }, isReturn: false };
  const plain = returnScore(carrier, {});
  const still = returnScore(carrier, { previousPass: pass });
  const halfway = returnScore(carrier, { previousPass: pass, passerAt: { x: 56, y: 62 } });
  const plainHalfway = returnScore(carrier, { passerAt: { x: 56, y: 62 } });
  assert.ok(plain - still > 4, `${plain} → ${still}`);
  assert.ok(plain - still > plainHalfway - halfway, "less penalty once he has moved");
});

test("PM4: a second return in a row costs more than the first", () => {
  const carrier = player(1, "CM", 50, 52);
  const first = returnScore(carrier, { previousPass: { from: { x: 50, y: 62 }, isReturn: false } });
  const second = returnScore(carrier, { previousPass: { from: { x: 50, y: 62 }, isReturn: true } });
  assert.ok(first - second > 4, `${first} → ${second}`);
});

test("PM4 / PM7: inside a combination, only the planned wall return is favoured", () => {
  const carrier = player(1, "CM", 50, 52);
  const back = (kind, previousPass) =>
    returnScore(carrier, {
      activeCombination: {
        kind,
        step: 1,
        initiatorPlayerId: 2,
        wallPlayerId: 1,
        thirdRunnerPlayerId: 5,
      },
      previousPass,
    });
  // A one-two is A→B→A: the wall return keeps its bonus...
  const oneTwo = back("one_two", { from: { x: 50, y: 62 }, isReturn: false });
  // ...a triangle goes on to the third man, so straight back is not the plan.
  const triangle = back("triangle", { from: { x: 50, y: 62 }, isReturn: false });
  assert.ok(oneTwo - triangle >= 10, `${oneTwo} vs ${triangle}`);
  // Back and forth again is never part of a combination.
  const again = back("one_two", { from: { x: 50, y: 62 }, isReturn: true });
  assert.ok(oneTwo - again >= 10, `${oneTwo} vs ${again}`);
});

test("PM5: vision makes the carrier avoid the ping-pong more", () => {
  const pass = { from: { x: 50, y: 62 }, isReturn: true };
  const drop = (vision) => {
    const carrier = player(1, "CM", 50, 52, { vision });
    return returnScore(carrier, {}) - returnScore(carrier, { previousPass: pass });
  };
  assert.ok(drop(90) > drop(30), `${drop(90)} > ${drop(30)}`);
  assert.ok(drop(30) > 0, "even a low-vision carrier marks it down");
});

test("PM5: closed down hard, the return pass is marked down less", () => {
  const pass = { from: { x: 50, y: 62 }, isReturn: true };
  const carrier = player(1, "CM", 50, 52);
  const pressing = [
    player(20, "CM", 50, 49.5, {}, 2),
    player(21, "CM", 47.5, 51, {}, 2),
    ...calmOpponents.slice(2),
  ];
  const calmDrop = returnScore(carrier, {}) - returnScore(carrier, { previousPass: pass });
  const pressedDrop =
    returnScore(carrier, { opponents: pressing }) - returnScore(carrier, { opponents: pressing, previousPass: pass });
  const context = contextFor(carrier, { opponents: pressing });
  assert.ok(context.closePressure >= ATTACKING_AI_BALANCE.strongPressureThreshold, `pressure ${context.closePressure}`);
  assert.ok(pressedDrop < calmDrop, `${pressedDrop} < ${calmDrop}`);
  assert.ok(pressedDrop > 0);
});
