const path = require("node:path");
process.env.NODE_PATH = path.resolve(__dirname, "..");
require("node:module").Module._initPaths();
require("reflect-metadata");
require("ts-node/register");

const test = require("node:test");
const assert = require("node:assert/strict");
const {
  GROWTH_STAT_KEYS,
  PLAYER_PROGRESS_BALANCE,
  applyGrowth,
  computeMatchExp,
  computeOvr,
  getEarnedStatPoints,
  getExpForNextLevel,
  getLevelForExp,
  getLevelProgress,
  getMaxTotalExp,
  getOvrWeights,
  getTotalExpForLevel,
  growStats,
  planStatGrowth,
} = require("../src/modules/player/player-progress.util.ts");
const { MatchService } = require("../src/modules/match/match.service.ts");
const { EMatchEvent } = require("../src/modules/match/enums");

const POSITIONS = ["GK", "LB", "CB", "CDM", "CM", "LCM", "CAM", "LM", "LW", "SS", "ST"];
const flat = (value) => Object.fromEntries(GROWTH_STAT_KEYS.map((key) => [key, value]));
const points = (growth) => Object.values(growth).reduce((sum, value) => sum + value, 0);

// --- L1–L3: level curve ------------------------------------------------------

test("L1–L3: the curve rises per level and reaches 30 after ~6 900 EXP", () => {
  assert.equal(getExpForNextLevel(1), 38);
  assert.equal(getExpForNextLevel(29), 514);
  assert.equal(getExpForNextLevel(30), 0);
  for (let level = 2; level < 30; level += 1) {
    assert.ok(getExpForNextLevel(level) > getExpForNextLevel(level - 1));
  }
  assert.equal(getTotalExpForLevel(10), 716);
  assert.equal(getTotalExpForLevel(20), 2832);
  assert.equal(getMaxTotalExp(), 6918);
  assert.equal(getLevelForExp(0), 1);
  assert.equal(getLevelForExp(37), 1);
  assert.equal(getLevelForExp(38), 2);
  assert.equal(getLevelForExp(716), 10);
  assert.equal(getLevelForExp(99999), 30);
  const max = getLevelProgress(99999);
  assert.equal(max.isMax, true);
  assert.equal(max.totalExp, 6918);
  const mid = getLevelProgress(720);
  assert.equal(mid.level, 10);
  assert.equal(mid.expInLevel, 4);
  assert.equal(mid.expToNextLevel, getExpForNextLevel(10));
});

// --- G1–G4: +10 OVR at level 30 --------------------------------------------

test("G1: OVR weights of every position add up to 1", () => {
  POSITIONS.forEach((position) => {
    const sum = Object.values(getOvrWeights(position)).reduce((total, value) => total + value, 0);
    assert.ok(Math.abs(sum - 1) < 1e-9, `${position} ${sum}`);
  });
});

test("G2/G4: every position gains exactly +10 OVR from level 1 to 30", () => {
  POSITIONS.forEach((position, index) => {
    const base = flat(62 + index);
    const { growth } = growStats({ base, position, growth: null, fromLevel: 1, toLevel: 30, seed: 11 + index });
    const gain = computeOvr(applyGrowth(base, growth), position) - computeOvr(base, position);
    assert.ok(Math.abs(gain - 10) < 1e-9, `${position} gained ${gain}`);
  });
});

test("G4: levelling one level at a time or all at once gives the same points, OVR rises steadily", () => {
  const base = flat(70);
  const position = "ST";
  const once = growStats({ base, position, growth: null, fromLevel: 1, toLevel: 30, seed: 5 });
  let growth = null;
  let previousGain = 0;
  for (let level = 2; level <= 30; level += 1) {
    growth = growStats({ base, position, growth, fromLevel: level - 1, toLevel: level, seed: 5 }).growth;
    const gain = computeOvr(applyGrowth(base, growth), position) - computeOvr(base, position);
    const expected = (10 * (level - 1)) / 29;
    assert.ok(gain >= previousGain, `level ${level} OVR went down`);
    assert.ok(Math.abs(gain - expected) < 1.1, `level ${level}: +${gain.toFixed(2)} vs ~${expected.toFixed(2)}`);
    previousGain = gain;
  }
  assert.equal(points(growth), points(once.growth));
  assert.deepEqual(growth, planStatGrowth(base, position));
});

