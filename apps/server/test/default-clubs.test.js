/**
 * logic.md 1.9 OB8 (ten default clubs), 1.6 (daily login players), 1.8 S15 (a
 * stage that cannot be lost) and S16 (a stage that needs a given player).
 * Reads the real seed files and story.md. No database.
 *
 * Run: node --test test/default-clubs.test.js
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
const { computeOvr } = src("modules/player/player-progress.util.ts");
const { pickStarterSquad, assignStarterLineup } = src("modules/team/starter-squad.ts");
const { STARTER_CLUBS } = src("modules/team/starter-squad.config.ts");
const { DAILY_LOGIN_REWARDS } = src("modules/daily-login/daily-login.constants.ts");
const { parseStory } = src("modules/campain/story.parser.ts");
const { evaluateObjective, describeObjective } = src("modules/campain/story.objective.ts");
const { isRequiredPlayer, requiredPlayerMessage } = src("modules/campain/story.required-player.ts");
const { playAssuredFrame, holdsFullTime, ASSURED_WIN_BALANCE } = src("modules/match/match-assured-win.util.ts");
const { MATCH_CLOCK_SECONDS } = src("modules/match/match-constants.ts");
const { EMatchEvent } = src("modules/match/enums/index.ts");
const { createSimReplay, replayMatch } = src("modules/match/simulation-lab/sim-runner.ts");
const { createSimTeam } = src("modules/match/simulation-lab/sim-roster.ts");
const { MatchService } = src("modules/match/match.service.ts");
const { normalizeLeague, normalizePlayer } = src("database/migrations/migrate.js");

const seed = (file) => JSON.parse(fs.readFileSync(path.join(root, "src/database/migrations", file), "utf8"));
const starterLeague = normalizeLeague(seed("starter_clubs.json")[0]);
const story = parseStory(fs.readFileSync(path.resolve(root, "../../story/story.md"), "utf8"));
const stage = (key) => story.chapters[0].stages.find((item) => item.key === `chuong-1/${key}`);

/** A seed row (database columns) as the entity the services read. */
const toEntity = (row, id, clubId = 1) => ({
  ...row,
  ...Object.fromEntries(
    Object.entries(row).map(([key, value]) => [key.replace(/_([a-z])/g, (_, letter) => letter.toUpperCase()), value]),
  ),
  id,
  clubId,
});
const overall = (row) => Math.round(computeOvr(toEntity(row, 1), row.positions[0].position));

test("OB8: ten default clubs of 20 ordinary players, every overall 60–65, no skill", () => {
  assert.equal(STARTER_CLUBS.length, 10);
  assert.deepEqual(starterLeague.clubs.map((club) => club.slug), STARTER_CLUBS.map((club) => club.slug));
  for (const club of starterLeague.clubs) {
    assert.equal(club.players.length, 20, club.name);
    const overalls = club.players.map(overall);
    assert.ok(Math.min(...overalls) >= 60 && Math.max(...overalls) <= 65, `${club.name}: ${overalls}`);
    assert.ok(new Set(overalls).size >= 5, `${club.name} is spread over the window`);
    for (const player of club.players) {
      assert.equal(player.season, "normal");
      assert.deepEqual(player.skills, []);
    }
  }
});

test("OB8: a chosen club gives all its 20 players and a full XI", () => {
  for (const club of starterLeague.clubs) {
    const picks = pickStarterSquad(club.players.map((player, index) => toEntity(player, index + 1)));
    assert.equal(picks.length, 20, club.name);
    const lineup = assignStarterLineup(picks.map((pick) => ({ position: pick.position, userPlayerId: pick.id })));
    assert.equal(lineup.length, 11, club.name);
  }
});

test("1.6: day 1 is Hao Steven (ST 69, 1.72 m), day 7 Tien Ryan (CM 71, 1.75 m), ordinary cards", () => {
  const players = seed("reward_player.json").players.map((item) => normalizePlayer(item, null));
  const reward = (day) => {
    const { type, playerSlug } = DAILY_LOGIN_REWARDS[day - 1];
    assert.equal(type, "player");
    return players.find((player) => player.slug === playerSlug);
  };
  for (const [day, name, position, height, rating] of [
    [1, "Hao Steven", "ST", 172, 69],
    [7, "Tien Ryan", "CM", 175, 71],
  ]) {
    const player = reward(day);
    assert.equal(player.name, name);
    assert.equal(player.positions[0].position, position);
    assert.equal(player.height, height);
    assert.equal(overall(player), rating);
    assert.equal(player.season, "normal");
    assert.deepEqual(player.skills, []);
  }
});

