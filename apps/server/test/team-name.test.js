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

// ─── logic.md 1.9 OB7–OB8: 3-step set-up (crest, club name, manager name) ────

const {
  normalizeManagerName,
  MANAGER_NAME_RULE_MESSAGE,
} = src("modules/team/team-name.util.ts");
const { pickStarterSquad, assignStarterLineup } = src("modules/team/starter-squad.ts");
const { STARTER_SQUAD_CONFIG, STARTER_CRESTS, STARTER_LINEUP } = src("modules/team/starter-squad.config.ts");

const SQUAD_POSITIONS = STARTER_SQUAD_CONFIG.slots.flatMap((slot) => Array(slot.count).fill(slot.position));
const { fillStoryPlaceholders, parseStory, DEFAULT_MANAGER_NAME } = src("modules/campain/story.parser.ts");

test("OB7: manager name 2–24 characters, letters (Vietnamese) and . ' - only", () => {
  assert.equal(normalizeManagerName("  Lê   Quang Huy "), "Lê Quang Huy");
  assert.equal(normalizeManagerName("O'Neil Jr."), "O'Neil Jr.");
  assert.equal(normalizeManagerName("Huy"), "Huy");
  assert.equal(normalizeManagerName("H"), null);
  assert.equal(normalizeManagerName("Đ".repeat(25)), null);
  assert.equal(normalizeManagerName("Huy 2"), null);
  assert.equal(normalizeManagerName("Huy&Co"), null);
  assert.equal(normalizeManagerName("--"), null);
});

function makeStarterService({ existingTeams = [], failSquad = false } = {}) {
  const created = [];
  const inserted = [];
  const saved = [];
  const repository = {
    getListTeamByUserId: async () => existingTeams,
    create: async (data) => {
      created.push(data);
      return { id: 9, ...data };
    },
  };
  const playerService = {
    insertStarterSquadToUser: async (owner) => {
      if (failSquad) throw new Error("pool empty");
      inserted.push(owner.id);
      return SQUAD_POSITIONS.map((position, index) => ({
        id: index + 1,
        name: `P${index + 1}`,
        position,
        overall: 66,
        userPlayerId: 100 + index,
      }));
    },
  };
  const service = new TeamService(repository, {}, playerService);
  // saveTactics has its own tests; here only what it is asked to save.
  service.saveTactics = async (owner, input) => {
    saved.push({ owner: owner.id, ...input });
    return input;
  };
  return { service, created, inserted, saved };
}

test("createStarterTeam stores crest, club name and manager name", async () => {
  const { service, created, inserted, saved } = makeStarterService();
  const team = await service.createStarterTeam({
    user,
    logo: "iron-lion",
    name: "  Sao Đỏ   Hà Nội ",
    managerName: " Lê Quang  Huy ",
  });
  assert.equal(created.length, 1);
  assert.equal(created[0].imgUrl, "/crests/iron-lion.svg");
  assert.equal(created[0].teamName, "Sao Đỏ Hà Nội");
  assert.equal(created[0].managerName, "Lê Quang Huy");
  assert.equal(created[0].userId, user.id);
  assert.deepEqual(inserted, [user.id]);
  assert.equal(team.managerName, "Lê Quang Huy");
  // OB8: a 4-3-3 XI is saved with the team, so the first match can start at once.
  assert.equal(saved.length, 1);
  assert.equal(saved[0].teamId, 9);
  assert.equal(saved[0].formation, "4-3-3");
  assert.equal(saved[0].lineup.length, 11);
  assert.deepEqual(saved[0].lineup.map((item) => item.slotId), STARTER_LINEUP.slots.map((slot) => slot.slotId));
  assert.equal(new Set(saved[0].lineup.map((item) => item.userPlayerId)).size, 11);
  assert.equal(saved[0].lineup[0].userPlayerId, 100, "first GK in goal");
  // logic.md 7.7 PS10: a new team starts with the default coach's play style.
  assert.equal(saved[0].playStyle, "possession_game");
});

