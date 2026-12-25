/**
 * logic.md 6.6 KT1–KT9: team kits (home and away), their defaults, the rules
 * a saved kit must pass, colour clashes, and the kits worn in one match.
 *
 * Pure: no database, no engine. Display only: the simulation never reads a
 * kit, so nothing here can change a match result.
 */

export const KIT_PATTERNS = ["solid", "stripes", "hoops", "halves", "sash"] as const;
export type KitPattern = (typeof KIT_PATTERNS)[number];

/** One shirt. Colours are "#RRGGBB", upper case. */
export type KitDesign = {
  pattern: KitPattern;
  primary: string;
  secondary: string;
  /** Colour of the shirt number. */
  number: string;
};

export type TeamKits = { home: KitDesign; away: KitDesign };

/** What a team wears in one match (KT6) and its goalkeeper's shirt (KT7). */
export type MatchKitVariant = "home" | "away" | "third";
export type MatchSideKit = { variant: MatchKitVariant; shirt: KitDesign; goalkeeper: KitDesign };
export type MatchKits = { home: MatchSideKit; away: MatchSideKit };

export const KIT_BALANCE = {
  /** KT5: two kits clash when their closest main colours are nearer than this (ΔE CIE76). */
  clashDistance: 40,
  /**
   * KT5b: two strong colours of about the same hue (red and maroon, blue and
   * navy) read as one team on a small token over grass even when they are a
   * little further apart: they clash up to this distance.
   */
  sameToneDistance: 60,
  /** KT5b: "about the same hue": at most this many degrees apart on the LCh hue circle. */
  sameToneHueDegrees: 20,
  /** KT5b: only a colour at least this saturated (LCh chroma) has a hue the eye goes by. */
  sameToneMinChroma: 25,
  /** KT4: a pattern needs its two colours at least this far apart to be seen. */
  patternDistance: 15,
  /** KT4: WCAG contrast ratio the number needs against the primary colour. */
  numberContrast: 3,
} as const;

/** The 16 colours the kit editor offers; every default kit is built from them. */
export const KIT_COLOURS = {
  white: "#FFFFFF",
  grey: "#8FA5B0",
  ink: "#0A2533",
  red: "#D92D3A",
  maroon: "#6E1423",
  orange: "#F2711C",
  gold: "#FFC83D",
  lime: "#9BD636",
  green: "#1E9E57",
  teal: "#0B8FB0",
  cyan: "#10C4EE",
  sky: "#7CC6F2",
  blue: "#1F5FD0",
  navy: "#14285A",
  purple: "#6B3FA0",
  pink: "#E85D9A",
} as const;

const C = KIT_COLOURS;

/** KT7: goalkeeper colours, tried in this order. */
export const GOALKEEPER_COLOURS = [
  "#FFE14D",
  C.orange,
  C.lime,
  C.pink,
  C.grey,
  "#111417",
  C.purple,
] as const;

/** KT3 / KT6: plain shirts tried, in this order, for an away or a third kit. */
const FALLBACK_SHIRT_COLOURS = [C.white, C.ink, C.gold, C.red, C.blue] as const;

type KitSeed = readonly [pattern: KitPattern, primary: string, secondary: string];

