/**
 * logic.md 5.10: player styles ("style cầu thủ"), one fixed style per card.
 *
 * Not the coach's team play style (logic.md 7.7, `teams.play_style`): this is
 * `players.play_style`, a property of the card.
 *
 * Keep this file free of imports: the seed script (migrate.js) has a copy of
 * the derivation, and apps/web/src/lib/playerStyle.ts a copy of the table and
 * labels; test/player-style.test.js checks that all three agree.
 */

export const PLAYER_STYLE_KEYS = [
  "goal_poacher",
  "target_man",
  "fox_in_the_box",
  "dummy_runner",
  "deep_lying_forward",
  "hole_player",
  "creative_playmaker",
  "box_to_box",
  "orchestrator",
  "destroyer",
  "anchor_man",
  "prolific_winger",
  "roaming_flank",
  "cross_specialist",
  "offensive_fullback",
  "defensive_fullback",
  "fullback_finisher",
  "build_up",
  "offensive_goalkeeper",
  "defensive_goalkeeper",
] as const;

export type PlayerStyleKey = (typeof PLAYER_STYLE_KEYS)[number];

/** ST1: stored on purpose for "no style" (NULL means "not set yet, derive"). */
export const PLAYER_STYLE_NONE = "none";

/** ST2: the position groups that have a style list. */
export type PlayerStyleGroup = "GK" | "CB" | "FB" | "DM" | "CM" | "AM" | "W" | "WM" | "ST" | "SS";

