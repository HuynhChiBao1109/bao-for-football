/**
 * logic.md 1.9 OB8: what every new team starts with (edit freely).
 *
 * A new manager chooses one of the twenty default clubs (STARTER_CLUBS) and gets
 * its 20 players: ordinary "normal" cards, overall 60–65, no skill. The players
 * are seeded from starter_clubs.json, written by scripts/generate-starter-clubs.js.
 */
export const STARTER_SQUAD_CONFIG = {
  /** Position OVR (logic.md 5.8, main position) the squad is built around. */
  targetOverall: 63,
  /** Preferred OVR window; players outside it are used only when a position runs short. */
  minOverall: 60,
  maxOverall: 65,
  /** Seasons a starter card may come from (EPlayerSeason). */
  seasons: ["normal"],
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
 * logic.md 1.9 OB7–OB8: the twenty default clubs. `crest` is what the app sends
 * (`logo`) and the crest of the new team; `slug` is the club's row in `clubs`.
 * Keep in step with apps/mobile/src/onboarding/crests.ts.
 */
export const STARTER_CLUBS = [
  { crest: "red-card", slug: "crimson-rovers", name: "Crimson Rovers" },
  { crest: "iron-lion", slug: "iron-lions", name: "Iron Lions" },
  { crest: "night-hawk", slug: "night-hawks", name: "Night Hawks" },
  { crest: "crown-shield", slug: "crown-athletic", name: "Crown Athletic" },
  { crest: "thunder-bolt", slug: "thunder-city", name: "Thunder City" },
  { crest: "river-waves", slug: "riverside-united", name: "Riverside United" },
  { crest: "red-star", slug: "starlight-fc", name: "Starlight FC" },
  { crest: "stadium-light", slug: "floodlight-town", name: "Floodlight Town" },
  { crest: "mountain-peak", slug: "summit-wanderers", name: "Summit Wanderers" },
  { crest: "black-bull", slug: "black-bulls", name: "Black Bulls" },
  { crest: "phoenix-flame", slug: "phoenix-borough", name: "Phoenix Borough" },
  { crest: "twin-keys", slug: "keystone-union", name: "Keystone Union" },
  { crest: "sea-anchor", slug: "anchor-bay", name: "Anchor Bay" },
  { crest: "gear-wheel", slug: "gearworks-fc", name: "Gearworks FC" },
  { crest: "oak-tree", slug: "oakheart-athletic", name: "Oakheart Athletic" },
  { crest: "wolf-fang", slug: "grey-wolves", name: "Grey Wolves" },
  { crest: "castle-gate", slug: "castle-rangers", name: "Castle Rangers" },
  { crest: "swift-arrow", slug: "swift-arrows", name: "Swift Arrows" },
  { crest: "diamond-gem", slug: "diamond-city", name: "Diamond City" },
  { crest: "crescent-moon", slug: "moonlight-sporting", name: "Moonlight Sporting" },
] as const;

/** Every crest a team may wear (assets/game/crests/<slug>.svg): one per default club. */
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
  "sea-anchor",
  "gear-wheel",
  "oak-tree",
  "wolf-fang",
  "castle-gate",
  "swift-arrow",
  "diamond-gem",
  "crescent-moon",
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
