/**
 * logic.md 7.8 table IA: individual player instructions in the tactics API
 * (plan.md 40.2). TeamService.getTactics / saveTactics with a stubbed
 * repository: no database.
 *
 * Run: node --test test/player-instructions-api.test.js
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

const src = (file) => require(path.join(root, "src", file));
const { TeamService } = src("modules/team/team.service.ts");
const pi = src("modules/team/player-instructions.ts");

const M = pi.PLAYER_INSTRUCTION_MESSAGES;
const USER = { id: 5 };
const TEAM_ID = 7;
const clone = (value) => JSON.parse(JSON.stringify(value));

/** A 4-3-3 XI: user players 1–11 in formation order, then a bench of four. */
const XI = [
  ["gk", "GK"],
  ["lb", "LB"],
  ["lcb", "CB"],
  ["rcb", "CB"],
  ["rb", "RB"],
  ["lcm", "CM"],
  ["cm", "CM"],
  ["rcm", "CM"],
  ["lw", "LW"],
  ["st", "ST"],
  ["rw", "RW"],
].map(([slotId, position], index) => ({ slotId, position, userPlayerId: index + 1 }));
const BENCH = [
  { userPlayerId: 12, position: "CB" },
  { userPlayerId: 13, position: "ST" },
  { userPlayerId: 14, position: "GK" },
  { userPlayerId: 15, position: "CM" },
];
const OWNED = [...XI, ...BENCH].map((item) => ({
  id: item.userPlayerId,
  userId: USER.id,
  playerId: 1000 + item.userPlayerId,
  positions: [{ position: item.position, rating: 1 }],
}));

const man = (markTarget) => ({ marking: "man", markTarget });
const onPosition = (position) => man({ by: "position", position });

/**
 * TeamService over an in-memory team. `writes` records every saveTactics call
 * of the repository, so a refused save can be shown to write nothing.
 */
function makeService({ playerInstructions = null, lineup = XI, owned = OWNED, userId = USER.id } = {}) {
  const state = {
    team: {
      id: TEAM_ID,
      userId,
      teamName: "FC Test",
      formation: 2,
      passRatio: 50,
      shotRatio: 50,
      pressure: 50,
      playerInstructions,
    },
    formations: lineup.map((item) => ({ userPlayerId: item.userPlayerId, position: { ...item } })),
  };
  const writes = [];
  const repository = {
    getById: async (id) => (id === TEAM_ID ? { ...state.team } : null),
    getByIdWithFormations: async (id) =>
      id === TEAM_ID ? { ...state.team, teamFormations: state.formations } : null,
    getUserPlayersByIds: async (_userId, ids) => owned.filter((player) => ids.includes(player.id)),
    getPlayerIdentities: async (playerIds) =>
      playerIds.map((id) => ({ id, name: `Player ${id}`, identityKey: `identity-${id}` })),
    getUserPlayerIds: async () => owned.map((player) => player.id),
    getLineupUserPlayerIds: async () => state.formations.map((item) => item.userPlayerId),
    saveTactics: async (_teamId, data, savedLineup) => {
      writes.push({ data: clone(data), lineup: savedLineup ? clone(savedLineup) : undefined });
      Object.assign(state.team, data);
      if (savedLineup) {
        state.formations = savedLineup.map((item) => ({
          userPlayerId: item.userPlayerId,
          position: { slotId: item.slotId, position: item.position, x: item.x, y: item.y },
        }));
      }
    },
  };
  return { service: new TeamService(repository, {}, {}), state, writes };
}

const save = (service, body) => service.saveTactics(USER, { teamId: TEAM_ID, formation: "4-3-3", ...body });

/** The save is refused with HTTP 400 and exactly this reason. */
async function refused(promise, message) {
  await assert.rejects(promise, (error) => {
    assert.equal(error.getStatus(), 400);
    assert.equal(error.message, message);
    return true;
  });
}

// ─── GET /api/v1/tactics/:teamId ─────────────────────────────────────────────

test("IA GET: a team without instructions answers {}", async () => {
  const { service } = makeService();
  const tactics = await service.getTactics(TEAM_ID, USER);
  assert.deepEqual(tactics.instructions, {});
  // The rest of the answer is still there.
  assert.equal(tactics.teamId, TEAM_ID);
  assert.equal(tactics.formation, "4-3-3");
  assert.equal(tactics.lineup.length, 11);
});

