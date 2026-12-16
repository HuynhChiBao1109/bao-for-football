require("ts-node/register");

const test = require("node:test");
const assert = require("node:assert/strict");
const {
  DEFENSIVE_ZONE_BALANCE,
  assignDefensiveResponsibilities,
  collectDefensiveSituation,
  evaluateDefensiveThreats,
  getDefensiveBlock,
} = require("../src/modules/match/match-defensive-ai.util.ts");

// Codes refer to logic.md 25.10 (M10–M15) and the counter-attack rules X5–X9.
// The defending side is home: own goal at y = 96, depth = 96 − y.

const tactics = {
  defensiveLine: 0.5,
  pressingIntensity: 0.5,
  compactness: 0.6,
  markingStyle: "hybrid",
  riskTolerance: 0.45,
  counterPress: 0.5,
};

const depth = (point) => 96 - point.y;

function defender(id, role, x, y, home = { x, y }) {
  const quality = 96;
  return {
    id,
    side: "home",
    role,
    position: { x, y },
    velocity: { x: 0, y: 0 },
    homePosition: home,
    stamina: 95,
    currentState: null,
    stats: {
      awareness: quality,
      positioning: quality,
      marking: quality,
      tackling: 78,
      aggression: 72,
      stamina: quality,
      teamwork: quality,
      speed: 76,
      acceleration: 75,
    },
  };
}

function attacker(id, role, x, y, velocity = { x: 0, y: 0 }) {
  return {
    id,
    side: "away",
    role,
    position: { x, y },
    velocity,
    speed: 80,
    ballControl: 78,
    vision: 74,
  };
}

/** 4-3-3 in its slots, the back line at depth `line`. */
function backFour(line = 26) {
  const y = 96 - line;
  return [
    defender(1, "GK", 50, 94),
    defender(2, "LB", 27, y, { x: 18, y: 77 }),
    defender(3, "CB", 42, y, { x: 38, y: 79 }),
    defender(4, "CB", 58, y, { x: 62, y: 79 }),
    defender(5, "RB", 73, y, { x: 82, y: 77 }),
    defender(6, "LCM", 36, y - 13, { x: 31, y: 57 }),
    defender(7, "CM", 50, y - 13, { x: 50, y: 60 }),
    defender(8, "RCM", 64, y - 13, { x: 69, y: 57 }),
    defender(9, "LW", 22, 45, { x: 20, y: 30 }),
    defender(10, "ST", 50, 40, { x: 50, y: 22 }),
    defender(11, "RW", 78, 45, { x: 80, y: 30 }),
  ];
}

function plan({ carrier, attackers = [], defenders = backFour(), ball, ticks = 20, extra = {} }) {
  const situation = collectDefensiveSituation({
    tick: 40,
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
    carrier,
    defenders,
    attackers: [carrier, ...attackers].filter(Boolean),
    tactics: { ...tactics, ...extra },
    latestEvent: null,
  });
  const result = assignDefensiveResponsibilities(situation, evaluateDefensiveThreats(situation));
  return { situation, block: getDefensiveBlock(situation), ...result };
}

const marks = (result, attackerId) =>
  [...result.responsibilities.values()].filter(
    (item) =>
      item.opponentId === attackerId &&
      ["MarkOpponent", "TrackRunner"].includes(item.preferredState),
  );

test("M12: an unthreatened back line is flat, evenly spaced and shifts with the ball", () => {
  const at = (x) => plan({ carrier: attacker(101, "CM", x, 40) });
  for (const x of [15, 50, 85]) {
    const { responsibilities } = at(x);
    // A full back may be busy covering the presser on his flank; the rest hold the line.
    const line = [2, 3, 4, 5]
      .map((id) => responsibilities.get(id))
      .filter((item) => item.preferredState === "HoldShape")
      .map((item) => item.target);
    assert.ok(line.length >= 3);
    const ys = line.map((point) => point.y);
    assert.ok(Math.max(...ys) - Math.min(...ys) < 2, `line is broken at x=${x}: ${ys}`);
    line.slice(1).forEach((point, index) => {
      const gap = point.x - line[index].x;
      assert.ok(gap > 9 && gap < 18, `gap ${gap.toFixed(1)} at x=${x}`);
    });
  }
  assert.ok(
    at(85).responsibilities.get(3).target.x > at(15).responsibilities.get(3).target.x + 12,
  );
});

