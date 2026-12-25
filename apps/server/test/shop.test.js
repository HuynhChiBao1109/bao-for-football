/**
 * logic.md 5.9: shop and training cards.
 *
 * The pure parts run anywhere. The buy / use tests need MySQL: they create a
 * throwaway database (fifam_shop_test_<pid>) on the server from apps/server/.env,
 * build the schema there with synchronize, and drop it at the end. Without a
 * reachable MySQL they are skipped. The dev database is never touched.
 *
 * Run: node --test test/shop.test.js
 */
const path = require("node:path");
const fs = require("node:fs");

// Same root for NODE_PATH and the entity glob, or Windows path casing loads an
// entity twice ("Entity metadata … was not found").
const root = fs.realpathSync.native(path.resolve(__dirname, ".."));
process.env.NODE_PATH = root;
require("node:module").Module._initPaths();
require("reflect-metadata");
require(path.join(root, "node_modules/ts-node")).register({
  transpileOnly: true,
  project: path.join(root, "tsconfig.json"),
});
for (const file of [path.join(root, ".env"), path.join(root, "../../.env")]) {
  if (fs.existsSync(file)) require(path.join(root, "node_modules/dotenv")).config({ path: file });
}

const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const mysql = require(path.join(root, "node_modules/mysql2/promise"));
const { DataSource } = require(path.join(root, "node_modules/typeorm"));

const src = (file) => require(path.join(root, "src", file));
const { SHOP_ITEMS, findShopItem, SHOP_BALANCE } = src("modules/shop/shop.catalogue.ts");
const {
  applyExpGain,
  getMaxTotalExp,
  getTotalExpForLevel,
  growStats,
  getLevelForExp,
  PLAYER_PROGRESS_BALANCE,
} = src("modules/player/player-progress.util.ts");

// ─── pure parts ──────────────────────────────────────────────────────────────

test("SH1: the catalogue has three training cards with growing size and cheaper EXP", () => {
  const cards = SHOP_ITEMS.filter((item) => item.type === "training_card");
  assert.equal(cards.length, 3);
  const sorted = [...cards].sort((a, b) => a.sortOrder - b.sortOrder);
  for (let index = 1; index < sorted.length; index += 1) {
    assert.ok(sorted[index].exp > sorted[index - 1].exp);
    assert.ok(sorted[index].price / sorted[index].exp < sorted[index - 1].price / sorted[index - 1].exp);
  }
  assert.ok(new Set(cards.map((item) => item.code)).size === cards.length);
  assert.equal(findShopItem("training_card_l").exp, 1000);
  assert.equal(findShopItem("nope"), null);
});

test("SH4: applyExpGain adds EXP and levels, and counts the stat points of the new levels", () => {
  const base = { finish: 70, speed: 72, attackAwareness: 68, dribbling: 66, vision: 64, balance: 60, heading: 55 };
  for (const [exp, level, amount] of [[0, 1, 100], [30, 1, 1000], [700, 10, 300], [6900, 29, 300]]) {
    const gain = applyExpGain({ exp, level, base, position: "ST", amount });
    const totalExp = Math.min(getMaxTotalExp(), exp + amount);
    const levelAfter = Math.max(level, getLevelForExp(totalExp));
    const grown = levelAfter > level
      ? growStats({ base, position: "ST", growth: growStats({ base, position: "ST", growth: null, fromLevel: 1, toLevel: level, seed: 7 }).growth, fromLevel: level, toLevel: levelAfter, seed: 7 }).gains
      : {};
    assert.equal(gain.totalExp, totalExp);
    assert.equal(gain.levelAfter, levelAfter);
    // As many as the automatic growth used to add for the same levels.
    assert.equal(gain.pointsGained, Object.values(grown).reduce((sum, value) => sum + value, 0));
    assert.equal(gain.expGained + gain.expWasted, amount);
  }
});

