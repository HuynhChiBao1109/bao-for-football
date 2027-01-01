import { metersBetween, type PitchPoint } from "./match-pitch.util";
import { toMatchRole } from "./match-roles.util";

/**
 * logic.md 25.59 RP1–RP3: standing ready to press while the team still has the
 * ball. Once the ball is lost the man who gets it is free because nobody of
 * the attacking side stood near him, and no reaction makes up for eight
 * metres. So each opponent near the ball gets one man who is holding a spot
 * anyway: he holds it nearer to that opponent. Nobody gets a faster gait for
 * it (issue.md: no more sprinting); only the spot moves.
 */
export const REST_PRESS_BALANCE = Object.freeze({
  /** RP1: opponents this near to the ball may get it next (m). */
  ballReachMeters: 30,
  /** RP1: a man looks after an opponent at most this far from him (m). */
  partnerReachMeters: 22,
  /**
   * RP2: the most a spot moves (m), for a man with every quality below at its
   * best. The one number to turn for more or less pressing after a loss
   * (logic.md 25.59: 11 → 59 %, 17 → 59 %, 21 → 60 % pressed; 53 % without the rules).
   */
  maxShiftMeters: 17,
  /** RP2: he comes no nearer than this, so that he stays open for a pass (m). */
  standoffMeters: 2,
  /** RP3: share of the shift = base + the team's counter-press + reading + work rate. */
  shareBase: 0.4,
  shareCounterPress: 0.3,
  shareAwareness: 0.2,
  shareWork: 0.1,
});

export type RestPressPlayer = { id: number; role: string; position: PitchPoint };

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

/**
 * RP1: who stands ready for whom: one man per opponent and one opponent per
 * man; the opponent nearest to the ball chooses first, and takes his nearest man. `holders` are the players without the ball,
 * keeper and centre backs left out (the rest defence marks on its own, 25.24).
 */
export function assignRestPressPartners(input: {
  ball: PitchPoint;
  holders: RestPressPlayer[];
  opponents: RestPressPlayer[];
}): Map<number, PitchPoint> {
  const balance = REST_PRESS_BALANCE;
  const near = input.opponents.filter(
    (opponent) =>
      toMatchRole(opponent.role) !== "GK" &&
      metersBetween(opponent.position, input.ball) <= balance.ballReachMeters,
  );
  const ballGap = new Map(
    near.map((opponent) => [opponent.id, metersBetween(opponent.position, input.ball)]),
  );
  const pairs = input.holders
    .filter((player) => !["GK", "CB"].includes(toMatchRole(player.role)))
    .flatMap((player) =>
      near.map((opponent) => ({
        player,
        opponent,
        gap: metersBetween(player.position, opponent.position),
      })),
    )
    .filter((pair) => pair.gap <= balance.partnerReachMeters)
    .sort(
      (left, right) =>
        ballGap.get(left.opponent.id)! - ballGap.get(right.opponent.id)! ||
        left.gap - right.gap ||
        left.player.id - right.player.id ||
        left.opponent.id - right.opponent.id,
    );
  const partners = new Map<number, PitchPoint>();
  const taken = new Set<number>();
  for (const { player, opponent } of pairs) {
    if (partners.has(player.id) || taken.has(opponent.id)) continue;
    partners.set(player.id, opponent.position);
    taken.add(opponent.id);
  }
  return partners;
}

/** RP3: how much of the shift he makes (0–1). All inputs 0–1. */
export function getRestPressShare(input: { counterPress: number; awareness: number; work: number }) {
  const balance = REST_PRESS_BALANCE;
  return clamp01(
    balance.shareBase +
      balance.shareCounterPress * clamp01(input.counterPress) +
      balance.shareAwareness * clamp01(input.awareness) +
      balance.shareWork * clamp01(input.work),
  );
}

/** RP2: his spot, moved towards the opponent he looks after. */
export function getRestPressTarget(input: {
  target: PitchPoint;
  opponent: PitchPoint;
  share: number;
}): PitchPoint {
  const balance = REST_PRESS_BALANCE;
  const gap = metersBetween(input.target, input.opponent);
  const shift = Math.min(
    balance.maxShiftMeters * clamp01(input.share),
    Math.max(0, gap - balance.standoffMeters),
  );
  if (shift <= 0) return input.target;
  return {
    x: input.target.x + ((input.opponent.x - input.target.x) * shift) / gap,
    y: input.target.y + ((input.opponent.y - input.target.y) * shift) / gap,
  };
}
