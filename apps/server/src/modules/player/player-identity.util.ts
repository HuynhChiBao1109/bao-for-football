/**
 * logic.md 6.5: one version of a footballer per matchday squad.
 *
 * Every template player has an identity: the footballer behind the card. Two
 * cards with the same identity (the same name in another season, or a special
 * version such as "Isagi Yoichi Legend") can both be owned, but only one of
 * them may start or sit on the bench; the others wait outside the squad.
 *
 * Keep this file free of imports: the migration and the seed script use the
 * same rule.
 */

/**
 * Words that mark a version of a footballer, not a different footballer. They
 * are dropped from the end of the name when the identity is derived.
 */
export const IDENTITY_VARIANT_WORDS: readonly string[] = [
  "legend",
  "legends",
  "icon",
  "icons",
  "hero",
  "heroes",
  "prime",
  "special",
  "redlock",
  "toty",
  "tots",
  "totw",
  "potm",
  "evolution",
  "evo",
];

/**
 * The identity of a footballer from his card name: lower case, accents and
 * punctuation removed, words joined by "-", version words and season tags
 * ("24/25", "2025", "(2024)") dropped from the end.
 */
export function deriveIdentityKey(name: string | null | undefined): string {
  const words = String(name ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/gi, "d")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  const isVersionWord = (word: string) =>
    // Season tags only ("24", "2025"); other numbers can be part of a name.
    IDENTITY_VARIANT_WORDS.includes(word) || /^(\d{2}|\d{4})$/.test(word);
  while (words.length > 1 && isVersionWord(words[words.length - 1])) words.pop();
  return words.join("-");
}

/** The stored identity when an admin or the seed set one, else the derived one. */
export function resolveIdentityKey(player: {
  identityKey?: string | null;
  name?: string | null;
}): string {
  const stored = String(player.identityKey ?? "").trim().toLowerCase();
  return stored || deriveIdentityKey(player.name);
}

export type SquadCandidate = {
  id: number;
  identityKey: string;
  /** Higher keeps the bench place when two versions are left out of the XI. */
  rating: number;
};

export type SquadPartition = {
  starters: number[];
  bench: number[];
  /** Left out because another version of the same footballer is in the squad. */
  waiting: Array<{ id: number; blockedBy: number }>;
};

/**
 * Starting XI first (in the given order; a second version among the starters
 * also goes to the waiting list), then one bench place per remaining identity
 * for the best-rated version. Everybody else waits outside the squad.
 */
export function partitionSquadByIdentity(
  candidates: SquadCandidate[],
  starterIds: number[],
): SquadPartition {
  const byId = new Map(candidates.map((candidate) => [candidate.id, candidate]));
  const holder = new Map<string, number>();
  const starters: number[] = [];
  const waiting: SquadPartition["waiting"] = [];

  starterIds.forEach((id) => {
    const candidate = byId.get(id);
    if (!candidate) return;
    const taken = holder.get(candidate.identityKey);
    if (taken != null) {
      waiting.push({ id, blockedBy: taken });
      return;
    }
    holder.set(candidate.identityKey, id);
    starters.push(id);
  });

  const starterSet = new Set(starters);
  const rest = candidates
    .filter((candidate) => !starterSet.has(candidate.id) && !waiting.some((item) => item.id === candidate.id))
    .sort((left, right) => right.rating - left.rating || left.id - right.id);
  const bench: number[] = [];
  rest.forEach((candidate) => {
    const taken = holder.get(candidate.identityKey);
    if (taken != null) {
      waiting.push({ id: candidate.id, blockedBy: taken });
      return;
    }
    holder.set(candidate.identityKey, candidate.id);
    bench.push(candidate.id);
  });

  return { starters, bench, waiting };
}

/** Pairs of lineup entries that are versions of the same footballer. */
export function findDuplicateIdentities<T extends { identityKey: string }>(
  items: T[],
): Array<[T, T]> {
  const seen = new Map<string, T>();
  const duplicates: Array<[T, T]> = [];
  items.forEach((item) => {
    const first = seen.get(item.identityKey);
    if (first) duplicates.push([first, item]);
    else seen.set(item.identityKey, item);
  });
  return duplicates;
}