test("SH4: EXP past the max level is reported as wasted", () => {
  const max = getMaxTotalExp();
  const gain = applyExpGain({ exp: max - 50, level: 29, base: { finish: 60 }, position: "ST", amount: 300 });
  assert.equal(gain.totalExp, max);
  assert.equal(gain.expGained, 50);
  assert.equal(gain.expWasted, 250);
  assert.equal(gain.levelAfter, PLAYER_PROGRESS_BALANCE.maxLevel);
});

// ─── buy / use against a throwaway database ──────────────────────────────────

const dbName = `fifam_shop_test_${process.pid}`;
let admin = null;
let dataSource = null;
let service = null;
let skipReason = null;
let seq = 0;

before(async () => {
  try {
    admin = await mysql.createConnection({
      host: process.env.MYSQL_HOST,
      port: Number(process.env.MYSQL_PORT),
      user: process.env.MYSQL_USER,
      password: process.env.MYSQL_PASSWORD,
    });
    await admin.query(`CREATE DATABASE \`${dbName}\``);
  } catch (error) {
    skipReason = `MySQL not reachable: ${error.message}`;
    return;
  }
  dataSource = new DataSource({
    type: "mysql",
    host: process.env.MYSQL_HOST,
    port: Number(process.env.MYSQL_PORT),
    username: process.env.MYSQL_USER,
    password: process.env.MYSQL_PASSWORD,
    database: dbName,
    entities: [`${root.replace(/\\/g, "/")}/src/modules/**/entities/*.ts`],
    synchronize: true,
    logging: false,
  });
  await dataSource.initialize();
  const { ShopService } = src("modules/shop/shop.service.ts");
  service = new ShopService(dataSource);
});

after(async () => {
  if (dataSource?.isInitialized) await dataSource.destroy();
  if (admin) {
    await admin.query(`DROP DATABASE IF EXISTS \`${dbName}\``);
    await admin.end();
  }
});

const { UserEntity } = src("modules/user/entities/user.entity.ts");
const { TeamEntity } = src("modules/team/entities/team.entity.ts");
const { PlayerEntity } = src("modules/player/entities/player-admin.entity.ts");
const { UserPlayerEntity } = src("modules/player/entities/player-user.entity.ts");
const { CountryEntity } = src("modules/reference/entities/country.entity.ts");
const { UserItemEntity, ShopPurchaseEntity, ItemUseEntity } = src("modules/shop/entities/shop.entity.ts");
const { getOwnedBaseStats, getOwnedPrimaryPosition } = src("modules/player/player-owned-stats.util.ts");

async function seedUser(budget) {
  seq += 1;
  const user = await dataSource.getRepository(UserEntity).save({ userName: `shop_${seq}`, passwordHash: "x", salt: "x" });
  const team = await dataSource.getRepository(TeamEntity).save({
    userId: user.id,
    teamName: `Shop ${seq}`,
    formation: 1,
    type: 1,
    budget,
  });
  return { userId: user.id, teamId: team.id };
}

async function seedPlayer(userId, { exp = 0, level = 1 } = {}) {
  seq += 1;
  const country = await dataSource.getRepository(CountryEntity).save({ name: `C${seq}` });
  const template = await dataSource.getRepository(PlayerEntity).save({
    name: `Template ${seq}`,
    season: "normal",
    countryId: country.id,
    positions: [{ position: "ST", rating: 1 }],
  });
  const owned = await dataSource.getRepository(UserPlayerEntity).save({
    userId,
    playerId: template.id,
    exp,
    level,
    positions: [{ position: "ST", rating: 1 }],
  });
  return { template, owned };
}

const budgetOf = async (teamId) =>
  Number((await dataSource.getRepository(TeamEntity).findOneBy({ id: teamId })).budget);
const stockOf = async (userId, code) =>
  Number((await dataSource.getRepository(UserItemEntity).findOneBy({ userId, itemCode: code }))?.quantity ?? 0);
