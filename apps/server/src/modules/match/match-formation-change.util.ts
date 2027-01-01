/**
 * logic.md 7.10 DS: another formation during the match.
 *
 * The coach names one of the six formations. Every player gets the slot he
 * suits (not the next one in the list), at once in name, and his place on the
 * pitch moves there over a few frames: nobody is put anywhere, he runs there
 * like he runs anywhere else.
 */
import { ETeamFormation } from "src/modules/team/enums/team-formation.enum";
import type { PlayerInstructions } from "src/modules/team/player-instructions";
import { FORMATION_LAYOUTS } from "./match-lineup.util";
import { applyPlayerInstructionsOrder } from "./match-player-instruction.util";
import { resolveActivePlayerStyle } from "./match-player-style.util";
import { toMatchRole, type MatchRole } from "./match-roles.util";
import type { FormationSlot, MatchRenderPlayer, Side } from "./match-types";

export const FORMATION_CHANGE_BALANCE = Object.freeze({
  /** DO3: frames the places take to move from the old shape to the new one (~2.5 match minutes). */
  shiftFrames: 10,
  /** DO2: how much distance counts beside the role (per 100 units across / along the pitch). */
  sideCost: 4,
  depthCost: 1,
  /** DO2: the rating that fits the line makes him this much more likely to get the slot (60 → 100). */
  skillCost: 0.9,
  /** DO2: a midfielder who sits or plays behind the striker keeps doing it in a central slot. */
  holdingMidDrop: 4,
  attackingMidPush: 7,
});

/**
 * DO2: what it costs to play a man of this role in a slot of that line: 0 is
 * his own job. Read by rows; slots are only ever CB, FB, CM, W or ST.
 */
const ROLE_COST: Record<
  Exclude<MatchRole, "GK">,
  Record<"CB" | "FB" | "CM" | "W" | "ST", number>
> = {
  CB: { CB: 0, FB: 2, CM: 4, W: 7, ST: 8 },
  FB: { CB: 2.5, FB: 0, CM: 3.5, W: 2.5, ST: 7 },
  DM: { CB: 2.5, FB: 3, CM: 0, W: 4, ST: 6 },
  CM: { CB: 4.5, FB: 4, CM: 0, W: 2.5, ST: 4 },
  AM: { CB: 8, FB: 6, CM: 0.8, W: 1.5, ST: 1.8 },
  W: { CB: 8, FB: 3, CM: 2.5, W: 0, ST: 1.5 },
  ST: { CB: 9, FB: 7, CM: 4, W: 1.5, ST: 0 },
};

type Slot = Pick<FormationSlot, "role" | "label" | "x" | "y">;

const spot = (role: string, label: string, x: number, y: number): Slot => ({ role, label, x, y });
const ONE_UP = [spot("ST", "ST", 50, 24)];

/** DO5: the same formation with ten men: who is missing beside the keeper and the back line. */
const TEN_MEN_FRONT: Record<number, Slot[]> = {
  // 4-4-1
  [ETeamFormation.F442]: [
    spot("LM", "LM", 18, 56),
    spot("LCM", "CM", 40, 58),
    spot("RCM", "CM", 60, 58),
    spot("RM", "RM", 82, 56),
    ...ONE_UP,
  ],
  // 4-3-2
  [ETeamFormation.F433]: [
    spot("LCM", "CM", 31, 57),
    spot("CM", "CM", 50, 55),
    spot("RCM", "CM", 69, 57),
    spot("LST", "ST", 37, 27),
    spot("RST", "ST", 63, 27),
  ],
  // 3-5-1
  [ETeamFormation.F352]: [
    spot("LM", "LM", 14, 56),
    spot("LCM", "CM", 34, 58),
    spot("CM", "CM", 50, 53),
    spot("RCM", "CM", 66, 58),
    spot("RM", "RM", 86, 56),
    ...ONE_UP,
  ],
  // 3-4-2
  [ETeamFormation.F343]: [
    spot("LM", "LM", 17, 56),
    spot("LCM", "CM", 40, 58),
    spot("RCM", "CM", 60, 58),
    spot("RM", "RM", 83, 56),
    spot("LST", "ST", 38, 25),
    spot("RST", "ST", 62, 25),
  ],
  // 4-4-1, the wide men lower than in a 4-5-1
  [ETeamFormation.F451]: [
    spot("LM", "LM", 16, 53),
    spot("LCM", "CM", 40, 58),
    spot("RCM", "CM", 60, 58),
    spot("RM", "RM", 84, 53),
    ...ONE_UP,
  ],
  // 5-3-1
  [ETeamFormation.F541]: [
    spot("LCM", "CM", 30, 56),
    spot("CM", "CM", 50, 57),
    spot("RCM", "CM", 70, 56),
    ...ONE_UP,
  ],
};