test("M13: the midfield line stands 10–15 units in front of the back line", () => {
  const { block } = plan({ carrier: attacker(101, "CM", 50, 30) });
  const ahead = block.midfieldDepth - block.lineDepth;
  assert.ok(ahead >= 10 && ahead <= 15);
});

test("M10 / M11: one presser, and a midfielder covers 6–9 units goal-side of the ball", () => {
  const carrier = attacker(101, "CM", 46, 52);
  const result = plan({ carrier });
  assert.equal(result.secondaryPresserIds.length, 0);
  assert.ok([6, 7, 8].includes(result.primaryPresserId));
  const cover = result.responsibilities.get(result.coverPlayerId);
  assert.ok([6, 7, 8].includes(result.coverPlayerId));
  const behind = cover.target.y - carrier.position.y;
  assert.ok(behind >= 6 && behind <= 9, `cover stands ${behind.toFixed(1)} behind`);
});

test("M12: a centre back does not run out of the line to a carrier in midfield", () => {
  const defenders = backFour().filter((player) => ![6, 7, 8].includes(player.id));
  const result = plan({ carrier: attacker(101, "CM", 50, 50), defenders });
  assert.ok(![3, 4].includes(result.primaryPresserId));
});

test("X1: two players hunt the ball right after it is lost high up the pitch", () => {
  const defenders = backFour(45).map((player) =>
    player.id === 10 ? defender(10, "ST", 47, 20) : player.id === 9 ? defender(9, "LW", 40, 24) : player,
  );
  const carrier = attacker(101, "CB", 50, 14);
  const lost = plan({ carrier, defenders, ticks: 2 });
  const passive = plan({ carrier, defenders, ticks: 2, extra: { counterPress: 0.1, pressingIntensity: 0.2 } });
  assert.equal(lost.secondaryPresserIds.length, 1);
  assert.equal(passive.secondaryPresserIds.length, 0);
});

test("M14: forwards never mark", () => {
  const result = plan({
    carrier: attacker(101, "CM", 50, 60),
    attackers: [attacker(102, "CB", 48, 38), attacker(103, "CM", 52, 42)],
    extra: { markingStyle: "man" },
  });
  const forward = result.responsibilities.get(10);
  assert.ok(!["MarkOpponent", "TrackRunner"].includes(forward.preferredState));
});

test("M15: an opponent near goal is marked goal-side, one far away from the ball is not", () => {
  const near = attacker(102, "ST", 56, 82);
  const far = attacker(103, "LM", 92, 40);
  const result = plan({
    carrier: attacker(101, "RW", 30, 76),
    attackers: [near, far],
    defenders: backFour(12),
  });
  const [marker] = marks(result, 102);
  assert.ok(marker, "the forward in the box is free");
  assert.ok(marker.target.y > near.position.y);
  assert.ok(Math.hypot(marker.target.x - 56, marker.target.y - 82) < 5);
  assert.equal(marks(result, 103).length, 0);
});

test("X5: with a high line the waiting forward is tracked goal-side at 2–4 units", () => {
  const striker = attacker(102, "ST", 46, 54);
  const result = plan({
    carrier: attacker(101, "CB", 50, 14),
    attackers: [striker],
    defenders: backFour(40),
    ticks: 3,
  });
  assert.ok(result.block.isCounterDanger);
  const [marker] = marks(result, 102);
  assert.ok(marker && [3, 4].includes(marker.defenderId));
  const goalSide = marker.target.y - striker.position.y;
  const gap = Math.hypot(marker.target.x - 46, marker.target.y - 54);
  assert.ok(goalSide > 1 && gap >= 2 && gap <= 4.2, `gap ${gap.toFixed(1)}`);
  // The other centre back is the spare man, behind and diagonal.
  const spare = result.responsibilities.get(marker.defenderId === 3 ? 4 : 3);
  const behind = spare.target.y - marker.target.y;
  assert.ok(behind >= 4 && behind <= 8.5, `spare man ${behind.toFixed(1)} behind`);
  assert.ok(Math.abs(spare.target.x - marker.target.x) > 5);
});

