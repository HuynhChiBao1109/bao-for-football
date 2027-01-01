/**
 * logic.md 7.10 HH: a shout from the touchline. For a while the whole team
 * plays a little differently, then it is over by itself.
 *
 * A shout is a set of match-flow deltas (7.5): while it lasts the players'
 * tactics are read with the deltas on top, and the frame is written with the
 * tactics the coach set (match-coach-orders.util.ts). Nothing here decides
 * anything for a player: the AI weighs its options with slightly other numbers.
 */
import { applyMatchAttackingFlow, applyMatchDefensiveFlow, type MatchFlow } from "./match-flow.util";
import { getActiveInstructions, type PlayerInstructions } from "../team/player-instructions";
import type { CoachPlayStyle } from "../team/team-tactics";
import {
  applyInstructionTendencies,
  getCarriedInstructionFields,
} from "./match-player-instruction.util";
import { getStaminaFloor } from "./match-substitution.util";
import type { MatchRenderPlayer } from "./match-types";

/** HH1: "Dồn lên", "Giữ bóng", "Áp sát ngay". */
export const MATCH_SHOUTS = ["push_up", "keep_ball", "press_now"] as const;
export type MatchShoutKind = (typeof MATCH_SHOUTS)[number];

export type MatchShout = {
  kind: MatchShoutKind;
  /** The first frame it works in, and the first one it no longer does. */
  fromFrame: number;
  untilFrame: number;
};

type ShoutDeltas = Omit<MatchFlow, "phase" | "urgency"> & {
  /** Added to the height of the back line, on top of what `pressingDelta` adds (× 0.42). */
  lineDelta: number;
};

export const SHOUT_BALANCE = Object.freeze({
  /** HH2: frames it lasts (a match is ~375 frames: about 10 match minutes). */
  durationFrames: 40,
  /** HH3: frames from one shout to the next of the same side, whichever it is. */
  cooldownFrames: 80,
  /**
   * HH4: what each one adds to the team's tactics; `movementTempo` multiplies
   * the running speed in play, `fatigueLoad` the stamina spent.
   */
  deltas: Object.freeze({
    // More men and more risk further up; they leave room behind and tire.
    push_up: Object.freeze({
      riskDelta: 0.1,
      tempoDelta: 0.14,
      directnessDelta: 0.12,
      shootingPriorityDelta: 0.16,
      pressingDelta: 0.3,
      lineDelta: 0.3,
      compactnessDelta: -0.08,
      boxPresenceDelta: 0.4,
      movementTempo: 1.05,
      fatigueLoad: 1.35,
    }),
    // Safe and patient; few chances come of it.
    keep_ball: Object.freeze({
      riskDelta: -0.3,
      tempoDelta: -0.22,
      directnessDelta: -0.3,
      shootingPriorityDelta: -0.25,
      pressingDelta: 0,
      lineDelta: 0,
      compactnessDelta: 0.15,
      boxPresenceDelta: -0.25,
      movementTempo: 1,
      fatigueLoad: 0.95,
    }),
    // Everybody hunts the ball; it costs legs and the line stands high.
    press_now: Object.freeze({
      riskDelta: 0.08,
      tempoDelta: 0.04,
      directnessDelta: 0,
      shootingPriorityDelta: 0,
      pressingDelta: 0.55,
      lineDelta: 0.1,
      compactnessDelta: 0.1,
      boxPresenceDelta: 0,
      movementTempo: 1.1,
      fatigueLoad: 1.6,
    }),
  }) satisfies Readonly<Record<MatchShoutKind, Readonly<ShoutDeltas>>>,
  /** HH4: what everybody is told to do meanwhile, in the words of the individual instructions (7.8). */
  orders: Object.freeze({
    push_up: { forwardRuns: "get_forward", shooting: "more" },
    keep_ball: { shooting: "less", dribbling: "less", passing: "safe" },
    press_now: { pressing: "press_more", marking: "tight" },
  }) satisfies Readonly<Record<MatchShoutKind, PlayerInstructions>>,
  /** HH4: options are weighed as in this play style (7.7) meanwhile; the coach's style comes back after it. */
  playStyles: Object.freeze({
    keep_ball: "possession_game",
  }) as Readonly<Partial<Record<MatchShoutKind, CoachPlayStyle>>>,
});

