/**
 * logic.md 1.7 (friendly tour by country) and 1.8 (story).
 *
 * Pure parts and the completion flow with a fake repository: no database.
 * Run: node --test test/game-modes.test.js
 */
const path = require("node:path");
const fs = require("node:fs");
const os = require("node:os");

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
const {
  TOUR_BALANCE,
  TOUR_COUNTRIES,
  getTourCountryBonus,
  getTourCountryCard,
  getTourTeamSpecs,
} = src("modules/campain/tour.config.ts");
const {
  generateTeamRoster,
  buildGeneratedTeamTemplate,
  isGeneratedPlayerId,
} = src("modules/campain/generated-team.util.ts");
const { parseStory } = src("modules/campain/story.parser.ts");
const { evaluateObjective, describeObjective } = src("modules/campain/story.objective.ts");
const { loadStoryCatalogue, resetStoryCatalogueCache } = src("modules/campain/story.catalogue.ts");
const { getStageStatus } = src("modules/campain/game-modes.service.ts");
const { MatchService } = src("modules/match/match.service.ts");
const { MatchRepository } = src("modules/match/match.repository.ts");
const { EMatchEvent, EMatchStatus } = src("modules/match/enums");

// --- tour (1.7) ----------------------------------------------------------------

test("T1: 8 countries in order, 5–10 teams each, 59 in all", () => {
  assert.deepEqual(
    TOUR_COUNTRIES.map((country) => country.slug),
    ["vietnam", "thailand", "japan", "south-korea", "netherlands", "portugal", "germany", "brazil"],
  );
  let total = 0;
  for (const country of TOUR_COUNTRIES) {
    const specs = getTourTeamSpecs(country.slug);
    assert.ok(specs.length >= 5 && specs.length <= 10, `${country.slug}: ${specs.length} teams`);
    assert.equal(specs.length, country.teamCount);
    total += specs.length;
  }
  assert.equal(total, 59);
  assert.deepEqual(getTourTeamSpecs("atlantis"), []);
});

test("T4: strength rises inside a country and from one country to the next; the boss is last", () => {
  let previousFirst = 0;
  for (const country of TOUR_COUNTRIES) {
    const specs = getTourTeamSpecs(country.slug);
    for (let index = 1; index < specs.length; index += 1) {
      assert.ok(
        specs[index].strength >= specs[index - 1].strength,
        `${country.slug} team ${index + 1} weaker than team ${index}`,
      );
    }
    const boss = specs[specs.length - 1];
    assert.equal(boss.isBoss, true);
    assert.equal(specs.filter((spec) => spec.isBoss).length, 1);
    assert.ok(boss.strength > specs[specs.length - 2].strength);
    assert.ok(boss.strength <= TOUR_BALANCE.maxStrength);
    assert.ok(specs[0].strength > previousFirst, `${country.slug} starts weaker than the country before`);
    previousFirst = specs[0].strength;
    // logic.md 8.0 SP1: no generated player has a skill, the boss is only stronger.
    assert.ok(specs.every((spec) => !("skillRate" in spec)), "no skill rate on tour teams");
  }
  assert.equal(getTourTeamSpecs("vietnam")[0].strength, 56);
});

test("T5: the teams are the same on every call (fixed seeds, names, keys)", () => {
  const first = getTourTeamSpecs("japan");
  const again = getTourTeamSpecs("japan");
  assert.deepEqual(again, first);
  assert.equal(new Set(first.map((spec) => spec.name)).size, first.length, "distinct team names");
  assert.equal(new Set(first.map((spec) => spec.seed)).size, first.length, "distinct seeds");
  assert.deepEqual(
    first.map((spec) => spec.key),
    first.map((_, index) => `tour:japan:${index + 1}`),
  );
  const allSeeds = TOUR_COUNTRIES.flatMap((country) => getTourTeamSpecs(country.slug).map((spec) => spec.seed));
  assert.equal(new Set(allSeeds).size, allSeeds.length, "no seed shared between countries");
});

test("T5: a generated roster is deterministic, in the reserved id range and around its strength", () => {
  const spec = getTourTeamSpecs("germany")[3];
  const input = {
    generatedTeamId: 12,
    teamId: 900,
    seed: spec.seed,
    spec: { strength: spec.strength, countrySlug: "germany", formation: null, stars: [] },
  };
  const template = buildGeneratedTeamTemplate({ seed: spec.seed, spec: input.spec });
  const roster = generateTeamRoster({ ...input, formation: template.formation });
  const again = generateTeamRoster({ ...input, formation: template.formation });
  assert.equal(roster.length, 11);
  assert.deepEqual(again, roster);
  assert.equal(new Set(roster.map((player) => player.name)).size, 11, "distinct player names");
  assert.ok(roster.every((player) => isGeneratedPlayerId(player.userPlayerId)));
  assert.equal(new Set(roster.map((player) => player.userPlayerId)).size, 11);
  assert.ok(roster.every((player) => player.teamId === 900));
  const values = roster.flatMap((player) => Object.values(player.stats).filter((value) => typeof value === "number"));
  const average = values.reduce((sum, value) => sum + value, 0) / values.length;
  assert.ok(Math.abs(average - spec.strength) < 12, `average ${average.toFixed(1)} vs strength ${spec.strength}`);

  const other = generateTeamRoster({ ...input, seed: spec.seed + 1, formation: template.formation });
  assert.notDeepEqual(
    other.map((player) => player.name),
    roster.map((player) => player.name),
  );
});

test("T6: rewards rise with the team and the country; boss ×2; country bonus and card", () => {
  for (const [countryIndex, country] of TOUR_COUNTRIES.entries()) {
    const specs = getTourTeamSpecs(country.slug);
    for (let index = 1; index < specs.length; index += 1) {
      assert.ok(specs[index].reward > specs[index - 1].reward);
    }
    assert.ok(specs.every((spec) => spec.reward % 100_000 === 0), "rounded to 100 000");
    const boss = specs[specs.length - 1];
    assert.ok(boss.reward >= specs[specs.length - 2].reward * 1.7);
    assert.equal(getTourCountryBonus(countryIndex), Math.round((2 + 1.5 * countryIndex) * 1_000_000));
  }
  assert.equal(getTourTeamSpecs("vietnam")[0].reward, 800_000);
  assert.deepEqual(
    TOUR_COUNTRIES.map((_, index) => getTourCountryCard(index)),
    [
      "training_card_s",
      "training_card_s",
      "training_card_s",
      "training_card_m",
      "training_card_m",
      "training_card_m",
      "training_card_l",
      "training_card_l",
    ],
  );
});

