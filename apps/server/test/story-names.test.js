/**
 * logic.md 29.1 (EN1–EN12): every character, team and opponent star of the
 * story has one English name, used in both languages; the tour writes its
 * cities and generated names without diacritics; a rename loses no data.
 *
 * Reads the real story/story.md, story/story.sample.md, story/names.md and
 * story/art/manifest.json. No database.
 * Run: node --test test/story-names.test.js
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

const test = require("node:test");
const assert = require("node:assert/strict");

const src = (file) => require(path.join(root, "src", file));
const { parseStory } = src("modules/campain/story.parser.ts");
const { buildStoryArt, resolveCharacter, resolveScene } = src("modules/campain/story.art.ts");
const { normalizeTeamName } = src("modules/team/team-name.util.ts");
const { TOUR_COUNTRIES, getTourTeamSpecs } = src("modules/campain/tour.config.ts");
const { generatePlayerNames } = src("modules/campain/generated-team.util.ts");
const { CampainRepository } = src("modules/campain/campain.respository.ts");

const storyDir = path.resolve(root, "../../story");
const read = (file) => fs.readFileSync(path.join(storyDir, file), "utf8");
const story = parseStory(read("story.md"));
const sample = parseStory(read("story.sample.md"));
const art = buildStoryArt(JSON.parse(read("art/manifest.json")), []);
const namesTable = read("names.md");

const stages = story.chapters.flatMap((chapter) => chapter.stages);
const stepsOf = (stage) => [...stage.introSteps, ...stage.winSteps, ...stage.loseSteps];
const speakers = [
  ...new Set(stages.flatMap((stage) => stepsOf(stage).filter((step) => step.kind === "line").map((step) => step.speaker))),
];

/** Printable ASCII only: no Vietnamese (or any other) diacritic. */
const PLAIN = /^[\x20-\x7E]+$/;

/** EN4: the Vietnamese text keeps a Vietnamese honorific in front of the English name. */
const HONORIFICS = ["Thầy", "Ông", "Bà", "Chị", "Anh", "Chú", "Cô", "Bác sĩ", "Trợ lý"];
/** EN4: speakers without a name of their own are common nouns and stay Vietnamese. */
const GENERIC_SPEAKERS = ["Mẹ", "Bố", "Phóng viên", "Người lạ"];
/** Reward players of the players table: never the name of a story character or star. */
const SPECIAL_PLAYERS = ["Loki", "Isagi Yoichi", "Oren Kastell", "Dario Brask", "Tiago Marlen", "Caio Venturim"];

function properName(label) {
  const honorific = HONORIFICS.find((item) => label.startsWith(`${item} `));
  return honorific ? label.slice(honorific.length + 1) : label;
}

/**
 * The speakers of story.md when the names were changed: label before, label
 * now, portrait (manifest character id, null = no portrait).
 */
const SPEAKERS = [
  ["{hlv}", "{hlv}", "hlv"],
  ["Thu Hà", "Hannah", "thu-ha"],
  ["Lực", "Luke", "luc"],
  ["Khánh", "Kenny", "khanh"],
  ["Thầy Sĩ", "Thầy Silas", "thay-si"],
  ["Ông Đạt", "Ông Dalton", "ong-dat"],
  ["Tiago", "Tiago", "tiago"],
  ["Sơn", "Sonny", "son"],
  ["Dario", "Dario", "dario"],
  ["Thầy Cường", "Thầy Conrad", "thay-cuong"],
  ["Chị Ngân", "Chị Nora", "chi-ngan"],
  ["Oren", "Oren", "oren"],
  ["Lã Tuấn", "Tristan Lang", "la-tuan"],
  ["Caio", "Caio", "caio"],
  ["Khiêm", "Kieran", "khiem"],
  ["Mẹ", "Mẹ", "me"],
  ["Isagi", "Isagi", null],
  ["Bố", "Bố", "bo"],
  ["Ông Bính", "Ông Bennett", "ong-binh"],
  ["Phóng viên", "Phóng viên", null],
  ["Chú Pản", "Chú Pat", "chu-pan"],
  ["Quý", "Quinn", "quy"],
  ["Bác sĩ Tâm", "Bác sĩ Hart", null],
  ["Kha Vĩnh Phúc", "Fraser Kerr", null],
  ["Mộc Gia Hưng", "Hudson Moss", null],
  ["Chị Hoa", "Chị Flora", "chi-hoa"],
  ["Chú Thìn", "Chú Tony", "chu-thin"],
  ["Mạc Đăng Quang", "Quentin Mace", null],
  ["Người lạ", "Người lạ", null],
  ["Mizuhara Sota", "Mizuhara Sota", null],
];