test("IA GET: the stored map, keyed by userPlayerId", async () => {
  const stored = {
    10: { defensiveSupport: "stay_forward", shooting: "more" },
    3: onPosition("ST"),
    // On the bench: still stored and still returned (PI8).
    13: { runType: "in_behind" },
  };
  const { service } = makeService({ playerInstructions: stored });
  const { instructions } = await service.getTactics(TEAM_ID, USER);
  assert.deepEqual(instructions, {
    3: { marking: "man", markTarget: { by: "position", position: "ST" } },
    10: { defensiveSupport: "stay_forward", shooting: "more" },
    13: { runType: "in_behind" },
  });
});

test("IA GET: reading never fails on a broken column", async () => {
  for (const [stored, expected] of [
    ["not json", {}],
    [JSON.stringify({ 10: { shooting: "more" } }), { 10: { shooting: "more" } }],
    [[1, 2], {}],
    [
      // An entry that would be refused today and a key that is no player id are left out.
      { 10: { shooting: "loads" }, abc: { shooting: "more" }, 9: { passing: "safe" }, 8: null },
      { 9: { passing: "safe" } },
    ],
  ]) {
    const { service } = makeService({ playerInstructions: stored });
    assert.deepEqual((await service.getTactics(TEAM_ID, USER)).instructions, expected);
  }
});

test("IA GET: only the owner reads the tactics", async () => {
  const { service } = makeService({ playerInstructions: { 10: { shooting: "more" } } });
  await refused(service.getTactics(TEAM_ID, { id: 99 }), "You do not own this team");
});

// ─── POST /api/v1/tactics: old clients ───────────────────────────────────────

test("IA POST: a client that does not send the field changes nothing", async () => {
  const stored = { 10: { shooting: "more" }, 99: { shooting: "more" } };
  for (const body of [{}, { instructions: undefined }, { instructions: null }, { lineup: XI }]) {
    const { service, state, writes } = makeService({ playerInstructions: clone(stored) });
    const answer = await save(service, body);
    assert.equal(writes.length, 1);
    assert.equal("playerInstructions" in writes[0].data, false, "the column is not written");
    assert.deepEqual(state.team.playerInstructions, stored, "not even pruned");
    // The answer still shows what is stored.
    assert.deepEqual(answer.instructions, { 10: { shooting: "more" }, 99: { shooting: "more" } });
  }
});

test("IA POST: a lineup-only save is never refused because of stored instructions", async () => {
  // Four starters and a benched centre-back hold man orders. An old client brings the fifth
  // marker into the XI: the save goes through; the fifth order is switched off at kick-off (MM1).
  const stored = { 2: onPosition("RW"), 3: onPosition("ST"), 4: onPosition("CAM"), 5: onPosition("LW"), 12: onPosition("CM") };
  const { service, state, writes } = makeService({ playerInstructions: clone(stored) });
  const lineup = XI.map((item) => (item.userPlayerId === 6 ? { ...item, userPlayerId: 12, position: "CM" } : item));
  await save(service, { lineup });
  assert.equal(writes.length, 1);
  assert.deepEqual(state.team.playerInstructions, stored);
  assert.ok(state.formations.some((item) => item.userPlayerId === 12));
});

// ─── POST /api/v1/tactics: merge (IA, PI8) ───────────────────────────────────

test("IA POST: each player sent is replaced as a whole; the others are kept", async () => {
  const { service, state, writes } = makeService({
    playerInstructions: {
      9: { width: "cut_inside", shooting: "more" },
      10: { defensiveSupport: "stay_forward" },
    },
  });
  const answer = await save(service, {
    instructions: {
      // Replaced as a whole: the stored shooting order is gone.
      9: { width: "stay_wide", crossing: "more" },
      // New.
      3: onPosition("ST"),
    },
  });
  const expected = {
    3: { marking: "man", markTarget: { by: "position", position: "ST" } },
    9: { width: "stay_wide", crossing: "more" },
    10: { defensiveSupport: "stay_forward" },
  };
  assert.deepEqual(state.team.playerInstructions, expected);
  assert.deepEqual(writes[0].data.playerInstructions, expected);
  assert.deepEqual(answer.instructions, expected);
  assert.equal(writes[0].lineup, undefined, "the lineup is not rewritten by an instructions save");
});

test("IA POST: null or {} removes a player's instructions; an empty map stores NULL", async () => {
  const { service, state, writes } = makeService({
    playerInstructions: { 9: { shooting: "more" }, 10: { shooting: "less" }, 11: { passing: "safe" } },
  });
  await save(service, { instructions: { 9: null, 10: {} } });
  assert.deepEqual(state.team.playerInstructions, { 11: { passing: "safe" } });

  const answer = await save(service, { instructions: { 11: null } });
  assert.equal(state.team.playerInstructions, null, "no player left: the column goes back to NULL");
  assert.equal(writes[1].data.playerInstructions, null);
  assert.deepEqual(answer.instructions, {});

  // An empty patch is a save too: it only cleans up.
  await save(service, { instructions: {} });
  assert.equal(state.team.playerInstructions, null);
});

