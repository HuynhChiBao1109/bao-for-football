const path = require("node:path");
process.env.NODE_PATH = path.resolve(__dirname, "..");
require("node:module").Module._initPaths();
require("ts-node/register");

// logic.md 30 (BL1, BL2): who may challenge the player on the ball. Each rule
// is a chance: it moves the right way with every attribute and stays inside
// its clamp.
const test = require("node:test");
const assert = require("node:assert/strict");
const { FOUL_RATE } = require("../src/modules/match/match-constants.ts");
const {
  CHALLENGE_BALANCE,
  getCarryPathMeeting,
  getStepInArrival,
  getStepInChance,
  getReleaseChallengeChance,
  getReleaseQuality,
  findStepInCandidates,
  findReleaseChallenger,
  getLooseBallFoulChance,
  getReceptionChallengeChance,
  getReceptionChallengeOdds,
  getFirstTouchQuality,
  findReceptionChallenger,
  isInOwnPenaltyArea,
} = require("../src/modules/match/match-challenge.util.ts");

const defender = (overrides = {}) => ({
  tackle: 70,
  balance: 70,
  speed: 70,
  acceleration: 70,
  stamina: 70,
  defenseAwareness: 70,
  ...overrides,
});
const carrier = (overrides = {}) => ({
  dribbling: 70,
  balance: 70,
  speed: 70,
  acceleration: 70,
  ...overrides,
});
const passer = (overrides = {}) => ({ lowPass: 70, dribbling: 70, balance: 70, ...overrides });

function stepIn(overrides = {}) {
  return getStepInChance({
    arrival: 1,
    danger: 0.3,
    riskTaking: 0.5,
    defender: defender(),
    carrier: carrier(),
    ...overrides,
  });
}

test("BL1: the meeting point is the nearest point of the carry path, in metres", () => {
  // A carry straight up the pitch (toward y = 4); the defender stands beside its middle.
  const meeting = getCarryPathMeeting({ x: 55, y: 45 }, { x: 50, y: 50 }, { x: 50, y: 40 });
  assert.ok(Math.abs(meeting.pathShare - 0.5) < 1e-9);
  assert.deepEqual(meeting.point, { x: 50, y: 45 });
  assert.ok(Math.abs(meeting.distanceMeters - 3.4) < 1e-9, "5 units across = 3.4 m");
  assert.ok(Math.abs(meeting.pathMeters - 10.5) < 1e-9, "10 units along = 10.5 m");

  // Behind the start: the nearest point is the start itself.
  const behind = getCarryPathMeeting({ x: 50, y: 56 }, { x: 50, y: 50 }, { x: 50, y: 40 });
  assert.equal(behind.pathShare, 0);
  // Beyond the end: the end.
  const beyond = getCarryPathMeeting({ x: 50, y: 30 }, { x: 50, y: 50 }, { x: 50, y: 40 });
  assert.equal(beyond.pathShare, 1);
});

test("BL1: a defender on the path arrives; one far from it does not; later on the path he gets further", () => {
  const base = { pathMeters: 10, defender: defender(), carrier: carrier() };
  assert.equal(getStepInArrival({ ...base, distanceToPathMeters: 0.5, pathShare: 0.5 }), 1);
  assert.equal(getStepInArrival({ ...base, distanceToPathMeters: 14, pathShare: 1 }), 0);
  const early = getStepInArrival({ ...base, distanceToPathMeters: 5, pathShare: 0.2 });
  const late = getStepInArrival({ ...base, distanceToPathMeters: 5, pathShare: 0.9 });
  assert.ok(late > early, `more time to get there further along (${early} < ${late})`);
  for (const value of [early, late]) assert.ok(value >= 0 && value <= 1);
});

test("BL1: a defender behind the start of the carry does not step in (TF2 keeps that case)", () => {
  assert.equal(
    getStepInArrival({
      distanceToPathMeters: 1,
      pathShare: 0,
      pathMeters: 10,
      defender: defender(),
      carrier: carrier(),
    }),
    0,
  );
});

test("BL1: quicker and more aware defenders reach a carry they would otherwise miss; a quicker carrier leaves less time", () => {
  const at = (stats, runner = {}) =>
    getStepInArrival({
      distanceToPathMeters: 6,
      pathShare: 0.8,
      pathMeters: 10,
      defender: defender(stats),
      carrier: carrier(runner),
    });
  assert.ok(at({ speed: 92, acceleration: 92 }) > at({ speed: 50, acceleration: 50 }));
  assert.ok(at({ defenseAwareness: 92 }) > at({ defenseAwareness: 45 }));
  assert.ok(at({}, { speed: 95, acceleration: 95 }) < at({}, { speed: 45, acceleration: 45 }));
});

