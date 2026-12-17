const path = require("node:path");
process.env.NODE_PATH = path.resolve(__dirname, "..");
require("node:module").Module._initPaths();
require("ts-node/register");

const test = require("node:test");
const assert = require("node:assert/strict");
const {
  deriveIdentityKey,
  findDuplicateIdentities,
  partitionSquadByIdentity,
  resolveIdentityKey,
} = require("../src/modules/player/player-identity.util.ts");
const { TeamService } = require("../src/modules/team/team.service.ts");
const { createBatchMatchup } = require("../src/modules/match/simulation-lab/sim-batch.ts");
const { createSimReplay, replayMatch } = require("../src/modules/match/simulation-lab/sim-runner.ts");

// --- logic.md 6.5 S0: identity ----------------------------------------------

test("S0: versions of a footballer share his identity, other players do not", () => {
  assert.equal(deriveIdentityKey("Isagi Yoichi"), "isagi-yoichi");
  assert.equal(deriveIdentityKey("Isagi Yoichi Legend"), "isagi-yoichi");
  assert.equal(deriveIdentityKey("  isagi   YOICHI  icon "), "isagi-yoichi");
  assert.equal(deriveIdentityKey("Isagi Yoichi 2025"), "isagi-yoichi");
  assert.equal(deriveIdentityKey("Isagi Yoichi 24/25"), "isagi-yoichi");
  assert.equal(deriveIdentityKey("Đặng Văn Lâm"), "dang-van-lam");
  assert.notEqual(deriveIdentityKey("Loki"), deriveIdentityKey("Isagi Yoichi"));
  // A name is never reduced to nothing, and other numbers stay part of it.
  assert.equal(deriveIdentityKey("Legend"), "legend");
  assert.equal(deriveIdentityKey("RST-210"), "rst-210");
  assert.notEqual(deriveIdentityKey("CB-102"), deriveIdentityKey("CB-103"));
});

test("S0: a stored identity wins over the name", () => {
  assert.equal(resolveIdentityKey({ identityKey: "isagi-yoichi", name: "Blue Monster" }), "isagi-yoichi");
  assert.equal(resolveIdentityKey({ identityKey: " ", name: "Isagi Yoichi Legend" }), "isagi-yoichi");
  assert.equal(resolveIdentityKey({ identityKey: null, name: "Loki" }), "loki");
});

// --- S1 / S2: starters, bench, waiting list ---------------------------------

test("S2: one version per footballer in XI + bench, the best one keeps the bench place", () => {
  const candidates = [
    { id: 1, identityKey: "isagi-yoichi", rating: 80 },
    { id: 2, identityKey: "isagi-yoichi", rating: 95 },
    { id: 3, identityKey: "loki", rating: 70 },
    { id: 4, identityKey: "loki", rating: 90 },
    { id: 5, identityKey: "rin", rating: 60 },
  ];
  const result = partitionSquadByIdentity(candidates, [1, 5]);
  assert.deepEqual(result.starters, [1, 5]);
  // Isagi already starts (the 80 version), so the 95 version waits; of the two
  // Lokis on the bench the better one sits there.
  assert.deepEqual(result.bench, [4]);
  assert.deepEqual(
    result.waiting.sort((a, b) => a.id - b.id),
    [
      { id: 2, blockedBy: 1 },
      { id: 3, blockedBy: 4 },
    ],
  );
});

test("S1: two versions among the starters: the second goes to the waiting list", () => {
  const result = partitionSquadByIdentity(
    [
      { id: 1, identityKey: "isagi-yoichi", rating: 80 },
      { id: 2, identityKey: "isagi-yoichi", rating: 95 },
    ],
    [1, 2],
  );
  assert.deepEqual(result.starters, [1]);
  assert.deepEqual(result.waiting, [{ id: 2, blockedBy: 1 }]);
  assert.equal(findDuplicateIdentities([{ identityKey: "a" }, { identityKey: "b" }]).length, 0);
  assert.equal(findDuplicateIdentities([{ identityKey: "a" }, { identityKey: "a" }]).length, 1);
});

// --- S1: saving a lineup ----------------------------------------------------