test("OB8: the starter XI fills every slot from the squad, using fallbacks", () => {
  const squad = [
    { position: "GK", userPlayerId: 1 },
    { position: "GK", userPlayerId: 2 },
    { position: "CB", userPlayerId: 3 },
    { position: "CB", userPlayerId: 4 },
    { position: "CB", userPlayerId: 5 },
    { position: "LM", userPlayerId: 6 },
    { position: "RB", userPlayerId: 7 },
    { position: "CDM", userPlayerId: 8 },
    { position: "CM", userPlayerId: 9 },
    { position: "CAM", userPlayerId: 10 },
    { position: "LW", userPlayerId: 11 },
    { position: "ST", userPlayerId: 12 },
    { position: "RW", userPlayerId: 13 },
  ];
  const lineup = assignStarterLineup(squad);
  const bySlot = Object.fromEntries(lineup.map((item) => [item.slotId, item.userPlayerId]));
  assert.equal(lineup.length, 11);
  assert.equal(bySlot.gk, 1);
  assert.equal(bySlot.lb, 6, "LM covers LB");
  assert.equal(bySlot.cm, 8, "CDM in the middle");
  assert.equal(bySlot.st, 12);
  assert.ok(!Object.values(bySlot).includes(2), "second GK on the bench");
});

test("createStarterTeam refuses a bad crest, club name or manager name and writes nothing", async () => {
  for (const [input, message] of [
    [{ logo: "../etc/passwd", name: "Sao Đỏ", managerName: "Huy" }, "Hãy chọn một logo CLB trong danh sách."],
    [{ logo: "red-card", name: "x", managerName: "Huy" }, TEAM_NAME_RULE_MESSAGE],
    [{ logo: "red-card", name: "Sao Đỏ", managerName: "H1" }, MANAGER_NAME_RULE_MESSAGE],
    [{ logo: "red-card", name: "Sao Đỏ" }, MANAGER_NAME_RULE_MESSAGE],
  ]) {
    const { service, created, inserted } = makeStarterService();
    await assert.rejects(service.createStarterTeam({ user, ...input }), (error) => error.message === message);
    assert.equal(created.length, 0);
    assert.equal(inserted.length, 0);
  }
});

test("createStarterTeam: one team per user; an empty pool leaves no team row", async () => {
  const taken = makeStarterService({ existingTeams: [{ id: 1 }] });
  await assert.rejects(taken.service.createStarterTeam({ user, logo: "red-card", name: "Sao Đỏ", managerName: "Huy" }));
  assert.equal(taken.created.length, 0);
  const empty = makeStarterService({ failSquad: true });
  await assert.rejects(empty.service.createStarterTeam({ user, logo: "red-card", name: "Sao Đỏ", managerName: "Huy" }));
  assert.equal(empty.created.length, 0);
});

test("OB7: twelve crests, slugs only", () => {
  assert.equal(STARTER_CRESTS.length, 12);
  for (const slug of STARTER_CRESTS) assert.match(slug, /^[a-z0-9-]+$/);
});

function fakePlayer(id, position, level, extra = {}) {
  const stats = {
    finish: level, heading: level, kickingPower: level, lowPass: level, loftedPass: level,
    vision: level, jumping: level, attackAwareness: level, defenseAwareness: level, tackle: level,
    balance: level, dribbling: level, acceleration: level, speed: level, stamina: level,
    gkKeeping: level, gkReflex: level, gkReach: level, gkCatching: level, gkPositioning: level,
  };
  return { id, name: `P${id}`, clubId: 1, season: "normal", positions: [{ position, rating: 1 }], ...stats, ...extra };
}

test("OB8: the starter squad follows the config, near the target OVR, no specials, deterministic", () => {
  const pool = [];
  let id = 1;
  for (const slot of STARTER_SQUAD_CONFIG.slots) {
    for (let index = 0; index < slot.count + 3; index += 1) {
      pool.push(fakePlayer(id++, slot.position, 55 + index * 5));
    }
  }
  // Special and clubless cards never come in, even at the perfect level.
  pool.push(fakePlayer(id++, "ST", 66, { name: "Loki", season: "legend" }));
  pool.push(fakePlayer(id++, "ST", 66, { name: "Free Agent", clubId: null }));
  const picks = pickStarterSquad(pool);
  const total = STARTER_SQUAD_CONFIG.slots.reduce((sum, slot) => sum + slot.count, 0);
  assert.equal(picks.length, total);
  assert.ok(!picks.some((pick) => pick.name === "Loki" || pick.name === "Free Agent"));
  for (const slot of STARTER_SQUAD_CONFIG.slots) {
    assert.equal(picks.filter((pick) => pick.position === slot.position).length, slot.count);
  }
  assert.ok(new Set(picks.map((pick) => pick.id)).size === picks.length);
  assert.deepEqual(pickStarterSquad([...pool].reverse()), picks);
});

