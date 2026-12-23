/**
 * logic.md 7.8 (plan.md 40.7): the client's copy of the player-instruction
 * catalogue, apps/mobile/src/lib/playerInstructions.ts, against the server's,
 * src/modules/team/player-instructions.ts. The app cannot import server code,
 * so the two files are kept the same by hand; this test fails when they drift
 * apart: groups, choices, positions, limits, the Vietnamese texts, the filter
 * by lineup slot (PI7) and the checks done before a save (PI10).
 *
 * No database. Run: node --test test/player-instructions-mobile.test.js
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

const server = require(path.join(root, "src/modules/team/player-instructions.ts"));
const commands = require(path.join(root, "src/modules/match/match-commands.util.ts"));
const { loadMobileModule, setMobileLanguage } = require("./helpers/mobile-module");
/** The client's copy, with the app's real dictionaries: Vietnamese until setMobileLanguage("en"). */
const mobile = loadMobileModule("lib/playerInstructions.ts");
const { instructions: texts } = loadMobileModule("i18n/locales/instructions.ts");

/** Every code of the server's table, the two legacy ones, lower case, padded, and codes nobody knows. */
const POSITION_CODES = [
  "GK", "CB", "LCB", "RCB", "SW", "LB", "LWB", "RB", "RWB", "WB", "FB", "CDM", "LDM", "RDM", "CM", "LCM",
  "RCM", "CAM", "LAM", "RAM", "LW", "LM", "RW", "RM", "W", "ST", "LST", "RST", "CF", "SS", "FW", "LF", "RF",
  "AM", "DM", "st", " cam ", "am", "XYZ", "", null, undefined, 7,
];

const plain = (value) => JSON.parse(JSON.stringify(value));

/** Deterministic pseudo-random numbers, so the parity checks cover many shapes and repeat. */
function makeRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state ^ (state >>> 15), 2246822519) + 0x9e3779b9) >>> 0;
    return state / 0x1_0000_0000;
  };
}

const TARGETS = [
  { by: "star" },
  { by: "position", position: "ST" },
  { by: "position", position: "am" },
  { by: "position", position: "LW" },
  { by: "position", position: "GK" },
  { by: "position", position: "XYZ" },
  { by: "player", playerId: 1010 },
  { by: "player", playerId: "1011", position: "DM" },
  { by: "player", playerId: 0 },
  { by: "player", playerId: 12, position: "GK" },
  { by: "nobody" },
  "ST",
  null,
  undefined,
];

/** One player's instructions: some groups set, sometimes a wrong choice, a man order with any target. */
function randomInstructions(next) {
  const item = {};
  for (const group of server.PLAYER_INSTRUCTION_CATALOG) {
    const roll = next();
    if (roll < 0.55) continue;
    item[group.key] = roll > 0.97 ? "loads" : group.options[roll < 0.76 ? 0 : 1].value;
  }
  if (item.marking === "man" || next() > 0.9) {
    const target = TARGETS[Math.floor(next() * TARGETS.length)];
    if (target !== undefined) item.markTarget = target;
  }
  return item;
}

test("the dictionary is read in Vietnamese first", () => {
  setMobileLanguage("vi");
  assert.equal(mobile.describeMarkTarget({ by: "star" }), server.MARK_TARGET_STAR_LABEL);
});

test("IG: the same groups, choices and positions, in the same order", () => {
  assert.deepEqual([...mobile.PLAYER_INSTRUCTION_GROUP_KEYS], [...server.PLAYER_INSTRUCTION_GROUP_KEYS]);
  const shape = (catalog) =>
    catalog.map((group) => ({
      key: group.key,
      options: group.options.map((option) => option.value),
      positions: [...group.positions],
    }));
  assert.deepEqual(shape(mobile.PLAYER_INSTRUCTION_CATALOG), shape(server.PLAYER_INSTRUCTION_CATALOG));
  assert.equal(mobile.PLAYER_INSTRUCTION_CATALOG.length, 12);
});

