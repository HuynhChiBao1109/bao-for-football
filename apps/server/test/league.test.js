/**
 * logic.md 1.11: the league. Pure rules, and the service with a repository that
 * lives in memory: no database.
 * Run: node --test test/league.test.js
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
const { LEAGUE_ROUNDS, getLeagueClubSpecs, getNextDivision, getStarterClubSpecs, resolveOutcome } = src(
  "modules/league/league.config.ts",
);
const { buildDoubleRoundRobin } = src("modules/league/league-schedule.util.ts");
const { buildLeagueTable, getForm } = src("modules/league/league-table.util.ts");
const { getExpectedGoals, simulateLeagueMatch } = src("modules/league/league-match.util.ts");
const { LeagueService } = src("modules/league/league.service.ts");
const { MatchService } = src("modules/match/match.service.ts");
const { generateTeamRoster } = src("modules/campain/generated-team.util.ts");
const { ETeamFormation } = src("modules/team/enums/team-formation.enum.ts");
const { STARTER_CLUBS } = src("modules/team/starter-squad.config.ts");
const { buildStarterClubRoster } = src("modules/campain/starter-club-roster.util.ts");
const { computeOvr } = src("modules/player/player-progress.util.ts");
const { normalizeLeague } = src("database/migrations/migrate.js");
const { createSimRandom } = src("modules/match/simulation-lab/sim-roster.ts");

const DIVISIONS = [0, 1, 2, 3, 4, 5];
const range = (from, to) => Array.from({ length: to - from + 1 }, (_, index) => from + index);
const fixture = (round, homeClubId, awayClubId, homeScore, awayScore) => ({
  round, homeClubId, awayClubId, homeScore, awayScore,
});

test("LG2: 38 rounds, everybody once a round, every pair at home and away", () => {
  const clubs = range(1, 20);
  const schedule = buildDoubleRoundRobin(clubs);
  assert.equal(LEAGUE_ROUNDS, 38);
  assert.equal(schedule.length, 380);
  const venues = new Map(clubs.map((club) => [club, []]));
  for (const round of range(1, 38)) {
    const matches = schedule.filter((item) => item.round === round);
    assert.equal(matches.length, 10);
    assert.equal(new Set(matches.flatMap((item) => [item.home, item.away])).size, 20);
    matches.forEach((item) => {
      venues.get(item.home).push("H");
      venues.get(item.away).push("A");
    });
  }
  assert.equal(new Set(schedule.map((item) => `${item.home}-${item.away}`)).size, 380);
  venues.forEach((list) => {
    assert.equal(list.filter((venue) => venue === "H").length, 19);
    for (const leg of [list.slice(0, 19), list.slice(19)]) assert.doesNotMatch(leg.join(""), /HHH|AAA/);
  });
});

test("LG3: a win is 3 points, a draw 1, a defeat 0", () => {
  const table = buildLeagueTable([1, 2, 3], [fixture(1, 1, 2, 2, 0), fixture(2, 2, 3, 1, 1), fixture(3, 3, 1, null, null)], 1);
  assert.deepEqual(
    table.map((row) => [row.clubId, row.rank, row.played, row.won, row.drawn, row.lost, row.goalsFor, row.goalsAgainst, row.points]),
    [
      [1, 1, 1, 1, 0, 0, 2, 0, 3],
      [3, 2, 1, 0, 1, 0, 1, 1, 1],
      [2, 3, 2, 0, 1, 1, 1, 3, 1],
    ],
  );
  assert.deepEqual(getForm(2, [fixture(2, 2, 3, 1, 1), fixture(1, 1, 2, 2, 0)]), ["loss", "draw"]);
});

test("LG4: goal difference, goals scored, the matches between them, then a lot that stays", () => {
  const first = (fixtures, clubs = [1, 2, 3, 4], seed = 7) => buildLeagueTable(clubs, fixtures, seed)[0].clubId;
  assert.equal(first([fixture(1, 1, 3, 1, 0), fixture(1, 2, 4, 3, 0)]), 2, "goal difference");
  assert.equal(first([fixture(1, 1, 3, 1, 0), fixture(1, 2, 4, 3, 2)]), 2, "goals scored");
  // 1 and 2 both end on 3 points and 2-2; 2 beat 1 when they met.
  assert.equal(first([fixture(1, 2, 1, 1, 0), fixture(2, 1, 3, 2, 1), fixture(2, 4, 2, 2, 1)], [1, 2]), 2);
  const lots = range(1, 30).map((seed) => first([], [1, 2, 3, 4], seed));
  assert.deepEqual(lots, range(1, 30).map((seed) => first([], [1, 2, 3, 4], seed)));
  assert.ok(new Set(lots).size > 1, "another season, another lot");
});

test("LG10: first goes up, last goes down, the ends of the ladder hold", () => {
  assert.equal(resolveOutcome(6, 1), "promoted");
  assert.equal(resolveOutcome(6, 20), "stayed");
  assert.equal(resolveOutcome(5, 20), "relegated");
  assert.equal(resolveOutcome(4, 20), "relegated");
  assert.equal(resolveOutcome(3, 2), "stayed");
  assert.equal(resolveOutcome(0, 1), "champion");
  assert.equal(resolveOutcome(0, 20), "relegated");
  assert.equal(getNextDivision(6, "promoted"), 5);
  assert.equal(getNextDivision(5, "relegated"), 6);
  assert.equal(getNextDivision(1, "promoted"), 0);
  assert.equal(getNextDivision(0, "champion"), 0);
  assert.equal(getNextDivision(0, "relegated"), 1);
  assert.equal(getNextDivision(6, "stayed"), 6);
});

test("LG9: nineteen clubs a division, no name twice, stronger with every division", () => {
  const all = DIVISIONS.map((division) => getLeagueClubSpecs(division));
  assert.ok(all.every((clubs) => clubs.length === 19));
  for (const field of ["key", "name", "seed"]) {
    assert.equal(new Set(all.flat().map((club) => club[field])).size, 114, field);
  }
  const mean = (clubs) => clubs.reduce((sum, club) => sum + club.spec.strength, 0) / clubs.length;
  all.slice(1).forEach((clubs, index) => assert.ok(mean(clubs) < mean(all[index])));
  assert.deepEqual([all[5][0].spec.strength, all[5][18].spec.strength], [53, 65]);
  all.forEach((clubs) => assert.equal(new Set(clubs.map((club) => club.imgUrl)).size, 19, "every club its own crest"));
  all.flat().forEach((club) => assert.deepEqual([club.spec.stars, club.spec.formation], [[], null]));
});

/** The template players of the default clubs, as the database holds them. */
const camel = (row) =>
  Object.fromEntries(Object.entries(row).map(([key, value]) => [key.replace(/_([a-z])/g, (_, letter) => letter.toUpperCase()), value]));
