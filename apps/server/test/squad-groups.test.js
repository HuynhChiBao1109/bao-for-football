/**
 * logic.md 6.7 (starting XI, bench, youth team, 50 players) and 1.10 (leaderboard).
 * No database. Run: node --test test/squad-groups.test.js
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

const groups = src("modules/team/squad-groups.ts");
const { buildLeaderboard } = src("modules/team/team-leaderboard.ts");
const { STARTER_SQUAD_CONFIG } = src("modules/team/starter-squad.config.ts");
const { SUBSTITUTION_BALANCE } = src("modules/match/match-substitution.util.ts");
const { GachaRepository } = src("modules/gacha/gacha.repository.ts");
const { TeamService } = src("modules/team/team.service.ts");
const { loadMobileModule } = require("./helpers/mobile-module");
const mobile = loadMobileModule("lib/squadGroups.ts");

const person = (id, identityKey = `p${id}`) => ({ userPlayerId: id, name: `P${id}`, identityKey });

test("OB8: a new team has 20 players", () => {
  assert.equal(STARTER_SQUAD_CONFIG.slots.reduce((sum, slot) => sum + slot.count, 0), 20);
});

test("the limits agree between the server, the match and the app", () => {
  assert.equal(groups.SQUAD_LIMIT, 50);
  assert.equal(mobile.SQUAD_LIMIT, groups.SQUAD_LIMIT);
  assert.equal(mobile.BENCH_LIMIT, groups.BENCH_LIMIT);
  assert.equal(SUBSTITUTION_BALANCE.benchSize, groups.BENCH_LIMIT);
  assert.equal(groups.hasSquadRoom(49), true);
  assert.equal(groups.hasSquadRoom(50), false);
});

test("the app knows the server's words for a full squad", () => {
  const { rollErrorText } = loadMobileModule("features/market/marketFormat.ts");
  assert.match(rollErrorText(new Error(groups.SQUAD_FULL_MESSAGE)), /không bị trừ tiền/);
});

test("SG3: a bench is refused when it breaks a rule", () => {
  const players = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((id) => person(id));
  players.push(person(11, "p1"), person(12, "p2"));
  const check = (bench) => groups.validateBench(bench, [1], players);
  assert.deepEqual(check([2, 3]), { ok: true, bench: [2, 3] });
  assert.deepEqual(check([]), { ok: true, bench: [] });
  for (const bad of ["x", [2, 2], [0], [2, 3, 4, 5, 6, 7, 8, 9], [99], [1], [11], [2, 12]]) {
    assert.equal(check(bad).ok, false, JSON.stringify(bad));
  }
});

test("SG4: the match bench skips sold players, starters and second versions", () => {
  const players = [person(1), person(2), person(3), person(4, "p1"), person(5)];
  const ids = (stored) =>
    groups.resolveSavedBench(stored, players, [{ userPlayerId: 1 }])?.map((p) => p.userPlayerId);
  assert.deepEqual(ids([5, 99, 1, 4, 2]), [5, 2]);
  assert.deepEqual(ids([]), []);
  assert.equal(ids(null), undefined);
});

function makeTeamService(benchPlayerIds = null) {
  const team = { id: 5, userId: 42, formation: 2, benchPlayerIds, teamFormations: [] };
  const writes = [];
  const repository = {
    getById: async () => team,
    getByIdWithFormations: async () => team,
    getUserPlayersByIds: async (_userId, ids) =>
      ids.filter((id) => id < 90).map((id) => ({ id, playerId: id, positions: [{ position: "CM" }] })),
    getPlayerIdentities: async (ids) => ids.map((id) => ({ id, name: `P${id}`, identityKey: `p${id}` })),
    getLineupUserPlayerIds: async () => [1],
    saveTactics: async (_id, data) => {
      writes.push(data);
      Object.assign(team, data);
    },
  };
  return { service: new TeamService(repository, {}, {}), writes };
}

test("SG3: saveTactics stores the bench, leaves it alone when not sent, writes nothing when refused", async () => {
  const user = { id: 42 };
  const { service, writes } = makeTeamService();
  assert.equal((await service.getTactics(5, user)).bench, null);
  assert.deepEqual((await service.saveTactics(user, { teamId: 5, bench: [2, 3] })).bench, [2, 3]);
  await service.saveTactics(user, { teamId: 5 });
  assert.equal("benchPlayerIds" in writes[1], false);
  await assert.rejects(service.saveTactics(user, { teamId: 5, bench: [1] }), /đang đá chính/);
  await assert.rejects(service.saveTactics(user, { teamId: 5, bench: [95] }), /không thuộc đội/);
  assert.equal(writes.length, 2);
});

test("SG5: a spin with a full squad or no money writes nothing", async () => {
  const spin = async (owned, budget) => {
    const writes = [];
    const manager = {
      findOne: async () => ({ id: 1, budget }),
      count: async () => owned,
      decrement: async () => writes.push("pay"),
      findOneOrFail: async () => ({ positions: [], skills: [{ skill: 1 }] }),
      create: (_entity, data) => data,
      save: async (_entity, data) => (writes.push(Array.isArray(data) ? "skills" : "card"), { id: 7 }),
    };
    const repository = new GachaRepository({}, {}, {}, { manager: { transaction: (run) => run(manager) } });
    return [await repository.signPlayer(1, 2, 100), writes];
  };
  assert.deepEqual(await spin(49, 100), ["signed", ["pay", "card", "skills"]]);
  assert.deepEqual(await spin(50, 100), ["squad_full", []]);
  assert.deepEqual(await spin(10, 99), ["insufficient_budget", []]);
});

const club = (teamId, overall, size = 11) => ({
  teamId, userId: teamId * 10, teamName: `T${teamId}`, managerName: null, imgUrl: null, formation: "4-3-3",
  lineup: Array.from({ length: size }, () => ({ name: "A", overall })),
});

test("LB: the ten best full XIs, the caller's own rank, no owner ids", () => {
  const board = buildLeaderboard([...Array.from({ length: 12 }, (_, i) => club(i + 1, 60 + i)), club(20, 99, 10)], 10);
  assert.equal(board.total, 12);
  assert.equal(board.top.length, 10);
  assert.deepEqual(board.top.slice(0, 2).map((row) => [row.rank, row.teamId, row.overall]), [[1, 12, 71], [2, 11, 70]]);
  assert.deepEqual(board.me, { rank: 12, overall: 60 });
  assert.equal("userId" in board.top[0], false);
  assert.equal(buildLeaderboard([club(1, 60)], 999).me, null);
  assert.deepEqual(buildLeaderboard([club(3, 60), club(2, 60)], 0).top.map((row) => row.teamId), [2, 3]);
});

const card = (id, position, level, identityKey = `c${id}`) => ({
  userPlayerId: id, name: `C${id}`, identityKey, positions: [{ position, effect: 1 }],
  totalStats: new Proxy({}, { get: () => level }),
});

test("app: the automatic bench has a keeper and one of each line, one version per footballer", () => {
  const cards = [
    card(1, "ST", 90), card(2, "ST", 89), card(3, "ST", 88), card(4, "ST", 87), card(5, "ST", 86), card(6, "ST", 85),
    card(7, "GK", 50), card(8, "CB", 51), card(9, "CM", 52), card(10, "ST", 95, "c1"),
  ];
  const bench = mobile.autoBench(cards, [cards[0]]).map((item) => item.userPlayerId);
  assert.deepEqual(bench, [7, 8, 9, 2, 3, 4, 5]);
});

test("app: cleanBench and benchAfterChange keep the seats right", () => {
  const cards = [card(1, "ST", 80), card(2, "CB", 80), card(3, "ST", 80, "c1"), card(4, "CM", 80)];
  const byId = new Map(cards.map((item) => [item.userPlayerId, item]));
  assert.deepEqual(mobile.cleanBench([3, 1, 99, 4, 2], [cards[0]], byId).map((c) => c.userPlayerId), [4, 2]);
  assert.deepEqual(mobile.benchAfterChange([5, 6, 7], 6, 1), [5, 1, 7]); // bench man in, starter takes his seat
  assert.deepEqual(mobile.benchAfterChange([5], 9, 1), [5, 1]); // youth player in, a seat is free
  assert.deepEqual(mobile.benchAfterChange([1, 2, 3, 4, 5, 6, 7], 9, 8), [1, 2, 3, 4, 5, 6, 7]); // no seat: youth
  assert.deepEqual(mobile.benchAfterChange([5, 6], 6, null), [5]);
});
