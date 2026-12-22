/**
 * logic.md 5.10: player styles ("style cầu thủ").
 *
 * The rules (player-style.util.ts), the seed's copy (migrate.js), the client's
 * copy (apps/mobile/src/lib/playerStyle.ts), the special players' explicit
 * styles and the API card fields. No database.
 * Run: node --test test/player-style.test.js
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
const style = src("modules/player/player-style.util.ts");
const { resolveTemplatePlayStyle } = src("modules/player/player-template-style.ts");
const { PlayerService } = src("modules/player/player.service.ts");
const { ReferenceService } = src("modules/reference/reference.service.ts");
const { grantStoryPlayer } = src("modules/match/match.repository.ts");
const seed = require(path.join(root, "src/database/migrations/migrate.js"));
const { loadMobileModule, setMobileLanguage } = require("./helpers/mobile-module");
/** The client's copy, with the app's real dictionaries: Vietnamese until setMobileLanguage("en"). */
const web = loadMobileModule("lib/playerStyle.ts");
const specials = JSON.parse(
  fs.readFileSync(path.join(root, "src/database/migrations/special_player.json"), "utf8"),
).players;

/** Deterministic pseudo-random stats, so the parity checks cover many shapes. */
function randomPlayer(index, position) {
  let state = (index + 1) * 2654435761;
  const next = () => {
    state = (Math.imul(state ^ (state >>> 15), 2246822519) + 0x9e3779b9) >>> 0;
    return state / 0x1_0000_0000;
  };
  const stat = () => Math.round(45 + next() * 50);
  return {
    identityKey: `player-${index}`,
    positions: [{ position, rating: 1 }],
    height: Math.round(168 + next() * 26),
    finish: stat(),
    heading: stat(),
    jumping: stat(),
    lowPass: stat(),
    loftedPass: stat(),
    vision: stat(),
    tackle: stat(),
    balance: stat(),
    dribbling: stat(),
    acceleration: stat(),
    speed: stat(),
    stamina: stat(),
    attackAwareness: stat(),
    defenseAwareness: stat(),
    gkKeeping: stat(),
    gkReflex: stat(),
    gkDiving: stat(),
    gkReach: stat(),
  };
}

const ALL_POSITIONS = ["GK", "CB", "LB", "RB", "FB", "CDM", "DM", "CM", "CAM", "AM", "LW", "RW", "LM", "RM", "ST", "CF", "SS"];

test("ST2: the style list of every position group (the user's list, confirmed 2026-12-21)", () => {
  assert.deepEqual(style.PLAYER_STYLES_BY_GROUP, {
    GK: ["offensive_goalkeeper", "defensive_goalkeeper"],
    CB: ["build_up", "destroyer"],
    FB: ["offensive_fullback", "defensive_fullback", "fullback_finisher"],
    DM: ["destroyer", "anchor_man", "orchestrator"],
    CM: ["box_to_box", "orchestrator"],
    AM: ["hole_player", "creative_playmaker"],
    W: ["prolific_winger", "roaming_flank", "creative_playmaker", "cross_specialist"],
    WM: ["roaming_flank", "cross_specialist", "creative_playmaker", "hole_player"],
    ST: ["goal_poacher", "target_man", "fox_in_the_box", "dummy_runner", "deep_lying_forward"],
    SS: ["hole_player", "creative_playmaker", "dummy_runner", "deep_lying_forward"],
  });
  const listed = new Set(Object.values(style.PLAYER_STYLES_BY_GROUP).flat());
  assert.deepEqual([...listed].sort(), [...style.PLAYER_STYLE_KEYS].sort(), "every key has a position");
  for (const key of style.PLAYER_STYLE_KEYS) {
    assert.ok(style.PLAYER_STYLE_LABELS[key].vi && style.PLAYER_STYLE_LABELS[key].en, `${key} has labels`);
    assert.ok(Object.keys(style.PLAYER_STYLE_FIT[key]).length >= 3, `${key} has fit stats`);
  }
  assert.equal(style.getPlayerStyleName("goal_poacher"), "Tiền đạo cắm · Goal Poacher");
  assert.equal(style.getPlayerStyleName(null), null);
});

