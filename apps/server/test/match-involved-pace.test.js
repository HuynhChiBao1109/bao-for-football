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

// logic.md 25.36 (third version): one fast run and no sprint bursts
// (MS1–MS3, MS2c); on it he runs for real (MS7). logic.md 25.41: a carrier
// with an order to take the ball somewhere runs fast (CB1–CB5).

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
  running: false,
  // 4 frames of jogging away: out of reach for a reason to run (MS2), within
  // reach for a supporter (MS2b).
  targetMeters: 12,
  jogReachMeters: 3,
};
const presser = { onAttack: false, isPress: true };
const beaten = { onAttack: false, aiState: "RECOVER_DEFENSE", ballPastHim: true };

/** Carries the fast-run flag over `frames` frames with a constant situation. */
function simulate(overrides, frames = 200, seed = 3) {
  const random = seeded(seed);
  let running = false;
  const paces = [];
  for (let index = 0; index < frames; index += 1) {
    const result = getInvolvedPace({ ...base, ...overrides, running, random });
    paces.push(result.pace);
    running = result.running;
  }
  return paces;
}

/** Share of independent first frames in which he sets off. */
function startRate(overrides, trials = 4000, seed = 11) {
  const random = seeded(seed);
  let starts = 0;
  for (let index = 0; index < trials; index += 1) {
    if (getInvolvedPace({ ...base, ...overrides, running: false, random }).pace === "fast") starts += 1;
  }
  return starts / trials;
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
const fastRunner = (overrides = {}) => mover({ involvedPace: "fast", fastRunLimit: true, ...overrides });
const carrier = (overrides = {}) => mover({ hasBall: true, state: "DRIBBLE", carrying: true, ...overrides });
/** The ball at his feet without an order to take it anywhere (he waits or holds it). */
const holder = (overrides = {}) => mover({ hasBall: true, state: "DRIBBLE", ...overrides });

/** Distance covered toward a far target over a few steps. */
function runFor(player, steps = 4, dt = 0.45) {
  const start = { ...player.position };
  for (let index = 0; index < steps; index += 1) updatePlayerMovement(player, dt, 1.3);
  return Math.hypot(player.position.x - start.x, player.position.y - start.y);
}

test("MS1: only a player with a reason to run sets off on a fast run", () => {
  const fast = (overrides) => simulate(overrides).filter((pace) => pace === "fast").length;
  assert.equal(fast({ ballMeters: 10 }), 0, "a supporter within jogging reach keeps his gait");
  assert.equal(fast({ onAttack: false, aiState: "TRACK_RUNNER" }), 0, "tracking is not a reason");
  assert.equal(
    fast({ aiState: "ATTACK_SPACE_BEHIND", runTimingState: "PrepareRun" }),
    0,
    "a run still being prepared is not a reason",
  );
  assert.ok(fast({ aiState: "ATTACK_SPACE_BEHIND", runTimingState: "TriggerRun" }) > 0, "released run");
  assert.ok(fast({ isIntendedReceiver: true }) > 0, "the receiver");
  assert.ok(fast(presser) > 0, "the presser");
  assert.ok(fast(beaten) > 0, "a beaten defender");
  assert.equal(fast({ runType: "BOX_RUN", ballMeters: 50 }), 0, "a box run far from the ball");
});

test("MS2: there is one fast pace and no burst: he keeps running until he is there", () => {
  const paces = simulate(presser, 300);
  assert.ok(paces.every((pace) => pace === "fast" || pace === null), "no sprint pace any more");
  const first = paces.indexOf("fast");
  assert.ok(first >= 0 && first < 20, `he sets off within a few frames (${first})`);
  assert.ok(
    paces.slice(first).every((pace) => pace === "fast"),
    "no recovery phase: the run goes on while the reason and the distance hold",
  );
});

test("MS2: the run ends when he is nearly there or the reason is gone", () => {
  const there = getInvolvedPace({ ...base, ...presser, running: true, targetMeters: 2, jogReachMeters: 3 });
  assert.deepEqual(there, { pace: null, running: false }, "nearly at his spot");
  const noReason = getInvolvedPace({ ...base, running: true });
  assert.deepEqual(noReason, { pace: null, running: false }, "the reason went away");
  const goesOn = getInvolvedPace({ ...base, ...presser, running: true, random: () => 0.999 });
  assert.deepEqual(goesOn, { pace: "fast", running: true }, "no new roll while he runs");
});

test("MS2: a spot within jogging reach needs no fast run", () => {
  const near = getInvolvedPace({ ...base, ...presser, targetMeters: 3, jogReachMeters: 3, random: () => 0 });
  assert.equal(near.pace, null);
  const far = getInvolvedPace({ ...base, ...presser, targetMeters: 9, jogReachMeters: 3, random: () => 0 });
  assert.equal(far.pace, "fast");
});

test("MS2: willing and fresh players set off sooner; everybody does sometimes", () => {
  const lazyTired = startRate({ ...presser, workRate: 0.5, stamina: 45 });
  const eagerFresh = startRate({ ...presser, workRate: 1.7, stamina: 95 });
  assert.ok(lazyTired < eagerFresh, `${lazyTired} < ${eagerFresh}`);
  assert.ok(lazyTired >= INVOLVED_PACE_BALANCE.minReact - 0.03, `lazy and tired still ${lazyTired}`);
  assert.ok(eagerFresh <= INVOLVED_PACE_BALANCE.maxReact + 0.03, `never certain: ${eagerFresh}`);
});

test("MS2: a secondary reason needs a longer way and sets off less readily", () => {
  assert.ok(startRate(beaten) < startRate(presser) * 0.5, `${startRate(beaten)} vs ${startRate(presser)}`);
  assert.ok(startRate({ runType: "THIRD_MAN_RUN" }) < startRate({ isIntendedReceiver: true }) * 0.5);
  // 5 m with 3 m of jogging per frame: far enough for the presser, not for a beaten defender.
  const middling = { targetMeters: 5, jogReachMeters: 3, random: () => 0 };
  assert.equal(getInvolvedPace({ ...base, ...presser, ...middling }).pace, "fast");
  assert.equal(getInvolvedPace({ ...base, ...beaten, ...middling }).pace, null);
});

test("MS2b: a supporter runs fast only when his spot is far out of jogging reach", () => {
  const near = getInvolvedPace({ ...base, ballMeters: 10, targetMeters: 6, jogReachMeters: 3 });
  assert.equal(near.pace, null, "close enough to jog there");
  const far = getInvolvedPace({ ...base, ballMeters: 10, targetMeters: 20, jogReachMeters: 3 });
  assert.deepEqual(far, { pace: "fast", running: false }, "he must hurry; nothing is carried over");
  const away = getInvolvedPace({ ...base, ballMeters: 40, targetMeters: 20, jogReachMeters: 3 });
  assert.equal(away.pace, null, "away from the play he keeps his gait");
});

test("MS2 / MS7: on a fast run he covers more ground than the same player coasting", () => {
  const coasting = runFor(mover());
  const running = runFor(fastRunner());
  assert.ok(running > coasting * 1.1, `${coasting} ${running}`);
  assert.ok(MOVEMENT.fastRunShare < 1, "the fast run is below a flat-out sprint");
});

test("MS2c: in open play nobody outruns the fast run; a race for the ball keeps its sprint", () => {
  const sprintState = { state: "PRESS_BALL", stamina: 100 };
  const capped = runFor(mover({ ...sprintState, fastRunLimit: true }));
  const running = runFor(fastRunner(sprintState));
  const race = runFor(mover(sprintState));
  const raceInThePlay = runFor(mover({ ...sprintState, involvedPace: "fast" }));
  assert.ok(capped <= running + 1e-6, `capped ${capped} vs fast run ${running}`);
  assert.ok(race > running, `a race ${race} is quicker than the fast run ${running}`);
  assert.ok(raceInThePlay >= race, `in the play he is never slower in a race (${raceInThePlay} vs ${race})`);
});

test("MS7: on a fast run fatigue costs a few per cent of speed, not a third", () => {
  const fresh = runFor(fastRunner({ stamina: 100 }));
  const tired = runFor(fastRunner({ stamina: 40 }));
  assert.ok(tired < fresh, "tired is slower");
  assert.ok(tired > fresh * 0.85, `tired ${tired} vs fresh ${fresh}`);
});

test("MS3: he settles into his spot", () => {
  const near = { position: { x: 50, y: 60 }, velocity: { x: 0, y: -9 }, targetPosition: { x: 50, y: 59.2 } };
  for (const pace of ["fast", null]) {
    const settles = mover({ ...near, involvedPace: pace, fastRunLimit: true, state: "HOLD_LINE" });
    updatePlayerMovement(settles, 0.45, 1.3);
    assert.equal(Math.hypot(settles.velocity.x, settles.velocity.y), 0, `${pace} settles`);
  }
});

test("MS5 / CB1: the carrier stays slower than the same player on a fast run without the ball", () => {
  const withBall = runFor(carrier());
  const runner = runFor(fastRunner());
  assert.ok(withBall < runner, `carrier ${withBall} vs runner ${runner}`);
  assert.ok(withBall > runner * 0.8, `but he does run: ${withBall} vs ${runner}`);
});

test("CB1: with an order to carry, fatigue costs a few per cent, and he outpaces a holder", () => {
  const fresh = runFor(carrier({ stamina: 100 }));
  const tired = runFor(carrier({ stamina: 40 }));
  assert.ok(tired < fresh && tired > fresh * 0.85, `tired ${tired} vs fresh ${fresh}`);
  const holding = runFor(holder({ stamina: 60 }));
  const carrying = runFor(carrier({ stamina: 60 }));
  assert.ok(carrying > holding * 1.2, `carrying ${carrying} vs holding ${holding}`);
});

test("CB2: he gets going at once, quicker with acceleration and dribbling", () => {
  const firstFrame = (player) => runFor(player, 1, 0.75);
  const cruising = runFor(carrier(), 6, 0.75) / 6;
  const start = firstFrame(carrier());
  assert.ok(start > cruising * 0.7, `first frame ${start} vs cruising ${cruising}`);
  assert.ok(start > firstFrame(holder()) * 1.3, "a holder builds speed as before");
  const stats = (value) => ({ speed: 80, stamina: 80, acceleration: value, dribbling: value });
  assert.ok(firstFrame(carrier({ stats: stats(90) })) > firstFrame(carrier({ stats: stats(50) })));
});

test("CB3: he does not brake for the point he takes the ball to and runs on", () => {
  // From a standstill, a point 4 units ahead (inside the usual braking zone).
  const near = { targetPosition: { x: 50, y: 56 } };
  const runsOn = carrier(near);
  updatePlayerMovement(runsOn, 0.75, 1.3);
  assert.deepEqual(runsOn.position, { x: 50, y: 56 }, "he gets there in the frame");
  assert.ok(Math.hypot(runsOn.velocity.x, runsOn.velocity.y) > 1, "and keeps going");
  const brakes = holder(near);
  updatePlayerMovement(brakes, 0.75, 1.3);
  assert.ok(brakes.position.y > 56.5, `a holder brakes before it (${brakes.position.y})`);
});

test("CB4: turning back with the ball costs speed but he does not stop", () => {
  // Running toward his own goal at pace, the carry goes the other way.
  const turning = (overrides = {}) => carrier({ velocity: { x: 0, y: 8 }, ...overrides });
  const progress = (player) => {
    updatePlayerMovement(player, 0.75, 1.3);
    return 60 - player.position.y;
  };
  const straight = progress(carrier());
  const turned = progress(turning());
  assert.ok(turned > straight * 0.5, `turned ${turned} vs straight ${straight}`);
  assert.ok(turned < straight, "the turn still costs him");
  assert.ok(turned > progress(holder({ velocity: { x: 0, y: 8 } })) * 1.5, "a holder nearly stands still");
  const dribbling = (value) => ({ speed: 80, stamina: 80, acceleration: 80, dribbling: value });
  // Same top speed share apart, the better dribbler loses less in the turn.
  const good = progress(turning({ stats: dribbling(95) })) / progress(carrier({ stats: dribbling(95) }));
  const poor = progress(turning({ stats: dribbling(40) })) / progress(carrier({ stats: dribbling(40) }));
  assert.ok(good > poor, `turn keeps ${good} of his speed vs ${poor}`);
});

// logic.md 30 BL16: a forward or midfielder whom the play has gone past runs
// fast to his spot further up, even when his own run is still being held.
const { getKeepUpWithPlay } = require("../src/modules/match/match-projection.util.ts");

// Home attacks towards y = 4: the ball at y = 40 is 10 units ahead of a man at y = 50.
const behindThePlay = {
  role: "ST",
  direction: -1,
  position: { x: 50, y: 50 },
  target: { x: 50, y: 38 },
  ball: { x: 60, y: 40 },
  running: false,
  attackAwareness: 75,
};
const heldRun = { aiState: "DELAY_RUN", runTimingState: "PrepareRun", runType: null, ballMeters: 40 };

function startShare(overrides, frames = 4000, seed = 11) {
  const random = seeded(seed);
  let starts = 0;
  for (let index = 0; index < frames; index += 1) {
    if (getInvolvedPace({ ...base, ...heldRun, ...overrides, running: false, random }).running) starts += 1;
  }
  return starts / frames;
}

test("BL16: who is behind the play, and how well he reads it", () => {
  const balance = INVOLVED_PACE_BALANCE;
  assert.deepEqual(getKeepUpWithPlay(behindThePlay), { read: 0.5 });
  // The keeper and the centre-backs stay: the rest defence is theirs.
  assert.equal(getKeepUpWithPlay({ ...behindThePlay, role: "GK" }), null);
  assert.equal(getKeepUpWithPlay({ ...behindThePlay, role: "CB" }), null);
  for (const role of ["FB", "DM", "CM", "AM", "W", "ST"])
    assert.notEqual(getKeepUpWithPlay({ ...behindThePlay, role }), null, role);
  // Only once the ball is in the other half (depth from his own goal line at y = 96).
  const ballAt = (y) => getKeepUpWithPlay({ ...behindThePlay, position: { x: 50, y: y + 10 }, target: { x: 50, y: y - 2 }, ball: { x: 60, y } });
  assert.equal(ballAt(96 - balance.keepUpBallDepth + 1), null);
  assert.notEqual(ballAt(96 - balance.keepUpBallDepth - 1), null);
  // The ball level with him or behind him: the play has not gone.
  assert.equal(getKeepUpWithPlay({ ...behindThePlay, ball: { x: 60, y: 50 - balance.keepUpBallAheadUnits + 0.5 } }), null);
  assert.equal(getKeepUpWithPlay({ ...behindThePlay, ball: { x: 60, y: 56 } }), null);
  // His spot is where he stands: nothing to run to.
  assert.equal(getKeepUpWithPlay({ ...behindThePlay, target: { x: 50, y: 50 - balance.keepUpSpotAheadUnits + 0.5 } }), null);
  // Away attacks the other way.
  assert.notEqual(
    getKeepUpWithPlay({ ...behindThePlay, direction: 1, position: { x: 50, y: 50 }, target: { x: 50, y: 62 }, ball: { x: 40, y: 60 } }),
    null,
  );
  assert.equal(
    getKeepUpWithPlay({ ...behindThePlay, direction: 1, position: { x: 50, y: 50 }, target: { x: 50, y: 62 }, ball: { x: 40, y: 40 } }),
    null,
  );
  // On his way he keeps the reason until he is nearly at his spot, even when
  // he has caught the ball up (here it is 4 units behind him).
  const onHisWay = { ...behindThePlay, running: true, position: { x: 50, y: 40 }, ball: { x: 60, y: 44 } };
  assert.equal(getKeepUpWithPlay({ ...onHisWay, running: false, target: { x: 50, y: 30 } }), null);
  assert.notEqual(getKeepUpWithPlay({ ...onHisWay, target: { x: 50, y: 40 - balance.keepUpHoldSpotUnits - 0.5 } }), null);
  assert.equal(getKeepUpWithPlay({ ...onHisWay, target: { x: 50, y: 40 - balance.keepUpHoldSpotUnits + 0.5 } }), null);
  // Attack awareness: 55 and below reads nothing extra, 95 and above everything, in between more with each point.
  let last = -1;
  for (let awareness = 30; awareness <= 100; awareness += 5) {
    const { read } = getKeepUpWithPlay({ ...behindThePlay, attackAwareness: awareness });
    assert.ok(read >= 0 && read <= 1, `read ${read} at ${awareness}`);
    assert.ok(read >= last, `read falls at ${awareness}`);
    last = read;
  }
  assert.equal(getKeepUpWithPlay({ ...behindThePlay, attackAwareness: 55 }).read, 0);
  assert.equal(getKeepUpWithPlay({ ...behindThePlay, attackAwareness: 95 }).read, 1);
  assert.equal(getKeepUpWithPlay({ ...behindThePlay, attackAwareness: null }).read, 0.38);
});

test("BL16: a held run jogs; behind the play he sets off with a chance, like a man on the ball", () => {
  const balance = INVOLVED_PACE_BALANCE;
  // Without the rule a held run has no reason to run fast.
  assert.equal(startShare({ keepUp: null }), 0);
  // Behind the play: the chance of a man directly on the ball (a released run)...
  const released = startShare({ aiState: "RUN_ON_SHOULDER", runTimingState: "TriggerRun" });
  const keepsUp = startShare({ keepUp: { read: 0 } });
  assert.ok(Math.abs(keepsUp - released) < 0.03, `${keepsUp} vs released run ${released}`);
  // ...less than the man the ball is played to (logic.md 25.58 AF3).
  const receiver = startShare({ aiState: "HOLD_LINE", runTimingState: null, isIntendedReceiver: true });
  assert.ok(receiver > keepsUp + 0.2, `receiver ${receiver} vs ${keepsUp}`);
  // ...not the small chance of a secondary reason (a planned run).
  const planned = startShare({ runType: "BOX_RUN", ballMeters: 10, keepUp: null });
  assert.ok(planned < keepsUp * 0.6, `planned run ${planned} vs keeping up ${keepsUp}`);
  // It stays a chance: neither never nor always, inside the clamp of every start.
  for (const [workRate, stamina, read] of [
    [0.45, 20, 0],
    [1, 80, 0.5],
    [1.8, 100, 1],
  ]) {
    const share = startShare({ workRate, stamina, keepUp: { read } });
    assert.ok(share >= balance.minReact - 0.03, `${share} below the floor`);
    assert.ok(share <= balance.maxReact + 0.03, `${share} above the cap`);
  }
  // He only reads the play when attacking.
  assert.equal(startShare({ onAttack: false, keepUp: { read: 1 } }), 0);
});

test("BL16: awareness, work rate and stamina make him set off sooner", () => {
  const tired = { workRate: 0.7, stamina: 45 };
  const dull = startShare({ ...tired, keepUp: { read: 0 } });
  const sharp = startShare({ ...tired, keepUp: { read: 1 } });
  assert.ok(sharp > dull + 0.1, `aware ${sharp} vs not ${dull}`);
  assert.ok(sharp - dull < INVOLVED_PACE_BALANCE.keepUpAwareness + 0.04, "awareness adds no more than its share");
  assert.ok(
    startShare({ workRate: 1.6, stamina: 45, keepUp: { read: 0 } }) > startShare({ workRate: 0.6, stamina: 45, keepUp: { read: 0 } }),
    "work rate",
  );
  assert.ok(
    startShare({ workRate: 0.7, stamina: 90, keepUp: { read: 0 } }) > startShare({ workRate: 0.7, stamina: 30, keepUp: { read: 0 } }),
    "stamina",
  );
});

test("BL16: once running he runs to his spot, and a spot within a jog needs no run", () => {
  const paces = simulate({ ...heldRun, keepUp: { read: 0.5 } }, 60);
  const first = paces.indexOf("fast");
  assert.ok(first >= 0, "he sets off");
  assert.ok(paces.slice(first).every((pace) => pace === "fast"), "and does not stop and start");
  // Nearly there: the run ends.
  const arriving = getInvolvedPace({ ...base, ...heldRun, keepUp: { read: 1 }, running: true, targetMeters: 1, jogReachMeters: 3 });
  assert.deepEqual(arriving, { pace: null, running: false });
  // A spot he reaches jogging in this frame: he never starts.
  assert.equal(startShare({ keepUp: { read: 1 }, targetMeters: 2, jogReachMeters: 3 }), 0);
});

test("WS4: the connector of a forward on the flank sets off at once, sooner when he reads the game", () => {
  // logic.md 25.34 WS4.
  const usual = startRate({ runType: "THIRD_MAN_RUN" });
  const low = startRate({ wideSupport: { read: 0 } });
  const high = startRate({ wideSupport: { read: 1 } });
  assert.ok(low > usual + 0.3, `${low} / ${usual}`);
  assert.ok(high > low, `${high} / ${low}`);
  assert.ok(high < 0.97, "never a certainty");
  // Within jogging reach of his spot there is nothing to run for, and a defender has no such duty.
  assert.equal(startRate({ wideSupport: { read: 1 }, targetMeters: 1 }), 0);
  assert.equal(startRate({ onAttack: false, wideSupport: { read: 1 } }), 0);
});