const isBack = (slot: Slot) => ["CB", "FB"].includes(toMatchRole(slot.role));

/** Below ten men: who goes next. The back line and one man up front stay the longest. */
function dropSlot(slots: Slot[]): Slot[] {
  const of = (...roles: MatchRole[]) =>
    slots.filter((slot) => roles.includes(toMatchRole(slot.role)));
  const forwards = of("ST");
  const central = of("CM");
  const wide = of("W");
  const line =
    forwards.length > 1
      ? forwards
      : central.length > 1
        ? central
        : wide.length
          ? wide
          : forwards.length
            ? forwards
            : slots.filter((slot) => toMatchRole(slot.role) !== "GK");
  const dropped = line[line.length - 1];
  const left = slots.filter((slot) => slot !== dropped);
  // The one who is left of a pair plays in the middle.
  const centred = line !== wide && line.length === 2 ? line[0] : null;
  return left.map((slot) => (slot === centred ? { ...slot, x: 50 } : slot));
}

/** DO1 / DO5: the slots of a formation for this many players, seen from the home side. */
export function getFormationSlots(formation: number, playerCount = 11): Slot[] {
  const full = FORMATION_LAYOUTS[formation];
  if (!full) return [];
  if (playerCount >= full.length) return full.map(({ role, label, x, y }) => ({ role, label, x, y }));
  let slots: Slot[] = [
    ...full.filter((slot) => slot.role === "GK" || isBack(slot)),
    ...TEN_MEN_FRONT[formation],
  ].map(({ role, label, x, y }) => ({ role, label, x, y }));
  while (slots.length > playerCount) slots = dropSlot(slots);
  return slots;
}

/** What a player is by trade, kept from the first change so that two changes do not make him a stranger. */
export type NaturalPlace = {
  role: string;
  displayRole: string;
  /** In the match frame (an away player's place is turned round already). */
  x: number;
  y: number;
  /** The player style that works there (logic.md 5.10), put aside while it does not work where he is. */
  playStyle?: string;
  /** Instructions of the coach that do not work at his present slot (7.8 PI7). */
  parked?: PlayerInstructions;
};

export type FormationState = {
  /** The formation played now. */
  formation: number;
  /** DO4: the shape of the kick-off, with the places the coach drew himself. */
  start: { formation: number; slots: Slot[] } | null;
  natural: Record<string, NaturalPlace>;
  /** DO3: places still moving; missing when everybody has his place. */
  shift?: { framesLeft: number; to: Record<string, { x: number; y: number }> };
};

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

function homeOf(player: MatchRenderPlayer) {
  return { x: Number(player.homeX ?? player.x), y: Number(player.homeY ?? player.y) };
}

function toSideY(y: number, side: Side) {
  return side === "home" ? y : 100 - y;
}

function readNatural(player: MatchRenderPlayer): NaturalPlace {
  return {
    role: player.role,
    displayRole: player.displayRole,
    ...homeOf(player),
    ...(player.playStyle ? { playStyle: player.playStyle } : {}),
  };
}

/** DO2: the ratings a line asks for, 0–100. */
function getLineRating(player: MatchRenderPlayer, line: MatchRole) {
  const stats = player.stats;
  if (!stats) return 70;
  const defence = stats.defenseAwareness ?? stats.tackle;
  const attack = stats.attackAwareness ?? stats.finish;
  if (line === "CB") return (stats.tackle + defence + stats.heading) / 3;
  if (line === "FB") return (stats.tackle + defence + stats.speed) / 3;
  if (line === "W") return (stats.dribbling + stats.speed + stats.lowPass) / 3;
  if (line === "ST") return (stats.finish * 2 + attack) / 3;
  return (stats.lowPass + stats.vision + stats.dribbling) / 3;
}