test("G3: stats never pass 99 and the OVR still gains ~10 when some stats are near the cap", () => {
  const base = { ...flat(70), finish: 95, attackAwareness: 97, speed: 99 };
  const { growth } = growStats({ base, position: "ST", growth: null, fromLevel: 1, toLevel: 30, seed: 3 });
  const grown = applyGrowth(base, growth);
  GROWTH_STAT_KEYS.forEach((key) => assert.ok(grown[key] <= 99, `${key} ${grown[key]}`));
  const gain = computeOvr(grown, "ST") - computeOvr(base, "ST");
  assert.ok(Math.abs(gain - 10) < 0.35, `gained ${gain}`);
  assert.equal(grown.speed, 99);
});

test("G5: growth order differs between players but heavier stats grow sooner on average", () => {
  const base = flat(70);
  const weights = getOvrWeights("ST");
  const keys = Object.keys(weights).sort((left, right) => weights[right] - weights[left]);
  const heaviest = keys[0];
  const lightest = keys[keys.length - 1];
  let heavy = 0;
  let light = 0;
  const shapes = new Set();
  for (let seed = 1; seed <= 200; seed += 1) {
    const { growth } = growStats({ base, position: "ST", growth: null, fromLevel: 1, toLevel: 10, seed });
    heavy += growth[heaviest] ?? 0;
    light += growth[lightest] ?? 0;
    shapes.add(JSON.stringify(growth));
  }
  assert.ok(shapes.size > 20, `only ${shapes.size} different growth shapes`);
  assert.ok(heavy > light, `${heaviest} ${heavy} vs ${lightest} ${light}`);
  // Non-position stats never grow (a striker's keeper stats stay as they are).
  const { growth } = growStats({ base, position: "ST", growth: null, fromLevel: 1, toLevel: 30, seed: 9 });
  assert.equal(growth.gkReflex ?? 0, 0);
});

// --- X1–X7: EXP of a match -------------------------------------------------

test("X1–X7: result, goals and clean sheets raise EXP; bench gets little; spread is ±10 %", () => {
  const base = { played: true, goals: 0, assists: 0, saves: 0, cleanSheet: false, position: "CM", seed: 1 };
  const win = computeMatchExp({ ...base, result: "win" });
  const draw = computeMatchExp({ ...base, result: "draw" });
  const loss = computeMatchExp({ ...base, result: "loss" });
  assert.ok(win > draw && draw > loss, `${win} ${draw} ${loss}`);
  assert.ok(computeMatchExp({ ...base, result: "loss", goals: 2 }) > loss + 30);
  assert.ok(computeMatchExp({ ...base, result: "loss", played: false }) < 20);
  const keeper = { ...base, position: "GK", result: "draw" };
  assert.ok(computeMatchExp({ ...keeper, cleanSheet: true }) > computeMatchExp(keeper));
  assert.ok(computeMatchExp({ ...keeper, saves: 50 }) <= Math.round((65 + 15) * 1.1));
  for (let seed = 1; seed <= 300; seed += 1) {
    const value = computeMatchExp({ ...base, result: "win", seed });
    assert.ok(value >= 72 && value <= 88, `${value}`);
  }
  assert.equal(PLAYER_PROGRESS_BALANCE.maxLevel, 30);
});

// --- Awarding: user teams only, once per run --------------------------------

