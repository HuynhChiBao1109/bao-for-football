const path = require("node:path");
process.env.NODE_PATH = path.resolve(__dirname, "..");
require("node:module").Module._initPaths();
require("ts-node/register");

const test = require("node:test");
const assert = require("node:assert/strict");
const {
  FOUL_CONTACT_BALANCE,
  getFirstMeeting,
  getFoulBallPath,
  getLooseFoulContact,
  getTackleFoulContact,
} = require("../src/modules/match/match-foul-contact.util.ts");
const { isPenaltyFoul } = require("../src/modules/match/match-geometry.util.ts");
const { isInPenaltyArea } = require("../src/modules/match/match-pitch.util.ts");
const { createBatchMatchup } = require("../src/modules/match/simulation-lab/sim-batch.ts");
const { createSimReplay, replayMatch } = require("../src/modules/match/simulation-lab/sim-runner.ts");
const { loadMobileModule } = require("./helpers/mobile-module");

// logic.md 25.55: the offender is seen to run into his man before the referee whistles.

const [TACKLE, SLIDE_TACKLE, FOUL] = [42, 43, 49];
const metres = (left, right) =>
  Math.hypot((left.x - right.x) * 0.68, (left.y - right.y) * 1.05);
const everybody = (frame) => [...frame.homePlayers, ...frame.awayPlayers];
const findPlayer = (frame, id) => everybody(frame).find((item) => item.userPlayerId === id);

function player(userPlayerId, side, x, y, speed = 70) {
  return { userPlayerId, side, role: "CM", anchors: { x, y }, raw: { stats: { speed } } };
}
const positions = (players, velocity = {}) => ({
  players: new Map(
    players.map((item) => [
      item.userPlayerId,
      { ...item.anchors, vx: 0, vy: 0, ...(velocity[item.userPlayerId] ?? {}) },
    ]),
  ),
});

let cached = null;
/** Frames of eight matches with the frame before each. */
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
const getFouls = () =>
  getFrames().filter(
    ({ frame }) =>
      frame.highlight.event === FOUL && frame.highlight.advantage?.kind !== "called_back",
  );

test("FT2: two men running at each other meet between them, before the end of the line", () => {
  const head = getFirstMeeting({
    runner: { x: 50, y: 60 },
    runnerTo: { x: 50, y: 48 },
    runnerPace: 7,
    chaser: { x: 50, y: 46 },
    chaserPace: 7,
  });
  assert.ok(head.point.y < 59 && head.point.y > 50, `${head.point.y}`);
  assert.ok(head.seconds > 0.6 && head.seconds < 1.1, `${head.seconds}`);
  // A man already on him meets him at once.
  const tight = getFirstMeeting({
    runner: { x: 50, y: 60 },
    runnerTo: { x: 50, y: 48 },
    runnerPace: 7,
    chaser: { x: 50.5, y: 60 },
    chaserPace: 7,
  });
  assert.equal(tight.seconds, 0);
});

test("FT1, FT3: the further he has to come, the later the contact and the whistle", () => {
  const fouled = player(1, "home", 50, 50);
  const contactFrom = (y) => {
    const offender = player(2, "away", 50, y);
    return getTackleFoulContact({
      offender,
      fouled,
      judgedSpot: { x: 50, y: 49.5 },
      positionState: positions([fouled, offender]),
    });
  };
  const near = contactFrom(49);
  const far = contactFrom(44);
  assert.ok(far.contactAtMs > near.contactAtMs);
  for (const contact of [near, far]) {
    assert.ok(contact.contactAtMs >= FOUL_CONTACT_BALANCE.minContactMs);
    assert.ok(contact.contactAtMs <= FOUL_CONTACT_BALANCE.maxContactMs);
    assert.equal(contact.whistleAtMs, contact.contactAtMs + FOUL_CONTACT_BALANCE.whistleDelayMs);
    assert.equal(contact.durationMs, contact.whistleAtMs + FOUL_CONTACT_BALANCE.holdMs);
    assert.ok(metres(contact.offenderAt, contact.fouledAt) <= 1.2);
    const path = getFoulBallPath({ x: 50, y: 50 }, contact);
    assert.deepEqual(path.at(-1), contact.spot);
  }
});