test("BL1: the step-in chance rises with tackling, awareness, risk and danger", () => {
  const base = stepIn();
  assert.ok(stepIn({ defender: defender({ tackle: 90 }) }) > base);
  assert.ok(stepIn({ defender: defender({ tackle: 50 }) }) < base);
  assert.ok(stepIn({ defender: defender({ defenseAwareness: 90 }) }) > base);
  assert.ok(stepIn({ defender: defender({ defenseAwareness: 50 }) }) < base);
  assert.ok(stepIn({ riskTaking: 0.9 }) > base);
  assert.ok(stepIn({ riskTaking: 0.1 }) < base);
  assert.ok(stepIn({ danger: 0.9 }) > base);
  assert.ok(stepIn({ danger: 0 }) < base);
});

test("BL1: defenders step in less against a better dribbler, and it is never a sure thing", () => {
  const base = stepIn();
  const elite = carrier({ dribbling: 96, balance: 92, speed: 92, acceleration: 92 });
  assert.ok(stepIn({ carrier: elite }) < base);
  // Half-way there: the chance scales with how surely he arrives.
  assert.ok(Math.abs(stepIn({ arrival: 0.5 }) - base / 2) < 1e-9);
  assert.equal(stepIn({ arrival: 0 }), 0);

  const best = stepIn({
    danger: 1,
    riskTaking: 1,
    defender: defender({ tackle: 99, defenseAwareness: 99, speed: 99, acceleration: 99 }),
    carrier: carrier({ dribbling: 30, balance: 30, speed: 30, acceleration: 30 }),
  });
  const worst = stepIn({
    danger: 0,
    riskTaking: 0,
    defender: defender({ tackle: 20, defenseAwareness: 20 }),
    carrier: elite,
  });
  assert.ok(best <= CHALLENGE_BALANCE.stepInMaxChance + 1e-9, `never certain (${best})`);
  assert.ok(worst >= CHALLENGE_BALANCE.stepInMinChance - 1e-9, `never impossible (${worst})`);
  assert.ok(worst < best);
});

test("BL2: the tighter the marker, the more often he gets to the ball before the release", () => {
  const at = (distanceMeters, extra = {}) =>
    getReleaseChallengeChance({
      distanceMeters,
      defender: defender(),
      passer: passer(),
      ...extra,
    });
  assert.ok(at(0.8) > at(2) && at(2) > at(3.4));
  assert.equal(at(CHALLENGE_BALANCE.releaseReachMeters + 0.1), 0, "out of reach: no challenge");
  assert.equal(at(0.3), at(CHALLENGE_BALANCE.releaseTightMeters), "as tight as it gets");
});

test("BL2: good tacklers arrive more often, clean passers escape more often, within the clamp", () => {
  const at = (extra = {}) =>
    getReleaseChallengeChance({
      distanceMeters: 1.8,
      defender: defender(),
      passer: passer(),
      ...extra,
    });
  const base = at();
  assert.ok(at({ defender: defender({ tackle: 92 }) }) > base);
  assert.ok(at({ defender: defender({ tackle: 45 }) }) < base);
  assert.ok(at({ defender: defender({ defenseAwareness: 92 }) }) > base);
  assert.ok(at({ passer: passer({ lowPass: 95, dribbling: 92, balance: 90 }) }) < base);
  assert.ok(at({ passer: passer({ lowPass: 40, dribbling: 40, balance: 45 }) }) > base);
  assert.ok(getReleaseQuality(passer({ lowPass: 95 })) > getReleaseQuality(passer()));

  const best = getReleaseChallengeChance({
    distanceMeters: 0.5,
    defender: defender({ tackle: 99, defenseAwareness: 99 }),
    passer: passer({ lowPass: 20, dribbling: 20, balance: 20 }),
  });
  const worst = getReleaseChallengeChance({
    distanceMeters: 3.5,
    defender: defender({ tackle: 20, defenseAwareness: 20 }),
    passer: passer({ lowPass: 99, dribbling: 99, balance: 99 }),
  });
  assert.ok(best <= CHALLENGE_BALANCE.releaseMaxChance + 1e-9, `never certain (${best})`);
  assert.ok(worst >= CHALLENGE_BALANCE.releaseMinChance - 1e-9, `anyone can be caught (${worst})`);
});

