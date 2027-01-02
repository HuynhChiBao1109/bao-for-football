const path = require("node:path");
process.env.NODE_PATH = path.resolve(__dirname, "..");
require("node:module").Module._initPaths();
require("ts-node/register");

const test = require("node:test");
const assert = require("node:assert/strict");
const {
  AERIAL_MEET_BALANCE,
  findHeaderMate,
  getHeaderPassChance,
  getJumpGap,
  getJumpSpots,
  settleAerialMeet,
} = require("../src/modules/match/match-aerial-meet.util.ts");
const { getCornerSpillChance } = require("../src/modules/match/match-corner-duel.util.ts");
const { createBatchMatchup } = require("../src/modules/match/simulation-lab/sim-batch.ts");
const { createSimReplay, replayMatch } = require("../src/modules/match/simulation-lab/sim-runner.ts");
const { loadMobileModule } = require("./helpers/mobile-module");

// logic.md 25.57: a lofted ball is contested in the air, by both sides at once.

const [GOAL, PASS, SHOOT, SAVE] = [7, 35, 36, 38];
const metres = (left, right) =>
  Math.hypot((left.x - right.x) * 0.68, (left.y - right.y) * 1.05);
const everybody = (frame) => [...frame.homePlayers, ...frame.awayPlayers];
const findPlayer = (frame, id) => everybody(frame).find((item) => item.userPlayerId === id);
const isCorner = (frame) =>
  frame.highlight.event === PASS && /phat goc/i.test(frame.highlight.label);

const man = (userPlayerId, x, y, role = "CM") => ({ userPlayerId, role, x, y });
function flight({ home, away, label = "chuyen bong", aerialDrop = {}, durationMs = 1500 }) {
  return {
    durationMs,
    possession: "home",
    ball: { x: 50, y: 40, ownerPlayerId: null, loose: { source: "pass", side: "home", aerialDrop } },
    highlight: { event: PASS, label, secondaryPlayerId: 1 },
    homePlayers: home,
    awayPlayers: away,
  };
}

let cached = null;
/** Each frame of eight matches with the frame before it. */
function getFrames() {
  if (cached) return cached;
  cached = [];
  for (let index = 0; index < 8; index += 1) {
    const matchup = createBatchMatchup({ matches: 999, seed: 20261230 }, index);
    let previous = null;
    replayMatch(
      createSimReplay({
        home: matchup.home,
        away: matchup.away,
        simulationSeed: matchup.simulationSeed,
      }),
      {
        keepTimeline: false,
        onFrame: (frame) => {
          if (previous) cached.push({ frame, previous });
          previous = frame;
        },
      },
    );
  }
  return cached;
}

test("TC2, TC3: both under the ball: both jump, on either side of it, at head height", () => {
  const frame = flight({ home: [man(1, 51, 40)], away: [man(2, 50, 41), man(3, 60, 40)] });
  settleAerialMeet(null, frame);
  assert.deepEqual(frame.highlight.aerial, { playerIds: [1, 2], height: AERIAL_MEET_BALANCE.headHeight });
  const [own, rival] = [frame.homePlayers[0], frame.awayPlayers[0]];
  for (const player of [own, rival]) {
    assert.ok(Math.abs(metres(player, frame.ball) - AERIAL_MEET_BALANCE.standMeters) < 0.05);
  }
  assert.ok(metres(own, rival) > 1.8, `${metres(own, rival)}`);
  // The duel is judged by where they came from, not by where they are put.
  assert.equal(getJumpGap(frame, 1), 1);
  assert.equal(getJumpGap(frame, 2), 1);
  assert.equal(getJumpGap(frame, 3), null);
});

test("TC5: on his own he takes it down, nobody jumps", () => {
  const frame = flight({ home: [man(1, 51, 40)], away: [man(2, 60, 50)] });
  settleAerialMeet(null, frame);
  assert.deepEqual(frame.highlight.aerial, { playerIds: [], height: AERIAL_MEET_BALANCE.chestHeight });
  assert.equal(getJumpGap(frame, 1), null);
});

test("TC3: nobody jumps for a ball on the grass, or one its receiver does not reach", () => {
  const ground = flight({ home: [man(1, 51, 40)], away: [man(2, 50, 41)], aerialDrop: undefined });
  ground.ball.loose.aerialDrop = null;
  settleAerialMeet(null, ground);
  assert.equal(ground.highlight.aerial, undefined);
  const late = flight({ home: [man(1, 60, 40)], away: [man(2, 50, 41)] });
  settleAerialMeet(null, late);
  assert.equal(late.highlight.aerial, undefined);
});

