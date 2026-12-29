/**
 * logic.md 7.9 (plan.md 44.10): what the app does with substitutions, against
 * the server. The app cannot import server code, so its reading of the frames,
 * its copy of the rules and its table of the server's refusals are kept in
 * step by hand (apps/mobile/src/lib/substitutions.ts); this test fails when
 * they drift apart.
 *
 * - Reading: real engine frames, trimmed for the client as the socket sends
 *   them, go through the app's normaliser and keep the bench, who went off,
 *   every substitution made, the counts and each player's slot (TH6).
 * - Rules: the app's check of a pair gives the server's reason, on the frames
 *   of a played match and on states built to reach every reason (TN2, TN6,
 *   RV1–RV4, LA2).
 * - Refusals: every reason the server knows has a text in both languages; an
 *   HTTP refusal, which carries the words only, is found by them; a reason or
 *   words the app has never seen fall back to the server's own text (LA).
 * - The coach's orders: what the list shows as the frames arrive (GT3).
 *
 * No database. Run: node --test test/substitution-mobile.test.js
 */
const path = require("node:path");
const fs = require("node:fs");

const root = fs.realpathSync.native(path.resolve(__dirname, ".."));
process.env.NODE_PATH = root;
require("node:module").Module._initPaths();
require("reflect-metadata");
require(path.join(root, "node_modules/ts-node")).register({
  transpileOnly: true,
  project: path.join(root, "tsconfig.json"),
});

const { test } = require("node:test");
const assert = require("node:assert/strict");

const load = (file) => require(path.join(root, "src", file));
const commands = load("modules/match/match-commands.util.ts");
const sub = load("modules/match/match-substitution.util.ts");
const { toClientMatchSnapshot } = load("modules/match/match-client-snapshot.util.ts");
const { createMatch, play, pickFromBench } = require("./helpers/substitution-match")(load);
const { loadMobileModule, setMobileLanguage } = require("./helpers/mobile-module");

const mobile = loadMobileModule("lib/substitutions.ts");
const { normalizeSnapshot } = loadMobileModule("lib/normalizeMatchSnapshot.ts");
const { substitutions: texts } = loadMobileModule("i18n/locales/substitutions.ts");

const SIDES = ["home", "away"];
const plain = (value) => JSON.parse(JSON.stringify(value));

/** Deterministic pseudo-random numbers, so the parity checks cover many shapes and repeat. */
function makeRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state ^ (state >>> 15), 2246822519) + 0x9e3779b9) >>> 0;
    return state / 0x1_0000_0000;
  };
}

/** A frame as the app holds it: trimmed for the client, sent as JSON, read by the app's normaliser. */
function toAppFrame(snapshot) {
  return normalizeSnapshot(plain(toClientMatchSnapshot(snapshot)));
}

function lineupsOf(snapshot) {
  return {
    homeLineup: snapshot.homePlayers,
    awayLineup: snapshot.awayPlayers,
    substitutions: snapshot.substitutions ?? null,
  };
}

/** The server's answer to an order sent now, as a reason code (null = accepted). */
function serverReason(queue, snapshot, side, offUserPlayerId, onUserPlayerId) {
  return (
    commands.checkSubstitutionCommand({
      queue,
      lineups: lineupsOf(snapshot),
      latestSnapshot: snapshot,
      side,
      payload: { offUserPlayerId, onUserPlayerId },
    })?.reason ?? null
  );
}

/** The app's answer to the same order, from the frame as it holds it and the orders GET /matches/:id lists (TH7). */
function appReason(queue, frame, side, offId, onId) {
  return mobile.checkSubstitutionOrder({
    players: side === "home" ? frame.homePlayers : frame.awayPlayers,
    side: frame.substitutions?.[side] ?? null,
    offId: String(offId),
    onId: String(onId),
    waiting: mobile.normalizePendingSubstitutions(plain(commands.getPendingSubstitutions(queue, side))),
    phase: frame.phase,
    frameId: Number(frame.frameId),
  });
}