test("ST2: legacy and variant position codes map to the same groups as 5.7", () => {
  const groups = {
    FB: "FB", LWB: "FB", RWB: "FB", WB: "FB",
    DM: "DM", LDM: "DM", RDM: "DM",
    AM: "AM", LAM: "AM", RAM: "AM",
    CF: "ST", LST: "ST", RST: "ST", FW: "ST", LF: "ST", RF: "ST",
    LCB: "CB", RCB: "CB", LCM: "CM", RCM: "CM",
    LM: "WM", RM: "WM", LW: "W", RW: "W", SS: "SS", GK: "GK",
  };
  for (const [code, group] of Object.entries(groups)) {
    assert.equal(style.toPlayerStyleGroup(code), group, code);
    assert.equal(style.toPlayerStyleGroup(code.toLowerCase()), group, `${code} lower case`);
  }
  assert.equal(style.toPlayerStyleGroup("XYZ"), null);
  assert.deepEqual(style.getPlayerStylesForPosition("XYZ"), []);
});

test("ST3: a style only works at the positions of its list", () => {
  const cases = [
    ["goal_poacher", "CF", true],
    ["goal_poacher", "SS", false],
    ["deep_lying_forward", "SS", true],
    ["orchestrator", "CDM", true],
    ["orchestrator", "CM", true],
    ["anchor_man", "CM", false],
    ["goal_poacher", "LW", false],
    ["destroyer", "CB", true],
    ["destroyer", "CDM", true],
    ["destroyer", "CM", false],
    ["prolific_winger", "LW", true],
    ["prolific_winger", "LM", false],
    ["hole_player", "CAM", true],
    ["hole_player", "RM", true],
    ["hole_player", "SS", true],
    ["hole_player", "CM", false],
    ["creative_playmaker", "RW", true],
    ["offensive_fullback", "FB", true],
    ["offensive_fullback", "RM", false],
    ["defensive_goalkeeper", "GK", true],
    ["defensive_goalkeeper", "CB", false],
    ["build_up", "GK", false],
  ];
  for (const [key, position, active] of cases) {
    assert.equal(style.isPlayerStyleActive(key, position), active, `${key} at ${position}`);
    assert.equal(style.getActivePlayerStyle(key, position), active ? key : null);
  }
  assert.equal(style.isPlayerStyleActive(null, "ST"), false);
  assert.equal(style.isPlayerStyleActive("unknown", "ST"), false);
});

test("ST1/ST4: stored values: a key, 'none', or derived when missing or unknown", () => {
  assert.equal(style.normalizeStoredPlayerStyle("goal_poacher"), "goal_poacher");
  assert.equal(style.normalizeStoredPlayerStyle(" Goal Poacher "), "goal_poacher");
  assert.equal(style.normalizeStoredPlayerStyle("deep-lying-forward"), "deep_lying_forward");
  assert.equal(style.normalizeStoredPlayerStyle("none"), "none");
  assert.equal(style.normalizeStoredPlayerStyle("No style"), "none");
  assert.equal(style.normalizeStoredPlayerStyle("banana"), null);
  assert.equal(style.normalizeStoredPlayerStyle(null), null);

  const player = randomPlayer(3, "ST");
  assert.equal(style.resolvePlayerStyle({ ...player, playStyle: "target_man" }), "target_man", "stored wins");
  assert.equal(style.resolvePlayerStyle({ ...player, playStyle: "none" }), null, "none = no style");
  const derived = style.derivePlayerStyle(player);
  assert.ok(style.PLAYER_STYLES_BY_GROUP.ST.includes(derived));
  assert.equal(style.resolvePlayerStyle({ ...player, playStyle: null }), derived, "NULL is derived");
  assert.equal(style.resolvePlayerStyle({ ...player, playStyle: "banana" }), derived, "unknown is derived");
});

