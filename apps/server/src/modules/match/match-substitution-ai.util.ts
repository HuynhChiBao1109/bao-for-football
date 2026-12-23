/**
 * The AI coach's substitutions (logic.md 7.9 HM). Nothing here is a threshold:
 * at every stoppage each player on the pitch has a chance of being replaced,
 * built from his fatigue, the minute, a booking, the score and the bench
 * player who would take his slot. Deterministic: the draws come from the
 * tick and the player ids, so a replay makes the same substitutions.
 */
import { createDeterministicSkillRandom } from "./match-random.util";
import { toMatchRole } from "./match-roles.util";
import {
  SUBSTITUTION_BALANCE,
  canTakeSlot,
  getFatigue,
  getRosterOvr,
  getSlotFit,
  swapPlayers,
  type MatchSubstitutionLineups,
} from "./match-substitution.util";
import { computeOvr } from "../player/player-progress.util";
import { resolveAttackAwareness, resolveDefenseAwareness } from "../player/player-stats.util";
import type {
  MatchBenchPlayer,
  MatchRenderPlayer,
  MatchSubstitutionSide,
  Side,
} from "./match-types";

export type AiCoachContext = {
  side: Side;
  frameId: number;
  /** TN5: the frame opens the second half (no stoppage is used). */
  halfTime: boolean;
  minute: number;
  /** The side's goals minus the opponent's. */
  scoreDifference: number;
  actionTick: number;
};

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function smoothStep(from: number, to: number, value: number) {
  const t = clamp((value - from) / (to - from), 0, 1);
  return t * t * (3 - 2 * t);
}

/** HM3: how much the coach wants this player off, 0 = not at all. */
export function getSubstitutionNeed(
  player: Pick<MatchRenderPlayer, "role" | "stamina" | "stats" | "card" | "aiProfile">,
  context: Pick<AiCoachContext, "minute" | "scoreDifference">,
): number {
  const ai = SUBSTITUTION_BALANCE.ai;
  const role = toMatchRole(player.role);
  const timing =
    ai.timing.floor +
    (1 - ai.timing.floor) * smoothStep(ai.timing.from, ai.timing.to, context.minute);
  const isDefensive = role === "CB" || role === "FB" || role === "DM";
  const isAttacking = role === "ST" || role === "W" || role === "AM";
  const relevance =
    context.scoreDifference === 0
      ? 0
      : role === "CM"
        ? ai.score.midfield
        : (context.scoreDifference < 0 ? isAttacking : isDefensive)
          ? 1
          : 0;
  const urgency =
    context.scoreDifference === 0 ? 0 : smoothStep(ai.score.from, ai.score.to, context.minute);
  // How spent he is, 0–1 of what the coach reads as a player with nothing left.
  const tiredness = clamp(getFatigue(player) / ai.fatigueFull, 0, 1);
  const fatigue =
    ai.fatigueWeight *
    Math.pow(tiredness, ai.fatiguePower) *
    timing *
    (1 + ai.scoreWeight * relevance * urgency);
  const riskTaking = clamp(Number(player.aiProfile?.tendencies?.riskTaking ?? 0.5), 0, 1);
  const booking =
    player.card === "yellow"
      ? (ai.card.base + ai.card.risk * riskTaking) *
        smoothStep(ai.card.from, ai.card.to, context.minute) *
        (isDefensive ? ai.card.defenderFactor : 1)
      : 0;
  const need = fatigue + ai.cardWeight * booking;
  return role === "GK" ? need * ai.keeperNeed : need;
}

/** HM4: the bench player for a slot, drawn by fit and quality; null = nobody may take it. */
export function pickReplacement(
  bench: readonly MatchBenchPlayer[],
  slot: Pick<MatchRenderPlayer, "role" | "displayRole">,
  roll: number,
): MatchBenchPlayer | null {
  const ai = SUBSTITUTION_BALANCE.ai;
  const position = slot.displayRole || slot.role;
  const candidates = bench
    .filter((player) => canTakeSlot(bench, player, slot.role) === "ok")
    .map((player) => ({
      player,
      weight:
        Math.pow(getSlotFit(player, slot.role), ai.pick.fitPower) *
        Math.pow(Math.max(1, getRosterOvr(player, position)) / 100, ai.pick.ovrPower),
    }));
  const total = candidates.reduce((sum, item) => sum + item.weight, 0);
  if (!candidates.length || total <= 0) return null;
  let rest = clamp(roll, 0, 0.999999) * total;
  for (const item of candidates) {
    rest -= item.weight;
    if (rest < 0) return item.player;
  }
  return candidates[candidates.length - 1].player;
}