function getSlotCost(player: MatchRenderPlayer, natural: NaturalPlace, slot: Slot) {
  const balance = FORMATION_CHANGE_BALANCE;
  const line = toMatchRole(slot.role) as "CB" | "FB" | "CM" | "W" | "ST";
  const trade = toMatchRole(natural.role);
  const role = trade === "GK" ? 20 : ROLE_COST[trade][line];
  return (
    role +
    (Math.abs(natural.x - slot.x) / 100) * balance.sideCost +
    (Math.abs(natural.y - slot.y) / 100) * balance.depthCost -
    ((getLineRating(player, line) - 60) / 40) * balance.skillCost
  );
}

/** The cheapest way to hand `costs.length` players one slot each (at most 10, so every subset is tried). */
function assignCheapest(costs: number[][]): number[] {
  const count = costs.length;
  const full = 1 << count;
  const best = new Array<number>(full).fill(Number.POSITIVE_INFINITY);
  const taken = new Array<number>(full).fill(-1);
  best[0] = 0;
  for (let mask = 0; mask < full; mask += 1) {
    if (!Number.isFinite(best[mask])) continue;
    let player = 0;
    for (let bits = mask; bits; bits &= bits - 1) player += 1;
    if (player >= count) continue;
    for (let slot = 0; slot < count; slot += 1) {
      const next = mask | (1 << slot);
      if (next === mask) continue;
      const value = best[mask] + costs[player][slot];
      if (value < best[next]) {
        best[next] = value;
        taken[next] = slot;
      }
    }
  }
  const result = new Array<number>(count).fill(0);
  for (let player = count - 1, mask = full - 1; player >= 0; player -= 1) {
    result[player] = taken[mask];
    mask ^= 1 << taken[mask];
  }
  return result;
}

/** DO2: his slot with his own way of playing it: a CDM in a central slot is still a CDM. */
function placeIn(slot: Slot, natural: NaturalPlace, side: Side): Slot {
  const balance = FORMATION_CHANGE_BALANCE;
  const line = toMatchRole(slot.role);
  const trade = toMatchRole(natural.role);
  const up = side === "home" ? -1 : 1;
  if (line === "CM" && ["DM", "AM"].includes(trade) && ["CM", "LCM", "RCM"].includes(slot.role)) {
    const shift = trade === "DM" ? -balance.holdingMidDrop : balance.attackingMidPush;
    return { ...slot, role: natural.role, label: natural.displayRole, y: slot.y + up * shift };
  }
  if (line === "ST" && natural.role === "SS") {
    return { ...slot, role: natural.role, label: natural.displayRole };
  }
  return slot;
}

type FormationLineups = { homeLineup: MatchRenderPlayer[]; awayLineup: MatchRenderPlayer[] };

/**
 * DS1–DO6: the side in its new formation. Pure: the same lineups, state and
 * order always give the same result. A player sent off is not placed.
 */
