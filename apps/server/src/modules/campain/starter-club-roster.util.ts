/**
 * logic.md 1.11 LG9: a default club (1.9 OB8) as an opponent: its own 20
 * template players in the starting 4-3-3, as printed on their cards. No level,
 * no spent point and no bonus is added. The XI comes first, then the others.
 */
import { getPlayerSkillSlug } from "../player/enum/player-skill.enum";
import { DEFAULT_PLAYER_AI_PROFILE, type PlayerAiProfile } from "../player/player-ai.types";
import type { PlayerEntity } from "../player/entities/player-admin.entity";
import { resolveIdentityKey } from "../player/player-identity.util";
import { getOwnedStats } from "../player/player-owned-stats.util";
import { resolvePreferredFoot, resolveWeakFoot } from "../player/player-stats.util";
import { resolveTemplatePlayStyle } from "../player/player-template-style";
import { assignStarterLineup, pickStarterSquad, type StarterCandidate } from "../team/starter-squad";
import type { SimulationRosterPlayer } from "../match/match-types";
import { getGeneratedFirstPlayerId } from "./generated-team.util";

const NO_BONUS = {
  bonusAttack: 0,
  bonusDefense: 0,
  bonusAgility: 0,
  bonusPass: 0,
  bonusGoalkeeping: 0,
  statGrowth: null,
};

export const STARTER_XI_SIZE = 11;

export function buildStarterClubRoster(input: {
  generatedTeamId: number;
  teamId: number;
  players: PlayerEntity[];
  aiProfileOf?: (player: PlayerEntity) => PlayerAiProfile;
}): SimulationRosterPlayer[] {
  const pool = [...input.players].sort((left, right) => Number(left.id) - Number(right.id));
  // Reserved ids (1.7 T5) by place in the club: the same man has the same id in every match.
  const firstId = getGeneratedFirstPlayerId(input.generatedTeamId);
  const squad = pickStarterSquad(pool as unknown as StarterCandidate[]).map((pick) => {
    const index = pool.findIndex((player) => Number(player.id) === Number(pick.id));
    return { position: pick.position, userPlayerId: firstId + index, player: pool[index] };
  });
  const slots = new Map(assignStarterLineup(squad).map((slot, order) => [slot.userPlayerId, { ...slot, order }]));

  return squad
    .map(({ userPlayerId, player }) => {
      const slot = slots.get(userPlayerId) ?? null;
      const skills = (player.skills ?? []).map((item) => item.skill);
      return {
        order: slot?.order ?? STARTER_XI_SIZE,
        roster: {
          userPlayerId,
          playerId: Number(player.id),
          teamId: input.teamId,
          name: player.name,
          slug: player.slug,
          identityKey: resolveIdentityKey(player),
          aiProfile: input.aiProfileOf?.(player) ?? DEFAULT_PLAYER_AI_PROFILE,
          savedSlotId: slot?.slotId ?? null,
          savedPosition: slot?.position ?? null,
          savedX: slot?.x ?? null,
          savedY: slot?.y ?? null,
          positions: (player.positions ?? []).map((item) => ({
            position: String(item.position),
            effect: Number(item.rating ?? 1),
          })),
          skills,
          skillSlugs: skills.map((skill) => getPlayerSkillSlug(skill) ?? `skill-${skill}`),
          stats: { ...getOwnedStats(player, NO_BONUS), height: player.height },
          feet: { preferredFoot: resolvePreferredFoot(player), weakFoot: resolveWeakFoot(player) },
          playStyle: resolveTemplatePlayStyle(player),
        } satisfies SimulationRosterPlayer,
      };
    })
    .sort((left, right) => left.order - right.order)
    .map((item) => item.roster);
}
