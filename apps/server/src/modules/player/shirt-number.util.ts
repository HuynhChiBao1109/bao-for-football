/**
 * logic.md 6.6 SN1–SN8: shirt numbers 1–99, unique inside a team.
 *
 * Pure: the preferred numbers per position, the next free number, filling in
 * players who have none, the swap when a manager picks a taken number, and
 * the numbers of one match. No database, no engine.
 */

export const SHIRT_NUMBER_MIN = 1;
export const SHIRT_NUMBER_MAX = 99;
/** SN3: 1–11 are kept for the classic positions; everyone else starts here. */
export const FIRST_SQUAD_NUMBER = 12;

export const SHIRT_NUMBER_RULE_MESSAGE = "Số áo phải là số nguyên từ 1 đến 99.";
export const SHIRT_NUMBER_NOT_OWNED_MESSAGE = "Không tìm thấy cầu thủ này trong đội của bạn.";

/** SN2: numbers a position takes first, in this order. */
const PREFERRED_NUMBERS: Readonly<Record<string, readonly number[]>> = {
  GK: [1],
  RB: [2, 3],
  LB: [3, 2],
  FB: [2, 3],
  CB: [4, 5],
  CDM: [6],
  RW: [7, 11],
  LW: [11, 7],
  CM: [8],
  ST: [9],
  CAM: [10],
};

/** Stored codes (old role codes, lineup slot roles) → the position of SN2. */
const NUMBER_POSITIONS: Readonly<Record<string, string>> = {
  GK: "GK",
  RB: "RB",
  RWB: "RB",
  LB: "LB",
  LWB: "LB",
  FB: "FB",
  WB: "FB",
  CB: "CB",
  LCB: "CB",
  RCB: "CB",
  SW: "CB",
  CDM: "CDM",
  DM: "CDM",
  LDM: "CDM",
  RDM: "CDM",
  CM: "CM",
  LCM: "CM",
  RCM: "CM",
  // SN8: a stored AM is the same position as CAM.
  CAM: "CAM",
  AM: "CAM",
  LAM: "CAM",
  RAM: "CAM",
  RW: "RW",
  W: "RW",
  LW: "LW",
  ST: "ST",
  CF: "ST",
  LST: "ST",
  RST: "ST",
  FW: "ST",
};

/** An integer 1–99, or null. Accepts 9 and "9", refuses 9.5, "9a", 0 and 100. */
export function normalizeShirtNumber(value: unknown): number | null {
  if (typeof value === "string" && !/^\d{1,2}$/.test(value.trim())) return null;
  if (typeof value !== "number" && typeof value !== "string") return null;
  const number = Number(value);
  return Number.isInteger(number) && number >= SHIRT_NUMBER_MIN && number <= SHIRT_NUMBER_MAX
    ? number
    : null;
}

/** SN2: the numbers a position prefers ([] for SS, LM, RM and unknown positions). */
export function getPreferredShirtNumbers(position: string | null | undefined): readonly number[] {
  const code = NUMBER_POSITIONS[String(position ?? "").trim().toUpperCase()];
  return code ? PREFERRED_NUMBERS[code] : [];
}

/** SN2: the first preferred number of the position that is still free, or null. */
export function pickPreferredShirtNumber(
  position: string | null | undefined,
  taken: ReadonlySet<number>,
): number | null {
  return getPreferredShirtNumbers(position).find((number) => !taken.has(number)) ?? null;
}

/**
 * SN3: the next free number. A starter takes the lowest free number from 1,
 * so the XI wears 1–11; anyone else takes the lowest free number from 12 and
 * only then one of 1–11. null when all 99 are taken.
 */
export function pickNextFreeShirtNumber(taken: ReadonlySet<number>, starter = false): number | null {
  const from = starter ? SHIRT_NUMBER_MIN : FIRST_SQUAD_NUMBER;
  for (let number = from; number <= SHIRT_NUMBER_MAX; number += 1) {
    if (!taken.has(number)) return number;
  }
  for (let number = SHIRT_NUMBER_MIN; number < from; number += 1) {
    if (!taken.has(number)) return number;
  }
  return null;
}

/** SN2 + SN3: the number a player of this position gets when `taken` are in use. */
export function pickShirtNumber(
  position: string | null | undefined,
  taken: ReadonlySet<number>,
  starter = false,
): number | null {
  return pickPreferredShirtNumber(position, taken) ?? pickNextFreeShirtNumber(taken, starter);
}

export type ShirtNumberPlayer = {
  id: number;
  /** Main position of the card. */
  position: string | null;
  /** The stored number, if any. */
  number: number | null;
  /** Place in the saved lineup (0 = first slot); null or missing outside it. */
  lineupOrder?: number | null;
  /** Position of his lineup slot: it knows the side (LB, RW) better than the card. */
  lineupPosition?: string | null;
};

/** A stored squad row (user_players) as the numbering sees it. */
export function toShirtNumberPlayer(row: {
  id: number | string;
  positions?: ReadonlyArray<{ position?: unknown }> | null;
  shirtNumber?: unknown;
}): ShirtNumberPlayer {
  const position = row.positions?.[0]?.position;
  return {
    id: Number(row.id),
    position: position ? String(position) : null,
    number: normalizeShirtNumber(row.shirtNumber),
  };
}

/**
 * SN5: every player's number. A valid stored number stays (when two players
 * share one, the lower id keeps it). The others are numbered by SN2–SN3:
 * first the lineup, in slot order and by slot position (preferred numbers,
 * then what is left of 1–11), then the rest by id and by card position. A
 * player is missing from the result only when all 99 numbers are taken.
 */