export function changeFormation<T extends FormationLineups>(
  lineups: T,
  side: Side,
  state: FormationState | null | undefined,
  order: { formation: number; startFormation?: number | null },
): { lineups: T; state: FormationState } | null {
  const key = side === "home" ? "homeLineup" : "awayLineup";
  const own = lineups[key];
  const onPitch = own.filter((player) => player.card !== "red");
  const start =
    state?.start ??
    (order.startFormation && onPitch.length === 11
      ? {
          formation: order.startFormation,
          slots: onPitch.map((player) => ({
            role: player.role,
            label: player.displayRole,
            ...homeOf(player),
          })),
        }
      : null);
  const natural: Record<string, NaturalPlace> = {};
  onPitch.forEach((player) => {
    const id = String(player.userPlayerId);
    natural[id] = state?.natural[id] ?? readNatural(player);
  });

  // DO4: back to the formation of the kick-off means the coach's own drawing of it.
  const returns = start?.formation === order.formation && onPitch.length === start.slots.length;
  const slots: Slot[] = returns
    ? start.slots
    : getFormationSlots(order.formation, onPitch.length).map((slot) => ({
        ...slot,
        y: toSideY(slot.y, side),
      }));
  if (slots.length !== onPitch.length) return null;

  const keeper = onPitch.find((player) => toMatchRole(player.role) === "GK") ?? onPitch[0];
  const keeperSlot = slots.find((slot) => toMatchRole(slot.role) === "GK") ?? slots[0];
  const outfield = onPitch.filter((player) => player !== keeper);
  const outfieldSlots = slots.filter((slot) => slot !== keeperSlot);
  const picked = assignCheapest(
    outfield.map((player) =>
      outfieldSlots.map((slot) => getSlotCost(player, natural[String(player.userPlayerId)], slot)),
    ),
  );
  const slotOf = new Map<MatchRenderPlayer, Slot>([[keeper, keeperSlot]]);
  outfield.forEach((player, index) => {
    const slot = outfieldSlots[picked[index]];
    slotOf.set(
      player,
      returns ? slot : placeIn(slot, natural[String(player.userPlayerId)], side),
    );
  });

  const to: Record<string, { x: number; y: number }> = {};
  let next: T = {
    ...lineups,
    [key]: own.map((player) => {
      const slot = slotOf.get(player);
      if (!slot) return player;
      to[String(player.userPlayerId)] = { x: clamp(slot.x, 4, 96), y: clamp(slot.y, 4, 96) };
      const { playStyle: _style, playStyleStrength: _strength, ...bare } = player;
      // DO6 (5.10 ST3): the slot decides whether his style works there.
      const stored = natural[String(player.userPlayerId)].playStyle;
      const active =
        stored && player.stats
          ? resolveActivePlayerStyle({ playStyle: stored, position: slot.role, stats: player.stats })
          : null;
      return {
        ...bare,
        role: slot.role,
        displayRole: slot.label,
        ...(active ? { playStyle: active.style, playStyleStrength: active.strength } : {}),
      };
    }),
  };

  // DO6 (7.8 PI7): instructions that do not work at the new slot rest until he is back where they do.
  onPitch.forEach((player) => {
    const id = String(player.userPlayerId);
    const place = natural[id];
    const orders = { ...place.parked, ...player.instructions };
    if (!Object.keys(orders).length) return;
    next = {
      ...next,
      ...applyPlayerInstructionsOrder(next, side, {
        userPlayerId: player.userPlayerId,
        instructions: orders,
      }),
    };
    const working = next[key].find((mate) => mate.userPlayerId === player.userPlayerId)?.instructions;
    const parked = Object.fromEntries(
      Object.entries(orders).filter(([group]) => !working || !(group in working)),
    ) as PlayerInstructions;
    const { parked: _parked, ...rest } = place;
    natural[id] = Object.keys(parked).length ? { ...rest, parked } : rest;
  });

  return {
    lineups: next,
    state: {
      formation: order.formation,
      start,
      natural,
      shift: { framesLeft: FORMATION_CHANGE_BALANCE.shiftFrames, to },
    },
  };
}

/**
 * DO3: one frame of the move: every place goes the same share of what is left.
 * A red card on the side finishes it at once, so that the gap is filled in the
 * new shape (plan.md 1.1); places are only where players head for.
 */
export function stepFormationShift(
  lineup: MatchRenderPlayer[],
  state: FormationState,
): { lineup: MatchRenderPlayer[]; state: FormationState } {
  const shift = state.shift;
  if (!shift) return { lineup, state };
  const finishes = shift.framesLeft <= 1 || lineup.some((player) => player.card === "red");
  const share = finishes ? 1 : 1 / shift.framesLeft;
  const moved = lineup.map((player) => {
    const target = shift.to[String(player.userPlayerId)];
    if (!target) return player;
    const from = homeOf(player);
    return finishes
      ? { ...player, homeX: target.x, homeY: target.y }
      : {
          ...player,
          homeX: Number((from.x + (target.x - from.x) * share).toFixed(3)),
          homeY: Number((from.y + (target.y - from.y) * share).toFixed(3)),
        };
  });
  const { shift: _done, ...settled } = state;
  return {
    lineup: moved,
    state: finishes
      ? settled
      : { ...settled, shift: { framesLeft: shift.framesLeft - 1, to: shift.to } },
  };
}

/** DO7: a substitute goes on with the move of the man he replaced (7.9 KH1). */
export function handOverShift(
  state: FormationState,
  swaps: ReadonlyArray<{ offId: number; onId: number }>,
): FormationState {
  if (!state.shift) return state;
  const to = { ...state.shift.to };
  swaps.forEach(({ offId, onId }) => {
    const target = to[String(offId)];
    if (!target) return;
    delete to[String(offId)];
    to[String(onId)] = target;
  });
  return { ...state, shift: { ...state.shift, to } };
}
