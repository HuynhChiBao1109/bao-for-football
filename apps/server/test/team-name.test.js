/**
 * logic.md 1.9 OB6: the FC name chosen with the starter club.
 *
 * No database: TeamService runs with stubbed repository / reference / player
 * services, so only the name handling of createByClub is under test.
 *
 * Run: node --test test/team-name.test.js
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
const {
  normalizeTeamName,
  resolveTeamName,
  TEAM_NAME_RULE_MESSAGE,
} = src("modules/team/team-name.util.ts");
const { TeamService } = src("modules/team/team.service.ts");

const CLUB = { id: 7, name: "Hà Nội FC", slug: "ha-noi-fc", imgUrl: null };

function makeService({ existingTeams = [] } = {}) {
  const created = [];
  const inserted = [];
  const repository = {
    getListTeamByUserId: async () => existingTeams,
    create: async (data) => {
      created.push(data);
      return { id: 1, ...data };
    },
  };
  const referenceService = { getClubById: async (id) => (id === CLUB.id ? CLUB : null) };
  const playerService = {
    insertPlayerToUserByClubId: async (user, clubId) => {
      inserted.push({ userId: user.id, clubId });
    },
  };
  return { service: new TeamService(repository, referenceService, playerService), created, inserted };
}

const user = { id: 42, isAdmin: false };

test("OB6: a valid name is trimmed, NFC-normalised and single-spaced", () => {
  assert.equal(normalizeTeamName("  Sao   Đỏ  FC "), "Sao Đỏ FC");
  // "ộ" typed as o + two combining marks becomes one character.
  assert.equal(normalizeTeamName("Đô\u0323i Bóng"), "Đội Bóng");
  assert.equal(normalizeTeamName("A.C. Bình-Dương & Co"), "A.C. Bình-Dương & Co");
  assert.equal(normalizeTeamName("FC 1975"), "FC 1975");
});

test("OB6: 3–30 characters, letters required, no other symbols", () => {
  assert.equal(normalizeTeamName("AB"), null);
  assert.equal(normalizeTeamName("ABC"), "ABC");
  assert.equal(normalizeTeamName("Đ".repeat(30)), "Đ".repeat(30));
  assert.equal(normalizeTeamName("Đ".repeat(31)), null);
  assert.equal(normalizeTeamName("1234"), null);
  assert.equal(normalizeTeamName("<script>"), null);
  assert.equal(normalizeTeamName("FC 😀 Star"), null);
  assert.equal(normalizeTeamName(42), null);
});

test("OB6: no name (or a blank one) keeps the club's name", () => {
  assert.deepEqual(resolveTeamName(undefined, "Club"), { ok: true, name: "Club" });
  assert.deepEqual(resolveTeamName(null, "Club"), { ok: true, name: "Club" });
  assert.deepEqual(resolveTeamName("   ", "Club"), { ok: true, name: "Club" });
  assert.deepEqual(resolveTeamName("x", "Club"), { ok: false, message: TEAM_NAME_RULE_MESSAGE });
});

test("createByClub stores the typed name on the team row", async () => {
  const { service, created, inserted } = makeService();
  await service.createByClub({ clubId: CLUB.id, user, name: "  Sao Đỏ   Hà Nội " });
  assert.equal(created.length, 1);
  assert.equal(created[0].teamName, "Sao Đỏ Hà Nội");
  assert.equal(created[0].userId, user.id);
  assert.deepEqual(inserted, [{ userId: user.id, clubId: CLUB.id }]);
});

test("createByClub without a name (older clients) uses the club's name", async () => {
  const { service, created } = makeService();
  await service.createByClub({ clubId: CLUB.id, user });
  assert.equal(created[0].teamName, CLUB.name);
});

test("createByClub refuses a name that breaks the rule and creates nothing", async () => {
  const { service, created, inserted } = makeService();
  await assert.rejects(
    service.createByClub({ clubId: CLUB.id, user, name: "<b>" }),
    (error) => error.message === TEAM_NAME_RULE_MESSAGE,
  );
  assert.equal(created.length, 0);
  assert.equal(inserted.length, 0);
});

test("createByClub still allows only one team per user", async () => {
  const { service, created } = makeService({ existingTeams: [{ id: 3 }] });
  await assert.rejects(service.createByClub({ clubId: CLUB.id, user, name: "Sao Đỏ" }));
  assert.equal(created.length, 0);
});