test("EN10: story.md still parses into 5 chapters × 10 stages with the keys it had before the rename", () => {
  assert.deepEqual(story.issues.filter((issue) => issue.level === "error"), []);
  assert.deepEqual(
    story.chapters.map((chapter) => chapter.key),
    ["chuong-1", "chuong-2", "chuong-3", "chuong-4", "chuong-5"],
  );
  const expected = [];
  for (let chapter = 1; chapter <= 5; chapter += 1) {
    for (let stage = 1; stage <= 10; stage += 1) {
      expected.push(`chuong-${chapter}/c${chapter}-m${String(stage).padStart(2, "0")}`);
    }
  }
  assert.deepEqual(stages.map((stage) => stage.key), expected);
  for (const chapter of story.chapters) assert.equal(chapter.stages.length, 10, chapter.key);
});

test("EN11: every speaker keeps the portrait it had, under the old label and under the new one", () => {
  const expected = new Map(SPEAKERS.map(([, now, id]) => [now, id]));
  for (const [before, now, id] of SPEAKERS) {
    assert.equal(resolveCharacter(art, now), id, `${now} → ${id}`);
    // The old name stays an alias, so text written before the rename still finds the face.
    assert.equal(resolveCharacter(art, before), id, `${before} (old name) → ${id}`);
  }
  const renamedAway = new Set(SPEAKERS.filter(([before, now]) => before !== now).map(([before]) => before));
  for (const speaker of speakers) {
    assert.ok(!renamedAway.has(speaker), `story.md still uses the old speaker label "${speaker}"`);
    if (expected.has(speaker)) assert.equal(resolveCharacter(art, speaker), expected.get(speaker), speaker);
  }
});

test("EN3/EN4: a speaker label is an English name, with at most a Vietnamese honorific in front", () => {
  for (const speaker of speakers) {
    if (GENERIC_SPEAKERS.includes(speaker)) continue;
    assert.match(properName(speaker), PLAIN, `speaker "${speaker}" still has a Vietnamese proper noun`);
  }
});

test("EN5: every ten_doi is an English club name that passes the team-name rules", () => {
  const generated = [...stages, ...sample.chapters.flatMap((chapter) => chapter.stages)]
    .map((stage) => stage.opponent)
    .filter((opponent) => opponent.kind === "generated");
  assert.ok(generated.length > 0);
  for (const opponent of generated) {
    assert.ok(opponent.name, "a generated opponent has a ten_doi");
    assert.equal(normalizeTeamName(opponent.name), opponent.name, opponent.name);
    assert.match(opponent.name, PLAIN, `ten_doi "${opponent.name}" still has a Vietnamese letter`);
  }
});

test("EN7: every star of a sao block has an English name, none of them a reward player's", () => {
  const stars = [...stages, ...sample.chapters.flatMap((chapter) => chapter.stages)].flatMap(
    (stage) => stage.opponent.customStars,
  );
  assert.ok(stars.length > 0);
  for (const star of stars) {
    assert.match(star.name, PLAIN, `ten "${star.name}" still has a Vietnamese letter`);
    assert.ok(!SPECIAL_PLAYERS.includes(star.name), star.name);
  }
});