const starterPlayers = normalizeLeague(
  JSON.parse(fs.readFileSync(path.join(root, "src/database/migrations/starter_clubs.json"), "utf8"))[0],
).clubs.flatMap((club, clubIndex) =>
  club.players.map((player, index) => ({
    ...camel(player), id: clubIndex * 20 + index + 1, clubId: clubIndex + 1, club: { slug: club.slug }, skills: [],
  })),
);

test("LG9: division 6 is the nineteen default clubs the user did not choose", () => {
  for (const [index, club] of STARTER_CLUBS.entries()) {
    const names = getStarterClubSpecs({ id: 1, imgUrl: `/crests/${club.crest}.svg` }).map((spec) => spec.name);
    assert.deepEqual(names, STARTER_CLUBS.filter((_, other) => other !== index).map((item) => item.name));
  }
  const older = getStarterClubSpecs({ id: 7, imgUrl: null });
  assert.equal(older.length, 19, "a club without a default crest");
  assert.deepEqual(older, getStarterClubSpecs({ id: 7, imgUrl: null }));
});

test("LG9: a default club plays with its own 20 players, their stats as on the card", () => {
  for (const club of STARTER_CLUBS) {
    const players = starterPlayers.filter((player) => player.club.slug === club.slug);
    const roster = buildStarterClubRoster({ generatedTeamId: 3, teamId: 9, players });
    assert.equal(roster.length, 20);
    assert.deepEqual(roster.map((player) => player.name).sort(), players.map((player) => player.name).sort());
    assert.ok(roster.slice(0, 11).every((player) => player.savedSlotId) && roster.slice(11).every((player) => !player.savedSlotId));
    assert.equal(new Set(roster.map((player) => player.userPlayerId)).size, 20);
    for (const player of roster) {
      const card = players.find((item) => item.id === player.playerId);
      for (const key of ["finish", "tackle", "speed", "vision", "gkReflex"]) assert.equal(player.stats[key], card[key], key);
      const overall = Math.round(computeOvr(player.stats, player.positions[0].position));
      assert.ok(overall >= 60 && overall <= 65, `${player.name} ${overall}`);
    }
  }
});

