require("ts-node/register");

const test = require("node:test");
const assert = require("node:assert/strict");
const {
  MIDFIELD_ROLE_DEFENDING,
  assignDefensiveResponsibilities,
  collectDefensiveSituation,
  evaluateDefensiveThreats,
  getDefensiveBlock,
  scoreDefensiveActions,
} = require("../src/modules/match/match-defensive-ai.util.ts");

// Midfield role tendencies without the ball, logic.md 27.2 (R15–R20). They
// shift choices; they never forbid one. The defending side is home: own goal
// at y = 96, depth = 96 − y.

const tactics = {
  defensiveLine: 0.5,
  pressingIntensity: 0.5,
  compactness: 0.6,
  markingStyle: "hybrid",
  riskTolerance: 0.45,
  counterPress: 0.5,
};

const depth = (point) => 96 - point.y;

function defender(id, role, x, y, stats = {}) {
  return {
    id,
    side: "home",
    role,
    position: { x, y },
    velocity: { x: 0, y: 0 },
    homePosition: { x, y },
    stamina: 95,
    currentState: null,
    stats: {
      awareness: 96,
      positioning: 96,
      marking: 96,
      tackling: 78,
      aggression: 72,
      stamina: 96,
      teamwork: 96,
      speed: 76,
      acceleration: 75,
      ...stats,
    },
  };
}

function attacker(id, role, x, y) {
  return {
    id,
    side: "away",
    role,
    position: { x, y },
    velocity: { x: 0, y: 0 },
    speed: 80,
    ballControl: 78,
    vision: 74,
  };
}

/** Back four at depth `line`, both forwards far out wide; midfielders are passed in. */
function team(midfield, line = 20) {
  const y = 96 - line;
  return [
    defender(1, "GK", 50, 94),
    defender(2, "LB", 26, y),
    defender(3, "CB", 42, y),
    defender(4, "CB", 58, y),
    defender(5, "RB", 74, y),
    ...midfield,
    defender(9, "LW", 4, 20),
    defender(10, "RW", 96, 20),
  ];
}

function situationFor({ carrier, attackers = [], defenders, ticks = 20, extra = {} }) {
  return collectDefensiveSituation({
    tick: 40,
    defendingSide: "home",
    previousPossession: "away",
    possessionSide: "away",
    possessionTicks: ticks,
    ball: {
      position: carrier.position,
      velocity: { x: 0, y: 0 },
      ownerPlayerId: carrier.id,
      intendedReceiverId: null,
      isLoose: false,
    },
    carrier,
    defenders,
    attackers: [carrier, ...attackers],
    tactics: { ...tactics, ...extra },
    latestEvent: null,
  });
}

function plan(input) {
  const situation = situationFor(input);
  const threats = evaluateDefensiveThreats(situation);
  const result = assignDefensiveResponsibilities(situation, threats);
  return { situation, threats, block: getDefensiveBlock(situation), ...result };
}

function score(result, defenderId, state) {
  const player = result.situation.defenders.find((item) => item.id === defenderId);
  return scoreDefensiveActions({
    situation: result.situation,
    threats: result.threats,
    assignment: result,
    defender: player,
    random: () => 0.5,
  }).find((item) => item.state === state);
}

test("R15: level with a CM, the DM presses a central carrier, whichever side he is on", () => {
  const carrier = attacker(101, "CM", 50, 58);
  for (const [dmX, cmX] of [
    [44, 56],
    [56, 44],
  ]) {
    const result = plan({
      carrier,
      defenders: team([defender(6, "CDM", dmX, 62), defender(7, "CM", cmX, 62)]),
    });
    assert.equal(result.primaryPresserId, 6);
  }
});

test("R15: the AM presses reluctantly in his own half, normally in the opponent's half", () => {
  // The AM is half a unit nearer than the CM both times.
  const ownHalf = plan({
    carrier: attacker(101, "CM", 50, 58),
    defenders: team([defender(7, "CM", 56, 62), defender(8, "CAM", 44.5, 62)]),
  });
  assert.equal(ownHalf.primaryPresserId, 7);
  const opponentHalf = plan({
    carrier: attacker(101, "CM", 50, 36),
    defenders: team([defender(7, "CM", 56, 40), defender(8, "CAM", 44.5, 40)], 34),
  });
  assert.equal(opponentHalf.primaryPresserId, 8);
});

test("R15: a tendency, not a rule: an AM much nearer the carrier still presses", () => {
  const result = plan({
    carrier: attacker(101, "CM", 50, 58),
    defenders: team([defender(7, "CM", 60, 66), defender(8, "CAM", 48, 61)]),
  });
  assert.equal(result.primaryPresserId, 8);
});

test("R16: in tackling range the DM is keenest to tackle and the AM least", () => {
  const tackle = (role) => {
    const result = plan({
      carrier: attacker(101, "CM", 50, 58),
      defenders: team([defender(6, role, 50, 59.4, { tackling: 70 }), defender(7, "CM", 30, 66)]),
    });
    assert.equal(result.primaryPresserId, 6);
    return score(result, 6, "Tackle").score;
  };
  const [dm, cm, am] = [tackle("CDM"), tackle("CM"), tackle("CAM")];
  assert.ok(dm > cm && cm > am, `DM ${dm} CM ${cm} AM ${am}`);
  assert.ok(dm > 0);
});

