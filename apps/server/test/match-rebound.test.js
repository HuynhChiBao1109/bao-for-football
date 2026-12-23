const path = require("node:path");
process.env.NODE_PATH = path.resolve(__dirname, "..");
require("node:module").Module._initPaths();
require("ts-node/register");

const test = require("node:test");
const assert = require("node:assert/strict");
const { EMatchEvent } = require("../src/modules/match/enums");
const {
  REBOUND_BALANCE,
  buildReboundPath,
  resolveBlockedShot,
  resolveClearanceTarget,
  resolveDeflectedPass,
  resolveHeavyTouch,
  resolveKeeperParry,
  resolveWoodwork,
} = require("../src/modules/match/match-rebound.util.ts");
const { createBatchMatchup } = require("../src/modules/match/simulation-lab/sim-batch.ts");
const {
  createSimReplay,
  replayMatch,
} = require("../src/modules/match/simulation-lab/sim-runner.ts");

// logic.md 25.3–25.9: where the ball goes after a touch that does not control
// it, and what both teams do next. Goal lines are y = 4 and y = 96; a ball at
// or beyond 4.2 / 95.8 is out of play.

const DRAWS = 6000;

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

const distance = (left, right) => Math.hypot(left.x - right.x, left.y - right.y);
const isOut = (point) => point.y <= 4.2 || point.y >= 95.8 || point.x <= 4.2 || point.x >= 95.8;

/** Draws many results and groups them by case id. */
function collect(draw, key = "outcome") {
  const random = seededRandom(20261216);
  const groups = {};
  for (let index = 0; index < DRAWS; index += 1) {
    const result = draw(random);
    if (result) (groups[result[key]] ??= []).push(result);
  }
  return { groups, share: (code) => (groups[code]?.length ?? 0) / DRAWS };
}

// --- S11–S13: blocked shots ------------------------------------------------

test("S11–S13: a block mostly bounces back into play, sometimes behind, seldom held", () => {
  const blocker = { x: 46, y: 15 };
  const blocks = collect((random) => resolveBlockedShot({ blocker, goalY: 4, random }));
  assert.ok(Math.abs(blocks.share("S13") - REBOUND_BALANCE.blockControlledShare) < 0.02);
  // logic.md 30 BL6: about a third of blocks near goal go behind (was about a quarter).
  assert.ok(blocks.share("S12") > 0.28 && blocks.share("S12") < 0.48, `S12 ${blocks.share("S12")}`);
  assert.ok(blocks.share("S11") > 0.42, `S11 ${blocks.share("S11")}`);
  assert.ok(blocks.share("S11") > blocks.share("S12"), "back into play is still the usual outcome");

  blocks.groups.S11.forEach(({ target }) => {
    assert.equal(isOut(target), false);
    assert.ok(target.y >= blocker.y - 1e-9, "it comes back off the defender, away from goal");
    assert.ok(distance(target, blocker) <= REBOUND_BALANCE.blockReboundMax + 1e-9);
  });
  blocks.groups.S12.forEach(({ target }) => {
    assert.ok(target.y <= 4.2, "behind the goal line");
    assert.ok(Math.abs(target.x - 50) >= 11, "never between the posts");
  });
});

test("S12: a block at the edge of the area rarely carries behind", () => {
  const behind = (y) =>
    collect((random) => resolveBlockedShot({ blocker: { x: 50, y }, goalY: 4, random })).share(
      "S12",
    );
  assert.ok(behind(8) > behind(26) * 1.5, `${behind(8)} vs ${behind(26)}`);
});

// --- S15–S17: parries ------------------------------------------------------

// logic.md 25.18 G11: mostly wide, fewer in front of goal than before (was 45 / 30 / 25).
// logic.md 30 BL6: more of them behind for a corner (was 52 / 30 / 18).
test("S15–S17: parries go wide / behind / in front at about 42 / 40 / 18", () => {
  const parries = collect((random) => {
    const x = 42.5 + random() * 15;
    return resolveKeeperParry({
      shotTarget: { x, y: 4 },
      savePoint: { x: 50 + (x - 50) * 0.8, y: 6 },
      goalY: 4,
      handling: 0.75,
      random,
    });
  });
  assert.ok(Math.abs(parries.share("S15") - 0.42) < 0.07, `S15 ${parries.share("S15")}`);
  assert.ok(Math.abs(parries.share("S16") - 0.4) < 0.07, `S16 ${parries.share("S16")}`);
  assert.ok(Math.abs(parries.share("S17") - 0.18) < 0.07, `S17 ${parries.share("S17")}`);

  parries.groups.S15.forEach(({ target }) => assert.equal(isOut(target), false));
  parries.groups.S16.forEach(({ target }) => {
    assert.ok(target.y <= 4.2);
    assert.ok(Math.abs(target.x - 50) >= 11, "a parry behind never looks like a goal");
  });
  parries.groups.S17.forEach(({ target }) => {
    assert.ok(target.y - 4 >= 8 && target.y - 4 <= 15, `in front of goal ${target.y}`);
    assert.ok(Math.abs(target.x - 50) <= 14);
  });
});

