/**
 * logic.md 1.11: the league. Six divisions, twenty clubs each: the user's and
 * nineteen generated ones that are the same for every user (LG9).
 */
import { TOUR_COUNTRIES, hashSeed } from "../campain/tour.config";
import type { GeneratedTeamSpec } from "../campain/entities/generated-team.entity";
import { pickGeneratedCoachStyle } from "../campain/generated-team.util";

/** 5 = the lowest division, 1 = the second highest, 0 = the elite division. */
export type LeagueDivision = 0 | 1 | 2 | 3 | 4 | 5;
export type LeagueOutcome = "promoted" | "relegated" | "champion" | "stayed";

export const LEAGUE_BALANCE = Object.freeze({
  /** LG1: where a new club starts, and the top. */
  lowestDivision: 5,
  eliteDivision: 0,
  clubCount: 20,
  /** LG3 */
  winPoints: 3,
  drawPoints: 1,
  /** LG9: mean generator level by division, [elite, 1, 2, 3, 4, 5]. */
  meanStrength: [78, 72, 67, 62, 57, 52],
  /** LG9: the weakest and the strongest club of a division are this far from the mean. */
  strengthSpread: 6,
  /**
   * LG7: goals two even teams score each, and how a strength gap d moves them:
   * stronger × e^(d × strongerRate), weaker × e^(−d × weakerRate). Measured on
   * 450 engine matches (levels 62 and 80, gaps 0–15).
   */
  goalsPerTeam: 1.15,
  strongerRate: 0.04,
  weakerRate: 0.065,
  maxGoals: 9,
  /** LG8: share of the goals with an assist, as in the engine. */
  assistRate: 0.83,
  /** LG14 */
  topPlayers: 10,
  formLength: 5,
});

const BOT_CLUBS = LEAGUE_BALANCE.clubCount - 1;

/** Both legs of a double round robin: 38 rounds for 20 clubs (LG2). */
export const LEAGUE_ROUNDS = (LEAGUE_BALANCE.clubCount - 1) * 2;

// Invented towns: twenty beginnings × six endings give 120 names, one per club.
const TOWN_STARTS = [
  "Ash", "Birch", "Cold", "Dun", "East", "Fern", "Glen", "Hazel", "Iron", "Kings",
  "Lake", "Mill", "North", "Oak", "Pine", "Quarry", "Raven", "Silver", "Thorn", "West",
];
const TOWN_ENDS = ["mere", "haven", "wick", "brook", "gate", "field"];
const CLUB_ENDS = ["United", "City", "Athletic", "Rovers", "Wanderers", "Town", "Albion", "Rangers", "County"];
const CRESTS = [
  "black-bull", "crown-shield", "iron-lion", "mountain-peak", "night-hawk", "phoenix-flame",
  "red-card", "red-star", "river-waves", "stadium-light", "thunder-bolt", "twin-keys",
];

export type LeagueClubSpec = {
  /** The stable key of the club (generated_teams.key). */
  key: string;
  name: string;
  imgUrl: string;
  seed: number;
  spec: GeneratedTeamSpec;
};

/** LG9: the nineteen generated clubs of a division, weakest first. */
export function getLeagueClubSpecs(division: LeagueDivision): LeagueClubSpec[] {
  const mean = LEAGUE_BALANCE.meanStrength[division];
  return Array.from({ length: BOT_CLUBS }, (_, index) => {
    const number = division * BOT_CLUBS + index;
    const start = number % TOWN_STARTS.length;
    const town = TOWN_STARTS[start] + TOWN_ENDS[(start + Math.floor(number / TOWN_STARTS.length)) % TOWN_ENDS.length];
    const key = `league:${division}:${index + 1}`;
    const seed = hashSeed(key);
    const step = (2 * index) / (BOT_CLUBS - 1) - 1;
    return {
      key,
      name: `${town} ${CLUB_ENDS[number % CLUB_ENDS.length]}`,
      // Twelve crests: a crest is worn by two clubs of a division at most.
      imgUrl: `/crests/${CRESTS[(index * 5 + division) % CRESTS.length]}.svg`,
      seed,
      spec: {
        strength: Math.round(mean + step * LEAGUE_BALANCE.strengthSpread),
        countrySlug: TOUR_COUNTRIES[number % TOUR_COUNTRIES.length].slug,
        formation: null,
        stars: [],
        coachStyle: pickGeneratedCoachStyle(seed, false),
      },
    };
  });
}

/** LG10: first goes up, last goes down, the rest stay. */
export function resolveOutcome(division: LeagueDivision, rank: number): LeagueOutcome {
  if (rank === 1) return division === LEAGUE_BALANCE.eliteDivision ? "champion" : "promoted";
  if (rank === LEAGUE_BALANCE.clubCount && division < LEAGUE_BALANCE.lowestDivision) return "relegated";
  return "stayed";
}

export function getNextDivision(division: LeagueDivision, outcome: LeagueOutcome | null): LeagueDivision {
  const step = outcome === "promoted" ? -1 : outcome === "relegated" ? 1 : 0;
  return (division + step) as LeagueDivision;
}
