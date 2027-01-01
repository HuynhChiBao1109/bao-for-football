const path = require("node:path");
process.env.NODE_PATH = path.resolve(__dirname, "..");
require("node:module").Module._initPaths();
require("ts-node/register");

const test = require("node:test");
const assert = require("node:assert/strict");
const rest = require("../src/modules/match/match-rest-press.util.ts");
const { MOVEMENT, updatePlayerMovement } = require("../src/modules/match/match-movement.util.ts");
const { metersBetween } = require("../src/modules/match/match-pitch.util.ts");
const {
  assignDefensiveResponsibilities,
  collectDefensiveSituation,
  evaluateDefensiveThreats,
} = require("../src/modules/match/match-defensive-ai.util.ts");
const { DEFENSIVE_PAIR_BALANCE } = require("../src/modules/match/match-defensive-pairs.util.ts");

// Codes refer to logic.md 25.59 (RP1–RP6).

const BALANCE = rest.REST_PRESS_BALANCE;
const man = (id, role, x, y) => ({ id, role, position: { x, y } });

test("RP1: one man per opponent, the opponent nearest to the ball is served first", () => {
  const ball = { x: 50, y: 50 };
  const partners = rest.assignRestPressPartners({
    ball,
    holders: [man(1, "CM", 50, 44), man(2, "CM", 62, 44)],
    opponents: [man(101, "CM", 52, 48), man(102, "CM", 50, 40)],
  });
  // 102 is nearer to both, but 101 is the one who would win the ball.
  assert.deepEqual(partners.get(1), { x: 52, y: 48 });
  assert.deepEqual(partners.get(2), { x: 50, y: 40 });
});

test("RP1: keeper and centre backs keep their own job, far opponents need nobody", () => {
  const ball = { x: 50, y: 50 };
  const near = man(101, "CM", 50, 46);
  const ask = (holders, opponents) => rest.assignRestPressPartners({ ball, holders, opponents }).size;
  assert.equal(ask([man(1, "GK", 50, 50), man(2, "CB", 50, 50), man(3, "LCB", 50, 50)], [near]), 0);
  assert.equal(ask([man(1, "CM", 50, 50)], [near]), 1);
  assert.equal(ask([man(1, "CM", 50, 50)], [man(101, "GK", 50, 46)]), 0);
  const farFromBall = 50 - (BALANCE.ballReachMeters + 1) / 1.05;
  assert.equal(ask([man(1, "CM", 50, farFromBall)], [man(101, "CM", 50, farFromBall)]), 0);
  const farFromHim = 50 - (BALANCE.partnerReachMeters + 1) / 1.05;
  assert.equal(ask([man(1, "CM", 50, farFromHim)], [man(101, "CM", 50, 50)]), 0);
});

test("RP2: the spot moves towards him, never further than the limit, never on top of him", () => {
  const target = { x: 50, y: 50 };
  const far = { x: 50, y: 20 };
  const near = { x: 50, y: 50 - (BALANCE.standoffMeters + 1) / 1.05 };
  const moved = rest.getRestPressTarget({ target, opponent: far, share: 1 });
  assert.ok(Math.abs(metersBetween(target, moved) - BALANCE.maxShiftMeters) < 1e-6);
  const close = rest.getRestPressTarget({ target, opponent: near, share: 1 });
  assert.ok(Math.abs(metersBetween(close, near) - BALANCE.standoffMeters) < 1e-6);
  assert.deepEqual(rest.getRestPressTarget({ target, opponent: target, share: 1 }), target);
});

test("RP3: counter-press, reading and work rate each bring him nearer", () => {
  const low = { counterPress: 0.1, awareness: 0.1, work: 0.1 };
  const base = rest.getRestPressShare(low);
  for (const key of Object.keys(low)) {
    assert.ok(rest.getRestPressShare({ ...low, [key]: 0.9 }) > base, key);
  }
  assert.ok(base > 0.3 && base < 0.6, `${base}`);
  const best = rest.getRestPressShare({ counterPress: 1, awareness: 1, work: 1 });
  assert.ok(best > base + 0.3 && best <= 1, `${best}`);
});

