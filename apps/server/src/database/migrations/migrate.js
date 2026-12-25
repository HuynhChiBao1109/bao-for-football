const fs = require("fs");
const path = require("path");
const mysql = require("mysql2/promise");
const bcrypt = require("bcrypt");
const { config } = require("dotenv");

const PLAYER_SEASONS = new Set(["normal", "icon", "legend", "big_match", "CURRENT"]);
const PLAYER_BODIES = new Set(["normal", "fat", "thin", "NORMAL", "LEAN", "STOCKY"]);
const PLAYER_SKILLS = {
  SHOOT_THUNDER: 1,
  DRIBBLE_MAGIC: 2,
  TANK_TACKLE: 3,
  LIGHTNING_DRIBBLE: 4,
  KAISER_SHOT: 5,
  EAGLE_EYE: 6,
  IRON_GRIP: 7,
  ARC_CROSS: 8,
  CRESCENT_SHOT: 9,
};
const VALID_PLAYER_SKILLS = new Set(Object.values(PLAYER_SKILLS));
const PLAYER_SKILL_SLUGS = new Map([
  [PLAYER_SKILLS.SHOOT_THUNDER, "shoot-thunder"],
  [PLAYER_SKILLS.DRIBBLE_MAGIC, "dribble-magic"],
  [PLAYER_SKILLS.TANK_TACKLE, "tank-tackle"],
  [PLAYER_SKILLS.LIGHTNING_DRIBBLE, "lightning-dribble"],
  [PLAYER_SKILLS.KAISER_SHOT, "kaiser-shot"],
  [PLAYER_SKILLS.EAGLE_EYE, "eagle-eye"],
  [PLAYER_SKILLS.IRON_GRIP, "iron-grip"],
  [PLAYER_SKILLS.ARC_CROSS, "arc-cross"],
  [PLAYER_SKILLS.CRESCENT_SHOT, "crescent-shot"],
]);
/** Same as day 1 in src/modules/daily-login/daily-login.constants.ts. */
const DAY_ONE_PLAYER_SLUG = "hao-steven";
const CLUB_ROLE_REQUIREMENTS = new Map([
  ["GK", 1],
  ["FB", 2],
  ["CB", 2],
  ["DM", 1],
  ["CM", 1],
  ["AM", 1],
  ["W", 2],
  ["ST", 1],
]);

function loadEnv() {
  const envCandidates = [
    path.resolve(process.cwd(), "../../.env"),
    path.resolve(process.cwd(), ".env"),
    path.resolve(__dirname, "../../../../.env"),
    path.resolve(__dirname, "../../../.env"),
  ];

  const envPath = envCandidates.find((candidate) => fs.existsSync(candidate));
  if (envPath) {
    config({ path: envPath });
    console.log(`Loaded env from: ${envPath}`);
    return;
  }

  config();
  console.warn("No explicit .env file found, fallback to process environment variables.");
}

function normalizeKey(value) {
  return String(value || "")
    .trim()
    .toLowerCase();
}

function createSlug(value, fallback) {
  const slug = String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

  return slug || fallback;
}

function getPlayerSkillSlug(skill) {
  const normalized = Number(skill);
  return PLAYER_SKILL_SLUGS.get(normalized) ?? `skill-${String(skill)}`;
}

function normalizeCountry(item) {
  const name = String(item?.name || "").trim();
  const imgUrl = item?.flag ? String(item.flag).trim() : null;

  if (!name) {
    return null;
  }

  return {
    name,
    slug: createSlug(name, "country"),
    img_url: imgUrl || null,
  };
}

function flattenPlayers(value) {
  if (!Array.isArray(value)) {
    return [];
  }

  const result = [];
  for (const item of value) {
    if (Array.isArray(item)) {
      result.push(...flattenPlayers(item));
      continue;
    }

    if (item && typeof item === "object") {
      result.push(item);
    }
  }

  return result;
}

function toInt(value, fallback) {
  const num = Number(value);
  return Number.isFinite(num) ? Math.trunc(num) : fallback;
}

// Like toInt, but null (not only undefined) also falls back.
function toOptionalInt(value, fallback) {
  return value === null || value === undefined ? fallback : toInt(value, fallback);
}

// logic.md 25.38 / 5.0: preferredFoot, weakFoot and age. Missing = NULL, and the
// server then uses its fallback from the player id (player-stats.util.ts).
function toPreferredFoot(value) {
  const foot = String(value ?? "").trim().toLowerCase();
  return foot === "left" || foot === "right" ? foot : null;
}

function toOptionalRange(value, min, max) {
  const num = Number(value);
  return value === null || value === undefined || !Number.isFinite(num)
    ? null
    : Math.min(max, Math.max(min, Math.round(num)));
}

