const path = require("node:path");
process.env.NODE_PATH = path.resolve(__dirname, "..");
require("node:module").Module._initPaths();
require("ts-node/register");

const test = require("node:test");
const assert = require("node:assert/strict");
const {
  BALL_RACE_BALANCE,
  estimateArrivalSeconds,
  findEarlierTeammate,
  isInGoalZone,
  planBallRace,
  rankArrivals,
  resolveBallRace,
} = require("../src/modules/match/match-ball-race.util.ts");
const { getHeavyTouchChance } = require("../src/modules/match/match-simulation.util.ts");

// logic.md 25.2: the race to a ball nobody controls, cases B1–B9, P7 and P10.
// Home defends y = 96 and attacks y = 4.

function racer(id, side, x, y, overrides = {}) {
  return {
    id,
    side,
    isGoalkeeper: false,
    position: { x, y },
    velocity: { x: 0, y: 0 },
    speed: 80,
    stamina: 90,
    tackle: 75,
    balance: 75,
    ...overrides,
  };
}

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

function chaserIds(plan, side, players) {
  return players
    .filter((player) => player.side === side && plan.chasers.has(player.id))
    .map((player) => player.id);
}

function resolve(players, point, overrides = {}) {
  return resolveBallRace({
    arrivals: rankArrivals(players, point),
    point,
    windowSeconds: 0.3,
    random: () => 0.5,
    ...overrides,
  });
}

test("B1: the earliest player of each team goes for the ball", () => {
  const players = [
    racer(1, "home", 50, 60),
    racer(2, "home", 50, 85),
    racer(11, "away", 44, 50),
    racer(12, "away", 20, 20),
  ];
  const plan = planBallRace({ players, point: { x: 50, y: 50 } });
  assert.equal(plan.chasers.get(1).role, "first");
  assert.equal(plan.chasers.get(11).role, "first");
  assert.deepEqual(plan.chasers.get(1).target, { x: 50, y: 50 });
  assert.deepEqual(plan.chasers.get(11).target, { x: 50, y: 50 });
});

test("B2: a second player goes only when he is not much later, and not to the same spot", () => {
  const point = { x: 50, y: 50 };
  const near = [racer(1, "home", 50, 56), racer(2, "home", 58, 58)];
  const far = [racer(1, "home", 50, 56), racer(2, "home", 50, 92)];
  const second = planBallRace({ players: near, point }).chasers.get(2);
  assert.equal(second.role, "second");
  assert.ok(Math.hypot(second.target.x - point.x, second.target.y - point.y) >= 2.4);
  assert.ok(second.target.y > point.y, "the second ball is covered on the own-goal side");
  assert.equal(planBallRace({ players: far, point }).chasers.has(2), false);
});

test("B3: in front of goal three players per team go, elsewhere at most two", () => {
  const squad = (y) => [
    racer(1, "home", 44, y),
    racer(2, "home", 50, y + 5),
    racer(3, "home", 58, y + 6),
    racer(4, "home", 66, y + 8),
    racer(11, "away", 46, y - 4),
    racer(12, "away", 52, y - 5),
    racer(13, "away", 60, y - 6),
    racer(14, "away", 70, y - 8),
  ];
  const inFrontOfGoal = { x: 50, y: 14 };
  const box = squad(16);
  const boxPlan = planBallRace({ players: box, point: inFrontOfGoal });
  assert.equal(chaserIds(boxPlan, "home", box).length, 3, "attackers pile in");
  assert.equal(chaserIds(boxPlan, "away", box).length, 3, "defenders come out");

  // The third defender covers the goal, the third attacker waits in front of it.
  const third = (side) =>
    box.find((player) => player.side === side && boxPlan.chasers.get(player.id)?.role === "third");
  assert.ok(boxPlan.chasers.get(third("away").id).target.y < inFrontOfGoal.y);
  assert.ok(Math.abs(boxPlan.chasers.get(third("home").id).target.x - 50) <= 18);

  const midfield = squad(50);
  const midfieldPlan = planBallRace({ players: midfield, point: { x: 50, y: 50 } });
  assert.equal(chaserIds(midfieldPlan, "home", midfield).length, 2);
  assert.equal(chaserIds(midfieldPlan, "away", midfield).length, 2);
});