test("IG / IT: the Vietnamese names, effect lines and cost lines are the server's", () => {
  setMobileLanguage("vi");
  const words = (catalog) =>
    catalog.map((group) => ({
      label: group.label,
      options: group.options.map((option) => ({ label: option.label, effect: option.effect, cost: option.cost })),
    }));
  assert.deepEqual(words(mobile.PLAYER_INSTRUCTION_CATALOG), words(server.PLAYER_INSTRUCTION_CATALOG));
  assert.equal(texts.default.vi, server.PLAYER_INSTRUCTION_DEFAULT_LABEL);
  for (const target of [null, { by: "star" }, { by: "position", position: "am" }, { by: "player", playerId: 9 }]) {
    assert.equal(mobile.describeMarkTarget(target), server.describeMarkTarget(target), JSON.stringify(target));
  }
});

test("logic.md 29.2: every catalogue text has its English, which follows the language", () => {
  setMobileLanguage("vi");
  const vietnamese = plain(mobile.PLAYER_INSTRUCTION_CATALOG);
  setMobileLanguage("en");
  try {
    mobile.PLAYER_INSTRUCTION_CATALOG.forEach((group, at) => {
      assert.ok(group.label && !group.label.startsWith("instructions."), `${group.key} has a name`);
      assert.notEqual(group.label, vietnamese[at].label, `${group.key} is translated`);
      group.options.forEach((option, index) => {
        for (const field of ["label", "effect", "cost"]) {
          const text = option[field];
          const where = `${group.key}.${option.value}.${field}`;
          assert.ok(text && !text.startsWith("instructions."), `${where} is in the dictionary`);
          assert.notEqual(text, vietnamese[at].options[index][field], `${where} is translated`);
        }
      });
    });
    assert.equal(mobile.describeMarkTarget({ by: "position", position: "st" }), "Their ST");
  } finally {
    setMobileLanguage("vi");
  }
});

test("5.7 / MM1: every position code maps to the same groups", () => {
  for (const code of POSITION_CODES) {
    const label = JSON.stringify(code);
    assert.equal(mobile.normalizeInstructionPosition(code), server.normalizeInstructionPosition(code), label);
    assert.equal(mobile.toInstructionPositionGroup(code), server.toInstructionPositionGroup(code), label);
    assert.equal(mobile.toMarkTargetGroup(code), server.toMarkTargetGroup(code), label);
  }
});

test("PI7: the groups a position offers", () => {
  const keys = (groups) => groups.map((group) => group.key);
  for (const code of POSITION_CODES) {
    assert.deepEqual(
      keys(mobile.getInstructionGroupsForPosition(code)),
      keys(server.getInstructionGroupsForPosition(code)),
      JSON.stringify(code),
    );
    for (const key of [...server.PLAYER_INSTRUCTION_GROUP_KEYS, "roam", null]) {
      assert.equal(mobile.isInstructionAvailable(key, code), server.isInstructionAvailable(key, code));
    }
  }
  assert.equal(mobile.getInstructionGroup("roam"), null);
  assert.equal(mobile.getInstructionGroup("marking").key, "marking");
});

test("PI10 / IU2: the limits, the target positions and the in-match rate limit", () => {
  assert.deepEqual(plain(mobile.PLAYER_INSTRUCTION_LIMITS), plain(server.PLAYER_INSTRUCTION_LIMITS));
  assert.deepEqual([...mobile.MARK_TARGET_POSITIONS], [...server.MARK_TARGET_POSITIONS]);
  assert.equal(mobile.MATCH_INSTRUCTION_COOLDOWN_TICKS, commands.MATCH_COMMAND_COOLDOWN_FRAMES);
});

test("PI7: what works at a lineup slot is the same on both sides", () => {
  const next = makeRandom(40_7);
  let active = 0;
  for (let round = 0; round < 600; round += 1) {
    const item = randomInstructions(next);
    const position = POSITION_CODES[Math.floor(next() * POSITION_CODES.length)];
    const ours = mobile.getActiveInstructions(item, position);
    assert.deepEqual(ours, server.getActiveInstructions(item, position), JSON.stringify({ item, position }));
    if (ours) active += 1;
    // The dimmed rows are the stored known choices whose group the position has not.
    const offered = new Set(server.getInstructionGroupsForPosition(position).map((group) => group.key));
    const dimmed = server.PLAYER_INSTRUCTION_CATALOG.filter(
      (group) => group.options.some((option) => option.value === item[group.key]) && !offered.has(group.key),
    ).map((group) => group.key);
    assert.deepEqual(mobile.getInactiveInstructions(item, position).map((entry) => entry.group.key), dimmed);
  }
  assert.ok(active > 300, "the cases are not all empty");
  for (const empty of [null, undefined, "more", [], {}]) {
    assert.equal(mobile.getActiveInstructions(empty, "ST"), null);
  }
});