// Same formulas as src/modules/player/player-stats.util.ts (logic.md 5.0), used when
// a player in the JSON has no heading, jumping, kickingPower, attackAwareness or
// defenseAwareness.
function clampStat(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function heightFactor(height) {
  return clampStat(50 + (Number(height ?? 180) - 175) * 2.2, 30, 99);
}

function deriveHeading({ finish, balance, height }) {
  return Math.round(
    clampStat(finish * 0.4 + balance * 0.25 + heightFactor(height) * 0.35, 1, 99),
  );
}

function deriveJumping({ acceleration, balance, height }) {
  return Math.round(
    clampStat(acceleration * 0.45 + balance * 0.25 + heightFactor(height) * 0.3, 1, 99),
  );
}

function deriveKickingPower({ finish, loftedPass, balance }) {
  return Math.round(clampStat(finish * 0.45 + loftedPass * 0.35 + balance * 0.2, 1, 99));
}

// logic.md 25.27. Capped at 97 here: only the JSON gives 98+ (Loki, Isagi Yoichi = 99).
function deriveAttackAwareness({ vision, finish, dribbling, acceleration }) {
  return Math.round(
    clampStat(vision * 0.45 + finish * 0.25 + dribbling * 0.15 + acceleration * 0.15, 1, 97),
  );
}

function deriveDefenseAwareness({ tackle, vision, balance }) {
  return Math.round(clampStat(tackle * 0.55 + vision * 0.25 + balance * 0.2, 1, 97));
}

function normalizePositions(value) {
  if (!Array.isArray(value)) {
    return [];
  }

  return value
    .filter((item) => item && typeof item === "object")
    .map((item) => ({
      position: String(item.position || "").trim(),
      rating: Number(item.rating),
    }))
    .filter((item) => item.position && Number.isFinite(item.rating));
}

function normalizeSkills(value) {
  if (!Array.isArray(value)) {
    return [];
  }

  return [
    ...new Set(
      value.map((item) => toInt(item, null)).filter((item) => VALID_PLAYER_SKILLS.has(item)),
    ),
  ];
}

function normalizeRoleName(value) {
  const role = String(value || "")
    .trim()
    .toUpperCase();

  if (!role) return "ANY";
  if (role === "GK") return "GK";
  if (role === "CB" || role === "LCB" || role === "RCB") return "CB";
  if (["LB", "RB", "LWB", "RWB", "WB", "FB"].includes(role)) return "FB";
  if (["DM", "CDM", "LDM", "RDM"].includes(role)) return "DM";
  if (["CM", "LCM", "RCM"].includes(role)) return "CM";
  if (["AM", "CAM", "LAM", "RAM"].includes(role)) return "AM";
  if (["LW", "RW", "LM", "RM", "W"].includes(role)) return "W";
  if (["ST", "CF", "LST", "RST"].includes(role)) return "ST";
  return role;
}

function getPrimaryRole(player) {
  const positions = Array.isArray(player?.positions) ? [...player.positions] : [];
  const primaryPosition = positions
    .sort((left, right) => Number(right.rating ?? 0) - Number(left.rating ?? 0))
    .find((item) => item?.position)?.position;

  return normalizeRoleName(primaryPosition || player?.archetype);
}

function validateClubRoster(players, clubName) {
  if (players.length < 11) {
    throw new Error(`${clubName} must have at least 11 players. Found ${players.length}.`);
  }

  const roleCounts = new Map();
  for (const player of players) {
    const role = getPrimaryRole(player);
    roleCounts.set(role, (roleCounts.get(role) ?? 0) + 1);
  }

  const missing = [];
  for (const [role, required] of CLUB_ROLE_REQUIREMENTS) {
    const current = roleCounts.get(role) ?? 0;
    if (current < required) {
      missing.push(`${role} ${current}/${required}`);
    }
  }

  if (missing.length > 0) {
    throw new Error(`${clubName} roster is missing required positions: ${missing.join(", ")}.`);
  }
}

function normalizeJsonValue(value) {
  if (value == null) {
    return null;
  }

  if (typeof value === "string") {
    try {
      return JSON.parse(value);
    } catch {
      return value;
    }
  }

  return value;
}

function serializeQueryValue(value) {
  if (Array.isArray(value) || (value && typeof value === "object")) {
    return JSON.stringify(value);
  }

  return value;
}

function toDbDateTime(value, fallback = "2099-12-31T23:59:59.000Z") {
  const date = new Date(value || fallback);
  if (Number.isNaN(date.getTime())) {
    throw new Error(`Invalid datetime value: ${value}`);
  }

  return date.toISOString().slice(0, 19).replace("T", " ");
}

function toDateTimeKey(value) {
  if (value instanceof Date) {
    const pad = (item) => String(item).padStart(2, "0");
    return (
      [value.getFullYear(), pad(value.getMonth() + 1), pad(value.getDate())].join("-") +
      ` ${pad(value.getHours())}:${pad(value.getMinutes())}:${pad(value.getSeconds())}`
    );
  }

  return String(value || "")
    .trim()
    .replace("T", " ")
    .replace(/\.\d+Z?$/, "")
    .slice(0, 19);
}

function sameDateTime(left, right) {
  return toDateTimeKey(left) === toDateTimeKey(right);
}

function normalizePlayer(item, leagueCountryName) {
  const name = String(item?.name || "").trim();
  if (!name) {
    return null;
  }

  const season = String(item?.season || "").trim();
  const bodyType = String(item?.bodyType || "").trim();

  if (!season || !PLAYER_SEASONS.has(season)) {
    throw new Error(
      `Unsupported player season '${season}' for ${name}. Add it to EPlayerSeason first.`,
    );
  }

  if (!bodyType || !PLAYER_BODIES.has(bodyType)) {
    throw new Error(
      `Unsupported player bodyType '${bodyType}' for ${name}. Add it to EPlayerBody first.`,
    );
  }

  const positions = normalizePositions(item?.positions);
  const isGoalkeeper =
    positions.some((position) => normalizeRoleName(position.position) === "GK") ||
    normalizeRoleName(item?.archetype) === "GK";
  const goalkeeperFallback = isGoalkeeper ? 75 : 24;
  const height = toInt(item?.height, 180);
  const finish = toInt(item?.finish, 75);
  const loftedPass = toInt(item?.loftedPass, 75);
  const balance = toInt(item?.balance, 75);
  const acceleration = toInt(item?.acceleration, 75);
  const vision = toInt(item?.vision, 75);
  const tackle = toInt(item?.tackle, 75);
  const dribbling = toInt(item?.dribbling, 75);

  // Keys are DB column names (logic.md 5.0, migration 1787491200000).
  return {
    name,
    season,
    slug: createSlug(name, "player"),
    countryName: String(item?.country || leagueCountryName || "").trim() || null,
    height,
    body_type: bodyType,
    low_pass: toInt(item?.lowPass, 75),
    lofted_pass: loftedPass,
    vision,
    finish,
    heading: toOptionalInt(item?.heading, deriveHeading({ finish, balance, height })),
    jumping: toOptionalInt(item?.jumping, deriveJumping({ acceleration, balance, height })),
    kicking_power: toOptionalInt(
      item?.kickingPower,
      deriveKickingPower({ finish, loftedPass, balance }),
    ),
    attack_awareness: toOptionalInt(
      item?.attackAwareness,
      deriveAttackAwareness({ vision, finish, dribbling, acceleration }),
    ),
    defense_awareness: toOptionalInt(
      item?.defenseAwareness,
      deriveDefenseAwareness({ tackle, vision, balance }),
    ),
    // logic.md 25.38 feet; age is display only (5.0).
    preferred_foot: toPreferredFoot(item?.preferredFoot),
    weak_foot: toOptionalRange(item?.weakFoot, 1, 5),
    age: toOptionalRange(item?.age, 15, 45),
    tackle,
    balance,
    dribbling,
    acceleration,
    speed: toInt(item?.speed, 75),
    stamina: toInt(item?.stamina, 75),
    gk_keeping: toInt(item?.gkKeeping, goalkeeperFallback),
    gk_reflex: toInt(item?.gkReflex, goalkeeperFallback),
    gk_diving: toInt(item?.gkDiving, goalkeeperFallback),
    gk_reach: toInt(item?.gkReach, goalkeeperFallback),
    positions,
    skills: normalizeSkills(item?.skills),
    archetype: String(item?.archetype || "").trim() || null,
    // logic.md 6.5: versions of one footballer ("Isagi Yoichi Legend") set it to the
    // same key; empty = derived from the name.
    identityKey: String(item?.identityKey || "").trim().toLowerCase() || null,
    // logic.md 5.10 ST4: an explicit style (or "none") wins; empty = derived.
    playStyle: normalizeStoredPlayStyle(item?.playStyle),
  };
}

// logic.md 6.5. Keep in step with deriveIdentityKey in
// src/modules/player/player-identity.util.ts (the server and migrations use that one).
const IDENTITY_VARIANT_WORDS = new Set([
  "legend",
  "legends",
  "icon",
  "icons",
  "hero",
  "heroes",
  "prime",
  "special",
  "redlock",
  "toty",
  "tots",
  "totw",
  "potm",
  "evolution",
  "evo",
]);

function deriveIdentityKey(name) {
  const words = String(name ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/gi, "d")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  const isVersionWord = (word) => IDENTITY_VARIANT_WORDS.has(word) || /^(\d{2}|\d{4})$/.test(word);
  while (words.length > 1 && isVersionWord(words[words.length - 1])) words.pop();
  return words.join("-");
}

// ─── logic.md 5.10: player styles ───────────────────────────────────────────
// Keep in step with src/modules/player/player-style.util.ts (the server reads the
// stored value through it and derives the same style while it is NULL);
// test/player-style.test.js compares the two.

const PLAY_STYLE_NONE = "none";

const PLAY_STYLES_BY_GROUP = {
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
};

const PLAY_STYLE_KEYS = new Set(Object.values(PLAY_STYLES_BY_GROUP).flat());

const PLAY_STYLE_POSITION_GROUPS = {
  GK: "GK",
  CB: "CB", LCB: "CB", RCB: "CB", SW: "CB",
  LB: "FB", RB: "FB", LWB: "FB", RWB: "FB", WB: "FB", FB: "FB",
  CDM: "DM", DM: "DM", LDM: "DM", RDM: "DM", DMF: "DM",
  CM: "CM", LCM: "CM", RCM: "CM", CMF: "CM",
  CAM: "AM", AM: "AM", LAM: "AM", RAM: "AM", AMF: "AM",
  LW: "W", RW: "W", W: "W", LWF: "W", RWF: "W",
  LM: "WM", RM: "WM", LMF: "WM", RMF: "WM",
  ST: "ST", CF: "ST", LST: "ST", RST: "ST", FW: "ST", LF: "ST", RF: "ST", ST2: "ST",
  SS: "SS",
};

// ST5: stats (camelCase engine names) and weights; height goes through heightFactor.
const PLAY_STYLE_FIT = {
  goal_poacher: { speed: 0.3, acceleration: 0.25, finish: 0.3, attackAwareness: 0.15 },
  target_man: { heading: 0.3, jumping: 0.2, balance: 0.25, finish: 0.1, height: 0.15 },
  fox_in_the_box: { finish: 0.45, attackAwareness: 0.35, balance: 0.1, heading: 0.1 },
  dummy_runner: { stamina: 0.3, speed: 0.2, acceleration: 0.15, attackAwareness: 0.25, vision: 0.1 },
  deep_lying_forward: { lowPass: 0.3, vision: 0.3, balance: 0.2, dribbling: 0.2 },
  hole_player: { attackAwareness: 0.3, stamina: 0.25, finish: 0.2, acceleration: 0.15, dribbling: 0.1 },
  creative_playmaker: { vision: 0.3, dribbling: 0.3, lowPass: 0.25, balance: 0.15 },
  box_to_box: { stamina: 0.4, tackle: 0.2, speed: 0.15, lowPass: 0.15, defenseAwareness: 0.1 },
  orchestrator: { lowPass: 0.35, vision: 0.35, loftedPass: 0.2, balance: 0.1 },
  destroyer: { tackle: 0.35, defenseAwareness: 0.2, stamina: 0.2, balance: 0.15, acceleration: 0.1 },
  anchor_man: { defenseAwareness: 0.4, tackle: 0.3, balance: 0.2, heading: 0.1 },
  prolific_winger: { speed: 0.25, acceleration: 0.2, dribbling: 0.25, finish: 0.3 },
  roaming_flank: { vision: 0.3, lowPass: 0.25, dribbling: 0.25, attackAwareness: 0.2 },
  cross_specialist: { loftedPass: 0.5, speed: 0.2, stamina: 0.15, acceleration: 0.15 },
  offensive_fullback: { stamina: 0.3, speed: 0.25, loftedPass: 0.25, acceleration: 0.2 },
  defensive_fullback: { tackle: 0.35, defenseAwareness: 0.35, balance: 0.15, heading: 0.15 },
  fullback_finisher: { finish: 0.3, dribbling: 0.25, attackAwareness: 0.25, acceleration: 0.2 },
  build_up: { lowPass: 0.35, vision: 0.25, loftedPass: 0.2, balance: 0.1, defenseAwareness: 0.1 },
  offensive_goalkeeper: { speed: 0.25, acceleration: 0.25, gkReach: 0.25, defenseAwareness: 0.25 },
  defensive_goalkeeper: { gkReflex: 0.4, gkDiving: 0.3, gkKeeping: 0.3 },
};

// ST4: typical fit per position (league.json mean, 2026-12-21); WM / SS borrow W, AM, ST.
const PLAY_STYLE_FIT_BASELINE = {
  GK: { offensive_goalkeeper: 60.5, defensive_goalkeeper: 84.1 },
  CB: { build_up: 69.5, destroyer: 79.9 },
  FB: { offensive_fullback: 79.0, defensive_fullback: 72.1, fullback_finisher: 62.7 },
  DM: { destroyer: 79.5, anchor_man: 77.3, orchestrator: 79.1 },
  CM: { box_to_box: 78.9, orchestrator: 82.9 },
  AM: { hole_player: 83.1, creative_playmaker: 87.8 },
  W: { prolific_winger: 89.3, roaming_flank: 85.3, creative_playmaker: 84.9, cross_specialist: 82.7 },
  WM: { roaming_flank: 85.3, cross_specialist: 82.7, creative_playmaker: 84.9, hole_player: 83.1 },
  ST: { goal_poacher: 91.7, target_man: 80.2, fox_in_the_box: 88.4, dummy_runner: 85.1, deep_lying_forward: 78.7 },
  SS: { hole_player: 83.1, creative_playmaker: 87.8, dummy_runner: 85.1, deep_lying_forward: 78.7 },
};

const PLAY_STYLE_DRAW_TEMPERATURE = 2.5;
const PLAY_STYLE_MISSING_STAT = 70;

// ST1: a key, "none", or null when missing / unknown.
function normalizeStoredPlayStyle(value) {
  const text = String(value ?? "")
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_");
  if (!text) return null;
  if (text === PLAY_STYLE_NONE || text === "no_style") return PLAY_STYLE_NONE;
  return PLAY_STYLE_KEYS.has(text) ? text : null;
}

function getPlayStylesForPosition(position) {
  const group = PLAY_STYLE_POSITION_GROUPS[String(position ?? "").trim().toUpperCase()];
  return group ? PLAY_STYLES_BY_GROUP[group] : [];
}

// FNV-1a over the UTF-16 code units, as 0..1 (same as playerStyleHash01).
function playStyleHash01(text) {
  let hash = 0x811c9dc5;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return (hash >>> 0) / 0x100000000;
}

function getPlayStyleFit(style, stats) {
  let sum = 0;
  let total = 0;
  for (const [key, weight] of Object.entries(PLAY_STYLE_FIT[style])) {
    const raw = key === "height" ? heightFactor(stats.height) : Number(stats[key]);
    sum += (Number.isFinite(raw) ? raw : PLAY_STYLE_MISSING_STAT) * weight;
    total += weight;
  }
  return total > 0 ? sum / total : PLAY_STYLE_MISSING_STAT;
}

function getPlayStylePrimaryPosition(positions) {
  let best = null;
  for (const item of Array.isArray(positions) ? positions : []) {
    const position = String(item?.position ?? "").trim();
    if (!position) continue;
    const rating = Number.isFinite(Number(item?.rating)) ? Number(item.rating) : 1;
    if (!best || rating > best.rating) best = { position, rating };
  }
  return best?.position ?? null;
}

// ST4 (2): a draw over the main position's list, weighted by fit, seeded by identity.
// `player` uses camelCase stats plus identityKey and positions.
function derivePlayStyle(player) {
  const group =
    PLAY_STYLE_POSITION_GROUPS[String(getPlayStylePrimaryPosition(player.positions) ?? "").trim().toUpperCase()];
  if (!group) return null;
  const options = PLAY_STYLES_BY_GROUP[group];
  const baseline = PLAY_STYLE_FIT_BASELINE[group];
  const fits = options.map((style) => getPlayStyleFit(style, player) - Number(baseline[style] ?? 0));
  const best = Math.max(...fits);
  const weights = fits.map((fit) => Math.exp((fit - best) / PLAY_STYLE_DRAW_TEMPERATURE));
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  let roll = playStyleHash01(`${player.identityKey}:play-style`) * total;
  for (let index = 0; index < options.length; index += 1) {
    roll -= weights[index];
    if (roll < 0) return options[index];
  }
  return options[options.length - 1];
}

// A players row (snake_case) as the camelCase source derivePlayStyle reads.
function toPlayStyleSource(row) {
  const finish = Number(row.finish);
  const balance = Number(row.balance);
  const acceleration = Number(row.acceleration);
  const vision = Number(row.vision);
  const tackle = Number(row.tackle);
  const dribbling = Number(row.dribbling);
  const height = row.height;
  return {
    identityKey: String(row.identity_key || "").trim().toLowerCase() || deriveIdentityKey(row.name),
    positions: normalizeJsonValue(row.positions) ?? [],
    height,
    finish,
    heading: row.heading ?? deriveHeading({ finish, balance, height }),
    jumping: row.jumping ?? deriveJumping({ acceleration, balance, height }),
    lowPass: Number(row.low_pass),
    loftedPass: Number(row.lofted_pass),
    vision,
    tackle,
    balance,
    dribbling,
    acceleration,
    speed: Number(row.speed),
    stamina: Number(row.stamina),
    attackAwareness:
      row.attack_awareness ?? deriveAttackAwareness({ vision, finish, dribbling, acceleration }),
    defenseAwareness: row.defense_awareness ?? deriveDefenseAwareness({ tackle, vision, balance }),
    gkKeeping: Number(row.gk_keeping),
    gkReflex: Number(row.gk_reflex),
    gkDiving: Number(row.gk_diving),
    gkReach: Number(row.gk_reach),
  };
}

// ST7: ST / CAM players who suit a second striker get SS as a secondary position.
const SECOND_STRIKER_SOURCE_GROUPS = new Set(["ST", "AM"]);

function withSecondStrikerPosition(player) {
  const positions = Array.isArray(player.positions) ? player.positions : [];
  if (!positions.length || positions.some((item) => String(item.position).toUpperCase() === "SS")) {
    return player;
  }
  const group =
    PLAY_STYLE_POSITION_GROUPS[String(getPlayStylePrimaryPosition(positions) ?? "").toUpperCase()];
  if (!SECOND_STRIKER_SOURCE_GROUPS.has(group)) return player;
  const fit =
    Number(player.vision) * 0.3 +
    Number(player.dribbling) * 0.3 +
    Number(player.finish) * 0.25 +
    Number(player.attack_awareness) * 0.15;
  const chance = Math.min(0.75, Math.max(0, (fit - 82) / 12));
  const identityKey = player.identityKey || deriveIdentityKey(player.name);
  if (!(playStyleHash01(`${identityKey}:second-striker`) < chance)) return player;
  const rating = Math.round((0.9 + 0.07 * Math.min(1, Math.max(0, (fit - 80) / 15))) * 100) / 100;
  return {
    ...player,
    positions: [...positions, { position: "SS", rating }],
    secondStrikerAdded: { position: "SS", rating },
  };
}

function normalizeLeague(item) {
  const name = String(item?.name || "").trim();
  const imgUrl = item?.logo ? String(item.logo).trim() : null;
  const countryName = String(item?.country || "").trim();

  if (!name || !countryName) {
    return null;
  }

  const clubs = Array.isArray(item?.clubs)
    ? item.clubs
        .map((club) => {
          const clubName = String(club?.name || "").trim();
          const clubImgUrl = club?.img_url ? String(club.img_url).trim() : null;

          if (!clubName) {
            return null;
          }

          const players = flattenPlayers(club?.players)
            .map((player) => normalizePlayer(player, countryName))
            .filter(Boolean)
            .map((player) => ({ ...player, skills: [] }))
            // logic.md 5.10 ST7: SS as a secondary position for suitable ST / CAM.
            .map(withSecondStrikerPosition);
          validateClubRoster(players, clubName);

          return {
            name: clubName,
            slug: createSlug(clubName, "club"),
            img_url: clubImgUrl || null,
            players,
          };
        })
        .filter(Boolean)
    : [];

  return {
    name,
    countryName,
    img_url: imgUrl || null,
    clubs,
  };
}

function buildDbConfig() {
  const host = process.env.MYSQL_HOST;
  const port = Number(process.env.MYSQL_PORT || 3306);
  const user = process.env.MYSQL_USER;
  const password = process.env.MYSQL_PASSWORD;
  const database = process.env.MYSQL_DATABASE;

  if (!host || !user || !database) {
    throw new Error(
      "Missing DB config. Required: MYSQL_HOST, MYSQL_USER, MYSQL_DATABASE (and optional MYSQL_PASSWORD, MYSQL_PORT).",
    );
  }

  return {
    host,
    port,
    user,
    password,
    database,
    multipleStatements: false,
  };
}

async function insertBatch(connection, table, columns, rows) {
  if (rows.length === 0) {
    return;
  }

  const chunkSize = 200;
  for (let i = 0; i < rows.length; i += chunkSize) {
    const chunk = rows
      .slice(i, i + chunkSize)
      .map((row) => row.map((value) => serializeQueryValue(value)));
    await connection.query(`INSERT INTO ${table} (${columns}) VALUES ?`, [chunk]);
  }
}

async function getCountryIdMap(connection) {
  const [countryRows] = await connection.execute("SELECT id, name FROM countries");
  const countryIdByName = new Map();
  for (const row of countryRows) {
    countryIdByName.set(normalizeKey(row.name), row.id);
  }

  return countryIdByName;
}

async function ensureSkillEnums(connection) {
  const enumValues = [...VALID_PLAYER_SKILLS]
    .sort((left, right) => left - right)
    .map((skill) => `'${skill}'`)
    .join(",");
  await connection.execute(`ALTER TABLE player_skills MODIFY skill ENUM(${enumValues}) NOT NULL`);
  await connection.execute(
    `ALTER TABLE user_player_skills MODIFY skill ENUM(${enumValues}) NOT NULL`,
  );
}

// logic.md 6.5: the column of the AddPlayerIdentityKey migration, for a database the
// app has not synchronised yet. DDL commits on its own, so it runs before the seed's
// writes (next to ensureSkillEnums).
async function ensureIdentityKeyColumn(connection) {
  const [rows] = await connection.execute(
    "SELECT COUNT(*) AS n FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'players' AND COLUMN_NAME = 'identity_key'",
  );
  if (Number(rows[0]?.n ?? 0) === 0) {
    await connection.execute("ALTER TABLE players ADD COLUMN identity_key VARCHAR(120) NULL");
  }
}

// logic.md 25.38 / 5.0: the columns of the AddPlayerFootAndAge migration, for a
// database that has not run it yet (VARCHAR / INT, never ENUM).
async function ensureFootAndAgeColumns(connection) {
  const columns = [
    ["preferred_foot", "VARCHAR(5) NULL"],
    ["weak_foot", "INT NULL"],
    ["age", "INT NULL"],
  ];
  for (const [name, type] of columns) {
    const [rows] = await connection.execute(
      "SELECT COUNT(*) AS n FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'players' AND COLUMN_NAME = ?",
      [name],
    );
    if (Number(rows[0]?.n ?? 0) === 0) {
      await connection.execute(`ALTER TABLE players ADD COLUMN ${name} ${type}`);
    }
  }
}

// logic.md 6.5: a key set in the JSON wins; otherwise a key already in the database
// (set by an admin) is kept; otherwise it is derived from the name.
async function syncPlayerIdentityKeys(connection, leagues, specialPlayers) {
  const explicit = new Map();
  const remember = (player) => {
    if (player?.identityKey) {
      explicit.set(`${normalizeKey(player.name)}|${String(player.season)}`, player.identityKey);
    }
  };
  leagues.forEach((league) => league.clubs.forEach((club) => club.players.forEach(remember)));
  specialPlayers.forEach(remember);

  const [rows] = await connection.execute("SELECT id, name, season, identity_key FROM players");
  let updated = 0;
  for (const row of rows) {
    const wanted =
      explicit.get(`${normalizeKey(row.name)}|${String(row.season)}`) ||
      String(row.identity_key || "").trim() ||
      deriveIdentityKey(row.name);
    if (wanted !== row.identity_key) {
      await connection.execute("UPDATE players SET identity_key = ? WHERE id = ?", [wanted, row.id]);
      updated += 1;
    }
  }
  return { updated };
}

// logic.md 5.10 ST1: the column of the AddPlayerPlayStyle migration, for a database
// that has not run it yet (VARCHAR, never ENUM).
async function ensurePlayStyleColumn(connection) {
  const [rows] = await connection.execute(
    "SELECT COUNT(*) AS n FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'players' AND COLUMN_NAME = 'play_style'",
  );
  if (Number(rows[0]?.n ?? 0) === 0) {
    await connection.execute("ALTER TABLE players ADD COLUMN play_style VARCHAR(32) NULL");
  }
}

// logic.md 5.10 ST4 (3): a style in the JSON (or "none") wins; otherwise a valid
// style already in the database (set by an admin, or an earlier seed) is kept;
// otherwise it is derived from the stored stats. Runs after the identity keys.
async function syncPlayerPlayStyles(connection, leagues, specialPlayers) {
  const explicit = new Map();
  const remember = (player) => {
    if (player?.playStyle) {
      explicit.set(`${normalizeKey(player.name)}|${String(player.season)}`, player.playStyle);
    }
  };
  leagues.forEach((league) => league.clubs.forEach((club) => club.players.forEach(remember)));
  specialPlayers.forEach(remember);

  const [rows] = await connection.execute(
    "SELECT id, name, season, identity_key, play_style, positions, height, low_pass, lofted_pass, vision, finish, heading, jumping, attack_awareness, defense_awareness, tackle, balance, dribbling, acceleration, speed, stamina, gk_keeping, gk_reflex, gk_diving, gk_reach FROM players",
  );
  const counts = {};
  let updated = 0;
  for (const row of rows) {
    const wanted =
      explicit.get(`${normalizeKey(row.name)}|${String(row.season)}`) ??
      normalizeStoredPlayStyle(row.play_style) ??
      derivePlayStyle(toPlayStyleSource(row));
    counts[wanted ?? "no style"] = (counts[wanted ?? "no style"] ?? 0) + 1;
    if ((wanted ?? null) !== (row.play_style ?? null)) {
      await connection.execute("UPDATE players SET play_style = ? WHERE id = ?", [wanted, row.id]);
      updated += 1;
    }
  }
  return { updated, counts };
}

// logic.md 5.10 ST7: owned copies of a player who got SS from the seed get it too
// (added only, nothing removed). user_players keep their own positions copy.
async function syncOwnedSecondStrikerPositions(connection, leagues) {
  const added = new Map();
  leagues.forEach((league) =>
    league.clubs.forEach((club) =>
      club.players.forEach((player) => {
        if (player.secondStrikerAdded) {
          added.set(`${normalizeKey(player.name)}|${String(player.season)}`, player.secondStrikerAdded);
        }
      }),
    ),
  );
  if (!added.size) return { updated: 0 };

  const [playerRows] = await connection.execute("SELECT id, name, season FROM players");
  const entryByPlayerId = new Map();
  for (const row of playerRows) {
    const entry = added.get(`${normalizeKey(row.name)}|${String(row.season)}`);
    if (entry) entryByPlayerId.set(String(row.id), entry);
  }
  if (!entryByPlayerId.size) return { updated: 0 };

  const ids = [...entryByPlayerId.keys()];
  const [owned] = await connection.execute(
    `SELECT id, player_id, positions FROM user_players WHERE player_id IN (${ids.map(() => "?").join(", ")})`,
    ids,
  );
  let updated = 0;
  for (const row of owned) {
    const positions = normalizeJsonValue(row.positions);
    const list = Array.isArray(positions) ? positions : [];
    if (list.some((item) => String(item?.position ?? "").toUpperCase() === "SS")) continue;
    const entry = entryByPlayerId.get(String(row.player_id));
    await connection.execute("UPDATE user_players SET positions = ? WHERE id = ?", [
      JSON.stringify([...list, entry]),
      row.id,
    ]);
    updated += 1;
  }
  return { updated };
}

async function migrateCountries(connection) {
  const rawData = fs.readFileSync(path.resolve(__dirname, "country.json"), "utf8");
  const countries = JSON.parse(rawData).map(normalizeCountry).filter(Boolean);

  const [existingRows] = await connection.execute("SELECT id, name, slug, img_url FROM countries");
  const existingByName = new Map();
  for (const row of existingRows) {
    existingByName.set(normalizeKey(row.name), row);
  }

  const toInsert = [];
  const toUpdate = [];

  for (const country of countries) {
    const existing = existingByName.get(normalizeKey(country.name));
    if (!existing) {
      toInsert.push([country.name, country.slug, country.img_url]);
      continue;
    }

    if (
      (existing.slug || null) !== country.slug ||
      (existing.img_url || null) !== country.img_url
    ) {
      toUpdate.push([country.slug, country.img_url, existing.id]);
    }
  }

  await insertBatch(connection, "countries", "name, slug, img_url", toInsert);

  for (const [slug, imgUrl, id] of toUpdate) {
    await connection.execute("UPDATE countries SET slug = ?, img_url = ? WHERE id = ?", [
      slug,
      imgUrl,
      id,
    ]);
  }

  return {
    inserted: toInsert.length,
    updated: toUpdate.length,
  };
}

async function migrateLeagues(connection, leagues, countryIdByName) {
  const unresolvedCountries = new Set();
  const leaguesWithCountryId = leagues
    .map((league) => {
      const countryId = countryIdByName.get(normalizeKey(league.countryName));
      if (!countryId) {
        unresolvedCountries.add(league.countryName);
        return null;
      }

      return {
        ...league,
        countryId,
      };
    })
    .filter(Boolean);

  if (unresolvedCountries.size > 0) {
    throw new Error(
      `Cannot resolve country_id for: ${Array.from(unresolvedCountries).join(", ")}. Run country migration first or fix country names in league.json.`,
    );
  }

  const [existingRows] = await connection.execute(
    "SELECT id, name, img_url, country_id FROM leagues",
  );
  const existingByName = new Map();
  for (const row of existingRows) {
    existingByName.set(normalizeKey(row.name), row);
  }

  const toInsert = [];
  const toUpdate = [];

  for (const league of leaguesWithCountryId) {
    const existing = existingByName.get(normalizeKey(league.name));
    if (!existing) {
      toInsert.push([league.name, league.img_url, league.countryId]);
      continue;
    }

    const isImgChanged = (existing.img_url || null) !== league.img_url;
    const isCountryChanged = String(existing.country_id) !== String(league.countryId);

    if (isImgChanged || isCountryChanged) {
      toUpdate.push([league.img_url, league.countryId, existing.id]);
    }
  }

  await insertBatch(connection, "leagues", "name, img_url, country_id", toInsert);

  for (const [imgUrl, countryId, id] of toUpdate) {
    await connection.execute("UPDATE leagues SET img_url = ?, country_id = ? WHERE id = ?", [
      imgUrl,
      countryId,
      id,
    ]);
  }

  const [allLeagueRows] = await connection.execute("SELECT id, name, country_id FROM leagues");
  const leagueByName = new Map();
  for (const row of allLeagueRows) {
    leagueByName.set(normalizeKey(row.name), row);
  }

  return {
    inserted: toInsert.length,
    updated: toUpdate.length,
    data: leaguesWithCountryId,
    leagueByName,
  };
}

async function migrateClubs(connection, leaguesWithCountryId, leagueByName) {
  const clubsWithRefs = [];

  for (const league of leaguesWithCountryId) {
    const dbLeague = leagueByName.get(normalizeKey(league.name));
    if (!dbLeague) {
      throw new Error(`Cannot resolve league_id for league '${league.name}'.`);
    }

    for (const club of league.clubs) {
      clubsWithRefs.push({
        name: club.name,
        slug: club.slug,
        img_url: club.img_url,
        leagueId: dbLeague.id,
        countryId: dbLeague.country_id,
        players: club.players,
      });
    }
  }

  const [existingRows] = await connection.execute("SELECT id, name, img_url, league_id FROM clubs");
  const existingByKey = new Map();
  for (const row of existingRows) {
    const key = `${normalizeKey(row.name)}|${String(row.league_id)}`;
    existingByKey.set(key, row);
  }

  const toInsert = [];
  const toUpdate = [];

  for (const club of clubsWithRefs) {
    const key = `${normalizeKey(club.name)}|${String(club.leagueId)}`;
    const existing = existingByKey.get(key);

    if (!existing) {
      toInsert.push([club.name, club.slug, club.img_url, club.leagueId]);
      continue;
    }

    if (
      (existing.slug || null) !== (club.slug || null) ||
      (existing.img_url || null) !== (club.img_url || null)
    ) {
      toUpdate.push([club.slug, club.img_url, existing.id]);
    }
  }

  await insertBatch(connection, "clubs", "name, slug, img_url, league_id", toInsert);

  for (const [slug, imgUrl, id] of toUpdate) {
    await connection.execute("UPDATE clubs SET slug = ?, img_url = ? WHERE id = ?", [
      slug,
      imgUrl,
      id,
    ]);
  }

  const [allClubRows] = await connection.execute("SELECT id, name, league_id FROM clubs");
  const clubByKey = new Map();
  for (const row of allClubRows) {
    const key = `${normalizeKey(row.name)}|${String(row.league_id)}`;
    clubByKey.set(key, row);
  }

  return {
    inserted: toInsert.length,
    updated: toUpdate.length,
    data: clubsWithRefs,
    clubByKey,
  };
}

async function migratePlayers(connection, clubsWithRefs, clubByKey, countryIdByName) {
  const [existingRows] = await connection.execute(
    "SELECT id, name, slug, season, country_id, club_id, height, body_type, low_pass, lofted_pass, vision, finish, heading, jumping, kicking_power, attack_awareness, defense_awareness, preferred_foot, weak_foot, age, tackle, balance, dribbling, acceleration, speed, stamina, gk_keeping, gk_reflex, gk_diving, gk_reach, positions FROM players",
  );

  const existingByKey = new Map();
  for (const row of existingRows) {
    const key = `${normalizeKey(row.name)}|${String(row.season)}`;
    existingByKey.set(key, row);
  }

  const toInsert = [];
  const toUpdate = [];

  for (const club of clubsWithRefs) {
    const clubKey = `${normalizeKey(club.name)}|${String(club.leagueId)}`;
    const dbClub = clubByKey.get(clubKey);

    if (!dbClub) {
      throw new Error(`Cannot resolve club_id for club '${club.name}'.`);
    }

    for (const player of club.players) {
      const countryId = player.countryName
        ? (countryIdByName.get(normalizeKey(player.countryName)) ?? null)
        : club.countryId;

      const record = {
        name: player.name,
        slug: player.slug,
        season: player.season,
        country_id: countryId,
        club_id: dbClub.id,
        height: player.height,
        body_type: player.body_type,
        low_pass: player.low_pass,
        lofted_pass: player.lofted_pass,
        vision: player.vision,
        finish: player.finish,
        heading: player.heading,
        jumping: player.jumping,
        kicking_power: player.kicking_power,
        attack_awareness: player.attack_awareness,
        defense_awareness: player.defense_awareness,
        preferred_foot: player.preferred_foot,
        weak_foot: player.weak_foot,
        age: player.age,
        tackle: player.tackle,
        balance: player.balance,
        dribbling: player.dribbling,
        acceleration: player.acceleration,
        speed: player.speed,
        stamina: player.stamina,
        gk_keeping: player.gk_keeping,
        gk_reflex: player.gk_reflex,
        gk_diving: player.gk_diving,
        gk_reach: player.gk_reach,
        positions: normalizePositions(player.positions),
      };

      const key = `${normalizeKey(record.name)}|${String(record.season)}`;
      const existing = existingByKey.get(key);

      if (!existing) {
        toInsert.push([
          record.name,
          record.slug,
          record.season,
          record.country_id,
          record.club_id,
          record.height,
          record.body_type,
          record.low_pass,
          record.lofted_pass,
          record.vision,
          record.finish,
          record.heading,
          record.jumping,
          record.kicking_power,
          record.attack_awareness,
          record.defense_awareness,
          record.preferred_foot,
          record.weak_foot,
          record.age,
          record.tackle,
          record.balance,
          record.dribbling,
          record.acceleration,
          record.speed,
          record.stamina,
          record.gk_keeping,
          record.gk_reflex,
          record.gk_diving,
          record.gk_reach,
          record.positions,
        ]);
        continue;
      }

      const changed =
        String(existing.slug || "") !== String(record.slug || "") ||
        String(existing.country_id) !== String(record.country_id) ||
        String(existing.club_id) !== String(record.club_id) ||
        Number(existing.height) !== Number(record.height) ||
        String(existing.body_type) !== String(record.body_type) ||
        Number(existing.low_pass) !== Number(record.low_pass) ||
        Number(existing.lofted_pass) !== Number(record.lofted_pass) ||
        Number(existing.vision) !== Number(record.vision) ||
        Number(existing.finish) !== Number(record.finish) ||
        Number(existing.heading) !== Number(record.heading) ||
        Number(existing.jumping) !== Number(record.jumping) ||
        Number(existing.kicking_power) !== Number(record.kicking_power) ||
        Number(existing.attack_awareness) !== Number(record.attack_awareness) ||
        Number(existing.defense_awareness) !== Number(record.defense_awareness) ||
        (record.preferred_foot != null && String(existing.preferred_foot ?? "") !== String(record.preferred_foot)) ||
        (record.weak_foot != null && String(existing.weak_foot ?? "") !== String(record.weak_foot)) ||
        (record.age != null && String(existing.age ?? "") !== String(record.age)) ||
        Number(existing.tackle) !== Number(record.tackle) ||
        Number(existing.balance) !== Number(record.balance) ||
        Number(existing.dribbling) !== Number(record.dribbling) ||
        Number(existing.acceleration) !== Number(record.acceleration) ||
        Number(existing.speed) !== Number(record.speed) ||
        Number(existing.stamina) !== Number(record.stamina) ||
        Number(existing.gk_keeping) !== Number(record.gk_keeping) ||
        Number(existing.gk_reflex) !== Number(record.gk_reflex) ||
        Number(existing.gk_diving) !== Number(record.gk_diving) ||
        Number(existing.gk_reach) !== Number(record.gk_reach) ||
        JSON.stringify(normalizeJsonValue(existing.positions)) !== JSON.stringify(record.positions);

      if (changed) {
        toUpdate.push([
          record.slug,
          record.country_id,
          record.club_id,
          record.height,
          record.body_type,
          record.low_pass,
          record.lofted_pass,
          record.vision,
          record.finish,
          record.heading,
          record.jumping,
          record.kicking_power,
          record.attack_awareness,
          record.defense_awareness,
          record.preferred_foot,
          record.weak_foot,
          record.age,
          record.tackle,
          record.balance,
          record.dribbling,
          record.acceleration,
          record.speed,
          record.stamina,
          record.gk_keeping,
          record.gk_reflex,
          record.gk_diving,
          record.gk_reach,
          JSON.stringify(record.positions),
          existing.id,
        ]);
      }
    }
  }

  await insertBatch(
    connection,
    "players",
    "name, slug, season, country_id, club_id, height, body_type, low_pass, lofted_pass, vision, finish, heading, jumping, kicking_power, attack_awareness, defense_awareness, preferred_foot, weak_foot, age, tackle, balance, dribbling, acceleration, speed, stamina, gk_keeping, gk_reflex, gk_diving, gk_reach, positions",
    toInsert,
  );

  for (const values of toUpdate) {
    await connection.execute(
      "UPDATE players SET slug = ?, country_id = ?, club_id = ?, height = ?, body_type = ?, low_pass = ?, lofted_pass = ?, vision = ?, finish = ?, heading = ?, jumping = ?, kicking_power = ?, attack_awareness = ?, defense_awareness = ?, preferred_foot = COALESCE(?, preferred_foot), weak_foot = COALESCE(?, weak_foot), age = COALESCE(?, age), tackle = ?, balance = ?, dribbling = ?, acceleration = ?, speed = ?, stamina = ?, gk_keeping = ?, gk_reflex = ?, gk_diving = ?, gk_reach = ?, positions = ? WHERE id = ?",
      values,
    );
  }

  return {
    inserted: toInsert.length,
    updated: toUpdate.length,
  };
}

// The same full list as ensureSkillEnums: a shorter hard-coded list here used to
// narrow the columns back to skills 1–6 halfway through, so the new skills 7–9
// failed to insert and the app's synchronize then crashed on start.
async function ensureSkillEnumColumns(connection) {
  await ensureSkillEnums(connection);
}

async function migratePlayerSkills(connection, clubsWithRefs) {
  const [playerRows] = await connection.execute("SELECT id, name, season FROM players");
  const playerByKey = new Map();
  for (const row of playerRows) {
    playerByKey.set(`${normalizeKey(row.name)}|${String(row.season)}`, row);
  }

  const [existingRows] = await connection.execute("SELECT player_id, skill FROM player_skills");
  const existingByKey = new Set(
    existingRows.map((row) => `${String(row.player_id)}|${String(row.skill)}`),
  );

  const desiredSkillsByPlayerId = new Map();
  const skillRows = [];
  const skillSlugUpdates = [];
  for (const club of clubsWithRefs) {
    for (const player of club.players) {
      const dbPlayer = playerByKey.get(`${normalizeKey(player.name)}|${String(player.season)}`);
      if (!dbPlayer) {
        continue;
      }

      const desiredSkills = new Set(normalizeSkills(player.skills));
      desiredSkillsByPlayerId.set(String(dbPlayer.id), desiredSkills);

      for (const skill of desiredSkills) {
        const key = `${String(dbPlayer.id)}|${String(skill)}`;
        if (existingByKey.has(key)) {
          skillSlugUpdates.push([getPlayerSkillSlug(skill), dbPlayer.id, skill]);
          continue;
        }
        existingByKey.add(key);
        skillRows.push([dbPlayer.id, skill, getPlayerSkillSlug(skill)]);
      }
    }
  }

  const staleRows = existingRows.filter((row) => {
    const desiredSkills = desiredSkillsByPlayerId.get(String(row.player_id));
    return desiredSkills && !desiredSkills.has(Number(row.skill));
  });

  for (const row of staleRows) {
    await connection.execute("DELETE FROM player_skills WHERE player_id = ? AND skill = ?", [
      row.player_id,
      row.skill,
    ]);
  }

  for (const values of skillSlugUpdates) {
    await connection.execute(
      "UPDATE player_skills SET slug = ? WHERE player_id = ? AND skill = ?",
      values,
    );
  }

  await insertBatch(connection, "player_skills", "player_id, skill, slug", skillRows);

  return {
    inserted: skillRows.length,
    deleted: staleRows.length,
    updated: skillSlugUpdates.length,
  };
}

function normalizeSpecialGacha(value, player) {
  if (!value || typeof value !== "object") {
    return null;
  }

  const bannerCode =
    String(value.bannerCode || value.code || "").trim() ||
    createSlug(`${player.name}-special`, "special-banner");
  const bannerName =
    String(value.bannerName || value.name || "").trim() || `${player.name} Special Banner`;
  const imageText = encodeURIComponent(`${player.name} B4F`).replace(/%20/g, "+");
  const bannerImageUrl =
    String(value.bannerImageUrl || value.imageUrl || value.image || "").trim() ||
    `https://dummyimage.com/1200x520/0a2533/10c4ee.png&text=${imageText}`;
  const status = toInt(value.status, 1) === 0 ? 0 : 1;

  return {
    bannerCode,
    bannerName,
    bannerImageUrl,
    expiredAt: toDbDateTime(value.expiredAt || value.timeEnd),
    status,
  };
}

function normalizeSpecialPlayer(item) {
  const player = normalizePlayer(item, null);
  if (!player) {
    return null;
  }

  return {
    ...player,
    clubName: String(item?.club || item?.clubName || "").trim() || null,
    sourceType: String(item?.sourceType || "gacha_special").trim(),
    gacha: normalizeSpecialGacha(item?.gacha || item?.banner, player),
  };
}

// logic.md 1.6: special_player.json holds the legends; reward_player.json the ordinary
// cards of the daily login (no skill, no banner). Both are players without a club.
function loadSpecialPlayers() {
  return ["special_player.json", "reward_player.json"].flatMap(loadClublessPlayers);
}

function loadClublessPlayers(fileName) {
  const filePath = path.resolve(__dirname, fileName);
  if (!fs.existsSync(filePath)) {
    return [];
  }

  const rawData = fs.readFileSync(filePath, "utf8");
  const parsed = JSON.parse(rawData);
  const rawPlayers = Array.isArray(parsed)
    ? parsed
    : Array.isArray(parsed?.players)
      ? parsed.players
      : [];

  return rawPlayers.map(normalizeSpecialPlayer).filter(Boolean);
}

async function migrateSpecialPlayerSkills(connection, specialPlayers, playerByKey) {
  const [existingRows] = await connection.execute("SELECT player_id, skill FROM player_skills");
  const existingByKey = new Set(
    existingRows.map((row) => `${String(row.player_id)}|${String(row.skill)}`),
  );

  const desiredSkillsByPlayerId = new Map();
  const skillRows = [];
  for (const player of specialPlayers) {
    const dbPlayer = playerByKey.get(`${normalizeKey(player.name)}|${String(player.season)}`);
    if (!dbPlayer) {
      continue;
    }

    const desiredSkills = new Set(normalizeSkills(player.skills));
    desiredSkillsByPlayerId.set(String(dbPlayer.id), desiredSkills);
    for (const skill of desiredSkills) {
      const key = `${String(dbPlayer.id)}|${String(skill)}`;
      if (existingByKey.has(key)) {
        continue;
      }
      existingByKey.add(key);
      skillRows.push([dbPlayer.id, skill, getPlayerSkillSlug(skill)]);
    }
  }

  const staleRows = existingRows.filter((row) => {
    const desiredSkills = desiredSkillsByPlayerId.get(String(row.player_id));
    return desiredSkills && !desiredSkills.has(Number(row.skill));
  });

  for (const row of staleRows) {
    await connection.execute("DELETE FROM player_skills WHERE player_id = ? AND skill = ?", [
      row.player_id,
      row.skill,
    ]);
  }

  await insertBatch(connection, "player_skills", "player_id, skill, slug", skillRows);

  return {
    inserted: skillRows.length,
    deleted: staleRows.length,
  };
}

async function syncAllUserPlayerSkills(connection) {
  const [userPlayers] = await connection.execute("SELECT id, player_id FROM user_players");
  if (!userPlayers.length) {
    return { inserted: 0, deleted: 0 };
  }

  const [templateSkills] = await connection.execute("SELECT player_id, skill FROM player_skills");
  const desiredByPlayerId = new Map();
  for (const row of templateSkills) {
    const key = String(row.player_id);
    const skills = desiredByPlayerId.get(key) ?? new Set();
    skills.add(Number(row.skill));
    desiredByPlayerId.set(key, skills);
  }

  const [existingRows] = await connection.execute(
    "SELECT user_player_id, skill FROM user_player_skills",
  );
  const existingByKey = new Set(
    existingRows.map((row) => `${String(row.user_player_id)}|${String(row.skill)}`),
  );
  const desiredByUserPlayerId = new Map();
  const toInsert = [];

  for (const userPlayer of userPlayers) {
    const desiredSkills = desiredByPlayerId.get(String(userPlayer.player_id)) ?? new Set();
    desiredByUserPlayerId.set(String(userPlayer.id), desiredSkills);
    for (const skill of desiredSkills) {
      const key = `${String(userPlayer.id)}|${String(skill)}`;
      if (!existingByKey.has(key)) {
        existingByKey.add(key);
        toInsert.push([userPlayer.id, skill]);
      }
    }
  }

  const staleRows = existingRows.filter((row) => {
    const desiredSkills = desiredByUserPlayerId.get(String(row.user_player_id));
    return desiredSkills && !desiredSkills.has(Number(row.skill));
  });

  for (const row of staleRows) {
    await connection.execute(
      "DELETE FROM user_player_skills WHERE user_player_id = ? AND skill = ?",
      [row.user_player_id, row.skill],
    );
  }
  await insertBatch(connection, "user_player_skills", "user_player_id, skill", toInsert);

  return { inserted: toInsert.length, deleted: staleRows.length };
}

async function migrateSpecialGachaBanners(connection, specialPlayers, playerByKey) {
  const [existingRows] = await connection.execute(
    "SELECT id, banner_code, banner_name, banner_image_url, player_id, expired_at, status FROM gacha_banners",
  );
  const existingByCode = new Map();
  for (const row of existingRows) {
    existingByCode.set(normalizeKey(row.banner_code), row);
  }

  const toInsert = [];
  const toUpdate = [];
  for (const player of specialPlayers) {
    if (!player.gacha) {
      continue;
    }

    const dbPlayer = playerByKey.get(`${normalizeKey(player.name)}|${String(player.season)}`);
    if (!dbPlayer) {
      continue;
    }

    const banner = {
      ...player.gacha,
      playerId: Number(dbPlayer.id),
    };
    const existing = existingByCode.get(normalizeKey(banner.bannerCode));

    if (!existing) {
      toInsert.push([
        banner.bannerCode,
        banner.bannerName,
        banner.bannerImageUrl,
        banner.playerId,
        banner.expiredAt,
        banner.status,
      ]);
      continue;
    }

    const changed =
      String(existing.banner_name || "") !== banner.bannerName ||
      String(existing.banner_image_url || "") !== banner.bannerImageUrl ||
      Number(existing.player_id) !== Number(banner.playerId) ||
      !sameDateTime(existing.expired_at, banner.expiredAt) ||
      Number(existing.status) !== Number(banner.status);

    if (changed) {
      toUpdate.push([
        banner.bannerName,
        banner.bannerImageUrl,
        banner.playerId,
        banner.expiredAt,
        banner.status,
        existing.id,
      ]);
    }
  }

  await insertBatch(
    connection,
    "gacha_banners",
    "banner_code, banner_name, banner_image_url, player_id, expired_at, status",
    toInsert,
  );

  for (const values of toUpdate) {
    await connection.execute(
      "UPDATE gacha_banners SET banner_name = ?, banner_image_url = ?, player_id = ?, expired_at = ?, status = ? WHERE id = ?",
      values,
    );
  }

  return {
    inserted: toInsert.length,
    updated: toUpdate.length,
  };
}

async function migrateSpecialPlayers(connection, countryIdByName) {
  const specialPlayers = loadSpecialPlayers();
  if (!specialPlayers.length) {
    return {
      inserted: 0,
      updated: 0,
      skillInserted: 0,
      bannerInserted: 0,
      bannerUpdated: 0,
    };
  }

  const [clubRows] = await connection.execute("SELECT id, name FROM clubs");
  const clubByName = new Map();
  for (const row of clubRows) {
    clubByName.set(normalizeKey(row.name), row);
  }

  const [existingRows] = await connection.execute(
    "SELECT id, name, slug, season, country_id, club_id, height, body_type, low_pass, lofted_pass, vision, finish, heading, jumping, kicking_power, attack_awareness, defense_awareness, preferred_foot, weak_foot, age, tackle, balance, dribbling, acceleration, speed, stamina, gk_keeping, gk_reflex, gk_diving, gk_reach, positions FROM players",
  );
  const existingByKey = new Map();
  for (const row of existingRows) {
    existingByKey.set(`${normalizeKey(row.name)}|${String(row.season)}`, row);
  }

  const toInsert = [];
  const toUpdate = [];

  for (const player of specialPlayers) {
    const countryId = player.countryName
      ? (countryIdByName.get(normalizeKey(player.countryName)) ?? null)
      : null;

    if (!countryId) {
      throw new Error(
        `Cannot resolve country_id for special player '${player.name}' (${player.countryName || "empty country"}).`,
      );
    }

    const dbClub = player.clubName ? clubByName.get(normalizeKey(player.clubName)) : null;
    if (player.clubName && !dbClub) {
      throw new Error(`Cannot resolve club_id for special player '${player.name}'.`);
    }

    const record = {
      name: player.name,
      slug: player.slug,
      season: player.season,
      country_id: countryId,
      club_id: dbClub?.id ?? null,
      height: player.height,
      body_type: player.body_type,
      low_pass: player.low_pass,
      lofted_pass: player.lofted_pass,
      vision: player.vision,
      finish: player.finish,
      heading: player.heading,
      jumping: player.jumping,
      kicking_power: player.kicking_power,
      attack_awareness: player.attack_awareness,
      defense_awareness: player.defense_awareness,
      preferred_foot: player.preferred_foot,
      weak_foot: player.weak_foot,
      age: player.age,
      tackle: player.tackle,
      balance: player.balance,
      dribbling: player.dribbling,
      acceleration: player.acceleration,
      speed: player.speed,
      stamina: player.stamina,
      gk_keeping: player.gk_keeping,
      gk_reflex: player.gk_reflex,
      gk_diving: player.gk_diving,
      gk_reach: player.gk_reach,
      positions: normalizePositions(player.positions),
    };
    const key = `${normalizeKey(record.name)}|${String(record.season)}`;
    const existing = existingByKey.get(key);

    if (!existing) {
      toInsert.push([
        record.name,
        record.slug,
        record.season,
        record.country_id,
        record.club_id,
        record.height,
        record.body_type,
        record.low_pass,
        record.lofted_pass,
        record.vision,
        record.finish,
        record.heading,
        record.jumping,
        record.kicking_power,
        record.attack_awareness,
        record.defense_awareness,
        record.preferred_foot,
        record.weak_foot,
        record.age,
        record.tackle,
        record.balance,
        record.dribbling,
        record.acceleration,
        record.speed,
        record.stamina,
        record.gk_keeping,
        record.gk_reflex,
        record.gk_diving,
        record.gk_reach,
        record.positions,
      ]);
      continue;
    }

    const changed =
      String(existing.slug || "") !== String(record.slug || "") ||
      String(existing.country_id) !== String(record.country_id) ||
      String(existing.club_id || "") !== String(record.club_id || "") ||
      Number(existing.height) !== Number(record.height) ||
      String(existing.body_type) !== String(record.body_type) ||
      Number(existing.low_pass) !== Number(record.low_pass) ||
      Number(existing.lofted_pass) !== Number(record.lofted_pass) ||
      Number(existing.vision) !== Number(record.vision) ||
      Number(existing.finish) !== Number(record.finish) ||
      Number(existing.heading) !== Number(record.heading) ||
      Number(existing.jumping) !== Number(record.jumping) ||
      Number(existing.kicking_power) !== Number(record.kicking_power) ||
      Number(existing.attack_awareness) !== Number(record.attack_awareness) ||
      Number(existing.defense_awareness) !== Number(record.defense_awareness) ||
      (record.preferred_foot != null && String(existing.preferred_foot ?? "") !== String(record.preferred_foot)) ||
      (record.weak_foot != null && String(existing.weak_foot ?? "") !== String(record.weak_foot)) ||
      (record.age != null && String(existing.age ?? "") !== String(record.age)) ||
      Number(existing.tackle) !== Number(record.tackle) ||
      Number(existing.balance) !== Number(record.balance) ||
      Number(existing.dribbling) !== Number(record.dribbling) ||
      Number(existing.acceleration) !== Number(record.acceleration) ||
      Number(existing.speed) !== Number(record.speed) ||
      Number(existing.stamina) !== Number(record.stamina) ||
      Number(existing.gk_keeping) !== Number(record.gk_keeping) ||
      Number(existing.gk_reflex) !== Number(record.gk_reflex) ||
      Number(existing.gk_diving) !== Number(record.gk_diving) ||
      Number(existing.gk_reach) !== Number(record.gk_reach) ||
      JSON.stringify(normalizeJsonValue(existing.positions)) !== JSON.stringify(record.positions);

    if (changed) {
      toUpdate.push([
        record.slug,
        record.country_id,
        record.club_id,
        record.height,
        record.body_type,
        record.low_pass,
        record.lofted_pass,
        record.vision,
        record.finish,
        record.heading,
        record.jumping,
        record.kicking_power,
        record.attack_awareness,
        record.defense_awareness,
        record.preferred_foot,
        record.weak_foot,
        record.age,
        record.tackle,
        record.balance,
        record.dribbling,
        record.acceleration,
        record.speed,
        record.stamina,
        record.gk_keeping,
        record.gk_reflex,
        record.gk_diving,
        record.gk_reach,
        JSON.stringify(record.positions),
        existing.id,
      ]);
    }
  }

  await insertBatch(
    connection,
    "players",
    "name, slug, season, country_id, club_id, height, body_type, low_pass, lofted_pass, vision, finish, heading, jumping, kicking_power, attack_awareness, defense_awareness, preferred_foot, weak_foot, age, tackle, balance, dribbling, acceleration, speed, stamina, gk_keeping, gk_reflex, gk_diving, gk_reach, positions",
    toInsert,
  );

  for (const values of toUpdate) {
    await connection.execute(
      "UPDATE players SET slug = ?, country_id = ?, club_id = ?, height = ?, body_type = ?, low_pass = ?, lofted_pass = ?, vision = ?, finish = ?, heading = ?, jumping = ?, kicking_power = ?, attack_awareness = ?, defense_awareness = ?, preferred_foot = COALESCE(?, preferred_foot), weak_foot = COALESCE(?, weak_foot), age = COALESCE(?, age), tackle = ?, balance = ?, dribbling = ?, acceleration = ?, speed = ?, stamina = ?, gk_keeping = ?, gk_reflex = ?, gk_diving = ?, gk_reach = ?, positions = ? WHERE id = ?",
      values,
    );
  }

  const [playerRows] = await connection.execute("SELECT id, name, season FROM players");
  const playerByKey = new Map();
  for (const row of playerRows) {
    playerByKey.set(`${normalizeKey(row.name)}|${String(row.season)}`, row);
  }

  let ownedPositionsUpdated = 0;
  for (const player of specialPlayers) {
    const dbPlayer = playerByKey.get(`${normalizeKey(player.name)}|${String(player.season)}`);
    if (!dbPlayer) continue;
    const [positionResult] = await connection.execute(
      "UPDATE user_players SET positions = ? WHERE player_id = ?",
      [JSON.stringify(normalizePositions(player.positions)), dbPlayer.id],
    );
    ownedPositionsUpdated += Number(positionResult.affectedRows ?? 0);
  }

  const skillResult = await migrateSpecialPlayerSkills(connection, specialPlayers, playerByKey);
  const bannerResult = await migrateSpecialGachaBanners(connection, specialPlayers, playerByKey);

  return {
    inserted: toInsert.length,
    updated: toUpdate.length,
    skillInserted: skillResult.inserted,
    skillDeleted: skillResult.deleted,
    ownedPositionsUpdated,
    bannerInserted: bannerResult.inserted,
    bannerUpdated: bannerResult.updated,
  };
}

// Ensure admin user exists (username: admin, password: 123). Returns admin user id.
async function migrateAdminUser(connection) {
  const [rows] = await connection.execute("SELECT id FROM users WHERE userName = ?", ["admin"]);

  if (rows.length > 0) {
    console.log("Admin user already exists, reusing existing admin.");
    return rows[0].id;
  }

  const salt = await bcrypt.genSalt(10);
  const passwordHash = await bcrypt.hash("123", salt);

  const [result] = await connection.execute(
    "INSERT INTO users (userName, password_hash, salt) VALUES (?, ?, ?)",
    ["admin", passwordHash, salt],
  );

  console.log(`Admin user created with id: ${result.insertId}`);
  return result.insertId;
}

// Create a BOT team for each club under the given admin user.
async function migrateTeams(connection, clubsWithRefs, clubByKey, adminId) {
  const [existingRows] = await connection.execute(
    "SELECT id, team_name FROM teams WHERE user_id = ? AND type = 2",
    [adminId],
  );
  const existingByName = new Set(existingRows.map((r) => normalizeKey(r.team_name)));

  const toInsert = [];
  for (const club of clubsWithRefs) {
    const dbClub = clubByKey.get(`${normalizeKey(club.name)}|${String(club.leagueId)}`);
    if (!dbClub) continue;

    if (!existingByName.has(normalizeKey(club.name))) {
      // columns: user_id, team_name, img_url, formation(F442=1), pass_ratio, shot_ratio, pressure, rank_point, budget, type(BOT=2)
      toInsert.push([adminId, club.name, club.img_url || null, 1, 0, 0, 50, 0, 360000000, 2]);
    }
  }

  await insertBatch(
    connection,
    "teams",
    "user_id, team_name, img_url, formation, pass_ratio, shot_ratio, pressure, rank_point, budget, type",
    toInsert,
  );

  return { inserted: toInsert.length };
}

// Insert user_players (and their skills) for each club's players under the admin user.
async function migrateUserPlayersForAdmin(connection, clubsWithRefs, clubByKey, adminId) {
  // Collect all DB club IDs from the migrated clubs
  const clubDbIds = [];
  for (const club of clubsWithRefs) {
    const dbClub = clubByKey.get(`${normalizeKey(club.name)}|${String(club.leagueId)}`);
    if (dbClub) clubDbIds.push(dbClub.id);
  }

  if (clubDbIds.length === 0) return { inserted: 0 };

  // Fetch all players belonging to these clubs
  const [allPlayers] = await connection.query(
    "SELECT id, positions FROM players WHERE club_id IN (?)",
    [clubDbIds],
  );

  if (allPlayers.length === 0) return { inserted: 0 };

  // Find which players admin already owns
  const [existingRows] = await connection.execute(
    "SELECT player_id FROM user_players WHERE user_id = ?",
    [adminId],
  );
  const existingPlayerIds = new Set(existingRows.map((r) => String(r.player_id)));

  // Build rows to insert
  const toInsert = [];
  for (const player of allPlayers) {
    if (existingPlayerIds.has(String(player.id))) continue;
    const positions =
      typeof player.positions === "string" ? player.positions : JSON.stringify(player.positions);
    // columns: user_id, player_id, exp, bonus_attack, bonus_defense, bonus_agility, bonus_pass, bonus_goalkeeping, positions
    toInsert.push([adminId, player.id, 0, 0, 0, 0, 0, 0, positions]);
  }

  if (toInsert.length > 0) {
    await insertBatch(
      connection,
      "user_players",
      "user_id, player_id, exp, bonus_attack, bonus_defense, bonus_agility, bonus_pass, bonus_goalkeeping, positions",
      toInsert,
    );
  }

  const playerIds = allPlayers.map((player) => player.id);
  const [adminUserPlayers] = await connection.query(
    "SELECT id, player_id FROM user_players WHERE user_id = ? AND player_id IN (?)",
    [adminId, playerIds],
  );

  // Fetch all relevant player skills in one query
  const [allSkillRows] = await connection.query(
    "SELECT player_id, skill FROM player_skills WHERE player_id IN (?)",
    [playerIds],
  );
  const skillsByPlayerId = new Map();
  for (const row of allSkillRows) {
    const key = String(row.player_id);
    if (!skillsByPlayerId.has(key)) skillsByPlayerId.set(key, []);
    skillsByPlayerId.get(key).push(Number(row.skill));
  }

  const userPlayerIds = adminUserPlayers.map((userPlayer) => userPlayer.id);
  if (userPlayerIds.length === 0) {
    return { inserted: toInsert.length, skillInserted: 0, skillDeleted: 0 };
  }

  const [existingSkillRows] = await connection.query(
    "SELECT user_player_id, skill FROM user_player_skills WHERE user_player_id IN (?)",
    [userPlayerIds],
  );
  const existingSkillsByKey = new Set(
    existingSkillRows.map((row) => `${String(row.user_player_id)}|${String(row.skill)}`),
  );
  const desiredSkillsByUserPlayerId = new Map();

  for (const userPlayer of adminUserPlayers) {
    desiredSkillsByUserPlayerId.set(
      String(userPlayer.id),
      new Set(skillsByPlayerId.get(String(userPlayer.player_id)) || []),
    );
  }

  const skillsToInsert = [];
  for (const [userPlayerId, skills] of desiredSkillsByUserPlayerId) {
    for (const skill of skills) {
      const key = `${userPlayerId}|${String(skill)}`;
      if (existingSkillsByKey.has(key)) {
        continue;
      }
      existingSkillsByKey.add(key);
      skillsToInsert.push([Number(userPlayerId), skill]);
    }
  }

  const staleSkillRows = existingSkillRows.filter((row) => {
    const desiredSkills = desiredSkillsByUserPlayerId.get(String(row.user_player_id));
    return desiredSkills && !desiredSkills.has(Number(row.skill));
  });

  for (const row of staleSkillRows) {
    await connection.execute(
      "DELETE FROM user_player_skills WHERE user_player_id = ? AND skill = ?",
      [row.user_player_id, row.skill],
    );
  }

  if (skillsToInsert.length > 0) {
    await insertBatch(connection, "user_player_skills", "user_player_id, skill", skillsToInsert);
  }

  return {
    inserted: toInsert.length,
    skillInserted: skillsToInsert.length,
    skillDeleted: staleSkillRows.length,
  };
}

// logic.md 1.6 DL2: day 1 used to be another card, and Story stage 2 needs today's (1.8 S16).
// Accounts that claimed day 1 before get today's card once; nothing they own is touched.
async function grantDayOnePlayer(connection) {
  const [result] = await connection.execute(
    `INSERT INTO user_players (user_id, player_id, exp, bonus_attack, bonus_defense, bonus_agility, bonus_pass, bonus_goalkeeping, positions)
     SELECT progress.user_id, player.id, 0, 0, 0, 0, 0, 0, player.positions
     FROM daily_login_progress progress
     JOIN players player ON player.slug = ? AND player.season = 'normal'
     WHERE progress.claimed_days >= 1
       AND NOT EXISTS (
         SELECT 1 FROM user_players owned
         WHERE owned.user_id = progress.user_id AND owned.player_id = player.id
       )`,
    [DAY_ONE_PLAYER_SLUG],
  );
  return { inserted: Number(result.affectedRows ?? 0) };
}

function readLeagues(fileName) {
  const raw = fs.readFileSync(path.resolve(__dirname, fileName), "utf8");
  return JSON.parse(raw).map(normalizeLeague).filter(Boolean);
}

async function runMigration() {
  loadEnv();

  const connection = await mysql.createConnection(buildDbConfig());

  try {
    await connection.beginTransaction();

    const countryResult = await migrateCountries(connection);
    const countryIdByName = await getCountryIdMap(connection);
    await ensureSkillEnums(connection);
    await ensureIdentityKeyColumn(connection);
    await ensureFootAndAgeColumns(connection);
    await ensurePlayStyleColumn(connection);

    // logic.md 1.9 OB8: the default clubs a new manager chooses from. They are only
    // templates: no BOT team and no card of the admin account is made for them.
    const starterLeagues = readLeagues("starter_clubs.json");
    const starterClubSlugs = new Set(
      starterLeagues.flatMap((league) => league.clubs.map((club) => club.slug)),
    );
    const leagues = [...readLeagues("league.json"), ...starterLeagues];

    const leagueResult = await migrateLeagues(connection, leagues, countryIdByName);
    const clubResult = await migrateClubs(connection, leagueResult.data, leagueResult.leagueByName);
    const playerResult = await migratePlayers(
      connection,
      clubResult.data,
      clubResult.clubByKey,
      countryIdByName,
    );
    await ensureSkillEnumColumns(connection);
    const playerSkillResult = await migratePlayerSkills(connection, clubResult.data);
    const specialPlayerResult = await migrateSpecialPlayers(connection, countryIdByName);
    const identityResult = await syncPlayerIdentityKeys(
      connection,
      leagues,
      loadSpecialPlayers(),
    );
    const playStyleResult = await syncPlayerPlayStyles(connection, leagues, loadSpecialPlayers());
    const secondStrikerResult = await syncOwnedSecondStrikerPositions(connection, leagues);
    const userPlayerSkillSyncResult = await syncAllUserPlayerSkills(connection);

    const dayOneResult = await grantDayOnePlayer(connection);

    const adminId = await migrateAdminUser(connection);
    const botClubs = clubResult.data.filter((club) => !starterClubSlugs.has(club.slug));
    const teamResult = await migrateTeams(
      connection,
      botClubs,
      clubResult.clubByKey,
      adminId,
    );
    const userPlayerResult = await migrateUserPlayersForAdmin(
      connection,
      botClubs,
      clubResult.clubByKey,
      adminId,
    );

    await connection.commit();

    console.log(
      `Country migration completed. Inserted: ${countryResult.inserted}, updated: ${countryResult.updated}.`,
    );
    console.log(
      `League migration completed. Inserted: ${leagueResult.inserted}, updated: ${leagueResult.updated}.`,
    );
    console.log(
      `Club migration completed. Inserted: ${clubResult.inserted}, updated: ${clubResult.updated}.`,
    );
    console.log(
      `Player migration completed. Inserted: ${playerResult.inserted}, updated: ${playerResult.updated}.`,
    );
    console.log(
      `Player skill migration completed. Inserted: ${playerSkillResult.inserted}, updated: ${playerSkillResult.updated}, deleted: ${playerSkillResult.deleted}.`,
    );
    console.log(
      `Special player migration completed. Inserted: ${specialPlayerResult.inserted}, updated: ${specialPlayerResult.updated}, skills inserted: ${specialPlayerResult.skillInserted}, skills deleted: ${specialPlayerResult.skillDeleted}, owned positions updated: ${specialPlayerResult.ownedPositionsUpdated}, banners inserted: ${specialPlayerResult.bannerInserted}, banners updated: ${specialPlayerResult.bannerUpdated}.`,
    );
    console.log(
      `User-player skill sync completed. Inserted: ${userPlayerSkillSyncResult.inserted}, deleted: ${userPlayerSkillSyncResult.deleted}.`,
    );
    console.log(`Day-1 login player given to earlier accounts: ${dayOneResult.inserted}.`);
    console.log(`Player identity keys completed. Updated: ${identityResult.updated}.`);
    console.log(
      `Player styles completed. Updated: ${playStyleResult.updated}. Per style: ${JSON.stringify(playStyleResult.counts)}.`,
    );
    console.log(
      `Second-striker (SS) positions on owned cards completed. Updated: ${secondStrikerResult.updated}.`,
    );
    console.log(`Team (BOT) migration completed. Inserted: ${teamResult.inserted}.`);
    console.log(
      `User-player migration for admin completed. Inserted: ${userPlayerResult.inserted}, skills inserted: ${userPlayerResult.skillInserted}, skills deleted: ${userPlayerResult.skillDeleted}.`,
    );
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    await connection.end();
  }
}

// logic.md 5.10: the style rules are exported for test/player-style.test.js; the
// seed itself only runs when this file is started (npm run migrate).
module.exports = {
  PLAY_STYLES_BY_GROUP,
  PLAY_STYLE_POSITION_GROUPS,
  PLAY_STYLE_FIT,
  PLAY_STYLE_FIT_BASELINE,
  normalizeStoredPlayStyle,
  derivePlayStyle,
  toPlayStyleSource,
  withSecondStrikerPosition,
  normalizePlayer,
  normalizeLeague,
  deriveIdentityKey,
};

if (require.main === module) {
  runMigration().catch((error) => {
    console.error("Migration failed:", error);
    process.exitCode = 1;
  });
}
