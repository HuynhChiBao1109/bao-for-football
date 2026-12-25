/**
 * logic.md 1.10: the leaderboard of the players' clubs by the overall of
 * their saved starting XI. Pure: the repository brings the rows.
 */

export const LEADERBOARD_SIZE = 10;

export type LeaderboardPlayer = {
  slotId: string;
  position: string;
  x: number | null;
  y: number | null;
  name: string;
  shirtNumber: number | null;
  /** Unrounded overall at his own position (logic.md 5.8 G1). */
  overall: number;
};

export type LeaderboardTeam = {
  teamId: number;
  userId: number;
  teamName: string;
  managerName: string | null;
  imgUrl: string | null;
  formation: string;
  lineup: LeaderboardPlayer[];
};

export type LeaderboardRow = Omit<LeaderboardTeam, "userId"> & {
  rank: number;
  /** Mean overall of the XI, one decimal. */
  overall: number;
  mine: boolean;
};

export type Leaderboard = {
  /** Clubs with a full XI. */
  total: number;
  top: LeaderboardRow[];
  /** The caller's own place, also when it is outside the top; null without a full XI. */
  me: { rank: number; overall: number } | null;
};

/** LB2–LB4: only a full XI is ranked; equal overalls keep the older club first. */
export function buildLeaderboard(teams: readonly LeaderboardTeam[], userId: number): Leaderboard {
  const ranked = teams
    .filter((team) => team.lineup.length === 11)
    .map((team) => ({
      team,
      overall:
        Math.round((team.lineup.reduce((sum, player) => sum + player.overall, 0) / 11) * 10) / 10,
    }))
    .sort((left, right) => right.overall - left.overall || left.team.teamId - right.team.teamId)
    .map(({ team, overall }, index): LeaderboardRow => {
      const { userId: ownerId, ...shown } = team;
      return {
        ...shown,
        lineup: team.lineup.map((player) => ({ ...player, overall: Math.round(player.overall) })),
        rank: index + 1,
        overall,
        mine: Number(ownerId) === Number(userId),
      };
    });
  const mine = ranked.find((row) => row.mine);
  return {
    total: ranked.length,
    top: ranked.slice(0, LEADERBOARD_SIZE),
    me: mine ? { rank: mine.rank, overall: mine.overall } : null,
  };
}