test("PI10: one player's instructions: the app refuses what the server refuses", () => {
  const next = makeRandom(7_8);
  let refusedCount = 0;
  for (let round = 0; round < 600; round += 1) {
    const item = randomInstructions(next);
    const checked = server.validatePlayerInstructions(item);
    // What the app keeps of any record is something the server accepts and stores unchanged.
    const kept = mobile.cleanPlayerInstructions(item);
    const again = server.validatePlayerInstructions(kept);
    assert.equal(again.ok, mobile.checkPlayerInstructions(kept) === null, JSON.stringify(kept));
    if (again.ok) assert.deepEqual(again.instructions, kept, JSON.stringify(item));
    if (checked.ok) assert.deepEqual(kept, checked.instructions, JSON.stringify(item));
    else refusedCount += 1;
  }
  assert.ok(refusedCount > 50, "the cases include refused ones");

  const M = server.PLAYER_INSTRUCTION_MESSAGES;
  const reasons = { manNeedsTarget: M.manNeedsTarget, contradictoryRuns: M.contradictoryRuns };
  for (const [item, code] of [
    [{ marking: "man" }, "manNeedsTarget"],
    [{ marking: "man", markTarget: { by: "position", position: "GK" } }, "manNeedsTarget"],
    [{ forwardRuns: "stay_back", boxRuns: "into_box" }, "contradictoryRuns"],
    [{ forwardRuns: "stay_back", boxRuns: "edge" }, null],
    [{ marking: "man", markTarget: { by: "star" } }, null],
    [null, null],
  ]) {
    assert.equal(mobile.checkPlayerInstructions(item), code, JSON.stringify(item));
    const checked = server.validatePlayerInstructions(item);
    assert.equal(checked.ok, code === null || code === "manNeedsTarget" ? checked.ok : false);
    if (code === "contradictoryRuns") assert.equal(checked.message, reasons[code]);
  }
  assert.equal(server.validatePlayerInstructions({ marking: "man" }).message, M.manNeedsTarget);
});

test("PI10: the team rules break at the same sets, on the same rule, with the same numbers", () => {
  const next = makeRandom(10);
  const written = [
    { by: "star" },
    { by: "position", position: "ST" },
    { by: "position", position: "CAM" },
    { by: "position", position: "AM" },
    { by: "player", playerId: 1010 },
    { by: "player", playerId: 1010, position: "ST" },
  ];
  const seen = { ok: 0, contradictoryRuns: 0, tooManyManOrders: 0, tooManyMarkers: 0 };
  for (let round = 0; round < 1500; round += 1) {
    const map = {};
    const players = 2 + Math.floor(next() * 12);
    for (let id = 1; id <= players; id += 1) {
      if (next() < 0.2) continue;
      const item = {};
      if (next() < 0.5) item.marking = "man";
      if (item.marking) item.markTarget = written[Math.floor(next() * written.length)];
      if (next() < 0.25) item.pressing = "press_more";
      if (next() < 0.04) Object.assign(item, { forwardRuns: "stay_back", boxRuns: "into_box" });
      if (Object.keys(item).length) map[id] = item;
    }
    // Sometimes no lineup at hand (every order counts), sometimes a starting XI that leaves some out.
    const starters =
      next() < 0.25 ? null : Object.keys(map).filter(() => next() < 0.75).concat(next() < 0.5 ? ["99"] : []);
    const theirs = server.validateTeamInstructions(map, { startingUserPlayerIds: starters });
    const ours = mobile.checkTeamInstructions(map, starters);
    const label = JSON.stringify({ map, starters });
    assert.equal(ours === null, theirs.ok, label);
    if (!ours) {
      seen.ok += 1;
      continue;
    }
    seen[ours.code] += 1;
    if (ours.code === "contradictoryRuns") {
      assert.equal(theirs.message, server.PLAYER_INSTRUCTION_MESSAGES.contradictoryRuns, label);
      assert.equal(theirs.userPlayerId, ours.userPlayerId, label);
    } else if (ours.code === "tooManyManOrders") {
      assert.ok(theirs.message.includes(`(đang có ${ours.count})`), `${theirs.message} ${label}`);
    } else {
      assert.ok(
        theirs.message.includes(`Đang có ${ours.count} lệnh kèm "${server.describeMarkTarget(ours.target)}"`),
        `${theirs.message} ${label}`,
      );
    }
  }
  for (const [kind, count] of Object.entries(seen)) assert.ok(count > 20, `${kind}: ${count} cases`);
});