test("T2/T3, S6: stage status follows the campaign level and the last match", () => {
  const finished = { match: { status: EMatchStatus.FINISHED } };
  const playing = { match: { status: EMatchStatus.IN_PROGRESS } };
  // No campaign yet: the first stage is open, the others locked.
  assert.equal(getStageStatus(null, 0, null), "open");
  assert.equal(getStageStatus(null, 1, null), "locked");
  const campain = { level: 3 };
  assert.equal(getStageStatus(campain, 0, finished), "cleared");
  assert.equal(getStageStatus(campain, 1, finished), "cleared");
  assert.equal(getStageStatus(campain, 2, null), "open");
  assert.equal(getStageStatus(campain, 2, playing), "open");
  assert.equal(getStageStatus(campain, 2, finished), "retry", "played, not cleared: play again");
  assert.equal(getStageStatus(campain, 3, null), "locked");
  // A cleared stage stays cleared when its replay is lost.
  assert.equal(getStageStatus(campain, 0, { match: { status: EMatchStatus.FINISHED, homeScore: 0, awayScore: 3 } }), "cleared");
});

// --- story parser (1.8) --------------------------------------------------------------

const GOOD_STORY = `
<!-- Một ghi chú.
   Nhiều dòng. -->
# Chương 1: Khởi đầu

## Màn 1: Trận ra mắt

\`\`\`man
doi_thu: tu_sinh
ten_doi: Hổ Biển
quoc_gia: vietnam
suc_manh: 58
so_do: 4-4-2
ket_qua: thang
cach_biet: 2
thuong: 1.5tr
the: training_card_m
\`\`\`

### Mở đầu
Đêm đầu tiên.

Đoạn hai.

### Thắng
Tuyệt vời.

### Thua
Đá lại.

## Màn 2: Gặp lại

\`\`\`man
doi_thu: tour thailand 3
ket_qua: khong_thua
giu_sach_luoi: co
nguoi_ghi_ban: Loki
\`\`\`

# Chương 2: Đi xa

## Màn 1: Lội ngược dòng

\`\`\`man
opponent: generated
strength: 70
country: brazil
stars: Loki, Isagi Yoichi
comeback: yes
min_goals: 3
\`\`\`
`;

test("S1–S4: a good story.md gives chapters, stages, opponents, objectives and texts", () => {
  const { chapters, issues } = parseStory(GOOD_STORY);
  assert.deepEqual(issues.filter((issue) => issue.level === "error"), []);
  assert.equal(chapters.length, 2);
  const [first, second] = chapters;
  assert.equal(first.title, "Khởi đầu");
  assert.equal(first.stages.length, 2);

  const opening = first.stages[0];
  assert.equal(opening.title, "Trận ra mắt");
  assert.equal(opening.index, 0);
  assert.deepEqual(opening.opponent, {
    kind: "generated",
    name: "Hổ Biển",
    countrySlug: "vietnam",
    strength: 58,
    formation: "4-4-2",
    stars: [],
    customStars: [],
    namedPlayers: [],
  });
  assert.equal(opening.objective.result, "win");
  assert.equal(opening.objective.goalDiff, 2);
  assert.equal(opening.reward, 1_500_000);
  assert.equal(opening.card, "training_card_m");
  assert.match(opening.intro, /Đêm đầu tiên\.\n\nĐoạn hai\./);
  assert.equal(opening.winText, "Tuyệt vời.");
  assert.equal(opening.loseText, "Đá lại.");
  assert.ok(opening.line > 3, "line numbers survive the multi-line comment");

  const rematch = first.stages[1];
  assert.deepEqual(rematch.opponent, { kind: "tour", countrySlug: "thailand", teamIndex: 2, customStars: [] });
  assert.equal(rematch.objective.result, "not_lose");
  assert.equal(rematch.objective.cleanSheet, true);
  assert.equal(rematch.objective.scorer, "Loki");
  assert.notEqual(rematch.key, opening.key);

  const comeback = second.stages[0];
  assert.equal(comeback.opponent.kind, "generated");
  assert.equal(comeback.opponent.strength, 70);
  assert.equal(comeback.opponent.countrySlug, "brazil");
  assert.deepEqual(comeback.opponent.stars, ["Loki", "Isagi Yoichi"]);
  assert.equal(comeback.objective.comeback, true);
  assert.equal(comeback.objective.minGoals, 3);
  assert.notEqual(comeback.key, opening.key, "stage keys differ between chapters");
});

test("S2: bad stages are skipped and reported with their line", () => {
  const BAD = `
# Chương 1: Lỗi

## Màn 1: Không có khối

Chỉ có chữ.

## Màn 2: Sai đủ thứ

\`\`\`man
doi_thu: tour atlantis 2
ket_qua: thua_dam
cach_biet: 99
thuong: nhieu
the: the_than_ky
\`\`\`

## Màn 3: Đội du đấu không tồn tại

\`\`\`man
doi_thu: tour vietnam 9
\`\`\`

## Màn 4: Tự sinh sai

\`\`\`man
doi_thu: tu_sinh
suc_manh: 150
quoc_gia: wakanda
so_do: 1-1-8
\`\`\`

## Màn 5: Ổn

\`\`\`man
doi_thu: tu_sinh
\`\`\`

# Chương 2: Rỗng

## Màn 1: Cũng lỗi

\`\`\`man
ket_qua: thang
ghi_ban_toi_thieu: 0
\`\`\`
`;
  const { chapters, issues } = parseStory(BAD);
  const errors = issues.filter((issue) => issue.level === "error");
  assert.ok(errors.length >= 8, `expected many errors, got ${errors.length}: ${JSON.stringify(errors)}`);
  assert.ok(errors.every((issue) => issue.line > 0 && issue.message));
  const lineOf = (text) => BAD.split("\n").findIndex((line) => line.includes(text)) + 1;
  assert.ok(errors.some((issue) => issue.line === lineOf("ket_qua: thua_dam")));
  assert.ok(errors.some((issue) => issue.line === lineOf("suc_manh: 150")));
  // Only "Màn 5" survives, with the defaults; chapter 2 has nothing valid.
  assert.equal(chapters.length, 1);
  assert.deepEqual(chapters[0].stages.map((stage) => stage.title), ["Ổn"]);
  assert.equal(chapters[0].stages[0].opponent.strength, 60);
  assert.equal(chapters[0].stages[0].objective.result, "win");
  assert.ok(issues.some((issue) => issue.level === "warning" && /Rỗng|chương/i.test(`${issue.chapter} ${issue.message}`)));
});