const makeTeam = (strength, id) => ({
  strength,
  players: generateTeamRoster({
    generatedTeamId: id,
    teamId: id,
    seed: 1000 + id,
    spec: { strength, countrySlug: null, formation: null, stars: [], coachStyle: null },
    formation: ETeamFormation.F433,
  }),
});

test("LG7, LG8: machine matches follow the strength; the goals belong to players of the side", () => {
  const [strong, weak] = [makeTeam(62, 1), makeTeam(52, 2)];
  const play = (seed) => simulateLeagueMatch(strong, weak, createSimRandom(seed));
  assert.deepEqual(play(5), play(5));

  const count = 4000;
  const matches = range(1, count).map(play);
  const expected = getExpectedGoals(62, 52);
  const mean = (side) => matches.reduce((sum, match) => sum + match[side], 0) / count;
  assert.ok(Math.abs(mean("homeScore") - expected.home) < 0.1, `home ${mean("homeScore")}`);
  assert.ok(Math.abs(mean("awayScore") - expected.away) < 0.1, `away ${mean("awayScore")}`);
  assert.deepEqual(getExpectedGoals(52, 62), { home: expected.away, away: expected.home });
  assert.ok(matches.some((match) => match.homeScore < match.awayScore), "the weaker club can win");

  const goals = matches.flatMap((match) => match.goals);
  matches.forEach((match) => {
    assert.equal(match.goals.filter((goal) => goal.side === "home").length, match.homeScore);
    assert.equal(match.goals.filter((goal) => goal.side === "away").length, match.awayScore);
  });
  goals.forEach((goal) => {
    const { players } = goal.side === "home" ? strong : weak;
    const has = (id, name) => players.some((player) => player.userPlayerId === id && player.name === name);
    assert.ok(has(goal.playerId, goal.name));
    assert.notEqual(goal.assistId, goal.playerId);
    if (goal.assistId != null) assert.ok(has(goal.assistId, goal.assistName));
    assert.match(goal.minute, /^([1-9]|[1-8]\d|90|90\+[1-4])$/);
  });
  const assisted = goals.filter((goal) => goal.assistId != null).length / goals.length;
  assert.ok(Math.abs(assisted - 0.83) < 0.03, `assisted ${assisted}`);
});

// ─── The service ─────────────────────────────────────────────────────────────

const USER = { id: 7 };
const USER_TEAM = 1;