/** A presser after a man who walks away from him (units a second): the gap left and his top pace. */
function closeDown(closesDown, { away = 0, units = 8, frames = 10 } = {}) {
  const player = {
    id: 1,
    teamId: 1,
    side: "home",
    role: "CM",
    position: { x: 50, y: 80 },
    velocity: { x: 0, y: 0 },
    targetPosition: { x: 50, y: 80 - units },
    homePosition: { x: 50, y: 80 },
    state: "PRESS_BALL",
    stamina: 85,
    hasBall: false,
    involvedPace: "fast",
    fastRunLimit: true,
    stats: { speed: 78, acceleration: 78, stamina: 80 },
    closesDown,
  };
  let top = 0;
  for (let frame = 0; frame < frames; frame += 1) {
    player.targetPosition.y -= away * 0.3;
    updatePlayerMovement(player, 0.3, 1.3);
    top = Math.max(top, Math.hypot(player.velocity.x, player.velocity.y));
  }
  return { left: metersBetween(player.position, player.targetPosition), top };
}

test("RP4: who closes the ball down gets tighter to a man on the move without running faster", () => {
  for (const away of [3, 4, 5]) {
    const usual = closeDown(false, { away }).left;
    const tight = closeDown(true, { away }).left;
    assert.ok(tight < usual * 0.9, `${away}: ${tight} vs ${usual}`);
  }
  const pace = (closesDown) => closeDown(closesDown, { units: 60 }).top;
  assert.ok(Math.abs(pace(true) - pace(false)) < 1e-9, "the same top pace on a long run");
  assert.ok(closeDown(true).left < 0.5, "he stops at a man who stands still");
});

const defender = (id, role, x, y) => ({
  id,
  side: "home",
  role,
  position: { x, y },
  velocity: { x: 0, y: 0 },
  homePosition: { x, y },
  stamina: 90,
  currentState: null,
  stats: {
    awareness: 75,
    positioning: 75,
    marking: 75,
    tackling: 75,
    aggression: 70,
    stamina: 90,
    teamwork: 75,
    speed: 76,
    acceleration: 75,
  },
});

/** Where the covering man is sent when the ball is at the feet of a man at `x`. */
function coverGap(x) {
  const carrier = {
    id: 101,
    side: "away",
    role: "CM",
    position: { x, y: 58 },
    velocity: { x: 0, y: 0 },
    speed: 78,
    ballControl: 78,
    vision: 74,
  };
  const shift = (x - 50) * 0.35;
  const gaps = [];
  for (let tick = 0; tick < 800; tick += 20) {
    const situation = collectDefensiveSituation({
      tick,
      defendingSide: "home",
      previousPossession: "away",
      possessionSide: "away",
      possessionTicks: 30,
      ball: {
        position: carrier.position,
        velocity: { x: 0, y: 0 },
        ownerPlayerId: carrier.id,
        intendedReceiverId: null,
        isLoose: false,
      },
      carrier,
      defenders: [
        defender(1, "GK", 50, 94),
        defender(2, "LB", 24 + shift, 72),
        defender(3, "CB", 41 + shift, 74),
        defender(4, "CB", 59 + shift, 74),
        defender(5, "RB", 76 + shift, 72),
        defender(6, "LCM", 33 + shift, 62),
        defender(7, "CM", 50 + shift, 62),
        defender(8, "RCM", 67 + shift, 62),
        defender(9, "LW", 22 + shift, 50),
        defender(10, "ST", 50, 40),
        defender(11, "RW", 78 + shift, 50),
      ],
      attackers: [carrier],
      tactics: {
        defensiveLine: 0.5,
        pressingIntensity: 0.3,
        compactness: 0.6,
        markingStyle: "hybrid",
        riskTolerance: 0.45,
        counterPress: 0.5,
      },
      latestEvent: null,
    });
    const plan = assignDefensiveResponsibilities(situation, evaluateDefensiveThreats(situation));
    const job = [...plan.responsibilities.values()].find((item) =>
      item.reason.includes("cover space vacated"),
    );
    const doubled = [...plan.responsibilities.values()].some((item) =>
      item.reason.includes("doubles up"),
    );
    if (job && !doubled) {
      gaps.push(Math.hypot(job.target.x - x, job.target.y - carrier.position.y));
    }
  }
  return gaps.reduce((sum, gap) => sum + gap, 0) / Math.max(1, gaps.length);
}

test("RP5: on the flank the covering man stands near enough to be the second one", () => {
  const flank = coverGap(14);
  const centre = coverGap(46);
  assert.ok(flank > 0 && centre > 0, `${flank} ${centre}`);
  assert.ok(flank < centre - 2, `${flank} vs ${centre}`);
  assert.ok(DEFENSIVE_PAIR_BALANCE.flankCoverDistance < 5);
});