test("R17: the DM takes the screen in front of the striker even when a CM is nearer", () => {
  const striker = attacker(102, "ST", 52, 64);
  const result = plan({
    carrier: attacker(101, "CM", 50, 34),
    attackers: [striker],
    defenders: team([defender(6, "CDM", 36, 66), defender(7, "CM", 52, 58)], 26),
  });
  const screen = [...result.responsibilities.values()].find((item) =>
    /screen the pass/.test(item.reason),
  );
  assert.equal(screen?.defenderId, 6);
  assert.ok(screen.target.y < striker.position.y && screen.target.y > 34);
});

test("R17: without a DM a nearby CM screens, the AM only when he alone is close", () => {
  const striker = attacker(102, "ST", 52, 64);
  const carrier = attacker(101, "CM", 50, 34);
  const screenOf = (midfield) => {
    const result = plan({ carrier, attackers: [striker], defenders: team(midfield, 26) });
    const screen = [...result.responsibilities.values()].find((item) =>
      /screen the pass/.test(item.reason),
    );
    return screen?.defenderId ?? null;
  };
  // CM a little further than the AM: still the CM.
  assert.equal(screenOf([defender(7, "CM", 58, 59), defender(8, "CAM", 50, 58)]), 7);
  // A CM far away does not cross the pitch for it; the AM right there does.
  assert.equal(screenOf([defender(7, "CM", 20, 56), defender(8, "CAM", 51, 58)]), 8);
  assert.equal(screenOf([defender(7, "CM", 20, 56), defender(8, "CAM", 30, 52)]), null);
});

test("R17: BlockLane scores DM over CM over AM", () => {
  const blockLane = (role) => {
    const result = plan({
      carrier: attacker(101, "CM", 50, 34),
      attackers: [attacker(102, "ST", 52, 64)],
      defenders: team([defender(6, role, 30, 58)], 26),
    });
    return score(result, 6, "BlockLane").score;
  };
  const [dm, cm, am] = [blockLane("CDM"), blockLane("CM"), blockLane("CAM")];
  assert.ok(dm > cm && cm > am, `DM ${dm} CM ${cm} AM ${am}`);
});

test("R18: right after losing the ball high up, the AM hunts and the DM keeps the screen", () => {
  const carrier = attacker(101, "CB", 50, 30);
  // DM nearest (7 units), then CM (8.9) and AM (11.3).
  const defenders = team(
    [defender(6, "CDM", 50, 37), defender(7, "CM", 46, 38), defender(8, "CAM", 58, 38)],
    40,
  );
  const lost = plan({ carrier, defenders, ticks: 2 });
  const pressers = [lost.primaryPresserId, ...lost.secondaryPresserIds];
  assert.equal(lost.primaryPresserId, 8);
  assert.ok(!pressers.includes(6), `pressers ${pressers}`);
  // In settled play the same DM, nearest to a central carrier, presses (R15).
  const settled = plan({ carrier, defenders, ticks: 30 });
  assert.equal(settled.primaryPresserId, 6);
});

test("R19: when countered the DM gets back in front of the back line", () => {
  const carrier = attacker(101, "W", 14, 50);
  const midfield = () => [
    defender(6, "CDM", 50, 56),
    defender(7, "CM", 26, 54),
    defender(8, "CM", 70, 54),
  ];
  const result = plan({ carrier, defenders: team(midfield(), 26), ticks: 3 });
  const job = result.responsibilities.get(6);
  assert.match(job.reason, /front of the back line/);
  assert.equal(job.preferredState, "Retreat");
  const ahead = depth(job.target) - result.block.lineDepth;
  assert.ok(ahead > 3 && ahead <= MIDFIELD_ROLE_DEFENDING.dmRecoveryAhead + 0.01, `${ahead}`);
  assert.ok(depth(job.target) < result.block.midfieldDepth);
  // Settled, he holds the midfield line.
  const settled = plan({ carrier, defenders: team(midfield(), 26), ticks: 30 });
  assert.doesNotMatch(settled.responsibilities.get(6).reason, /front of the back line/);
});

test("R19: the AM stays up as the outlet with team-mates behind the ball, else jogs back", () => {
  const carrier = attacker(101, "W", 14, 50);
  const midfield = [
    defender(6, "CDM", 50, 60),
    defender(7, "CM", 26, 54),
    defender(8, "CAM", 56, 38),
  ];
  const covered = plan({ carrier, defenders: team(midfield, 26), ticks: 3 });
  const outlet = covered.responsibilities.get(8);
  assert.match(outlet.reason, /outlet/);
  assert.ok(depth(outlet.target) >= depth(covered.situation.predictedBall));
  // Short of team-mates behind the ball (no back four), he comes back, at a jog.
  const thin = [defender(1, "GK", 50, 94), defender(3, "CB", 46, 70), ...midfield];
  const exposed = plan({ carrier, defenders: thin, ticks: 3 });
  assert.doesNotMatch(exposed.responsibilities.get(8).reason, /outlet/);
  const retreat = score(exposed, 8, "Retreat");
  const step = depth({ y: 38 }) - depth(retreat.target);
  assert.ok(step > 0 && step <= MIDFIELD_ROLE_DEFENDING.amJogStep + 0.01, `step ${step}`);
});