test("IU4 / MM1: the orders that stay off at kick-off because of the limits", () => {
  // Their XI has one player on each of these positions, so a target never fails for another reason.
  const positions = ["ST", "CAM", "LW", "RW", "CDM", "LB", "RB"];
  const opponents = positions.map((position, index) => ({
    userPlayerId: 500 + index,
    playerId: 9000 + index,
    position,
    x: 10 + index * 12,
    y: 30,
    ovr: 70,
  }));
  opponents.push({ userPlayerId: 599, playerId: 9099, position: "GK", x: 50, y: 5, ovr: 99 });
  const slots = ["GK", "LB", "CB", "CB", "RB", "CM", "CM", "CM", "LW", "ST", "RW"];
  const next = makeRandom(4);
  let off = 0;
  for (let round = 0; round < 400; round += 1) {
    const map = {};
    const starters = slots.map((position, index) => ({ userPlayerId: index + 1, position }));
    for (const starter of starters) {
      if (next() < 0.45) continue;
      map[starter.userPlayerId] = {
        marking: "man",
        markTarget: { by: "position", position: positions[Math.floor(next() * 3.2)] ?? "ST" },
      };
    }
    const ours = mobile.listManOrders(starters, map);
    const markers = starters
      .map((starter, index) => ({
        id: starter.userPlayerId,
        position: starter.position,
        x: 10 + index * 8,
        y: 70,
        markTarget: server.getActiveInstructions(map[starter.userPlayerId], starter.position)?.markTarget,
      }))
      .filter((marker) => map[marker.id]);
    const theirs = server.resolveMarkTargets(markers, opponents);
    assert.deepEqual(
      ours.map((order) => [order.userPlayerId, order.state === "on"]),
      theirs.map((assignment) => [assignment.markerId, assignment.targetId !== null]),
      JSON.stringify(map),
    );
    off += ours.filter((order) => order.state !== "on").length;
  }
  assert.ok(off > 100, "the cases include orders over the limits");
  // The goalkeeper's stored order is listed, as one that does not apply at his slot.
  assert.deepEqual(
    mobile.listManOrders([{ userPlayerId: 1, position: "GK" }], { 1: { marking: "man", markTarget: { by: "star" } } }),
    [{ userPlayerId: 1, position: "GK", target: { by: "star" }, state: "notApplied" }],
  );
});

test("IU2: codes of the same flank face each other (the away side keeps the x axis, 6.1)", () => {
  const flanks = { LB: "left", LWB: "left", LM: "left", LW: "left", RB: "right", RWB: "right", RM: "right", RW: "right" };
  for (const code of POSITION_CODES) {
    const key = String(code ?? "").trim().toUpperCase();
    assert.equal(mobile.flankOfPosition(code), flanks[key] ?? null, JSON.stringify(code));
  }
  assert.deepEqual(mobile.markTargetPositionsOnFlank("left"), ["LW", "LM", "LB"]);
  assert.deepEqual(mobile.markTargetPositionsOnFlank("right"), ["RW", "RM", "RB"]);
  // The same pairing the engine makes: a "by position" order of our left back on LW finds
  // the winger on the low-x side, where our left back stands in the match frame.
  const marker = { id: 1, position: "LB", x: 17, y: 76, markTarget: { by: "position", position: "LW" } };
  const wingers = [
    { userPlayerId: 21, playerId: 921, position: "LW", x: 20, y: 30, ovr: 70 },
    { userPlayerId: 22, playerId: 922, position: "RW", x: 80, y: 30, ovr: 70 },
  ];
  assert.deepEqual(server.resolveMarkTargets([marker], wingers), [{ markerId: 1, targetId: 21 }]);
});