/** The tables of LG11 in memory, with the same methods as LeagueRepository. */
function createWorld() {
  const teams = new Map([[USER_TEAM, { id: USER_TEAM, userId: USER.id, teamName: "My club", imgUrl: "/crests/iron-lion.svg" }]]);
  const generated = new Map();
  const [seasons, clubs, fixtures, matches] = [[], [], [], new Map()];
  const stats = new Map();
  const trimmed = [];
  const copy = (value) => (value ? { ...value } : null);
  const withSeason = (row) => (row ? { ...row, season: copy(seasons.find((item) => item.id === row.seasonId)) } : null);
  const repository = {
    findTeam: async (id) => copy(teams.get(Number(id))),
    findTeams: async (ids) => ids.map((id) => copy(teams.get(Number(id)))),
    findGeneratedTeams: async (ids) => [...generated.values()].filter((item) => ids.includes(item.teamId)),
    findPlayersOfClubs: async (slugs) => starterPlayers.filter((player) => slugs.includes(player.club.slug)),
    findSeasons: async (teamId) =>
      seasons.filter((item) => item.teamId === teamId).sort((a, b) => b.number - a.number).map(copy),
    findSeason: async (id) => copy(seasons.find((item) => item.id === id)),
    findClubs: async (seasonId) =>
      clubs.filter((item) => item.seasonId === seasonId).map((item) => ({ ...item, team: teams.get(item.teamId) })),
    findUserClubs: async (ids) => clubs.filter((item) => item.isUser && ids.includes(item.seasonId)),
    findFixtures: async (seasonId) => fixtures.filter((item) => item.seasonId === seasonId).map(copy),
    findRound: async (seasonId, round) =>
      fixtures.filter((item) => item.seasonId === seasonId && item.round === round).map(copy),
    findFixture: async (id) => withSeason(fixtures.find((item) => item.id === id)),
    findFixtureByMatch: async (id) => withSeason(fixtures.find((item) => item.matchId === Number(id))),
    findMatch: async (id) => copy(matches.get(Number(id))),
    findTopPlayers: async (seasonId, by, take) =>
      [...stats.values()]
        .filter((item) => item.seasonId === seasonId && item[by])
        .sort((a, b) => b[by] - a[by])
        .slice(0, take),
    createSeason: async (input) => {
      const season = {
        id: seasons.length + 1, teamId: input.teamId, number: input.number, division: input.division, seed: input.seed,
        status: "active", currentRound: 1, finalRank: null, outcome: null,
      };
      seasons.push(season);
      const created = input.clubs.map((club, index) => ({
        ...club, id: season.id * 100 + index, seasonId: season.id, rank: 0, played: 0, won: 0, drawn: 0, lost: 0,
        goalsFor: 0, goalsAgainst: 0, points: 0,
      }));
      input.rank(created.map((club) => club.id)).forEach(({ clubId, rank }) => {
        created.find((club) => club.id === clubId).rank = rank;
      });
      clubs.push(...created);
      input.schedule.forEach(({ round, home, away }) =>
        fixtures.push({
          id: fixtures.length + 1, seasonId: season.id, round, homeClubId: created[home].id, awayClubId: created[away].id,
          homeScore: null, awayScore: null, goals: null, matchId: null,
        }),
      );
    },
    attachMatch: async (id, matchId) => {
      const row = fixtures.find((item) => item.id === id);
      if (row.matchId != null) return false;
      row.matchId = matchId;
      return true;
    },
    recordRound: async (seasonId, build) => {
      const season = seasons.find((item) => item.id === seasonId);
      const record = build(copy(season));
      if (!record) return false;
      record.results.forEach(({ id, ...result }) => Object.assign(fixtures.find((item) => item.id === id), result));
      record.gains.forEach((gain) => {
        const row = stats.get(`${seasonId}:${gain.playerId}`) ?? { ...gain, seasonId, goals: 0, assists: 0 };
        stats.set(`${seasonId}:${gain.playerId}`, {
          ...row, goals: row.goals + gain.goals, assists: row.assists + gain.assists,
        });
      });
      record.table.forEach(({ clubId, ...row }) => Object.assign(clubs.find((item) => item.id === clubId), row));
      Object.assign(
        season,
        "round" in record.next ? { currentRound: record.next.round } : { status: "finished", ...record.next },
      );
      return true;
    },
    trimMatches: async (seasonId, keep) => trimmed.push(keep),
  };
  const campain = {
    ensureGeneratedTeam: async (input) => {
      if (!generated.has(input.key)) {
        const id = generated.size + 1;
        teams.set(100 + id, { id: 100 + id, userId: null, teamName: input.name, imgUrl: input.imgUrl, formation: ETeamFormation.F433 });
        generated.set(input.key, { ...input, id, teamId: 100 + id, strength: input.spec.strength });
      }
      return generated.get(input.key);
    },
  };
  const service = new LeagueService(repository, campain);
  /** The user's match of the current round ends with this score, from his side. */
  const finish = async (own, other, status = "finished") => {
    const { season } = await service.getLeague(USER_TEAM, USER);
    const isHome = season.next.home.isUser;
    const goal = { side: isHome ? "home" : "away", minute: "10", playerId: 900, name: "Steven", assistId: 901, assistName: "Ryan" };
    const matchId = 5000 + season.next.id;
    matches.set(matchId, {
      id: matchId, status, homeScore: isHome ? own : other, awayScore: isHome ? other : own,
      latestSnapshot: { matchStats: { goals: Array.from({ length: own }, () => goal) } },
    });
    await repository.attachMatch(season.next.id, matchId);
    return matchId;
  };
  return { service, repository, campain, seasons, clubs, fixtures, matches, stats, generated, trimmed, finish };
}

