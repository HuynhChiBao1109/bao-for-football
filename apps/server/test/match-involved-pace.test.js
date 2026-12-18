const path = require("node:path");
process.env.NODE_PATH = path.resolve(__dirname, "..");
require("node:module").Module._initPaths();
require("ts-node/register");

const test = require("node:test");
const assert = require("node:assert/strict");
const { MOVEMENT, updatePlayerMovement } = require("../src/modules/match/match-movement.util.ts");
const {
  getInvolvedPace,
  INVOLVED_PACE_BALANCE,
} = require("../src/modules/match/match-simulation.util.ts");

// logic.md 25.36: sprints are purposeful bursts with a recovery after them
// (MS1–MS3); in the play he runs for real (MS7).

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
  runTimingState: null,
  sprintingBack: false,
  ballPastHim: false,
  stamina: 80,
  workRate: 1,
  random: () => 0.01,
  burst: null,
  seconds: 0.45,
  targetMeters: 5,
  jogReachMeters: 3,
};

/** Runs the burst state machine for `frames` frames with a constant reason to run. */
function simulate(overrides, frames = 200, seed = 3) {
  const random = seeded(seed);
  let burst = null;
  const paces = [];
  for (let index = 0; index < frames; index += 1) {
    const result = getInvolvedPace({ ...base, ...overrides, burst, random });
    paces.push(result.pace);
    burst = result.burst;
  }
  return paces;
}

/** Lengths (in frames) of consecutive sprint runs. */
function sprintRuns(paces) {
  const runs = [];
  let current = 0;
  for (const pace of paces) {
    if (pace === "sprint") current += 1;
    else if (current) {
      runs.push(current);
      current = 0;
    }
  }
  if (current) runs.push(current);
  return runs;
}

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

test("MS1: only a player with a reason to run gets a sprint burst", () => {
  const sprints = (overrides) => simulate(overrides).filter((pace) => pace === "sprint").length;
  assert.equal(sprints({ ballMeters: 10 }), 0, "a supporter near the ball never bursts");
  assert.equal(sprints({ onAttack: false, aiState: "TRACK_RUNNER" }), 0, "tracking drives at most");
  assert.equal(
    sprints({ aiState: "ATTACK_SPACE_BEHIND", runTimingState: "PrepareRun" }),
    0,
    "a run still being prepared is not a reason",
  );
  assert.ok(sprints({ aiState: "ATTACK_SPACE_BEHIND", runTimingState: "TriggerRun" }) > 0, "released run");
  assert.ok(sprints({ isIntendedReceiver: true }) > 0, "the receiver");
  assert.ok(sprints({ onAttack: false, isPress: true }) > 0, "the presser");
  assert.ok(
    sprints({ onAttack: false, aiState: "RECOVER_DEFENSE", ballPastHim: true }) > 0,
    "a beaten defender",
  );
  assert.equal(sprints({ runType: "BOX_RUN", ballMeters: 50 }), 0, "a box run far from the ball");
});

test("MS2: bursts are bounded and followed by a recovery: no constant sprinting", () => {
  const balance = INVOLVED_PACE_BALANCE;
  const paces = simulate({ onAttack: false, isPress: true }, 400);
  const runs = sprintRuns(paces);
  assert.ok(runs.length >= 3, `several bursts (${runs.length})`);
  const maxFrames = Math.ceil(
    (balance.burstBaseSeconds + balance.burstVigourSeconds + balance.burstJitterSeconds) / base.seconds,
  );
  assert.ok(Math.max(...runs) <= maxFrames + 1, `longest burst ${Math.max(...runs)} frames`);
  const share = paces.filter((pace) => pace === "sprint").length / paces.length;
  assert.ok(share < 0.4, `sprinting ${Math.round(share * 100)} % of the time with a constant reason`);
});

test("MS2: willing and fresh players burst more, with longer bursts", () => {
  const profile = (overrides) => {
    const paces = simulate({ onAttack: false, isPress: true, ...overrides }, 2000, 11);
    const runs = sprintRuns(paces);
    return {
      share: paces.filter((pace) => pace === "sprint").length / paces.length,
      length: runs.reduce((sum, run) => sum + run, 0) / Math.max(1, runs.length),
    };
  };
  const lazyTired = profile({ workRate: 0.5, stamina: 45 });
  const eagerFresh = profile({ workRate: 1.7, stamina: 95 });
  assert.ok(lazyTired.share < eagerFresh.share, `${lazyTired.share} < ${eagerFresh.share}`);
  assert.ok(lazyTired.length < eagerFresh.length, `${lazyTired.length} < ${eagerFresh.length}`);
  assert.ok(lazyTired.share > 0, "everybody sprints sometimes");
});

test("MS2b: a supporter drives only when his spot is out of jogging reach", () => {
  const near = getInvolvedPace({ ...base, ballMeters: 10, targetMeters: 6, jogReachMeters: 3 });
  assert.equal(near.pace, null, "close enough to jog there");
  const far = getInvolvedPace({ ...base, ballMeters: 10, targetMeters: 20, jogReachMeters: 3 });
  assert.equal(far.pace, "drive", "he must hurry");
  const away = getInvolvedPace({ ...base, ballMeters: 40, targetMeters: 20, jogReachMeters: 3 });
  assert.equal(away.pace, null, "away from the play he keeps his gait");
  const recovering = getInvolvedPace({
    ...base,
    ballMeters: 10,
    targetMeters: 20,
    jogReachMeters: 3,
    burst: { used: 0, limit: 0, recover: 2 },
  });
  assert.equal(recovering.pace, null, "no drive while recovering");
});

test("MS2 / MS7: a sprinting player covers more ground than the same player coasting", () => {
  const coasting = runFor(mover());
  const sprinting = runFor(mover({ involvedPace: "sprint" }));
  const driving = runFor(mover({ involvedPace: "drive" }));
  assert.ok(sprinting > driving && driving > coasting, `${coasting} ${driving} ${sprinting}`);
});

test("MS7: in the play fatigue costs a few per cent of speed, not a third", () => {
  const fresh = runFor(mover({ involvedPace: "sprint", stamina: 100 }));
  const tired = runFor(mover({ involvedPace: "sprint", stamina: 40 }));
  assert.ok(tired < fresh, "tired is slower");
  assert.ok(tired > fresh * 0.85, `tired ${tired} vs fresh ${fresh}`);
});

test("MS3: only a sprinter carries on through his spot; others settle", () => {
  const near = { position: { x: 50, y: 60 }, velocity: { x: 0, y: -9 }, targetPosition: { x: 50, y: 59.2 } };
  const sprinter = mover({ ...near, involvedPace: "sprint" });
  updatePlayerMovement(sprinter, 0.45, 1.3);
  assert.ok(Math.hypot(sprinter.velocity.x, sprinter.velocity.y) > 0.5, "keeps running");
  for (const pace of ["drive", null]) {
    const settles = mover({ ...near, involvedPace: pace, state: "HOLD_LINE" });
    updatePlayerMovement(settles, 0.45, 1.3);
    assert.equal(Math.hypot(settles.velocity.x, settles.velocity.y), 0, `${pace} settles`);
  }
});

test("MS5: the carrier stays slower than the same player sprinting without the ball", () => {
  const carrier = runFor(mover({ hasBall: true, state: "DRIBBLE" }));
  const runner = runFor(mover({ involvedPace: "sprint" }));
  assert.ok(carrier < runner, `carrier ${carrier} vs runner ${runner}`);
  assert.ok(MOVEMENT.involvedDriveShare < 1);
});
