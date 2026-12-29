require("ts-node/register");

const test = require("node:test");
const assert = require("node:assert/strict");
const {
  assignDefensiveResponsibilities,
  collectDefensiveSituation,
  evaluateDefensiveThreats,
  getDefensiveBlock,
} = require("../src/modules/match/match-defensive-ai.util.ts");
const pairs = require("../src/modules/match/match-defensive-pairs.util.ts");

// Codes refer to logic.md 25.45 (DM1–DM5). The defending side is home: own
// goal at y = 96, depth = 96 − y. Every rule is a chance, so the plan is asked
// at many ticks (one roll per window) and the share is compared.

const BALANCE = pairs.DEFENSIVE_PAIR_BALANCE;
const TICKS = Array.from({ length: 200 }, (_, index) => index * BALANCE.windowTicks);

const tactics = {
  defensiveLine: 0.5,
  pressingIntensity: 0.5,
  compactness: 0.6,
  markingStyle: "hybrid",
  riskTolerance: 0.45,
  counterPress: 0.5,
};
const STRONG = { quality: 95, work: 90, stamina: 95 };
const WEAK = { quality: 35, work: 30, stamina: 30 };

function defender(id, role, x, y, home, stats) {
  return {
    id,
    side: "home",
    role,
    position: { x, y },
    velocity: { x: 0, y: 0 },
    homePosition: home,
    stamina: stats.stamina,
    currentState: null,
    stats: {
      awareness: stats.quality,
      positioning: stats.quality,
      marking: stats.quality,
      tackling: 78,
      aggression: stats.work,
      stamina: stats.stamina,
      teamwork: stats.quality,
      speed: 76,
      acceleration: 75,
    },
  };
}

function attacker(id, role, x, y, velocity = { x: 0, y: 0 }) {
  return { id, side: "away", role, position: { x, y }, velocity, speed: 80, ballControl: 78, vision: 74 };
}

/** 4-3-3, the back line at depth `line`, shifted towards the ball at `ballX`. */
function team(stats, { line = 26, ballX = 50 } = {}) {
  const y = 96 - line;
  const shift = (ballX - 50) * 0.3;
  const at = (id, role, x, py, home) => defender(id, role, x + shift, py, home, stats);
  return [
    defender(1, "GK", 50, 94, { x: 50, y: 94 }, stats),
    at(2, "LB", 27, y, { x: 18, y: 77 }),
    at(3, "CB", 42, y, { x: 38, y: 79 }),
    at(4, "CB", 58, y, { x: 62, y: 79 }),
    at(5, "RB", 73, y, { x: 82, y: 77 }),
    at(6, "LCM", 36, y - 13, { x: 31, y: 57 }),
    at(7, "CM", 50, y - 13, { x: 50, y: 60 }),
    at(8, "RCM", 64, y - 13, { x: 69, y: 57 }),
    at(9, "LW", 22, y - 18, { x: 20, y: 45 }),
    at(10, "ST", 50, 40, { x: 50, y: 22 }),
    at(11, "RW", 78, y - 18, { x: 80, y: 45 }),
  ];
}

function plan({ carrier, attackers = [], defenders, ball, tick = 40, ticks = 20, extra = {} }) {
  const situation = collectDefensiveSituation({
    tick,
    defendingSide: "home",
    previousPossession: "away",
    possessionSide: "away",
    possessionTicks: ticks,
    ball: ball ?? {
      position: carrier.position,
      velocity: { x: 0, y: 0 },
      ownerPlayerId: carrier.id,
      intendedReceiverId: null,
      isLoose: false,
    },
    carrier: carrier ?? null,
    defenders,
    attackers: [carrier, ...attackers].filter(Boolean),
    tactics: { ...tactics, ...extra },
    latestEvent: null,
  });
  const result = assignDefensiveResponsibilities(situation, evaluateDefensiveThreats(situation));
  return { situation, block: getDefensiveBlock(situation), jobs: [...result.responsibilities.values()], ...result };
}

const share = (input, wanted) =>
  TICKS.filter((tick) => wanted(plan({ ...input, tick }))).length / TICKS.length;
const byReason = (result, text) => result.jobs.filter((job) => job.reason.includes(text));
const isBetween = (value, low, high, label) =>
  assert.ok(value > low && value < high, `${label}: ${value.toFixed(2)} not in ${low}–${high}`);

const WINGER = attacker(101, "RW", 12, 62);
const wide = (stats, extra = {}) => ({
  carrier: WINGER,
  defenders: team(stats, { ballX: 12 }),
  extra,
});
const doubles = (result) => byReason(result, "doubles up").length > 0;