test("ST4: the derived style is fixed per identity and weighted by fit above the position's norm", () => {
  const base = randomPlayer(11, "CB");
  assert.equal(style.derivePlayerStyle(base), style.derivePlayerStyle({ ...base }), "deterministic");

  const share = (stats, key, position = "CB") => {
    let hits = 0;
    for (let index = 0; index < 400; index += 1) {
      const pick = style.derivePlayerStyle({ ...stats, identityKey: `id-${index}`, positions: [{ position, rating: 1 }] });
      if (pick === key) hits += 1;
    }
    return hits / 400;
  };
  // A typical centre-back: tackling well, passing like centre-backs usually do.
  const typical = { lowPass: 66, vision: 68, loftedPass: 70, balance: 78, defenseAwareness: 80, tackle: 82, stamina: 78, acceleration: 74 };
  const passer = { ...typical, lowPass: 80, vision: 80, loftedPass: 80 };
  const stopper = { ...typical, lowPass: 58, vision: 60, tackle: 92, defenseAwareness: 90, stamina: 88 };
  assert.ok(share(passer, "build_up") > 0.9, `passer → Build Up ${share(passer, "build_up")}`);
  assert.ok(share(stopper, "destroyer") > 0.9, `stopper → Destroyer ${share(stopper, "destroyer")}`);
  const mixed = share(typical, "build_up");
  assert.ok(mixed > 0.1 && mixed < 0.9, `typical CB is a real draw, Build Up ${mixed}`);

  // Two styles a hair apart are both possible (likely, not certain).
  const keeper = { gkReflex: 85, gkDiving: 84, gkKeeping: 83, speed: 50, acceleration: 52, gkReach: 80, defenseAwareness: 62 };
  const defensive = share(keeper, "defensive_goalkeeper", "GK");
  assert.ok(defensive > 0.05 && defensive < 0.95, `GK draw ${defensive}`);
  assert.equal(style.derivePlayerStyle({ ...randomPlayer(1, "XYZ") }), null, "unknown position: no style");
});

test("ST5: strength scales from 0.5 (poor fit) to 1 (fit ≥ 90)", () => {
  const poor = { speed: 40, acceleration: 40, finish: 40, attackAwareness: 40 };
  const elite = { speed: 95, acceleration: 95, finish: 95, attackAwareness: 95 };
  assert.equal(style.getPlayerStyleStrength("goal_poacher", poor), 0.5);
  assert.equal(style.getPlayerStyleStrength("goal_poacher", elite), 1);
  const mid = style.getPlayerStyleStrength("goal_poacher", { speed: 70, acceleration: 70, finish: 70, attackAwareness: 70 });
  assert.ok(Math.abs(mid - 0.75) < 1e-9);
});

test("seed copy (migrate.js) has the same tables and derives the same style", () => {
  assert.deepEqual(seed.PLAY_STYLES_BY_GROUP, style.PLAYER_STYLES_BY_GROUP);
  assert.deepEqual(seed.PLAY_STYLE_FIT, style.PLAYER_STYLE_FIT);
  assert.deepEqual(seed.PLAY_STYLE_FIT_BASELINE, style.PLAYER_STYLE_FIT_BASELINE);
  for (const code of [...ALL_POSITIONS, "LCB", "RWB", "LDM", "RCM", "RAM", "LST", "FW", "XYZ"]) {
    assert.equal(seed.PLAY_STYLE_POSITION_GROUPS[code] ?? null, style.toPlayerStyleGroup(code), code);
  }
  for (const value of ["goal_poacher", "Goal Poacher", "none", "no style", "banana", "", null]) {
    assert.equal(seed.normalizeStoredPlayStyle(value), style.normalizeStoredPlayerStyle(value), String(value));
  }
  let compared = 0;
  for (let index = 0; index < 600; index += 1) {
    const player = randomPlayer(index, ALL_POSITIONS[index % ALL_POSITIONS.length]);
    assert.equal(seed.derivePlayStyle(player), style.derivePlayerStyle(player), `player ${index}`);
    compared += 1;
  }
  assert.equal(compared, 600);
});

test("seed: a DB row is read with the same stats the server uses", () => {
  const row = {
    id: 9,
    name: "Crimson Akio",
    identity_key: null,
    positions: JSON.stringify([{ position: "ST", rating: 1 }]),
    height: 184,
    low_pass: 70, lofted_pass: 66, vision: 74, finish: 88, heading: null, jumping: null,
    attack_awareness: null, defense_awareness: null,
    tackle: 40, balance: 80, dribbling: 82, acceleration: 86, speed: 88, stamina: 80,
    gk_keeping: 24, gk_reflex: 24, gk_diving: 24, gk_reach: 24,
  };
  const entity = {
    id: 9, name: "Crimson Akio", identityKey: null, playStyle: null,
    positions: [{ position: "ST", rating: 1 }], height: 184,
    lowPass: 70, loftedPass: 66, vision: 74, finish: 88, heading: null, jumping: null,
    attackAwareness: null, defenseAwareness: null,
    tackle: 40, balance: 80, dribbling: 82, acceleration: 86, speed: 88, stamina: 80,
    gkKeeping: 24, gkReflex: 24, gkDiving: 24, gkReach: 24,
  };
  assert.equal(seed.derivePlayStyle(seed.toPlayStyleSource(row)), resolveTemplatePlayStyle(entity));
});

