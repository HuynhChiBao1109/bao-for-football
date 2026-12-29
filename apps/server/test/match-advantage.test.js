const path = require("node:path");
process.env.NODE_PATH = path.resolve(__dirname, "..");
require("node:module").Module._initPaths();
require("ts-node/register");

const test = require("node:test");
const assert = require("node:assert/strict");
const {
  ADVANTAGE_BALANCE,
  advanceAdvantage,
  getAdvantageWorth,
  getKeepBallChance,
  judgeAdvantage,
} = require("../src/modules/match/match-advantage.util.ts");
const { getFoulSpot, isPenaltyFoul } = require("../src/modules/match/match-geometry.util.ts");
const { getSubstitutionStoppage } = require("../src/modules/match/match-substitution.util.ts");
const { toClientMatchSnapshot } = require("../src/modules/match/match-client-snapshot.util.ts");
const { createBatchMatchup } = require("../src/modules/match/simulation-lab/sim-batch.ts");
const { createSimReplay, replayMatch } = require("../src/modules/match/simulation-lab/sim-runner.ts");
const { loadMobileModule } = require("./helpers/mobile-module");

// logic.md 25.52: a foul that is played on because the fouled side has the advantage.

const [GOAL, FREE_KICK, PASS, SHOOT, DRIBBLE, INTERCEPTION, FOUL, THROW_IN, GOAL_RESET] = [
  7, 8, 35, 36, 39, 40, 49, 50, 48,
];
const everybody = (frame) => [...frame.homePlayers, ...frame.awayPlayers];

const SAMPLE = { minMatches: 8, maxMatches: 30, playOn: 4, calledBack: 1, owed: 1 };
let cached = null;
/**
 * Whole matches, frame by frame: about one advantage in two matches, so they
 * are played until each case has been seen (SAMPLE), not a fixed number.
 */
function getMatches() {
  if (cached) return cached;
  cached = [];
  const seen = { playOn: 0, calledBack: 0, owed: 0 };
  const isEnough = () =>
    cached.length >= SAMPLE.minMatches &&
    ["playOn", "calledBack", "owed"].every((key) => seen[key] >= SAMPLE[key]);
  for (let index = 0; index < SAMPLE.maxMatches && !isEnough(); index += 1) {
    const matchup = createBatchMatchup({ matches: 999, seed: 20261229 }, index);
    const frames = [];
    replayMatch(
      createSimReplay({
        home: matchup.home,
        away: matchup.away,
        simulationSeed: matchup.simulationSeed,
      }),
      { keepTimeline: false, onFrame: (frame) => frames.push(frame) },
    );
    frames.forEach((current, at) => {
      const kind = current.highlight.advantage?.kind;
      if (kind === "play_on") seen.playOn += 1;
      if (kind === "called_back") seen.calledBack += 1;
      if (!current.advantage && frames[at - 1]?.advantage?.card) seen.owed += 1;
    });
    cached.push(frames);
  }
  return cached;
}

const stats = { balance: 78, dribbling: 80 };
function player(userPlayerId, side, role, x, y) {
  return { userPlayerId, side, role, anchors: { x, y }, raw: { stats } };
}

/** Home attacks towards y = 4: a man away on the break, one defender well in front of him. */
function breakaway(extra = {}) {
  const fouled = player(1, "home", "ST", 50, 34);
  const offender = player(2, "away", "CB", 50, 36);
  return {
    running: null,
    situation: "after_beaten",
    offender,
    fouled,
    card: null,
    spot: { x: 50, y: 34 },
    players: [
      fouled,
      offender,
      player(3, "home", "LW", 25, 30),
      player(4, "away", "CB", 70, 12),
      player(5, "away", "GK", 50, 5),
    ],
    positionState: { players: new Map() },
    nextTick: 1,
    ...extra,
  };
}

/** Share of seeds in which the foul is played on. */
function playedOn(extra) {
  let count = 0;
  for (let nextTick = 1; nextTick <= 400; nextTick += 1) {
    if (judgeAdvantage(breakaway({ ...extra, nextTick }))) count += 1;
  }
  return count / 400;
}

