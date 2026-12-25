/**
 * logic.md 6.7: a club's players in three groups: the starting XI
 * (`team_formations`), the bench the coach picked (`teams.bench_player_ids`)
 * and the youth team (everybody else). Pure rules, no database.
 */

/** SG1: players a club can own, all three groups together. */
export const SQUAD_LIMIT = 50;

/** SG2: seats on the bench; the same number a match takes (logic.md 7.9 GD2). */
export const BENCH_LIMIT = 7;

/** The app finds its own text by these words (features/market/marketFormat.ts): change both. */
export const SQUAD_FULL_MESSAGE = `Đội bóng đã đủ ${SQUAD_LIMIT} cầu thủ.`;

export function hasSquadRoom(ownedCount: number): boolean {
  return Number(ownedCount) < SQUAD_LIMIT;
}

/** The stored column as a clean list. null: the coach never picked a bench, the server picks it (GD3). */
export function readStoredBench(value: unknown): number[] | null {
  if (!Array.isArray(value)) return null;
  const ids = value.map(Number).filter((id) => Number.isInteger(id) && id > 0);
  return [...new Set(ids)];
}

export type BenchCandidate = { userPlayerId: number; name: string; identityKey: string };

/**
 * SG3: the bench of a save. `players` are the owned players among the XI and
 * the asked bench. A broken rule refuses the save with its reason.
 */
export function validateBench(
  input: unknown,
  starterIds: readonly number[],
  players: readonly BenchCandidate[],
): { ok: true; bench: number[] } | { ok: false; message: string } {
  const refuse = (message: string) => ({ ok: false as const, message });
  if (!Array.isArray(input)) return refuse("Danh sách dự bị không hợp lệ.");
  const bench = input.map(Number);
  if (bench.some((id) => !Number.isInteger(id) || id <= 0) || new Set(bench).size !== bench.length) {
    return refuse("Danh sách dự bị không hợp lệ.");
  }
  if (bench.length > BENCH_LIMIT) return refuse(`Ghế dự bị chỉ có ${BENCH_LIMIT} chỗ.`);

  const byId = new Map(players.map((player) => [Number(player.userPlayerId), player]));
  const holders = new Map<string, BenchCandidate>();
  starterIds.forEach((id) => {
    const player = byId.get(Number(id));
    if (player) holders.set(player.identityKey, player);
  });
  const starters = new Set(starterIds.map(Number));
  for (const id of bench) {
    const player = byId.get(id);
    if (!player) return refuse("Danh sách dự bị có cầu thủ không thuộc đội của bạn.");
    if (starters.has(id)) return refuse(`${player.name} đang đá chính, không thể ngồi dự bị.`);
    const holder = holders.get(player.identityKey);
    if (holder) {
      return refuse(
        `Chỉ được chọn một phiên bản của cùng một cầu thủ: ${holder.name} và ${player.name}`,
      );
    }
    holders.set(player.identityKey, player);
  }
  return { ok: true, bench };
}

/**
 * SG4: who sits on the bench of a match, from the stored list. Players who
 * left the club, who start, or whose other version is already in the squad
 * are passed over. undefined: no list was saved, the match picks its own bench.
 */
export function resolveSavedBench<T extends { userPlayerId: number; identityKey?: string | null }>(
  stored: unknown,
  players: readonly T[],
  lineup: readonly { userPlayerId: number }[],
): T[] | undefined {
  const ids = readStoredBench(stored);
  if (!ids) return undefined;
  const byId = new Map(players.map((player) => [Number(player.userPlayerId), player]));
  const starters = new Set(lineup.map((player) => Number(player.userPlayerId)));
  const identities = new Set<string>();
  starters.forEach((id) => {
    const key = byId.get(id)?.identityKey;
    if (key) identities.add(key);
  });
  const bench: T[] = [];
  for (const id of ids) {
    const player = byId.get(id);
    if (!player || starters.has(id) || bench.length >= BENCH_LIMIT) continue;
    if (player.identityKey) {
      if (identities.has(player.identityKey)) continue;
      identities.add(player.identityKey);
    }
    bench.push(player);
  }
  return bench;
}
