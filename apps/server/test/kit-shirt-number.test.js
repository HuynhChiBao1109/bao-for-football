/**
 * logic.md 6.6: team kits (KT1–KT9) and shirt numbers (SN1–SN8).
 *
 * No database: the pure rules (team-kit.util, shirt-number.util,
 * match-appearance.util), then TeamService, PlayerService and the join
 * subscriber with stubbed repositories.
 *
 * Run: node --test test/kit-shirt-number.test.js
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
const kit = src("modules/team/team-kit.util.ts");
const shirt = src("modules/player/shirt-number.util.ts");
const { buildMatchAppearance, readMatchLineup } = src("modules/team/match-appearance.util.ts");
const { TeamService } = src("modules/team/team.service.ts");
const { PlayerService } = src("modules/player/player.service.ts");
const { ShirtNumberSubscriber } = src("modules/player/shirt-number.subscriber.ts");
const { STARTER_CRESTS, STARTER_LINEUP, crestImageUrl } = src("modules/team/starter-squad.config.ts");
const { assignStarterLineup } = src("modules/team/starter-squad.ts");

const C = kit.KIT_COLOURS;
const solid = (primary, number = kit.pickNumberColour(primary)) => ({
  pattern: "solid",
  primary,
  secondary: number,
  number,
});
const unique = (values) => new Set(values).size === values.length;

// The fallback tests make the services warn ("could not be stored") on purpose.
require("@nestjs/common").Logger.overrideLogger(false);

// ─── Kits ────────────────────────────────────────────────────────────────────

test("KT1: five patterns, colours are #RRGGBB in upper case", () => {
  assert.deepEqual([...kit.KIT_PATTERNS], ["solid", "stripes", "hoops", "halves", "sash"]);
  assert.equal(kit.normalizeKitColour(" #10c4ee "), "#10C4EE");
  for (const bad of ["10C4EE", "#FFF", "#GGGGGG", "red", 123, null, undefined]) {
    assert.equal(kit.normalizeKitColour(bad), null, String(bad));
  }
  assert.equal(Object.keys(C).length, 16);
  for (const colour of Object.values(C)) assert.equal(kit.normalizeKitColour(colour), colour);
});

test("KT3: a crest has its own kit, the same team always gets the same kits", () => {
  const bull = kit.getDefaultTeamKits({ teamName: "Bò Đen", imgUrl: "/crests/black-bull.svg" });
  assert.deepEqual(bull.home, { pattern: "stripes", primary: C.cyan, secondary: C.ink, number: C.ink });
  // The name does not matter once the crest is known.
  assert.deepEqual(kit.getDefaultTeamKits({ teamName: "Khác", imgUrl: "/crests/black-bull.svg?v=2" }), bull);
  const club = kit.getDefaultTeamKits({ teamName: "Crimson Unit", imgUrl: "/clubs/crimson-unit.svg" });
  assert.equal(club.home.primary, C.maroon);
  assert.equal(club.home.pattern, "solid");

  // No known crest (a flag, nothing): the name picks one of the presets.
  const flag = { teamName: "U19 Lam Giang", imgUrl: "https://flags.example/vn.png" };
  assert.deepEqual(kit.getDefaultTeamKits(flag), kit.getDefaultTeamKits({ ...flag }));
  assert.deepEqual(
    kit.getDefaultTeamKits({ teamName: "u19  lam-giang", imgUrl: null }),
    kit.getDefaultTeamKits(flag),
    "case, spaces and punctuation do not change the kit",
  );
  assert.equal(kit.hashKitSeed("Đội Bóng Đá"), kit.hashKitSeed("doi bong da"));
  const kitsOfNames = new Set(
    Array.from({ length: 200 }, (_, index) =>
      JSON.stringify(kit.getDefaultTeamKits({ teamName: `Team ${index}` }).home),
    ),
  );
  assert.ok(kitsOfNames.size >= 16, `200 names spread over ${kitsOfNames.size} home kits`);
});

test("KT3: every default kit obeys the rules a manager's kit must obey", () => {
  const teams = [
    ...STARTER_CRESTS.map((crest) => ({ teamName: crest, imgUrl: crestImageUrl(crest) })),
    ...["crimson-unit", "eclipse-pulse", "vortex-crown", "nova-fang", "rift-empire", "ember-axis"].map(
      (slug) => ({ teamName: slug, imgUrl: `/clubs/${slug}.svg` }),
    ),
    ...Array.from({ length: 300 }, (_, index) => ({ teamName: `Đội số ${index}`, imgUrl: null })),
    { teamName: "", imgUrl: "" },
    {},
  ];
  for (const team of teams) {
    const kits = kit.getDefaultTeamKits(team);
    const checked = kit.validateTeamKits(kits);
    assert.equal(checked.ok, true, `${team.imgUrl ?? team.teamName}: ${checked.message}`);
    assert.deepEqual(checked.kits, kits);
    assert.equal(kit.kitsClash(kits.home, kits.away), false);
  }
  assert.equal(STARTER_CRESTS.length, 12);
  for (const crest of STARTER_CRESTS) {
    // A starter crest never falls back to the name hash.
    assert.deepEqual(
      kit.getDefaultTeamKits({ teamName: "A", imgUrl: crestImageUrl(crest) }),
      kit.getDefaultTeamKits({ teamName: "B", imgUrl: crestImageUrl(crest) }),
      crest,
    );
  }
});

test("KT2: stored kits are read tolerantly, a broken value falls back to the defaults", () => {
  const team = { teamName: "Sao Đỏ", imgUrl: "/crests/red-star.svg" };
  const defaults = kit.getDefaultTeamKits(team);
  const saved = { home: solid(C.purple), away: solid(C.white) };
  assert.deepEqual(kit.resolveTeamKits({ ...team, kits: saved }), saved);
  assert.deepEqual(kit.resolveTeamKits({ ...team, kits: JSON.stringify(saved) }), saved, "JSON text");
  assert.deepEqual(
    kit.resolveTeamKits({
      ...team,
      kits: { home: { ...saved.home, primary: "#6b3fa0", extra: 1 }, away: saved.away },
    }),
    saved,
    "lower case and unknown keys",
  );
  const broken = [
    null,
    undefined,
    "",
    "{",
    {},
    { home: saved.home },
    { home: { ...saved.home, pattern: "dots" }, away: saved.away },
  ];
  for (const value of broken) {
    assert.deepEqual(kit.resolveTeamKits({ ...team, kits: value }), defaults);
  }
});

test("KT4: a kit that breaks a rule is refused with the reason", () => {
  const home = { pattern: "stripes", primary: C.red, secondary: C.white, number: C.white };
  const away = solid(C.navy);
  const ok = kit.validateTeamKits({ home: { ...home, primary: "#d92d3a" }, away });
  assert.equal(ok.ok, true);
  assert.deepEqual(ok.kits, { home, away });

  const refuse = (input, pattern) => {
    const checked = kit.validateTeamKits(input);
    assert.equal(checked.ok, false);
    assert.match(checked.message, pattern);
  };
  refuse(null, /Thiếu dữ liệu áo đấu/);
  refuse({ home }, /^Áo sân khách: thiếu dữ liệu áo/);
  refuse({ home: { ...home, pattern: "dots" }, away }, /^Áo sân nhà: kiểu áo không hợp lệ/);
  refuse({ home: { ...home, primary: "red" }, away }, /^Áo sân nhà: màu phải có dạng #RRGGBB/);
  refuse({ home, away: { ...away, number: "#14285B" } }, /^Áo sân khách: màu số quá gần màu chính/);
  refuse({ home: { ...home, secondary: "#DA2E3B" }, away }, /^Áo sân nhà: màu phụ quá gần màu chính/);
  // A plain shirt has no pattern to hide: its secondary colour is free.
  assert.equal(
    kit.validateTeamKits({ home: { ...home, pattern: "solid", secondary: C.red }, away }).ok,
    true,
  );
  // Red-white stripes at home, orange away: the two could not replace each other.
  assert.equal(kit.validateTeamKits({ home, away: solid(C.orange) }).message, kit.KIT_CLASH_MESSAGE);
});

test("KT5: kits clash by their closest main colours", () => {
  assert.equal(kit.kitsClash(solid(C.red), solid(C.orange)), true);
  assert.equal(kit.kitsClash(solid(C.white), solid(C.sky)), true);
  assert.equal(kit.kitsClash(solid(C.red), solid(C.blue)), false);
  assert.equal(kit.kitsClash(solid(C.white), solid(C.ink)), false);
  // Stripes share the shirt: red-white stripes clash with a white shirt; a white sash on red does not.
  const stripes = { pattern: "stripes", primary: C.red, secondary: C.white, number: C.ink };
  assert.equal(kit.kitsClash(stripes, solid(C.white)), true);
  assert.deepEqual(kit.getKitMainColours({ ...stripes, pattern: "sash" }), [C.red]);
  assert.equal(kit.kitsClash({ ...stripes, pattern: "sash" }, solid(C.white)), false);
  assert.equal(kit.colourDistance(C.red, C.red), 0);
  assert.ok(Math.abs(kit.colourContrast(C.white, "#000000") - 21) < 0.01);
});

test("KT5b: strong colours of the same hue clash a little further apart", () => {
  // Before KT5b these passed by 1–2 points (41 and 42) and looked like one team on the pitch.
  assert.ok(kit.colourDistance(C.red, C.maroon) >= kit.KIT_BALANCE.clashDistance);
  assert.equal(kit.coloursShareTone(C.red, C.maroon), true);
  assert.equal(kit.kitsClash(solid(C.maroon), solid(C.red)), true);
  assert.equal(kit.kitsClash(solid(C.blue), solid(C.navy)), true);
  // Red hoops on white: the red is a main colour, so a maroon shirt clashes with it.
  const hoops = { pattern: "hoops", primary: C.red, secondary: C.white, number: C.ink };
  assert.equal(kit.kitsClash(solid(C.maroon), hoops), true);
  // Near-grey colours have no hue to go by; far-apart hues never share a tone.
  assert.equal(kit.coloursShareTone(C.ink, C.teal), false);
  assert.equal(kit.coloursShareTone(C.maroon, C.pink), false);
  assert.equal(kit.kitsClash(solid(C.red), solid(C.pink)), false);
  assert.equal(kit.kitsClash(solid(C.lime), solid(C.green)), false);
  // Same hue but far apart (beyond sameToneDistance) is still two teams.
  assert.equal(kit.coloursClash("#FFD6D6", C.maroon), false);
  // Over the 16 colours the rule adds exactly red–maroon and blue–navy.
  const palette = Object.entries(C);
  const added = [];
  for (let i = 0; i < palette.length; i += 1) {
    for (let j = i + 1; j < palette.length; j += 1) {
      const [a, first] = palette[i];
      const [b, second] = palette[j];
      const byDistance = kit.colourDistance(first, second) < kit.KIT_BALANCE.clashDistance;
      if (kit.coloursClash(first, second) && !byDistance) added.push(`${a}/${b}`);
    }
  }
  assert.deepEqual(added.sort(), ["blue/navy", "red/maroon"]);
  // A match between them: the visitors change shirt.
  const maroons = { home: solid(C.maroon), away: solid(C.white) };
  const reds = { home: solid(C.red), away: solid(C.ink) };
  const worn = kit.resolveMatchKits(maroons, reds);
  assert.notEqual(worn.away.variant, "home");
  assert.equal(kit.kitsClash(worn.home.shirt, worn.away.shirt), false);
  // An away kit of the same tone as the home kit is refused.
  const refused = kit.validateTeamKits({ home: solid(C.maroon), away: solid(C.red) });
  assert.equal(refused.ok, false);
  assert.equal(refused.message, kit.KIT_CLASH_MESSAGE);
});

test("KT6: the away team changes shirt when the two home kits clash", () => {
  const reds = { home: solid(C.red), away: solid(C.white) };
  const blues = { home: solid(C.blue), away: solid(C.gold) };
  const clear = kit.resolveMatchKits(reds, blues);
  assert.equal(clear.home.variant, "home");
  assert.equal(clear.away.variant, "home");
  assert.deepEqual(clear.away.shirt, blues.home);

  const oranges = { home: solid(C.orange), away: solid(C.navy) };
  const changed = kit.resolveMatchKits(reds, oranges);
  assert.deepEqual(changed.home.shirt, reds.home, "the home team never changes");
  assert.equal(changed.away.variant, "away");
  assert.deepEqual(changed.away.shirt, oranges.away);

  // Both kits of the visitors clash with the hosts' stripes: a third, plain shirt.
  const striped = {
    home: { pattern: "stripes", primary: C.red, secondary: C.white, number: C.ink },
    away: solid(C.navy),
  };
  const third = kit.resolveMatchKits(striped, { home: solid(C.orange), away: solid(C.white) });
  assert.equal(third.away.variant, "third");
  assert.equal(third.away.shirt.pattern, "solid");
  assert.equal(kit.kitsClash(striped.home, third.away.shirt), false);

  // The same team against itself still gets two different shirts.
  const mirror = kit.resolveMatchKits(reds, reds);
  assert.equal(mirror.away.variant, "away");
  assert.equal(kit.kitsClash(mirror.home.shirt, mirror.away.shirt), false);
});

test("KT7: goalkeepers stand apart from both shirts and from each other", () => {
  const teams = [
    ...STARTER_CRESTS.map((crest) => kit.getDefaultTeamKits({ imgUrl: crestImageUrl(crest) })),
    ...Array.from({ length: 24 }, (_, index) => kit.getDefaultTeamKits({ teamName: `Đội ${index}` })),
  ];
  for (const home of teams) {
    for (const away of teams) {
      const worn = kit.resolveMatchKits(home, away);
      const label = `${JSON.stringify(worn.home.shirt)} v ${JSON.stringify(worn.away.shirt)}`;
      assert.equal(kit.kitsClash(worn.home.shirt, worn.away.shirt), false, label);
      for (const keeper of [worn.home.goalkeeper, worn.away.goalkeeper]) {
        assert.equal(keeper.pattern, "solid");
        assert.equal(kit.kitsClash(keeper, worn.home.shirt), false, `${keeper.primary} in ${label}`);
        assert.equal(kit.kitsClash(keeper, worn.away.shirt), false, `${keeper.primary} in ${label}`);
        assert.ok(kit.colourContrast(keeper.number, keeper.primary) >= kit.KIT_BALANCE.numberContrast);
      }
      assert.notEqual(worn.home.goalkeeper.primary, worn.away.goalkeeper.primary, label);
    }
  }
});

function makeTeamService({ team = null, sides = null } = {}) {
  const saved = [];
  const created = [];
  const repository = {
    getById: async (id) => (team && Number(team.id) === Number(id) ? team : null),
    saveKits: async (teamId, kits) => saved.push({ teamId, kits }),
    getMatchSides: async (matchId) => (sides && matchId === 20 ? sides : null),
    getListTeamByUserId: async () => [],
    create: (data) => {
      created.push(data);
      return Promise.resolve({ id: 9, ...data });
    },
  };
  const playerService = {
    insertStarterSquadToUser: async () => [],
    insertPlayerToUserByClubId: async () => undefined,
  };
  const referenceService = {
    getClubById: async () => ({ id: 7, name: "Nova Fang", slug: "nova-fang", imgUrl: null }),
  };
  const service = new TeamService(repository, referenceService, playerService);
  service.saveTactics = async () => undefined;
  return { service, saved, created };
}

test("KT2 + KT4: GET and PUT /teams/:teamId/kit for the owner only", async () => {
  const team = { id: 7, userId: 42, teamName: "Sao Đỏ", imgUrl: "/crests/red-star.svg", kits: null };
  const owner = { id: 42 };
  const { service, saved } = makeTeamService({ team });

  const fresh = await service.getKit("7", owner);
  assert.equal(fresh.teamId, 7);
  assert.equal(fresh.isDefault, true);
  assert.deepEqual(fresh.kits, kit.getDefaultTeamKits(team));
  assert.deepEqual(fresh.defaults, fresh.kits);
  assert.equal(kit.kitsClash(fresh.goalkeeper, fresh.kits.home), false);
  assert.equal(kit.kitsClash(fresh.goalkeeper, fresh.kits.away), false);

  await assert.rejects(() => service.getKit("7", { id: 1 }), /You do not own this team/);
  await assert.rejects(() => service.getKit("8", owner), /Team not found/);
  await assert.rejects(() => service.saveKit({ id: 1 }, "7", fresh.kits), /You do not own this team/);

  const wanted = {
    home: { pattern: "hoops", primary: "#1e9e57", secondary: C.white, number: C.white },
    away: solid(C.ink),
  };
  const answer = await service.saveKit(owner, "7", wanted);
  assert.deepEqual(saved, [
    { teamId: 7, kits: { home: { ...wanted.home, primary: C.green }, away: wanted.away } },
  ]);
  assert.deepEqual(answer.kits, saved[0].kits);
  assert.equal(answer.isDefault, false);
  assert.deepEqual(answer.defaults, fresh.kits);

  await assert.rejects(
    () => service.saveKit(owner, "7", { home: wanted.home, away: solid(C.white) }),
    (error) => error.status === 400 && error.message === kit.KIT_CLASH_MESSAGE,
  );
  await assert.rejects(
    () => service.saveKit(owner, "7", { home: { ...wanted.home, number: C.lime }, away: wanted.away }),
    (error) => error.status === 400 && /màu số quá gần màu chính/.test(error.message),
  );
  assert.equal(saved.length, 1, "a refused kit is not stored");
});

test("KT9: a new team is created with the default kits of its crest", async () => {
  const starter = makeTeamService();
  await starter.service.createStarterTeam({
    user: { id: 42 },
    logo: STARTER_CRESTS[0],
    name: "Sao Đỏ FC",
    managerName: "Minh",
  });
  assert.deepEqual(
    starter.created[0].kits,
    kit.getDefaultTeamKits({ teamName: "Sao Đỏ FC", imgUrl: crestImageUrl(STARTER_CRESTS[0]) }),
  );
  const byClub = makeTeamService();
  await byClub.service.createByClub({ clubId: 7, user: { id: 42 }, name: "Nanh Lửa" });
  assert.deepEqual(byClub.created[0].kits, kit.getDefaultTeamKits({ imgUrl: "/clubs/nova-fang.svg" }));
});

// ─── Shirt numbers ───────────────────────────────────────────────────────────

test("SN1: a number is an integer 1–99", () => {
  for (const [value, expected] of [[1, 1], [99, 99], ["9", 9], [" 10 ", 10], ["07", 7]]) {
    assert.equal(shirt.normalizeShirtNumber(value), expected, String(value));
  }
  for (const bad of [0, 100, -3, 9.5, "9.5", "9a", "", "abc", null, undefined, true, [], {}, NaN]) {
    assert.equal(shirt.normalizeShirtNumber(bad), null, String(bad));
  }
});

test("SN2: each position has its classic number; stored AM is CAM", () => {
  const first = (position) => shirt.pickShirtNumber(position, new Set());
  const expected = { GK: 1, RB: 2, LB: 3, CB: 4, CDM: 6, RW: 7, CM: 8, ST: 9, CAM: 10, LW: 11 };
  for (const [position, number] of Object.entries(expected)) assert.equal(first(position), number, position);
  assert.equal(first("AM"), 10, "AM is the old name of CAM");
  assert.equal(first("cam"), 10);
  assert.deepEqual([...shirt.getPreferredShirtNumbers("CB")], [4, 5]);
  assert.equal(shirt.pickShirtNumber("CB", new Set([4])), 5, "the second centre-back");
  // Old role codes of the cards and the roles of lineup slots.
  const codes = [
    ["RWB", 2], ["LWB", 3], ["FB", 2], ["WB", 2], ["LCB", 4], ["DM", 6],
    ["LCM", 8], ["RCM", 8], ["CF", 9], ["LST", 9], ["W", 7],
  ];
  for (const [code, number] of codes) assert.equal(first(code), number, code);
  // SS, LM, RM and anything unknown have no number of their own.
  for (const code of ["SS", "LM", "RM", "XYZ", "", null, undefined]) {
    assert.deepEqual([...shirt.getPreferredShirtNumbers(code)], [], String(code));
    assert.equal(first(code), 12, String(code));
  }
});

test("SN3: when the position's number is taken, the next free one", () => {
  // The full-backs and the wingers fall back to each other's number first.
  assert.equal(shirt.pickShirtNumber("RB", new Set([2])), 3);
  assert.equal(shirt.pickShirtNumber("LB", new Set([3])), 2);
  assert.equal(shirt.pickShirtNumber("RW", new Set([7])), 11);
  assert.equal(shirt.pickShirtNumber("LW", new Set([11])), 7);
  // Outside the XI, 1–11 stay free for their positions: the squad goes on from 12.
  assert.equal(shirt.pickShirtNumber("ST", new Set([9])), 12);
  assert.equal(shirt.pickShirtNumber("ST", new Set([9, 12, 13])), 14);
  assert.equal(shirt.pickNextFreeShirtNumber(new Set()), 12);
  // A starter takes what is left of 1–11.
  assert.equal(shirt.pickShirtNumber("CM", new Set([8]), true), 1);
  assert.equal(shirt.pickNextFreeShirtNumber(new Set([1, 2, 3]), true), 4);
  // 12–99 full: back to 1–11; everything full: no number.
  const high = new Set(Array.from({ length: 88 }, (_, index) => index + 12));
  assert.equal(shirt.pickNextFreeShirtNumber(high), 1);
  assert.equal(shirt.pickShirtNumber("SS", new Set([...high, 1, 2])), 3);
  const all = new Set(Array.from({ length: 99 }, (_, index) => index + 1));
  assert.equal(shirt.pickNextFreeShirtNumber(all), null);
  assert.equal(shirt.pickShirtNumber("GK", all, true), null);
});

const squadOf = (positions, firstId = 101) =>
  positions.map((position, index) => ({ id: firstId + index, position, number: null }));

test("SN5: a squad without numbers is numbered by position, then from 12", () => {
  const players = squadOf(["GK", "CB", "CB", "CB", "RB", "LB", "CM", "CM", "ST", "ST", "SS", "GK"]);
  const numbers = shirt.resolveShirtNumbers(players);
  assert.deepEqual(
    players.map((player) => numbers.get(player.id)),
    [1, 4, 5, 12, 2, 3, 8, 13, 9, 14, 15, 16],
  );
  // The order of the list does not matter: lower ids choose first.
  assert.deepEqual(
    Object.fromEntries(shirt.resolveShirtNumbers([...players].reverse())),
    Object.fromEntries(numbers),
  );
});

test("SN5: the saved XI wears 1–11 even with three central midfielders", () => {
  const lineup = ["GK", "LB", "CB", "CB", "RB", "CM", "CM", "CM", "LW", "ST", "RW"];
  const cardPosition = (position) =>
    position === "LB" || position === "RB" ? "FB" : position === "LW" ? "RW" : position;
  const players = [
    // The bench has lower ids than the starters: it must not take their numbers.
    ...squadOf(["GK", "CB", "CM", "ST", "CDM", "CAM"], 1),
    ...lineup.map((position, order) => ({
      id: 50 + order,
      // The card says FB / RW for both sides; the slot knows the side.
      position: cardPosition(position),
      number: null,
      lineupOrder: order,
      lineupPosition: position,
    })),
  ];
  const numbers = shirt.resolveShirtNumbers(players);
  const eleven = lineup.map((_, order) => numbers.get(50 + order));
  assert.deepEqual(eleven, [1, 3, 4, 5, 2, 8, 6, 10, 11, 9, 7]);
  assert.deepEqual([...eleven].sort((a, b) => a - b), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
  assert.deepEqual([1, 2, 3, 4, 5, 6].map((id) => numbers.get(id)), [12, 13, 14, 15, 16, 17]);
});

test("SN5: stored numbers stay, only missing ones are written", () => {
  const players = [
    { id: 1, position: "GK", number: 23 },
    { id: 2, position: "GK", number: null },
    { id: 3, position: "ST", number: 9 },
    { id: 4, position: "ST", number: null },
    { id: 5, position: "CM", number: 12 },
    { id: 6, position: "SS", number: null },
  ];
  assert.deepEqual(shirt.assignMissingShirtNumbers(players), [
    { id: 2, number: 1 },
    { id: 4, number: 13 },
    { id: 6, number: 14 },
  ]);
  assert.deepEqual(shirt.assignMissingShirtNumbers(players.filter((player) => player.number !== null)), []);
  // Two players with one number (bad data): the lower id keeps it.
  const duplicate = shirt.resolveShirtNumbers([
    { id: 8, position: "ST", number: 9 },
    { id: 7, position: "ST", number: 9 },
  ]);
  assert.equal(duplicate.get(7), 9);
  assert.equal(duplicate.get(8), 12);
});

test("SN1: 99 numbers at most, the 100th player has none", () => {
  const players = squadOf(Array.from({ length: 101 }, () => "CM"));
  const numbers = shirt.resolveShirtNumbers(players);
  assert.equal(numbers.size, 99);
  assert.ok(unique([...numbers.values()]));
  assert.ok([...numbers.values()].every((number) => number >= 1 && number <= 99));
  assert.equal(numbers.has(players[99].id), false);
  assert.equal(shirt.assignMissingShirtNumbers(players).length, 99, "no write for a player without a number");
});

const SQUAD = [
  { id: 1, position: "GK", number: 1 },
  { id: 2, position: "ST", number: 9 },
  { id: 3, position: "CAM", number: 10 },
  { id: 4, position: "CB", number: null },
];

test("SN6: a free number is taken, a taken number is traded", () => {
  assert.deepEqual(shirt.planShirtNumberChange(SQUAD, 2, 77), {
    ok: true,
    updates: [{ id: 2, number: 77 }],
    swappedWithId: null,
  });
  assert.deepEqual(shirt.planShirtNumberChange(SQUAD, 2, "10"), {
    ok: true,
    updates: [
      { id: 3, number: 9 },
      { id: 2, number: 10 },
    ],
    swappedWithId: 3,
  });
  // The same number again: nothing to write.
  assert.deepEqual(shirt.planShirtNumberChange(SQUAD, 2, 9), { ok: true, updates: [], swappedWithId: null });
  // A player without a number takes a held one: the holder gets the next number of his position.
  assert.deepEqual(shirt.planShirtNumberChange(SQUAD, 4, 9), {
    ok: true,
    updates: [
      { id: 2, number: 12 },
      { id: 4, number: 9 },
    ],
    swappedWithId: 2,
  });
  assert.deepEqual(shirt.planShirtNumberChange(SQUAD, 4, 1).updates, [
    { id: 1, number: 12 },
    { id: 4, number: 1 },
  ]);
});

test("SN6: a number outside 1–99 or a player of another team is refused", () => {
  for (const bad of [0, 100, 9.5, "abc", null, undefined, -1, ""]) {
    const plan = shirt.planShirtNumberChange(SQUAD, 2, bad);
    assert.equal(plan.ok, false, String(bad));
    assert.equal(plan.reason, "invalid_number");
    assert.equal(plan.message, shirt.SHIRT_NUMBER_RULE_MESSAGE);
  }
  assert.deepEqual(shirt.planShirtNumberChange(SQUAD, 999, 7), {
    ok: false,
    reason: "not_owned",
    message: shirt.SHIRT_NUMBER_NOT_OWNED_MESSAGE,
  });
});

test("SN7: a match numbers every player on the pitch, stored numbers first", () => {
  // A generated opponent has no stored players: slot positions give 1–11.
  const generated = ["GK", "LB", "CB", "CB", "RB", "CM", "CDM", "CM", "LW", "ST", "RW"].map(
    (position, index) => ({ id: 800001500 + index, position }),
  );
  const numbers = shirt.numberMatchLineup(generated);
  assert.deepEqual(
    generated.map((player) => numbers[player.id]),
    [1, 3, 4, 5, 2, 8, 6, 10, 11, 9, 7],
  );
  assert.deepEqual(shirt.numberMatchLineup(generated), numbers, "the same lineup, the same numbers");

  // A manager's team: the stored numbers, whatever the slots say; the bench is included.
  const squad = [
    { id: 1, position: "GK", number: 30 },
    { id: 2, position: "ST", number: 7 },
    { id: 3, position: "CM", number: null },
    { id: 4, position: "CM", number: 8 },
  ];
  const lineup = [
    { id: 1, position: "GK" },
    { id: 2, position: "ST" },
    { id: 3, position: "CM" },
  ];
  assert.deepEqual(shirt.numberMatchLineup(lineup, squad), { 1: 30, 2: 7, 3: 1, 4: 8 });
  assert.deepEqual(shirt.numberMatchLineup([], []), {});
});

test("KT6 + SN7: the appearance of one match", () => {
  const lineupOf = (ids, roles) =>
    ids.map((id, index) => ({
      userPlayerId: id,
      playerId: id,
      role: roles[index],
      displayRole: roles[index].replace(/^[LR](CM|CB|ST)$/, "$1"),
      name: `P${id}`,
      stats: {},
    }));
  const home = {
    team: {
      teamName: "Sao Đỏ",
      imgUrl: "/crests/red-star.svg",
      kits: { home: solid(C.red), away: solid(C.white) },
    },
    lineup: lineupOf([129, 135, 138], ["GK", "LB", "LCM"]),
    squad: [
      { id: 129, position: "GK", number: 1 },
      { id: 135, position: "FB", number: 3 },
      { id: 138, position: "CM", number: 8 },
      { id: 140, position: "ST", number: 19 },
    ],
  };
  const away = {
    team: {
      teamName: "U19 Lam Giang",
      imgUrl: "https://flags.example/vn.png",
      kits: { home: solid(C.orange), away: solid(C.navy) },
    },
    lineup: lineupOf([800001500, 800001505, 800001507], ["GK", "LCM", "RCM"]),
    squad: [],
  };
  const appearance = buildMatchAppearance(20, home, away);
  assert.equal(appearance.matchId, 20);
  assert.deepEqual(appearance.kit.home.shirt, home.team.kits.home);
  assert.equal(appearance.kit.away.variant, "away", "orange on red: the visitors change");
  assert.deepEqual(appearance.kit.away.shirt, away.team.kits.away);
  assert.deepEqual(appearance.shirtNumbers.home, { 129: 1, 135: 3, 138: 8, 140: 19 });
  assert.deepEqual(appearance.shirtNumbers.away, { 800001500: 1, 800001505: 8, 800001507: 2 });

  const mixed = [{ id: 5, role: "LCM" }, { playerId: "6", position: "ST" }, null, { name: "no id" }, "x"];
  assert.deepEqual(readMatchLineup(mixed), [
    { id: 5, position: "LCM" },
    { id: 6, position: "ST" },
  ]);
  // A match whose team rows or lineups are gone still gets two kits and no numbers.
  const empty = buildMatchAppearance(1, { team: null, lineup: null }, { team: null, lineup: "broken" });
  assert.equal(kit.kitsClash(empty.kit.home.shirt, empty.kit.away.shirt), false);
  assert.deepEqual(empty.shirtNumbers, { home: {}, away: {} });
});

test("KT6: GET /teams/matches/:matchId/appearance", async () => {
  const sides = {
    home: {
      team: { teamName: "A", imgUrl: "/crests/red-card.svg", kits: null },
      lineup: [{ userPlayerId: 1, role: "GK" }],
      squad: [{ id: 1, position: "GK", number: 21 }],
    },
    away: {
      team: { teamName: "B", imgUrl: "/crests/red-star.svg", kits: null },
      lineup: [{ userPlayerId: 9, role: "ST" }],
      squad: [],
    },
  };
  const { service } = makeTeamService({ sides });
  const appearance = await service.getMatchAppearance("20");
  assert.equal(appearance.matchId, 20);
  assert.deepEqual(appearance.shirtNumbers, { home: { 1: 21 }, away: { 9: 9 } });
  assert.equal(kit.kitsClash(appearance.kit.home.shirt, appearance.kit.away.shirt), false);
  assert.notEqual(appearance.kit.away.variant, "home", "two red home kits: the visitors change");
  await assert.rejects(() => service.getMatchAppearance("21"), (error) => error.status === 404);
  for (const bad of ["abc", "0", "-4", "1.5"]) {
    await assert.rejects(() => service.getMatchAppearance(bad), (error) => error.status === 400, bad);
  }
});

// ─── PlayerService ───────────────────────────────────────────────────────────

const TEMPLATE = {
  id: 68,
  name: "Isagi Yoichi",
  identityKey: null,
  playStyle: "hole_player",
  season: "legend",
  positions: [{ position: "CAM", rating: 1 }],
  height: 175,
  finish: 93, heading: 77, jumping: 80, kickingPower: 88, lowPass: 88, loftedPass: 84, vision: 99,
  attackAwareness: 99, defenseAwareness: 70, tackle: 62, balance: 90, dribbling: 91,
  acceleration: 88, speed: 87, stamina: 92, gkKeeping: 24, gkReflex: 24, gkDiving: 24, gkReach: 24,
  preferredFoot: "right", weakFoot: 4, age: 18,
};
const owned = (id, position, shirtNumber) => ({
  id,
  userId: 42,
  playerId: 68 + id,
  exp: 0,
  level: 1,
  bonusAttack: 0, bonusDefense: 0, bonusAgility: 0, bonusPass: 0, bonusGoalkeeping: 0,
  positions: [{ position, rating: 1 }],
  shirtNumber,
});

function makePlayerService(userPlayers, { slots = [], failSave = false } = {}) {
  const calls = { saved: [], changed: [], lineupReads: 0 };
  const repository = {
    getUserPlayersByUserId: async () => userPlayers,
    getPlayersByIds: async (ids) => ids.map((id) => ({ ...TEMPLATE, id, name: `Player ${id}` })),
    getUserPlayerSkills: async () => [],
    getSavedLineupSlots: async () => {
      calls.lineupReads += 1;
      return slots;
    },
    saveShirtNumbers: async (userId, updates) => {
      if (failSave) throw new Error("ER_DUP_ENTRY");
      calls.saved.push({ userId, updates });
    },
    changeShirtNumbers: async (userId, plan) => {
      const { updates, result } = plan(userPlayers);
      calls.changed.push({ userId, updates });
      return result;
    },
    getPlayerNames: async (ids) => new Map(ids.map((id) => [id, `Player ${id}`])),
  };
  return { service: new PlayerService(repository), calls };
}

test("SN5: /players cards carry shirtNumber; stored numbers cost no extra query", async () => {
  const { service, calls } = makePlayerService([owned(1, "GK", 1), owned(2, "ST", 9), owned(3, "AM", 10)]);
  const cards = await service.getMyPlayers({ id: 42 });
  assert.deepEqual(
    cards.map((card) => [card.userPlayerId, card.shirtNumber]),
    [[1, 1], [2, 9], [3, 10]],
  );
  assert.equal(calls.lineupReads, 0);
  assert.deepEqual(calls.saved, []);
});

test("SN5: players without a number get one at the next read, the XI first", async () => {
  const players = [
    owned(1, "GK", 1),
    owned(2, "CM", null),
    owned(3, "CM", null),
    owned(4, "ST", 9),
    owned(5, "SS", null),
  ];
  const { service, calls } = makePlayerService(players, {
    slots: [
      { userPlayerId: 1, position: "GK" },
      { userPlayerId: 3, position: "CM" },
      { userPlayerId: 4, position: "ST" },
    ],
  });
  const cards = await service.getMyPlayers({ id: 42 });
  assert.deepEqual(cards.map((card) => card.shirtNumber), [1, 12, 8, 9, 13]);
  assert.deepEqual(calls.saved, [
    {
      userId: 42,
      updates: [
        { id: 2, number: 12 },
        { id: 3, number: 8 },
        { id: 5, number: 13 },
      ],
    },
  ]);
});

test("SN5: a number that cannot be stored never fails the squad list", async () => {
  const { service } = makePlayerService([owned(1, "GK", null), owned(2, "ST", null)], { failSave: true });
  const cards = await service.getMyPlayers({ id: 42 });
  assert.deepEqual(cards.map((card) => card.shirtNumber), [1, 9]);
});

test("SN6: PATCH /players/:id/shirt-number takes a free number or trades a taken one", async () => {
  const players = [owned(1, "GK", 1), owned(2, "ST", 9), owned(3, "CAM", 10), owned(4, "CB", null)];
  const { service, calls } = makePlayerService(players);

  assert.deepEqual(await service.changeShirtNumber({ id: 42 }, "2", 77), {
    userPlayerId: 2,
    shirtNumber: 77,
    swappedWith: null,
  });
  assert.deepEqual(calls.changed[0], { userId: 42, updates: [{ id: 2, number: 77 }] });

  // The stub does not store: player 2 still wears 9 here.
  assert.deepEqual(await service.changeShirtNumber({ id: 42 }, 2, "10"), {
    userPlayerId: 2,
    shirtNumber: 10,
    swappedWith: { userPlayerId: 3, name: "Player 71", shirtNumber: 9 },
  });
  assert.deepEqual(calls.changed[1].updates, [
    { id: 3, number: 9 },
    { id: 2, number: 10 },
  ]);

  // Already his number: nothing written, the answer still says what he wears.
  assert.deepEqual(await service.changeShirtNumber({ id: 42 }, 3, 10), {
    userPlayerId: 3,
    shirtNumber: 10,
    swappedWith: null,
  });
  assert.deepEqual(calls.changed[2].updates, []);
});

test("SN6: the server refuses a bad number, a bad id and another manager's player", async () => {
  const { service, calls } = makePlayerService([owned(1, "GK", 1), owned(2, "ST", 9)]);
  for (const bad of [0, 100, "1.5", "abc", null, undefined]) {
    await assert.rejects(
      () => service.changeShirtNumber({ id: 42 }, 2, bad),
      (error) => error.status === 400 && error.message === shirt.SHIRT_NUMBER_RULE_MESSAGE,
      String(bad),
    );
  }
  await assert.rejects(() => service.changeShirtNumber({ id: 42 }, "x", 7), (error) => error.status === 400);
  await assert.rejects(
    () => service.changeShirtNumber({ id: 42 }, 999, 7),
    (error) => error.status === 404 && error.message === shirt.SHIRT_NUMBER_NOT_OWNED_MESSAGE,
  );
  assert.equal(calls.changed.length, 0, "nothing is written when the change is refused");
});

test("SN4: a new club's XI wears the low numbers and the bench comes after it", async () => {
  const positions = [
    ...STARTER_LINEUP.slots.map((slot) => slot.accepts[0]),
    "GK", "CB", "CM", "ST", "CM", "CB", "RW",
  ];
  const squad = positions.map((position, index) => ({
    id: index + 1,
    name: `P${index}`,
    position,
    overall: 66,
    userPlayerId: 300 + index,
  }));
  // What the one-by-one numbering at creation left, and a player he owned before (number 9).
  const stored = squad.map((pick, index) => owned(pick.userPlayerId, pick.position, 20 + index));
  const { service, calls } = makePlayerService([owned(7, "ST", 9), ...stored]);
  await service.numberStarterSquad(42, squad);

  assert.equal(calls.saved.length, 1);
  assert.equal(calls.saved[0].userId, 42);
  const numbers = new Map(calls.saved[0].updates.map((update) => [update.id, update.number]));
  assert.equal(numbers.size, squad.length);
  assert.equal(numbers.has(7), false, "the player he already owned keeps his number");
  assert.ok(unique([...numbers.values()]));

  const lineupIds = assignStarterLineup(squad).map((slot) => slot.userPlayerId);
  assert.equal(lineupIds.length, 11);
  const eleven = lineupIds.map((id) => numbers.get(id)).sort((a, b) => a - b);
  // 9 belongs to the older player, so the XI takes 1–8, 10, 11 and the next one.
  assert.deepEqual(eleven, [1, 2, 3, 4, 5, 6, 7, 8, 10, 11, 12]);
  const bench = squad
    .filter((pick) => !lineupIds.includes(pick.userPlayerId))
    .map((pick) => numbers.get(pick.userPlayerId));
  assert.equal(bench.length, 7);
  assert.ok(bench.every((number) => number >= 13), `the bench: ${bench.join(",")}`);
});

// ─── Join subscriber ─────────────────────────────────────────────────────────

function makeSubscriber(rows, { failUpdates = [] } = {}) {
  const dataSource = { subscribers: [] };
  const subscriber = new ShirtNumberSubscriber(dataSource);
  const updates = [];
  const failing = [...failUpdates];
  const manager = {
    find: async (_entity, options) =>
      rows.filter((row) => row.userId === options.where.userId).map((row) => ({ ...row })),
    update: async (_entity, where, values) => {
      await new Promise((resolve) => setImmediate(resolve));
      if (failing.length && failing[0].number === values.shirtNumber) {
        const { code } = failing.shift();
        throw Object.assign(new Error(code), { code });
      }
      const row = rows.find((item) => item.id === where.id);
      if (rows.some((item) => item.userId === row.userId && item.shirtNumber === values.shirtNumber)) {
        throw Object.assign(new Error("Duplicate entry"), { code: "ER_DUP_ENTRY" });
      }
      row.shirtNumber = values.shirtNumber;
      updates.push({ id: where.id, number: values.shirtNumber });
    },
  };
  const join = (id, position, userId = 42) => {
    const entity = { id, userId, positions: [{ position, rating: 1 }], shirtNumber: null };
    rows.push(entity);
    return subscriber.afterInsert({ entity, manager }).then(() => entity);
  };
  return { subscriber, dataSource, updates, join, manager };
}

test("SN4: a player who joins gets the number of his position, else the next free one", async () => {
  const rows = [
    { id: 1, userId: 42, shirtNumber: 9 },
    { id: 2, userId: 7, shirtNumber: 10 },
  ];
  const { subscriber, dataSource, join } = makeSubscriber(rows);
  assert.deepEqual(dataSource.subscribers, [subscriber], "registered on the data source");
  assert.equal(subscriber.listenTo().name, "UserPlayerEntity");

  assert.equal((await join(10, "AM")).shirtNumber, 10, "another manager's 10 does not count");
  assert.equal((await join(11, "ST")).shirtNumber, 12, "9 is taken");
  assert.equal((await join(12, "GK")).shirtNumber, 1);
  assert.equal((await join(13, "SS")).shirtNumber, 13);
});

test("SN4: ten players who join at once get ten different numbers", async () => {
  const { join, updates } = makeSubscriber([]);
  const positions = ["ST", "ST", "ST", "CM", "CM", "GK", "GK", "SS", "CAM", "AM"];
  const joined = await Promise.all(positions.map((position, index) => join(20 + index, position)));
  assert.deepEqual(
    joined.map((entity) => entity.shirtNumber),
    [9, 12, 13, 8, 14, 1, 15, 16, 10, 17],
  );
  assert.equal(updates.length, 10);
});

test("SN4: a number that cannot be written never fails the join", async () => {
  // Taken a moment before by another request: the next candidate is tried.
  const raced = makeSubscriber([], { failUpdates: [{ number: 9, code: "ER_DUP_ENTRY" }] });
  assert.equal((await raced.join(1, "ST")).shirtNumber, 12);

  // Any other failure: the player joins without a number (the squad list numbers him later).
  const broken = makeSubscriber([], { failUpdates: [{ number: 9, code: "ER_LOCK_WAIT_TIMEOUT" }] });
  assert.equal((await broken.join(1, "ST")).shirtNumber, null);

  // A deadlock has rolled the insert back as well: it must reach the caller.
  const dead = makeSubscriber([], { failUpdates: [{ number: 9, code: "ER_LOCK_DEADLOCK" }] });
  await assert.rejects(() => dead.join(1, "ST"), (error) => error.code === "ER_LOCK_DEADLOCK");
  // …and the next join of the same owner is not blocked by it.
  assert.equal((await dead.join(2, "ST")).shirtNumber, 9);

  // A row without id (an insert through a query builder) or with a number is left alone.
  const { subscriber, manager, updates } = makeSubscriber([]);
  await subscriber.afterInsert({ entity: { userId: 42, positions: [] }, manager });
  await subscriber.afterInsert({ entity: { id: 5, userId: 42, shirtNumber: 30, positions: [] }, manager });
  await subscriber.afterInsert({ entity: undefined, manager });
  assert.deepEqual(updates, []);
});

// ─── The client copy ─────────────────────────────────────────────────────────

/**
 * The mobile copy reads its texts from the app's dictionaries (logic.md 29.2), so it is loaded with
 * its imports: the real dictionaries and the real `t`, in Vietnamese until setMobileLanguage("en").
 */
