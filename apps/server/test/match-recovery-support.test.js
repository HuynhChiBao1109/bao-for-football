const path = require("node:path");
process.env.NODE_PATH = path.resolve(__dirname, "..");
require("node:module").Module._initPaths();
require("ts-node/register");

const test = require("node:test");
const assert = require("node:assert/strict");
const {
  MIDFIELD_BALANCE,
  RECOVERY_SUPPORT_BALANCE,
  getMidfieldBasePoint,
  planRecoverySupport,
} = require("../src/modules/match/match-midfield.util.ts");

// logic.md 25.34. Home attacks toward y = 4, so its own goal is at y = 96.
const metres = (a, b) => Math.hypot((a.x - b.x) * 0.68, (a.y - b.y) * 1.05);

/** mulberry32: well mixed even for small seeds. */
function seeded(seed) {
  let state = (seed * 0x9e3779b1) >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

/** Midfielders who were running forward when the ball was won at (40, 80). */
function recoveryTeam(awareness) {
  return [
    { id: 2, role: "DM", position: { x: 46, y: 62 }, formationAnchor: { x: 50, y: 68 }, awareness },
    { id: 3, role: "CM", position: { x: 34, y: 54 }, formationAnchor: { x: 36, y: 58 }, awareness },
    { id: 4, role: "CAM", position: { x: 58, y: 44 }, formationAnchor: { x: 52, y: 46 }, awareness },
  ];
}
const opponents = [
  { x: 42, y: 74 },
  { x: 30, y: 66 },
  { x: 55, y: 60 },
  { x: 48, y: 50 },
];

test("BU1: reading the turnover at once is a chance that rises with attack awareness", () => {
  const readRate = (awareness) => {
    let reads = 0;
    let rolls = 0;
    for (let seed = 1; seed <= 400; seed += 1) {
      const random = seeded(seed);
      const plans = planRecoverySupport({
        side: "home",
        ball: { x: 40, y: 80 },
        carrierId: 1,
        carrierRole: "CB",
        players: recoveryTeam(awareness),
        opponents,
        random: () => random(),
      });
      reads += plans.length;
      rolls += 1; // BU2: only the connector is planned
    }
    return reads / rolls;
  };
  const low = readRate(0.1);
  const high = readRate(0.95);
  assert.ok(low > 0.45 && low < 0.7, `low awareness ${low}`);
  assert.ok(high > low + 0.2, `high ${high} vs low ${low}`);
  assert.ok(high <= RECOVERY_SUPPORT_BALANCE.maxRead + 0.03, `never certain: ${high}`);
});

test("BU2: once read, the connector offers a short option near the ball; the others keep their run", () => {
  const plans = planRecoverySupport({
    side: "home",
    ball: { x: 40, y: 80 },
    carrierId: 1,
    carrierRole: "CB",
    players: recoveryTeam(0.8),
    opponents,
    random: () => 0,
  });
  const connector = plans.find((plan) => plan.duty === "connector");
  assert.ok(connector, JSON.stringify(plans));
  assert.equal(plans.length, 1, "anchor and advanced keep their transition run");
  const ball = { x: 40, y: 80 };
  assert.ok(metres(connector.target, ball) <= 20, `connector ${metres(connector.target, ball)} m away`);
  assert.ok(metres(connector.target, ball) >= 4);
  // Who was far from his new spot sprints to it (N20).
  const connectorPlayer = recoveryTeam(0.8).find((player) => player.id === connector.playerId);
  const gap = metres(connectorPlayer.position, connector.target);
  assert.equal(connector.urgent, gap > MIDFIELD_BALANCE.connectorSprintMeters);
});

test("WS2: a forward on the flank has his connector inside him, about level", () => {
  const player = { id: 3, role: "CM", position: { x: 40, y: 52 }, formationAnchor: { x: 36, y: 58 } };
  const ball = { x: 12, y: 35 };
  const wide = getMidfieldBasePoint({ duty: "connector", side: "home", ball, carrierRole: "LW", player });
  const inside = wide.x - ball.x;
  const behind = wide.y - ball.y;
  assert.ok(inside >= 10 && inside <= 18, `inside ${inside}`);
  assert.ok(behind >= 0 && behind <= 4, `behind ${behind}`);
  const gap = metres(wide, ball);
  assert.ok(gap >= 8 && gap <= 14, `${gap} m`);

  // A central forward keeps the lay-off spot behind him.
  const central = getMidfieldBasePoint({
    duty: "connector",
    side: "home",
    ball: { x: 48, y: 35 },
    carrierRole: "ST",
    player,
  });
  assert.ok(central.y - 35 >= 6, `central ${JSON.stringify(central)}`);
});