test("S16 / S17: a shot into the corner is pushed behind, one at the body is spilled", () => {
  const parry = (x, handling = 0.75) =>
    collect((random) =>
      resolveKeeperParry({
        shotTarget: { x, y: 4 },
        savePoint: { x, y: 6 },
        goalY: 4,
        handling,
        random,
      }),
    );
  assert.ok(parry(57).share("S16") > parry(50.5).share("S16"));
  assert.ok(parry(57).share("S17") < parry(50.5).share("S17"));
  assert.ok(
    parry(52, 0.45).share("S17") > parry(52, 0.95).share("S17"),
    "a poor handler spills more in front",
  );
});

test("a parry goes to the side the shot came to, also at the other goal", () => {
  const random = seededRandom(3);
  for (let index = 0; index < 500; index += 1) {
    const { outcome, target } = resolveKeeperParry({
      shotTarget: { x: 56, y: 96 },
      savePoint: { x: 55, y: 94 },
      goalY: 96,
      handling: 0.75,
      random,
    });
    assert.ok(target.x >= 55 - 1e-9);
    if (outcome === "S16") assert.ok(target.y >= 95.8);
    else assert.ok(target.y < 95.8 && target.y > 78);
  }
});

// --- S18 / S19: woodwork ---------------------------------------------------

test("S18 / S19: a few misses hit the frame and most of those come back into play", () => {
  const woodwork = collect((random) => resolveWoodwork({ aim: { x: 43, y: 2 }, goalY: 4, random }));
  const hits = woodwork.share("S18") + woodwork.share("S19");
  assert.ok(Math.abs(hits - REBOUND_BALANCE.woodworkShareOfMisses) < 0.015, `hits ${hits}`);
  assert.ok(woodwork.share("S18") > woodwork.share("S19"));
  woodwork.groups.S18.forEach(({ target, post }) => {
    assert.equal(isOut(target), false);
    assert.ok(post.x >= 42 && post.x <= 58, "it hits the goal frame");
    assert.ok(target.y > post.y, "it comes back toward the pitch");
  });
  woodwork.groups.S19.forEach(({ target }) => {
    assert.ok(target.y <= 4.2);
    assert.ok(Math.abs(target.x - 50) >= 11);
  });
});

// --- P2 / P4 / P10: passes -------------------------------------------------

test("P2: a pass charged down comes back off the defender, 2–8 units", () => {
  const contact = { x: 50, y: 57 };
  const blocked = collect((random) =>
    resolveDeflectedPass({ from: { x: 50, y: 60 }, contact, atPasser: true, random }),
  );
  assert.equal(blocked.share("P2"), 1);
  blocked.groups.P2.forEach(({ target }) => {
    const gap = distance(target, contact);
    assert.ok(gap >= 2 - 1e-9 && gap <= 8 + 1e-9, `gap ${gap}`);
  });
  const backwards = blocked.groups.P2.filter(({ target }) => target.y > contact.y).length;
  assert.ok(backwards / DRAWS > 0.65, `mostly back toward the passer ${backwards / DRAWS}`);
});

test("P4: a touched pass changes direction and runs on 3–9 units, also over the line", () => {
  const contact = { x: 50, y: 50 };
  const touched = collect((random) =>
    resolveDeflectedPass({ from: { x: 50, y: 64 }, contact, atPasser: false, random }),
  );
  assert.equal(touched.share("P4"), 1);
  touched.groups.P4.forEach(({ target }) => {
    const gap = distance(target, contact);
    assert.ok(gap >= REBOUND_BALANCE.deflectionMin - 1e-9);
    assert.ok(gap <= REBOUND_BALANCE.deflectionMax + 1e-9);
    const turn = Math.abs(Math.atan2(target.x - 50, 50 - target.y)) * (180 / Math.PI);
    assert.ok(turn >= 24.9, `the direction changes (${turn.toFixed(1)} degrees)`);
  });
  const nearLine = collect((random) =>
    resolveDeflectedPass({
      from: { x: 20, y: 50 },
      contact: { x: 7, y: 50 },
      atPasser: false,
      random,
    }),
  );
  assert.ok(
    nearLine.groups.P4.some(({ target }) => target.x <= 4.2),
    "it can go out for a throw-in",
  );
});