/** Every pair worth asking about in a state: each player on the pitch with each on the bench, and ids that are wrong. */
function pairsOf(snapshot, side) {
  const players = side === "home" ? snapshot.homePlayers : snapshot.awayPlayers;
  const state = snapshot.substitutions?.[side];
  const bench = state?.bench ?? [];
  const pairs = [];
  for (const off of players) for (const on of bench) pairs.push([off.userPlayerId, on.userPlayerId]);
  const someoneOn = players[3]?.userPlayerId ?? 1;
  const someoneBenched = bench[0]?.userPlayerId ?? 999001;
  pairs.push([999999, someoneBenched]); // nobody
  pairs.push([someoneBenched, someoneBenched]); // a bench player as the one going off
  pairs.push([someoneOn, 999999]); // nobody on the bench
  pairs.push([someoneOn, players[5]?.userPlayerId ?? 999998]); // a player on the pitch as the one coming on
  for (const gone of state?.off ?? []) {
    pairs.push([gone.userPlayerId, someoneBenched]); // already off
    pairs.push([someoneOn, gone.userPlayerId]); // cannot come back
  }
  return pairs;
}

function assertSameSide(app, server, label) {
  assert.equal(app.auto, Boolean(server.auto), `${label}: auto`);
  for (const key of ["subsUsed", "subsAllowed", "subWindowsUsed", "subWindowsAllowed"]) {
    assert.equal(app[key], server[key], `${label}: ${key}`);
  }
  assert.equal(app.lastWindowFrameId, server.lastWindowFrameId ?? null, `${label}: lastWindowFrameId`);
  assert.deepEqual(
    app.bench.map((player) => [player.id, player.name, player.position, player.ovr, player.stamina, player.positions]),
    server.bench.map((player) => [
      String(player.userPlayerId),
      player.name,
      // CAM naming: a stored AM is written CAM in the app.
      sub.getPrimaryPosition(player) === "AM" ? "CAM" : sub.getPrimaryPosition(player),
      Math.round(sub.getRosterOvr(player)),
      player.stats.stamina,
      plain(player.positions),
    ]),
    `${label}: bench`,
  );
  assert.deepEqual(
    app.off.map((player) => [player.id, player.name, player.role, player.card, player.stamina, player.frameId]),
    server.off.map((player) => [
      String(player.userPlayerId),
      player.name,
      player.role,
      player.card ?? null,
      player.stamina,
      player.frameId,
    ]),
    `${label}: off`,
  );
  assert.deepEqual(
    app.made,
    plain(server.made).map((record) => ({ ...record, offId: String(record.offId), onId: String(record.onId) })),
    `${label}: made`,
  );
}