test("TC2: nobody is put where he could not have run to", () => {
  const frame = flight({ home: [man(1, 51, 40)], away: [man(2, 50, 41)], durationMs: 100 });
  const before = { homePlayers: [man(1, 51, 42)], awayPlayers: [man(2, 50, 41)] };
  settleAerialMeet(before, frame);
  assert.deepEqual([frame.homePlayers[0].x, frame.homePlayers[0].y], [51, 40]);
});

test("TC6: up to two on each side go up for a corner, never on top of each other", () => {
  const frame = flight({
    label: "X phat goc",
    aerialDrop: null,
    home: [man(1, 52, 40), man(4, 53, 41), man(5, 51, 42), man(6, 50, 40, "GK")],
    away: [man(2, 49, 40), man(3, 48, 41), man(7, 47, 40)],
  });
  settleAerialMeet(null, frame);
  const { playerIds } = frame.highlight.aerial;
  assert.equal(playerIds.length, 4);
  assert.ok(!playerIds.includes(6));
  const jumpers = playerIds.map((id) => findPlayer(frame, id));
  for (const [index, player] of jumpers.entries()) {
    for (const other of jumpers.slice(index + 1)) assert.ok(metres(player, other) > 1.3);
  }
  assert.equal(getJumpSpots([], frame.ball).length, 0);
});

test("TC7: he heads it on more from far out and from a narrow angle, and only to a free man", () => {
  const chance = (goalMeters, angleScore) =>
    getHeaderPassChance({ goalMeters, angleScore, attackAwareness: 75 });
  assert.ok(chance(6, 0.95) < 0.12, `${chance(6, 0.95)}`);
  assert.ok(chance(17, 0.95) > chance(6, 0.95) + 0.2);
  assert.ok(chance(6, 0.2) > chance(6, 0.95) + 0.15);
  assert.ok(chance(40, 0) <= 0.6);
  const pick = (opponents) =>
    findHeaderMate({
      from: { x: 40, y: 12 },
      mates: [
        { id: 1, position: { x: 50, y: 9 } },
        { id: 2, position: { x: 50, y: 15 } },
        { id: 3, position: { x: 41, y: 12 } },
      ],
      opponents,
      goal: { x: 50, y: 4 },
    })?.id ?? null;
  assert.equal(pick([]), 1);
  assert.equal(pick([{ x: 51, y: 9 }]), 2);
  assert.equal(pick([{ x: 51, y: 9 }, { x: 50, y: 16 }]), null);
});

test("TC7: a header goes to nobody who is offside", () => {
  const pick = (keeper) =>
    findHeaderMate({
      from: { x: 40, y: 14 },
      mates: [{ id: 1, position: { x: 50, y: 9 } }],
      opponents: [],
      offsideFrom: [{ x: 50, y: 5 }, keeper],
      goal: { x: 50, y: 4 },
    })?.id ?? null;
  assert.equal(pick({ x: 40, y: 8 }), 1);
  assert.equal(pick({ x: 40, y: 30 }), null);
});

test("TC7: whoever wins it in the air near goal heads it: no shot with the foot", () => {
  const won = getFrames().filter(
    ({ frame }) =>
      /thang tranh chap tren khong/.test(frame.highlight.label) &&
      [GOAL, SHOOT, SAVE].includes(frame.highlight.event),
  );
  for (const { frame } of won) {
    assert.match(frame.highlight.label.split("thang tranh chap")[1], /danh dau|cuu thua/i);
  }
});

test("TC7: a corner drops loose only in a close duel", () => {
  const even = getCornerSpillChance({ attackerScore: 70, defenderScore: 70 });
  assert.ok(even > 0.1 && even < 0.2);
  assert.ok(getCornerSpillChance({ attackerScore: 80, defenderScore: 70 }) < even);
  assert.equal(getCornerSpillChance({ attackerScore: 120, defenderScore: 70 }), 0);
});