test("P10 / D6: a heavy touch runs a few units on in the direction of play", () => {
  const random = seededRandom(11);
  const at = { x: 50, y: 50 };
  for (let index = 0; index < 500; index += 1) {
    const ball = resolveHeavyTouch({ at, heading: { x: 0, y: -10 }, random });
    const gap = distance(ball, at);
    assert.ok(gap >= REBOUND_BALANCE.heavyTouchMin - 1e-9);
    assert.ok(gap <= REBOUND_BALANCE.heavyTouchMax + 1e-9);
    assert.ok(ball.y < at.y, "it keeps the direction the ball was travelling");
  }
});

// --- C10–C13: clearances ---------------------------------------------------

const CLEARED_FROM = { x: 42, y: 86 };

function clearances(overrides = {}) {
  return collect(
    (random) =>
      resolveClearanceTarget({
        from: CLEARED_FROM,
        ownGoalY: 96,
        kind: "foot",
        quality: 0.7,
        pressure: 0.5,
        random,
        ...overrides,
      }),
    "result",
  );
}

test("C10 / C12 / C13: a clearance gets the ball away from the own goal", () => {
  const foot = clearances();
  assert.ok(foot.share("C10") > 0.5, `C10 ${foot.share("C10")}`);
  assert.ok(foot.share("C12") > 0.02 && foot.share("C12") < 0.25, `C12 ${foot.share("C12")}`);
  assert.ok(foot.share("C13") > 0 && foot.share("C13") < 0.16, `C13 ${foot.share("C13")}`);
  foot.groups.C10.forEach(({ target }) => {
    assert.equal(isOut(target), false);
    assert.ok(CLEARED_FROM.y - target.y >= 14, `upfield ${CLEARED_FROM.y - target.y}`);
    assert.ok(target.x <= CLEARED_FROM.x + 1e-9, "away from the middle");
  });
  foot.groups.C12.forEach(({ target }) => {
    const length = distance(target, CLEARED_FROM);
    assert.ok(length >= 8 - 1e-9 && length <= 15 + 1e-9, `sliced ${length}`);
  });
  foot.groups.C13.forEach(({ target }) => {
    assert.ok(target.y >= 95.8);
    assert.ok(Math.abs(target.x - 50) >= 11, "never an own goal");
  });
});

test("C11: putting it out over the touchline always gives a throw-in", () => {
  const side = clearances({ from: { x: 9, y: 78 }, kind: "sideline" });
  assert.equal(side.share("C11"), 1);
  side.groups.C11.forEach(({ target }) => assert.equal(target.x, 2));
});

test("C12 / C13: pressure and poor technique spoil clearances, distance keeps them in", () => {
  const calm = clearances({ quality: 0.95, pressure: 0 });
  const hurried = clearances({ quality: 0.35, pressure: 1 });
  assert.ok(hurried.share("C12") > calm.share("C12") * 2);
  assert.ok(hurried.share("C13") > calm.share("C13"));
  assert.equal(clearances({ from: { x: 42, y: 74 } }).share("C13"), 0);
});

test("A3 / A6: headers and punches travel shorter than a kick", () => {
  const length = (kind) => {
    const { groups } = clearances({ kind });
    const all = [...(groups.C10 ?? []), ...(groups.C11 ?? [])];
    return all.reduce((sum, { target }) => sum + distance(target, CLEARED_FROM), 0) / all.length;
  };
  assert.ok(length("header") > 9 && length("header") < 26, `header ${length("header")}`);
  assert.ok(length("punch") >= 11 && length("punch") <= 20, `punch ${length("punch")}`);
  assert.ok(length("foot") > length("header") * 1.4, `foot ${length("foot")}`);
});

test("the ball path has its corner at the contact point", () => {
  const contact = { x: 48, y: 12 };
  const target = { x: 60, y: 18 };
  const ballPath = buildReboundPath({
    incoming: [{ x: 50, y: 30 }],
    contact,
    target,
    frames: 7,
    contactShare: 0.6,
  });
  assert.equal(ballPath.length, 7);
  assert.deepEqual(ballPath.at(-1), target);
  const index = ballPath.findIndex((point) => distance(point, contact) < 1e-9);
  assert.ok(index > 0 && index < 6, `contact at ${index}`);
  for (let step = 1; step <= index; step += 1) {
    assert.ok(distance(ballPath[step], contact) < distance(ballPath[step - 1], contact));
  }
});