test("OB8: a missing position is filled from its fallbacks; one card per footballer", () => {
  const pool = [
    fakePlayer(1, "GK", 66), fakePlayer(2, "GK", 64),
    fakePlayer(3, "CB", 66), fakePlayer(4, "CB", 66), fakePlayer(5, "CB", 66), fakePlayer(6, "CB", 66),
    fakePlayer(7, "LM", 66), fakePlayer(8, "RM", 66), // no LB / RB
    fakePlayer(9, "CM", 66), fakePlayer(10, "CM", 66), fakePlayer(11, "CM", 66), fakePlayer(12, "CM", 66),
    fakePlayer(13, "CAM", 66), fakePlayer(14, "LW", 66), fakePlayer(15, "RW", 66),
    fakePlayer(16, "ST", 66), fakePlayer(17, "ST", 66),
    fakePlayer(18, "ST", 66, { name: "P16" }), // same footballer as 16: never twice
  ];
  const picks = pickStarterSquad(pool);
  assert.equal(picks.find((pick) => pick.position === "LB")?.id, 7);
  assert.equal(picks.find((pick) => pick.position === "RB")?.id, 8);
  assert.equal(picks.filter((pick) => pick.name === "P16").length, 1);
});

test("OB7: {hlv} is the manager's name in text and speakers, Huy when unset", () => {
  assert.equal(DEFAULT_MANAGER_NAME, "Huy");
  assert.equal(fillStoryPlaceholders("{hlv} bật cười.", { managerName: "Lê Quang Huy" }), "Lê Quang Huy bật cười.");
  assert.equal(fillStoryPlaceholders("Chào { HLV }!", {}), "Chào Huy!");
  assert.equal(
    fillStoryPlaceholders("{doi_nha} của {hlv}", { teamName: "Sao Đỏ", managerName: "Minh" }),
    "Sao Đỏ của Minh",
  );
  assert.equal(fillStoryPlaceholders("$& {hlv}", { managerName: "A$1" }), "$& A$1");
});

test("story.md still parses (5 chapters × 10 stages, no errors) and {hlv} speakers resolve", () => {
  const storyPath = path.resolve(root, "../../story/story.md");
  const { chapters, issues } = parseStory(fs.readFileSync(storyPath, "utf8"));
  const stages = chapters.flatMap((chapter) => chapter.stages);
  assert.equal(chapters.length, 5);
  assert.equal(stages.length, 50);
  assert.deepEqual(issues.filter((issue) => issue.level === "error"), []);
  // logic.md 1.8 S13: stage 10 of each chapter gives the next special player.
  assert.deepEqual(
    chapters.map((chapter) => chapter.stages[9]?.rewardPlayer),
    ["Tiago Marlen", "Dario Brask", "Oren Kastell", "Caio Venturim", "Isagi Yoichi"],
  );
  const lines = stages.flatMap((stage) => [...stage.introSteps, ...stage.winSteps, ...stage.loseSteps]);
  const hlvLines = lines.filter((step) => step.kind === "line" && /\{\s*hlv\s*\}/i.test(step.speaker));
  assert.ok(hlvLines.length > 0, "story.md has {hlv} speakers");
  for (const step of hlvLines) {
    assert.equal(fillStoryPlaceholders(step.speaker, { managerName: "Lê Quang Huy" }), "Lê Quang Huy");
  }
  console.log(`story.md: ${chapters.length} chapters, ${stages.length} stages, ${issues.length} issues, ${hlvLines.length} {hlv} speaker lines`);
});