test("EN2: story/names.md lists every team, star and pictured character of the story", () => {
  for (const stage of stages) {
    if (stage.opponent.kind === "generated") {
      assert.ok(namesTable.includes(stage.opponent.name), `names.md misses the team ${stage.opponent.name}`);
    }
    for (const star of stage.opponent.customStars) {
      assert.ok(namesTable.includes(star.name), `names.md misses the star ${star.name}`);
    }
  }
  for (const [, now, id] of SPEAKERS) {
    if (id) assert.ok(namesTable.includes(properName(now)), `names.md misses the character ${now}`);
  }
});

test("EN6/EN11: a scene card finds the same background under the old place name and the new one", () => {
  const pairs = [
    ["Sân vận động Đá Bạc – thứ Bảy, lúc khởi động", "Sân vận động Silver Rock – thứ Bảy, lúc khởi động", "san-da-bac"],
    ["Sân Đá Bạc – ngày tuyển quân mở", "Sân Silver Rock – ngày tuyển quân mở", "san-da-bac"],
    ["Sân Đá Bạc – đêm", "Sân Silver Rock – đêm", "san-dem"],
    ["Sân Đá Bạc – chiều trận nội bộ", "Sân Silver Rock – chiều trận nội bộ", "san-noi-bo"],
    ["Thị trấn Đá Bạc – chiều, xe khách dừng ở ngã ba", "Thị trấn Silver Rock – chiều, xe khách dừng ở ngã ba", "thi-tran"],
    ["Đèo Mây Trắng – xe khách chiều thứ Bảy", "Đèo White Cloud – xe khách chiều thứ Bảy", "deo-nui"],
    ["Bãi đất cạnh suối, bản Mường Lạn", "Bãi đất cạnh suối, bản Moorland", "ban-lang"],
    ["Sân Cảng Hải Đông – vòng 4, gió biển thổi ngang", "Sân Eastport Dockers – vòng 4, gió biển thổi ngang", "san-hai-dong"],
    ["Sân Đông Sơn – khán đài mới xây", "Sân Eastmont – khán đài mới xây", "san-dong-son"],
    ["Cúp Quốc gia, vòng 1/8 – sân Đông Sơn", "Cúp Quốc gia, vòng 1/8 – sân Eastmont", "san-dong-son"],
  ];
  for (const [before, now, id] of pairs) {
    assert.equal(resolveScene(art, before), id, before);
    assert.equal(resolveScene(art, now), id, now);
  }
});

