const path = require("node:path");
process.env.NODE_PATH = path.resolve(__dirname, "..");
require("node:module").Module._initPaths();
require("ts-node/register");

// logic.md 25.54: into the box with open ground ahead (VC1–VC3), and the edge
// of the side defending the box in every duel there (VC4).
const test = require("node:test");
const assert = require("node:assert/strict");
const {
  BOX_ENTRY_BALANCE,
  getBoxDriveEnd,
  getBoxEntryChance,
  getBoxEntryOpenness,
  getBoxEntryPoint,
} = require("../src/modules/match/match-box-entry.util.ts");
const {
  collectAttackingSituation,
  generateAttackingOptions,
  scoreAttackingOptions,
  selectAttackingAction,
} = require("../src/modules/match/match-attacking-ai.util.ts");
const { getAttackWinChance } = require("../src/modules/match/match-aerial-duel.util.ts");
const { getReceptionChallengeOdds } = require("../src/modules/match/match-challenge.util.ts");
const { resolveBallRace } = require("../src/modules/match/match-ball-race.util.ts");
const { OWN_BOX_DUEL_EDGE } = require("../src/modules/match/match-constants.ts");
const { isInPenaltyArea, metersBetween } = require("../src/modules/match/match-pitch.util.ts");

function player(id, role, x, y, overrides = {}) {
  return {
    id,
    teamId: overrides.teamId ?? 1,
    role,
    position: { x, y },
    velocity: overrides.velocity ?? { x: 0, y: 0 },
    preferredFoot: overrides.preferredFoot ?? "right",
    stamina: overrides.stamina ?? 0.9,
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

function situation(overrides = {}) {
  const carrier = overrides.carrier ?? player(1, "CM", 50, 55);
  return collectAttackingSituation({
    carrier,
    teammates: overrides.teammates ?? [
      carrier,
      player(2, "ST", 50, 38, { velocity: { x: 1, y: -5 } }),
      player(3, "LW", 18, 46, { velocity: { x: -1, y: -3 } }),
      player(4, "RB", 82, 58),
    ],
    opponents: overrides.opponents ?? [
      player(20, "CB", 43, 26, { teamId: 2 }),
      player(21, "CB", 59, 27, { teamId: 2 }),
      player(22, "GK", 50, 5, { teamId: 2 }),
    ],
    ball: overrides.ball ?? carrier.position,
    side: "home",
    tick: overrides.tick ?? 40,
    possessionTicks: overrides.possessionTicks ?? 5,
    latestEvent: overrides.latestEvent ?? null,
    lastPassStyle: overrides.lastPassStyle ?? null,
    tactics: overrides.tactics ?? {
      risk: 0.5,
      tempo: 0.6,
      directness: 0.6,
      compactness: 0.5,
      shootingPriority: 0.5,
    },
    activeCombination: overrides.activeCombination ?? null,
    actionMemory: overrides.actionMemory ?? null,
  });
}

const GOAL = { x: 50, y: 4 };
const runner = (x, y, overrides = {}) => ({
  position: { x, y },
  speed: 75,
  acceleration: 75,
  dribbling: 75,
  ...overrides,
});
const openness = (opponents, carrier = runner(50, 32)) =>
  getBoxEntryOpenness({ carrier, opponents, goal: GOAL, direction: -1 }).openness;

test("VC1: the entry point is on the edge of the box and on the way to a place to shoot from", () => {
  for (const [ball, direction, side] of [
    [{ x: 50, y: 32 }, -1, "home"],
    [{ x: 12, y: 30 }, -1, "home"],
    [{ x: 88, y: 22 }, -1, "home"],
    [{ x: 40, y: 70 }, 1, "away"],
  ]) {
    const entry = getBoxEntryPoint(ball, direction);
    assert.ok(isInPenaltyArea(entry, side), JSON.stringify({ ball, entry }));
    const before = { x: entry.x + (ball.x - entry.x) * 0.05, y: entry.y + (ball.y - entry.y) * 0.05 };
    assert.equal(isInPenaltyArea(before, side), false, "just before it he is still outside");
    assert.ok((entry.y - ball.y) * direction > 0, "forwards");
  }
  assert.equal(getBoxEntryPoint({ x: 50, y: 15 }, -1), null, "already in the box");
  assert.equal(getBoxEntryPoint({ x: 8, y: 8 }, -1), null, "wide by the goal line: a cross, not a drive");
});

test("VC1: the free ground ahead decides how open the way is", () => {
  assert.equal(openness([]), 1);
  const at = (meters) => openness([runner(50, 32 - meters / 1.05)]);
  assert.equal(at(BOX_ENTRY_BALANCE.closedMeters - 0.5), 0);
  const middle = at((BOX_ENTRY_BALANCE.closedMeters + BOX_ENTRY_BALANCE.openMeters) / 2);
  assert.ok(middle > 0.2 && middle < 0.8, `${middle}`);
  assert.equal(at(12), 1);
  assert.ok(at(5) < at(6) && at(6) < at(8));
  assert.equal(openness([runner(75, 27)]), 1, "a defender well to the side is not in the way");
  assert.equal(openness([], runner(50, 60)), 0, "too far from goal");
});

test("VC1: a chaser only counts when he is faster and catches the carrier", () => {
  const slow = runner(50, 45, { speed: 50, acceleration: 50, dribbling: 60 });
  assert.equal(openness([runner(50, 34, { speed: 50 })], runner(50, 32, { speed: 95, acceleration: 90 })), 1);
  assert.equal(openness([runner(50, 48)], runner(50, 32)), 1, "too far back");
  const chased = openness([runner(50, 34, { speed: 99, acceleration: 99 })], {
    ...slow,
    position: { x: 50, y: 32 },
  });
  assert.ok(chased > 0 && chased < 0.5);
});

test("VC2: always a chance, set by the player, never certain", () => {
  const base = { openness: 1, attackAwareness: 70, dribbling: 70, longShotQuality: 0.7, shootBias: 1 };
  assert.ok(Math.abs(getBoxEntryChance(base) - BOX_ENTRY_BALANCE.baseShare) < 1e-9);
  assert.ok(getBoxEntryChance({ ...base, dribbling: 90 }) > getBoxEntryChance(base));
  assert.ok(getBoxEntryChance({ ...base, attackAwareness: 90 }) > getBoxEntryChance(base));
  assert.ok(getBoxEntryChance({ ...base, longShotQuality: 0.9 }) < getBoxEntryChance(base));
  assert.ok(getBoxEntryChance({ ...base, shootBias: 1.4 }) < getBoxEntryChance(base));
  assert.equal(getBoxEntryChance({ ...base, openness: 0 }), 0);
  const best = { openness: 1, attackAwareness: 100, dribbling: 100, longShotQuality: 0, shootBias: 0.5 };
  const least = { openness: 1, attackAwareness: 1, dribbling: 1, longShotQuality: 1, shootBias: 2 };
  assert.equal(getBoxEntryChance(best), BOX_ENTRY_BALANCE.maxShare);
  assert.equal(getBoxEntryChance(least), BOX_ENTRY_BALANCE.minShare);
  assert.ok(BOX_ENTRY_BALANCE.maxShare < 1);
});

test("VC3: the carry goes towards the box and a little into it at most", () => {
  const from = { x: 50, y: 32 };
  const entry = getBoxEntryPoint(from, -1);
  const short = getBoxDriveEnd(from, entry, 6);
  assert.ok(Math.abs(metersBetween(from, short) - 6) < 1e-6);
  const near = { x: 50, y: 22 };
  const nearEntry = getBoxEntryPoint(near, -1);
  const end = getBoxDriveEnd(near, nearEntry, 12);
  assert.ok(isInPenaltyArea(end, "home"));
  assert.ok(metersBetween(nearEntry, end) <= BOX_ENTRY_BALANCE.runOnMeters + 1e-6);
});

/** Shots and carries over many ticks for a carrier 26 m out with a shot on. */
function countChoices(opponents, { stats = {}, personality } = {}) {
  const result = { shoot: 0, carry_ball: 0, other: 0 };
  for (let tick = 1; tick <= 600; tick += 1) {
    const carrier = player(1, "ST", 50, 29, { velocity: { x: 0, y: -5 }, stats });
    if (personality) carrier.personality = personality;
    const context = situation({
      carrier,
      teammates: [carrier, player(2, "CM", 40, 45)],
      opponents: [...opponents, player(22, "GK", 50, 5, { teamId: 2 })],
      tick,
    });
    const scored = scoreAttackingOptions(context, generateAttackingOptions(context));
    let state = tick;
    const random = () => ((state = (state * 16807) % 2147483647) / 2147483647);
    const kind = selectAttackingAction(scored, random, context).kind;
    result[kind in result ? kind : "other"] += 1;
  }
  return result;
}

test("VC3: with the way open most carry on into the box, but some still shoot from range, shooters more", () => {
  const open = countChoices([player(20, "CB", 20, 20, { teamId: 2 })]);
  assert.ok(open.carry_ball > open.shoot * 1.5, JSON.stringify(open));
  assert.ok(open.shoot > 0, `long shots stay in the game: ${JSON.stringify(open)}`);
  const shooter = countChoices([player(20, "CB", 20, 20, { teamId: 2 })], {
    stats: { finish: 90, kickingPower: 92, loftedPass: 85, dribbling: 65 },
    personality: { shootBias: 1.4, assistBias: 1, dribbleBias: 1, passBias: 1 },
  });
  assert.ok(
    shooter.shoot > open.shoot * 1.5,
    `one who likes to shoot has a go more often: ${JSON.stringify({ open, shooter })}`,
  );
  const closed = countChoices([
    player(20, "CB", 47, 25, { teamId: 2 }),
    player(21, "CB", 54, 24, { teamId: 2 }),
  ]);
  assert.ok(
    closed.carry_ball < open.carry_ball,
    `closed off he goes on less: ${JSON.stringify({ open, closed })}`,
  );
});

test("VC4: the side defending the box has the edge in the air and at the first touch", () => {
  const body = (id, x, y) => ({
    id,
    position: { x, y },
    velocity: { x: 0, y: 0 },
    speed: 75,
    acceleration: 75,
    heading: 75,
    jumping: 75,
    balance: 75,
  });
  const win = (y, attackDirection = -1) =>
    getAttackWinChance({
      receiver: body(1, 50, y),
      defender: body(2, 51, y),
      receiverSpare: 0.2,
      defenderSpare: 0.2,
      landing: { x: 50, y },
      attackDirection,
    });
  assert.ok(Math.abs(win(40) - win(12) - OWN_BOX_DUEL_EDGE.aerial) < 1e-6);
  assert.ok(Math.abs(win(88) - win(60)) < 1e-6, "not in the box his own side defends");
  const input = {
    defender: { tackle: 72, defenseAwareness: 72, speed: 72, balance: 72, acceleration: 72, stamina: 72 },
    receiver: { dribbling: 72, balance: 72, lowPass: 72, speed: 72, acceleration: 72 },
    fromBehind: false,
    riskTaking: 0.5,
  };
  const outside = getReceptionChallengeOdds(input);
  const inside = getReceptionChallengeOdds({ ...input, inOwnBox: true });
  assert.ok(Math.abs(inside.win - outside.win - OWN_BOX_DUEL_EDGE.firstTouch) < 1e-6);
});

test("VC4: a 50/50 in the box falls to the defender a little more often, never always", () => {
  const racer = (id, side, seconds) => ({
    player: {
      id,
      side,
      isGoalkeeper: false,
      position: { x: 50, y: 14 },
      velocity: { x: 0, y: 0 },
      speed: 75,
      acceleration: 75,
      stamina: 90,
      balance: 75,
      tackle: 75,
    },
    seconds,
    distance: 2,
  });
  const share = (point) => {
    let defender = 0;
    let won = 0;
    for (let index = 0; index < 400; index += 1) {
      let call = 0;
      const outcome = resolveBallRace({
        arrivals: [racer(1, "home", 0.4), racer(2, "away", 0.4)],
        point,
        windowSeconds: 1,
        random: () => (call++ === 0 ? 0.999 : (index + 0.5) / 400),
      });
      if (!outcome.winner) continue;
      won += 1;
      // Away defends the goal at y = 4.
      if (outcome.winner.side === "away") defender += 1;
    }
    return defender / won;
  };
  const inBox = share({ x: 50, y: 14 });
  const midfield = share({ x: 50, y: 50 });
  assert.ok(inBox > midfield + 0.02, `${inBox} ${midfield}`);
  assert.ok(inBox < 0.7);
});