test("LT1: he stays up more often with better balance, less often under a slide or a pull, never for certain", () => {
  const chance = (extra) => getKeepBallChance({ situation: "tackle", balance: 70, dribbling: 70, ...extra });
  assert.ok(chance({ balance: 90 }) > chance({}));
  assert.ok(chance({ dribbling: 90 }) > chance({}));
  assert.ok(chance({ sliding: true }) < chance({}));
  assert.ok(chance({ pulled: true }) < chance({}));
  assert.ok(chance({ situation: "after_beaten" }) > chance({}));
  assert.ok(chance({ situation: "aerial" }) < chance({}));
  assert.ok(chance({ situation: "after_beaten", balance: 200, dribbling: 200 }) <= 0.88);
  assert.ok(chance({ situation: "aerial", balance: 1, dribbling: 1 }) >= 0.08);
});

test("LT2: playing on is worth nothing deep in his own half, most with room and men ahead", () => {
  const worth = (extra) =>
    getAdvantageWorth({ side: "home", ball: { x: 50, y: 40 }, mates: [], outfieldOpponents: [], ...extra });
  const crowd = [38, 44, 50, 56, 62].map((x) => ({ x, y: 34 }));
  assert.equal(worth({ ball: { x: 50, y: 85 } }), 0);
  assert.ok(worth({}) > worth({ ball: { x: 50, y: 60 } }));
  assert.ok(worth({ outfieldOpponents: crowd }) < worth({}));
  assert.ok(worth({ outfieldOpponents: crowd, mates: [{ x: 30, y: 20 }, { x: 70, y: 20 }] }) > worth({ outfieldOpponents: crowd }));
  // A free kick in front of goal has its price; a clear chance is worth more than any of them.
  assert.ok(worth({ ball: { x: 50, y: 30 } }) < worth({ ball: { x: 12, y: 30 } }));
  assert.ok(worth({ ball: { x: 50, y: 30 }, clarity: 0.9 }) >= 0.9);
  // The away side attacks the other way.
  assert.equal(worth({ side: "away", ball: { x: 50, y: 15 } }), 0);
});

test("LT1–LT3: a chance, the same for the same seed; no advantage for a penalty, a red card or a second one", () => {
  const share = playedOn({});
  assert.ok(share > 0.1 && share < 0.8, `played on ${share}`);
  assert.deepEqual(judgeAdvantage(breakaway({ nextTick: 7 })), judgeAdvantage(breakaway({ nextTick: 7 })));
  const spot = { x: 50, y: 12 };
  assert.ok(isPenaltyFoul("home", spot));
  assert.equal(playedOn({ spot }), 0);
  assert.equal(playedOn({ card: "red" }), 0);
  assert.equal(playedOn({ running: { status: "over" } }), 0);
  assert.equal(playedOn({ fouled: player(1, "home", "GK", 50, 34) }), 0);
  // DG2: a clear chance goes on even under a red card, and only while he has the ball himself.
  assert.ok(playedOn({ card: "red", clarity: 0.9 }) > share);
  for (let nextTick = 1; nextTick <= 200; nextTick += 1) {
    const judged = judgeAdvantage(breakaway({ card: "red", clarity: 0.9, nextTick }));
    if (judged) assert.equal(judged.holder.userPlayerId, 1);
  }
});

test("LT1: when he goes down only a team-mate clearly nearer than any opponent takes the ball over", () => {
  const holders = (mateX, opponentX) => {
    const seen = new Set();
    const setup = breakaway();
    const players = [
      setup.fouled,
      setup.offender,
      player(3, "home", "CM", mateX, 34),
      player(4, "away", "CM", opponentX, 34),
    ];
    for (let nextTick = 1; nextTick <= 400; nextTick += 1) {
      const judged = judgeAdvantage(breakaway({ players, nextTick }));
      if (judged) seen.add(judged.holder.userPlayerId);
    }
    return [...seen].sort();
  };
  assert.deepEqual(holders(54, 80), [1, 3]);
  // Too far away, or an opponent just as near: he keeps it himself or the whistle goes.
  assert.deepEqual(holders(75, 90), [1]);
  assert.deepEqual(holders(54, 47), [1]);
});

