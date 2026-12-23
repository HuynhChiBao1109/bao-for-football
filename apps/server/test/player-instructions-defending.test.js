/**
 * logic.md 7.8: the instructions that work while the opponents have the ball,
 * inside the defensive AI (plan.md 40.4 – 40.5): `stay_forward` (DS1 – DS5),
 * `come_back` (DS6 – DS8), `man` (MM3 – MM15) and `tight`.
 *
 * The defending side is home: own goal at y = 96, depth = 96 − y; the away
 * side attacks toward y = 96. Every defender has stats and stamina 100, so the
 * block has no slot error and the spots can be compared exactly.
 *
 * Run: node --test test/player-instructions-defending.test.js
 */
const path = require("node:path");
const fs = require("node:fs");

const root = fs.realpathSync.native(path.resolve(__dirname, ".."));
process.env.NODE_PATH = root;
require("node:module").Module._initPaths();
require(path.join(root, "node_modules/ts-node")).register({
  transpileOnly: true,
  project: path.join(root, "tsconfig.json"),
});

const { test } = require("node:test");
const assert = require("node:assert/strict");

const src = (file) => require(path.join(root, "src", file));
const mi = src("modules/match/match-player-instruction.util.ts");
const {
  MIDFIELD_ROLE_DEFENDING,
  assignDefensiveResponsibilities,
  collectDefensiveSituation,
  evaluateDefensiveThreats,
  getDefensiveBlock,
  runDefensiveUtilityAi,
} = src("modules/match/match-defensive-ai.util.ts");
const { getInvolvedPace } = src("modules/match/match-projection.util.ts");

const B = mi.PLAYER_INSTRUCTION_BALANCE;
const depth = (point) => 96 - point.y;
const near = (actual, expected, message, tolerance = 1e-9) =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `${message ?? ""} ${actual} ≠ ${expected}`);
const gap = (left, right) => Math.hypot(left.x - right.x, left.y - right.y);

const tactics = {
  defensiveLine: 0.5,
  pressingIntensity: 0.5,
  compactness: 0.6,
  markingStyle: "hybrid",
  riskTolerance: 0.45,
  counterPress: 0.5,
};

function defender(id, role, x, y, home = { x, y }, extra = {}) {
  return {
    id,
    side: "home",
    role,
    position: { x, y },
    velocity: { x: 0, y: 0 },
    homePosition: home,
    stamina: 100,
    currentState: null,
    ...extra,
    stats: {
      awareness: 100,
      positioning: 100,
      marking: 100,
      tackling: 80,
      aggression: 72,
      stamina: 100,
      teamwork: 100,
      speed: 76,
      acceleration: 75,
      ...extra.stats,
    },
  };
}

function attacker(id, role, x, y, velocity = { x: 0, y: 0 }) {
  return { id, side: "away", role, position: { x, y }, velocity, speed: 80, ballControl: 78, vision: 74 };
}

/** 4-2-3-1 in its slots, the back line at depth `line`. `orders`: id → fields put on that defender. */
function eleven(orders = {}, line = 26) {
  const y = 96 - line;
  const players = [
    defender(1, "GK", 50, 94),
    defender(2, "LB", 27, y, { x: 18, y: 77 }),
    defender(3, "CB", 42, y, { x: 38, y: 79 }),
    defender(4, "CB", 58, y, { x: 62, y: 79 }),
    defender(5, "RB", 73, y, { x: 82, y: 77 }),
    defender(6, "CDM", 43, y - 13, { x: 42, y: 62 }),
    defender(7, "CM", 57, y - 13, { x: 58, y: 60 }),
    defender(8, "CAM", 50, y - 22, { x: 50, y: 40 }),
    defender(9, "LW", 22, 45, { x: 20, y: 30 }),
    defender(10, "ST", 50, 40, { x: 50, y: 22 }),
    defender(11, "RW", 78, 45, { x: 80, y: 30 }),
  ];
  return players.map((player) =>
    orders[player.id]
      ? { ...player, ...orders[player.id], stats: { ...player.stats, ...orders[player.id].stats } }
      : player,
  );
}

/** The away side behind the ball: keeper, two centre-backs (the second-last player at depth `last`). */
const awayBack = (last = 60) => [
  attacker(201, "GK", 50, 6),
  attacker(202, "CB", 44, 96 - last),
  attacker(203, "CB", 56, 96 - last + 3),
];

