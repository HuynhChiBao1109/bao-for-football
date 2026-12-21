/**
 * logic.md 1.9 OB6: the name the user gives his FC when he picks a starter club.
 * 3–30 characters after trimming; letters (Vietnamese included), digits,
 * spaces and . ' - & only, with at least one letter.
 */
export const TEAM_NAME_MIN_LENGTH = 3;
export const TEAM_NAME_MAX_LENGTH = 30;
export const TEAM_NAME_RULE_MESSAGE =
  "Tên đội cần 3–30 ký tự, gồm chữ, số, khoảng trắng hoặc . ' - &.";

const TEAM_NAME_PATTERN = /^[\p{L}\p{M}\p{N} .'&-]+$/u;
const HAS_LETTER = /\p{L}/u;

/** The cleaned name (NFC, single spaces, trimmed), or null when it breaks the rule. */
export function normalizeTeamName(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const name = value.normalize("NFC").replace(/\s+/g, " ").trim();
  const length = Array.from(name).length;
  if (length < TEAM_NAME_MIN_LENGTH || length > TEAM_NAME_MAX_LENGTH) return null;
  if (!TEAM_NAME_PATTERN.test(name) || !HAS_LETTER.test(name)) return null;
  return name;
}

/**
 * logic.md 1.9 OB7: the manager's (player's) name, the story's {hlv}.
 * 2–24 characters after trimming; letters (Vietnamese included), spaces and
 * . ' - only, with at least one letter. No digits: it is a person's name.
 */
export const MANAGER_NAME_MIN_LENGTH = 2;
export const MANAGER_NAME_MAX_LENGTH = 24;
export const MANAGER_NAME_RULE_MESSAGE =
  "Tên HLV cần 2–24 ký tự, gồm chữ, khoảng trắng hoặc . ' -.";

const MANAGER_NAME_PATTERN = /^[\p{L}\p{M} .'-]+$/u;

export function normalizeManagerName(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const name = value.normalize("NFC").replace(/\s+/g, " ").trim();
  const length = Array.from(name).length;
  if (length < MANAGER_NAME_MIN_LENGTH || length > MANAGER_NAME_MAX_LENGTH) return null;
  if (!MANAGER_NAME_PATTERN.test(name) || !HAS_LETTER.test(name)) return null;
  return name;
}

/**
 * The name to store: the user's name when he sent one, else the club's name
 * (clients that send no name keep working). A name that breaks the rule is
 * refused, not silently replaced.
 */
export function resolveTeamName(
  requested: unknown,
  clubName: string,
): { ok: true; name: string } | { ok: false; message: string } {
  if (requested === undefined || requested === null) return { ok: true, name: clubName };
  if (typeof requested === "string" && !requested.trim()) return { ok: true, name: clubName };
  const name = normalizeTeamName(requested);
  return name ? { ok: true, name } : { ok: false, message: TEAM_NAME_RULE_MESSAGE };
}