// --- whole matches ---------------------------------------------------------

// Match 6 is in the sample for its two passes out of play (P6); the first six
// matches hold none since logic.md 25.39 changed what follows an offside pass.
const matches = [0, 1, 2, 3, 4, 5, 6, 12].map((index) => {
  const { home, away, simulationSeed } = createBatchMatchup(
    { matches: 200, seed: 20261216 },
    index,
  );
  return replayMatch(createSimReplay({ home, away, simulationSeed })).timeline;
});

/** Calls back with every frame of open play, the one before and the one after. */
function eachFrame(callback) {
  matches.forEach((timeline) =>
    timeline.forEach((snapshot, index) => {
      if (index > 0 && snapshot.matchStep === "play") {
        callback(snapshot, timeline[index - 1], timeline[index + 1]);
      }
    }),
  );
}

const playersOf = (snapshot, side) =>
  side === "home" ? snapshot.homePlayers : snapshot.awayPlayers;
const find = (snapshot, side, id) =>
  playersOf(snapshot, side).find((player) => player.userPlayerId === id);

/** Saves that leave the ball in play with nobody on it. */
function openParries() {
  const parries = [];
  eachFrame((snapshot, previous, next) => {
    if (
      next &&
      snapshot.highlight.event === EMatchEvent.GOALKEEPER_SAVE &&
      snapshot.ball.ownerPlayerId == null &&
      !isOut(snapshot.ball)
    ) {
      parries.push({ snapshot, previous, next });
    }
  });
  return parries;
}

test("after a parry at least two players of each team go for the ball", () => {
  const parries = openParries();
  assert.ok(parries.length >= 3, `${parries.length} parries in six matches`);
  // A ball that drops at someone's feet is his at once (B7 / B8 in the next
  // frame), or a defender in front of his goal clears it first time (C2): the
  // play moves on with the new ball and nobody else needs to chase the old spot.
  const stillLoose = parries.filter(
    ({ next }) => !["B7", "B8", "C2"].includes(next.highlight.outcome),
  );
  assert.ok(stillLoose.length >= 2, `${stillLoose.length} parries stay loose`);
  // A rate, not every single parry (logic.md 0.2): now and then only one man of
  // a side is near enough to go, which happens in real matches too.
  let sides = 0;
  let contested = 0;
  stillLoose.forEach(({ snapshot, previous, next }) => {
    ["home", "away"].forEach((side) => {
      const closing = playersOf(snapshot, side).filter((player) => {
        const before = find(previous, side, player.userPlayerId);
        const after = find(next, side, player.userPlayerId);
        if (!before || !after) return false;
        const gap = distance(after, snapshot.ball);
        return distance(before, snapshot.ball) - gap > 1.5 || gap <= 2.6;
      });
      sides += 1;
      if (closing.length >= 2) contested += 1;
      assert.ok(closing.length >= 1, `frame ${snapshot.frameId}: nobody of ${side} goes for the rebound`);
    });
  });
  assert.ok(contested / sides >= 0.75, `two or more go for it in ${contested}/${sides} cases`);
});

test("the shooter follows his shot in when the keeper parries it within 30 units", () => {
  let followed = 0;
  openParries().forEach(({ snapshot, previous, next }) => {
    const { teamSide, actorPlayerId } = snapshot.highlight;
    const before = find(previous, teamSide, actorPlayerId);
    const after = find(next, teamSide, actorPlayerId);
    // A ball pushed to the far side of the box is somebody else's (RACE_CHASE_BALANCE).
    if (!before || !after || distance(before, snapshot.ball) > 30) return;
    // Played first time in the next frame (cleared by the defence, or recycled
    // by a closer team-mate): the ball is gone, there is nothing left to follow in.
    if (next.highlight.event === EMatchEvent.PASS && next.highlight.actorPlayerId !== actorPlayerId) return;
    followed += 1;
    const gap = distance(after, snapshot.ball);
    assert.ok(
      gap < distance(before, snapshot.ball) || gap <= 2.6,
      `frame ${snapshot.frameId}: the shooter runs away from the rebound`,
    );
  });
  assert.ok(followed > 0);
});