test("TH6 / GT3 / GT9: a played match read by the app, frame by frame, with the coach's orders followed", () => {
  // Home is coached from the app; away is run by the engine's coach, so both ways of substituting are in the frames.
  const { replay } = createMatch(0, { auto: { away: true } });
  const random = makeRandom(4410);
  const reasons = new Map();
  let orders = [];
  let asked = 0;
  let framesWithChange = 0;

  const result = play(replay, {
    coach: ({ frameId, latest, queue }) => {
      if (!latest) return [];
      const frame = toAppFrame(latest);
      // The rules, on the real state of this frame, with the real queue.
      for (const side of SIDES) {
        for (const [offId, onId] of pairsOf(latest, side)) {
          const expected = serverReason(queue, latest, side, offId, onId);
          assert.equal(
            appReason(queue, frame, side, offId, onId),
            expected,
            `frame ${frameId} ${side} ${offId} -> ${onId}`,
          );
          reasons.set(expected, (reasons.get(expected) ?? 0) + 1);
          asked += 1;
        }
      }
      // The coach orders a change now and again; the server's own check decides.
      if (frameId % 17 !== 5) return [];
      const state = latest.substitutions.home;
      const outfield = latest.homePlayers.filter((player) => player.role !== "GK" && player.card !== "red");
      const off = outfield[Math.floor(random() * outfield.length)];
      const on = off ? pickFromBench(state, off) : null;
      return off && on
        ? [{ side: "home", payload: { offUserPlayerId: off.userPlayerId, onUserPlayerId: on.userPlayerId } }]
        : [];
    },
    onFrame: (snapshot, previous, info) => {
      const frame = toAppFrame(snapshot);
      assert.ok(frame.substitutions, `frame ${info.frameId}: the app keeps the substitution state`);
      for (const side of SIDES) {
        assertSameSide(frame.substitutions[side], snapshot.substitutions[side], `frame ${info.frameId} ${side}`);
        const players = side === "home" ? snapshot.homePlayers : snapshot.awayPlayers;
        const shown = side === "home" ? frame.homePlayers : frame.awayPlayers;
        assert.deepEqual(
          shown.map((player) => [String(player.id), player.role, player.position]),
          players.map((player) => [String(player.userPlayerId), player.role, player.displayRole]),
          `frame ${info.frameId} ${side}: each player keeps his slot and the position shown`,
        );
      }
      // Reading twice changes nothing (GET /matches/:id is read through the same function).
      assert.deepEqual(mobile.normalizeSubstitutions(frame.substitutions), frame.substitutions);

      // GT4: the substitutions of this frame, with both names, for the notice on the pitch.
      const now = SIDES.flatMap((side) =>
        snapshot.substitutions[side].made
          .filter((record) => record.frameId === snapshot.frameId)
          .map((record) => ({ side, record })),
      );
      const lines = mobile.listSubstitutions(frame, Number(frame.frameId));
      assert.equal(lines.length, now.length, `frame ${info.frameId}: changes of this frame`);
      if (now.length) framesWithChange += 1;
      now.forEach(({ side, record }) => {
        const line = lines.find((item) => item.side === side && item.onId === String(record.onId));
        assert.ok(line, `frame ${info.frameId}: ${side} ${record.onId} is announced`);
        const players = side === "home" ? snapshot.homePlayers : snapshot.awayPlayers;
        assert.equal(line.onName, players.find((player) => player.userPlayerId === record.onId).name);
        assert.equal(
          line.offName,
          snapshot.substitutions[side].off.find((player) => player.userPlayerId === record.offId).name,
        );
      });
    },
  });

  assert.ok(result.finished, "the match is played to the end");
  assert.ok(asked > 20000, `enough pairs were compared (${asked})`);
  assert.ok(framesWithChange >= 2, "substitutions were made in several frames");
  for (const reason of [null, "player_not_on_pitch", "player_not_on_bench", "keeper_only_in_goal", "keeper_required"]) {
    assert.ok(reasons.get(reason) > 0, `the match reached "${reason}"`);
  }

  // GT3, replayed from what the helper recorded: accepted orders, then what the frames showed.
  const final = toAppFrame(result.last);
  const homeMade = final.substitutions.home.made;
  assert.ok(result.accepted.length >= 3, "the coach had orders accepted");
  for (const accepted of result.accepted) {
    const command =
      result.applied.find((item) => item.id === accepted.id) ??
      result.dropped.find((item) => item.command.id === accepted.id)?.command ??
      result.queue.pending.find((item) => item.id === accepted.id);
    // Not found: replaced by a later order that named the same player (TN7), which removed it from the app's list too.
    if (!command) continue;
    const pair = { offId: String(command.payload.offUserPlayerId), onId: String(command.payload.onUserPlayerId) };
    orders = mobile.addAcceptedOrder(orders, { commandId: accepted.id, ...pair, replacedCommandIds: accepted.replacedIds }, 1);
  }
  assert.ok(orders.length >= 3);
  // An order the app already holds is not added twice (the socket and the HTTP answer both say "accepted").
  assert.equal(mobile.addAcceptedOrder(orders, { ...orders[0] }, 2), orders);

  // Before any frame shows them, nothing changes; the same array comes back.
  assert.equal(mobile.settleSubstitutionOrders(orders, { made: [], ended: false }), orders);

  // The final frame: what was made has left the list, what was not is "not made: the match ended".
  const settled = mobile.settleSubstitutionOrders(orders, { made: homeMade, ended: true });
  const coachMade = homeMade.filter((record) => record.by === "coach");
  assert.ok(coachMade.length >= 3, "the frames show the coach's substitutions");
  for (const order of orders) {
    const made = homeMade.some((record) => record.offId === order.offId && record.onId === order.onId);
    const after = settled.find((item) => item.commandId === order.commandId);
    if (made) {
      assert.equal(after, undefined, `${order.commandId} was made: it leaves the waiting list`);
    } else {
      assert.equal(after.status, "refused");
      assert.equal(mobile.refusalCodeOf(after.refusal), "match_ended");
    }
  }
  // Each of the coach's substitutions in the frames is one of his orders.
  for (const record of coachMade) {
    assert.ok(orders.some((order) => order.offId === record.offId && order.onId === record.onId));
  }
  // What the server dropped at the dead ball it says with a reason the app can word (LA7).
  for (const { rejection } of result.dropped) {
    assert.ok(mobile.refusalCodeOf(rejection), `dropped with "${rejection.reason}"`);
  }

  // GT9: the list of the end of the match, and the minutes behind the EXP note (NR3 / NR5).
  const all = mobile.listSubstitutions(final);
  assert.equal(all.length, final.substitutions.home.made.length + final.substitutions.away.made.length);
  assert.ok(all.length >= 4);
  assert.deepEqual(
    all.map((line) => line.frameId),
    [...all.map((line) => line.frameId)].sort((left, right) => left - right),
    "in the order they were made",
  );
  assert.ok(all.every((line) => line.onName && line.offName), "every line names both players");
  assert.ok(all.some((line) => line.side === "away"), "the opponent's substitutions are listed too");

  const appMinutes = mobile.getSubstituteMinutes(final);
  const serverMinutes = sub.getMinutesPlayed(result.last);
  // Came on and was sent off: in neither list of the final frame, his minutes are not known (NR3).
  const known = new Set(
    SIDES.flatMap((side) => [
      ...(side === "home" ? final.homePlayers : final.awayPlayers),
      ...final.substitutions[side].off,
    ]).map((player) => String(player.id)),
  );
  const involved = new Set(all.flatMap((line) => [line.onId, line.offId]).filter((id) => known.has(id)));
  assert.deepEqual([...appMinutes.keys()].sort(), [...involved].sort(), "only those who came on or went off");
  for (const [id, minutes] of appMinutes) {
    // The app counts whole minutes of the clock on screen; the server counts seconds.
    assert.ok(
      Math.abs(minutes - serverMinutes.get(Number(id))) <= 1,
      `player ${id}: ${minutes} min in the app, ${serverMinutes.get(Number(id))} on the server`,
    );
  }
});

