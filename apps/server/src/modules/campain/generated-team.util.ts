/**
 * logic.md 1.7 T5 / 1.8 S4: opponents that are generated, not stored as
 * players. The same seed and spec always give the same team, so every user
 * meets the same "Da Nang Sea Tigers".
 */
import { ETeamFormation } from "../team/enums/team-formation.enum";
import { EPlayerSkill, getPlayerSkillSlug } from "../player/enum/player-skill.enum";
import { derivePlayerStyle } from "../player/player-style.util";
import { COACH_PLAY_STYLES, type CoachPlayStyle } from "../team/team-tactics";
import { toMatchRole } from "../match/match-roles.util";
import { createSimBench, createSimRandom, createSimTeam } from "../match/simulation-lab/sim-roster";
import type { SimulationRosterPlayer, SimulationTeamInput } from "../match/match-simulation.util";
import type { GeneratedTeamSpec, StoryCustomStar, StoryNamedPlayer } from "./entities/generated-team.entity";
import { TOUR_BALANCE, TOUR_COUNTRIES, hashSeed } from "./tour.config";

const FORMATION_BY_LABEL: Record<string, ETeamFormation> = {
  "4-4-2": ETeamFormation.F442,
  "4-3-3": ETeamFormation.F433,
  "3-5-2": ETeamFormation.F352,
  "3-4-3": ETeamFormation.F343,
  "4-5-1": ETeamFormation.F451,
  "5-4-1": ETeamFormation.F541,
};

export function parseFormationLabel(label: string | null | undefined): ETeamFormation | null {
  if (!label) return null;
  return FORMATION_BY_LABEL[String(label).replace(/\s+/g, "").trim()] ?? null;
}

export function isFormationLabel(label: string | null | undefined): boolean {
  return parseFormationLabel(label) != null;
}

/** First generated userPlayerId of a generated team (reserved range, T5). */
export function getGeneratedFirstPlayerId(generatedTeamId: number) {
  return TOUR_BALANCE.generatedPlayerIdBase + generatedTeamId * TOUR_BALANCE.generatedPlayerIdStride;
}

export function isGeneratedPlayerId(userPlayerId: number) {
  return userPlayerId >= TOUR_BALANCE.generatedPlayerIdBase;
}

/**
 * logic.md 8.0 SP1: a skill belongs to a special player only. Generated players
 * are ordinary players, so they never get one; specs saved before 2026-12-21
 * still carry a `skillRate` (0.1–0.35), which is ignored. Stars keep their own
 * skill.
 */
const GENERATED_PLAYER_SKILL_RATE = 0;

/**
 * logic.md 1.7 T8 / 7.7 PS13: the play style of a generated opponent's coach,
 * fixed by the team's seed (own stream: the roster does not change). Every
 * style is possible; a boss leans to the shapes that won most in the 7.7
 * matrix (Possession Game, Out Wide, Overload).
 */
export const GENERATED_COACH_STYLE_WEIGHTS: Readonly<{
  ordinary: Record<CoachPlayStyle, number>;
  boss: Record<CoachPlayStyle, number>;
}> = {
  ordinary: {
    possession_game: 1,
    quick_counter: 1,
    long_ball_counter: 1,
    out_wide: 1,
    long_ball: 1,
    overload: 1,
  },
  boss: {
    possession_game: 2,
    quick_counter: 0.7,
    long_ball_counter: 0.7,
    out_wide: 1.6,
    long_ball: 0.7,
    overload: 1.6,
  },
};

export function pickGeneratedCoachStyle(seed: number, isBoss: boolean): CoachPlayStyle {
  const weights = isBoss ? GENERATED_COACH_STYLE_WEIGHTS.boss : GENERATED_COACH_STYLE_WEIGHTS.ordinary;
  const entries = COACH_PLAY_STYLES.map((style) => [style, weights[style]] as const);
  const total = entries.reduce((sum, [, weight]) => sum + weight, 0);
  let roll = createSimRandom((seed ^ 0x5c0ac4) >>> 0)() * total;
  for (const [style, weight] of entries) {
    roll -= weight;
    if (roll < 0) return style;
  }
  return entries[entries.length - 1][0];
}

/** Formation and tactics of a generated team, stored on its `teams` row. */
export function buildGeneratedTeamTemplate(input: {
  seed: number;
  spec: GeneratedTeamSpec;
}): SimulationTeamInput {
  return createSimTeam({
    teamId: 0,
    firstPlayerId: 0,
    seed: input.seed,
    formation: parseFormationLabel(input.spec.formation) ?? undefined,
    level: input.spec.strength,
    skillRate: GENERATED_PLAYER_SKILL_RATE,
  });
}

/**
 * The XI of a generated team for one match. `formation` must be the one on its
 * `teams` row, so the saved slots match the lineup the match is set up with.
 */
export function generateTeamRoster(input: {
  generatedTeamId: number;
  teamId: number;
  seed: number;
  spec: GeneratedTeamSpec;
  formation: ETeamFormation;
}): SimulationRosterPlayer[] {
  const team = createSimTeam({
    teamId: input.teamId,
    firstPlayerId: getGeneratedFirstPlayerId(input.generatedTeamId),
    seed: input.seed,
    formation: input.formation,
    level: input.spec.strength,
    skillRate: GENERATED_PLAYER_SKILL_RATE,
    // logic.md 5.10 PB8: styles from the stats, drawn per generated player from
    // the team's seed, so every user meets the same team.
    playerStyles: true,
    playerStyleSeed: `gen-${input.seed}`,
  });
  const names = generatePlayerNames(input.seed, input.spec.countrySlug, team.players.length);
  return team.players.map((player, index) => ({ ...player, name: names[index] }));
}