const state = (extra = {}) => ({
  status: "running",
  side: "home",
  spot: { x: 40, y: 45 },
  offenderPlayerId: 2,
  fouledPlayerId: 1,
  card: null,
  elapsedMs: 0,
  ...extra,
});
function frame(event, extra = {}) {
  return {
    durationMs: 800,
    possession: "home",
    ball: { x: 50, y: 40, ownerPlayerId: 1, lastTouchSide: "home", loose: null },
    highlight: { event, teamSide: "home" },
    homePlayers: [{ userPlayerId: 1, card: null }],
    awayPlayers: [{ userPlayerId: 2, card: null }],
    ...extra,
  };
}
const step = (before, next) => {
  advanceAdvantage({ advantage: before }, next);
  return next;
};
const lostBall = { possession: "away", ball: { x: 50, y: 40, ownerPlayerId: 2, loose: null } };

test("LT5: called back when the ball is lost in time; not after a shot, not after the window", () => {
  assert.equal(step(state(), frame(INTERCEPTION, lostBall)).advantage.status, "lost");
  const out = { x: 2, y: 40, ownerPlayerId: null, loose: null };
  assert.equal(step(state(), frame(PASS, { ball: { ...out, lastTouchSide: "home" } })).advantage.status, "lost");
  assert.equal(step(state(), frame(PASS, { ball: { ...out, lastTouchSide: "away" } })).advantage.status, "running");
  assert.equal(step(state(), frame(PASS)).advantage.status, "running");
  assert.equal(step(state(), frame(SHOOT)).advantage, undefined);
  const late = state({ elapsedMs: ADVANTAGE_BALANCE.windowMs });
  assert.equal(step(late, frame(INTERCEPTION, lostBall)).advantage, undefined);
  // A loose ball is nobody's yet.
  const loose = { ...lostBall.ball, ownerPlayerId: null, loose: { source: "touch", side: "away" } };
  assert.equal(step(state(), frame(PASS, { possession: "away", ball: loose })).advantage.status, "running");
  // No substitution comes in before the whistle.
  assert.equal(getSubstitutionStoppage({ ...frame(PASS), advantage: state({ status: "lost" }) }), null);
});

test("LT6: the card waits for the next dead ball; a second yellow is a red, and a red foul played on a yellow", () => {
  const booked = state({ card: "yellow" });
  const goesOn = step(booked, frame(SHOOT));
  assert.equal(goesOn.advantage.status, "over");
  assert.equal(goesOn.awayPlayers[0].card, null);
  // The goal itself is not disturbed.
  assert.equal(step(goesOn.advantage, frame(GOAL)).awayPlayers[0].card, null);
  const dead = step(goesOn.advantage, frame(THROW_IN));
  assert.equal(dead.awayPlayers[0].card, "yellow");
  assert.equal(dead.advantage, undefined);
  assert.deepEqual(dead.highlight.advantage, {
    kind: "late_card",
    offenderPlayerId: 2,
    fouledPlayerId: 1,
    card: "yellow",
  });
  const secondYellow = step(
    booked,
    frame(GOAL_RESET, { awayPlayers: [{ userPlayerId: 2, card: "yellow" }] }),
  );
  assert.equal(secondYellow.awayPlayers[0].card, "red");
  assert.equal(step(state({ card: "red" }), frame(THROW_IN)).awayPlayers[0].card, "yellow");
});

