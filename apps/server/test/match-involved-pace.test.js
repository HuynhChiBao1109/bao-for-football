const path = require("node:path");
process.env.NODE_PATH = path.resolve(__dirname, "..");
require("node:module").Module._initPaths();
require("ts-node/register");

const test = require("node:test");
const assert = require("node:assert/strict");
const { MOVEMENT, updatePlayerMovement } = require("../src/modules/match/match-movement.util.ts");
const { getInvolvedPace } = require("../src/modules/match/match-simulation.util.ts");

// logic.md 25.36: players in the play run at high speed (MS1–MS7).

function seeded(seed) {
  let value = seed >>> 0;
  return () => {
    value = (value * 1664525 + 1013904223) >>> 0;
    return value / 2 ** 32;
  };
}

const base = {
  onAttack: true,
  aiState: "HOLD_LINE",
  ballMeters: 40,
  isIntendedReceiver: false,
  isPress: false,
  runType: null,
  sprintingBack: false,
  ballPastHim: false,
  stamina: 80,
  workRate: 1,
  random: () => 0.5,
};

function mover(overrides = {}) {
  return {
    id: 1,
    teamId: 1,
    side: "home",
    role: "CM",
    position: { x: 50, y: 60 },
    velocity: { x: 0, y: 0 },
    targetPosition: { x: 50, y: 30 },
    homePosition: { x: 50, y: 60 },
    state: "PASS_SUPPORT",
    stamina: 80,
    hasBall: false,
    stats: { speed: 80, acceleration: 80, stamina: 80, dribbling: 80 },
    ...overrides,
  };
}

/** Distance covered toward a far target over a few steps. */
function runFor(player, steps = 4, dt = 0.45) {
  const start = { ...player.position };
  for (let index = 0; index < steps; index += 1) updatePlayerMovement(player, dt, 1.3);
  return Math.hypot(player.position.x - start.x, player.position.y - start.y);
}

test("MS1: who is in the play", () => {
  assert.equal(getInvolvedPace(base), null, "an attacker 40 m away holding shape is not");
  assert.notEqual(getInvolvedPace({ ...base, ballMeters: 18 }), null, "support within 25 m");
  assert.notEqual(getInvolvedPace({ ...base, aiState: "ATTACK_SPACE_BEHIND" }), null, "a run");
  assert.notEqual(getInvolvedPace({ ...base, runType: "BOX_RUN" }), null, "a planned box run");
  assert.notEqual(getInvolvedPace({ ...base, isIntendedReceiver: true }), null, "the receiver");
  const defender = { ...base, onAttack: false };
  assert.equal(getInvolvedPace(defender), null, "a defender far away holding shape is not");
  assert.notEqual(getInvolvedPace({ ...defender, isPress: true }), null, "the presser");
  assert.notEqual(getInvolvedPace({ ...defender, aiState: "TRACK_RUNNER" }), null, "tracking");
  assert.notEqual(getInvolvedPace({ ...defender, ballMeters: 10 }), null, "near the ball");
  assert.equal(getInvolvedPace({ ...defender, ballMeters: 16 }), null, "16 m away holding shape");
  assert.notEqual(
    getInvolvedPace({ ...defender, aiState: "RECOVER_DEFENSE", ballPastHim: true }),
    null,
    "getting back once the ball is past him",
  );
  assert.equal(
    getInvolvedPace({ ...defender, aiState: "RECOVER_DEFENSE", ballPastHim: false }),
    null,
    "recovering shape with the ball still in front of him is not urgent",
  );
});

test("MS2: willing and fresh players sprint flat out more often, never always or never", () => {
  const share = (overrides) => {
    const random = seeded(7);
    let sprints = 0;
    for (let index = 0; index < 2000; index += 1) {
      if (getInvolvedPace({ ...base, ballMeters: 10, ...overrides, random }) === "sprint") sprints += 1;
    }
    return sprints / 2000;
  };
  const lazyTired = share({ workRate: 0.5, stamina: 40 });
  const average = share({ workRate: 1, stamina: 70 });
  const eagerFresh = share({ workRate: 1.7, stamina: 95 });
  assert.ok(lazyTired < average && average < eagerFresh, `${lazyTired} ${average} ${eagerFresh}`);
  assert.ok(lazyTired >= 0.25 && eagerFresh <= 0.98);
});

test("MS2 / MS7: a player in the play covers more ground than the same player coasting", () => {
  const coasting = runFor(mover());
  const sprinting = runFor(mover({ involvedPace: "sprint" }));
  const driving = runFor(mover({ involvedPace: "drive" }));
  assert.ok(sprinting > driving && driving > coasting, `${coasting} ${driving} ${sprinting}`);
  assert.ok(sprinting > coasting * 1.25, `sprinting ${sprinting} vs coasting ${coasting}`);
});

test("MS7: in the play fatigue costs a few per cent of speed, not a third", () => {
  const fresh = runFor(mover({ involvedPace: "sprint", stamina: 100 }));
  const tired = runFor(mover({ involvedPace: "sprint", stamina: 40 }));
  assert.ok(tired < fresh, "tired is slower");
  assert.ok(tired > fresh * 0.85, `tired ${tired} vs fresh ${fresh}`);
});

test("MS3: in the play he keeps his momentum on reaching a target", () => {
  // Close enough that both reach the target within the step.
  const near = { position: { x: 50, y: 60 }, velocity: { x: 0, y: -9 }, targetPosition: { x: 50, y: 59.2 } };
  const involved = mover({ ...near, involvedPace: "sprint" });
  updatePlayerMovement(involved, 0.45, 1.3);
  assert.ok(Math.hypot(involved.velocity.x, involved.velocity.y) > 1, "keeps running");
  const coasting = mover({ ...near, state: "HOLD_LINE" });
  updatePlayerMovement(coasting, 0.45, 1.3);
  assert.equal(Math.hypot(coasting.velocity.x, coasting.velocity.y), 0, "stops dead as before");
});

test("MS5: the carrier stays slower than the same player sprinting without the ball", () => {
  const carrier = runFor(mover({ hasBall: true, state: "DRIBBLE" }));
  const runner = runFor(mover({ involvedPace: "sprint" }));
  assert.ok(carrier < runner, `carrier ${carrier} vs runner ${runner}`);
  assert.ok(MOVEMENT.involvedDriveShare < 1);
});