test("TN1: a match without a bench has no substitution state and the app says why nothing can be sent", () => {
  const { replay } = createMatch(0, { bench: false });
  const { last } = play(replay, { stopAfterFrame: 0 });
  const frame = toAppFrame(last);
  assert.equal(frame.substitutions, null);
  const queue = commands.createMatchCommandQueue();
  const off = last.homePlayers[4].userPlayerId;
  assert.equal(serverReason(queue, last, "home", off, 120), "no_bench");
  assert.equal(appReason(queue, frame, "home", off, 120), "no_bench");
  assert.deepEqual(mobile.listSubstitutions(frame), []);
  assert.equal(mobile.getSubstituteMinutes(frame).size, 0);
  // Nothing readable is "no state", never a crash.
  for (const value of [undefined, null, "x", 3, [], {}, { home: {} }, { home: null, away: {} }]) {
    assert.equal(mobile.normalizeSubstitutions(value), null);
  }
});

test("TN2 / TN6 / RV1–RV4 / LA2: the app's check of a pair gives the server's reason in every state", () => {
  const { replay } = createMatch(0);
  const { last: kickoff } = play(replay, { stopAfterFrame: 2 });
  const random = makeRandom(7900);
  const pick = (list) => list[Math.floor(random() * list.length)];
  const reasons = new Map();
  const budgets = { closed: 0, waitsForHalfTime: 0, open: 0 };

  for (let round = 0; round < 500; round += 1) {
    const side = pick(SIDES);
    const key = side === "home" ? "homePlayers" : "awayPlayers";
    const base = kickoff.substitutions[side];
    const frameId = Number(kickoff.frameId) + Math.floor(random() * 300);
    const benchShape = pick(["full", "full", "full", "no_keeper", "keepers_only", "empty_with_off", "nothing"]);
    const bench =
      benchShape === "no_keeper"
        ? base.bench.filter((player) => sub.getPrimaryPosition(player) !== "GK")
        : benchShape === "keepers_only"
          ? base.bench.filter((player) => sub.getPrimaryPosition(player) === "GK")
          : benchShape === "full"
            ? base.bench
            : [];
    const off =
      benchShape === "empty_with_off" || random() < 0.3
        ? [{ ...kickoff[key][9], userPlayerId: 880001, frameId: 1, offSecond: 10 }]
        : [];
    const state = {
      ...base,
      bench,
      off: benchShape === "nothing" ? [] : off,
      subsUsed: pick([0, 1, 3, 4, 5]),
      subWindowsUsed: pick([0, 1, 2, 3, 3]),
      // The frame made next is frameId + 1: the last two are "still the same stoppage" (TN4).
      lastWindowFrameId: pick([null, frameId - 6, frameId - 1, frameId, frameId + 1]),
    };
    const carded = random() < 0.5 ? pick(kickoff[key]).userPlayerId : null;
    const snapshot = {
      ...kickoff,
      frameId,
      tick: frameId,
      phase: pick(["first_half", "half_time", "second_half", "second_half", "full_time"]),
      [key]: kickoff[key].map((player) =>
        player.userPlayerId === carded ? { ...player, card: pick(["red", "yellow"]) } : player,
      ),
      substitutions: { ...kickoff.substitutions, [side]: state },
    };

    // Orders that already wait: they count toward the five unless the new one replaces them (LA2, TN7).
    let queue = commands.createMatchCommandQueue();
    const waiting = Math.floor(random() * 4);
    for (let index = 0; index < waiting && bench.length; index += 1) {
      const enqueued = commands.enqueueMatchCommand(
        queue,
        {
          id: `w${round}-${index}`,
          type: "substitution",
          side,
          payload: { offUserPlayerId: pick(snapshot[key]).userPlayerId, onUserPlayerId: pick(bench).userPlayerId },
        },
        frameId,
      );
      if (enqueued.ok) queue = enqueued.queue;
    }

    const frame = toAppFrame(snapshot);
    for (const [offId, onId] of pairsOf(snapshot, side)) {
      const expected = serverReason(queue, snapshot, side, offId, onId);
      assert.equal(
        appReason(queue, frame, side, offId, onId),
        expected,
        `round ${round} ${side} ${benchShape} ${snapshot.phase} used ${state.subsUsed}/${state.subWindowsUsed} waiting ${waiting}: ${offId} -> ${onId}`,
      );
      reasons.set(expected, (reasons.get(expected) ?? 0) + 1);
    }

    // GT7: what the tab says is left agrees with the server's own window rule.
    const appState = frame.substitutions?.[side] ?? null;
    const pending = commands.getPendingSubstitutions(queue, side).length;
    const budget = mobile.getSubstitutionBudget(appState, pending, frame.phase, Number(frame.frameId));
    const serverClosed = sub.isOutOfWindows(state, snapshot, frameId + 1);
    assert.equal(mobile.isOutOfWindows(appState, frame.phase, frameId + 1), Boolean(appState) && serverClosed);
    if (appState) {
      assert.equal(budget.closed, serverClosed, `round ${round}: closed`);
      assert.equal(budget.subsLeft, Math.max(0, state.subsAllowed - state.subsUsed - pending));
      assert.equal(budget.closed && budget.waitsForHalfTime, false);
      if (budget.waitsForHalfTime) {
        // TN6: out of stoppages before half-time is over: the server still takes the order.
        assert.ok(state.subWindowsUsed >= state.subWindowsAllowed);
        assert.ok(snapshot.phase === "first_half" || snapshot.phase === "half_time");
      }
      budgets[budget.closed ? "closed" : budget.waitsForHalfTime ? "waitsForHalfTime" : "open"] += 1;
    }
  }

  // Every reason the server gives for a pair was reached, so every branch of the copy was compared.
  for (const reason of [
    null,
    "no_bench",
    "player_not_on_pitch",
    "player_sent_off",
    "player_not_on_bench",
    "no_substitutions_left",
    "no_windows_left",
    "keeper_required",
    "keeper_only_in_goal",
  ]) {
    assert.ok(reasons.get(reason) > 0, `no state reached "${reason}"`);
  }
  assert.ok(budgets.closed > 0 && budgets.waitsForHalfTime > 0 && budgets.open > 0, JSON.stringify(budgets));
});