test("LT4–LT5: in whole matches play goes on, or the free kick is taken where the foul was", () => {
  let [playOn, calledBack, whistled] = [0, 0, 0];
  for (const frames of getMatches()) {
    frames.forEach((current, at) => {
      if (at === 0) return;
      const notice = current.highlight.advantage;
      const previous = frames[at - 1];
      if (current.highlight.event === FOUL) whistled += 1;
      if (notice?.kind === "play_on") {
        playOn += 1;
        const { side, spot, offenderPlayerId } = current.advantage;
        assert.notEqual(current.highlight.event, FOUL);
        assert.ok(!isPenaltyFoul(side, spot));
        const offender = everybody(current).find((item) => item.userPlayerId === offenderPlayerId);
        const before = everybody(previous).find((item) => item.userPlayerId === offenderPlayerId);
        // LT6: no card yet.
        if (offender) assert.equal(offender.card ?? null, before.card ?? null);
        assert.equal(current.matchStats[side].fouls, previous.matchStats[side].fouls);
      }
      if (notice?.kind === "called_back") {
        calledBack += 1;
        assert.equal(current.highlight.event, FOUL);
        assert.equal(previous.advantage.status, "lost");
        const next = frames[at + 1];
        if (next?.highlight.event === FREE_KICK) {
          const spot = getFoulSpot(current);
          assert.ok(Math.hypot(next.ball.x - spot.x, next.ball.y - spot.y) < 0.02);
          assert.equal(next.possession, current.advantage.side);
          // The ball is carried back, it does not jump.
          assert.ok(Math.hypot(next.ball.fromX - current.ball.x, next.ball.fromY - current.ball.y) < 0.02);
        }
        assert.equal(next?.advantage, undefined);
      }
    });
  }
  assert.ok(playOn >= SAMPLE.playOn, `${playOn} played on`);
  assert.ok(calledBack >= SAMPLE.calledBack && calledBack <= playOn, `${calledBack} called back`);
  assert.ok(playOn < whistled / 2, `${playOn} of ${whistled}`);
});

test("LT6: no card is forgotten, and the state stays on the server", () => {
  let owed = 0;
  for (const frames of getMatches()) {
    let pending = null;
    for (const current of frames) {
      if (pending && !current.advantage) {
        const offender = everybody(current).find((item) => item.userPlayerId === pending.offenderPlayerId);
        if (offender) assert.ok(offender.card === "yellow" || offender.card === "red");
        owed += 1;
      }
      pending = current.advantage?.card ? current.advantage : null;
      if (current.advantage) {
        const sent = toClientMatchSnapshot(current);
        assert.equal(sent.advantage, undefined);
        assert.deepEqual(sent.highlight.advantage, current.highlight.advantage);
      }
    }
    assert.equal(pending, null);
  }
  assert.ok(owed >= SAMPLE.owed, `${owed} cards owed`);
});

test("app: the banner says who fouled whom, why the whistle is late, and whose card it is", () => {
  const matchEvents = loadMobileModule("match/matchEvents.ts");
  const shown = (event, advantage, label = "") => ({
    highlight: {
      event,
      label,
      teamSide: "home",
      actorPlayerId: "7",
      secondaryPlayerId: "9",
      advantage: { offenderPlayerId: "9", fouledPlayerId: "7", card: null, ...advantage },
    },
    homePlayers: [{ id: "7", name: "Kairo" }],
    awayPlayers: [{ id: "9", name: "Loki" }],
    ball: { x: 50, y: 50 },
  });
  const goesOn = shown(DRIBBLE, { kind: "play_on" });
  assert.equal(matchEvents.getStoppageInfo(goesOn), null);
  assert.deepEqual(matchEvents.getAdvantageInfo(goesOn), {
    title: "Lợi thế!",
    detail: "Loki phạm lỗi với Kairo, trọng tài cho đá tiếp",
  });
  const back = shown(FOUL, { kind: "called_back", card: "yellow" }, "Tick 5: Loki pham loi voi Kairo, nhan the yellow");
  assert.equal(matchEvents.getAdvantageInfo(back), null);
  assert.equal(
    matchEvents.getStoppageInfo(back).detail,
    "Hết lợi thế: Loki phạm lỗi với Kairo. Thẻ vàng.",
  );
  const late = shown(FREE_KICK, { kind: "late_card", card: "yellow" });
  assert.equal(
    matchEvents.getStoppageInfo(late).detail,
    "Đá phạt cho đội nhà. Loki nhận thẻ vàng vì pha phạm lỗi trước đó",
  );
});