/** ST2: styles of each group (the user's list; LM/RM, SS and CDM confirmed 2026-12-21). */
export const PLAYER_STYLES_BY_GROUP: Readonly<Record<PlayerStyleGroup, readonly PlayerStyleKey[]>> = {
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

/** ST2: position code → group, the 5.7 table plus the legacy codes still stored. */
const POSITION_GROUPS: Readonly<Record<string, PlayerStyleGroup>> = {
  GK: "GK",
  CB: "CB",
  LCB: "CB",
  RCB: "CB",
  SW: "CB",
  LB: "FB",
  RB: "FB",
  LWB: "FB",
  RWB: "FB",
  WB: "FB",
  FB: "FB",
  CDM: "DM",
  DM: "DM",
  LDM: "DM",
  RDM: "DM",
  DMF: "DM",
  CM: "CM",
  LCM: "CM",
  RCM: "CM",
  CMF: "CM",
  CAM: "AM",
  AM: "AM",
  LAM: "AM",
  RAM: "AM",
  AMF: "AM",
  LW: "W",
  RW: "W",
  W: "W",
  LWF: "W",
  RWF: "W",
  LM: "WM",
  RM: "WM",
  LMF: "WM",
  RMF: "WM",
  ST: "ST",
  CF: "ST",
  LST: "ST",
  RST: "ST",
  FW: "ST",
  LF: "ST",
  RF: "ST",
  ST2: "ST",
  SS: "SS",
};

export function toPlayerStyleGroup(position: string | null | undefined): PlayerStyleGroup | null {
  const code = String(position ?? "")
    .trim()
    .toUpperCase();
  return POSITION_GROUPS[code] ?? null;
}

/** ST2: the styles a position offers; unknown codes have none. */
export function getPlayerStylesForPosition(position: string | null | undefined): readonly PlayerStyleKey[] {
  const group = toPlayerStyleGroup(position);
  return group ? PLAYER_STYLES_BY_GROUP[group] : [];
}

export function isPlayerStyleKey(value: unknown): value is PlayerStyleKey {
  return (PLAYER_STYLE_KEYS as readonly string[]).includes(String(value));
}

/** ST3: a style works only where the position's list has it. */
export function isPlayerStyleActive(
  style: string | null | undefined,
  position: string | null | undefined,
): boolean {
  return isPlayerStyleKey(style) && getPlayerStylesForPosition(position).includes(style);
}

/** ST3: the style the engine should use at a position (null = No style there). */
export function getActivePlayerStyle(
  style: string | null | undefined,
  position: string | null | undefined,
): PlayerStyleKey | null {
  return isPlayerStyleActive(style, position) ? (style as PlayerStyleKey) : null;
}

/** ST1: a stored / JSON value: a key, "none", or null when missing or unknown. */
export function normalizeStoredPlayerStyle(value: unknown): PlayerStyleKey | typeof PLAYER_STYLE_NONE | null {
  const text = String(value ?? "")
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_");
  if (!text) return null;
  if (text === PLAYER_STYLE_NONE || text === "no_style") return PLAYER_STYLE_NONE;
  return isPlayerStyleKey(text) ? text : null;
}

// ─── Fit (ST4 / ST5) ─────────────────────────────────────────────────────────

/** Engine stat names (players columns in camelCase); `height` goes through heightFactor. */
export type PlayerStyleStatKey =
  | "finish"
  | "heading"
  | "jumping"
  | "lowPass"
  | "loftedPass"
  | "vision"
  | "tackle"
  | "balance"
  | "dribbling"
  | "acceleration"
  | "speed"
  | "stamina"
  | "attackAwareness"
  | "defenseAwareness"
  | "gkKeeping"
  | "gkReflex"
  | "gkDiving"
  | "gkReach"
  | "height";

export type PlayerStyleStats = Partial<Record<PlayerStyleStatKey, number | null>>;

/** ST5: stats (and weights) behind each style; they also decide how well he does it. */
export const PLAYER_STYLE_FIT: Readonly<Record<PlayerStyleKey, Readonly<Partial<Record<PlayerStyleStatKey, number>>>>> = {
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

/**
 * ST4: the typical fit of each style at each position (the mean over the
 * league.json players of that main position, measured 2026-12-21). The draw
 * compares a player with his peers: a centre-back who passes better than
 * centre-backs usually do leans to Build Up. LM / RM and SS have no players
 * of their own yet, so they borrow the W, AM and ST values.
 */
export const PLAYER_STYLE_FIT_BASELINE: Readonly<
  Record<PlayerStyleGroup, Readonly<Partial<Record<PlayerStyleKey, number>>>>
> = {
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

/** ST4: weight = e^((fit − best fit) / temperature). */
export const PLAYER_STYLE_DRAW_TEMPERATURE = 2.5;
/** A missing stat counts as this (the simulation default, logic.md 5.1). */
const MISSING_STAT = 70;

/** Same scale as player-stats.util heightFactor (logic.md 5.0). */
function styleHeightFactor(height: number | null | undefined): number {
  return Math.min(99, Math.max(30, 50 + (Number(height ?? 180) - 175) * 2.2));
}

/** ST4: how well the stats fit a style, 0–99. */
export function getPlayerStyleFit(style: PlayerStyleKey, stats: PlayerStyleStats): number {
  let sum = 0;
  let total = 0;
  for (const [key, weight] of Object.entries(PLAYER_STYLE_FIT[style])) {
    const raw = key === "height" ? styleHeightFactor(stats.height) : Number(stats[key as PlayerStyleStatKey]);
    const value = Number.isFinite(raw) ? raw : MISSING_STAT;
    sum += value * Number(weight);
    total += Number(weight);
  }
  return total > 0 ? sum / total : MISSING_STAT;
}

/**
 * ST5: how strongly a style's tendencies apply, 0.5 (fit ≤ 50) to 1 (fit ≥ 90).
 * A behaviour multiplier m works as 1 + (m − 1) × strength (phase B).
 */
export function getPlayerStyleStrength(style: PlayerStyleKey, stats: PlayerStyleStats): number {
  const fit = getPlayerStyleFit(style, stats);
  return 0.5 + 0.5 * Math.min(1, Math.max(0, (fit - 50) / 40));
}

/** FNV-1a over the UTF-16 code units, as a 0..1 number (the seed uses the same). */
export function playerStyleHash01(text: string): number {
  let hash = 0x811c9dc5;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return (hash >>> 0) / 0x1_0000_0000;
}

export type PlayerStyleSource = PlayerStyleStats & {
  /** logic.md 6.5 identity; the draw is seeded by it. */
  identityKey: string;
  positions?: Array<{ position?: string | null; rating?: number | null }> | null;
};

/** ST4: the main position: highest rating, the first one on a tie. */
export function getPlayerStylePrimaryPosition(
  positions: PlayerStyleSource["positions"],
): string | null {
  let best: { position: string; rating: number } | null = null;
  for (const item of positions ?? []) {
    const position = String(item?.position ?? "").trim();
    if (!position) continue;
    const rating = Number.isFinite(Number(item?.rating)) ? Number(item?.rating) : 1;
    if (!best || rating > best.rating) best = { position, rating };
  }
  return best?.position ?? null;
}

/**
 * ST4: the derived style: a draw over the main position's list, weighted by
 * the fit above the position's typical fit, seeded by the identity, so the same
 * footballer always gets the same style.
 */
export function derivePlayerStyle(player: PlayerStyleSource): PlayerStyleKey | null {
  const group = toPlayerStyleGroup(getPlayerStylePrimaryPosition(player.positions));
  if (!group) return null;
  const options = PLAYER_STYLES_BY_GROUP[group];
  const baseline = PLAYER_STYLE_FIT_BASELINE[group];
  const fits = options.map((style) => getPlayerStyleFit(style, player) - Number(baseline[style] ?? 0));
  const best = Math.max(...fits);
  const weights = fits.map((fit) => Math.exp((fit - best) / PLAYER_STYLE_DRAW_TEMPERATURE));
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  let roll = playerStyleHash01(`${player.identityKey}:play-style`) * total;
  for (let index = 0; index < options.length; index += 1) {
    roll -= weights[index];
    if (roll < 0) return options[index];
  }
  return options[options.length - 1];
}

/** ST4 (4): the stored style, "none" = no style, NULL / unknown = derived. */
export function resolvePlayerStyle(
  player: PlayerStyleSource & { playStyle?: string | null },
): PlayerStyleKey | null {
  const stored = normalizeStoredPlayerStyle(player.playStyle);
  if (stored === PLAYER_STYLE_NONE) return null;
  return stored ?? derivePlayerStyle(player);
}

// ─── Labels (ST8) ────────────────────────────────────────────────────────────

export const PLAYER_STYLE_LABELS: Readonly<Record<PlayerStyleKey, { vi: string; en: string }>> = {
  goal_poacher: { vi: "Tiền đạo cắm", en: "Goal Poacher" },
  target_man: { vi: "Tiền đạo mục tiêu", en: "Target Man" },
  fox_in_the_box: { vi: "Cáo vòng cấm", en: "Fox in the Box" },
  dummy_runner: { vi: "Chạy chỗ nghi binh", en: "Dummy Runner" },
  deep_lying_forward: { vi: "Tiền đạo lùi sâu", en: "Deep-Lying Forward" },
  hole_player: { vi: "Băng khoảng trống", en: "Hole Player" },
  creative_playmaker: { vi: "Kiến tạo sáng tạo", en: "Creative Playmaker" },
  box_to_box: { vi: "Con thoi", en: "Box-to-Box" },
  orchestrator: { vi: "Nhạc trưởng", en: "Orchestrator" },
  destroyer: { vi: "Máy quét", en: "The Destroyer" },
  anchor_man: { vi: "Mỏ neo", en: "Anchor Man" },
  prolific_winger: { vi: "Tiền đạo cánh săn bàn", en: "Prolific Winger" },
  roaming_flank: { vi: "Cánh tự do", en: "Roaming Flank" },
  cross_specialist: { vi: "Chuyên gia tạt", en: "Cross Specialist" },
  offensive_fullback: { vi: "Hậu vệ biên tấn công", en: "Offensive Fullback" },
  defensive_fullback: { vi: "Hậu vệ biên phòng ngự", en: "Defensive Fullback" },
  fullback_finisher: { vi: "Hậu vệ biên dứt điểm", en: "Full-back Finisher" },
  build_up: { vi: "Trung vệ triển khai", en: "Build Up" },
  offensive_goalkeeper: { vi: "Thủ môn dâng cao", en: "Offensive Goalkeeper" },
  defensive_goalkeeper: { vi: "Thủ môn giữ khung", en: "Defensive Goalkeeper" },
};

/** "Tiền đạo cắm · Goal Poacher", or null for no style. */
export function getPlayerStyleName(style: string | null | undefined): string | null {
  if (!isPlayerStyleKey(style)) return null;
  const label = PLAYER_STYLE_LABELS[style];
  return `${label.vi} · ${label.en}`;
}

/** The fields every player card in the API carries (ST8). */
export function toPlayerStyleFields(style: PlayerStyleKey | null): {
  playStyle: PlayerStyleKey | null;
  playStyleName: string | null;
} {
  return { playStyle: style, playStyleName: getPlayerStyleName(style) };
}
