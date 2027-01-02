import {
  resolveAggression,
  resolveDefensiveEngagement,
  resolveSetPieceTaking,
} from "src/modules/player/player-stats.util";
import { type InternalLineupPlayer } from "./match-types";

/**
 * logic.md 25.66 DE1–DE6: how much a player takes part in defending.
 *
 * Measured before (54 matches): wingers and strikers won the ball 1.6 times a
 * match in the last third, and of all balls won 22 % were theirs. A tackling
 * of 30 still cut out 72 % of the passes a centre back would, and nothing
 * asked whether a forward goes for the ball at all.
 *
 * Pure rules: no state, no Math.random.
 */
export const ENGAGEMENT_BALANCE = Object.freeze({
  /** DE1: share of the chances he goes for at this engagement or less... */
  lowStat: 20,
  lowShare: 0.12,
  /** ...rising to all of them here, and a little more above it. */
  fullStat: 65,
  maxShare: 1.1,
  /** DE3: sent to press a carrier, a man without engagement counts as this much further away (units). */
  pressCost: 5,
  /** DE3: and this much of his reach as the second man is left without any. */
  secondReachShare: 0.55,
  /** DE3: share of the way to the man he looks after that he still makes. */
  restShare: 0.45,
  /** DE6: a pass of the other side: he sets off for it this much later without any engagement (s). */
  passRaceDelay: 0.6,
  /** DE5: aggression moves the risk he takes in a challenge by this much per 100 points from the middle. */
  aggressionMiddle: 60,
  aggressionRisk: 0.5,
});

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/** DE1: 0.12–1.1, the share of the chances to win the ball that he goes for. */
export function getEngagementShare(engagement: number): number {
  const balance = ENGAGEMENT_BALANCE;
  const perPoint = (1 - balance.lowShare) / (balance.fullStat - balance.lowStat);
  return clamp(
    balance.lowShare + (engagement - balance.lowStat) * perPoint,
    balance.lowShare,
    balance.maxShare,
  );
}

type StatsOwner = Pick<InternalLineupPlayer, "role" | "raw">;

/** A roster without the new stats is read by the role he plays. */
export function getPlayerEngagement(player: StatsOwner): number {
  return resolveDefensiveEngagement(player.raw.stats, player.role);
}

export function getPlayerEngagementShare(player: StatsOwner): number {
  return getEngagementShare(getPlayerEngagement(player));
}

export function getPlayerAggression(player: StatsOwner): number {
  return resolveAggression(player.raw.stats, player.role);
}

/** logic.md 25.67 FK1. */
export function getPlayerSetPieceTaking(player: StatsOwner): number {
  return resolveSetPieceTaking(player.raw.stats);
}

/** DE3: units added to his distance when a presser is chosen; 0 from full engagement. */
export function getEngagementPressCost(share: number): number {
  return ENGAGEMENT_BALANCE.pressCost * clamp(1 - share, 0, 1);
}

/** DE3: how much of a reach or a shift is left to him. */
export function scaleByEngagement(floor: number, share: number): number {
  return floor + (1 - floor) * clamp(share, 0, 1);
}

/** DE6: how much later he sets off for a pass that was not meant for his side (s). */
export function getPassRaceDelay(share: number): number {
  return ENGAGEMENT_BALANCE.passRaceDelay * clamp(1 - share, 0, 1);
}

/** DE5: the risk he takes in a challenge (0–1), with his aggression. */
export function applyAggressionRisk(riskTaking: number, aggression: number): number {
  const balance = ENGAGEMENT_BALANCE;
  return clamp(
    riskTaking + (balance.aggressionRisk * (aggression - balance.aggressionMiddle)) / 100,
    0,
    1,
  );
}