test("X5: the line holds behind the deepest forward instead of running to its own box", () => {
  const carrier = attacker(101, "CB", 50, 14);
  const withStriker = plan({
    carrier,
    attackers: [attacker(102, "ST", 46, 54)],
    defenders: backFour(40),
    ticks: 3,
  });
  const strikerDepth = 96 - 54;
  assert.ok(strikerDepth - withStriker.block.lineDepth <= 8);
});

test("X6: a ball over the top makes one defender sprint back and the next one cover the goal", () => {
  const result = plan({
    carrier: null,
    attackers: [attacker(101, "CB", 50, 20), attacker(102, "ST", 45, 66, { x: 0, y: 8 })],
    defenders: backFour(30),
    ball: {
      position: { x: 45, y: 76 },
      velocity: { x: 0, y: 40 },
      ownerPlayerId: null,
      intendedReceiverId: 102,
      isLoose: true,
    },
  });
  const chaser = [...result.responsibilities.values()].find((item) => /sprint with/.test(item.reason));
  const cover = [...result.responsibilities.values()].find((item) => /cover the goal/.test(item.reason));
  assert.equal(chaser.preferredState, "TrackRunner");
  assert.ok(chaser.target.y > 76);
  assert.equal(cover.preferredState, "Cover");
  assert.ok(cover.target.y > chaser.target.y);
  assert.notEqual(cover.defenderId, chaser.defenderId);
});

test("X7: the deepest midfielder screens the pass into the forward's feet", () => {
  const striker = attacker(102, "ST", 52, 64);
  const result = plan({ carrier: attacker(101, "CM", 50, 34), attackers: [striker] });
  const screen = [...result.responsibilities.values()].find((item) => /screen the pass/.test(item.reason));
  assert.equal(screen.preferredState, "BlockLane");
  assert.ok(screen.target.y < striker.position.y && screen.target.y > 34);
});

test("X8: the far full back tucks in against a counter-attack", () => {
  const carrier = attacker(101, "RW", 85, 40);
  const settled = plan({ carrier, defenders: backFour(26), ticks: 30 });
  const counter = plan({ carrier, defenders: backFour(26), ticks: 2 });
  assert.ok(counter.block.slots.get(2).x >= settled.block.slots.get(2).x + 2);
});

test("X9: a forward clearly beyond the line is left offside and the line holds", () => {
  const carrier = attacker(101, "CM", 50, 40);
  const beyond = attacker(102, "ST", 50, 80);
  const result = plan({ carrier, attackers: [beyond], defenders: backFour(26) });
  const without = plan({ carrier, defenders: backFour(26) });
  assert.equal(marks(result, 102).length, 0);
  assert.ok(Math.abs(result.block.lineDepth - without.block.lineDepth) < 0.01);
  for (const id of [3, 4]) {
    assert.ok(depth(result.responsibilities.get(id).target) > depth(beyond.position) + 2);
  }
});

test("X9: the marker does not drag the line back while the carrier is pressed", () => {
  const runner = attacker(102, "ST", 56, 71.5, { x: 0, y: 6 });
  const pressed = plan({
    carrier: attacker(101, "CM", 50, 56),
    attackers: [runner],
    defenders: backFour(26),
  });
  assert.ok(pressed.block.isBallClosed);
  const [marker] = marks(pressed, 102);
  assert.ok(
    depth(marker.target) >=
      pressed.block.lineDepth - DEFENSIVE_ZONE_BALANCE.closedBallDrop - 1.5,
  );
});