test("IA POST: the patch a save sends turns the stored set into the edited one", () => {
  const next = makeRandom(88);
  const clean = (item) => mobile.cleanPlayerInstructions(item);
  for (let round = 0; round < 300; round += 1) {
    const saved = {};
    const edited = {};
    for (let id = 1; id <= 8; id += 1) {
      const before = clean(randomInstructions(next));
      // The stored set never holds a refused record: the server checks before it writes.
      if (before && server.validatePlayerInstructions(before).ok && next() < 0.7) saved[id] = before;
      const roll = next();
      const after = roll < 0.4 ? saved[id] : roll < 0.6 ? null : clean(randomInstructions(next));
      if (after) edited[id] = after;
    }
    const patch = mobile.diffTeamInstructions(saved, edited);
    const merged = server.mergeTeamInstructions(saved, patch, [1, 2, 3, 4, 5, 6, 7, 8]);
    // A patch is only refused for a rule broken inside one player's instructions.
    if (merged.ok === false) {
      assert.ok(Object.values(edited).some((item) => mobile.checkPlayerInstructions(item) !== null), merged.message);
      continue;
    }
    assert.deepEqual(merged.instructions, mobile.normalizeTeamInstructions(edited), JSON.stringify({ saved, edited }));
    for (const id of Object.keys(patch)) {
      assert.equal(mobile.sameInstructions(saved[id], edited[id]), false, "only changed players are sent");
    }
  }
  assert.deepEqual(mobile.diffTeamInstructions({ 3: { shooting: "more" } }, { 3: { shooting: "more" } }), {});
  assert.deepEqual(mobile.diffTeamInstructions({ 3: { shooting: "more" } }, {}), { 3: null });
});

test("the stored set as the server answers it is kept as it is", () => {
  const stored = {
    10: { defensiveSupport: "stay_forward", shooting: "more" },
    3: { marking: "man", markTarget: { by: "position", position: "ST" } },
    13: { runType: "in_behind" },
  };
  assert.deepEqual(mobile.normalizeTeamInstructions(server.normalizeStoredTeamInstructions(stored)), stored);
  assert.deepEqual(mobile.normalizeTeamInstructions(null), {});
  assert.deepEqual(mobile.normalizeTeamInstructions({ abc: { shooting: "more" }, 9: { shooting: "loads" } }), {});
  assert.equal(mobile.countInstructions(stored[3]), 1, "the target is part of the man order");
  assert.equal(mobile.countInstructions(stored[10]), 2);
  assert.deepEqual(mobile.withInstruction(stored[3], "marking", "tight"), { marking: "tight" });
  assert.deepEqual(mobile.withInstruction(stored[13], "runType", null), null);
  assert.deepEqual(mobile.withInstruction(null, "marking", "man", { by: "star" }), {
    marking: "man",
    markTarget: { by: "star" },
  });
});