const { loadMobileModule, setMobileLanguage } = require("./helpers/mobile-module");

/** Letters that Vietnamese has and English does not. */
const VIETNAMESE_LETTER = /[ăâđêôơưàảãáạằẳẵắặầẩẫấậèẻẽéẹềểễếệìỉĩíịòỏõóọồổỗốộờởỡớợùủũúụừửữứựỳỷỹýỵ]/iu;

test("client copy (apps/mobile/src/lib/kit.ts) has the server's colours, rules and messages", () => {
  const mobile = loadMobileModule("lib/kit.ts");
  const palette = mobile.KIT_PALETTE.map((item) => item.hex);
  assert.deepEqual(palette, Object.values(C));
  assert.ok(mobile.KIT_PALETTE.every((item) => item.name.length > 1));
  assert.ok(unique(mobile.KIT_PALETTE.map((item) => item.name)));
  assert.deepEqual(mobile.KIT_PATTERNS.map((item) => item.value), [...kit.KIT_PATTERNS]);
  assert.deepEqual({ ...mobile.KIT_BALANCE }, { ...kit.KIT_BALANCE });
  assert.deepEqual([...mobile.GOALKEEPER_COLOURS], [...kit.GOALKEEPER_COLOURS]);
  // The message is read when it is asked for, so it follows the language: a function, no longer a constant.
  assert.equal(mobile.kitClashMessage(), kit.KIT_CLASH_MESSAGE);

  for (const first of palette) {
    assert.equal(mobile.pickNumberColour(first), kit.pickNumberColour(first), first);
    for (const second of palette) {
      assert.equal(mobile.colourDistance(first, second), kit.colourDistance(first, second));
      assert.equal(mobile.coloursClash(first, second), kit.coloursClash(first, second), `${first} ${second}`);
      assert.equal(mobile.colourContrast(first, second), kit.colourContrast(first, second));
      assert.equal(
        mobile.numberReadsOn(first, second),
        kit.colourContrast(first, second) >= kit.KIT_BALANCE.numberContrast,
      );
    }
  }

  // Every shirt the editor can build, against a few opposite shirts: the same verdict and the same words.
  const others = [solid(C.white), solid(C.ink), { pattern: "stripes", primary: C.red, secondary: C.white, number: C.ink }];
  let refused = 0;
  let accepted = 0;
  for (const pattern of kit.KIT_PATTERNS) {
    for (const primary of palette) {
      for (const secondary of [C.white, C.ink, C.red, primary]) {
        for (const number of [C.white, C.ink, C.gold]) {
          const home = { pattern, primary, secondary, number };
          for (const away of others) {
            const server = kit.validateTeamKits({ home, away });
            const client = mobile.checkTeamKits({ home, away });
            assert.equal(client, server.ok ? null : server.message, JSON.stringify({ home, away }));
            assert.equal(mobile.kitsClash(home, away), kit.kitsClash(home, away));
            if (server.ok) accepted += 1;
            else refused += 1;
          }
        }
      }
    }
  }
  assert.ok(accepted > 300 && refused > 300, `accepted ${accepted}, refused ${refused}`);

  for (const crest of STARTER_CRESTS) {
    const kits = kit.getDefaultTeamKits({ imgUrl: crestImageUrl(crest) });
    assert.deepEqual(
      mobile.getGoalkeeperKit([kits.home, kits.away]),
      kit.getGoalkeeperKit([kits.home, kits.away]),
      crest,
    );
    assert.equal(mobile.sameKit(kits.home, { ...kits.home }), true);
    assert.equal(mobile.sameKit(kits.home, kits.away), false);
  }
  assert.equal(mobile.kitColourName("#d92d3a"), "Đỏ");
  assert.equal(mobile.kitColourName("#123456"), "#123456");
  assert.equal(mobile.kitPatternLabel("sash"), "Dải chéo");
  assert.deepEqual([7, 0, 100, null, undefined].map(mobile.shirtNumberLabel), ["7", "–", "–", "–", "–"]);

  // logic.md 29.2: in English the same exports give English texts, and the rules give the same verdicts.
  const vietnamese = {
    colours: mobile.KIT_PALETTE.map((item) => item.name),
    patterns: mobile.KIT_PATTERNS.map((item) => item.label),
    labels: [mobile.KIT_LABELS.home, mobile.KIT_LABELS.away],
    clash: mobile.kitClashMessage(),
  };
  const isEnglish = (text) => typeof text === "string" && text.length > 1 && !VIETNAMESE_LETTER.test(text);
  setMobileLanguage("en");
  try {
    const english = {
      colours: mobile.KIT_PALETTE.map((item) => item.name),
      patterns: mobile.KIT_PATTERNS.map((item) => item.label),
      labels: [mobile.KIT_LABELS.home, mobile.KIT_LABELS.away],
      clash: mobile.kitClashMessage(),
    };
    for (const group of ["colours", "patterns", "labels"]) {
      assert.equal(english[group].length, vietnamese[group].length, group);
      assert.ok(unique(english[group]), group);
      english[group].forEach((text, index) => {
        assert.ok(isEnglish(text), `${group}: "${text}"`);
        assert.notEqual(text, vietnamese[group][index], group);
      });
    }
    assert.ok(isEnglish(english.clash), english.clash);
    assert.notEqual(english.clash, vietnamese.clash);
    assert.match(english.clash, /away kit/i);
    assert.equal(mobile.kitColourName("#d92d3a"), "Red");
    assert.equal(mobile.kitColourName("#123456"), "#123456");
    assert.equal(mobile.kitPatternLabel("sash"), "Sash");
    assert.deepEqual([7, 0, 100, null, undefined].map(mobile.shirtNumberLabel), ["7", "–", "–", "–", "–"]);

    // The colour maths knows no language.
    for (const first of palette) {
      assert.equal(mobile.pickNumberColour(first), kit.pickNumberColour(first), first);
      for (const second of palette) {
        assert.equal(mobile.colourDistance(first, second), kit.colourDistance(first, second));
        assert.equal(mobile.colourContrast(first, second), kit.colourContrast(first, second));
        assert.equal(
          mobile.numberReadsOn(first, second),
          kit.colourContrast(first, second) >= kit.KIT_BALANCE.numberContrast,
        );
      }
    }

    // The same shirts as above: refused and accepted as the server does, and what is wrong is said in English.
    const messages = new Set();
    let englishRefused = 0;
    let englishAccepted = 0;
    for (const pattern of kit.KIT_PATTERNS) {
      for (const primary of palette) {
        for (const secondary of [C.white, C.ink, C.red, primary]) {
          for (const number of [C.white, C.ink, C.gold]) {
            const home = { pattern, primary, secondary, number };
            for (const away of others) {
              const server = kit.validateTeamKits({ home, away });
              const client = mobile.checkTeamKits({ home, away });
              assert.equal(client === null, server.ok, JSON.stringify({ home, away }));
              assert.equal(mobile.kitsClash(home, away), kit.kitsClash(home, away));
              if (client === null) {
                englishAccepted += 1;
              } else {
                englishRefused += 1;
                messages.add(client);
                assert.notEqual(client, server.message);
              }
            }
          }
        }
      }
    }
    assert.deepEqual([englishAccepted, englishRefused], [accepted, refused]);
    assert.ok(messages.has(english.clash));
    assert.ok(messages.size >= 3, [...messages].join(" | "));
    for (const message of messages) assert.ok(isEnglish(message), message);

    for (const crest of STARTER_CRESTS) {
      const kits = kit.getDefaultTeamKits({ imgUrl: crestImageUrl(crest) });
      assert.deepEqual(
        mobile.getGoalkeeperKit([kits.home, kits.away]),
        kit.getGoalkeeperKit([kits.home, kits.away]),
        crest,
      );
      assert.equal(mobile.sameKit(kits.home, { ...kits.home }), true);
      assert.equal(mobile.sameKit(kits.home, kits.away), false);
    }
  } finally {
    // Everything else reads the copy in Vietnamese.
    setMobileLanguage("vi");
  }
  assert.equal(mobile.kitClashMessage(), kit.KIT_CLASH_MESSAGE);
});