test("S2: an empty file has no chapters and no errors; duplicate keys are reported", () => {
  assert.deepEqual(parseStory(""), { chapters: [], issues: [] });
  const DUPLICATE = `
# Chương 1: A
## Màn 1: X
\`\`\`man
ma: cung-ma
\`\`\`
## Màn 2: Y
\`\`\`man
ma: cung-ma
\`\`\`
`;
  const { chapters, issues } = parseStory(DUPLICATE);
  assert.equal(chapters[0].stages.length, 1);
  assert.ok(issues.some((issue) => issue.level === "error" && /trùng|cung-ma/i.test(issue.message)));
});

test("S2: story.md without chapters falls back to story.sample.md, which parses cleanly", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "story-"));
  const own = path.join(dir, "story.md");
  fs.writeFileSync(own, "<!-- chưa viết gì -->\n");
  fs.copyFileSync(path.join(root, "../../story/story.sample.md"), path.join(dir, "story.sample.md"));
  const previous = process.env.STORY_FILE;
  process.env.STORY_FILE = own;
  try {
    resetStoryCatalogueCache();
    const sample = loadStoryCatalogue();
    assert.equal(sample.sample, true);
    assert.equal(sample.chapters.length, 1);
    assert.equal(sample.chapters[0].stages.length, 3);
    assert.deepEqual(sample.issues.filter((issue) => issue.level === "error"), []);

    fs.writeFileSync(own, "# Chương 1: Của tôi\n## Màn 1: Một\n```man\ndoi_thu: tu_sinh\n```\n");
    resetStoryCatalogueCache();
    const mine = loadStoryCatalogue();
    assert.equal(mine.sample, false);
    assert.deepEqual(mine.chapters.map((chapter) => chapter.title), ["Của tôi"]);
  } finally {
    if (previous === undefined) delete process.env.STORY_FILE;
    else process.env.STORY_FILE = previous;
    resetStoryCatalogueCache();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

// --- objectives (1.8 S5) -------------------------------------------------------------

const objective = (extra = {}) => ({
  result: "win",
  goalDiff: null,
  cleanSheet: false,
  minGoals: null,
  scorer: null,
  comeback: false,
  ...extra,
});
const result = (goalsFor, goalsAgainst, extra = {}) => ({
  goalsFor,
  goalsAgainst,
  scorers: [],
  concededFirst: false,
  ...extra,
});

test("S5: every objective must be met", () => {
  assert.equal(evaluateObjective(objective(), result(1, 0)).met, true);
  assert.equal(evaluateObjective(objective(), result(1, 1)).met, false);
  assert.equal(evaluateObjective(objective({ result: "not_lose" }), result(1, 1)).met, true);
  assert.equal(evaluateObjective(objective({ result: "not_lose" }), result(0, 1)).met, false);

  assert.equal(evaluateObjective(objective({ goalDiff: 2 }), result(3, 1)).met, true);
  assert.equal(evaluateObjective(objective({ goalDiff: 2 }), result(2, 1)).met, false);
  assert.equal(evaluateObjective(objective({ cleanSheet: true }), result(2, 0)).met, true);
  assert.equal(evaluateObjective(objective({ cleanSheet: true }), result(2, 1)).met, false);
  assert.equal(evaluateObjective(objective({ minGoals: 3 }), result(3, 2)).met, true);
  assert.equal(evaluateObjective(objective({ minGoals: 3 }), result(2, 0)).met, false);

  const scorer = objective({ scorer: "Isagi Yoichi" });
  assert.equal(evaluateObjective(scorer, result(1, 0, { scorers: ["isagi yoichi"] })).met, true, "case does not matter");
  assert.equal(evaluateObjective(scorer, result(1, 0, { scorers: ["Loki"] })).met, false);

  const comeback = objective({ comeback: true });
  assert.equal(evaluateObjective(comeback, result(2, 1, { concededFirst: true })).met, true);
  assert.equal(evaluateObjective(comeback, result(2, 1, { concededFirst: false })).met, false);

  const all = evaluateObjective(objective({ cleanSheet: true, minGoals: 2 }), result(1, 0));
  assert.equal(all.met, false);
  assert.deepEqual(all.checks.map((check) => check.met), [true, true, false]);
  assert.equal(describeObjective(objective({ cleanSheet: true, minGoals: 2 })).length, 3);
});

// --- completion: progress, rewards once, bonus, card (1.7 T6, 1.8 S5–S7) -------------------

/**
 * Fake repository with the same "pay only when the level rises" rule as
 * MatchRepository.completeCampaignMatch (checked on its own below).
 */
function fakeRepository({ mode, stages, chapterKey = null, goals = [] }) {
  const campaign = { id: 1, teamId: 10, level: 1, mode, chapterKey, countryId: 166, team: { userId: 5 } };
  const state = { campaign, budget: 0, items: {}, completions: [], players: [] };
  const stageRows = stages.map((stage, index) => ({
    id: 100 + index,
    level: index + 1,
    stageKey: stage.stageKey,
    matchReward: stage.reward,
    campainId: 1,
    campain: campaign,
  }));
  const matches = new Map();
  return {
    state,
    stageRows,
    setMatch(stageIndex, match) {
      matches.set(stageIndex, { id: 500 + stageIndex, homeTeamId: 10, awayTeamId: 99, status: EMatchStatus.FINISHED, homeTeam: { userId: 5 }, homeLineup: [], latestSnapshot: { matchStats: { goals } }, ...match });
    },
    async findMatchById(matchId) {
      const stageIndex = matchId - 500;
      const match = matches.get(stageIndex);
      return match ? { ...match, campainMatch: stageRows[stageIndex] } : null;
    },
    async findCampaignMatchByLevel(campaignId, level) {
      return stageRows.find((row) => row.level === level) ?? null;
    },
    async completeCampaignMatch(data) {
      state.completions.push(data);
      if (!(campaign.level < data.nextLevel)) return { progressUpdated: false };
      campaign.level = data.nextLevel;
      state.budget += Number(data.reward ?? 0) + Number(data.bonusReward ?? 0);
      if (data.itemCode && data.userId) state.items[data.itemCode] = (state.items[data.itemCode] ?? 0) + 1;
      let playerGranted = null;
      if (data.rewardPlayerName && data.userId) {
        state.players.push(data.rewardPlayerName);
        playerGranted = { userPlayerId: 900 + state.players.length, name: data.rewardPlayerName, duplicate: false };
      }
      return { progressUpdated: true, playerGranted };
    },
  };
}

test("T3/T6: a tour win pays once; the last team pays the country bonus and card once", async () => {
  const specs = getTourTeamSpecs("vietnam");
  const repository = fakeRepository({
    mode: "tour",
    stages: specs.map((spec) => ({ stageKey: spec.key, reward: spec.reward })),
  });
  const service = new MatchService(repository, {}, {}, {});

  // A draw does not clear the stage.
  repository.setMatch(0, { homeScore: 1, awayScore: 1 });
  const draw = await service.completeCampaignProgress(500);
  assert.equal(draw.stageCleared, false);
  assert.equal(repository.state.campaign.level, 1);
  assert.equal(repository.state.budget, 0);

  repository.setMatch(0, { homeScore: 2, awayScore: 0 });
  const win = await service.completeCampaignProgress(500);
  assert.equal(win.stageCleared, true);
  assert.equal(win.mode, "tour");
  assert.equal(win.rewardGranted, specs[0].reward);
  assert.equal(win.bonusGranted, 0);
  assert.equal(win.nextStageUnlocked, true);
  assert.equal(repository.state.budget, specs[0].reward);

  // The same result again (socket retry, page reload, replay): nothing more.
  const again = await service.completeCampaignProgress(500);
  assert.equal(again.rewardGranted, 0);
  assert.equal(repository.state.budget, specs[0].reward);

  // Win the rest; the boss brings the country bonus and the card.
  let expected = specs[0].reward;
  for (let index = 1; index < specs.length; index += 1) {
    repository.setMatch(index, { homeScore: 1, awayScore: 0 });
    const done = await service.completeCampaignProgress(500 + index);
    expected += specs[index].reward;
    const last = index === specs.length - 1;
    assert.equal(done.campaignCompleted, last);
    assert.equal(done.bonusGranted, last ? getTourCountryBonus(0) : 0);
    assert.equal(done.itemGranted, last ? "training_card_s" : null);
  }
  expected += getTourCountryBonus(0);
  assert.equal(repository.state.budget, expected);
  assert.deepEqual(repository.state.items, { training_card_s: 1 });

  const replayBoss = await service.completeCampaignProgress(500 + specs.length - 1);
  assert.equal(replayBoss.bonusGranted, 0);
  assert.equal(repository.state.budget, expected);
  assert.deepEqual(repository.state.items, { training_card_s: 1 });
});

test("S5–S8: a story stage is cleared by its objective, with its text and card", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "story-"));
  const file = path.join(dir, "story.md");
  fs.writeFileSync(
    file,
    [
      "# Chương 1: Thử",
      "## Màn 1: Ngược dòng",
      "```man",
      "doi_thu: tu_sinh",
      "nguoc_dong: co",
      "nguoi_ghi_ban: Nguyễn Văn A",
      "thuong: 2000000",
      "the: training_card_l",
      "```",
      "### Thắng",
      "Đã lội ngược dòng.",
      "### Thua",
      "Chưa được.",
      "## Màn 2: Tiếp",
      "```man",
      "doi_thu: tu_sinh",
      "```",
    ].join("\n"),
  );
  const previous = process.env.STORY_FILE;
  process.env.STORY_FILE = file;
  resetStoryCatalogueCache();
  try {
    const chapter = loadStoryCatalogue().chapters[0];
    const stageKey = `story:${chapter.stages[0].key}`;
    const lineup = [
      { userPlayerId: 1, name: "Nguyễn Văn A" },
      { userPlayerId: 2, name: "Trần B" },
    ];
    const goal = (minute, side, playerId) => ({ minute: String(minute), side, playerId, name: "", assistId: null, assistName: null });

    // Won 2–1, but the opponent did not score first: not a comeback.
    const notComeback = fakeRepository({
      mode: "story",
      chapterKey: chapter.key,
      stages: chapter.stages.map((stage) => ({ stageKey: `story:${stage.key}`, reward: stage.reward })),
      goals: [goal(10, "home", 1), goal(30, "away", 900), goal(70, "home", 2)],
    });
    const service = new MatchService(notComeback, {}, {}, {});
    notComeback.setMatch(0, { homeScore: 2, awayScore: 1, homeLineup: lineup });
    const failed = await service.completeCampaignProgress(500);
    assert.equal(failed.stageCleared, false);
    assert.equal(failed.stageKey, stageKey);
    assert.equal(failed.storyText, "Chưa được.");
    assert.deepEqual(
      failed.objectiveChecks.map((check) => [check.code, check.met]),
      [["win", true], ["scorer", true], ["comeback", false]],
    );
    assert.equal(notComeback.state.budget, 0);

    // Conceded first, then A and B scored: objective met, reward and card once.
    const comeback = fakeRepository({
      mode: "story",
      chapterKey: chapter.key,
      stages: chapter.stages.map((stage) => ({ stageKey: `story:${stage.key}`, reward: stage.reward })),
      goals: [goal(5, "away", 900), goal(40, "home", 1), goal(80, "home", 2)],
    });
    const storyService = new MatchService(comeback, {}, {}, {});
    comeback.setMatch(0, { homeScore: 2, awayScore: 1, homeLineup: lineup });
    const cleared = await storyService.completeCampaignProgress(500);
    assert.equal(cleared.stageCleared, true);
    assert.equal(cleared.storyText, "Đã lội ngược dòng.");
    assert.equal(cleared.rewardGranted, 2_000_000);
    assert.equal(cleared.itemGranted, "training_card_l");
    assert.equal(cleared.nextStageUnlocked, true);
    const replay = await storyService.completeCampaignProgress(500);
    assert.equal(replay.rewardGranted, 0);
    assert.equal(replay.itemGranted, null);
    assert.equal(comeback.state.budget, 2_000_000);
    assert.deepEqual(comeback.state.items, { training_card_l: 1 });
  } finally {
    if (previous === undefined) delete process.env.STORY_FILE;
    else process.env.STORY_FILE = previous;
    resetStoryCatalogueCache();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("S11 / OB7: the result steps go out with {hlv} and {doi_nha} still in them, for the app to fill", async () => {
  // The match knows the two teams, not who is reading: no coach name is written
  // in here (and none is invented). The app fills both from the session.
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "story-"));
  const file = path.join(dir, "story.md");
  fs.writeFileSync(
    file,
    [
      "# Chương 1: Thử",
      "## Màn 1: Buổi đầu",
      "```man",
      "doi_thu: tu_sinh",
      "```",
      "### Thắng",
      "**{hlv}:** {doi_nha} thắng rồi.",
      "### Thua",
      "{hlv} im lặng.",
    ].join("\n"),
  );
  const previous = process.env.STORY_FILE;
  process.env.STORY_FILE = file;
  resetStoryCatalogueCache();
  try {
    const chapter = loadStoryCatalogue().chapters[0];
    const stages = chapter.stages.map((stage) => ({ stageKey: `story:${stage.key}`, reward: stage.reward }));
    const repository = fakeRepository({ mode: "story", chapterKey: chapter.key, stages });
    const service = new MatchService(repository, {}, {}, {});

    repository.setMatch(0, { homeScore: 0, awayScore: 1 });
    const lost = await service.completeCampaignProgress(500);
    assert.equal(lost.storyText, "{hlv} im lặng.");
    assert.deepEqual(lost.storySteps, [{ kind: "narration", text: "{hlv} im lặng." }]);

    repository.setMatch(0, { homeScore: 1, awayScore: 0 });
    const won = await service.completeCampaignProgress(500);
    assert.equal(won.storyText, "**{hlv}:** {doi_nha} thắng rồi.");
    assert.equal(won.storySteps.length, 1);
    assert.equal(won.storySteps[0].speaker, "{hlv}");
    assert.equal(won.storySteps[0].text, "{doi_nha} thắng rồi.");
    assert.doesNotMatch(JSON.stringify([lost, won]), /Huy/);
  } finally {
    if (previous === undefined) delete process.env.STORY_FILE;
    else process.env.STORY_FILE = previous;
    resetStoryCatalogueCache();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("rewards once: completeCampaignMatch pays money and the card only when the level rises", async () => {
  const queries = [];
  let affectedRows = 1;
  const manager = {
    async query(sql, params) {
      queries.push({ sql, params });
      return sql.startsWith("UPDATE campains") ? { affectedRows } : { affectedRows: 1 };
    },
  };
  const campainMatchRepository = { manager: { transaction: (work) => work(manager) } };
  const repository = new MatchRepository({}, campainMatchRepository, {}, {}, {}, {}, {}, {}, {}, {});
  const input = { campaignId: 1, teamId: 10, nextLevel: 6, reward: 3_000_000, bonusReward: 2_000_000, itemCode: "training_card_s", userId: 5 };

  assert.deepEqual(await repository.completeCampaignMatch(input), { progressUpdated: true, playerGranted: null });
  assert.equal(queries.length, 3);
  assert.deepEqual(queries[1].params, [5_000_000, 10]);
  assert.match(queries[2].sql, /INSERT INTO user_items/);
  assert.deepEqual(queries[2].params, [5, "training_card_s"]);

  queries.length = 0;
  affectedRows = 0;
  assert.deepEqual(await repository.completeCampaignMatch(input), { progressUpdated: false, playerGranted: null });
  assert.equal(queries.length, 1, "only the guarded level update runs");
});

// --- S13: a story stage that gives a special player (cau_thu) ---------------

const { grantStoryPlayer } = src("modules/match/match.repository.ts");
const { EPlayerSkill: S13_SKILL } = src("modules/player/enum/player-skill.enum.ts");
const { findMissingRewardPlayers, toRewardPlayerView } = src("modules/campain/game-modes.service.ts");

/** A fake EntityManager: players by name / id, owned copies, saved rows. */
function fakePlayerManager({ templates, owned = [] }) {
  const saved = { userPlayers: [], skills: [] };
  const entityName = (entity) => entity.name;
  return {
    saved,
    async findOne(entity, options) {
      assert.equal(entityName(entity), "PlayerEntity");
      return templates.find((item) => item.name === options.where.name) ?? null;
    },
    async find(entity, options) {
      if (entityName(entity) === "UserPlayerEntity") {
        return owned.filter((item) => item.userId === options.where.userId);
      }
      const ids = options.where.id._value ?? options.where.id.value;
      return templates.filter((item) => ids.includes(item.id));
    },
    create(entity, data) {
      return { ...data };
    },
    async save(entity, data) {
      if (entityName(entity) === "UserPlayerEntity") {
        const row = { ...data, id: 700 + saved.userPlayers.length };
        saved.userPlayers.push(row);
        return row;
      }
      saved.skills.push(...data);
      return data;
    },
  };
}

const TIAGO = {
  id: 71,
  name: "Tiago Marlen",
  identityKey: null,
  positions: [{ position: "RB", rating: 1 }, { position: "RM", rating: 0.92 }],
  skills: [{ skill: S13_SKILL.ARC_CROSS, slug: "arc-cross" }],
};

test("S13: cau_thu names the reward player; an empty value only warns", () => {
  const parsed = parseStory(
    [
      "# Chương 1: Thử",
      "## Màn 1: Ký hợp đồng",
      "```man",
      "doi_thu: tu_sinh",
      "cau_thu: Tiago Marlen",
      "```",
      "## Màn 2: Trống",
      "```man",
      "doi_thu: tu_sinh",
      "cau_thu:",
      "```",
    ].join("\n"),
  );
  const [first, second] = parsed.chapters[0].stages;
  assert.equal(first.rewardPlayer, "Tiago Marlen");
  assert.equal(second.rewardPlayer, null);
  assert.ok(parsed.issues.some((issue) => issue.level === "warning" && /cau_thu để trống/.test(issue.message)));
  assert.deepEqual(parsed.issues.filter((issue) => issue.level === "error"), []);
});

test("S13: an unknown reward player is a warning, the stage stays playable", () => {
  const { chapters } = parseStory(
    ["# Chương 1: Thử", "## Màn 1: Ai vậy", "```man", "doi_thu: tu_sinh", "cau_thu: Không Có Ai", "```"].join("\n"),
  );
  const missing = findMissingRewardPlayers(chapters, new Map());
  assert.equal(missing.length, 1);
  assert.equal(missing[0].level, "warning");
  assert.match(missing[0].message, /Không Có Ai/);
  assert.equal(chapters[0].stages.length, 1, "the stage is still in the chapter");
  assert.deepEqual(findMissingRewardPlayers(chapters, new Map([["Không Có Ai", {}]])), []);

  const view = toRewardPlayerView("Tiago Marlen", { ...TIAGO, finish: 60, speed: 80 });
  assert.equal(view.available, true);
  assert.equal(view.position, "RB");
  assert.equal(view.skill, S13_SKILL.ARC_CROSS);
  assert.equal(toRewardPlayerView("Không Có Ai", undefined).available, false);
});

test("S13: the reward player is a gacha-style copy; a second version is kept as a duplicate", async () => {
  const fresh = fakePlayerManager({ templates: [TIAGO] });
  const grant = await grantStoryPlayer(fresh, 5, "Tiago Marlen");
  assert.equal(grant.playerId, 71);
  assert.equal(grant.position, "RB");
  assert.deepEqual(grant.skills, [S13_SKILL.ARC_CROSS]);
  assert.deepEqual(grant.skillSlugs, ["arc-cross"]);
  assert.equal(grant.duplicate, false);
  assert.equal(fresh.saved.userPlayers.length, 1);
  assert.equal(fresh.saved.userPlayers[0].userId, 5);
  assert.equal(fresh.saved.userPlayers[0].exp, 0);
  assert.deepEqual(fresh.saved.userPlayers[0].positions, TIAGO.positions);
  assert.deepEqual(fresh.saved.skills, [{ userPlayerId: grant.userPlayerId, skill: S13_SKILL.ARC_CROSS }]);

  // Already owns a version of Tiago: the copy is still added (never blocks),
  // the one-version rule keeps it on the waiting list.
  const legend = { id: 171, name: "Tiago Marlen Legend", identityKey: null, positions: TIAGO.positions, skills: [] };
  const owner = fakePlayerManager({ templates: [TIAGO, legend], owned: [{ id: 1, userId: 5, playerId: 171 }] });
  const again = await grantStoryPlayer(owner, 5, "Tiago Marlen");
  assert.equal(again.duplicate, true);
  assert.equal(owner.saved.userPlayers.length, 1);

  // Unknown name: nothing is saved.
  const nobody = fakePlayerManager({ templates: [TIAGO] });
  assert.equal(await grantStoryPlayer(nobody, 5, "Không Có Ai"), null);
  assert.equal(nobody.saved.userPlayers.length, 0);
});

test("S13: completeCampaignMatch grants the player only when the level rises", async () => {
  let affectedRows = 1;
  const playerManager = fakePlayerManager({ templates: [TIAGO] });
  const manager = {
    ...playerManager,
    async query(sql) {
      return sql.startsWith("UPDATE campains") ? { affectedRows } : { affectedRows: 1 };
    },
  };
  const campainMatchRepository = { manager: { transaction: (work) => work(manager) } };
  const repository = new MatchRepository({}, campainMatchRepository, {}, {}, {}, {}, {}, {}, {}, {});
  const input = { campaignId: 1, teamId: 10, nextLevel: 11, reward: 0, rewardPlayerName: "Tiago Marlen", userId: 5 };

  const first = await repository.completeCampaignMatch(input);
  assert.equal(first.progressUpdated, true);
  assert.equal(first.playerGranted.name, "Tiago Marlen");
  affectedRows = 0;
  assert.deepEqual(await repository.completeCampaignMatch(input), { progressUpdated: false, playerGranted: null });
  assert.equal(playerManager.saved.userPlayers.length, 1, "one copy for one first clear");
});

test("S13: clearing the stage reports the player once; a replay gives nothing", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "story-"));
  const file = path.join(dir, "story.md");
  fs.writeFileSync(
    file,
    ["# Chương 1: Thử", "## Màn 1: Ký hợp đồng", "```man", "doi_thu: tu_sinh", "cau_thu: Tiago Marlen", "```"].join("\n"),
  );
  const previous = process.env.STORY_FILE;
  process.env.STORY_FILE = file;
  resetStoryCatalogueCache();
  try {
    const chapter = loadStoryCatalogue().chapters[0];
    const repository = fakeRepository({
      mode: "story",
      chapterKey: chapter.key,
      stages: chapter.stages.map((stage) => ({ stageKey: `story:${stage.key}`, reward: stage.reward })),
    });
    const service = new MatchService(repository, {}, {}, {});
    repository.setMatch(0, { homeScore: 0, awayScore: 1 });
    const lost = await service.completeCampaignProgress(500);
    assert.equal(lost.playerGranted, null);
    assert.deepEqual(repository.state.players, []);

    repository.setMatch(0, { homeScore: 2, awayScore: 1 });
    const won = await service.completeCampaignProgress(500);
    assert.equal(won.stageCleared, true);
    assert.equal(won.playerGranted.name, "Tiago Marlen");
    assert.equal(won.campaignCompleted, true);
    const replay = await service.completeCampaignProgress(500);
    assert.equal(replay.playerGranted, null);
    assert.deepEqual(repository.state.players, ["Tiago Marlen"]);
  } finally {
    if (previous === undefined) delete process.env.STORY_FILE;
    else process.env.STORY_FILE = previous;
    resetStoryCatalogueCache();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

// --- S10–S12: visual-novel steps and story stars (plan.md Phase 29) ---------

const { parseStoryStep, fillStoryPlaceholders, resolveSkillSlug } = src("modules/campain/story.parser.ts");
const { placeCustomStars } = src("modules/campain/generated-team.util.ts");
const { toTemplateStarCard } = src("modules/campain/game-modes.service.ts");
const { ETeamFormation } = src("modules/team/enums/team-formation.enum.ts");
const { EPlayerSkill } = src("modules/player/enum/player-skill.enum.ts");
const { toMatchRole } = src("modules/match/match-roles.util.ts");

const VN_STORY = `
# Chương 1: Bờ đê

## Màn 1: Trận phủi

\`\`\`man
doi_thu: tu_sinh
ten_doi: Phủi Chợ Cá
suc_manh: 50
so_do: 4-3-3
\`\`\`

\`\`\`sao
ten: Trương Minh Tây
vi_tri: CDM
suc_manh: 58
skill: tank-tackle
gioi_thieu: Thủ lĩnh của {doi_nha}?
\`\`\`

### Mở đầu
[Cảnh: Bờ đê, chiều Chủ nhật]
Gió thổi qua bãi cỏ.
**Tùng:** Huy ơi, ra sân thôi!
**Huy**: Tới liền.
**Rầm!** Cánh cửa đóng sập.
*Huy cười một mình.*

### Thắng
**Tùng:** {doi_nha} thắng rồi!

### Thua
Chưa được. Đá lại.
`;

test("S11: scene cards, dialogue lines and narration, one step per line", () => {
  assert.deepEqual(parseStoryStep("[Cảnh: Sân tập, 6 giờ sáng]"), { kind: "scene", text: "Sân tập, 6 giờ sáng" });
  assert.deepEqual(parseStoryStep("**Bà Lan:** Cậu là HLV mới?"), { kind: "line", speaker: "Bà Lan", text: "Cậu là HLV mới?" });
  assert.deepEqual(parseStoryStep("**Bà Lan**: Cậu là HLV mới?"), { kind: "line", speaker: "Bà Lan", text: "Cậu là HLV mới?" });
  assert.deepEqual(parseStoryStep("**Rầm!** Cửa mở."), { kind: "narration", text: "**Rầm!** Cửa mở." });
  assert.deepEqual(parseStoryStep("*Huy cười.*"), { kind: "narration", text: "Huy cười." });
  assert.equal(parseStoryStep("   "), null);

  const { chapters, issues } = parseStory(VN_STORY);
  assert.deepEqual(issues, []);
  const stage = chapters[0].stages[0];
  assert.deepEqual(stage.introSteps.map((step) => step.kind), ["scene", "narration", "line", "line", "narration", "narration"]);
  assert.deepEqual(stage.introSteps[2], { kind: "line", speaker: "Tùng", text: "Huy ơi, ra sân thôi!" });
  assert.equal(stage.introSteps[3].speaker, "Huy");
  assert.deepEqual(stage.winSteps, [{ kind: "line", speaker: "Tùng", text: "{doi_nha} thắng rồi!" }]);
  assert.deepEqual(stage.loseSteps, [{ kind: "narration", text: "Chưa được. Đá lại." }]);
  assert.match(stage.intro, /\*\*Tùng:\*\*/, "the raw text stays for older screens");
});

test("S11: plain old stages still work: every line is narration", () => {
  const { chapters, issues } = parseStory(GOOD_STORY);
  assert.deepEqual(issues.filter((issue) => issue.level === "error"), []);
  const opening = chapters[0].stages[0];
  assert.deepEqual(opening.introSteps, [
    { kind: "narration", text: "Đêm đầu tiên." },
    { kind: "narration", text: "Đoạn hai." },
  ]);
});

test("S11: {doi_nha} is the user's team name", () => {
  assert.equal(fillStoryPlaceholders("{doi_nha} thắng rồi!", { teamName: "Crimson Unit" }), "Crimson Unit thắng rồi!");
  assert.equal(fillStoryPlaceholders("{ DOI_NHA } và {team}", { teamName: "A" }), "A và A");
  assert.equal(fillStoryPlaceholders("{doi_nha}", { teamName: "" }), "{doi_nha}", "no name: left for the web");
});

test("S10: a ```sao block gives a star with position, level, skill and intro", () => {
  const { chapters } = parseStory(VN_STORY);
  const opponent = chapters[0].stages[0].opponent;
  assert.deepEqual(opponent.customStars, [
    {
      name: "Trương Minh Tây",
      position: "CDM",
      strength: 58,
      skill: EPlayerSkill.TANK_TACKLE,
      skillSlug: "tank-tackle",
      intro: "Thủ lĩnh của {doi_nha}?",
    },
  ]);
  assert.equal(resolveSkillSlug("Shoot Thunder"), EPlayerSkill.SHOOT_THUNDER);
  assert.equal(resolveSkillSlug("crescent_shot"), EPlayerSkill.CRESCENT_SHOT);
  assert.equal(resolveSkillSlug("bay-lua"), null);
});

test("S10: bad ```sao blocks are reported; skill problems only warn, a third block is ignored", () => {
  const stage = (sao) => `# Chương 1: X\n\n## Màn 1: Y\n\n\`\`\`man\nsuc_manh: 60\n\`\`\`\n${sao}\n### Mở đầu\nA\n`;
  const block = (lines) => `\n\`\`\`sao\n${lines.join("\n")}\n\`\`\`\n`;

  let parsed = parseStory(stage(block(["vi_tri: ST"])));
  assert.equal(parsed.chapters.length, 0, "no name: the stage is skipped");
  assert.match(parsed.issues[0].message, /thiếu ten/);

  parsed = parseStory(stage(block(["ten: A", "vi_tri: XX"])));
  assert.equal(parsed.chapters.length, 0);
  assert.match(parsed.issues[0].message, /vi_tri/);

  parsed = parseStory(stage(block(["ten: A", "vi_tri: ST", "suc_manh: 120"])));
  assert.equal(parsed.chapters.length, 0);

  parsed = parseStory(stage(block(["ten: A", "vi_tri: GK", "skill: shoot-thunder"])));
  assert.equal(parsed.chapters.length, 1, "a skill the position can't use only warns");
  assert.equal(parsed.chapters[0].stages[0].opponent.customStars[0].skill, null);
  assert.equal(parsed.issues[0].level, "warning");

  parsed = parseStory(stage(block(["ten: A", "vi_tri: ST"])));
  assert.equal(parsed.chapters[0].stages[0].opponent.customStars[0].strength, 68, "default: team strength + 8");

  parsed = parseStory(stage(block(["ten: A", "vi_tri: ST"]) + block(["ten: B", "vi_tri: LW"]) + block(["ten: C", "vi_tri: RW"])));
  assert.deepEqual(parsed.chapters[0].stages[0].opponent.customStars.map((star) => star.name), ["A", "B"]);
  assert.match(parsed.issues[0].message, /tối đa 2/);

  parsed = parseStory(`# Chương 1: X\n\n## Màn 1: Y\n\n\`\`\`man\nsuc_manh: 60\n\`\`\`\n\`\`\`sao\nten: A\n`);
  assert.ok(parsed.issues.some((issue) => /```sao chưa đóng/.test(issue.message)));
});

test("S10: the star takes the slot of his position, with his stats and skill, the same every match", () => {
  const spec = { strength: 52, countrySlug: "vietnam", formation: null, stars: [] };
  const roster = generateTeamRoster({ generatedTeamId: 3, teamId: 9, seed: 77, spec, formation: ETeamFormation.F433 });
  const star = { name: "Y Thơ Niê", position: "ST", strength: 70, skill: EPlayerSkill.LIGHTNING_DRIBBLE, skillSlug: "lightning-dribble", intro: "" };
  const place = () => placeCustomStars({ roster, stars: [star], seed: 77, teamId: 9, formation: ETeamFormation.F433 });
  const placed = place();
  const index = placed.findIndex((player) => player.name === star.name);
  assert.ok(index >= 0);
  assert.equal(toMatchRole(placed[index].positions[0].position), "ST");
  assert.deepEqual(placed[index].skills, [EPlayerSkill.LIGHTNING_DRIBBLE]);
  assert.equal(placed[index].savedSlotId, roster[index].savedSlotId, "keeps the slot");
  assert.ok(!roster.some((player) => player.userPlayerId === placed[index].userPlayerId), "own id");
  const average = (player) => {
    const values = Object.values(player.stats).filter((value) => typeof value === "number");
    return values.reduce((sum, value) => sum + value, 0) / values.length;
  };
  assert.ok(average(placed[index]) > average(roster[index]) + 6, "plays at his own, higher level");
  assert.deepEqual(place(), placed, "deterministic");
  assert.equal(placed.filter((player, i) => player !== roster[i]).length, 1, "only his slot changes");

  const keeper = placeCustomStars({ roster, stars: [{ ...star, name: "Kiên", position: "GK", skill: EPlayerSkill.IRON_GRIP, skillSlug: "iron-grip" }], seed: 77, teamId: 9, formation: ETeamFormation.F433 });
  assert.equal(toMatchRole(keeper.find((player) => player.name === "Kiên").positions[0].position), "GK");
});

test("S12: a template star (ngoi_sao) card shows his position, rating and skill", () => {
  const card = toTemplateStarCard("Loki", {
    name: "Loki",
    positions: [{ position: "ST", rating: 1 }],
    skills: [{ skill: EPlayerSkill.SHOOT_THUNDER, slug: "shoot-thunder" }],
    finish: 90, speed: 95, acceleration: 95, dribbling: 90, attackAwareness: 99, heading: 70, balance: 80,
  });
  assert.equal(card.position, "ST");
  assert.equal(card.skill, EPlayerSkill.SHOOT_THUNDER);
  assert.ok(card.rating > 50);
  assert.equal(card.source, "player");
  assert.deepEqual(toTemplateStarCard("Ai đó", undefined), {
    name: "Ai đó", position: null, rating: null, skill: null, skillSlug: null, intro: "", source: "player",
  });
});

test("S11: the real story/story.md and story/story.sample.md parse without errors", () => {
  const storyDir = path.resolve(root, "../../story");
  for (const file of ["story.md", "story.sample.md"]) {
    const full = path.join(storyDir, file);
    assert.ok(fs.existsSync(full), `story/${file} is missing`);
    const { issues } = parseStory(fs.readFileSync(full, "utf8"));
    assert.deepEqual(issues.filter((issue) => issue.level === "error"), [], file);
  }
});

// logic.md 1.8 S14: emotions on dialogue lines, portraits and backgrounds from story/art.
const { splitSpeakerEmotion } = src("modules/campain/story.parser.ts");
const { buildStoryArt, decorateStory, portraitPath, backgroundPath, resolveScene } = src("modules/campain/story.art.ts");
const ART_MANIFEST = JSON.parse(fs.readFileSync(path.resolve(root, "../../story/art/manifest.json"), "utf8"));

test("S14: a line may name an emotion in brackets after the speaker", () => {
  assert.deepEqual(splitSpeakerEmotion("Hannah (vui)"), { speaker: "Hannah", emotion: "vui" });
  assert.deepEqual(splitSpeakerEmotion("Ông Dalton (ngạc nhiên)"), { speaker: "Ông Dalton", emotion: "ngac-nhien" });
  assert.deepEqual(splitSpeakerEmotion("{hlv}"), { speaker: "{hlv}", emotion: null });
  assert.deepEqual(parseStoryStep("**{hlv} (lo lắng):** Em chắc rồi."), {
    kind: "line",
    speaker: "{hlv}",
    text: "Em chắc rồi.",
    emotion: "lo-lang",
  });
  // No emotion: the step keeps its old shape.
  assert.deepEqual(parseStoryStep("**Luke:** Ừ."), { kind: "line", speaker: "Luke", text: "Ừ." });
});

test("S14: scene cards find their background by whole-word keywords, first match wins", () => {
  const art = buildStoryArt(ART_MANIFEST, []);
  assert.equal(resolveScene(art, "Sân vận động thị trấn Silver Rock – 8 giờ sáng Chủ nhật"), "san-da-bac");
  assert.equal(resolveScene(art, "Sân Silver Rock – ngày tuyển quân mở"), "san-da-bac");
  assert.equal(resolveScene(art, "Sân Silver Rock – mưa như trút"), "san-mua");
  assert.equal(resolveScene(art, "Nhà sàn của chú Pat – đêm"), "ban-lang");
  assert.equal(resolveScene(art, "Bãi đất cạnh suối, bản Moorland"), "ban-lang");
  assert.equal(resolveScene(art, "Đèo White Cloud – xe khách chiều thứ Bảy"), "deo-nui");
  assert.equal(resolveScene(art, "Bãi biển Eastport – 5 giờ sáng"), "bai-bien");
  assert.equal(resolveScene(art, "Xe khách đêm đi Eastport – 2 giờ sáng"), "xe-dem");
  assert.equal(resolveScene(art, "Sân Eastport Dockers – vòng 4, gió biển thổi ngang"), "san-hai-dong");
  assert.equal(resolveScene(art, "Sân Eastmont – khán đài mới xây"), "san-dong-son");
  // logic.md 29.1 EN11: the place names from before the rename still find their scene.
  assert.equal(resolveScene(art, "Sân Đá Bạc – mưa như trút"), "san-mua");
  assert.equal(resolveScene(art, "Sân Đá Bạc – ngày tuyển quân mở"), "san-da-bac");
  assert.equal(resolveScene(art, "Sân Cảng Hải Đông – vòng 4"), "san-hai-dong");
  assert.equal(resolveScene(art, "Nhà nghỉ cạnh trung tâm – đêm trước trận"), "phong-dem");
  assert.equal(resolveScene(art, "Một nơi không ai vẽ"), null);
});

test("S14: portraits follow the speaker's names and emotion, with fallbacks", () => {
  const files = [
    "characters/thu-ha/binh-thuong.svg",
    "characters/thu-ha/vui.svg",
    "characters/hlv/binh-thuong.svg",
    "characters/hlv/binh-thuong.png",
    "scenes/san-da-bac.svg",
  ];
  const art = buildStoryArt(ART_MANIFEST, files);
  assert.equal(portraitPath(art, "Hannah", "vui"), "/story-art/characters/thu-ha/vui.svg");
  assert.equal(portraitPath(art, "Trợ lý Hannah", null), "/story-art/characters/thu-ha/binh-thuong.svg");
  // An emotion without a file falls back to the default one.
  assert.equal(portraitPath(art, "Hannah", "gian"), "/story-art/characters/thu-ha/binh-thuong.svg");
  // logic.md 29.1 EN11: the old names stay as aliases of the same character.
  assert.equal(portraitPath(art, "Thu Hà", "vui"), "/story-art/characters/thu-ha/vui.svg");
  assert.equal(portraitPath(art, "Trợ lý Thu Hà", null), "/story-art/characters/thu-ha/binh-thuong.svg");
  // Hand-made art (.png / .webp) wins over the generated .svg.
  assert.equal(portraitPath(art, "{hlv}", null), "/story-art/characters/hlv/binh-thuong.png");
  assert.equal(portraitPath(art, "Người qua đường", null), null);
  assert.equal(backgroundPath(art, "Sân vận động Silver Rock – vòng 1"), "/story-art/scenes/san-da-bac.svg");
  assert.equal(backgroundPath(art, "Văn phòng công ty vận tải"), null);
});

test("S14: the real story.md only uses emotions the manifest knows", () => {
  const { chapters } = parseStory(fs.readFileSync(path.resolve(root, "../../story/story.md"), "utf8"));
  const { issues } = decorateStory(chapters, buildStoryArt(ART_MANIFEST, []));
  assert.deepEqual(issues, []);
});