test("LG1, LG2: joining makes a season of division 6 with every round and the next opponent", async () => {
  const world = createWorld();
  const before = await world.service.getLeague(USER_TEAM, USER);
  assert.deepEqual(before, { season: null, nextSeason: { number: 1, division: 6 }, history: [] });

  const { season, nextSeason } = await world.service.startSeason(USER_TEAM, USER);
  assert.equal(nextSeason, null);
  assert.deepEqual([season.number, season.division, season.status, season.currentRound, season.rounds], [1, 6, "active", 1, 38]);
  assert.ok(season.table.every((row) => row.isUser || STARTER_CLUBS.some((club) => club.name === row.name && club.crest !== "iron-lion")));
  assert.equal(world.fixtures.length, 380);
  assert.equal(season.table.length, 20);
  assert.deepEqual(season.table.map((row) => row.rank), range(1, 20));
  assert.equal(season.table.filter((row) => row.isUser).length, 1);
  assert.deepEqual(season.fixtures.map((item) => item.round), range(1, 38));
  assert.ok(season.fixtures.every((item) => item.home.isUser !== item.away.isUser && item.status === "scheduled"));
  assert.equal(season.next.id, season.fixtures[0].id);
  assert.ok([season.next.home, season.next.away].find((club) => !club.isUser).rating > 40);

  // Pressed again: the running season stays.
  const again = await world.service.startSeason(USER_TEAM, USER);
  assert.equal(again.season.id, season.id);
  assert.equal(world.seasons.length, 1);
  await assert.rejects(world.service.getLeague(USER_TEAM, { id: 8 }), /không phải đội của bạn/);
});

test("LG5, LG6: only the user's fixture of the current round can be played", async () => {
  const world = createWorld();
  const { season } = await world.service.startSeason(USER_TEAM, USER);
  const open = await world.service.openFixture(season.next.id, USER);
  assert.deepEqual([open.homeTeam.id, open.awayTeam.id], [season.next.home.teamId, season.next.away.teamId]);
  const others = world.fixtures.find((item) => item.round === 1 && item.id !== season.next.id);
  await assert.rejects(world.service.openFixture(others.id, USER), /không phải trận của đội bạn/);
  await assert.rejects(world.service.openFixture(season.fixtures[1].id, USER), /Chưa tới vòng/);
  await assert.rejects(world.service.openFixture(season.next.id, { id: 8 }), /không phải đội của bạn/);
  await world.service.settleMatch(await world.finish(1, 0));
  await assert.rejects(world.service.openFixture(season.next.id, USER), /đã đá xong/);
});

test("LG5: the round is written once, with the nine other matches, the table and the players", async () => {
  const world = createWorld();
  await world.service.startSeason(USER_TEAM, USER);
  const running = await world.finish(2, 0, "in_progress");
  assert.equal(await world.service.settleMatch(running), null, "not over yet");
  assert.equal((await world.service.getMatchContext(running)).completion, null);

  world.matches.get(running).status = "finished";
  const completion = await world.service.settleMatch(running);
  assert.deepEqual(
    [completion.round, completion.result, completion.pointsGained, completion.points, completion.previousRank, completion.seasonFinished, completion.outcome],
    [1, "win", 3, 3, null, false, null],
  );
  const round = world.fixtures.filter((item) => item.round === 1);
  assert.ok(round.every((item) => item.homeScore != null && item.goals.length === item.homeScore + item.awayScore));
  assert.deepEqual([...world.stats.values()].find((row) => row.playerId === 900).goals, 2);
  assert.deepEqual([...world.stats.values()].find((row) => row.playerId === 901).assists, 2);
  const goals = round.reduce((sum, item) => sum + item.goals.length, 0);
  assert.equal([...world.stats.values()].reduce((sum, row) => sum + row.goals, 0), goals);

  // Told again (the app reads the match, or a second request): the same answer, nothing added.
  assert.deepEqual(await world.service.settleMatch(running), completion);
  assert.deepEqual((await world.service.getMatchContext(running)).completion, completion);
  assert.equal([...world.stats.values()].reduce((sum, row) => sum + row.goals, 0), goals);

  const { season } = await world.service.getLeague(USER_TEAM, USER);
  assert.deepEqual([season.currentRound, season.next.round], [2, 2]);
  assert.ok(season.table.every((row) => row.played === 1));
  assert.equal(season.table.find((row) => row.isUser).rank, completion.rank);
  assert.ok(season.topScorers.length <= 10 && season.topScorers.every((row) => row.goals > 0));
  const { fixtures } = await world.service.getRound(season.id, 1, USER);
  assert.equal(fixtures.length, 10);
  assert.ok(fixtures.every((item) => item.status === "finished" && item.goals));
  await assert.rejects(world.service.getRound(season.id, 39, USER), /Không có vòng/);
  assert.equal(await world.service.settleMatch(123456), null, "not a league match");
});