test("TC3: in a match whoever jumps is in the duel of the next frame", () => {
  const met = getFrames().filter(
    // A half that ends with the ball in the air has no duel.
    ({ frame, previous }) =>
      previous.highlight.aerial?.playerIds.length >= 2 &&
      !/^Tick \d+: (Het gio|Ket thuc hiep)|^(Het gio|Ket thuc hiep)/.test(frame.highlight.label),
  );
  assert.ok(met.length >= 30, `${met.length} jumps`);
  const inDuel = met.filter(({ frame, previous }) => {
    if (isCorner(previous)) return true;
    return /tranh chap|pham loi|day nguoi/i.test(frame.highlight.label);
  });
  // The rest: the keeper comes for it.
  assert.ok(inDuel.length / met.length > 0.93, `${inDuel.length} of ${met.length}`);
  for (const { previous } of met) {
    const { playerIds } = previous.highlight.aerial;
    const sides = new Set(playerIds.map((id) => previous.homePlayers.some((p) => p.userPlayerId === id)));
    assert.equal(sides.size, 2, "both sides go up");
    for (const id of playerIds) {
      assert.ok(metres(findPlayer(previous, id), previous.ball) <= 3.6);
    }
  }
});

test("TC2: nobody runs faster than he can to jump", () => {
  let placed = 0;
  for (const { frame, previous } of getFrames()) {
    for (const id of frame.highlight.aerial?.playerIds ?? []) {
      const jumper = findPlayer(frame, id);
      // Whoever could not get to his jump spot stays where his own run took him.
      const gap = metres(jumper, frame.ball);
      if (Math.abs(gap - AERIAL_MEET_BALANCE.standMeters) > 0.02) continue;
      placed += 1;
      const pace = metres(findPlayer(previous, id), jumper) / (frame.durationMs / 1000);
      assert.ok(pace <= AERIAL_MEET_BALANCE.maxRunSpeed + 0.1, `${frame.highlight.label}: ${pace}`);
    }
  }
  assert.ok(placed >= 60, `${placed}`);
});

test("ST5: a corner is finished with the head, never with a first-time shot", () => {
  const finishes = getFrames().filter(
    ({ frame, previous }) => isCorner(previous) && [GOAL, SHOOT, SAVE].includes(frame.highlight.event),
  );
  for (const { frame } of finishes) assert.match(frame.highlight.label, /danh dau/i);
});

test("TC1: the state is plain data, the same after a trip through JSON", () => {
  const frames = getFrames().filter(({ frame }) => frame.highlight.aerial);
  assert.ok(frames.length >= 60, `${frames.length}`);
  for (const { frame } of frames) {
    assert.deepEqual(JSON.parse(JSON.stringify(frame.highlight.aerial)), frame.highlight.aerial);
  }
});

test("TC1, TC2: the app keeps the ball in the air and draws the jump over the change of frame", () => {
  const { getJumpShare, getMetFlightHeight, JUMP_RISE_MS, withAerialJump } =
    loadMobileModule("match/aerialJump.ts");
  assert.equal(getMetFlightHeight(6, 2.2, 0), 0);
  assert.equal(getMetFlightHeight(6, 2.2, 1), 2.2);
  assert.ok(getMetFlightHeight(6, 2.2, 0.5) > 6);
  const jump = { playerIds: ["7"], peakAt: 1000 };
  assert.equal(getJumpShare(null, 1000), 0);
  assert.equal(getJumpShare(jump, 1000), 1);
  assert.equal(getJumpShare(jump, 1000 - JUMP_RISE_MS), 0);
  assert.equal(getJumpShare(jump, 1000 + JUMP_RISE_MS * 2), 0);
  const [up, other] = withAerialJump([{ id: "7" }, { id: "8" }], jump, 900);
  assert.ok(up.jump > 0.8 && up.jump < 1);
  assert.equal(other.jump, undefined);
});

test("TC1: the app reads who jumps and how high, and does without when a number is missing", () => {
  const { normalizeSnapshot } = loadMobileModule("lib/normalizeMatchSnapshot.ts");
  const read = (aerial) =>
    normalizeSnapshot({ ball: {}, highlight: { aerial }, homePlayers: [], awayPlayers: [] })
      .highlight.aerial;
  assert.deepEqual(read({ playerIds: [1, 2], height: 2.2 }), { playerIds: ["1", "2"], height: 2.2 });
  assert.equal(read({ playerIds: [1] }), null);
  assert.equal(read(undefined), null);
});