function plan({ carrier, attackers = awayBack(), defenders = eleven(), ball, ticks = 20, previous = "away", extra = {}, tick = 40 }) {
  const situation = collectDefensiveSituation({
    tick,
    defendingSide: "home",
    previousPossession: previous,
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
  const threats = evaluateDefensiveThreats(situation);
  const result = assignDefensiveResponsibilities(situation, threats);
  return { situation, threats, block: getDefensiveBlock(situation), ...result };
}

const job = (result, id) => result.responsibilities.get(id);
const marksOf = (result, attackerId) =>
  [...result.responsibilities.values()].filter(
    (item) => item.opponentId === attackerId && ["MarkOpponent", "TrackRunner"].includes(item.preferredState),
  );
const STAY = { instructions: { defensiveSupport: "stay_forward" } };
const BACK = { instructions: { defensiveSupport: "come_back" } };

// ─── DS1 – DS5: `stay_forward` ───────────────────────────────────────────────

test("DS1: told to stay forward he waits level with their second-last player, in his lane, 12 % toward the ball", () => {
  // Their line stands at depth 60 from our goal (their second-last player), the ball is deep in our half.
  const carrier = attacker(101, "CM", 70, 70);
  for (const id of [8, 9, 10, 11]) {
    const result = plan({ carrier, defenders: eleven({ [id]: STAY }) });
    const me = result.situation.defenders.find((player) => player.id === id);
    const mine = job(result, id);
    assert.equal(mine.preferredState, "HoldShape", `player ${id}`);
    near(depth(mine.target), 60 - 1.5, `player ${id}: level with their second-last player, onside`);
    near(mine.target.x, me.homePosition.x + (70 - me.homePosition.x) * B.stayForwardBallShift, `player ${id}: lane`);
  }
  // Without the instruction the CAM and the wingers stand in or near the midfield block.
  const plain = plan({ carrier });
  assert.ok(depth(job(plain, 8).target) < 45, "a CAM without the instruction is in front of his midfield");
  assert.ok(depth(job(plain, 11).target) < 45, "the ball-side winger drops in");
});

test("DS1: he does not drop with the ball, and never stands deeper than the halfway line", () => {
  const spots = [56, 66, 80, 92].map((ballY) => {
    const result = plan({ carrier: attacker(101, "CM", 50, ballY), defenders: eleven({ 10: STAY }) });
    return job(result, 10).target;
  });
  for (const spot of spots) assert.deepEqual(spot, spots[0]);
  // Their line pushed up to 38 units from our goal: he stays on the halfway line (depth 46), not beside them.
  const squeezed = plan({
    carrier: attacker(101, "CM", 50, 80),
    attackers: awayBack(38),
    defenders: eleven({ 10: STAY, 9: STAY }),
  });
  near(depth(job(squeezed, 10).target), B.stayForwardMinDepth);
  near(depth(job(squeezed, 9).target), B.stayForwardMinDepth);
  assert.equal(job(squeezed, 10).target.y, 50);
});

test("DS1: a winger or CAM told to stay forward is out of the block like a striker; nobody else moves", () => {
  const carrier = attacker(101, "CM", 30, 50);
  const plain = plan({ carrier });
  const ordered = plan({ carrier, defenders: eleven({ 9: STAY, 8: STAY }) });
  assert.equal(plain.block.slots.get(9).unit, "wing");
  assert.equal(plain.block.slots.get(8).unit, "attacking");
  assert.equal(ordered.block.slots.get(9).unit, "forward");
  assert.equal(ordered.block.slots.get(8).unit, "forward");
  for (const id of [2, 3, 4, 5, 6, 7, 10, 11]) {
    assert.deepEqual(ordered.block.slots.get(id), plain.block.slots.get(id), `slot of ${id}`);
  }
  // A CAM told to stay forward never drops into a short midfield line either (27.2 R21).
  const deepBall = attacker(101, "CM", 50, 74);
  const twoMidfielders = (orders) => plan({ carrier: deepBall, defenders: eleven(orders, 12) });
  assert.equal(twoMidfielders({}).block.slots.get(8).unit, "midfield", "the engine's own rule drops him");
  assert.equal(twoMidfielders({ 8: STAY }).block.slots.get(8).unit, "forward");
});

test("DS1: out of the block he is not picked as a zonal marker (25.10 M14)", () => {
  // An opponent in the left winger's zone, next to him.
  const carrier = attacker(101, "CM", 40, 58);
  const wide = attacker(102, "RM", 22, 62);
  const defenders = (orders) =>
    eleven(orders).map((player) => (player.id === 9 ? { ...player, position: { x: 22, y: 60 } } : player));
  const plain = plan({ carrier, attackers: [...awayBack(), wide], defenders: defenders({}) });
  const ordered = plan({ carrier, attackers: [...awayBack(), wide], defenders: defenders({ 9: STAY }) });
  assert.equal(marksOf(plain, 102)[0]?.defenderId, 9, "the winger owns that zone");
  assert.notEqual(marksOf(ordered, 102)[0]?.defenderId, 9);
  assert.equal(job(ordered, 9).preferredState, "HoldShape");
});

test("DS2: a ball within 9 units he presses like anyone else; further away it is nearly always someone else", () => {
  const striker = { 10: { position: { x: 50, y: 40 } } };
  const withMate = (orders) =>
    eleven(orders).map((player) => (player.id === 7 ? { ...player, position: { x: 56, y: 40 } } : player));
  // 7 units from him: he is the presser with and without the instruction.
  const close = attacker(101, "CB", 50, 33);
  assert.equal(plan({ carrier: close, defenders: withMate(striker) }).primaryPresserId, 10);
  assert.equal(
    plan({ carrier: close, defenders: withMate({ 10: { ...striker[10], ...STAY } }) }).primaryPresserId,
    10,
  );
  // 12 units from him, a midfielder 13.4 away: without the instruction he goes, with it the midfielder does.
  const far = attacker(101, "CB", 50, 28);
  assert.equal(plan({ carrier: far, defenders: withMate(striker) }).primaryPresserId, 10);
  assert.equal(
    plan({ carrier: far, defenders: withMate({ 10: { ...striker[10], ...STAY } }) }).primaryPresserId,
    7,
  );
  // The number itself: + 8 beyond 9 units, on top of whatever his other instructions cost.
  const situation = { predictedCarrier: { x: 50, y: 28 } };
  const me = { position: { x: 50, y: 40 }, stamina: 100 };
  assert.equal(mi.getInstructionSupportCost({ ...me, ...STAY }, situation), B.stayForwardFarCost);
  assert.equal(mi.getInstructionSupportCost({ ...me, position: { x: 50, y: 37 }, ...STAY }, situation), 0);
  assert.equal(mi.getInstructionSupportCost({ ...me, ...BACK }, situation), 0);
  assert.equal(mi.getInstructionSupportCost(me, situation), 0);
  assert.equal(
    mi.getInstructionPresserCost(
      { ...me, instructions: { defensiveSupport: "stay_forward", pressing: "press_more" } },
      situation,
    ),
    B.stayForwardFarCost - B.pressUnits,
  );
  assert.equal(mi.getInstructionPresserCost({ ...me, instructions: { pressing: "press_more" } }, situation), 0 - B.pressUnits);
  assert.equal(mi.getInstructionPresserCost(me, situation), 0);
});

test("DS2: the same cost keeps him from being the cover or the interceptor", () => {
  // Cover (11.1 M11): the right winger is the nearest to the cover spot behind the presser.
  const carrier = attacker(101, "LM", 70, 52);
  const wingerAt = (x, y) => (orders) =>
    eleven(orders).map((player) =>
      player.id === 11
        ? { ...player, position: { x, y } }
        : player.id === 7
          ? { ...player, position: { x: 69, y: 54 } }
          : player,
    );
  const wingerNear = wingerAt(67, 59);
  const plainCover = plan({ carrier, defenders: wingerNear({}) });
  assert.equal(plainCover.primaryPresserId, 7, "fixture: the midfielder presses");
  assert.equal(plainCover.coverPlayerId, 11);
  assert.equal(plan({ carrier, defenders: wingerNear({ 11: STAY }) }).coverPlayerId, 11, "within 9 units he still covers");
  const wingerFar = wingerAt(78, 61);
  const farPlain = plan({ carrier, defenders: wingerFar({}) });
  const farOrdered = plan({ carrier, defenders: wingerFar({ 11: STAY }) });
  assert.equal(farPlain.coverPlayerId, 11, "fixture: without the instruction the winger covers from 12 units");
  assert.notEqual(farOrdered.coverPlayerId, 11);

  // Interceptor: a loose ball in midfield (no high press, 11.1 X1), 12 units from the striker,
  // 15 from the nearest midfielder.
  const loose = (orders, strikerY) =>
    plan({
      carrier: null,
      ball: { position: { x: 50, y: 40 }, velocity: { x: 0, y: 0 }, ownerPlayerId: null, intendedReceiverId: null, isLoose: true },
      defenders: eleven(orders).map((player) =>
        player.id === 10
          ? { ...player, position: { x: 50, y: strikerY } }
          : player.id === 8
            ? { ...player, position: { x: 50, y: 55 } }
            : player,
      ),
    });
  const interceptor = (result) =>
    [...result.responsibilities.values()].find((item) => item.preferredState === "Intercept")?.defenderId;
  assert.deepEqual(loose({}, 52).secondaryPresserIds, [], "fixture: nobody is sent to press");
  assert.equal(interceptor(loose({}, 52)), 10);
  assert.equal(interceptor(loose({ 10: STAY }, 52)), 8);
  assert.equal(interceptor(loose({ 10: STAY }, 48)), 10, "a loose ball next to him is his (việc dễ, ai cũng làm)");
});

test("DS3: right after losing the ball he hunts it only within 9 units and is never sent back", () => {
  // The ball was lost high up the pitch a moment ago; the CAM presses, a second player helps (11.1 X1).
  const lost = (orders, strikerY) =>
    plan({
      carrier: attacker(101, "CB", 50, 30),
      previous: "home",
      ticks: 2,
      defenders: eleven(orders).map((player) =>
        player.id === 10
          ? { ...player, position: { x: 50, y: strikerY } }
          : player.id === 8
            ? { ...player, position: { x: 50, y: 33 } }
            : player,
      ),
    });
  assert.deepEqual(lost({}, 41).secondaryPresserIds, [10], "fixture: 11 units away he is the second presser");
  assert.deepEqual(lost({ 10: STAY }, 41).secondaryPresserIds.includes(10), false);
  assert.deepEqual(lost({ 10: STAY }, 38).secondaryPresserIds, [10], "8 units: he joins in");
  assert.equal(mi.joinsSecondPress(STAY, 9), true);
  assert.equal(mi.joinsSecondPress(STAY, 9.1), false);
  assert.equal(mi.joinsSecondPress(BACK, 30), true);
  assert.equal(mi.joinsSecondPress({}, 30), true);

  // A team that retreats after losing the ball (no safe counter-press): everybody else goes back, he waits.
  const retreating = plan({
    carrier: attacker(101, "CM", 50, 62),
    previous: "home",
    ticks: 1,
    extra: { counterPress: 0.1 },
    defenders: eleven({ 10: STAY, 9: STAY }),
  });
  assert.equal(retreating.situation.phase, "retreat");
  for (const id of [9, 10]) {
    assert.equal(job(retreating, id).preferredState, "HoldShape");
    near(depth(job(retreating, id).target), 60 - 1.5);
  }
  assert.equal(job(retreating, 11).preferredState, "Retreat", "the winger without the instruction goes back");
});

test("DS5: a man down, protecting a lead, the ball in his own box: he still stays up", () => {
  const tenMen = eleven({ 10: STAY }, 10).filter((player) => player.id !== 7);
  const result = plan({
    carrier: attacker(101, "ST", 48, 86),
    defenders: tenMen,
    // What the match flow does to a side that protects a lead with ten men: deep, compact, no risk.
    extra: { defensiveLine: 0.1, compactness: 0.95, pressingIntensity: 0.3, riskTolerance: 0.1 },
  });
  assert.equal(job(result, 10).preferredState, "HoldShape");
  near(depth(job(result, 10).target), 60 - 1.5);
  // The utility scoring keeps him there too.
  const whole = runDefensiveUtilityAi(
    { ...result.situation },
    () => 0.5,
  );
  const mine = whole.assignments.find((item) => item.defenderId === 10);
  assert.equal(mine.state, "HoldShape");
  near(depth(mine.target), 60 - 1.5, "the selected target", 0.01);
});

// ─── DS6 – DS8: `come_back` ──────────────────────────────────────────────────

test("DS6: a striker told to come back stands 6 units in front of the midfield line", () => {
  const carrier = attacker(101, "CM", 30, 60);
  const plain = plan({ carrier });
  const ordered = plan({ carrier, defenders: eleven({ 10: BACK }) });
  const spot = job(ordered, 10).target;
  near(depth(spot), ordered.block.midfieldDepth + B.comeBackStrikerAhead);
  near(spot.x, job(plain, 10).target.x, "his own lane, as without the instruction");
  assert.ok(depth(job(plain, 10).target) - depth(spot) >= 6, "clearly deeper than without it");
  // Never higher than his normal spot: with the block far up the pitch nothing changes.
  const highBlock = (orders) => plan({ carrier: attacker(101, "GK", 50, 8), attackers: [attacker(202, "CB", 44, 20)], defenders: eleven(orders, 40) });
  assert.ok(depth(job(highBlock({ 10: BACK }), 10).target) <= depth(job(highBlock({}), 10).target));
});

test("DS6: a winger told to come back joins the midfield line on his flank, also when the ball is on the other side", () => {
  for (const ballX of [30, 70]) {
    const carrier = attacker(101, "CM", ballX, 62);
    const plain = plan({ carrier });
    const ordered = plan({ carrier, defenders: eleven({ 9: BACK, 11: BACK }) });
    for (const id of [9, 11]) {
      const spot = job(ordered, id).target;
      assert.equal(job(ordered, id).preferredState, "HoldShape", `winger ${id}, ball at x ${ballX}`);
      near(depth(spot), ordered.block.midfieldDepth, `winger ${id}, ball at x ${ballX}`);
      near(spot.x, ordered.block.slots.get(id).x, `winger ${id}: his own flank`);
      assert.ok((spot.x < 50) === (id === 9), `winger ${id}: his own flank`);
    }
    // Without it only the ball-side winger drops in (25.10); the far one waits up the pitch.
    const farId = ballX < 50 ? 11 : 9;
    assert.ok(
      depth(job(plain, farId).target) > depth(job(ordered, farId).target) + 6,
      `far winger ${farId}: without the instruction he stays up`,
    );
  }
});

test("DS6: a CAM told to come back is one of the midfield line", () => {
  const carrier = attacker(101, "LM", 22, 50);
  const plain = plan({ carrier });
  const ordered = plan({ carrier, defenders: eleven({ 8: BACK }) });
  assert.equal(plain.block.slots.get(8).unit, "attacking");
  assert.equal(ordered.block.slots.get(8).unit, "midfield");
  // Three in the line now, evenly spaced, him in the middle (his home x is between the two others).
  const xs = [6, 8, 7].map((id) => ordered.block.slots.get(id).x);
  near(xs[1] - xs[0], xs[2] - xs[1]);
  assert.ok(xs[1] - xs[0] > 8);
  assert.equal(job(ordered, 8).preferredState, "HoldShape");
  near(depth(job(ordered, 8).target), ordered.block.midfieldDepth);
  near(depth(job(plain, 8).target), plain.block.midfieldDepth + MIDFIELD_ROLE_DEFENDING.amAheadOfLine);
});

test("DS6: right after losing the ball a CAM told to come back does not wait as the outlet (27.2 R19)", () => {
  const countered = (orders) =>
    plan({
      carrier: attacker(101, "CM", 50, 55),
      previous: "home",
      ticks: 4,
      extra: { counterPress: 0.1 },
      // Their back line far from his zone, so no opponent is his to mark.
      attackers: awayBack(70),
      defenders: eleven(orders).map((player) => (player.id === 8 ? { ...player, position: { x: 50, y: 49 } } : player)),
    });
  const plain = countered({});
  assert.match(job(plain, 8).reason, /outlet/);
  assert.equal(job(plain, 8).preferredState, "HoldShape");
  const ordered = countered({ 8: BACK });
  assert.doesNotMatch(job(ordered, 8).reason, /outlet/);
  assert.equal(job(ordered, 8).preferredState, "Retreat");
  // He heads for the line; in the first moments at the jog every AM recovers with (27.2 R19).
  near(depth(job(plain, 8).target), 47);
  near(depth(job(ordered, 8).target), 47 - MIDFIELD_ROLE_DEFENDING.amJogStep);
});

test("DS7: a forward told to come back marks in his zone like a midfielder (M14 lifted for him only)", () => {
  // An opponent between the lines, right beside the striker's dropped spot; the midfielders are far from him.
  const carrier = attacker(101, "LM", 26, 56);
  const between = attacker(102, "CM", 52, 52);
  const withStrikerDeep = (orders) =>
    eleven(orders).map((player) => (player.id === 10 ? { ...player, position: { x: 52, y: 54 } } : player));
  const attackers = [...awayBack(), between];
  const plain = plan({ carrier, attackers, defenders: withStrikerDeep({}) });
  const ordered = plan({ carrier, attackers, defenders: withStrikerDeep({ 10: BACK }) });
  assert.notEqual(marksOf(plain, 102)[0]?.defenderId, 10, "M14: forwards never mark");
  assert.equal(marksOf(ordered, 102)[0]?.defenderId, 10);
  // The other striker of a front two keeps the exception.
  const two = withStrikerDeep({ 10: BACK }).map((player) =>
    player.id === 8 ? { ...player, role: "ST", position: { x: 53, y: 53 }, homePosition: { x: 56, y: 22 } } : player,
  );
  assert.equal(marksOf(plan({ carrier, attackers, defenders: two }), 102)[0]?.defenderId, 10);
});

test("DS8: tired, he comes back less far; with no legs left he plays as without the instruction", () => {
  const carrier = attacker(101, "CM", 30, 60);
  const at = (stamina, orders) =>
    plan({
      carrier,
      defenders: eleven(
        Object.fromEntries([8, 9, 10].map((id) => [id, { stamina, ...(orders ? BACK : {}) }])),
      ),
    });
  const fresh = at(100, true);
  const normal = at(100, false);
  // Stamina 35 → effort 0.5: half-way between the normal spot and the dropped one (striker and winger).
  const tired = at(35, true);
  for (const id of [9, 10]) {
    near(job(tired, id).target.y, (job(normal, id).target.y + job(fresh, id).target.y) / 2, `player ${id}`, 0.6);
    assert.ok(depth(job(tired, id).target) > depth(job(fresh, id).target));
  }
  // The CAM is still in the line but hangs half of his usual 9.5 units in front of it.
  assert.equal(tired.block.slots.get(8).unit, "midfield");
  near(depth(job(tired, 8).target) - tired.block.midfieldDepth, MIDFIELD_ROLE_DEFENDING.amAheadOfLine / 2, "CAM", 0.6);
  // Stamina 25 and below: no extra work at all (PI6): the same jobs as three players without the instruction.
  for (const stamina of [25, 12]) {
    const empty = at(stamina, true);
    const plain = at(stamina, false);
    assert.equal(empty.block.slots.get(8).unit, "attacking");
    for (const id of [8, 9, 10]) assert.deepEqual(job(empty, id), job(plain, id), `player ${id} at stamina ${stamina}`);
  }
});

test("DS1 / DS6: the spot itself, for both sides of the pitch", () => {
  const context = {
    normal: { x: 52, y: 30 },
    ball: { x: 80, y: 70 },
    onsideY: 96 - 58.5,
    midfieldDepth: 39,
    slotX: 24,
    attackingAhead: 9.5,
  };
  const me = (role, support, side = "home", stamina = 100) => ({
    role,
    side,
    stamina,
    homePosition: { x: 50, y: side === "home" ? 22 : 78 },
    instructions: support ? { defensiveSupport: support } : undefined,
  });
  assert.deepEqual(mi.getDefensiveSupportShape(me("ST", "stay_forward"), context), { x: 50 + 30 * 0.12, y: 96 - 58.5 });
  assert.deepEqual(mi.getDefensiveSupportShape(me("ST", "come_back"), context), { x: 52, y: 96 - 45 });
  assert.deepEqual(mi.getDefensiveSupportShape(me("LW", "come_back"), context), { x: 24, y: 96 - 39 });
  assert.deepEqual(mi.getDefensiveSupportShape(me("CAM", "come_back"), context), context.normal);
  assert.equal(mi.getDefensiveSupportShape(me("ST", null), context), context.normal);
  assert.equal(mi.getDefensiveSupportShape(me("ST", "come_back", "home", 20), context), context.normal);
  // Away defends y = 4: the same depths from the other goal line.
  const turned = { ...context, normal: { x: 48, y: 70 }, ball: { x: 20, y: 30 }, onsideY: 4 + 58.5 };
  assert.deepEqual(mi.getDefensiveSupportShape(me("ST", "stay_forward", "away"), turned), { x: 50 - 30 * 0.12, y: 4 + 58.5 });
  assert.deepEqual(mi.getDefensiveSupportShape(me("ST", "come_back", "away"), turned), { x: 48, y: 4 + 45 });
  // The halfway line is the floor of DS1 whatever the engine hands over.
  assert.equal(mi.getDefensiveSupportShape(me("ST", "stay_forward"), { ...context, onsideY: 96 - 30 }).y, 50);
});

// ─── PI1 inside the defensive AI ─────────────────────────────────────────────

test("PI1: instructions that do nothing without the ball leave the whole plan as it was; nothing random is drawn", () => {
  const carrier = attacker(101, "CM", 62, 66);
  const attackers = [...awayBack(), attacker(102, "ST", 50, 74, { x: 0, y: 4 }), attacker(103, "LW", 24, 60)];
  const realRandom = Math.random;
  Math.random = () => {
    throw new Error("the defensive AI drew a random number");
  };
  try {
    const plain = plan({ carrier, attackers });
    const others = plan({
      carrier,
      attackers,
      defenders: eleven(
        Object.fromEntries(
          [2, 3, 6, 8, 9, 10].map((id) => [id, { instructions: { shooting: "more", passing: "risky", dribbling: "less" } }]),
        ),
      ),
    });
    assert.deepEqual([...others.responsibilities], [...plain.responsibilities]);
    assert.deepEqual([...others.block.slots], [...plain.block.slots]);
    assert.equal(others.primaryPresserId, plain.primaryPresserId);
    assert.equal(others.coverPlayerId, plain.coverPlayerId);
    // An explicit `instructions: undefined` is a player without instructions too.
    const blank = plan({ carrier, attackers, defenders: eleven({ 9: { instructions: undefined }, 10: { instructions: undefined } }) });
    assert.deepEqual([...blank.responsibilities], [...plain.responsibilities]);
  } finally {
    Math.random = realRandom;
  }
});

// ─── MM3 – MM15: `man` ───────────────────────────────────────────────────────

/** A man-marking order already resolved to opponent `targetId` (MM1 happens at kick-off). */
const MAN = (targetId, extra = {}) => ({
  ...extra,
  instructions: { marking: "man", markTarget: { by: "star" }, ...extra.instructions },
  markTargetId: targetId,
});
/** `distance` units from `point` toward `toward`. */
const toward = (point, to, distance) => {
  const length = Math.hypot(to.x - point.x, to.y - point.y);
  return { x: point.x + ((to.x - point.x) / length) * distance, y: point.y + ((to.y - point.y) / length) * distance };
};
const OUR_GOAL = { x: 50, y: 96 };
const samePoint = (actual, expected, message) => {
  near(actual.x, expected.x, `${message ?? ""} (x)`);
  near(actual.y, expected.y, `${message ?? ""} (y)`);
};
/** A carrier nobody is near enough to press: their centre-back deep in his own half. */
const farCarrier = () => attacker(101, "CB", 50, 12);

test("MM3 / MM4: a working order puts the marker goal side of his man, 1.6 – 2.6 units off by his marking", () => {
  const carrier = attacker(101, "CM", 30, 50);
  const man = attacker(102, "ST", 56, 62);
  const attackers = [...awayBack(), man];
  const at = (marking, stamina = 100) =>
    plan({ carrier, attackers, defenders: eleven({ 4: MAN(102, { stamina, stats: { marking } }) }) });
  const best = job(at(95), 4);
  assert.equal(best.preferredState, "MarkOpponent");
  assert.equal(best.opponentId, 102);
  assert.equal(best.priority, B.markJobPriority);
  assert.match(best.reason, /coach's order/);
  samePoint(best.target, toward(man.position, OUR_GOAL, 1.6), "the best marker");
  samePoint(job(at(75), 4).target, toward(man.position, OUR_GOAL, 2.1), "an average marker");
  samePoint(job(at(55), 4).target, toward(man.position, OUR_GOAL, 2.6), "a poor marker");
  // Tired (PI6) he stands further off: up to 1.5 units at stamina 25 and below.
  samePoint(job(at(95, 35), 4).target, toward(man.position, OUR_GOAL, 1.6 + 0.75), "tired");
  samePoint(job(at(95, 20), 4).target, toward(man.position, OUR_GOAL, 1.6 + 1.5), "empty");
  // Anybody but the keeper can be given a man (MM2), a striker too.
  const sitter = attacker(103, "CDM", 48, 30);
  const striker = plan({ carrier, attackers: [...awayBack(), sitter], defenders: eleven({ 10: MAN(103) }) });
  assert.equal(job(striker, 10).opponentId, 103);
  samePoint(job(striker, 10).target, toward(sitter.position, OUR_GOAL, 1.6), "a striker on their holding midfielder");
});

test("MM3 / MM13: no target, or a target who is not on the pitch: the order does nothing", () => {
  const carrier = attacker(101, "CM", 62, 66);
  const attackers = [...awayBack(), attacker(102, "ST", 50, 74, { x: 0, y: 4 }), attacker(103, "LW", 24, 60)];
  const plain = plan({ carrier, attackers });
  for (const targetId of [null, undefined, 999]) {
    const ordered = plan({ carrier, attackers, defenders: eleven({ 4: MAN(targetId), 6: MAN(targetId) }) });
    assert.deepEqual([...ordered.responsibilities], [...plain.responsibilities], `target ${targetId}`);
    assert.equal(ordered.primaryPresserId, plain.primaryPresserId);
    assert.equal(mi.getActiveManMarks(ordered.situation).size, 0);
  }
  // A keeper follows nobody.
  const keeper = plan({ carrier, attackers, defenders: eleven({ 1: MAN(102) }) });
  assert.equal(mi.getActiveManMarks(keeper.situation).size, 0);
});

test("MM5: he reads his man's run ahead by his awareness; a poor reader is a beat late", () => {
  const carrier = attacker(101, "CM", 30, 50);
  const running = (velocity) => attacker(102, "ST", 56, 62, velocity);
  const spot = (awareness, velocity) =>
    job(
      plan({
        carrier,
        attackers: [...awayBack(), running(velocity)],
        defenders: eleven({ 4: MAN(102, { stats: { awareness } }) }),
      }),
      4,
    );
  // Across the pitch at 6 units / s: 0.55 s ahead for the best reader, 0.1925 s for the worst.
  near(mi.getMarkReadAheadSeconds(1), 0.55);
  near(mi.getMarkReadAheadSeconds(0), 0.1925);
  samePoint(spot(100, { x: 6, y: 0 }).target, toward({ x: 56 + 6 * 0.55, y: 62 }, OUR_GOAL, 1.6), "awareness 100");
  samePoint(spot(0, { x: 6, y: 0 }).target, toward({ x: 56 + 6 * 0.1925, y: 62 }, OUR_GOAL, 1.6), "awareness 0");
  assert.equal(spot(100, { x: 6, y: 0 }).preferredState, "MarkOpponent");
  // A run at our goal is a run to go with.
  assert.equal(spot(100, { x: 0, y: B.markRunSpeed }).preferredState, "TrackRunner");
  assert.equal(spot(100, { x: 0, y: B.markRunSpeed - 0.5 }).preferredState, "MarkOpponent");
  assert.equal(spot(100, { x: 0, y: -6 }).preferredState, "MarkOpponent", "running away from our goal");
});

test("MM6: his man has the ball: he is the first candidate to press, but the costs are still compared", () => {
  const man = attacker(102, "ST", 56, 62);
  const withMate = (orders, mateY) =>
    plan({
      carrier: man,
      // The holding midfielder is busy on the other side of the pitch.
      defenders: eleven(orders).map((player) =>
        player.id === 7
          ? { ...player, position: { x: 57, y: mateY } }
          : player.id === 6
            ? { ...player, position: { x: 30, y: 57 } }
            : player,
      ),
    });
  // A midfielder 12 units from the carrier, the marker 8 away on his line: without the order the midfielder goes.
  assert.equal(withMate({}, 50).primaryPresserId, 7, "fixture");
  const pressing = withMate({ 4: MAN(102) }, 50);
  assert.equal(pressing.primaryPresserId, 4);
  assert.equal(job(pressing, 4).preferredState, "PressBall");
  assert.equal(mi.getManMarkPressUnits(pressing.situation.defenders[3], pressing.situation), 0 - B.markCarrierPressUnits);
  // A team-mate far nearer than that still presses; the marker covers his man goal side.
  const covering = withMate({ 4: MAN(102) }, 59);
  assert.equal(covering.primaryPresserId, 7);
  assert.equal(job(covering, 4).opponentId, 102);
  assert.match(job(covering, 4).reason, /man-marks/);
  samePoint(job(covering, 4).target, toward(man.position, OUR_GOAL, 1.6), "goal side of the carrier");
});

test("MM7: each line follows its man only so deep, with 4 units of hysteresis", () => {
  const works = (role, targetDepth, wasActive) =>
    mi.getActiveManMarks({
      defenders: [{ ...defender(4, role, 50, 60), ...MAN(102), ...(wasActive ? { markWasActive: true } : {}) }],
      attackers: [attacker(102, "ST", 50, 96 - targetDepth)],
    }).size === 1;
  for (const [role, leash] of [["CB", 58], ["RB", 58], ["CDM", 78], ["CM", 78], ["CAM", 78], ["LW", 90], ["ST", 90]]) {
    assert.equal(works(role, leash - 4, false), true, `${role}: picked up 4 units inside the leash`);
    assert.equal(works(role, leash - 3.5, false), false, `${role}: not picked up at the edge`);
    assert.equal(works(role, leash, true), true, `${role}: kept up to the leash`);
    assert.equal(works(role, leash + 0.5, true), false, `${role}: let go beyond it`);
  }
  // Away defends y = 4: the same depths from the other goal line.
  const away = mi.getActiveManMarks({
    defenders: [{ ...defender(4, "CB", 50, 40), side: "away", ...MAN(102) }],
    attackers: [attacker(102, "ST", 50, 4 + 54)],
  });
  assert.equal(away.size, 1);
  // Out of the leash he is a zonal defender again: the whole plan is the one without the order.
  const carrier = attacker(101, "CM", 30, 50);
  const falseNine = [...awayBack(), attacker(102, "ST", 52, 96 - 60)];
  const plain = plan({ carrier, attackers: falseNine });
  const ordered = plan({ carrier, attackers: falseNine, defenders: eleven({ 4: MAN(102) }) });
  assert.deepEqual([...ordered.responsibilities], [...plain.responsibilities]);
  // What the engine hands over as "followed last frame": last frame's job was his man.
  const lineup = { instructions: { marking: "man" }, markTargetId: 102 };
  assert.deepEqual(mi.getDefenderInstructionFields({ ...lineup, defensiveAssignment: { opponentId: 102 } }), {
    ...lineup,
    markWasActive: true,
  });
  assert.deepEqual(mi.getDefenderInstructionFields({ ...lineup, defensiveAssignment: { opponentId: 7 } }), lineup);
  assert.deepEqual(mi.getDefenderInstructionFields({ ...lineup, defensiveAssignment: null }), lineup);
  assert.deepEqual(mi.getDefenderInstructionFields({ defensiveAssignment: { opponentId: 102 } }), {});
});

test("MM8: a man beyond the line: the marker reads the offside line with a chance from his awareness", () => {
  // The rest of the line stands at depth 26; his man lurks 6 units beyond it, the ball is elsewhere.
  const carrier = attacker(101, "CM", 30, 50);
  const lurking = attacker(102, "ST", 56, 76);
  const held = (awareness, tick) => {
    const mine = job(
      plan({
        carrier,
        attackers: [...awayBack(), lurking],
        defenders: eleven({ 4: MAN(102, { stats: { awareness } }) }),
        tick,
      }),
      4,
    );
    assert.equal(mine.opponentId, 102);
    const holds = /holds the offside line/.test(mine.reason);
    // A good read: level with the rest of the line. A bad one: goal side of his man, who is now onside.
    if (holds) near(depth(mine.target), 26, `tick ${tick}`);
    else samePoint(mine.target, toward(lurking.position, OUR_GOAL, 1.6), `tick ${tick}`);
    return holds;
  };
  const share = (awareness) => {
    let count = 0;
    for (let tick = 1; tick <= 400; tick += 1) count += held(awareness, tick) ? 1 : 0;
    return count / 400;
  };
  near(mi.getMarkOffsideReadChance(1), 0.95);
  near(mi.getMarkOffsideReadChance(0), 0.55);
  near(share(100), 0.95, "awareness 100", 0.05);
  near(share(0), 0.55, "awareness 0", 0.08);
  // The same tick gives the same read (nothing is drawn from a random stream).
  assert.equal(held(0, 77), held(0, 77));
  // A man level with the line is simply marked.
  const level = attacker(102, "ST", 56, 71);
  for (let tick = 1; tick <= 40; tick += 1) {
    const mine = job(plan({ carrier, attackers: [...awayBack(), level], defenders: eleven({ 4: MAN(102, { stats: { awareness: 0 } }) }), tick }), 4);
    assert.doesNotMatch(mine.reason, /offside/);
  }
  // The pass is on its way to him: no offside to read, a midfielder with the order goes with him.
  for (let tick = 1; tick <= 40; tick += 1) {
    const result = plan({
      carrier: null,
      ball: { position: { x: 56, y: 76 }, velocity: { x: 0, y: 9 }, ownerPlayerId: null, intendedReceiverId: 102, isLoose: false },
      attackers: [...awayBack(), lurking],
      defenders: eleven({ 7: MAN(102) }),
      tick,
    });
    assert.match(job(result, 7).reason, /man-marks/);
    samePoint(job(result, 7).target, toward(lurking.position, OUR_GOAL, 1.6), `tick ${tick}`);
  }
});

test("MM9: the ball comes first: he may leave his man to press at + 2 units; the ball over the top and the loose ball are not his man's business", () => {
  const elsewhere = attacker(102, "CM", 30, 40);
  const carrier = attacker(101, "CM", 60, 52);
  const withWinger = (orders, wingerX) =>
    plan({
      carrier,
      attackers: [...awayBack(), elsewhere],
      defenders: eleven(orders).map((player) => (player.id === 11 ? { ...player, position: { x: wingerX, y: 53 } } : player)),
    });
  // The carrier is in his zone and nobody else is near: he presses, with or without the order.
  assert.equal(withWinger({}, 78).primaryPresserId, 7, "fixture");
  const leaves = withWinger({ 7: MAN(102) }, 78);
  assert.equal(leaves.primaryPresserId, 7);
  assert.equal(job(leaves, 7).preferredState, "PressBall");
  assert.equal(mi.getManMarkPressUnits(leaves.situation.defenders[6], leaves.situation), B.markLeaveTargetUnits);
  // A team-mate about as near (within the 2 units): he goes, the marker stays with his man.
  assert.equal(withWinger({}, 66).primaryPresserId, 7, "fixture: without the order the midfielder is the nearer one");
  const stays = withWinger({ 7: MAN(102) }, 66);
  assert.equal(stays.primaryPresserId, 11);
  assert.equal(job(stays, 7).opponentId, 102);
  assert.match(job(stays, 7).reason, /man-marks/);

  // The second presser pays the same 2 units.
  const order = { defenders: [{ ...defender(7, "CM", 57, 57), ...MAN(102) }], attackers: [elsewhere, carrier] };
  assert.equal(mi.getInstructionSecondPressCost(order.defenders[0], { ...order, carrier }), B.markLeaveTargetUnits);
  assert.equal(mi.getInstructionSecondPressCost(order.defenders[0], { ...order, carrier: elsewhere }), 0);
  assert.equal(mi.getInstructionSecondPressCost(defender(7, "CM", 57, 57), { ...order, carrier }), 0);

  // 11.1 X6: a ball over the top to another forward: the marking centre-back turns and chases like anyone.
  const over = plan({
    carrier: null,
    ball: { position: { x: 60, y: 78 }, velocity: { x: 0, y: 9 }, ownerPlayerId: null, intendedReceiverId: 103, isLoose: false },
    attackers: [...awayBack(), attacker(102, "ST", 52, 64), attacker(103, "RW", 62, 72)],
    defenders: eleven({ 4: MAN(102) }),
  });
  assert.match(job(over, 4).reason, /runner behind the line/);
  assert.equal(job(over, 4).opponentId, 103);
  // A loose ball next to him: he goes for it.
  const loose = plan({
    carrier: null,
    ball: { position: { x: 59, y: 66 }, velocity: { x: 0, y: 0 }, ownerPlayerId: null, intendedReceiverId: null, isLoose: true },
    attackers: [...awayBack(), attacker(102, "ST", 52, 64)],
    defenders: eleven({ 4: MAN(102) }),
  });
  assert.equal(job(loose, 4).preferredState, "Intercept");
});

test("MM10: a man marked by order is not marked by the zones as well, and his marker is nobody's cover, filler or screen", () => {
  // Their striker is the next pass in the right centre-back's zone.
  const carrier = attacker(101, "CM", 30, 60);
  const man = attacker(102, "ST", 55, 66);
  const attackers = [...awayBack(), man];
  const plain = plan({ carrier, attackers });
  assert.deepEqual(marksOf(plain, 102).map((item) => item.defenderId), [4], "fixture: the zone's owner marks him");
  const ordered = plan({ carrier, attackers, defenders: eleven({ 7: MAN(102) }) });
  assert.deepEqual(marksOf(ordered, 102).map((item) => item.defenderId), [7]);
  assert.notEqual(job(ordered, 4).opponentId, 102, "the centre-back keeps his slot");

  // Cover (11.1 M11): the winger nearest to the cover spot has a man of his own.
  const wide = attacker(101, "LM", 70, 52);
  const hisMan = attacker(103, "LB", 84, 56);
  const shaped = (orders) =>
    eleven(orders).map((player) =>
      player.id === 11
        ? { ...player, position: { x: 67, y: 59 } }
        : player.id === 7
          ? { ...player, position: { x: 69, y: 54 } }
          : player,
    );
  const covered = plan({ carrier: wide, attackers: [...awayBack(), hisMan], defenders: shaped({}) });
  assert.equal(covered.coverPlayerId, 11, "fixture");
  const marking = plan({ carrier: wide, attackers: [...awayBack(), hisMan], defenders: shaped({ 11: MAN(103) }) });
  assert.notEqual(marking.coverPlayerId, 11);
  assert.equal(job(marking, 11).opponentId, 103);

  // Screen (11.1 X7): the holding midfielder would screen the pass into their striker's feet.
  const deep = farCarrier();
  const front = [attacker(201, "GK", 50, 6), attacker(203, "CB", 40, 16), attacker(104, "ST", 52, 64), attacker(105, "CM", 40, 50)];
  const screening = plan({ carrier: deep, attackers: front });
  assert.match(job(screening, 6).reason, /screen/, "fixture");
  const busy = plan({ carrier: deep, attackers: front, defenders: eleven({ 6: MAN(105) }) });
  assert.match(job(busy, 6).reason, /man-marks/);
  assert.equal(job(busy, 6).opponentId, 105);
});

test("MM11: the slot he leaves is really empty: the block keeps it, and a dragged centre-back's hole is the holding midfielder's (27.2 R20)", () => {
  const deep = farCarrier();
  const falseNine = attacker(102, "ST", 58, 44);
  const attackers = [attacker(201, "GK", 50, 6), attacker(203, "CB", 40, 16), falseNine];
  const plain = plan({ carrier: deep, attackers });
  const ordered = plan({ carrier: deep, attackers, defenders: eleven({ 4: MAN(102) }) });
  assert.deepEqual([...ordered.block.slots], [...plain.block.slots], "nobody shuffles across");
  assert.equal(job(ordered, 4).opponentId, 102);
  assert.ok(depth(job(ordered, 4).target) - ordered.block.lineDepth >= MIDFIELD_ROLE_DEFENDING.centreBackPulledAhead);
  assert.doesNotMatch(job(plain, 6).reason, /fills the gap/);
  assert.match(job(ordered, 6).reason, /fills the gap/);
  // The other defenders hold their own slots.
  for (const id of [2, 3, 5]) assert.deepEqual(job(ordered, id), job(plain, id), `defender ${id}`);
});

test("MM12: two orders on one man: the first goal side, the second on the ball's side, 2.2 units off", () => {
  const carrier = attacker(101, "CM", 30, 60);
  const man = attacker(102, "ST", 55, 66);
  const result = plan({ carrier, attackers: [...awayBack(), man], defenders: eleven({ 6: MAN(102), 7: MAN(102), 8: MAN(102) }) });
  const orders = mi.getActiveManMarks(result.situation);
  assert.deepEqual([...orders.values()], [
    { markerId: 6, targetId: 102, second: false },
    { markerId: 7, targetId: 102, second: true },
  ]);
  samePoint(job(result, 6).target, toward(man.position, OUR_GOAL, 1.6), "first marker");
  samePoint(job(result, 7).target, toward(man.position, carrier.position, B.doubleMarkBallSide), "second marker");
  assert.match(job(result, 7).reason, /second marker/);
  assert.deepEqual(marksOf(result, 102).map((item) => item.defenderId), [6, 7]);
  // A third order on the same man does not work (PI10 / MM1).
  assert.notEqual(job(result, 8).opponentId, 102);
});

test("MM15: with `stay_forward` the man order wins while it works; out of the leash `stay_forward` decides", () => {
  const carrier = attacker(101, "CM", 70, 70);
  const both = { instructions: { defensiveSupport: "stay_forward" } };
  const sitterAt = (targetDepth) => attacker(103, "CDM", 48, 96 - targetDepth);
  const working = plan({ carrier, attackers: [...awayBack(), sitterAt(64)], defenders: eleven({ 10: MAN(103, both) }) });
  assert.equal(job(working, 10).opponentId, 103);
  assert.match(job(working, 10).reason, /man-marks/);
  const me = working.situation.defenders[9];
  assert.equal(mi.getInstructionSupportCost(me, working.situation), 0, "no stay-forward cost while he marks");
  assert.equal(mi.joinsSecondPress(me, 30, working.situation), true);
  // Their sitter drops beyond the striker's leash (90, picked up at 86): he waits up the pitch again.
  const waiting = plan({ carrier, attackers: [...awayBack(), sitterAt(88)], defenders: eleven({ 10: MAN(103, both) }) });
  assert.match(job(waiting, 10).reason, /stays forward/);
  near(depth(job(waiting, 10).target), 88 - 1.5, "level with their second-last player: the sitter himself");
  const idle = waiting.situation.defenders[9];
  assert.equal(mi.getInstructionSupportCost(idle, waiting.situation), B.stayForwardFarCost);
  assert.equal(mi.joinsSecondPress(idle, 30, waiting.situation), false);
});

test("MM5 / IT: keeping up with his man is a reason to run fast, and the order costs stamina only while it works", () => {
  const me = { side: "home", stamina: 100, ...MAN(102) };
  const ball = { x: 50, y: 50 };
  const spot = { x: 50, y: 62 };
  const opponentsWith = (target) => [{ userPlayerId: 7, x: 10, y: 10 }, { userPlayerId: 102, ...target }];
  const chase = (assignment, target, moveTarget = { ...spot }) =>
    mi.getManMarkChase(me, { assignment, moveTarget, opponents: opponentsWith(target), ball });
  const marking = { opponentId: 102, state: "MarkOpponent", target: spot };
  // Within 25 m of the ball (10 units along the pitch = 10.5 m): in the play.
  assert.equal(chase(marking, { x: 50, y: 60, vy: 0 }), "primary");
  assert.equal(chase({ ...marking, state: "TrackRunner" }, { x: 50, y: 60, vy: 0 }), "primary");
  // Far from the ball: a secondary reason, unless he runs at our goal.
  assert.equal(chase(marking, { x: 50, y: 90, vy: 0 }), "secondary");
  assert.equal(chase(marking, { x: 50, y: 90, vy: B.markRunSpeed }), "primary");
  assert.equal(chase(marking, { x: 50, y: 90, vy: -6 }), "secondary");
  // Not his man, another job this frame, no job, no order.
  assert.equal(chase({ ...marking, opponentId: 7 }, { x: 50, y: 60 }), null);
  assert.equal(chase({ ...marking, state: "HoldShape" }, { x: 50, y: 60 }), null);
  assert.equal(chase(null, { x: 50, y: 60 }), null);
  const plain = { assignment: marking, moveTarget: spot, opponents: opponentsWith({ x: 50, y: 60 }), ball };
  assert.equal(mi.getManMarkChase({ side: "home" }, plain), null);
  assert.equal(mi.getManMarkChase({ side: "home", instructions: { marking: "tight" } }, plain), null);

  // 25.36: the pace decision. His spot is 1.5 frames of jogging away, the ball 40 m from him.
  const pace = (markChase, targetMeters) =>
    getInvolvedPace({
      onAttack: false,
      aiState: "MARK_MAN",
      ballMeters: 40,
      isIntendedReceiver: false,
      isPress: false,
      runType: null,
      sprintingBack: false,
      stamina: 90,
      workRate: 1,
      random: () => 0,
      running: false,
      targetMeters,
      jogReachMeters: 1,
      markChase,
    }).pace;
  assert.equal(pace(undefined, 1.5), null, "a zonal marker keeps his gait");
  assert.equal(pace(null, 6), null);
  assert.equal(pace("primary", 1.5), "fast");
  assert.equal(pace("secondary", 1.5), null, "a secondary reason needs a spot further away");
  assert.equal(pace("secondary", 6), "fast");

  // Stamina (IT): × 1.08 while his man is his job this frame, nothing otherwise; MM15 with `stay_forward`.
  const live = { liveBall: true, outOfPossession: true };
  near(mi.getPlayerInstructionStaminaScale(me, { ...live, assignment: marking }), 1.08);
  assert.equal(mi.getPlayerInstructionStaminaScale(me, { ...live, assignment: { opponentId: 7 } }), 1);
  assert.equal(mi.getPlayerInstructionStaminaScale(me, { ...live, assignment: null }), 1);
  assert.equal(mi.getPlayerInstructionStaminaScale(me, live), 1);
  assert.equal(mi.getPlayerInstructionStaminaScale(me, { liveBall: true, outOfPossession: false, assignment: marking }), 1);
  const both = { ...me, instructions: { ...me.instructions, defensiveSupport: "stay_forward" } };
  near(mi.getPlayerInstructionStaminaScale(both, { ...live, assignment: marking }), 1.08);
  near(mi.getPlayerInstructionStaminaScale(both, { ...live, assignment: null }), 0.94);
});

test("MM14 / PI11: when a set-piece spot moves him his man is no reason to run, and a dead ball costs nothing", () => {
  const me = { side: "home", stamina: 100, ...MAN(102) };
  const spot = { x: 50, y: 62 };
  const marking = { opponentId: 102, state: "MarkOpponent", target: spot };
  const context = { assignment: marking, opponents: [{ userPlayerId: 102, x: 50, y: 60, vy: 0 }], ball: { x: 50, y: 50 } };
  assert.equal(mi.getManMarkChase(me, { ...context, moveTarget: { x: 50, y: 62 } }), "primary", "fixture: the job's spot is where he goes");
  // A set-piece spot (or a chase, the wall) moves him this frame: his man is no reason to run.
  assert.equal(mi.getManMarkChase(me, { ...context, moveTarget: { x: 44, y: 88 } }), null);
  assert.equal(mi.getManMarkChase(me, { ...context, moveTarget: { x: 50, y: 62.5 } }), null);
  // The order costs stamina only in live play.
  near(mi.getPlayerInstructionStaminaScale(me, { liveBall: true, outOfPossession: true, assignment: marking }), 1.08);
  assert.equal(mi.getPlayerInstructionStaminaScale(me, { liveBall: false, outOfPossession: true, assignment: marking }), 1);
});

// ─── `tight` ─────────────────────────────────────────────────────────────────

test("IT `tight`: picked as the zonal marker sooner, he stands closer and leaves his zone further", () => {
  const TIGHT = { instructions: { marking: "tight" } };
  // The numbers.
  assert.equal(mi.getInstructionMarkerCost({ ...TIGHT, stamina: 100 }), 0 - B.tightMarkerUnits);
  assert.equal(mi.getInstructionMarkerCost({ ...TIGHT, stamina: 35 }), 0 - B.tightMarkerUnits / 2);
  assert.equal(mi.getInstructionMarkerCost({ ...TIGHT, stamina: 20 }), 0);
  assert.equal(mi.getInstructionMarkerCost({ stamina: 100 }), 0);
  assert.equal(mi.getInstructionMarkerCost({ instructions: { marking: "man" }, stamina: 100 }), 0);
  near(mi.getInstructionMarkDistance({ ...TIGHT, stamina: 100, stats: { marking: 95 } }, 2.6), 1.8);
  near(mi.getInstructionMarkDistance({ ...TIGHT, stamina: 100, stats: { marking: 55 } }, 2.6), 2.6);
  near(mi.getInstructionMarkDistance({ ...TIGHT, stamina: 35, stats: { marking: 95 } }, 2.6), 2.2);
  assert.equal(mi.getInstructionMarkDistance({ stamina: 100, stats: { marking: 95 } }, 2.6), 2.6);
  near(mi.getInstructionMarkTightness({ ...TIGHT, stamina: 100 }, 0.5), 0.75);
  assert.equal(mi.getInstructionMarkTightness({ ...TIGHT, stamina: 100 }, 0.9), 1);
  near(mi.getInstructionMarkTightness({ ...TIGHT, stamina: 35 }, 0.5), 0.625);
  assert.equal(mi.getInstructionMarkTightness({ stamina: 100 }, 0.5), 0.5);

  // In the plan: an opponent between the two centre-backs' zones, a little nearer the left one's.
  const carrier = attacker(101, "CM", 30, 60);
  const between = attacker(102, "ST", 46, 66);
  const narrow = (orders) =>
    eleven(orders).map((player) =>
      player.id === 3
        ? { ...player, position: { x: 46, y: 70 } }
        : player.id === 4
          ? { ...player, position: { x: 54, y: 70 } }
          : player,
    );
  const attackers = [...awayBack(), between];
  const plain = plan({ carrier, attackers, defenders: narrow({}) });
  assert.deepEqual(marksOf(plain, 102).map((item) => item.defenderId), [3], "fixture: the left centre-back marks him");
  const ordered = plan({ carrier, attackers, defenders: narrow({ 4: TIGHT }) });
  assert.deepEqual(marksOf(ordered, 102).map((item) => item.defenderId), [4], "the tight marker is picked instead");
  // The same marker with and without it: nearer his opponent with it.
  const loose = job(plan({ carrier, attackers, defenders: narrow({}) }), 3).target;
  const tight = job(plan({ carrier, attackers, defenders: narrow({ 3: TIGHT }) }), 3).target;
  assert.ok(gap(tight, between.position) < gap(loose, between.position) - 0.5, `${gap(tight, between.position)} vs ${gap(loose, between.position)}`);
  // Tired out (PI6) he marks like anyone: the plan is the one without the instruction.
  const spent = plan({ carrier, attackers, defenders: narrow({ 3: { ...TIGHT, stamina: 20 } }) });
  const spentPlain = plan({ carrier, attackers, defenders: narrow({ 3: { stamina: 20 } }) });
  assert.deepEqual(job(spent, 3), job(spentPlain, 3));
});