function player(id, side, role, x, y, stats = {}) {
  return {
    userPlayerId: id,
    side,
    role,
    shortName: `P${id}`,
    anchors: { x, y },
    tackleState: null,
    instructions: null,
    raw: {
      stats: {
        tackle: 70,
        balance: 70,
        speed: 70,
        acceleration: 70,
        stamina: 70,
        defenseAwareness: 70,
        dribbling: 70,
        lowPass: 70,
        ...stats,
      },
    },
  };
}
const positions = (players) => ({
  players: new Map(players.map((item) => [item.userPlayerId, { ...item.anchors, vx: 0, vy: 0 }])),
});

test("BL1: candidates are outfield defenders near the path ahead, most likely first, never the keeper", () => {
  // Home attacks toward y = 4: a carry from (50, 50) to (50, 41).
  const actor = player(1, "home", "CM", 50, 50);
  const keeper = player(20, "away", "GK", 50, 45);
  const onPath = player(21, "away", "CB", 51, 44);
  const nearPath = player(22, "away", "CB", 55, 43);
  const behind = player(23, "away", "CM", 50, 54);
  const far = player(24, "away", "FB", 85, 44);
  const recovering = player(25, "away", "DM", 50.5, 46);
  recovering.tackleState = { phase: "recovery", recoveryUntilTick: 99, cooldownUntilTick: 99 };
  const defending = [keeper, onPath, nearPath, behind, far, recovering];
  const candidates = findStepInCandidates({
    actor,
    defending,
    ball: { x: 50, y: 50 },
    ballTarget: { x: 50, y: 41 },
    positionState: positions([actor, ...defending]),
    tick: 10,
  });
  assert.deepEqual(
    candidates.map((item) => item.defender.userPlayerId),
    [21, 22],
  );
  assert.ok(candidates[0].chance >= candidates[1].chance);
  assert.ok(candidates.length <= CHALLENGE_BALANCE.stepInCandidates);
  for (const item of candidates) assert.ok(item.chance > 0 && item.chance < 1);

  const withoutFirst = findStepInCandidates({
    actor,
    defending,
    ball: { x: 50, y: 50 },
    ballTarget: { x: 50, y: 41 },
    positionState: positions([actor, ...defending]),
    tick: 10,
    excludeIds: [21],
  });
  assert.deepEqual(
    withoutFirst.map((item) => item.defender.userPlayerId),
    [22],
  );
});

test("BL2: the challenger is the nearest outfield defender in reach of the ball", () => {
  const actor = player(1, "home", "CM", 50, 50);
  const keeper = player(20, "away", "GK", 50, 50.5);
  const tight = player(21, "away", "CM", 51, 51);
  const loose = player(22, "away", "CM", 53, 52);
  const defending = [keeper, loose, tight];
  const found = findReleaseChallenger({
    actor,
    defending,
    ball: { x: 50, y: 50 },
    positionState: positions([actor, ...defending]),
    tick: 10,
  });
  assert.equal(found.defender.userPlayerId, 21);
  assert.ok(found.chance > 0 && found.chance < 1);

  const nobody = findReleaseChallenger({
    actor,
    defending: [keeper, player(23, "away", "CB", 60, 60)],
    ball: { x: 50, y: 50 },
    positionState: positions([actor, keeper]),
    tick: 10,
  });
  assert.equal(nobody, null);
});

test("BL1 / BL2 / TF12: in his own box (a foul is a penalty) he steps in and challenges the release less", () => {
  assert.ok(Math.abs(stepIn({ inOwnBox: true }) - stepIn() * CHALLENGE_BALANCE.stepInOwnBoxFactor) < 1e-9);
  const release = (inOwnBox) =>
    getReleaseChallengeChance({ distanceMeters: 1.8, defender: defender(), passer: passer(), inOwnBox });
  assert.ok(
    Math.abs(release(true) - release(false) * CHALLENGE_BALANCE.releaseOwnBoxFactor) < 1e-9,
  );
  assert.ok(release(true) > 0, "still possible");
  // The engine's area: x 20–80, 22 units deep on the defender's own side.
  assert.equal(isInOwnPenaltyArea("home", { x: 50, y: 90 }), true);
  assert.equal(isInOwnPenaltyArea("home", { x: 50, y: 10 }), false);
  assert.equal(isInOwnPenaltyArea("away", { x: 50, y: 10 }), true);
  assert.equal(isInOwnPenaltyArea("away", { x: 10, y: 10 }), false);
});

