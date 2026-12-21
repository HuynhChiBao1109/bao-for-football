export const TEAM_MENTALITIES = [
  "park_the_bus",
  "ultra_defensive",
  "defensive",
  "balanced",
  "attacking",
  "ultra_attacking",
  "high_line",
] as const;

export const TEAM_PLAY_STYLES = [
  "long_ball",
  "short_passing",
  "balanced",
  "counter_attack",
] as const;

/**
 * logic.md 7.7 PS1: the coach's play style. Null (never picked) keeps the
 * build-up / chance-creation selects of 7.1, so old teams play as before.
 */
export const COACH_PLAY_STYLES = [
  "possession_game",
  "quick_counter",
  "long_ball_counter",
  "out_wide",
  "long_ball",
  "overload",
] as const;

/**
 * logic.md 7.7 PS10 / PS12: the style a new team starts with. Possession Game:
 * the best record in the style matrix together with Long Ball, the most ball
 * and the safest passing, so a new coach sees a readable game; any other style
 * is one click away on the Tactics page.
 */
export const NEW_TEAM_PLAY_STYLE = "possession_game" as const;

export type TeamMentality = (typeof TEAM_MENTALITIES)[number];
export type TeamPlayStyle = (typeof TEAM_PLAY_STYLES)[number];
export type CoachPlayStyle = (typeof COACH_PLAY_STYLES)[number];

export type TeamTactics = {
  mentality: TeamMentality;
  defensiveWidth: number;
  defensiveDepth: number;
  buildUpPlay: TeamPlayStyle;
  chanceCreation: TeamPlayStyle;
  attackingWidth: number;
  playersInBox: number;
  corners: number;
  freeKicks: number;
  /** logic.md 7.7: null = no style picked (plays as before). */
  playStyle: CoachPlayStyle | null;
};

export type TeamTacticsInput = Partial<Record<keyof TeamTactics, unknown>>;

export const DEFAULT_TEAM_TACTICS: TeamTactics = {
  mentality: "balanced",
  defensiveWidth: 5,
  defensiveDepth: 5,
  buildUpPlay: "balanced",
  chanceCreation: "balanced",
  attackingWidth: 5,
  playersInBox: 5,
  corners: 3,
  freeKicks: 3,
  playStyle: null,
};

/**
 * logic.md 7.7 PS2: a missing field keeps the current style, null / "" /
 * "none" clears it, an unknown value keeps the current style.
 */
export function normalizeCoachPlayStyle(
  value: unknown,
  fallback: unknown = null,
): CoachPlayStyle | null {
  const known = (item: unknown): item is CoachPlayStyle =>
    typeof item === "string" && (COACH_PLAY_STYLES as readonly string[]).includes(item);
  const current = known(fallback) ? fallback : null;
  if (value === undefined) return current;
  if (value === null) return null;
  const text = String(value).trim().toLowerCase();
  if (text === "" || text === "none") return null;
  return known(text) ? text : current;
}

function normalizeOption<T extends string>(
  value: unknown,
  options: readonly T[],
  fallback: T,
): T {
  const normalized = String(value ?? "") as T;
  return options.includes(normalized) ? normalized : fallback;
}

function normalizeLevel(value: unknown, fallback: number, max: number): number {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return fallback;
  return Math.max(1, Math.min(max, Math.round(numeric)));
}

export function normalizeTeamTactics(
  input: TeamTacticsInput | null | undefined,
  fallbackInput: TeamTacticsInput | null | undefined = DEFAULT_TEAM_TACTICS,
): TeamTactics {
  const fallback = {
    ...DEFAULT_TEAM_TACTICS,
    ...(fallbackInput ?? {}),
  };

  return {
    mentality: normalizeOption(
      input?.mentality,
      TEAM_MENTALITIES,
      normalizeOption(fallback.mentality, TEAM_MENTALITIES, DEFAULT_TEAM_TACTICS.mentality),
    ),
    defensiveWidth: normalizeLevel(
      input?.defensiveWidth,
      normalizeLevel(fallback.defensiveWidth, DEFAULT_TEAM_TACTICS.defensiveWidth, 10),
      10,
    ),
    defensiveDepth: normalizeLevel(
      input?.defensiveDepth,
      normalizeLevel(fallback.defensiveDepth, DEFAULT_TEAM_TACTICS.defensiveDepth, 10),
      10,
    ),
    buildUpPlay: normalizeOption(
      input?.buildUpPlay,
      TEAM_PLAY_STYLES,
      normalizeOption(fallback.buildUpPlay, TEAM_PLAY_STYLES, DEFAULT_TEAM_TACTICS.buildUpPlay),
    ),
    chanceCreation: normalizeOption(
      input?.chanceCreation,
      TEAM_PLAY_STYLES,
      normalizeOption(
        fallback.chanceCreation,
        TEAM_PLAY_STYLES,
        DEFAULT_TEAM_TACTICS.chanceCreation,
      ),
    ),
    attackingWidth: normalizeLevel(
      input?.attackingWidth,
      normalizeLevel(fallback.attackingWidth, DEFAULT_TEAM_TACTICS.attackingWidth, 10),
      10,
    ),
    playersInBox: normalizeLevel(
      input?.playersInBox,
      normalizeLevel(fallback.playersInBox, DEFAULT_TEAM_TACTICS.playersInBox, 10),
      10,
    ),
    corners: normalizeLevel(
      input?.corners,
      normalizeLevel(fallback.corners, DEFAULT_TEAM_TACTICS.corners, 5),
      5,
    ),
    freeKicks: normalizeLevel(
      input?.freeKicks,
      normalizeLevel(fallback.freeKicks, DEFAULT_TEAM_TACTICS.freeKicks, 5),
      5,
    ),
    playStyle: normalizeCoachPlayStyle(input?.playStyle, fallback.playStyle),
  };
}

export function getLegacyTacticRatios(tacticsInput: TeamTacticsInput): {
  passRatio: number;
  shotRatio: number;
  pressure: number;
} {
  const tactics = normalizeTeamTactics(tacticsInput);
  const mentalityIndex = TEAM_MENTALITIES.indexOf(tactics.mentality);
  const mentalityAttack = (mentalityIndex - 3) / 3;
  const passByStyle: Record<TeamPlayStyle, number> = {
    long_ball: 34,
    short_passing: 72,
    balanced: 50,
    counter_attack: 38,
  };
  const chanceAttack: Record<TeamPlayStyle, number> = {
    long_ball: 58,
    short_passing: 44,
    balanced: 50,
    counter_attack: 64,
  };

  return {
    passRatio: passByStyle[tactics.buildUpPlay],
    shotRatio: Math.round(
      Math.max(
        0,
        Math.min(
          100,
          chanceAttack[tactics.chanceCreation] + mentalityAttack * 18 + (tactics.playersInBox - 5) * 3,
        ),
      ),
    ),
    pressure: Math.round(
      Math.max(
        0,
        Math.min(
          100,
          18 + tactics.defensiveDepth * 7 + mentalityAttack * 13 +
            (tactics.mentality === "high_line" ? 10 : 0),
        ),
      ),
    ),
  };
}