test("DM1: a second man comes to a winger, more often in a keen pressing team", () => {
  const strong = share(wide(STRONG, { pressingIntensity: 0.8 }), doubles);
  const weak = share(wide(WEAK, { pressingIntensity: 0.2 }), doubles);
  isBetween(strong, 0.5, 1, "strong");
  isBetween(weak, 0.02, 0.6, "weak");
  assert.ok(strong > weak + 0.2, `${strong} vs ${weak}`);
});

test("DM1: he shuts the way infield, goal-side; nobody doubles up in the middle", () => {
  const found = TICKS.map((tick) => plan({ ...wide(STRONG), tick })).find(doubles);
  const [job] = byReason(found, "doubles up");
  assert.notEqual(job.defenderId, found.primaryPresserId);
  assert.ok(job.target.x > WINGER.position.x, "infield");
  assert.ok(job.target.y > WINGER.position.y, "goal-side");
  const central = { carrier: attacker(101, "CM", 50, 55), defenders: team(STRONG) };
  assert.equal(share(central, doubles), 0);
});

test("DM2: an aware presser closes on the line of a pass more often", () => {
  const input = (stats) => ({
    carrier: attacker(101, "CM", 50, 51),
    attackers: [attacker(102, "ST", 52, 66), attacker(103, "LW", 30, 58)],
    defenders: team(stats),
  });
  const shadows = (result) =>
    Boolean(result.responsibilities.get(result.primaryPresserId)?.ownPressTarget);
  const strong = share(input(STRONG), shadows);
  const weak = share(input(WEAK), shadows);
  isBetween(strong, 0.6, 1.001, "strong");
  isBetween(weak, 0.1, 0.9, "weak");
  assert.ok(strong > weak + 0.1, `${strong} vs ${weak}`);
});

test("DM2: the spot lies on the pass he can reach, null when every pass is behind the carrier", () => {
  const base = { carrier: { x: 50, y: 45 }, presser: { x: 51, y: 51 }, ownGoal: { x: 50, y: 96 } };
  const found = pairs.getCoverShadowTarget({ ...base, options: [{ id: 9, x: 56, y: 65, danger: 0.6 }] });
  assert.equal(found.receiverId, 9);
  const spot = found.target;
  const cross = (spot.x - 50) * (65 - 45) - (spot.y - 45) * (56 - 50);
  assert.ok(Math.abs(cross) < 1e-6 && spot.y > 45);
  assert.equal(pairs.getCoverShadowTarget({ ...base, options: [{ id: 9, x: 50, y: 30, danger: 1 }] }), null);
});

test("DM3: one man always covers behind the presser; keen legs set off at once", () => {
  const input = (stats) => ({ carrier: attacker(101, "CM", 46, 52), defenders: team(stats) });
  const runs = (result) => Boolean(result.responsibilities.get(result.coverPlayerId)?.urgent);
  for (const tick of TICKS) {
    const result = plan({ ...input(WEAK), tick });
    assert.equal(byReason(result, "cover space vacated").length, 1);
    assert.notEqual(result.coverPlayerId, result.primaryPresserId);
  }
  const strong = share(input(STRONG), runs);
  const weak = share(input(WEAK), runs);
  isBetween(weak, 0.05, 0.8, "weak");
  assert.ok(strong > weak + 0.2, `${strong} vs ${weak}`);
});

test("DM3: he sets off while the pass still travels", () => {
  const result = plan({
    defenders: team(STRONG),
    attackers: [attacker(101, "CM", 46, 48), attacker(102, "CM", 60, 40)],
    ball: {
      position: { x: 46, y: 50 },
      velocity: { x: -14, y: 10 },
      ownerPlayerId: null,
      intendedReceiverId: 101,
      isLoose: false,
    },
  });
  assert.equal(result.primaryPresserId, null);
  assert.equal(byReason(result, "cover space vacated").length, 1);
});

const backPass = (stats, extra) => ({
  defenders: team(stats),
  attackers: [attacker(101, "CB", 50, 30), attacker(102, "ST", 50, 66)],
  ball: {
    position: { x: 50, y: 32 },
    velocity: { x: 0, y: -16 },
    ownerPlayerId: null,
    intendedReceiverId: 101,
    isLoose: false,
  },
  extra,
});

test("DM4: the line steps up together on a back pass, a high aware line more often", () => {
  const trap = (result) => result.block.trapDepth != null;
  const strong = share(backPass(STRONG, { defensiveLine: 0.9 }), trap);
  const weak = share(backPass(WEAK, { defensiveLine: 0.1 }), trap);
  isBetween(strong, 0.3, 0.95, "strong");
  assert.ok(weak < 0.25 && strong > weak + 0.2, `${strong} vs ${weak}`);
  const results = TICKS.map((tick) => plan({ ...backPass(STRONG, { defensiveLine: 0.9 }), tick }));
  const depthOf = (list) => list.reduce((sum, item) => sum + (item.block.trapDepth ?? item.block.lineDepth), 0) / list.length;
  const stepped = results.filter(trap);
  assert.ok(depthOf(stepped) > depthOf(results.filter((item) => !trap(item))) + 1);
  const ys = byReason(stepped[0], "offside trap")
    .filter((job) => job.reason.startsWith("steps up"))
    .map((job) => job.target.y);
  assert.ok(ys.length >= 2 && Math.max(...ys) - Math.min(...ys) < 0.01);
});