test("BL5: a 50/50 for a loose ball is sometimes a foul: more when they arrive together, more for a clumsy player", () => {
  const at = (overrides = {}) =>
    getLooseBallFoulChance({
      secondsApart: 0.06,
      duelSeconds: 0.12,
      offender: { tackle: 70, balance: 70 },
      ...overrides,
    });
  const base = at();
  assert.ok(base > 0.05 * FOUL_RATE && base < 0.2 * FOUL_RATE, `mostly a clean contest (${base})`);
  assert.ok(at({ secondsApart: 0 }) > base && at({ secondsApart: 0.12 }) < base);
  assert.equal(at({ secondsApart: -0.06 }), base, "who is first does not matter");
  assert.ok(at({ offender: { tackle: 40, balance: 70 } }) > base);
  assert.ok(at({ offender: { tackle: 95, balance: 70 } }) < base);
  assert.ok(at({ offender: { tackle: 70, balance: 40 } }) > base);
  assert.ok(at({ offender: { tackle: 70, balance: 95 } }) < base);
  assert.ok(at({ isBooked: true }) < base);
  assert.ok(at({ inOwnBox: true }) < base * 0.6);
  const worst = at({ secondsApart: 0, offender: { tackle: 1, balance: 1 } });
  const best = at({ secondsApart: 0.12, offender: { tackle: 99, balance: 99 } });
  assert.ok(worst <= CHALLENGE_BALANCE.looseBallFoulMax + 1e-9, `never likely (${worst})`);
  assert.ok(best >= FOUL_RATE * CHALLENGE_BALANCE.looseBallFoulMin - 1e-9, `anyone can mistime it (${best})`);
});

test("BL2 (first touch): a tight marker sometimes goes for the ball as the receiver takes it", () => {
  const at = (overrides = {}) =>
    getReceptionChallengeChance({
      distanceMeters: 1.8,
      riskTaking: 0.5,
      defender: defender(),
      receiver: passer(),
      ...overrides,
    });
  const base = at();
  assert.ok(base > 0.2 && base < 0.5, `a pass to a marked man usually arrives (${base})`);
  assert.ok(at({ distanceMeters: 0.8 }) > base && at({ distanceMeters: 2.5 }) < base);
  assert.equal(at({ distanceMeters: CHALLENGE_BALANCE.receptionReachMeters + 0.1 }), 0);
  assert.ok(at({ defender: defender({ tackle: 92 }) }) > base);
  assert.ok(at({ defender: defender({ tackle: 45 }) }) < base);
  assert.ok(at({ defender: defender({ defenseAwareness: 92 }) }) > base);
  assert.ok(at({ riskTaking: 0.9 }) > base && at({ riskTaking: 0.1 }) < base);
  // A clean first touch keeps the marker off; a poor one invites him.
  assert.ok(at({ receiver: passer({ dribbling: 95, balance: 92, lowPass: 90 }) }) < base);
  assert.ok(at({ receiver: passer({ dribbling: 40, balance: 45, lowPass: 40 }) }) > base);
  assert.ok(getFirstTouchQuality(passer({ dribbling: 95 })) > getFirstTouchQuality(passer()));
  assert.ok(Math.abs(at({ inOwnBox: true }) - base * CHALLENGE_BALANCE.receptionOwnBoxFactor) < 1e-9);

  const best = at({
    distanceMeters: 0.5,
    riskTaking: 1,
    defender: defender({ tackle: 99, defenseAwareness: 99 }),
    receiver: passer({ dribbling: 20, balance: 20, lowPass: 20 }),
  });
  const worst = at({
    distanceMeters: 2.6,
    riskTaking: 0,
    defender: defender({ tackle: 20, defenseAwareness: 20 }),
    receiver: passer({ dribbling: 99, balance: 99, lowPass: 99 }),
  });
  assert.ok(best <= CHALLENGE_BALANCE.receptionMaxChance + 1e-9, `never certain (${best})`);
  assert.ok(worst >= CHALLENGE_BALANCE.receptionMinChance - 1e-9, `never impossible (${worst})`);
});