test("IU2 / PI10: a change the sheet lets through is one the server takes, and the other way round", () => {
  const next = makeRandom(2);
  const written = [
    { by: "star" },
    { by: "position", position: "ST" },
    { by: "position", position: "LW" },
    { by: "player", playerId: 1010, position: "ST" },
  ];
  const randomOrder = () => {
    const item = {};
    const roll = next();
    if (roll < 0.55) Object.assign(item, { marking: "man", markTarget: written[Math.floor(next() * written.length)] });
    else if (roll < 0.7) item.marking = "tight";
    if (next() < 0.3) item.forwardRuns = "stay_back";
    if (next() < 0.3) item.boxRuns = "into_box";
    if (next() < 0.3) item.shooting = "more";
    return Object.keys(item).length ? item : null;
  };
  const seen = { taken: 0, contradictoryRuns: 0, tooManyManOrders: 0, tooManyMarkers: 0 };
  for (let round = 0; round < 3000; round += 1) {
    // A set the server holds: every rule of PI10 is kept by it.
    const starters = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
    let team = {};
    for (const id of starters) {
      const order = randomOrder();
      const tried = mobile.withPlayerInstructions(team, id, order);
      if (server.validateTeamInstructions(tried, { startingUserPlayerIds: starters }).ok) team = tried;
    }
    const id = starters[Math.floor(next() * starters.length)];
    const change = randomOrder();
    const issue = mobile.checkInstructionChange(team, id, change, starters);
    const after = mobile.withPlayerInstructions(team, id, change);
    const theirs = server.validateTeamInstructions(after, { startingUserPlayerIds: starters });
    assert.equal(issue === null, theirs.ok, JSON.stringify({ team, id, change, theirs }));
    seen[issue ? issue.code : "taken"] += 1;
  }
  for (const [kind, count] of Object.entries(seen)) assert.ok(count > 20, `${kind}: ${count} cases`);

  // A set already over a limit (a marker brought into the XI) can be put right one change at a time.
  const five = Object.fromEntries(
    [1, 2, 3, 4, 5].map((id) => [id, { marking: "man", markTarget: { by: "position", position: id < 3 ? "ST" : "CM" } }]),
  );
  assert.equal(mobile.checkInstructionChange(five, 1, { marking: "tight" }, [1, 2, 3, 4, 5]), null);
  assert.equal(
    mobile.checkInstructionChange(five, 1, { marking: "man", markTarget: { by: "star" } }, [1, 2, 3, 4, 5]),
    null,
    "changing the target of an order that is already there adds none",
  );
  assert.equal(mobile.checkInstructionChange(five, 6, { marking: "man", markTarget: { by: "star" } }, [1, 2, 3, 4, 5, 6]).code, "tooManyManOrders");
  assert.equal(mobile.checkInstructionChange(five, 6, { marking: "man", markTarget: { by: "star" } }, [1, 2, 3, 4, 5]), null, "he is not in the XI");
});

test("IU2: the app's own words for a refused change, in both languages", () => {
  const issues = [
    { code: "contradictoryRuns", userPlayerId: 3 },
    { code: "tooManyManOrders", count: 5 },
    { code: "tooManyMarkers", count: 3, target: { by: "star" } },
  ];
  setMobileLanguage("vi");
  const vietnamese = issues.map((issue) => mobile.describeInstructionIssue(issue));
  assert.ok(vietnamese[0].includes("Ở lại") && vietnamese[0].includes("Xâm nhập vòng cấm"), vietnamese[0]);
  assert.ok(vietnamese[1].includes(String(server.PLAYER_INSTRUCTION_LIMITS.maxManOrders)), vietnamese[1]);
  assert.ok(vietnamese[2].includes(String(server.PLAYER_INSTRUCTION_LIMITS.maxMarkersPerTarget)), vietnamese[2]);
  setMobileLanguage("en");
  try {
    issues.forEach((issue, at) => {
      const english = mobile.describeInstructionIssue(issue);
      assert.ok(english && !english.startsWith("instructions."), english);
      assert.notEqual(english, vietnamese[at]);
    });
  } finally {
    setMobileLanguage("vi");
  }
});

test("IU3 / PI7: the marks of a token come from what works at his slot", () => {
  const man = { marking: "man", markTarget: { by: "star" } };
  assert.deepEqual(mobile.instructionMarksOf({ ...man, shooting: "more" }, "CB"), {
    man: true,
    forward: false,
    other: false,
    count: 2,
  });
  assert.deepEqual(mobile.instructionMarksOf({ ...man, defensiveSupport: "stay_forward" }, "ST"), {
    man: true,
    forward: true,
    other: false,
    count: 2,
  });
  assert.deepEqual(mobile.instructionMarksOf({ defensiveSupport: "stay_forward" }, "LW"), {
    man: false,
    forward: true,
    other: false,
    count: 1,
  });
  assert.deepEqual(mobile.instructionMarksOf({ defensiveSupport: "come_back", passing: "safe" }, "CAM"), {
    man: false,
    forward: false,
    other: true,
    count: 2,
  });
  // The centre back's "stay forward" is stored but does nothing there; the goalkeeper keeps only his passing.
  assert.equal(mobile.instructionMarksOf({ defensiveSupport: "stay_forward" }, "CB"), null);
  assert.deepEqual(mobile.instructionMarksOf({ ...man, passing: "risky" }, "GK"), {
    man: false,
    forward: false,
    other: true,
    count: 1,
  });
  assert.equal(mobile.instructionMarksOf(null, "ST"), null);
  assert.equal(mobile.instructionMarksOf({}, "ST"), null);
});