/** KT3: the kit that goes with a known crest (20 starter crests, 6 seeded clubs). */
const CREST_KITS: Readonly<Record<string, KitSeed>> = {
  "red-card": ["solid", C.red, C.ink],
  "iron-lion": ["solid", C.gold, C.navy],
  "night-hawk": ["solid", C.ink, C.cyan],
  "crown-shield": ["sash", C.teal, C.gold],
  "thunder-bolt": ["stripes", C.gold, C.ink],
  "river-waves": ["hoops", C.white, C.cyan],
  "red-star": ["halves", C.red, C.white],
  "stadium-light": ["stripes", C.ink, C.grey],
  "twin-keys": ["halves", C.gold, C.cyan],
  "mountain-peak": ["solid", C.white, C.navy],
  "black-bull": ["stripes", C.cyan, C.ink],
  "phoenix-flame": ["sash", C.cyan, C.gold],
  "sea-anchor": ["hoops", C.navy, C.white],
  "gear-wheel": ["solid", C.grey, C.orange],
  "oak-tree": ["halves", C.green, C.white],
  "wolf-fang": ["sash", C.ink, C.red],
  "castle-gate": ["solid", C.purple, C.white],
  "swift-arrow": ["stripes", C.sky, C.navy],
  "diamond-gem": ["solid", C.pink, C.navy],
  "crescent-moon": ["hoops", C.purple, C.gold],
  "crimson-unit": ["solid", C.maroon, C.white],
  "eclipse-pulse": ["hoops", C.navy, C.purple],
  "vortex-crown": ["sash", C.teal, C.white],
  "nova-fang": ["stripes", C.orange, C.ink],
  "rift-empire": ["solid", C.purple, C.gold],
  "ember-axis": ["halves", C.orange, C.maroon],
};

/** KT3: 24 kits for teams without a known crest, picked by the hash of the team name. */
const PRESET_KITS: readonly KitSeed[] = [
  ["solid", C.red, C.white],
  ["stripes", C.blue, C.white],
  ["solid", C.gold, C.ink],
  ["hoops", C.green, C.white],
  ["solid", C.navy, C.gold],
  ["halves", C.red, C.navy],
  ["solid", C.white, C.blue],
  ["sash", C.white, C.red],
  ["stripes", C.ink, C.red],
  ["solid", C.orange, C.ink],
  ["solid", C.purple, C.white],
  ["hoops", C.navy, C.sky],
  ["solid", C.sky, C.navy],
  ["stripes", C.gold, C.green],
  ["solid", C.maroon, C.sky],
  ["sash", C.teal, C.white],
  ["stripes", C.maroon, C.white],
  ["solid", C.pink, C.ink],
  ["hoops", C.red, C.white],
  ["solid", C.lime, C.navy],
  ["sash", C.navy, C.red],
  ["halves", C.sky, C.white],
  ["solid", C.grey, C.maroon],
  ["stripes", C.purple, C.gold],
];

// ─── Colour maths ────────────────────────────────────────────────────────────

const HEX_COLOUR = /^#[0-9a-f]{6}$/i;

/** "#rrggbb" in upper case, or null when the value is not such a colour. */
export function normalizeKitColour(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const colour = value.trim();
  return HEX_COLOUR.test(colour) ? colour.toUpperCase() : null;
}

function toLinearRgb(colour: string): [number, number, number] {
  const value = parseInt(colour.slice(1), 16);
  const channel = (byte: number) => {
    const unit = byte / 255;
    return unit <= 0.04045 ? unit / 12.92 : Math.pow((unit + 0.055) / 1.055, 2.4);
  };
  return [channel((value >> 16) & 255), channel((value >> 8) & 255), channel(value & 255)];
}

function toLab(colour: string): [number, number, number] {
  const [r, g, b] = toLinearRgb(colour);
  const x = (r * 0.4124564 + g * 0.3575761 + b * 0.1804375) / 0.95047;
  const y = r * 0.2126729 + g * 0.7151522 + b * 0.072175;
  const z = (r * 0.0193339 + g * 0.119192 + b * 0.9503041) / 1.08883;
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  return [116 * f(y) - 16, 500 * (f(x) - f(y)), 200 * (f(y) - f(z))];
}

