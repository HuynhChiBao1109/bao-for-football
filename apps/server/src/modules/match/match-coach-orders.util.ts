/**
 * logic.md 7.10: what the two coaches have asked for during the match that
 * lasts longer than one frame: a shout (match-shout.util.ts) and a change of
 * formation (match-formation-change.util.ts).
 *
 * It travels like the substitution state (7.9 TH1): with the lineups when a
 * command changes it, and from frame to frame in the snapshot. A match in
 * which nobody shouts or changes the formation never has the field and is
 * played exactly as before.
 */
import { getNextFrameId } from "./match-history.util";
import {
  changeFormation,
  handOverShift,
  stepFormationShift,
  type FormationState,
} from "./match-formation-change.util";
import {
  getActiveShout,
  settleShout,
  startShout,
  withShout,
  type MatchShout,
  type MatchShoutKind,
} from "./match-shout.util";
import type { MatchTickInput } from "./match-tick-context";
import type { MatchRenderPlayer, MatchSnapshot, MatchSubstitutions, Side } from "./match-types";

export type SideCoachOrders = {
  shout?: MatchShout;
  formation?: FormationState;
};

export type MatchCoachOrders = Partial<Record<Side, SideCoachOrders>>;

const SIDES: readonly Side[] = ["home", "away"];

type OrderLineups = {
  homeLineup: MatchRenderPlayer[];
  awayLineup: MatchRenderPlayer[];
  coachOrders?: MatchCoachOrders | null;
};

/** The side's state with `change` on top; a side and a match without any have no key. */
function withSide(
  orders: MatchCoachOrders | null | undefined,
  side: Side,
  next: SideCoachOrders,
): MatchCoachOrders | null {
  const { [side]: _previous, ...others } = orders ?? {};
  const result: MatchCoachOrders = {
    ...others,
    ...(next.shout || next.formation ? { [side]: next } : {}),
  };
  return Object.keys(result).length ? result : null;
}

/** The `shout` command: it works from `frameId` on and replaces one that is still on. */
export function applyShoutOrder<T extends OrderLineups>(
  lineups: T,
  side: Side,
  kind: MatchShoutKind,
  frameId: number,
): T {
  return {
    ...lineups,
    coachOrders: withSide(lineups.coachOrders, side, {
      ...lineups.coachOrders?.[side],
      shout: startShout(kind, frameId),
    }),
  };
}

/** The `formation` command; null: it cannot be played with the men on the pitch. */
export function applyFormationOrder<T extends OrderLineups>(
  lineups: T,
  side: Side,
  order: { formation: number; startFormation?: number | null },
): T | null {
  const current = lineups.coachOrders?.[side];
  const changed = changeFormation(lineups, side, current?.formation, order);
  if (!changed) return null;
  return {
    ...changed.lineups,
    coachOrders: withSide(lineups.coachOrders, side, { ...current, formation: changed.state }),
  };
}

/** The orders the next frame starts from; null = none. */
export function readCoachOrders(
  input: Pick<MatchTickInput, "coachOrders">,
  latest: MatchSnapshot | null,
): MatchCoachOrders | null {
  return (input.coachOrders === undefined ? latest?.coachOrders : input.coachOrders) ?? null;
}

const lineupKey = (side: Side) => (side === "home" ? "homeLineup" : "awayLineup");
const playersKey = (side: Side) => (side === "home" ? "homePlayers" : "awayPlayers");

/** Before the frame, and before its substitutions: places move a step, a shout that is over is gone. */
export function beginCoachOrders(
  input: MatchTickInput,
  orders: MatchCoachOrders,
  latest: MatchSnapshot | null,
): { input: MatchTickInput; orders: MatchCoachOrders | null } {
  const frameId = getNextFrameId(latest);
  let next: MatchTickInput = input;
  let left: MatchCoachOrders | null = orders;
  for (const side of SIDES) {
    const current = orders[side];
    if (!current) continue;
    const shout = getActiveShout(current.shout, frameId);
    let formation = current.formation;
    if (formation?.shift) {
      const step = stepFormationShift(next[lineupKey(side)], formation);
      next = { ...next, [lineupKey(side)]: step.lineup };
      formation = step.state;
    }
    left = withSide(left, side, {
      ...(shout ? { shout } : {}),
      ...(formation ? { formation } : {}),
    });
  }
  return { input: next, orders: left };
}

/** The lineups as they play this frame: a shout on top of the coach's tactics. */
export function withCoachShouts(
  input: MatchTickInput,
  orders: MatchCoachOrders | null,
): MatchTickInput {
  let next = input;
  for (const side of SIDES) {
    const shout = orders?.[side]?.shout;
    if (shout) next = { ...next, [lineupKey(side)]: withShout(next[lineupKey(side)], shout.kind) };
  }
  return next;
}

/** After the frame: the tactics are the coach's again, and the state goes on in the snapshot. */
export function finishCoachOrders(
  snapshot: MatchSnapshot,
  input: MatchTickInput,
  orders: MatchCoachOrders | null,
  substitutions: MatchSubstitutions | null,
): void {
  let left = orders;
  for (const side of SIDES) {
    const current = orders?.[side];
    if (!current) continue;
    if (current.shout) {
      snapshot[playersKey(side)] = settleShout(
        snapshot[playersKey(side)],
        input[lineupKey(side)],
        current.shout.kind,
      );
    }
    const swaps = (substitutions?.[side].made ?? []).filter(
      (record) => record.frameId === snapshot.frameId,
    );
    if (swaps.length && current.formation?.shift) {
      left = withSide(left, side, {
        ...current,
        formation: handOverShift(current.formation, swaps),
      });
    }
  }
  if (left) snapshot.coachOrders = left;
}