const requestId = () => `req-${process.pid}-${(seq += 1)}`;

function dbTest(name, fn) {
  test(name, async (t) => {
    if (skipReason) return t.skip(skipReason);
    await fn();
  });
}

const small = findShopItem("training_card_s");
const large = findShopItem("training_card_l");

dbTest("SH3: buying takes the price from the team budget and adds the cards", async () => {
  const { userId, teamId } = await seedUser(50_000_000);
  const result = await service.buy(userId, { itemCode: small.code, quantity: 3, requestId: requestId() });
  assert.equal(result.totalPrice, small.price * 3);
  assert.equal(result.owned, 3);
  assert.equal(await budgetOf(teamId), 50_000_000 - small.price * 3);
  assert.equal(await stockOf(userId, small.code), 3);
  const shop = await service.getShop(userId);
  assert.equal(shop.budget, 50_000_000 - small.price * 3);
  assert.equal(shop.items.find((item) => item.code === small.code).owned, 3);
});

dbTest("SH3: not enough budget charges nothing and adds nothing", async () => {
  const { userId, teamId } = await seedUser(large.price - 1);
  await assert.rejects(service.buy(userId, { itemCode: large.code, quantity: 1, requestId: requestId() }), /Không đủ ngân sách/);
  assert.equal(await budgetOf(teamId), large.price - 1);
  assert.equal(await stockOf(userId, large.code), 0);
  assert.equal(await dataSource.getRepository(ShopPurchaseEntity).countBy({ userId }), 0);
});

dbTest("SH3: bad item or quantity is refused", async () => {
  const { userId } = await seedUser(50_000_000);
  await assert.rejects(service.buy(userId, { itemCode: "nope", quantity: 1 }), /không có trong shop/);
  await assert.rejects(service.buy(userId, { itemCode: small.code, quantity: 0 }), /Số lượng/);
  await assert.rejects(
    service.buy(userId, { itemCode: small.code, quantity: SHOP_BALANCE.maxQuantityPerPurchase + 1 }),
    /Số lượng/,
  );
});

dbTest("SH5: the same request sent twice, or five times at once, is charged once", async () => {
  const { userId, teamId } = await seedUser(50_000_000);
  const id = requestId();
  const first = await service.buy(userId, { itemCode: small.code, quantity: 2, requestId: id });
  const second = await service.buy(userId, { itemCode: small.code, quantity: 2, requestId: id });
  assert.equal(first.repeated, false);
  assert.equal(second.repeated, true);
  assert.equal(await budgetOf(teamId), 50_000_000 - small.price * 2);

  const burstId = requestId();
  const burst = await Promise.all(
    Array.from({ length: 5 }, () => service.buy(userId, { itemCode: small.code, quantity: 1, requestId: burstId })),
  );
  assert.equal(burst.filter((item) => !item.repeated).length, 1);
  assert.equal(await budgetOf(teamId), 50_000_000 - small.price * 3);
  assert.equal(await stockOf(userId, small.code), 3);
});

dbTest("SH5: different requests at once never push the budget below zero", async () => {
  const { userId, teamId } = await seedUser(small.price * 2 + 10);
  const results = await Promise.allSettled(
    Array.from({ length: 6 }, () => service.buy(userId, { itemCode: small.code, quantity: 1, requestId: requestId() })),
  );
  assert.equal(results.filter((item) => item.status === "fulfilled").length, 2);
  assert.equal(await budgetOf(teamId), 10);
  assert.equal(await stockOf(userId, small.code), 2);
});

