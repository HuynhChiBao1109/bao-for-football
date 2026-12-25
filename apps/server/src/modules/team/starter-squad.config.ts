/**
 * logic.md 1.9 OB8: what every new team starts with (edit freely).
 *
 * There is no club pick any more: each new team gets the same balanced squad,
 * picked from the template players of the seeded clubs (never icon / legend /
 * special cards: Loki comes from the 7-day login). The pick is deterministic
 * for a given players table (see starter-squad.ts).
 */
export const STARTER_SQUAD_CONFIG = {
  /** Position OVR (logic.md 5.8, main position) the squad is built around. */
  targetOverall: 66,
  /** Preferred OVR window; players outside it are used only when a position runs short. */
  minOverall: 60,
  maxOverall: 71,
  /** Seasons a starter card may come from (EPlayerSeason). */
  seasons: ["normal", "CURRENT"],
  /** Main position → how many. 20 players: a 4-3-3 XI, a 7-man bench and 2 in the youth team. */
  slots: [
    { position: "GK", count: 2 },
    { position: "CB", count: 4 },
    { position: "LB", count: 2 },
    { position: "RB", count: 2 },
    { position: "CDM", count: 1 },
    { position: "CM", count: 3 },
    { position: "CAM", count: 1 },
    { position: "LW", count: 1 },
    { position: "RW", count: 1 },
    { position: "ST", count: 3 },
  ],
  /** When a position has too few players, these main positions fill in (in order). */
  fallbacks: {
    GK: [],
    CB: ["CDM"],
    LB: ["LM", "CB"],
    RB: ["RM", "CB"],
    CDM: ["CM", "CB"],
    CM: ["CDM", "CAM"],
    CAM: ["CM", "SS"],
    LW: ["LM", "RW", "ST"],
    RW: ["RM", "LW", "ST"],
    ST: ["SS", "CAM"],
  } as Record<string, string[]>,
} as const;

/**
 * logic.md 1.9 OB7: the club crests a new team can pick (web public/crests/<slug>.svg).
 * Keep in step with apps/web/src/onboarding/crests.ts.
 */
export const STARTER_CRESTS = [
  "red-card",
  "iron-lion",
  "night-hawk",
  "crown-shield",
  "thunder-bolt",
  "river-waves",
  "red-star",
  "stadium-light",
  "twin-keys",
  "mountain-peak",
  "black-bull",
  "phoenix-flame",
] as const;

export function crestImageUrl(slug: string) {
  return `/crests/${slug}.svg`;
}

/**
 * logic.md 1.9 OB8: the starting XI saved with a new team (4-3-3, same slot
 * ids and spots as the web lineup board), so a first match can start at once.
 * `accepts`: main positions that may fill the slot, in order of preference.
 */
export const STARTER_LINEUP = {
  formation: "4-3-3",
  slots: [
    { slotId: "gk", position: "GK", x: 50, y: 92, accepts: ["GK"] },
    { slotId: "lb", position: "LB", x: 17, y: 76, accepts: ["LB", "LM", "CB"] },
    { slotId: "lcb", position: "CB", x: 38, y: 78, accepts: ["CB", "CDM"] },
    { slotId: "rcb", position: "CB", x: 62, y: 78, accepts: ["CB", "CDM"] },
    { slotId: "rb", position: "RB", x: 83, y: 76, accepts: ["RB", "RM", "CB"] },
    { slotId: "lcm", position: "CM", x: 30, y: 57, accepts: ["CM", "CDM", "CAM"] },
    { slotId: "cm", position: "CM", x: 50, y: 55, accepts: ["CDM", "CM", "CAM"] },
    { slotId: "rcm", position: "CM", x: 70, y: 57, accepts: ["CM", "CAM", "CDM"] },
    { slotId: "lw", position: "LW", x: 20, y: 30, accepts: ["LW", "LM", "ST", "RW"] },
    { slotId: "st", position: "ST", x: 50, y: 24, accepts: ["ST", "SS", "CAM"] },
    { slotId: "rw", position: "RW", x: 80, y: 30, accepts: ["RW", "RM", "ST", "LW"] },
  ],
} as const;
