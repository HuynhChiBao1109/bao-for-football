/**
 * logic.md 5.8 G4, G7–G9: a level gives stat points; the manager spends them
 * on the stats he wants, or lets the auto spread do it. No database.
 *
 * Run: node --test test/stat-points.test.js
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
const {
  GROWTH_STAT_KEYS,
  applyGrowth,
  autoSpendStatPoints,
  computeOvr,
  getEarnedStatPoints,
  getFreeStatPoints,
  getOvrWeights,
  getStatGrowthLimits,
  growStats,
  planStatGrowth,
  spendStatPoints,
} = src("modules/player/player-progress.util.ts");
const { PlayerService } = src("modules/player/player.service.ts");

const flat = (value) => Object.fromEntries(GROWTH_STAT_KEYS.map((key) => [key, value]));
const total = (growth) => Object.values(growth ?? {}).reduce((sum, value) => sum + value, 0);
const owner = (extra = {}) => ({ base: flat(62), position: "ST", level: 10, growth: null, ...extra });

test("G4/G7: every level gives points; what the old automatic growth used is already spent", () => {
  assert.equal(getFreeStatPoints(owner({ level: 1 })), 0);
  for (let level = 2; level <= 30; level += 1) {
    assert.ok(getEarnedStatPoints(owner(), level) > getEarnedStatPoints(owner(), level - 1), `level ${level}`);
    const { growth } = growStats({ ...owner(), fromLevel: 1, toLevel: level, seed: 3 });
    assert.equal(getFreeStatPoints(owner({ level, growth })), 0, `level ${level}`);
  }
  assert.equal(getEarnedStatPoints(owner(), 30), total(planStatGrowth(flat(62), "ST")));
});

test("G7/G8: points go where the manager wants, within what he has and what a stat can take", () => {
  const free = getFreeStatPoints(owner());
  assert.ok(free > 10);
  const spent = spendStatPoints(owner(), { finish: 3, stamina: 2, speed: 0 });
  assert.deepEqual(spent, { ok: true, growth: { finish: 3, stamina: 2 }, spent: 5 });
  assert.equal(getFreeStatPoints(owner({ growth: spent.growth })), free - 5);
  const reason = (spend, extra) => spendStatPoints(owner(extra), spend).reason;
  assert.equal(reason({ finish: 11 }), "stat_full");
  assert.equal(reason({ finish: 10, speed: 10, dribbling: 10 }), "not_enough_points");
  assert.equal(reason({ gkReflex: 1 }), "unknown_stat");
  assert.equal(reason({ __proto__x: 1 }), "unknown_stat");
  for (const bad of [{ finish: -1 }, { finish: 1.5 }, { finish: "a" }, {}]) assert.equal(reason(bad), "bad_amount");
  assert.equal(reason({ finish: 5 }, { base: { ...flat(62), finish: 96 } }), "stat_full");
  assert.equal(getStatGrowthLimits(owner({ position: "GK" })).gkReflex, 10);
  assert.equal(getStatGrowthLimits(owner({ position: "GK" })).finish, undefined);
});

test("G8: no way of spending gains more than +10 overall by level 30, even near the cap", () => {
  for (const [position, base] of [["ST", flat(62)], ["CB", flat(70)], ["GK", flat(60)], ["ST", { ...flat(70), finish: 95, speed: 99 }]]) {
    const weights = getOvrWeights(position);
    const limits = getStatGrowthLimits({ base, position });
    const player = { base, position, level: 30, growth: null };
    let left = getFreeStatPoints(player);
    const greedy = {};
    for (const key of Object.keys(limits).sort((a, b) => (weights[b] ?? 0) - (weights[a] ?? 0))) {
      greedy[key] = Math.min(left, limits[key]);
      left -= greedy[key];
    }
    const { growth } = spendStatPoints(player, greedy);
    const gain = computeOvr(applyGrowth(base, growth), position) - computeOvr(base, position);
    assert.ok(gain <= 10.35 && gain > 9.6, `${position} +${gain}`);
  }
});

test("G9: the auto spread uses every free point on the position's stats, after hand-made choices too", () => {
  const fresh = autoSpendStatPoints({ ...owner(), seed: 5 });
  assert.equal(total(fresh.gains), getFreeStatPoints(owner()));
  // For a player nobody touched it is the growth he used to get by himself.
  assert.deepEqual(fresh.growth, growStats({ ...owner(), fromLevel: 1, toLevel: 10, seed: 5 }).growth);
  const byHand = owner({ level: 30, growth: { stamina: 10, finish: 10 } });
  const { growth, gains } = autoSpendStatPoints({ ...byHand, seed: 5 });
  assert.equal(getFreeStatPoints({ ...byHand, growth }), 0);
  assert.equal(gains.stamina, undefined);
  const limits = getStatGrowthLimits(byHand);
  Object.entries(growth).forEach(([key, value]) => assert.ok(value <= limits[key], `${key} ${value}`));
});

function playerService() {
  const base = {
    lowPass: 62, loftedPass: 62, vision: 62, finish: 62, tackle: 62, balance: 62, dribbling: 62, acceleration: 62,
    speed: 62, stamina: 62, gkKeeping: 10, gkReflex: 10, gkDiving: 10, gkReach: 10, heading: 62, jumping: 62,
    kickingPower: 62, attackAwareness: 62, defenseAwareness: 62,
  };
  const template = { id: 9, name: "Hao Steven", slug: "hao-steven", season: "normal", height: 172, positions: [{ position: "ST", rating: 1 }], ...base };
  const owned = (id, level) => ({
    id, userId: 5, playerId: 9, exp: 0, level, statGrowth: null, positions: template.positions, shirtNumber: id,
    bonusAttack: 0, bonusDefense: 0, bonusAgility: 0, bonusPass: 0, bonusGoalkeeping: 0,
  });
  const squad = [owned(1, 5), owned(2, 1), owned(3, 8)];
  const repository = {
    getUserPlayersByUserId: async () => squad,
    getPlayersByIds: async () => [template],
    getUserPlayerSkills: async () => [],
    changeStatGrowth: async (userId, id, plan) => {
      const players = squad.filter((item) => item.userId === userId && (id == null || item.id === id));
      const { updates, result } = plan(players.map((item) => ({ owned: item, template })));
      updates.forEach((update) => Object.assign(squad.find((item) => item.id === update.id), update));
      return result;
    },
  };
  return { service: new PlayerService(repository), squad };
}

test("the API spends by hand, refuses what is not allowed, and spreads the whole squad at once", async () => {
  const { service, squad } = playerService();
  const user = { id: 5 };
  const [before] = await service.getMyPlayers(user);
  assert.ok(before.currentPoints >= 2);
  assert.equal(total(before.autoSpread), before.currentPoints);
  assert.equal(before.upgradeStats[0].key, "finish");
  assert.ok(before.upgradeStats[0].main && !before.upgradeStats.at(-1).main);

  const card = await service.allocateStats(user, "1", { finish: 2 });
  assert.equal(card.currentPoints, before.currentPoints - 2);
  assert.equal(card.totalStats.finish, before.totalStats.finish + 2);
  assert.equal(card.growthStats.finish, 2);
  await assert.rejects(service.allocateStats(user, 1, { finish: 9 }), /hết mức/);
  await assert.rejects(service.allocateStats(user, 2, { finish: 1 }), /không đủ điểm/);
  await assert.rejects(service.allocateStats({ id: 6 }, 1, { finish: 1 }), /Không tìm thấy/);
  await assert.rejects(service.allocateStats(user, "x", {}), /không hợp lệ/);

  const spread = await service.autoAllocateStats(user);
  assert.equal(spread.players, 2, "the level 1 player has nothing to spend");
  assert.ok(squad[0].statGrowth.finish >= 2, "the hand-made choice stays");
  assert.ok((await service.getMyPlayers(user)).every((item) => item.currentPoints === 0));
  assert.deepEqual(await service.autoAllocateStats(user), { players: 0, points: 0 });
});