function fakeRepository() {
  const template = (id, position) => ({
    id,
    name: `P${id}`,
    positions: [{ position }],
    lowPass: 70, loftedPass: 70, vision: 70, finish: 70, tackle: 70, balance: 70, dribbling: 70,
    acceleration: 70, speed: 70, stamina: 70, gkKeeping: 70, gkReflex: 70, gkDiving: 70, gkReach: 70,
    heading: 70, jumping: 70, kickingPower: 70, attackAwareness: 70, defenseAwareness: 70,
  });
  const owned = (id, userId, playerId, position, exp = 0) => ({
    id, userId, playerId, exp, level: 1, statGrowth: null, positions: [{ position }],
    bonusAttack: 0, bonusDefense: 0, bonusAgility: 0, bonusPass: 0, bonusGoalkeeping: 0,
  });
  const state = {
    squads: {
      10: [owned(1, 10, 101, "ST", 700), owned(2, 10, 102, "GK"), owned(3, 10, 103, "CB")],
      20: [owned(4, 20, 104, "ST")],
    },
    templates: new Map([[101, template(101, "ST")], [102, template(102, "GK")], [103, template(103, "CB")], [104, template(104, "ST")]]),
    awards: [],
    saves: 0,
  };
  const teams = { 1: { id: 1, userId: 10, type: 1 }, 2: { id: 2, userId: 20, type: 2 } };
  return {
    state,
    findMatchById: async () => ({ id: 77, homeTeamId: 1, awayTeamId: 2, homeTeam: teams[1], awayTeam: teams[2] }),
    findTeamById: async (id) => teams[id] ?? null,
    findExpAwards: async (matchId, runId) => state.awards.filter((row) => row.matchId === matchId && row.runId === runId),
    getUserPlayersByUserId: async (userId) => state.squads[userId] ?? [],
    getPlayersByIds: async (ids) => ids.map((id) => state.templates.get(id)).filter(Boolean),
    saveExpAwards: async (awards, players) => {
      if (state.awards.some((row) => awards.some((award) => award.matchId === row.matchId && award.runId === row.runId && award.userPlayerId === row.userPlayerId))) {
        return false;
      }
      state.saves += 1;
      state.awards.push(...awards);
      players.forEach((update) => {
        const player = Object.values(state.squads).flat().find((item) => item.id === update.id);
        const { totals, ...progress } = update;
        Object.assign(player, progress);
        // The database adds them to what is there (MatchRepository.saveExpAwards).
        Object.entries(totals).forEach(([key, value]) => (player[key] = (player[key] ?? 0) + value));
      });
      return true;
    },
  };
}