test("PI8: instructions are stored per player, on the bench too, and survive a lineup change", async () => {
  const { service, state } = makeService();
  await save(service, { instructions: { 10: { runType: "in_behind" }, 13: { runType: "come_short" } } });
  assert.deepEqual(state.team.playerInstructions, {
    10: { runType: "in_behind" },
    13: { runType: "come_short" },
  });
  // The striker goes to the bench and the benched one starts: nothing is lost.
  const lineup = XI.map((item) => (item.userPlayerId === 10 ? { ...item, userPlayerId: 13 } : item));
  const answer = await save(service, { lineup });
  assert.deepEqual(answer.instructions, { 10: { runType: "in_behind" }, 13: { runType: "come_short" } });
  // A group that does not apply at his slot is stored all the same (PI7): the match ignores it.
  await save(service, { instructions: { 3: { crossing: "more", width: "stay_wide" } } });
  assert.deepEqual(state.team.playerInstructions[3], { width: "stay_wide", crossing: "more" });
});

test("PI8: keys of players the user does not own (any more) are dropped on a save", async () => {
  const { service, state } = makeService({
    // 99 was sold after his instructions were stored.
    playerInstructions: { 10: { shooting: "more" }, 99: { shooting: "more" } },
  });
  const answer = await save(service, { instructions: { 9: { dribbling: "more" }, 77: { shooting: "less" } } });
  assert.deepEqual(state.team.playerInstructions, { 9: { dribbling: "more" }, 10: { shooting: "more" } });
  assert.deepEqual(Object.keys(answer.instructions), ["9", "10"]);
});

// ─── POST /api/v1/tactics: refusals (PI10) ───────────────────────────────────

test("PI10: a rule broken refuses the whole save with its reason, and nothing is written", async () => {
  const stored = { 10: { shooting: "more" } };
  const cases = [
    [[1, 2], M.mapNotAnObject],
    ["shooting", M.mapNotAnObject],
    [{ abc: { shooting: "more" } }, 'Mã cầu thủ "abc" trong chỉ đạo cá nhân không hợp lệ.'],
    [{ 9: "more" }, M.notAnObject],
    [{ 9: { roam: "free" } }, 'Nhóm chỉ đạo "roam" không tồn tại.'],
    [
      { 9: { shooting: "loads" } },
      'Nhóm "Dứt điểm" không có lựa chọn "loads". Hãy chọn "Sút nhiều hơn", "Hạn chế sút" hoặc để Mặc định.',
    ],
    [{ 3: { marking: "man" } }, M.manNeedsTarget],
    [{ 3: { marking: "tight", markTarget: { by: "star" } } }, M.targetWithoutMan],
    [{ 3: man({ by: "player" }) }, M.targetMalformed],
    [{ 3: onPosition("GK") }, M.targetGoalkeeper],
    [{ 3: onPosition("XYZ") }, 'Vị trí mục tiêu "XYZ" không hợp lệ.'],
    [{ 6: { forwardRuns: "stay_back", boxRuns: "into_box" } }, M.contradictoryRuns],
  ];
  for (const [instructions, message] of cases) {
    const { service, state, writes } = makeService({ playerInstructions: clone(stored) });
    // A valid entry next to the bad one is not saved either.
    const body = Array.isArray(instructions) || typeof instructions === "string"
      ? instructions
      : { 11: { passing: "risky" }, ...instructions };
    await refused(save(service, { instructions: body, mentality: "attacking" }), message);
    assert.equal(writes.length, 0, message);
    assert.deepEqual(state.team.playerInstructions, stored);
  }
  // Every reason is a Vietnamese sentence.
  for (const [, message] of cases) assert.match(message, /[À-ỹ]/, message);
});

test("PI10: at most 4 man-marking orders in the starting XI", async () => {
  const four = { 2: onPosition("RW"), 3: onPosition("ST"), 4: onPosition("CAM"), 5: onPosition("LW") };
  const reason =
    "Mỗi đội chỉ được tối đa 4 lệnh kèm 1 đối 1 (đang có 5): khối phòng ngự cần đủ người giữ hàng.";

  const { service, state, writes } = makeService({ playerInstructions: clone(four) });
  await refused(save(service, { instructions: { 6: onPosition("CM") } }), reason);
  assert.equal(writes.length, 0);
  // Taking one order away in the same save makes room.
  await save(service, { instructions: { 6: onPosition("CM"), 2: null } });
  assert.deepEqual(Object.keys(state.team.playerInstructions), ["3", "4", "5", "6"]);
  // A marker who also has other instructions counts once; other instructions never count.
  await save(service, { instructions: { 7: { pressing: "press_more" }, 3: { ...onPosition("ST"), tackling: "hard" } } });
  assert.equal(writes.length, 2);
});