test("B3: the goal zone is 25 units deep and only in front of goal", () => {
  assert.equal(isInGoalZone("away", { x: 50, y: 28 }), true);
  assert.equal(isInGoalZone("away", { x: 50, y: 31 }), false);
  assert.equal(isInGoalZone("away", { x: 10, y: 12 }), false);
  assert.equal(isInGoalZone("home", { x: 50, y: 28 }), false);
});

test("B6: the keeper comes out only for a ball in his area that he reaches first", () => {
  const keeper = racer(20, "away", 50, 5, { isGoalkeeper: true });
  const defender = racer(11, "away", 70, 30);
  const role = (players, point) => planBallRace({ players, point }).chasers.get(20)?.role;
  const point = { x: 50, y: 12 };
  assert.equal(role([keeper, defender, racer(1, "home", 50, 34)], point), "keeper");
  assert.equal(role([keeper, defender, racer(1, "home", 50, 15)], point), undefined);
  assert.equal(
    role([keeper, defender, racer(1, "home", 50, 70)], { x: 50, y: 30 }),
    undefined,
    "never far outside his area, even when nobody else is near",
  );
});

test("players with another order this frame are left out of the race", () => {
  const players = [racer(1, "home", 50, 52), racer(2, "home", 50, 58), racer(11, "away", 50, 44)];
  const plan = planBallRace({ players, point: { x: 50, y: 50 }, excludeIds: new Set([1]) });
  assert.equal(plan.chasers.has(1), false);
  assert.equal(plan.chasers.get(2).role, "first");
});

test("reaction: running away from the ball costs time, a fallen player is late", () => {
  const point = { x: 50, y: 40 };
  const arrive = (overrides) => estimateArrivalSeconds(racer(1, "home", 50, 52, overrides), point);
  const still = arrive();
  const towards = arrive({ velocity: { x: 0, y: -14 } });
  const away = arrive({ velocity: { x: 0, y: 14 } });
  const down = arrive({ delay: 0.55 });
  assert.ok(towards <= still && still < away, `${towards} <= ${still} < ${away}`);
  assert.ok(away - still <= BALL_RACE_BALANCE.wrongWaySeconds + 1e-9);
  assert.ok(Math.abs(down - still - 0.55) < 1e-9);
});

test("a quicker or fresher player gets there sooner from the same distance", () => {
  const point = { x: 50, y: 40 };
  const arrive = (overrides) => estimateArrivalSeconds(racer(1, "home", 50, 60, overrides), point);
  assert.ok(arrive({ speed: 95 }) < arrive({ speed: 80 }));
  assert.ok(arrive({ stamina: 95 }) < arrive({ stamina: 74 }));
});

test("B7: a player who is clearly earlier has the ball", () => {
  const point = { x: 50, y: 50 };
  const race = resolve([racer(1, "home", 50, 52), racer(11, "away", 50, 44)], point);
  assert.equal(race.kind, "clear");
  assert.equal(race.winner.id, 1);
  assert.equal(race.loser.id, 11);
});

test("B8: two opponents arriving together contest it; the ball can come loose again", () => {
  const point = { x: 50, y: 50 };
  const level = [racer(1, "home", 50, 54), racer(11, "away", 50, 46)];
  const spill = resolve(level, point, { random: () => 0.05 });
  assert.equal(spill.kind, "spill");
  assert.equal(spill.winner, null);
  assert.deepEqual(spill.contesters.map((player) => player.id).sort((a, b) => a - b), [1, 11]);

  const draws = 4000;
  const winsOf = (homeOverrides) => {
    const random = seededRandom(7);
    const players = [racer(1, "home", 50, 54, homeOverrides), racer(11, "away", 50, 46)];
    const counts = { home: 0, away: 0, spill: 0 };
    for (let index = 0; index < draws; index += 1) {
      const race = resolve(players, point, { random });
      counts[race.kind === "spill" ? "spill" : race.winner.side] += 1;
    }
    return counts;
  };
  const even = winsOf({});
  assert.ok(Math.abs(even.spill / draws - BALL_RACE_BALANCE.duelSpillChance) < 0.03);
  assert.ok(Math.abs(even.home - even.away) / draws < 0.05, JSON.stringify(even));
  const strong = winsOf({ tackle: 95, balance: 95 });
  assert.ok(strong.home > even.home, "the stronger player wins more of them");
  assert.ok(strong.away > 0, "but never all of them");
});