function createTeamService({ saved }) {
  const owned = [
    { id: 11, playerId: 101, positions: [{ position: "ST", rating: 1 }] },
    { id: 12, playerId: 102, positions: [{ position: "ST", rating: 1 }] },
    { id: 13, playerId: 103, positions: [{ position: "ST", rating: 1 }] },
  ];
  const templates = [
    { id: 101, name: "Isagi Yoichi", identityKey: null },
    { id: 102, name: "Isagi Yoichi Legend", identityKey: null },
    { id: 103, name: "Loki", identityKey: null },
  ];
  const team = { id: 1, userId: 7, formation: 2, teamFormations: [] };
  const repository = {
    getById: async () => team,
    getByIdWithFormations: async () => team,
    getUserPlayersByIds: async (_userId, ids) => owned.filter((item) => ids.includes(item.id)),
    getPlayerIdentities: async (ids) => templates.filter((item) => ids.includes(item.id)),
    saveTactics: async (_teamId, _data, lineup) => saved.push(lineup),
  };
  return new TeamService(repository, {}, {});
}

test("S1: saving a lineup with two versions of one footballer is refused", async () => {
  const saved = [];
  const service = createTeamService({ saved });
  await assert.rejects(
    service.saveTactics(
      { id: 7 },
      {
        teamId: 1,
        lineup: [
          { slotId: "st1", position: "ST", userPlayerId: 11 },
          { slotId: "st2", position: "ST", userPlayerId: 12 },
        ],
      },
    ),
    (error) => /một phiên bản/.test(String(error.message)) && /Isagi Yoichi Legend/.test(String(error.message)),
  );
  assert.equal(saved.length, 0);
});

test("S1: different footballers are saved", async () => {
  const saved = [];
  const service = createTeamService({ saved });
  await service.saveTactics(
    { id: 7 },
    {
      teamId: 1,
      lineup: [
        { slotId: "st1", position: "ST", userPlayerId: 11 },
        { slotId: "st2", position: "ST", userPlayerId: 13 },
      ],
    },
  );
  assert.equal(saved.length, 1);
  assert.deepEqual(
    saved[0].map((item) => item.userPlayerId),
    [11, 13],
  );
});

// --- S4: the match-start guard ------------------------------------------------

test("S4: an old saved lineup with two versions never puts both on the pitch", () => {
  const matchup = createBatchMatchup({ matches: 200, seed: 20261216 }, 0);
  const home = {
    ...matchup.home,
    players: matchup.home.players.map((player) => ({
      ...player,
      identityKey: `id-${player.userPlayerId}`,
    })),
  };
  const outfield = home.players.filter((player) => player.savedSlotId !== "gk");
  const [first, second] = outfield.slice(-2);
  first.identityKey = "isagi-yoichi";
  second.identityKey = "isagi-yoichi";
  // A spare outside the saved XI who can take the freed place.
  home.players.push({
    ...second,
    userPlayerId: 9999,
    name: "Spare",
    savedSlotId: null,
    savedPosition: null,
    savedX: null,
    savedY: null,
    identityKey: "spare",
  });

  const timeline = replayMatch(
    createSimReplay({ home, away: matchup.away, simulationSeed: matchup.simulationSeed }),
    { maxFrames: 1 },
  ).timeline;
  const ids = timeline[0].homePlayers.map((player) => player.userPlayerId);
  assert.equal(ids.length, 11);
  assert.ok(!(ids.includes(first.userPlayerId) && ids.includes(second.userPlayerId)), "both versions on the pitch");
  assert.ok(ids.includes(first.userPlayerId) || ids.includes(second.userPlayerId), "one version plays");
  assert.ok(ids.includes(9999), "the spare fills the freed place");
});

test("S4: rosters without identities pick the same XI as before", () => {
  const matchup = createBatchMatchup({ matches: 200, seed: 20261216 }, 1);
  const timeline = replayMatch(
    createSimReplay({ home: matchup.home, away: matchup.away, simulationSeed: matchup.simulationSeed }),
    { maxFrames: 1 },
  ).timeline;
  assert.deepEqual(
    timeline[0].homePlayers.map((player) => player.userPlayerId).sort((a, b) => a - b),
    matchup.home.players.map((player) => player.userPlayerId).sort((a, b) => a - b),
  );
});