test("FT1: the steps he still takes never turn a free kick into a penalty", () => {
  // Home attacks towards y = 4: running at the edge of the box, fouled just outside it.
  const fouled = player(1, "home", 50, 20.6);
  const offender = player(2, "away", 50, 25);
  const judgedSpot = { x: 50, y: 20.2 };
  assert.equal(isInPenaltyArea(judgedSpot, "home"), false);
  const contact = getTackleFoulContact({
    offender,
    fouled,
    judgedSpot,
    positionState: positions([fouled, offender], { 1: { vx: 0, vy: -7 } }),
  });
  assert.equal(isPenaltyFoul("home", contact.spot), false);
});

test("FT6: a foul in a 50/50 waits for the later of the two", () => {
  const spot = { x: 50, y: 50 };
  const fouled = player(1, "home", 50, 51);
  const offender = player(2, "away", 50, 45);
  const contact = getLooseFoulContact({
    offender,
    fouled,
    spot,
    positionState: positions([fouled, offender]),
  });
  assert.ok(contact.contactAtMs > 500, `${contact.contactAtMs}`);
  assert.deepEqual(contact.spot, spot);
  assert.ok(metres(contact.offenderAt, contact.fouledAt) <= 1.2);
});

test("FT1–FT4: in a match the offender is at his man when every foul is whistled", () => {
  const fouls = getFouls();
  assert.ok(fouls.length >= 15, `${fouls.length} fouls`);
  for (const { frame, previous } of fouls) {
    const { contactAtMs, whistleAtMs, restartHoldMs, actorPlayerId, secondaryPlayerId, label } =
      frame.highlight;
    assert.ok(contactAtMs > 0 && contactAtMs < whistleAtMs, label);
    assert.equal(whistleAtMs + restartHoldMs, frame.durationMs, label);
    const fouled = findPlayer(frame, actorPlayerId);
    const offender = findPlayer(frame, secondaryPlayerId);
    assert.ok(metres(fouled, offender) <= 1.2, `${label}: ${metres(fouled, offender)} m apart`);
    assert.ok(metres(fouled, frame.ball) <= 3, `${label}: ball ${metres(fouled, frame.ball)} m`);
    for (const id of [actorPlayerId, secondaryPlayerId]) {
      const pace =
        metres(findPlayer(previous, id), findPlayer(frame, id)) / (whistleAtMs / 1000);
      assert.ok(pace <= FOUL_CONTACT_BALANCE.maxRunPace + 0.2, `${label}: ${pace} m/s`);
    }
  }
});

test("FT2: a tackle on the carry does not send the ball off alone to the defender", () => {
  const gaps = getFrames()
    .filter(
      ({ frame }) =>
        [TACKLE, SLIDE_TACKLE].includes(frame.highlight.event) &&
        !frame.highlight.outcome &&
        !frame.highlight.advantage,
    )
    .map(({ frame }) =>
      metres(
        findPlayer(frame, frame.highlight.actorPlayerId),
        findPlayer(frame, frame.highlight.secondaryPlayerId),
      ),
    )
    .sort((left, right) => left - right);
  assert.ok(gaps.length >= 40, `${gaps.length} tackles`);
  // Measured before: one tackle in ten ended with the two more than 10 m apart.
  assert.ok(gaps[Math.floor(gaps.length * 0.9)] < 5, `${gaps[Math.floor(gaps.length * 0.9)]}`);
});

test("FT3: the app holds the banner back until the whistle", () => {
  const { getStoppageInfo } = loadMobileModule("match/matchEvents.ts");
  const { frame } = getFouls()[0];
  const shown = {
    ...frame,
    homePlayers: frame.homePlayers.map((item) => ({ ...item, id: String(item.userPlayerId) })),
    awayPlayers: frame.awayPlayers.map((item) => ({ ...item, id: String(item.userPlayerId) })),
  };
  assert.equal(getStoppageInfo({ ...shown, whistlePending: true }), null);
  assert.ok(getStoppageInfo({ ...shown, whistlePending: false }).title);
});