test("S15/S16: story.md marks stage 1 as certain and stage 2 as needing Hao Steven; no other stage", () => {
  assert.deepEqual(story.issues.filter((issue) => issue.level === "error"), []);
  assert.equal(stage("c1-m01").assuredWin, true);
  assert.equal(stage("c1-m01").requiredPlayer, null);
  assert.equal(stage("c1-m02").assuredWin, false);
  assert.equal(stage("c1-m02").requiredPlayer, "Hao Steven");
  const others = story.chapters.flatMap((chapter) => chapter.stages).filter((item) => !/c1-m0[12]$/.test(item.key));
  assert.ok(others.every((item) => !item.assuredWin && !item.requiredPlayer));
});

test("S16: the objective is met only when the player took part", () => {
  const { objective, requiredPlayer } = stage("c1-m02");
  const result = { goalsFor: 2, goalsAgainst: 0, scorers: [], concededFirst: false, requiredPlayer };
  assert.equal(evaluateObjective(objective, { ...result, players: ["An", "Hao Steven"] }).met, true);
  const without = evaluateObjective(objective, { ...result, players: ["An"] });
  assert.equal(without.met, false);
  assert.deepEqual(without.checks.filter((check) => !check.met).map((check) => check.code), ["required_player"]);
  assert.ok(describeObjective(objective, requiredPlayer).includes("Có Hao Steven trong đội hình chính"));
  assert.ok(isRequiredPlayer({ name: "hao steven" }, "Hao Steven"));
  assert.match(requiredPlayerMessage("Hao Steven"), /Điểm danh ngày 1/);
  assert.doesNotMatch(requiredPlayerMessage("Loki"), /Điểm danh/);
});

function campaignService({ names, level = 2, unlocked = 2, stageKey = "story:chuong-1/c1-m02" }) {
  const created = [];
  const team = { id: 1, userId: 5 };
  const repository = {
    findCampaignMatchById: async () => ({
      id: 9,
      campainId: 3,
      level,
      stageKey,
      campain: { id: 3, teamId: 1, team, mode: "story", chapterKey: "chuong-1" },
      competitor: { id: 2 },
    }),
    findMatchByCampaignMatchId: async () => null,
    create: async (data) => {
      created.push(data);
      return { id: 77, ...data };
    },
  };
  const service = new MatchService(repository, {}, {}, {});
  service.completePreviousCampaignProgress = async () => unlocked;
  service.buildKickoffLineups = async () => ({
    homeLineup: names.map((name) => ({ name })),
    awayLineup: [],
    homeBench: [],
    awayBench: [],
  });
  const cached = [];
  service.cacheMatchRuntimeState = async (match) => cached.push(match);
  return { service, created };
}

test("S16: stage 2 starts only with Hao Steven in the XI, until it is cleared", async () => {
  const user = { id: 5 };
  const without = campaignService({ names: ["An", "Binh"] });
  await assert.rejects(without.service.startCampaignMatch(user, 9), /cần Hao Steven trong đội hình chính/);
  assert.equal(without.created.length, 0, "no match is written");

  const withHim = campaignService({ names: ["An", "Hao Steven"] });
  assert.equal((await withHim.service.startCampaignMatch(user, 9)).matchId, "77");

  const cleared = campaignService({ names: ["An"], unlocked: 3 });
  assert.equal((await cleared.service.startCampaignMatch(user, 9)).matchId, "77", "a replay is free");
  const first = campaignService({ names: ["An"], level: 1, unlocked: 1, stageKey: "story:chuong-1/c1-m01" });
  assert.equal((await first.service.startCampaignMatch(user, 9)).matchId, "77", "stage 1 asks for nobody");
});