test("EN8: tour cities and generated names are written without diacritics; the lists keep their size", () => {
  const sizes = {
    cities: [8, 7, 8, 8, 8, 8, 9, 10],
    givenNames: [14, 12, 12, 11, 11, 11, 11, 12],
    familyNames: [11, 7, 10, 10, 9, 9, 9, 9],
  };
  // Same sizes and order as before: a pick is an index, so every generated player keeps his slot.
  for (const [list, expected] of Object.entries(sizes)) {
    assert.deepEqual(TOUR_COUNTRIES.map((country) => country[list].length), expected, list);
  }
  for (const country of TOUR_COUNTRIES) {
    for (const value of [...country.cities, ...country.givenNames, ...country.familyNames, country.englishName]) {
      assert.match(value, /^[A-Za-z][A-Za-z' -]*$/, `${country.slug}: ${value}`);
    }
  }
  assert.deepEqual(TOUR_COUNTRIES[0].cities.slice(0, 3), ["Hanoi", "Haiphong", "Da Nang"]);
  assert.deepEqual(TOUR_COUNTRIES[0].familyNames.slice(0, 3), ["Nguyen", "Tran", "Le"]);
  assert.ok(TOUR_COUNTRIES.find((country) => country.slug === "germany").cities.includes("Cologne"));

  const specs = TOUR_COUNTRIES.flatMap((country) => getTourTeamSpecs(country.slug));
  assert.equal(specs.length, 59);
  assert.equal(new Set(specs.map((spec) => spec.name)).size, 59);
  for (const spec of specs) {
    assert.equal(normalizeTeamName(spec.name), spec.name, spec.name);
    assert.match(spec.name, PLAIN, spec.name);
  }
  // The boss is "<country in English> All-Stars"; the Vietnamese label is still there for the UI.
  assert.deepEqual(
    TOUR_COUNTRIES.map((country) => getTourTeamSpecs(country.slug).at(-1).name),
    [
      "Vietnam All-Stars", "Thailand All-Stars", "Japan All-Stars", "South Korea All-Stars",
      "Netherlands All-Stars", "Portugal All-Stars", "Germany All-Stars", "Brazil All-Stars",
    ],
  );
  assert.equal(TOUR_COUNTRIES[0].label, "Việt Nam");
  assert.deepEqual(
    getTourTeamSpecs("vietnam").map((spec) => spec.name),
    ["Hanoi Thunder", "Haiphong Stallions", "Da Nang Sea Tigers", "Hue Eagles", "Vietnam All-Stars"],
  );

  for (const country of TOUR_COUNTRIES) {
    const names = generatePlayerNames(getTourTeamSpecs(country.slug)[0].seed, country.slug, 18);
    assert.equal(new Set(names).size, 18);
    for (const name of names) assert.match(name, PLAIN, `${country.slug}: ${name}`);
    if (country.familyFirst) {
      for (const name of names) {
        assert.ok(country.familyNames.some((family) => name.startsWith(`${family} `)), `${country.slug}: ${name}`);
      }
    }
  }
});

// --- EN10: a stored generated team takes its new name ------------------------------

function createRepository(existing) {
  const calls = [];
  const generatedTeams = {
    findOne: async () => existing,
    update: async (criteria, values) => calls.push({ table: "generated_teams", criteria, values }),
  };
  const teams = {
    update: async (criteria, values) => calls.push({ table: "teams", criteria, values }),
  };
  return { repository: new CampainRepository({}, {}, teams, generatedTeams, {}), calls };
}

const TOUR_SPEC = getTourTeamSpecs("vietnam")[0];
const STORED_SPEC = { strength: TOUR_SPEC.strength, countrySlug: "vietnam", formation: null, stars: [] };
const storedTeam = () => ({
  id: 3,
  key: TOUR_SPEC.key,
  teamId: 41,
  kind: "tour",
  countryId: 1,
  strength: TOUR_SPEC.strength,
  seed: TOUR_SPEC.seed,
  spec: { ...STORED_SPEC },
});
const ensureInput = (overrides = {}) => ({
  key: TOUR_SPEC.key,
  kind: "tour",
  name: TOUR_SPEC.name,
  countryId: 1,
  imgUrl: null,
  seed: TOUR_SPEC.seed,
  spec: { ...STORED_SPEC },
  ...overrides,
});

test("EN10: a rename alone (same spec) writes the new name to the stored team and nothing else", async () => {
  const { repository, calls } = createRepository(storedTeam());
  const team = await repository.ensureGeneratedTeam(ensureInput());
  assert.equal(team.teamId, 41);
  assert.equal(calls.length, 1);
  const [call] = calls;
  assert.equal(call.table, "teams");
  assert.deepEqual(call.values, { teamName: "Hanoi Thunder" });
  // One UPDATE … WHERE id = 41 AND team_name <> 'Hanoi Thunder': no row changes when the name is already right.
  assert.equal(call.criteria.id, 41);
  assert.equal(call.criteria.teamName.type, "not");
  assert.equal(call.criteria.teamName.value, "Hanoi Thunder");
});

test("EN10: a changed spec still rewrites the team row once, name included", async () => {
  const { repository, calls } = createRepository(storedTeam());
  const spec = { ...STORED_SPEC, strength: TOUR_SPEC.strength + 1 };
  await repository.ensureGeneratedTeam(ensureInput({ spec }));
  assert.deepEqual(calls.map((call) => call.table), ["generated_teams", "teams"]);
  assert.equal(calls[1].criteria, 41);
  assert.equal(calls[1].values.teamName, "Hanoi Thunder");
});