test("PI10: the limit counts the starting XI only: the lineup of this save, else the stored one", async () => {
  const four = { 2: onPosition("RW"), 3: onPosition("ST"), 4: onPosition("CAM"), 5: onPosition("LW") };
  const reason =
    "Mỗi đội chỉ được tối đa 4 lệnh kèm 1 đối 1 (đang có 5): khối phòng ngự cần đủ người giữ hàng.";
  const benched = { 12: onPosition("CM") };

  // No lineup in the request: the stored XI decides. Player 12 is on the bench: a fifth order is fine.
  const stored = makeService({ playerInstructions: clone(four) });
  await save(stored.service, { instructions: benched });
  assert.deepEqual(Object.keys(stored.state.team.playerInstructions), ["2", "3", "4", "5", "12"]);

  // The same save together with a lineup that starts him: five orders in that XI.
  const starting = makeService({ playerInstructions: clone(four) });
  const lineup = XI.map((item) => (item.userPlayerId === 6 ? { ...item, userPlayerId: 12 } : item));
  await refused(save(starting.service, { instructions: benched, lineup }), reason);
  assert.equal(starting.writes.length, 0, "neither the lineup nor the instructions are written");
  assert.ok(starting.state.formations.every((item) => item.userPlayerId !== 12));

  // The lineup of the save wins over the stored one the other way round too: a marker is
  // taken out of the XI in the same save, so his order no longer counts.
  const leaving = makeService({ playerInstructions: clone(four) });
  const without2 = XI.map((item) => (item.userPlayerId === 2 ? { ...item, userPlayerId: 15, position: "LB" } : item));
  await save(leaving.service, { instructions: { 6: onPosition("CM") }, lineup: without2 });
  assert.deepEqual(Object.keys(leaving.state.team.playerInstructions), ["2", "3", "4", "5", "6"]);
});

test("PI10: at most 2 markers on one target", async () => {
  const { service, state, writes } = makeService({
    playerInstructions: { 3: man({ by: "star" }), 4: man({ by: "star" }) },
  });
  await refused(
    save(service, { instructions: { 7: man({ by: "star" }) } }),
    'Tối đa 2 cầu thủ cùng kèm một mục tiêu. Đang có 3 lệnh kèm "Ngôi sao của họ".',
  );
  assert.equal(writes.length, 0);
  // A different target is fine, and so is a third marker who is not in the XI.
  await save(service, { instructions: { 7: onPosition("CAM"), 12: man({ by: "star" }) } });
  assert.deepEqual(Object.keys(state.team.playerInstructions), ["3", "4", "7", "12"]);
});

test("IA POST: lineup rules are checked first; a refused lineup stores no instructions", async () => {
  const { service, state, writes } = makeService();
  const duplicated = XI.map((item) => (item.userPlayerId === 11 ? { ...item, userPlayerId: 10 } : item));
  await refused(
    save(service, { lineup: duplicated, instructions: { 10: { shooting: "more" } } }),
    "Lineup contains duplicated players",
  );
  assert.equal(writes.length, 0);
  assert.equal(state.team.playerInstructions, null);
});

test("IA POST: tactics, lineup and instructions are written in one repository call", async () => {
  const { service, writes } = makeService();
  const answer = await save(service, {
    mentality: "attacking",
    lineup: XI,
    instructions: { 10: { defensiveSupport: "stay_forward" } },
  });
  assert.equal(writes.length, 1);
  assert.equal(writes[0].data.mentality, "attacking");
  assert.equal(writes[0].lineup.length, 11);
  assert.deepEqual(writes[0].data.playerInstructions, { 10: { defensiveSupport: "stay_forward" } });
  assert.equal(answer.mentality, "attacking");
  assert.deepEqual(answer.instructions, { 10: { defensiveSupport: "stay_forward" } });
});

test("IA POST: only the owner saves", async () => {
  const { service, writes } = makeService({ userId: 99 });
  await refused(save(service, { instructions: { 10: { shooting: "more" } } }), "You do not own this team");
  assert.equal(writes.length, 0);
});