test("ST7: the seed adds SS to suitable ST / CAM only, deterministically", () => {
  const leagues = JSON.parse(
    fs.readFileSync(path.join(root, "src/database/migrations/league.json"), "utf8"),
  ).map(seed.normalizeLeague).filter(Boolean);
  const again = JSON.parse(
    fs.readFileSync(path.join(root, "src/database/migrations/league.json"), "utf8"),
  ).map(seed.normalizeLeague).filter(Boolean);
  const players = leagues.flatMap((league) => league.clubs.flatMap((club) => club.players));
  const repeat = again.flatMap((league) => league.clubs.flatMap((club) => club.players));
  const added = players.filter((player) => player.secondStrikerAdded);
  assert.ok(added.length > 0, "some ST / CAM get SS");
  for (const player of added) {
    assert.ok(["ST", "CAM", "CF", "AM"].includes(player.positions[0].position.toUpperCase()), player.name);
    const ss = player.positions.find((item) => item.position === "SS");
    assert.ok(ss.rating >= 0.9 && ss.rating <= 0.97, `${player.name} SS ${ss.rating}`);
  }
  assert.deepEqual(
    added.map((player) => player.name),
    repeat.filter((player) => player.secondStrikerAdded).map((player) => player.name),
  );
  const notForwards = players.filter((player) => !["ST", "CAM", "CF", "AM"].includes(player.positions[0].position.toUpperCase()));
  assert.ok(notForwards.every((player) => !player.secondStrikerAdded), "no SS for other positions");

  const withSs = { name: "X", positions: [{ position: "ST", rating: 1 }, { position: "SS", rating: 0.9 }], vision: 99, dribbling: 99, finish: 99, attack_awareness: 99 };
  assert.equal(seed.withSecondStrikerPosition(withSs), withSs, "an SS already in the JSON is kept");
});

test("ST6: the special players' explicit styles, each working at his main position", () => {
  const byName = Object.fromEntries(specials.map((player) => [player.name, player]));
  const expected = {
    Loki: "goal_poacher",
    "Isagi Yoichi": "hole_player",
    "Oren Kastell": "defensive_goalkeeper",
    "Dario Brask": "destroyer",
    "Tiago Marlen": "offensive_fullback",
    "Caio Venturim": "prolific_winger",
  };
  for (const [name, key] of Object.entries(expected)) {
    const player = byName[name];
    assert.ok(player, name);
    assert.equal(player.playStyle, key, name);
    assert.equal(seed.normalizePlayer(player, null).playStyle, key, `${name} through the seed`);
    assert.ok(style.isPlayerStyleActive(key, player.positions[0].position), `${name} at ${player.positions[0].position}`);
  }
});

test("client copy (apps/mobile/src/lib/playerStyle.ts) matches the server table and labels", () => {
  assert.deepEqual([...web.PLAYER_STYLE_KEYS], [...style.PLAYER_STYLE_KEYS]);
  assert.deepEqual(web.PLAYER_STYLES_BY_GROUP, style.PLAYER_STYLES_BY_GROUP);
  for (const code of [...ALL_POSITIONS, "LCB", "RWB", "LDM", "RCM", "RAM", "LST", "FW", "XYZ"]) {
    assert.equal(web.toPlayerStyleGroup(code), style.toPlayerStyleGroup(code), code);
  }
  for (const key of style.PLAYER_STYLE_KEYS) {
    assert.equal(web.PLAYER_STYLE_INFO[key].vi, style.PLAYER_STYLE_LABELS[key].vi, key);
    assert.equal(web.PLAYER_STYLE_INFO[key].en, style.PLAYER_STYLE_LABELS[key].en, key);
    assert.equal(web.playerStyleName(key), style.getPlayerStyleName(key));
    for (const field of ["traits", "strengths", "weaknesses", "pairsWith"]) {
      assert.ok(web.PLAYER_STYLE_INFO[key][field].length > 10, `${key} ${field}`);
    }
    for (const position of web.getPlayerStylePositions(key)) {
      assert.ok(style.isPlayerStyleActive(key, position), `${key} works at ${position}`);
    }
  }
  assert.deepEqual(web.getPlayerStylePositions("hole_player"), ["CAM", "LM", "RM", "SS"]);

  // logic.md 29.2: in English the descriptions are English and a style goes by its English name alone.
  const fields = ["traits", "strengths", "weaknesses", "pairsWith"];
  const vietnamese = Object.fromEntries(
    style.PLAYER_STYLE_KEYS.map((key) => [key, { ...web.PLAYER_STYLE_INFO[key] }]),
  );
  setMobileLanguage("en");
  try {
    for (const key of style.PLAYER_STYLE_KEYS) {
      const info = web.PLAYER_STYLE_INFO[key];
      // The two names are data: they do not follow the language.
      assert.equal(info.vi, style.PLAYER_STYLE_LABELS[key].vi, `${key} vi name in English`);
      assert.equal(info.en, style.PLAYER_STYLE_LABELS[key].en, `${key} en name in English`);
      assert.equal(web.playerStyleName(key), style.PLAYER_STYLE_LABELS[key].en, `${key} shown name in English`);
      for (const field of fields) {
        assert.equal(typeof info[field], "string", `${key} ${field} in English`);
        assert.ok(info[field].trim().length > 0, `${key} ${field} is empty in English`);
        assert.notEqual(info[field], vietnamese[key][field], `${key} ${field} is not translated`);
      }
    }
    assert.equal(web.playerStyleName(null), null);
  } finally {
    // The other tests of this file read the client copy in Vietnamese.
    setMobileLanguage("vi");
  }
  assert.equal(web.playerStyleName("goal_poacher"), "Tiền đạo cắm · Goal Poacher");
  assert.equal(web.PLAYER_STYLE_INFO.goal_poacher.traits, vietnamese.goal_poacher.traits, "Vietnamese again");
});