/** KT5: ΔE CIE76 between two "#RRGGBB" colours (0 = the same colour). */
export function colourDistance(first: string, second: string): number {
  const a = toLab(first);
  const b = toLab(second);
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

/** KT5b: chroma and hue (degrees, 0–360) of a "#RRGGBB" colour in LCh. */
export function colourChromaHue(colour: string): { chroma: number; hue: number } {
  const [, a, b] = toLab(colour);
  return { chroma: Math.hypot(a, b), hue: ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360 };
}

/** KT5b: two saturated colours of about the same hue (red and maroon, blue and navy). */
export function coloursShareTone(first: string, second: string): boolean {
  const a = colourChromaHue(first);
  const b = colourChromaHue(second);
  if (Math.min(a.chroma, b.chroma) < KIT_BALANCE.sameToneMinChroma) return false;
  const gap = Math.abs(a.hue - b.hue);
  return Math.min(gap, 360 - gap) <= KIT_BALANCE.sameToneHueDegrees;
}

/** KT5 + KT5b: can two colours be told apart on the pitch? */
export function coloursClash(first: string, second: string): boolean {
  const distance = colourDistance(first, second);
  return (
    distance < KIT_BALANCE.clashDistance ||
    (distance < KIT_BALANCE.sameToneDistance && coloursShareTone(first, second))
  );
}

function luminance(colour: string): number {
  const [r, g, b] = toLinearRgb(colour);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio, 1 (same) to 21 (black on white). */
export function colourContrast(first: string, second: string): number {
  const a = luminance(first);
  const b = luminance(second);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

/** KT3: white or ink, whichever reads better on the shirt. */
export function pickNumberColour(primary: string): string {
  return colourContrast(primary, C.white) >= colourContrast(primary, C.ink) ? C.white : C.ink;
}

// ─── Clash (KT5) ─────────────────────────────────────────────────────────────

/** The colours a kit is recognised by: both colours when the pattern shares the shirt. */
export function getKitMainColours(kit: KitDesign): string[] {
  return kit.pattern === "solid" || kit.pattern === "sash"
    ? [kit.primary]
    : [kit.primary, kit.secondary];
}

function distanceToColours(colours: readonly string[], others: readonly string[]): number {
  let nearest = Infinity;
  for (const colour of colours) {
    for (const other of others) nearest = Math.min(nearest, colourDistance(colour, other));
  }
  return nearest;
}

function anyColoursClash(colours: readonly string[], others: readonly string[]): boolean {
  return colours.some((colour) => others.some((other) => coloursClash(colour, other)));
}

/** KT5: distance between the closest main colours of two kits. */
export function kitDistance(first: KitDesign, second: KitDesign): number {
  return distanceToColours(getKitMainColours(first), getKitMainColours(second));
}

/** KT5 + KT5b: two kits clash when any main colour of one clashes with a main colour of the other. */
export function kitsClash(first: KitDesign, second: KitDesign): boolean {
  return anyColoursClash(getKitMainColours(first), getKitMainColours(second));
}

// ─── Defaults (KT3) ──────────────────────────────────────────────────────────

function toKit([pattern, primary, secondary]: KitSeed): KitDesign {
  return { pattern, primary, secondary, number: pickNumberColour(primary) };
}

/** "/crests/black-bull.svg" → "black-bull"; "" when there is no file name. */
export function getCrestKey(imgUrl: string | null | undefined): string {
  const file = String(imgUrl ?? "").split(/[?#]/)[0].split("/").pop() ?? "";
  return file.replace(/\.[a-z0-9]+$/i, "").trim().toLowerCase();
}

/** FNV-1a of the name without marks, case and punctuation: the same club, the same kit. */
export function hashKitSeed(name: string | null | undefined): number {
  const text = String(name ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[đĐ]/g, "d")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "");
  let hash = 0x811c9dc5;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash >>> 0;
}

/** The first plain shirt that does not clash with `avoid`; the farthest one when all clash. */
function pickPlainShirt(avoid: KitDesign, trim: string): KitDesign {
  const candidates = FALLBACK_SHIRT_COLOURS.map((primary) => {
    const secondary = colourDistance(primary, trim) >= KIT_BALANCE.patternDistance ? trim : pickNumberColour(primary);
    return { pattern: "solid", primary, secondary, number: pickNumberColour(primary) } satisfies KitDesign;
  });
  const clear = candidates.find((candidate) => !kitsClash(avoid, candidate));
  if (clear) return clear;
  return candidates.reduce((best, candidate) =>
    kitDistance(avoid, candidate) > kitDistance(avoid, best) ? candidate : best,
  );
}

/** KT3 (3): an away kit that can replace the home kit when colours clash. */
export function deriveAwayKit(home: KitDesign): KitDesign {
  return pickPlainShirt(home, home.primary);
}

export type KitTeamIdentity = { teamName?: string | null; imgUrl?: string | null };

/** KT3: the kits a team has before anyone saved one. The same team always gets the same kits. */
export function getDefaultTeamKits(team: KitTeamIdentity): TeamKits {
  const seed =
    CREST_KITS[getCrestKey(team.imgUrl)] ??
    PRESET_KITS[hashKitSeed(team.teamName) % PRESET_KITS.length];
  const home = toKit(seed);
  return { home, away: deriveAwayKit(home) };
}

// ─── Reading and checking (KT2, KT4) ─────────────────────────────────────────

function isKitPattern(value: unknown): value is KitPattern {
  return typeof value === "string" && (KIT_PATTERNS as readonly string[]).includes(value);
}

/** A kit with a known pattern and three colours, or null. No rule of KT4 is checked. */
export function parseKitDesign(value: unknown): KitDesign | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as Record<string, unknown>;
  const primary = normalizeKitColour(raw.primary);
  const secondary = normalizeKitColour(raw.secondary);
  const number = normalizeKitColour(raw.number);
  if (!isKitPattern(raw.pattern) || !primary || !secondary || !number) return null;
  return { pattern: raw.pattern, primary, secondary, number };
}

/** KT2: the stored `teams.kits` value, or null when it is missing or broken. */
export function parseStoredKits(value: unknown): TeamKits | null {
  let raw = value;
  if (typeof raw === "string") {
    try {
      raw = JSON.parse(raw);
    } catch {
      return null;
    }
  }
  if (!raw || typeof raw !== "object") return null;
  const home = parseKitDesign((raw as Record<string, unknown>).home);
  const away = parseKitDesign((raw as Record<string, unknown>).away);
  return home && away ? { home, away } : null;
}

/** KT2: the kits of a team: the saved ones, or its defaults (KT3). */
export function resolveTeamKits(team: KitTeamIdentity & { kits?: unknown }): TeamKits {
  return parseStoredKits(team.kits) ?? getDefaultTeamKits(team);
}

const KIT_LABELS = { home: "Áo sân nhà", away: "Áo sân khách" } as const;

function checkKitDesign(value: unknown, label: string): { kit: KitDesign } | { message: string } {
  if (!value || typeof value !== "object") {
    return { message: `${label}: thiếu dữ liệu áo.` };
  }
  const raw = value as Record<string, unknown>;
  if (!isKitPattern(raw.pattern)) {
    return { message: `${label}: kiểu áo không hợp lệ. Hãy chọn trơn, sọc dọc, sọc ngang, hai nửa hoặc dải chéo.` };
  }
  const kit = parseKitDesign(raw);
  if (!kit) {
    return { message: `${label}: màu phải có dạng #RRGGBB.` };
  }
  if (colourContrast(kit.number, kit.primary) < KIT_BALANCE.numberContrast) {
    return { message: `${label}: màu số quá gần màu chính nên khó đọc. Hãy chọn màu số khác.` };
  }
  if (
    kit.pattern !== "solid" &&
    colourDistance(kit.primary, kit.secondary) < KIT_BALANCE.patternDistance
  ) {
    return {
      message: `${label}: màu phụ quá gần màu chính nên không thấy hoa văn. Hãy chọn màu phụ khác hoặc kiểu trơn.`,
    };
  }
  return { kit };
}

export const KIT_CLASH_MESSAGE =
  "Áo sân khách quá giống áo sân nhà. Hãy chọn màu khác để đổi áo được khi trùng màu với đối thủ.";

/** KT4: the kits a manager wants to save, checked. A kit that breaks a rule is refused, never fixed silently. */
export function validateTeamKits(
  input: unknown,
): { ok: true; kits: TeamKits } | { ok: false; message: string } {
  if (!input || typeof input !== "object") {
    return { ok: false, message: "Thiếu dữ liệu áo đấu: cần áo sân nhà và áo sân khách." };
  }
  const raw = input as Record<string, unknown>;
  const home = checkKitDesign(raw.home, KIT_LABELS.home);
  if ("message" in home) return { ok: false, message: home.message };
  const away = checkKitDesign(raw.away, KIT_LABELS.away);
  if ("message" in away) return { ok: false, message: away.message };
  if (kitsClash(home.kit, away.kit)) {
    return { ok: false, message: KIT_CLASH_MESSAGE };
  }
  return { ok: true, kits: { home: home.kit, away: away.kit } };
}

// ─── Goalkeeper and match kits (KT6, KT7) ────────────────────────────────────

/**
 * KT7: a plain goalkeeper shirt that stands apart from the given kits (and
 * from `otherColours`, the other goalkeeper's shirt for example).
 */
export function getGoalkeeperKit(avoid: readonly KitDesign[], otherColours: readonly string[] = []): KitDesign {
  const colours = [...avoid.flatMap((kit) => getKitMainColours(kit)), ...otherColours];
  const gap = (candidate: string) => distanceToColours([candidate], colours);
  const primary =
    GOALKEEPER_COLOURS.find((candidate) => !anyColoursClash([candidate], colours)) ??
    GOALKEEPER_COLOURS.reduce((best, candidate) => (gap(candidate) > gap(best) ? candidate : best));
  const number = pickNumberColour(primary);
  return { pattern: "solid", primary, secondary: number, number };
}

/** KT6 + KT7: what both teams and both goalkeepers wear in one match. */
export function resolveMatchKits(home: TeamKits, away: TeamKits): MatchKits {
  const homeShirt = home.home;
  let variant: MatchKitVariant = "home";
  let awayShirt = away.home;
  if (kitsClash(homeShirt, awayShirt)) {
    if (!kitsClash(homeShirt, away.away)) {
      variant = "away";
      awayShirt = away.away;
    } else {
      variant = "third";
      awayShirt = pickPlainShirt(homeShirt, away.home.primary);
    }
  }
  const homeKeeper = getGoalkeeperKit([homeShirt, awayShirt]);
  const awayKeeper = getGoalkeeperKit([homeShirt, awayShirt], [homeKeeper.primary]);
  return {
    home: { variant: "home", shirt: homeShirt, goalkeeper: homeKeeper },
    away: { variant, shirt: awayShirt, goalkeeper: awayKeeper },
  };
}

// ─── API shape (GET / PUT /teams/:teamId/kit) ────────────────────────────────

export type TeamKitResponse = {
  teamId: number;
  kits: TeamKits;
  /** KT7: the goalkeeper shirt that goes with these two kits. Never stored. */
  goalkeeper: KitDesign;
  /** KT3: what "back to the default kit" gives. */
  defaults: TeamKits;
  isDefault: boolean;
};

function sameKit(first: KitDesign, second: KitDesign): boolean {
  return (
    first.pattern === second.pattern &&
    first.primary === second.primary &&
    first.secondary === second.secondary &&
    first.number === second.number
  );
}

export function describeTeamKits(team: KitTeamIdentity & { id: number; kits?: unknown }): TeamKitResponse {
  const kits = resolveTeamKits(team);
  const defaults = getDefaultTeamKits(team);
  return {
    teamId: Number(team.id),
    kits,
    goalkeeper: getGoalkeeperKit([kits.home, kits.away]),
    defaults,
    isDefault: sameKit(kits.home, defaults.home) && sameKit(kits.away, defaults.away),
  };
}