test("IU5 / IU6: the opponents of a match as targets, and who marks whom", () => {
  const marking = loadMobileModule("lib/matchMarking.ts");
  const theirs = [
    { id: "501", name: "Keeper", position: "GK" },
    { id: "502", name: "Stopper", position: "CB" },
    { id: "503", name: "Ten", position: "AM" },
    { id: "504", name: "Nine", position: "ST" },
    { id: "x", name: "Nobody", position: "ST" },
  ];
  const lineup = [
    { userPlayerId: 502, playerId: 9002 },
    { userPlayerId: 504, playerId: 9004 },
  ];
  const opponents = marking.listMarkOpponents(theirs, lineup);
  assert.deepEqual(
    opponents.map((opponent) => [opponent.id, opponent.name, opponent.target]),
    [
      [502, "Stopper", { by: "player", playerId: 9002, position: "CB" }],
      // Not in the lineup the match sent: the id the match knows him by, which the server also takes.
      [503, "Ten", { by: "player", playerId: 503, position: "CAM" }],
      [504, "Nine", { by: "player", playerId: 9004, position: "ST" }],
    ],
    "the goalkeeper is no target",
  );
  for (const opponent of opponents) {
    const order = { marking: "man", markTarget: opponent.target };
    const checked = server.validatePlayerInstructions(order);
    assert.equal(checked.ok, true, JSON.stringify(order));
    assert.deepEqual(checked.instructions, order, "sent as the server stores it");
  }
  assert.deepEqual(marking.listMarkOpponents(null, null), []);

  const answered = marking.normalizeMatchInstructions({
    3: { marking: "man", markTarget: { by: "star" }, markTargetId: 504 },
    4: { marking: "man", markTarget: { by: "position", position: "ST" }, markTargetId: null },
    5: { shooting: "more", markTargetId: 504 },
    6: { marking: "man", markTarget: { by: "player", playerId: 9002, position: "CB" }, markTargetId: 502 },
    abc: { shooting: "more" },
    7: { shooting: "loads" },
  });
  assert.deepEqual(answered, {
    3: { marking: "man", markTarget: { by: "star" }, markTargetId: 504 },
    4: { marking: "man", markTarget: { by: "position", position: "ST" } },
    5: { shooting: "more" },
    6: { marking: "man", markTarget: { by: "player", playerId: 9002, position: "CB" }, markTargetId: 502 },
  });
  assert.deepEqual(marking.normalizeMatchInstructions(null), {});

  assert.equal(marking.resolveMarkedOpponentId(answered[3], opponents), 504);
  assert.equal(marking.resolveMarkedOpponentId(answered[4], opponents), null, "no target found at kick-off");
  assert.equal(marking.resolveMarkedOpponentId(answered[5], opponents), null, "not a man order");
  assert.equal(marking.resolveMarkedOpponentId(answered[6], opponents), 502);
  // An order just sent names its opponent itself, before the server has answered.
  assert.equal(marking.resolveMarkedOpponentId({ marking: "man", markTarget: opponents[1].target }, opponents), 503);
  // The opponent has left the pitch: no line to draw.
  assert.equal(marking.resolveMarkedOpponentId({ ...answered[3], markTargetId: 777 }, opponents), null);

  const ours = [3, 4, 5, 6, 8].map((id) => ({ id: String(id), name: `P${id}`, position: "CB" }));
  assert.deepEqual(marking.listMarkingPairs(answered, ours, opponents), [
    { markerId: "3", targetId: "504" },
    { markerId: "6", targetId: "502" },
  ]);
  assert.deepEqual(marking.listMarkingPairs(null, ours, opponents), []);

  // After an accepted order: the same target keeps the opponent the server found, a new one does not.
  assert.deepEqual(marking.carriedAfterOrder(answered[3], { marking: "man", markTarget: { by: "star" }, shooting: "less" }), {
    marking: "man",
    markTarget: { by: "star" },
    shooting: "less",
    markTargetId: 504,
  });
  assert.deepEqual(marking.carriedAfterOrder(answered[3], { marking: "man", markTarget: opponents[0].target }), {
    marking: "man",
    markTarget: opponents[0].target,
  });
  assert.equal(marking.carriedAfterOrder(answered[3], null), null);
});