/**
 * logic.md 7.9 GD4: the bench of a generated team for one match: a keeper, two
 * defenders, two midfielders and two forwards, a little weaker than the XI.
 * Own random stream and ids 20–26 of the team's block, so the XI of the seed
 * is the same as without a bench. Ordinary players: no skill (8.0 SP1).
 */
export function generateTeamBench(input: {
  generatedTeamId: number;
  teamId: number;
  seed: number;
  spec: GeneratedTeamSpec;
}): SimulationRosterPlayer[] {
  const bench = createSimBench({
    teamId: input.teamId,
    firstPlayerId: getGeneratedFirstPlayerId(input.generatedTeamId),
    seed: input.seed,
    level: input.spec.strength,
  });
  // The names continue the XI's list, so nobody on the bench shares one with a starter.
  const names = generatePlayerNames(
    input.seed,
    input.spec.countrySlug,
    GENERATED_XI_SIZE + bench.length,
  ).slice(GENERATED_XI_SIZE);
  return bench.map((player, index) => ({ ...player, name: names[index] ?? player.name }));
}

const GENERATED_XI_SIZE = 11;

/** Offset of story-star ids inside a generated team's reserved id block. */
const CUSTOM_STAR_ID_OFFSET = 70;

function slotPosition(player: SimulationRosterPlayer) {
  return String(player.savedPosition ?? player.positions[0]?.position ?? "").toUpperCase();
}

/**
 * logic.md 1.8 S10: the ```sao stars of a story stage take a slot of their own
 * position (exact position first, then the same role, then the last outfield
 * slot). Their stats come from the same slot of a team generated at the star's
 * level, so the profile fits the role; the seed makes it the same every match.
 */
export function placeCustomStars(input: {
  roster: SimulationRosterPlayer[];
  stars: StoryCustomStar[];
  seed: number;
  teamId: number;
  formation: ETeamFormation;
}): SimulationRosterPlayer[] {
  const result = [...input.roster];
  const taken = new Set<number>();
  input.stars.forEach((star, starIndex) => {
    const role = toMatchRole(star.position);
    const free = (index: number) => !taken.has(index);
    const exact = result.findIndex((player, index) => free(index) && slotPosition(player) === star.position);
    const sameRole = result.findIndex(
      (player, index) => free(index) && toMatchRole(slotPosition(player)) === role,
    );
    const fallback =
      role === "GK"
        ? -1
        : ([...result.keys()].reverse().find(
            (index) => free(index) && toMatchRole(slotPosition(result[index])) !== "GK",
          ) ?? -1);
    const index = exact >= 0 ? exact : sameRole >= 0 ? sameRole : fallback;
    if (index < 0) return;
    taken.add(index);
    const slot = result[index];
    const twin = createSimTeam({
      teamId: input.teamId,
      firstPlayerId: 0,
      seed: (input.seed ^ hashSeed(`star:${star.name}`)) >>> 0,
      formation: input.formation,
      level: star.strength,
      skillRate: 0,
    }).players[index];
    const skills = star.skill != null ? [star.skill as EPlayerSkill] : [];
    const stats = twin?.stats ?? slot.stats;
    const identityKey = `story-star-${hashSeed(star.name)}`;
    result[index] = {
      ...slot,
      userPlayerId: slot.userPlayerId + CUSTOM_STAR_ID_OFFSET + starIndex,
      playerId: slot.playerId + CUSTOM_STAR_ID_OFFSET + starIndex,
      name: star.name,
      slug: null,
      identityKey,
      // logic.md 5.10: his own style, from his stats at his position.
      playStyle: derivePlayerStyle({
        ...stats,
        identityKey,
        positions: [{ position: star.position, rating: 1 }],
      }),
      positions:
        exact >= 0
          ? [{ position: star.position, effect: 1 }]
          : [{ position: slotPosition(slot) || star.position, effect: 1 }, { position: star.position, effect: 1 }],
      skills,
      skillSlugs: skills.map((skill) => star.skillSlug ?? getPlayerSkillSlug(skill) ?? `skill-${skill}`),
      stats,
    };
  });
  return result;
}

/** logic.md 1.8 S17: a player of the team at that position (else in that role) takes the name, nothing more. */
export function placeNamedPlayers(
  roster: SimulationRosterPlayer[],
  named: StoryNamedPlayer[],
): SimulationRosterPlayer[] {
  const result = [...roster];
  const taken = new Set<number>();
  named.forEach(({ name, position }) => {
    const find = (matches: (slot: string) => boolean) =>
      result.findIndex((player, index) => !taken.has(index) && matches(slotPosition(player)));
    const exact = find((slot) => slot === position);
    const index = exact >= 0 ? exact : find((slot) => toMatchRole(slot) === toMatchRole(position));
    if (index < 0) return;
    taken.add(index);
    result[index] = { ...result[index], name };
  });
  return result;
}

/** Country-flavoured, distinct names (logic.md 1.7 T5). */
export function generatePlayerNames(seed: number, countrySlug: string | null, count: number): string[] {
  const country = TOUR_COUNTRIES.find((item) => item.slug === countrySlug) ?? TOUR_COUNTRIES[0];
  const random = createSimRandom(seed ^ 0x9e3779b9);
  const pick = <T>(items: readonly T[]) => items[Math.floor(random() * items.length) % items.length];
  const used = new Set<string>();
  const names: string[] = [];
  for (let index = 0; index < count; index += 1) {
    let name = "";
    for (let attempt = 0; attempt < 12; attempt += 1) {
      const given = pick(country.givenNames);
      const family = pick(country.familyNames);
      name = country.familyFirst ? `${family} ${given}` : `${given} ${family}`;
      if (!used.has(name)) break;
    }
    if (used.has(name)) name = `${name} ${index + 1}`;
    used.add(name);
    names.push(name);
  }
  return names;
}