test("awarding: only the user team, once per run, levels up and gives points to spend", async () => {
  const repository = fakeRepository();
  const service = new MatchService(repository, {}, {}, {});
  const tally = (extra) => ({ goals: 0, assists: 0, passes: 0, passesCompleted: 0, dribbles: 0, saves: 0, ...extra });
  const snapshot = {
    homeScore: 1,
    awayScore: 0,
    homePlayers: [{ userPlayerId: 1 }, { userPlayerId: 2 }],
    awayPlayers: [{ userPlayerId: 4 }],
    // logic.md 22.2: the CB (3) made the pass for the goal and was sent off later.
    matchStats: {
      players: {
        1: tally({ goals: 1, passes: 6, passesCompleted: 4, dribbles: 2 }),
        2: tally({ saves: 1 }),
        3: tally({ assists: 1, passes: 9, passesCompleted: 8 }),
        4: tally({ goals: 0, passes: 5 }),
      },
    },
  };
  const first = await service.awardPlayerExp(77, "run-a", snapshot);
  assert.deepEqual(first.map((row) => row.userPlayerId).sort(), [1, 2, 3]);
  const striker = first.find((row) => row.userPlayerId === 1);
  assert.ok(striker.expGained >= Math.round((50 + 30 + 20) * 0.9), `striker got ${striker.expGained}`);
  assert.equal(striker.levelBefore, 1);
  assert.ok(striker.levelAfter >= 10, `700 + EXP reaches level 10, got ${striker.levelAfter}`);
  assert.equal(striker.statGains, null);
  assert.equal(striker.pointsGained, getEarnedStatPoints({ base: flat(70), position: "ST" }, striker.levelAfter));
  assert.ok(striker.pointsGained > 0);
  const stored = repository.state.squads[10].find((item) => item.id === 1);
  assert.equal(stored.level, striker.levelAfter);
  assert.equal(stored.statGrowth, null, "the stats wait for the manager");
  // Keeper: played, win, one save, clean sheet.
  const keeper = first.find((row) => row.userPlayerId === 2);
  assert.ok(keeper.expGained >= Math.round((50 + 30 + 3 + 20) * 0.9), `keeper got ${keeper.expGained}`);
  // The CB is not in the final snapshot but made the assist: he played, and kept a clean sheet.
  const defender = first.find((row) => row.userPlayerId === 3);
  assert.ok(defender.expGained >= Math.round((50 + 30 + 12 + 12) * 0.9), `defender got ${defender.expGained}`);
  // The BOT team's striker gets nothing.
  assert.equal(repository.state.squads[20][0].exp, 0);

  // TK6: what he did joins his totals; a BOT player keeps none.
  const totalsOf = (id) => {
    const { goals, assists, passes, passesCompleted, dribbles } = Object.values(repository.state.squads).flat().find((item) => item.id === id);
    return [goals, assists, passes, passesCompleted, dribbles];
  };
  assert.deepEqual(totalsOf(1), [1, 0, 6, 4, 2]);
  assert.deepEqual(totalsOf(3), [0, 1, 9, 8, 0]);
  assert.deepEqual(totalsOf(4), [undefined, undefined, undefined, undefined, undefined]);

  const expAfterFirst = repository.state.squads[10].map((item) => item.exp);
  const again = await service.awardPlayerExp(77, "run-a", snapshot);
  assert.equal(repository.state.saves, 1);
  assert.deepEqual(totalsOf(1), [1, 0, 6, 4, 2], "a run is counted once");
  assert.deepEqual(repository.state.squads[10].map((item) => item.exp), expAfterFirst);
  assert.deepEqual(
    again.map((row) => [row.userPlayerId, row.expGained]).sort(),
    first.map((row) => [row.userPlayerId, row.expGained]).sort(),
  );

  // A replay of the stage is a new run and earns EXP again.
  await service.awardPlayerExp(77, "run-b", snapshot);
  assert.equal(repository.state.saves, 2);
  assert.deepEqual(totalsOf(1), [2, 0, 12, 8, 4]);
});

test("TK8: a match counts for the XI and the bench, not for the youth team", async () => {
  const repository = fakeRepository();
  const { state } = repository;
  // 1 stays on the pitch, 2 goes off for 3, 5 stays on the bench, 6 is in the
  // youth team. 7 is a better version of the footballer on the bench (6.5 S5).
  const copy = (id, playerId, exp) => ({ ...state.squads[10][2], id, playerId, exp });
  state.squads[10].push(copy(5, 105, 0), copy(6, 106, 0), copy(7, 107, 0));
  [105, 106, 107].forEach((id) => state.templates.set(id, { ...state.templates.get(103), id, name: `P${id}` }));
  state.templates.get(105).identityKey = "same";
  Object.assign(state.templates.get(107), { identityKey: "same", tackle: 90, defenseAwareness: 90 });
  const service = new MatchService(repository, {}, {}, {});
  const snapshot = {
    homeScore: 0,
    awayScore: 0,
    second: 240,
    homePlayers: [{ userPlayerId: 1 }, { userPlayerId: 3 }],
    awayPlayers: [{ userPlayerId: 4 }],
    substitutions: {
      home: { bench: [{ userPlayerId: 5 }], off: [{ userPlayerId: 2 }], made: [{ offId: 2, onId: 3, second: 120 }] },
      away: { bench: [], off: [], made: [] },
    },
  };
  const matchesOf = () => Object.fromEntries(Object.values(state.squads).flat().map((item) => [item.id, item.matches]));
  await service.awardPlayerExp(77, "run-a", snapshot);
  assert.deepEqual(matchesOf(), { 1: 1, 2: 1, 3: 1, 4: undefined, 5: 1, 6: 0, 7: undefined });
  await service.awardPlayerExp(77, "run-a", snapshot);
  assert.equal(matchesOf()[5], 1, "a run is counted once");
  await service.awardPlayerExp(77, "run-b", snapshot);
  assert.equal(matchesOf()[5], 2);
});