export function resolveShirtNumbers(players: readonly ShirtNumberPlayer[]): Map<number, number> {
  const numbers = new Map<number, number>();
  const taken = new Set<number>();
  const byId = [...players].sort((left, right) => left.id - right.id);

  for (const player of byId) {
    const number = normalizeShirtNumber(player.number);
    if (number === null || taken.has(number)) continue;
    numbers.set(player.id, number);
    taken.add(number);
  }

  const inLineup = (player: ShirtNumberPlayer) =>
    player.lineupOrder !== null && player.lineupOrder !== undefined;
  const give = (player: ShirtNumberPlayer, number: number | null) => {
    if (number === null) return;
    numbers.set(player.id, number);
    taken.add(number);
  };
  const waiting = byId.filter((player) => !numbers.has(player.id));
  const starters = waiting
    .filter(inLineup)
    .sort((left, right) => Number(left.lineupOrder) - Number(right.lineupOrder) || left.id - right.id);

  // Every starter first gets the number of his slot, so a second CM never takes the 6 of the CDM behind him.
  for (const player of starters) {
    give(player, pickPreferredShirtNumber(player.lineupPosition ?? player.position, taken));
  }
  for (const player of starters) {
    if (!numbers.has(player.id)) give(player, pickNextFreeShirtNumber(taken, true));
  }
  for (const player of waiting) {
    if (!inLineup(player)) give(player, pickShirtNumber(player.position, taken));
  }
  return numbers;
}

export type ShirtNumberUpdate = { id: number; number: number | null };

/** SN5: what to write so the stored numbers match resolveShirtNumbers. [] when nothing is missing. */
export function assignMissingShirtNumbers(players: readonly ShirtNumberPlayer[]): ShirtNumberUpdate[] {
  const numbers = resolveShirtNumbers(players);
  return [...players]
    .sort((left, right) => left.id - right.id)
    .map((player) => ({ id: player.id, number: numbers.get(player.id) ?? null, stored: player.number ?? null }))
    .filter((item) => item.number !== item.stored)
    .map(({ id, number }) => ({ id, number }));
}

export type ShirtNumberChange =
  | {
      ok: true;
      /** Final numbers to write. Clear these players' numbers first: the pair may trade numbers. */
      updates: ShirtNumberUpdate[];
      /** The player who held the number and now has another one. */
      swappedWithId: number | null;
    }
  | { ok: false; reason: "invalid_number" | "not_owned"; message: string };

/**
 * SN6: a manager gives `userPlayerId` the number `value`. A free number is
 * simply taken. A taken number is traded: its holder gets the requester's old
 * number, or the next free one for his position when the requester had none.
 */
export function planShirtNumberChange(
  players: readonly ShirtNumberPlayer[],
  userPlayerId: number,
  value: unknown,
): ShirtNumberChange {
  const number = normalizeShirtNumber(value);
  if (number === null) {
    return { ok: false, reason: "invalid_number", message: SHIRT_NUMBER_RULE_MESSAGE };
  }
  const player = players.find((item) => item.id === userPlayerId);
  if (!player) {
    return { ok: false, reason: "not_owned", message: SHIRT_NUMBER_NOT_OWNED_MESSAGE };
  }
  if (player.number === number) {
    return { ok: true, updates: [], swappedWithId: null };
  }
  const holder = players.find((item) => item.id !== player.id && item.number === number);
  if (!holder) {
    return { ok: true, updates: [{ id: player.id, number }], swappedWithId: null };
  }
  const own = normalizeShirtNumber(player.number);
  const taken = new Set<number>(
    players.map((item) => normalizeShirtNumber(item.number)).filter((item): item is number => item !== null),
  );
  const holderNumber = own ?? pickShirtNumber(holder.position, taken);
  return {
    ok: true,
    updates: [
      { id: holder.id, number: holderNumber },
      { id: player.id, number },
    ],
    swappedWithId: holder.id,
  };
}

export type MatchLineupPlayer = { id: number | string; position?: string | null };

/**
 * SN7: the numbers of one team in one match, by player id.
 *
 * `squad` is the owner's whole squad with the stored numbers (empty for a
 * generated opponent, who has no stored players). Stored numbers are kept; a
 * lineup player without one is numbered by his slot position among the
 * numbers the squad already uses, so nobody on the pitch shares a number.
 *
 * `bench` (logic.md 7.9 GD8): the match bench. Its players are numbered after
 * the whole lineup, like the rest of a squad, so the lineup's numbers are the
 * same with or without a bench.
 */
export function numberMatchLineup(
  lineup: readonly MatchLineupPlayer[],
  squad: readonly ShirtNumberPlayer[] = [],
  bench: readonly MatchLineupPlayer[] = [],
): Record<string, number> {
  const players = new Map<number, ShirtNumberPlayer>(squad.map((player) => [player.id, { ...player }]));
  lineup.forEach((item, order) => {
    const id = Number(item.id);
    if (!Number.isFinite(id)) return;
    const known = players.get(id);
    players.set(id, {
      id,
      position: known?.position ?? item.position ?? null,
      number: known?.number ?? null,
      lineupOrder: order,
      lineupPosition: item.position ?? known?.position ?? null,
    });
  });
  bench.forEach((item) => {
    const id = Number(item.id);
    // A squad player has his own entry already; so has a substitute who is in the lineup.
    if (!Number.isFinite(id) || players.has(id)) return;
    players.set(id, { id, position: item.position ?? null, number: null });
  });
  const result: Record<string, number> = {};
  for (const [id, number] of resolveShirtNumbers([...players.values()])) {
    result[String(id)] = number;
  }
  return result;
}