const TEMPLATE = {
  id: 68,
  name: "Isagi Yoichi",
  identityKey: null,
  playStyle: "hole_player",
  season: "legend",
  positions: [{ position: "CAM", rating: 1 }, { position: "SS", rating: 0.98 }],
  height: 175,
  finish: 93, heading: 77, jumping: 80, kickingPower: 88, lowPass: 88, loftedPass: 84, vision: 99,
  attackAwareness: 99, defenseAwareness: 70, tackle: 62, balance: 90, dribbling: 91,
  acceleration: 88, speed: 87, stamina: 92, gkKeeping: 24, gkReflex: 24, gkDiving: 24, gkReach: 24,
  preferredFoot: "right", weakFoot: 4, age: 18,
};

test("ST8: /players cards carry playStyle and playStyleName", async () => {
  const repository = {
    getUserPlayersByUserId: async () => [
      { id: 5, playerId: 68, exp: 0, level: 1, bonusAttack: 0, bonusDefense: 0, bonusAgility: 0, bonusPass: 0, bonusGoalkeeping: 0, positions: TEMPLATE.positions },
      { id: 6, playerId: 69, exp: 0, level: 1, bonusAttack: 0, bonusDefense: 0, bonusAgility: 0, bonusPass: 0, bonusGoalkeeping: 0, positions: [{ position: "CB", rating: 1 }] },
    ],
    getPlayersByIds: async () => [TEMPLATE, { ...TEMPLATE, id: 69, name: "Old Row", playStyle: "none", positions: [{ position: "CB", rating: 1 }] }],
    getUserPlayerSkills: async () => [],
  };
  const cards = await new PlayerService(repository).getMyPlayers({ id: 1 });
  assert.equal(cards[0].playStyle, "hole_player");
  assert.equal(cards[0].playStyleName, "Băng khoảng trống · Hole Player");
  assert.equal(cards[1].playStyle, null, "'none' is no style");
  assert.equal(cards[1].playStyleName, null);
});

test("ST8: club players (reference) and story grants carry the style", async () => {
  const reference = new ReferenceService({
    getPlayersByClub: async () => [{ ...TEMPLATE, playStyle: null, positions: [{ position: "CB", rating: 1 }] }],
  });
  const [clubPlayer] = await reference.getPlayersByClub(1);
  assert.ok(style.PLAYER_STYLES_BY_GROUP.CB.includes(clubPlayer.playStyle), "NULL is derived for the response");
  assert.equal(clubPlayer.playStyleName, style.getPlayerStyleName(clubPlayer.playStyle));

  const manager = {
    async findOne() {
      return { ...TEMPLATE, skills: [] };
    },
    async find() {
      return [];
    },
    create(entity, data) {
      return { ...data };
    },
    async save(entity, data) {
      return Array.isArray(data) ? data : { ...data, id: 900 };
    },
  };
  const grant = await grantStoryPlayer(manager, 1, "Isagi Yoichi");
  assert.equal(grant.playStyle, "hole_player");
  assert.equal(grant.playStyleName, "Băng khoảng trống · Hole Player");
});