test("B8: a keeper who is there first is not dragged into an even contest", () => {
  const point = { x: 50, y: 9 };
  const keeper = racer(20, "away", 50, 7, { isGoalkeeper: true });
  const race = resolve([keeper, racer(1, "home", 50, 22)], point, { random: () => 0.05 });
  assert.equal(race.kind, "clear");
  assert.equal(race.winner.id, 20);
});

test("B9: nobody is there yet, the ball keeps rolling", () => {
  const race = resolve([racer(1, "home", 50, 70), racer(11, "away", 50, 30)], { x: 50, y: 50 });
  assert.equal(race.kind, "none");
  assert.equal(race.winner, null);
});

test("the receiver of a good pass keeps it unless an opponent is clearly earlier", () => {
  const point = { x: 50, y: 50 };
  const sameTime = [racer(1, "home", 50, 54.6), racer(11, "away", 50, 47.5)];
  assert.equal(resolve(sameTime, point, { favouriteId: 1 }).winner.id, 1);
  const beaten = [racer(1, "home", 50, 60), racer(11, "away", 50, 48)];
  assert.equal(resolve(beaten, point, { favouriteId: 1, windowSeconds: 1 }).winner.id, 11);
});

test("P7: a team-mate who is clearly earlier takes the pass instead of everyone waiting", () => {
  const point = { x: 30, y: 30 };
  const passer = racer(1, "home", 60, 70);
  const receiver = racer(2, "home", 60, 60);
  const closer = racer(3, "home", 33, 36);
  const find = (players, overrides = {}) =>
    findEarlierTeammate({
      arrivals: rankArrivals(players, point),
      receiverId: 2,
      passerId: 1,
      side: "home",
      flightSeconds: 0.5,
      ...overrides,
    });
  assert.equal(find([passer, receiver, closer])?.id, 3);
  assert.equal(
    find([passer, racer(2, "home", 32, 34), closer]),
    null,
    "a receiver who is in time keeps his pass",
  );
  assert.equal(
    find([passer, receiver, racer(3, "home", 58, 57)]),
    null,
    "hardly earlier is not enough",
  );
  assert.equal(find([passer, receiver, racer(13, "away", 33, 36)]), null, "only team-mates");
  assert.equal(
    find([passer, receiver, { ...closer, isGoalkeeper: true }]),
    null,
    "not the goalkeeper",
  );
  assert.equal(find([{ ...closer, id: 1 }, receiver]), null, "not the passer himself");
  assert.equal(
    find([passer, receiver, closer], { isEligible: (id) => id !== 3 }),
    null,
    "not an offside team-mate",
  );
});

test("P10: heavy touches are rare, and rarer for a good technician with time", () => {
  const chance = (overrides = {}) =>
    getHeavyTouchChance({
      technique: 75,
      opponentDistance: 12,
      passLength: 18,
      lofted: false,
      ...overrides,
    });
  assert.ok(chance() < 0.03, `free player ${chance()}`);
  assert.ok(chance({ opponentDistance: 1 }) > chance());
  assert.ok(chance({ passLength: 55 }) > chance());
  assert.ok(chance({ lofted: true }) > chance());
  assert.ok(chance({ technique: 55 }) > chance({ technique: 90 }));
  assert.ok(
    chance({ technique: 40, opponentDistance: 0, passLength: 80, lofted: true }) <= 0.16,
    "even the worst case is mostly controlled",
  );
});