/** HM4: what the change is worth; a much weaker bench player makes it unlikely, never impossible. */
export function getSubstitutionGain(
  outgoing: Pick<MatchRenderPlayer, "role" | "displayRole" | "stats">,
  incoming: MatchBenchPlayer,
): number {
  const ai = SUBSTITUTION_BALANCE.ai;
  const position = outgoing.displayRole || outgoing.role;
  const stats = outgoing.stats;
  const outgoingOvr = stats
    ? computeOvr(
        {
          ...stats,
          attackAwareness: resolveAttackAwareness(stats),
          defenseAwareness: resolveDefenseAwareness(stats),
        },
        position,
      )
    : 70;
  const incomingValue = getRosterOvr(incoming, position) * getSlotFit(incoming, outgoing.role);
  return clamp(
    ai.gain.base + ai.gain.ratio * (incomingValue / Math.max(1, outgoingOvr)),
    ai.gain.min,
    ai.gain.max,
  );
}

/** HM5: the stoppage itself. */
function getWindowFactor(side: MatchSubstitutionSide, context: AiCoachContext): number {
  const ai = SUBSTITUTION_BALANCE.ai;
  if (context.halfTime) return ai.window.halfTime;
  const opensWindow =
    side.lastWindowFrameId == null || context.frameId - side.lastWindowFrameId > 1;
  const windowsLeft = side.subWindowsAllowed - side.subWindowsUsed;
  return opensWindow && windowsLeft <= 1 && context.minute < ai.window.lastWindowUntilMinute
    ? ai.window.lastWindow
    : 1;
}

/**
 * HM2–HM7: the substitutions the AI coach of `context.side` makes in this
 * stoppage. The caller has checked that the side may substitute now.
 */
export function runAiCoach(
  lineups: MatchSubstitutionLineups,
  context: AiCoachContext,
): MatchSubstitutionLineups {
  const ai = SUBSTITUTION_BALANCE.ai;
  const getSide = (current: MatchSubstitutionLineups) => current.substitutions?.[context.side];
  const getOwn = (current: MatchSubstitutionLineups) =>
    context.side === "home" ? current.homeLineup : current.awayLineup;
  const start = getSide(lineups);
  if (!start || !start.bench.length || start.subsUsed >= start.subsAllowed) return lineups;
  const windowFactor = getWindowFactor(start, context);

  const candidates = getOwn(lineups)
    .filter((player) => player.card !== "red")
    .map((player) => {
      const random = createDeterministicSkillRandom(context.actionTick + 613, player.userPlayerId);
      return {
        id: player.userPlayerId,
        need: getSubstitutionNeed(player, context),
        pickRoll: random(),
        firstLook: random(),
        secondLook: random(),
      };
    })
    .filter((candidate) => candidate.need > 0)
    .sort((left, right) => right.need - left.need || left.id - right.id);

  let current = lineups;
  const replaced = new Set<number>();
  const look = (boost: number, draw: "firstLook" | "secondLook") => {
    for (const candidate of candidates) {
      const side = getSide(current);
      if (!side || !side.bench.length || side.subsUsed >= side.subsAllowed) return;
      if (replaced.has(candidate.id)) continue;
      const player = getOwn(current).find((item) => item.userPlayerId === candidate.id);
      if (!player) continue;
      const replacement = pickReplacement(side.bench, player, candidate.pickRoll);
      if (!replacement) continue;
      const chance = clamp(
        ai.perStoppage *
          candidate.need *
          getSubstitutionGain(player, replacement) *
          windowFactor *
          boost,
        0,
        ai.maxChance,
      );
      if (candidate[draw] >= chance) continue;
      current = swapPlayers(current, {
        side: context.side,
        offUserPlayerId: player.userPlayerId,
        onUserPlayerId: replacement.userPlayerId,
        frameId: context.frameId,
        halfTime: context.halfTime,
        by: side.assistant ? "assistant" : "ai",
      });
      replaced.add(candidate.id);
    }
  };
  look(1, "firstLook");
  // HM6: the stoppage is used anyway, so more changes cost no window.
  if (replaced.size) look(ai.companionBoost, "secondLook");
  return current;
}