export function isMatchShoutKind(value: unknown): value is MatchShoutKind {
  return (MATCH_SHOUTS as readonly unknown[]).includes(value);
}

export function startShout(kind: MatchShoutKind, frameId: number): MatchShout {
  return { kind, fromFrame: frameId, untilFrame: frameId + SHOUT_BALANCE.durationFrames };
}

/** HH2: the shout working in this frame, or null. */
export function getActiveShout(
  shout: MatchShout | null | undefined,
  frameId: number,
): MatchShout | null {
  return shout && frameId >= shout.fromFrame && frameId < shout.untilFrame ? shout : null;
}

/** HH4: the lineup as it plays this frame: the coach's tactics and orders with the shout on top. */
export function withShout(lineup: MatchRenderPlayer[], kind: MatchShoutKind): MatchRenderPlayer[] {
  const { lineDelta, ...deltas } = SHOUT_BALANCE.deltas[kind];
  const flow: MatchFlow = { phase: "balanced", urgency: 0, ...deltas };
  const order = SHOUT_BALANCE.orders[kind];
  const style = SHOUT_BALANCE.playStyles[kind];
  return lineup.map((player) => {
    // His own instructions come first: the shout only fills the groups the coach left open for him.
    const active = getActiveInstructions({ ...order, ...player.instructions }, player.role);
    const profile = player.aiProfileBase ?? player.aiProfile;
    return {
      ...player,
      ...(active && profile
        ? {
            instructions: active,
            aiProfileBase: profile,
            aiProfile: applyInstructionTendencies(profile, active),
          }
        : {}),
      ...(player.teamTactics
        ? {
            teamTactics: {
              ...applyMatchAttackingFlow(player.teamTactics, flow),
              ...(style ? { playStyle: style } : {}),
            },
          }
        : {}),
      ...(player.defensiveTactics
        ? {
            defensiveTactics: applyMatchDefensiveFlow(
              {
                ...player.defensiveTactics,
                defensiveLine: Math.min(1, player.defensiveTactics.defensiveLine + lineDelta),
              },
              flow,
            ),
          }
        : {}),
      ...(deltas.movementTempo !== 1 ? { shoutTempo: deltas.movementTempo } : {}),
    };
  });
}

/**
 * HH5: the frame is written without the shout: the tactics, the orders and the
 * AI profile of the lineup it started from, and the stamina the shout cost (or
 * saved) on top of what the frame spent. A player gaining stamina (half-time)
 * is left alone.
 */
export function settleShout(
  players: MatchRenderPlayer[],
  base: readonly MatchRenderPlayer[],
  kind: MatchShoutKind,
): MatchRenderPlayer[] {
  const before = new Map(base.map((player) => [player.userPlayerId, player]));
  const load = SHOUT_BALANCE.deltas[kind].fatigueLoad - 1;
  return players.map((player) => {
    const source = before.get(player.userPlayerId);
    if (!source) return player;
    const spent = Number(source.stamina) - Number(player.stamina);
    const floor = Math.min(getStaminaFloor(Number(player.stats?.stamina ?? 70)), player.stamina);
    // (Absent keys stay absent: a player without orders has none of the three.)
    const {
      instructions: _instructions,
      aiProfileBase: _base,
      markTargetId: _mark,
      shoutTempo: _tempo,
      ...bare
    } = player;
    return {
      ...bare,
      aiProfile: source.aiProfile,
      ...getCarriedInstructionFields(source),
      ...(source.teamTactics ? { teamTactics: source.teamTactics } : {}),
      ...(source.defensiveTactics ? { defensiveTactics: source.defensiveTactics } : {}),
      stamina:
        spent > 0
          ? Number(Math.max(floor, player.stamina - spent * load).toFixed(3))
          : player.stamina,
    };
  });
}