dbTest("SH4: a card adds EXP through the match level-up code and spends one card", async () => {
  const { userId } = await seedUser(100_000_000);
  const { template, owned } = await seedPlayer(userId);
  await service.buy(userId, { itemCode: large.code, quantity: 2, requestId: requestId() });
  const result = await service.useItem(userId, { itemCode: large.code, userPlayerId: owned.id, requestId: requestId() });
  const expected = applyExpGain({
    exp: 0,
    level: 1,
    base: getOwnedBaseStats(template, owned),
    position: getOwnedPrimaryPosition(template, owned),
    amount: large.exp,
  });
  assert.equal(result.expGained, large.exp);
  assert.equal(result.levelBefore, 1);
  assert.equal(result.levelAfter, expected.levelAfter);
  assert.ok(result.levelAfter > 1);
  assert.equal(result.pointsGained, expected.pointsGained);
  assert.ok(result.pointsGained > 0);
  assert.equal(result.remaining, 1);
  const stored = await dataSource.getRepository(UserPlayerEntity).findOneBy({ id: owned.id });
  assert.equal(stored.exp, large.exp);
  assert.equal(stored.level, expected.levelAfter);
  assert.equal(stored.statGrowth, null, "the stats wait for the manager");
  assert.equal(await dataSource.getRepository(ItemUseEntity).countBy({ userId }), 1);
});

dbTest("SH4: a max-level player is refused and keeps the card; near max the rest is wasted", async () => {
  const { userId } = await seedUser(100_000_000);
  await service.buy(userId, { itemCode: small.code, quantity: 2, requestId: requestId() });
  const maxed = await seedPlayer(userId, { exp: getMaxTotalExp(), level: PLAYER_PROGRESS_BALANCE.maxLevel });
  await assert.rejects(
    service.useItem(userId, { itemCode: small.code, userPlayerId: maxed.owned.id, requestId: requestId() }),
    /đã đạt cấp 30/,
  );
  assert.equal(await stockOf(userId, small.code), 2);

  const nearMax = await seedPlayer(userId, { exp: getMaxTotalExp() - 40, level: 29 });
  const result = await service.useItem(userId, { itemCode: small.code, userPlayerId: nearMax.owned.id, requestId: requestId() });
  assert.equal(result.expGained, 40);
  assert.equal(result.expWasted, small.exp - 40);
  assert.equal(result.levelAfter, 30);
  assert.equal(await stockOf(userId, small.code), 1);
});

dbTest("SH4: another user's player, or no card left, is refused and changes nothing", async () => {
  const owner = await seedUser(100_000_000);
  const other = await seedUser(100_000_000);
  const { owned } = await seedPlayer(owner.userId);
  await service.buy(other.userId, { itemCode: small.code, quantity: 1, requestId: requestId() });
  await assert.rejects(
    service.useItem(other.userId, { itemCode: small.code, userPlayerId: owned.id, requestId: requestId() }),
    /Không tìm thấy cầu thủ/,
  );
  assert.equal(await stockOf(other.userId, small.code), 1);
  await assert.rejects(
    service.useItem(owner.userId, { itemCode: small.code, userPlayerId: owned.id, requestId: requestId() }),
    /không còn/,
  );
  const stored = await dataSource.getRepository(UserPlayerEntity).findOneBy({ id: owned.id });
  assert.equal(stored.exp, 0);
});

dbTest("SH5: the same use request at once spends one card and adds EXP once", async () => {
  const { userId } = await seedUser(100_000_000);
  const { owned } = await seedPlayer(userId);
  await service.buy(userId, { itemCode: small.code, quantity: 3, requestId: requestId() });
  const id = requestId();
  const results = await Promise.all(
    Array.from({ length: 4 }, () => service.useItem(userId, { itemCode: small.code, userPlayerId: owned.id, requestId: id })),
  );
  assert.equal(results.filter((item) => !item.repeated).length, 1);
  assert.equal(await stockOf(userId, small.code), 2);
  const stored = await dataSource.getRepository(UserPlayerEntity).findOneBy({ id: owned.id });
  assert.equal(stored.exp, small.exp);
  assert.equal(stored.level, getLevelForExp(small.exp));
  assert.ok(getTotalExpForLevel(stored.level) <= small.exp);
});