/** The quoted members of a `export type Name = | "a" | "b" ...;` union in a server file. */
function unionMembers(file, name) {
  const source = fs.readFileSync(path.join(root, "src", file), "utf8");
  const start = source.indexOf(`export type ${name} =`);
  assert.ok(start >= 0, `${name} is declared in ${file}`);
  const body = source.slice(start, source.indexOf(";", start));
  return [...body.matchAll(/"([a-z_]+)"/g)].map((match) => match[1]);
}

test("LA: every reason the server can give has a text in both languages, found by code or by the server's words", () => {
  const substitutionReasons = unionMembers("modules/match/match-substitution.util.ts", "SubstitutionRejectionReason");
  const commandReasons = unionMembers("modules/match/match-commands.util.ts", "MatchCommandRejectionReason");
  assert.equal(substitutionReasons.length, 9);
  // "unsupported_type" is never the answer to POST /matches/:id/substitutions: the route fixes the type.
  const serverReasons = [...new Set([...substitutionReasons, ...commandReasons])].filter(
    (reason) => reason !== "unsupported_type",
  );
  assert.deepEqual([...mobile.SUBSTITUTION_REFUSAL_CODES].sort(), [...serverReasons].sort());

  try {
    for (const code of mobile.SUBSTITUTION_REFUSAL_CODES) {
      const entry = texts[`refusal.${code}`];
      assert.ok(entry?.vi && entry?.en, `refusal.${code} has both languages`);
      setMobileLanguage("vi");
      assert.equal(mobile.describeRefusal({ reason: code }), entry.vi);
      // The code wins over whatever words came with it.
      assert.equal(mobile.describeRefusal({ reason: code, message: "bất kỳ" }), entry.vi);
      setMobileLanguage("en");
      assert.equal(mobile.describeRefusal({ reason: code }), entry.en);
      assert.notEqual(entry.en, entry.vi);
    }

    // The server's own words, which is all an HTTP refusal carries (the reason code comes over the socket).
    setMobileLanguage("en");
    for (const reason of substitutionReasons) {
      const rejection = sub.rejectSubstitution(reason);
      assert.equal(rejection.reason, reason);
      assert.deepEqual(mobile.SERVER_REFUSAL_MESSAGES[reason], [rejection.message], `the words of "${reason}"`);
      assert.equal(mobile.refusalCodeOf({ message: rejection.message, status: 400 }), reason);
      assert.equal(mobile.refusalCodeOf({ message: ` ${rejection.message} ` }), reason);
      // In English the coach reads English, though the server only has Vietnamese words for it.
      assert.equal(mobile.describeRefusal({ message: rejection.message, status: 400 }), texts[`refusal.${reason}`].en);
    }

    // Cancelling an order that no longer waits.
    const cancelled = commands.cancelSubstitutionCommand(commands.createMatchCommandQueue(), "home", "nope");
    assert.equal(cancelled.ok, false);
    assert.equal(cancelled.rejection.reason, "command_not_found");
    assert.deepEqual(mobile.SERVER_REFUSAL_MESSAGES.command_not_found, [cancelled.rejection.message]);
    assert.equal(mobile.refusalCodeOf({ message: cancelled.rejection.message, status: 404 }), "command_not_found");

    // Too many orders in one match: the words carry a number, so the HTTP status tells.
    let queue = commands.createMatchCommandQueue();
    let limited = null;
    for (let index = 0; index < 60 && !limited; index += 1) {
      const result = commands.enqueueMatchCommand(
        queue,
        { id: `r${index}`, type: "substitution", side: "home", payload: { offUserPlayerId: 100 + index, onUserPlayerId: 200 + index } },
        index,
      );
      if (result.ok) queue = result.queue;
      else limited = result.rejection;
    }
    assert.equal(limited?.reason, "rate_limited");
    assert.equal(mobile.refusalCodeOf({ message: limited.message, status: 429 }), "rate_limited");
    assert.equal(mobile.describeRefusal({ message: limited.message, status: 429 }), texts["refusal.rate_limited"].en);

    // The refusals of the match service itself, worded in English there: the same words, both ways.
    const service = fs.readFileSync(path.join(root, "src/modules/match/match.service.ts"), "utf8");
    for (const code of ["match_not_found", "not_in_progress", "not_your_match"]) {
      const known = mobile.SERVER_REFUSAL_MESSAGES[code];
      const literals = new Set();
      for (const match of service.matchAll(new RegExp(`reason: "${code}",\\s*message: ([^\\n]+)`, "g"))) {
        for (const literal of match[1].matchAll(/"([^"]+)"/g)) literals.add(literal[1]);
      }
      assert.deepEqual([...known].sort(), [...literals].sort(), `the words of "${code}" in match.service.ts`);
      for (const message of known) assert.equal(mobile.refusalCodeOf({ message }), code);
    }

    // A reason or words the app has never seen: the server's own text, never a blank (LA).
    for (const language of ["vi", "en"]) {
      setMobileLanguage(language);
      const unknown = texts["refusal.unknown"][language];
      assert.equal(mobile.describeRefusal({ reason: "injured_player", message: "Cầu thủ đang chấn thương" }), "Cầu thủ đang chấn thương");
      assert.equal(mobile.describeRefusal({ message: "Lý do server mới thêm", status: 400 }), "Lý do server mới thêm");
      assert.equal(mobile.describeRefusal({ reason: "injured_player" }), unknown);
      assert.equal(mobile.describeRefusal({ message: "   " }), unknown);
      assert.equal(mobile.describeRefusal({}), unknown);
      assert.equal(mobile.describeRefusal(null), unknown);
    }
    assert.equal(mobile.refusalCodeOf({ reason: "injured_player", message: "x" }), null);
    assert.equal(mobile.refusalCodeOf(null), null);
  } finally {
    setMobileLanguage("vi");
  }
});