test("LG5: a round that could not be written when the match ended is written when the league is read", async () => {
  const world = createWorld();
  await world.service.startSeason(USER_TEAM, USER);
  await world.finish(0, 0);
  const { season } = await world.service.getLeague(USER_TEAM, USER);
  assert.equal(season.currentRound, 2);
  assert.equal(season.table.find((row) => row.isUser).points, 1);
});

test("LG10: winning everything goes up a division, losing everything goes back down", async () => {
  const world = createWorld();
  const playSeason = async (own, other) => {
    let completion;
    for (let round = 1; round <= 38; round += 1) completion = await world.service.settleMatch(await world.finish(own, other));
    return completion;
  };
  await world.service.startSeason(USER_TEAM, USER);
  const up = await playSeason(3, 0);
  assert.deepEqual([up.points, up.rank, up.seasonFinished, up.outcome, up.nextDivision], [114, 1, true, "promoted", 5]);
  const ended = await world.service.getLeague(USER_TEAM, USER);
  assert.deepEqual(ended.nextSeason, { number: 2, division: 5 });
  assert.deepEqual([ended.season.status, ended.season.next, ended.season.finalRank], ["finished", null, 1]);
  assert.equal(ended.season.topScorers[0].name, "Steven");
  assert.equal(ended.season.topScorers[0].goals, 114);
  assert.ok(ended.season.table.every((row) => row.played === 38 && row.won * 3 + row.drawn === row.points));
  assert.equal(ended.season.table.reduce((sum, row) => sum + row.goalsFor - row.goalsAgainst, 0), 0);

  const second = await world.service.startSeason(USER_TEAM, USER);
  assert.deepEqual([second.season.number, second.season.division, second.season.table.find((row) => row.isUser).points], [2, 5, 0]);
  assert.deepEqual(second.season.topScorers, []);
  const down = await playSeason(0, 4);
  assert.deepEqual([down.points, down.rank, down.outcome, down.nextDivision], [0, 20, "relegated", 6]);
  const { history, nextSeason } = await world.service.getLeague(USER_TEAM, USER);
  assert.deepEqual(nextSeason, { number: 3, division: 6 });
  assert.deepEqual(history.map((item) => [item.number, item.division, item.rank, item.points, item.outcome]), [
    [2, 5, 20, 0, "relegated"],
    [1, 6, 1, 114, "promoted"],
  ]);
});

// ─── The match ───────────────────────────────────────────────────────────────

test("LG6: a league match is not played again, any other match still is", async () => {
  const repository = { findMatchById: async (id) => ({ id, homeTeamId: null, awayTeamId: null }), findTeamById: async () => null };
  const league = { getMatchContext: async (id) => (id === 1 ? { round: 3 } : null) };
  const redis = { del: async () => undefined };
  const service = new MatchService(repository, {}, redis, {}, league);
  await assert.rejects(service.resetMatch(1), /không thể đá lại/);
  await assert.rejects(service.resetMatch(2), /missing team data/, "past the league check");
});

test("LG6: a fixture pressed twice keeps one match", async () => {
  const team = (id, userId) => ({ id, userId, teamName: `T${id}`, formation: ETeamFormation.F433 });
  const rows = new Map();
  let attached = null;
  const league = {
    openFixture: async () => ({ fixtureId: 9, matchId: attached, homeTeam: team(101, null), awayTeam: team(1, 7) }),
    // The other request was first.
    attachMatch: async () => {
      attached = 77;
      return false;
    },
  };
  rows.set(77, { id: 77, status: "in_progress", latestSnapshot: { second: 5 }, homeLineup: ["h"], awayLineup: ["a"] });
  const repository = {
    findMatchById: async (id) => rows.get(id) ?? null,
    create: async (match) => {
      rows.set(78, { ...match, id: 78 });
      return rows.get(78);
    },
    deleteById: async (id) => rows.delete(id),
  };
  const redis = { getJson: async () => null, setJson: async () => undefined, del: async () => undefined };
  const service = new MatchService(repository, {}, redis, {}, league);
  service.buildKickoffLineups = async () => ({ homeLineup: [], awayLineup: [], homeBench: [], awayBench: [] });
  service.cacheMatchRuntimeState = async () => undefined;
  const started = await service.startLeagueMatch({ id: 7 }, 9);
  assert.equal(started.matchId, "77");
  assert.deepEqual([...rows.keys()], [77]);
});