test("B8 / B9 / P10: a scramble for a loose ball is not counted as a tackle", () => {
  let scrambles = 0;
  let tackles = 0;
  eachFrame((snapshot, previous) => {
    const delta = ["home", "away"].reduce(
      (sum, side) =>
        sum +
        Number(snapshot.matchStats?.[side]?.tackles ?? 0) -
        Number(previous.matchStats?.[side]?.tackles ?? 0),
      0,
    );
    if (snapshot.highlight.outcome) {
      if (snapshot.highlight.event === EMatchEvent.TACKLE) scrambles += 1;
      assert.equal(delta, 0, `frame ${snapshot.frameId} (${snapshot.highlight.outcome})`);
    } else if (delta > 0) {
      tackles += 1;
    }
  });
  assert.ok(scrambles > 0, "the ball was loose at some point");
  assert.ok(tackles > 0, "real tackles still count");
});

test("a ball that goes behind off a defender is a corner, never a goal kick", () => {
  const corners = new Set();
  let goalKicks = 0;
  eachFrame((snapshot, previous) => {
    const { event, teamSide } = snapshot.highlight;
    if (event !== EMatchEvent.CORNER_KICK && event !== EMatchEvent.GOAL_KICK) return;
    const defendingSide = previous.ball.y < 50 ? "away" : "home";
    const touchedByDefender = previous.ball.lastTouchSide === defendingSide;
    assert.equal(
      event === EMatchEvent.CORNER_KICK,
      touchedByDefender,
      `frame ${snapshot.frameId}: last touched by ${previous.ball.lastTouchSide}`,
    );
    assert.equal(teamSide === defendingSide, event === EMatchEvent.GOAL_KICK);
    if (touchedByDefender) corners.add(previous.highlight.outcome);
    else goalKicks += 1;
  });
  // Keepers hold most shots now (logic.md 25.18), so a 6-match sample may only
  // have clearances behind (A4); any deflection corner proves the rule ran.
  assert.ok(corners.size > 0, `corners came from ${[...corners]}`);
  assert.ok(goalKicks > 0);
});

test("S12 / S16 / A4: a deflection behind is always followed by the corner", () => {
  eachFrame((snapshot, _previous, next) => {
    if (!["S12", "S16", "A4"].includes(snapshot.highlight.outcome)) return;
    if (next?.matchStep !== "play") return;
    assert.equal(
      next.highlight.event,
      EMatchEvent.CORNER_KICK,
      `frame ${snapshot.frameId} ${snapshot.highlight.outcome}`,
    );
  });
});

test("pass statistics add up: a pass is tried once and completed at most once", () => {
  eachFrame((snapshot, previous) => {
    ["home", "away"].forEach((side) => {
      const now = snapshot.matchStats?.[side];
      const before = previous.matchStats?.[side];
      if (!now || !before) return;
      const attempted = now.passesAttempted - before.passesAttempted;
      const completed = now.passesCompleted - before.passesCompleted;
      const where = `frame ${snapshot.frameId} ${side}: ${attempted} / ${completed}`;
      assert.ok(attempted === 0 || attempted === 1, where);
      assert.ok(completed >= -1 && completed <= 1, where);
      assert.ok(now.passesCompleted <= now.passesAttempted, where);
    });
  });
});

/** How a pass with this outcome changed the statistics of the passing side. */
function passCredits(outcome) {
  const credits = [];
  eachFrame((snapshot, previous) => {
    if (snapshot.highlight.outcome !== outcome) return;
    const side = snapshot.highlight.teamSide;
    const now = snapshot.matchStats[side];
    const before = previous.matchStats[side];
    credits.push({
      where: `frame ${snapshot.frameId}`,
      owner: snapshot.ball.ownerPlayerId,
      attempted: now.passesAttempted - before.passesAttempted,
      completed: now.passesCompleted - before.passesCompleted,
    });
  });
  return credits;
}

test("P5: a misplaced pass is not completed until a team-mate gets to it", () => {
  const credits = passCredits("P5");
  assert.ok(credits.length > 0);
  credits.forEach(({ where, owner, attempted, completed }) => {
    assert.equal(owner, null, `${where}: nobody has it yet`);
    assert.deepEqual({ attempted, completed }, { attempted: 1, completed: 0 }, where);
  });
});

test(
  "P6: a pass that goes out of play is never completed",
  () => {
    const credits = passCredits("P6");
    assert.ok(credits.length > 0);
    credits.forEach(({ where, attempted, completed }) =>
      assert.deepEqual({ attempted, completed }, { attempted: 1, completed: 0 }, where),
    );
  },
);