test("BL2 / BL4: what a first-touch challenge leads to follows both players' attributes", () => {
  const at = (overrides = {}) =>
    getReceptionChallengeOdds({
      defender: defender(),
      receiver: carrier(),
      fromBehind: false,
      riskTaking: 0.5,
      ...overrides,
    });
  const base = at();
  for (const value of Object.values(base)) assert.ok(value > 0 && value < 1);
  // Fouls: through the back, clumsy, unaware or rash more; booked or in his own box less.
  assert.ok(at({ fromBehind: true }).foul > base.foul);
  assert.ok(at({ fromBehind: true }).yellow > base.yellow);
  assert.ok(at({ defender: defender({ tackle: 45 }) }).foul > base.foul);
  assert.ok(at({ defender: defender({ tackle: 92 }) }).foul < base.foul);
  assert.ok(at({ defender: defender({ defenseAwareness: 45 }) }).foul > base.foul);
  assert.ok(at({ riskTaking: 0.9 }).foul > base.foul);
  assert.ok(at({ isBooked: true }).foul < base.foul);
  assert.ok(at({ inOwnBox: true }).foul < base.foul * 0.6);
  // The ball: a better tackler wins it more and keeps it more; a better receiver loses it less.
  assert.ok(at({ defender: defender({ tackle: 92 }) }).win > base.win);
  assert.ok(at({ defender: defender({ tackle: 92 }) }).clean > base.clean);
  assert.ok(at({ receiver: carrier({ dribbling: 95, balance: 92 }) }).win < base.win);
  assert.ok(base.win < 0.5, "the receiver keeps most of them");

  const extremes = [
    at({ fromBehind: true, riskTaking: 1, defender: defender({ tackle: 1, defenseAwareness: 1 }) }),
    at({ riskTaking: 0, defender: defender({ tackle: 99, defenseAwareness: 99, balance: 99, speed: 99, acceleration: 99, stamina: 99 }), receiver: carrier({ dribbling: 20, balance: 20, speed: 20, acceleration: 20 }) }),
  ];
  for (const odds of extremes) {
    assert.ok(odds.foul >= FOUL_RATE * CHALLENGE_BALANCE.receptionFoulMin - 1e-9);
    assert.ok(odds.foul <= CHALLENGE_BALANCE.receptionFoulMax + 1e-9);
    assert.ok(odds.win >= CHALLENGE_BALANCE.receptionWinMin - 1e-9);
    assert.ok(odds.win <= CHALLENGE_BALANCE.receptionWinMax + 1e-9);
    assert.ok(odds.clean >= 0.2 && odds.clean <= 0.85);
  }
});

test("BL2 (first touch): the challenger is the nearest defender in reach of where the pass arrives", () => {
  // Home attacks toward y = 4: a pass from (50, 60) arrives at (50, 50).
  const receiver = player(1, "home", "ST", 50, 50.5);
  const behindHim = player(21, "away", "CB", 50.5, 48.6);
  const further = player(22, "away", "CM", 52, 52.5);
  const sentOff = player(23, "away", "CB", 50, 49.6);
  sentOff.card = "red";
  const defending = [further, behindHim, sentOff];
  const found = findReceptionChallenger({
    receiver,
    defending,
    landing: { x: 50, y: 50 },
    from: { x: 50, y: 60 },
    positionState: positions([receiver, ...defending]),
    tick: 10,
  });
  assert.equal(found.defender.userPlayerId, 21);
  assert.equal(found.fromBehind, true, "he stands beyond the receiver along the pass");
  assert.ok(found.chance > 0 && found.chance < 1);
  assert.ok(found.odds.foul > 0 && found.odds.foul < 1);

  const fromTheSide = findReceptionChallenger({
    receiver,
    defending: [player(24, "away", "CM", 52.5, 50.3)],
    landing: { x: 50, y: 50 },
    from: { x: 50, y: 60 },
    positionState: positions([receiver, player(24, "away", "CM", 52.5, 50.3)]),
    tick: 10,
  });
  assert.equal(fromTheSide.fromBehind, false);

  assert.equal(
    findReceptionChallenger({
      receiver,
      defending: [player(25, "away", "CB", 50, 40)],
      landing: { x: 50, y: 50 },
      from: { x: 50, y: 60 },
      positionState: positions([receiver, player(25, "away", "CB", 50, 40)]),
      tick: 10,
    }),
    null,
  );
});