test("GT3 / TH7: the coach's orders as the app follows them", () => {
  const order = (commandId, offId, onId, knownAt = 100) => ({ commandId, offId, onId, status: "waiting", knownAt });

  // TH7: the app is opened again: what the server says is waiting joins the list once.
  const listed = mobile.normalizePendingSubstitutions([
    { commandId: "a", offUserPlayerId: 105, onUserPlayerId: 124 },
    { commandId: "b", offUserPlayerId: "101", onUserPlayerId: "122" },
    { commandId: "", offUserPlayerId: 1, onUserPlayerId: 2 },
    { commandId: "c", offUserPlayerId: null, onUserPlayerId: 2 },
    null,
  ]);
  assert.deepEqual(listed, [
    { commandId: "a", offId: "105", onId: "124" },
    { commandId: "b", offId: "101", onId: "122" },
  ]);
  assert.deepEqual(mobile.normalizePendingSubstitutions(undefined), []);
  let orders = mobile.addWaitingOrders([], listed, new Set(), 50);
  assert.deepEqual(orders.map((item) => [item.commandId, item.status, item.knownAt]), [["a", "waiting", 50], ["b", "waiting", 50]]);
  assert.equal(mobile.addWaitingOrders(orders, listed, new Set(), 60), orders, "nothing new: the same list");
  // An order the app saw end is not brought back by an older answer of the server.
  assert.equal(mobile.addWaitingOrders([], [listed[0]], new Set(["a"]), 60).length, 0);

  // LA3 / TN7: a new order that names a player of a waiting one replaces it.
  orders = mobile.addAcceptedOrder(orders, { commandId: "c", offId: "105", onId: "125", replacedCommandIds: ["a"] }, 70);
  assert.deepEqual(orders.map((item) => item.commandId), ["b", "c"]);
  assert.ok(mobile.sharesPlayer({ offId: "105", onId: "124" }, { offId: "105", onId: "125" }));
  assert.ok(mobile.sharesPlayer({ offId: "101", onId: "124" }, { offId: "105", onId: "124" }));
  assert.equal(mobile.sharesPlayer({ offId: "101", onId: "122" }, { offId: "105", onId: "125" }), false);

  // The frame shows b: it leaves the list. c still waits.
  let next = mobile.settleSubstitutionOrders(orders, { made: [{ offId: "101", onId: "122" }], ended: false });
  assert.deepEqual(next.map((item) => [item.commandId, item.status]), [["c", "waiting"]]);

  // An answer of the server read before the app knew the order says nothing about it...
  const stale = { pending: [], made: [], readAt: 60 };
  assert.equal(mobile.settleSubstitutionOrders(next, { made: [], ended: false, server: stale }), next);
  // ...one read after it that still lists it, or already has it made, keeps it waiting for its frame...
  assert.equal(
    mobile.settleSubstitutionOrders(next, { made: [], ended: false, server: { pending: [{ commandId: "c" }], made: [], readAt: 90 } }),
    next,
  );
  assert.equal(
    mobile.settleSubstitutionOrders(next, {
      made: [],
      ended: false,
      server: { pending: [], made: [{ offId: "105", onId: "125" }], readAt: 90 },
    }),
    next,
  );
  // ...and one that knows nothing of it means it was dropped while the socket was away: "not made".
  const dropped = mobile.settleSubstitutionOrders(next, { made: [], ended: false, server: { pending: [], made: [], readAt: 90 } });
  assert.deepEqual(dropped.map((item) => [item.commandId, item.status]), [["c", "refused"]]);
  assert.equal(mobile.refusalCodeOf(dropped[0].refusal), null);
  assert.equal(mobile.describeRefusal(dropped[0].refusal), texts["refusal.unknown"].vi);
  // A refused order is not judged again.
  assert.equal(mobile.settleSubstitutionOrders(dropped, { made: [], ended: true }), dropped);

  // TC10: the final whistle with an order still waiting.
  const ended = mobile.settleSubstitutionOrders([order("z", "1", "2")], { made: [], ended: true });
  assert.equal(ended[0].status, "refused");
  assert.equal(mobile.describeRefusal(ended[0].refusal), texts["refusal.match_ended"].vi);
});

test("GT8: the fit of a picked substitute is worded so it cannot be read as the fit of the player in the slot", () => {
  try {
    setMobileLanguage("vi");
    // On the row of the player on the pitch: the substitute is named.
    assert.equal(mobile.slotFitNote("Oren Kastell", 62.4), "Oren Kastell hợp ô này 62%");
    // On the substitute's own row: the slot is named.
    assert.equal(mobile.benchFitNote("CAM", 62), "Hợp ô CAM 62%");
    setMobileLanguage("en");
    assert.equal(mobile.slotFitNote("Oren Kastell", 62.4), "Oren Kastell would be a 62% fit here");
    assert.equal(mobile.benchFitNote("CAM", 62), "62% fit at CAM");
  } finally {
    setMobileLanguage("vi");
  }
  for (const key of ["fitOfIncoming", "fitAtSlot", "sheetHint", "madeTitle", "madeRowA11y", "assistantQueuedOn", "assistantQueuedOff"]) {
    assert.ok(texts[key]?.vi && texts[key]?.en, `substitutions.${key} has both languages`);
  }
  // The bare "hợp 62%" that read as the row's own player is gone.
  assert.equal(texts.fit, undefined);
});
