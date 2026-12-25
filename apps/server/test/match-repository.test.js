const path = require("node:path");
process.env.NODE_PATH = path.resolve(__dirname, "..");
require("node:module").Module._initPaths();
require("ts-node/register");

const test = require("node:test");
const assert = require("node:assert/strict");
const { MatchRepository } = require("../src/modules/match/match.repository.ts");

test("match details load the player stats without a cartesian join", async () => {
  let matchFindOptions;
  let statsFindOptions;
  const match = { id: 42 };
  const stats = [{ id: 2, matchId: 42, playerId: 9 }];
  const repository = new MatchRepository(
    {
      findOne: async (options) => {
        matchFindOptions = options;
        return match;
      },
    },
    {},
    {
      find: async (options) => {
        statsFindOptions = options;
        return stats;
      },
    },
    {},
    {},
    {},
    {},
    {},
  );

  const result = await repository.findMatchById(42);

  assert.equal(matchFindOptions.relations.matchPlayerStats, undefined);
  assert.equal(matchFindOptions.order, undefined);
  assert.deepEqual(statsFindOptions, {
    where: { matchId: 42 },
    order: { id: "ASC" },
  });
  assert.deepEqual(result.matchPlayerStats, stats);
});

test("missing match does not query its player stats", async () => {
  let collectionQueries = 0;
  const collectionRepository = {
    find: async () => {
      collectionQueries += 1;
      return [];
    },
  };
  const repository = new MatchRepository(
    { findOne: async () => null },
    {},
    collectionRepository,
    {},
    {},
    {},
    {},
    {},
  );

  assert.equal(await repository.findMatchById(404), null);
  assert.equal(collectionQueries, 0);
});