test("R20: the DM fills the hole when a centre back steps out of the line; a CM does not", () => {
  const carrier = attacker(101, "CM", 42, 66);
  const filled = plan({
    carrier,
    defenders: team([defender(6, "CDM", 60, 58), defender(7, "CM", 24, 52)]),
  });
  assert.equal(filled.primaryPresserId, 3);
  const fill = filled.responsibilities.get(6);
  assert.match(fill.reason, /gap left by the centre back/);
  assert.ok(Math.abs(depth(fill.target) - filled.block.lineDepth) <= 1.5);
  // He takes a centre-back slot left open (the other centre back slid across to cover).
  assert.ok([3, 4].some((id) => Math.abs(fill.target.x - filled.block.slots.get(id).x) < 0.01));
  for (const id of [2, 4, 5]) {
    const target = filled.responsibilities.get(id).target;
    assert.ok(Math.abs(target.x - fill.target.x) >= 6, `defender ${id} already stands there`);
  }
  const withoutDm = plan({
    carrier,
    defenders: team([defender(6, "CM", 60, 58), defender(7, "CM", 24, 52)]),
  });
  assert.equal(withoutDm.primaryPresserId, 3);
  for (const item of withoutDm.responsibilities.values()) {
    assert.doesNotMatch(item.reason, /gap left by the centre back/);
  }
});

test("R21: in the organised block the AM stands 6–10 m in front of the midfield line", () => {
  const striker = defender(11, "ST", 50, 34);
  const midfield = [
    defender(6, "CDM", 44, 58),
    defender(7, "CM", 58, 56),
    defender(8, "CAM", 52, 46),
  ];
  const result = plan({
    carrier: attacker(101, "CM", 22, 48),
    defenders: [...team(midfield, 26), striker],
  });
  assert.equal(result.block.slots.get(6).unit, "midfield");
  assert.equal(result.block.slots.get(7).unit, "midfield");
  assert.equal(result.block.slots.get(8).unit, "attacking");
  const shape = score(result, 8, "HoldShape").target;
  // 1 unit ≈ 1.05 m; half a metre for his misjudged slot.
  const ahead = (depth(shape) - result.block.midfieldDepth) * 1.05;
  assert.ok(ahead >= 6 && ahead <= 10.5, `${ahead.toFixed(1)} m ahead of the line`);
  assert.ok(depth(shape) < depth(score(result, 11, "HoldShape").target), "behind the striker");
});

test("R21: with an AM in front, the DM / CM leave opponents up there to him", () => {
  // An opponent midfielder 12 units in front of the midfield line, above the AM's spot.
  const carrier = attacker(101, "CM", 30, 40);
  const line = plan({ carrier, defenders: team([defender(6, "CDM", 44, 58)], 26) }).block;
  const target = attacker(102, "CM", 50, 96 - (line.midfieldDepth + 12));
  const midfield = (am) => [
    defender(6, "CDM", 44, 58),
    defender(7, "CM", 56, 58),
    ...(am ? [defender(8, "CAM", 50, 49)] : []),
  ];
  const markerOf = (result) =>
    [...result.responsibilities.values()].find(
      (item) => item.opponentId === 102 && item.preferredState === "MarkOpponent",
    )?.defenderId ?? null;
  const withAm = plan({ carrier, attackers: [target], defenders: team(midfield(true), 26) });
  assert.ok(![6, 7].includes(markerOf(withAm)), `marked by ${markerOf(withAm)}`);
  const withoutAm = plan({ carrier, attackers: [target], defenders: team(midfield(false), 26) });
  assert.ok([6, 7].includes(markerOf(withoutAm)), `marked by ${markerOf(withoutAm)}`);
});

test("R21: the AM drops into a short midfield line only with the ball in the own third", () => {
  const midfield = (extra = []) => [
    defender(6, "CDM", 44, 70),
    defender(7, "CM", 58, 70),
    defender(8, "CAM", 52, 62),
    ...extra,
  ];
  const deep = attacker(101, "CM", 22, 74);
  const short = plan({ carrier: deep, defenders: [...team(midfield(), 14)] });
  assert.ok(short.block.ballDepth <= MIDFIELD_ROLE_DEFENDING.amDropBallDepth);
  assert.equal(short.block.slots.get(8).unit, "midfield");
  // Further up the pitch he stays in front of the line…
  const higher = plan({ carrier: attacker(101, "CM", 22, 48), defenders: team(midfield(), 26) });
  assert.equal(higher.block.slots.get(8).unit, "attacking");
  // …and with three DM / CM the line is not short, so he stays up even then.
  const full = plan({
    carrier: deep,
    defenders: team(midfield([defender(12, "CM", 30, 70)]), 14),
  });
  assert.equal(full.block.slots.get(8).unit, "attacking");
});