test("DM4: somebody is late now and then, more often in a poor line", () => {
  const late = (stats) => {
    const jobs = TICKS.map((tick) => plan({ ...backPass(stats, { defensiveLine: 1 }), tick }))
      .filter((result) => result.block.trapDepth != null)
      .flatMap((result) => byReason(result, "offside trap"));
    return jobs.filter((job) => job.reason.startsWith("late")).length / jobs.length;
  };
  isBetween(late(STRONG), 0, 0.15, "strong");
  assert.ok(late(WEAK) > late(STRONG), `${late(WEAK)} vs ${late(STRONG)}`);
});

test("DM4: no step up against a free carrier, near goal or on a counter-attack", () => {
  const cue = { ballDepth: 60, isPassInFlight: false, passAway: 0, passAcross: 0, isBallClosed: false };
  assert.equal(pairs.isOffsideTrapCue(cue), false);
  assert.equal(pairs.isOffsideTrapCue({ ...cue, isBallClosed: true }), true);
  assert.equal(pairs.isOffsideTrapCue({ ...cue, isBallClosed: true, ballDepth: 20 }), false);
  const forward = { ...cue, isPassInFlight: true, passAway: -12, passAcross: 25 };
  assert.equal(pairs.isOffsideTrapCue(forward), false);
  const counter = { ...backPass(STRONG, { defensiveLine: 1 }), ticks: 2 };
  assert.equal(share(counter, (result) => result.block.trapDepth != null), 0);
});

const lost = (stats, extra = {}) => ({
  carrier: attacker(101, "CM", 46, 50),
  attackers: [attacker(102, "ST", 52, 62), attacker(103, "LW", 32, 56), attacker(104, "CM", 66, 50)],
  defenders: team(stats),
  ticks: 2,
  extra,
});

test("DM5: after the loss one hunts, others shut lanes, one man per receiver", () => {
  const hunts = (result) => Boolean(result.responsibilities.get(result.primaryPresserId)?.urgent);
  const shuts = (result) => byReason(result, "shuts the next pass").length > 0;
  assert.ok(share(lost(STRONG, { counterPress: 0.8 }), hunts) > share(lost(WEAK, { counterPress: 0.2 }), hunts));
  assert.ok(share(lost(STRONG, { counterPress: 0.8 }), shuts) > share(lost(WEAK, { counterPress: 0.2 }), shuts));
  for (const tick of TICKS) {
    const jobs = byReason(plan({ ...lost(STRONG), tick }), "shuts the next pass");
    assert.ok(jobs.length <= BALANCE.huntLaneBlockers);
    assert.equal(new Set(jobs.map((job) => job.opponentId)).size, jobs.length);
  }
  assert.equal(share({ ...lost(STRONG), ticks: 30 }, shuts), 0, "only right after the loss");
});

test("the team hands out one job per man and never the same job twice", () => {
  for (const input of [wide(STRONG, { pressingIntensity: 0.9 }), lost(STRONG), backPass(STRONG)]) {
    for (const tick of TICKS) {
      const result = plan({ ...input, tick });
      assert.equal(new Set(result.jobs.map((job) => job.defenderId)).size, 11);
      for (const text of ["primary presser:", "doubles up", "active pressing", "cover space vacated"]) {
        assert.ok(byReason(result, text).length <= 1, `${text} at tick ${tick}`);
      }
      assert.ok(byReason(result, "doubles up").length + byReason(result, "active pressing").length <= 1);
    }
  }
});

test("the same seed gives the same plan", () => {
  for (const input of [wide(STRONG), lost(WEAK), backPass(STRONG)]) {
    for (const tick of TICKS.slice(0, 40)) {
      assert.deepEqual(plan({ ...input, tick }).jobs, plan({ ...input, tick }).jobs);
    }
  }
});

test("legs count: a tired man helps and covers less", () => {
  const quality = { awareness: 0.7, work: 0.7, pressing: 0.5, counterPress: 0.5 };
  for (const chance of [pairs.getDoubleTeamChance, pairs.getCoverRunChance, pairs.getHuntChance]) {
    assert.ok(chance({ ...quality, stamina: 0.9 }) > chance({ ...quality, stamina: 0.2 }));
  }
});