test("S15: only a story stage marked chac_thang assures the user's side", async () => {
  const assured = async (stageKey, mode = "story") => {
    const { service } = campaignService({ names: [], stageKey });
    const find = service.repository.findCampaignMatchById;
    service.repository.findCampaignMatchById = async () => {
      const found = await find();
      return { ...found, campain: { ...found.campain, mode } };
    };
    return service.readAssuredWin({ campainId: 9, homeTeamId: 1 });
  };
  assert.equal(await assured("story:chuong-1/c1-m01"), "home");
  assert.equal(await assured("story:chuong-1/c1-m02"), null);
  assert.equal(await assured("story:chuong-1/c1-m01", "tour"), null);
  const { service } = campaignService({ names: [] });
  assert.equal(await service.readAssuredWin({ campainId: null, homeTeamId: 1 }), null);
});

const frame = (homeScore, awayScore, minute, extra = {}) => ({
  tick: 100,
  second: (minute * MATCH_CLOCK_SECONDS) / 90,
  homeScore,
  awayScore,
  possession: "home",
  ball: { x: 50, y: 50 },
  highlight: { teamSide: "home" },
  ...extra,
});
const played = (homeScore, awayScore, event) => ({ snapshot: frame(homeScore, awayScore, 0), event: { event } });

test("S15: a frame is rolled again only when it would break the promise", () => {
  const run = (latest, rolls) => {
    let used = 0;
    const result = playAssuredFrame(latest, "home", (offset) => {
      used += 1;
      return rolls[Math.min(offset, rolls.length - 1)];
    });
    return { score: `${result.snapshot.homeScore}-${result.snapshot.awayScore}`, used };
  };
  const { GOAL, GOALKEEPER_SAVE, PASS } = EMatchEvent;
  // The other side may score only when the lead survives it.
  assert.deepEqual(run(frame(1, 0, 20), [played(1, 1, GOAL), played(1, 0, GOALKEEPER_SAVE)]), { score: "1-0", used: 2 });
  assert.deepEqual(run(frame(2, 0, 20), [played(2, 1, GOAL)]), { score: "2-1", used: 1 });
  // A save early in the match stands; late in a match not being won it is rolled again.
  assert.equal(run(frame(0, 0, 20), [played(0, 0, GOALKEEPER_SAVE), played(1, 0, GOAL)]).score, "0-0");
  assert.equal(run(frame(0, 0, 60), [played(0, 0, GOALKEEPER_SAVE), played(1, 0, GOAL)]).score, "1-0");
  // Already ahead: nothing is touched.
  assert.deepEqual(run(frame(1, 0, 85), [played(1, 0, PASS)]), { score: "1-0", used: 1 });
});

test("S15: full time waits for the winning goal, not for ever", () => {
  assert.equal(holdsFullTime(frame(0, 0, 90), "home"), true);
  assert.equal(holdsFullTime(frame(1, 0, 90), "home"), false);
  assert.equal(holdsFullTime(frame(0, 0, 90), null), false);
  assert.equal(holdsFullTime(frame(0, 0, 90, { tick: ASSURED_WIN_BALANCE.holdUntilTick }), "home"), false);
});

test("S15: the assured side wins whole matches, even as the weaker team, and replays the same", () => {
  let last = null;
  for (const [level, simulationSeed] of [[62, 11], [62, 12], [40, 13], [40, 14]]) {
    const replay = {
      ...createSimReplay({
        home: createSimTeam({ teamId: 1, firstPlayerId: 100, seed: simulationSeed, level }),
        away: createSimTeam({ teamId: 2, firstPlayerId: 300, seed: simulationSeed + 50, level: 44 }),
        simulationSeed,
      }),
      assuredWin: "home",
    };
    let end = null;
    const result = replayMatch(replay, { keepTimeline: false, onFrame: (snapshot) => (end = snapshot) });
    assert.ok(result.finished);
    assert.ok(end.homeScore > end.awayScore, `level ${level}, seed ${simulationSeed}: ${end.homeScore}-${end.awayScore}`);
    last = { replay, hashes: result.frameHashes };
  }
  assert.deepEqual(replayMatch(last.replay, { keepTimeline: false }).frameHashes, last.hashes);
});
