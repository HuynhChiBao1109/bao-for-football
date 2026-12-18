/**
 * logic.md 1.7 T5 / 1.8 S4: opponents that are generated, not stored as
 * players. The same seed and spec always give the same team, so every user
 * meets the same "Đà Nẵng Hổ Biển".
 */
import { ETeamFormation } from "../team/enums/team-formation.enum";
import { createSimRandom, createSimTeam } from "../match/simulation-lab/sim-roster";
import type { SimulationRosterPlayer, SimulationTeamInput } from "../match/match-simulation.util";
import type { GeneratedTeamSpec } from "./entities/generated-team.entity";
import { TOUR_BALANCE, TOUR_COUNTRIES } from "./tour.config";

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
    skillRate: input.spec.skillRate,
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
    skillRate: input.spec.skillRate,
  });
  const names = generatePlayerNames(input.seed, input.spec.countrySlug, team.players.length);
  return team.players.map((player, index) => ({ ...player, name: names[index] }));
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
