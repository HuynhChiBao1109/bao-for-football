import { MigrationInterface, QueryRunner, TableColumn } from "typeorm";

/**
 * logic.md 22.2 TK8: `user_players.matches` counts the matches an owned player
 * was named in: the starting XI and the bench, whether he came on or not. The
 * youth team is not in the match.
 *
 * The matches already played are counted from what is stored:
 * - `match_exp_awards` has a row per player and run, but the youth team earns
 *   EXP too (6.7 SG7), so a row counts when he played or sat on the stored bench;
 * - matches from before the bench was stored had everybody outside the XI on it;
 * - matches from before the EXP have no rows: only their XI is known.
 */
const COLUMN = new TableColumn({ name: "matches", type: "int", unsigned: true, isNullable: false, default: 0 });

/** logic.md 5.8 X6 + X7: a player who stayed on the bench never got more than 15 × 1.1. */
const MOST_BENCH_EXP = 16;

type StoredIds = string | number[] | null;
type StoredMatch = {
  id: number;
  status: string;
  home: number;
  homeUser: number | null;
  awayUser: number | null;
  homeXi: StoredIds;
  awayXi: StoredIds;
  homeBench: StoredIds;
  awayBench: StoredIds;
};

function readIds(value: StoredIds): number[] {
  const ids = typeof value === "string" ? JSON.parse(value) : value;
  return Array.isArray(ids) ? ids.map(Number) : [];
}

export class AddPlayerMatchCount1788960000000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    // The server's synchronize() may have added it already.
    if (!(await queryRunner.hasColumn("user_players", COLUMN.name))) {
      await queryRunner.addColumn("user_players", COLUMN);
    }

    // `type` 2 is a BOT team: its players collect nothing.
    const matches: StoredMatch[] = await queryRunner.query(
      `SELECT m.id, m.status, m.home_team_id AS home,
         IF(h.type = 2, NULL, h.user_id) AS homeUser, IF(a.type = 2, NULL, a.user_id) AS awayUser,
         JSON_EXTRACT(m.home_lineup, '$[*].userPlayerId') AS homeXi,
         JSON_EXTRACT(m.away_lineup, '$[*].userPlayerId') AS awayXi,
         JSON_EXTRACT(m.home_bench, '$[*].userPlayerId') AS homeBench,
         JSON_EXTRACT(m.away_bench, '$[*].userPlayerId') AS awayBench
       FROM matches m LEFT JOIN teams h ON h.id = m.home_team_id LEFT JOIN teams a ON a.id = m.away_team_id`,
    );
    const awards: Array<{ matchId: number; teamId: number; playerId: number; exp: number }> =
      await queryRunner.query(
        `SELECT match_id AS matchId, team_id AS teamId, user_player_id AS playerId, exp_gained AS exp
         FROM match_exp_awards`,
      );

    const byId = new Map(matches.map((match) => [Number(match.id), match]));
    const counts = new Map<number, number>();
    const count = (id: number) => counts.set(id, (counts.get(id) ?? 0) + 1);
    const awarded = new Set<number>();
    for (const award of awards) {
      awarded.add(Number(award.matchId));
      const match = byId.get(Number(award.matchId));
      const isHome = Number(match?.home) === Number(award.teamId);
      const bench = readIds((isHome ? match?.homeBench : match?.awayBench) ?? null);
      const lineup = readIds((isHome ? match?.homeXi : match?.awayXi) ?? null);
      const id = Number(award.playerId);
      if (!bench.length || award.exp > MOST_BENCH_EXP || bench.includes(id) || lineup.includes(id)) count(id);
    }
    for (const match of matches) {
      if (match.status !== "finished" || awarded.has(Number(match.id))) continue;
      if (match.homeUser != null) new Set([...readIds(match.homeXi), ...readIds(match.homeBench)]).forEach(count);
      if (match.awayUser != null) new Set([...readIds(match.awayXi), ...readIds(match.awayBench)]).forEach(count);
    }
    // Set, not added: matches finished since synchronize() are in the rows above.
    for (const [id, total] of counts) {
      await queryRunner.query("UPDATE user_players SET matches = ? WHERE id = ?", [total, id]);
    }
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    if (await queryRunner.hasColumn("user_players", COLUMN.name)) {
      await queryRunner.dropColumn("user_players", COLUMN.name);
    }
  }
}
