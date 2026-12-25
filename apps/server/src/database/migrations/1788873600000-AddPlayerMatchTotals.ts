import { MigrationInterface, QueryRunner, TableColumn } from "typeorm";
import { countLoggedEvents, readLoggedEvents } from "../match-event-log.util";

/**
 * logic.md 22.2: `user_players` keeps the totals of each owned player (goals,
 * assists, passes, passes_completed, dribbles) and the frame-by-frame log
 * `match_events` goes away. The log held the AI's reasoning for every frame,
 * about 9 MB a match, and nothing read it after the final whistle.
 *
 * Before the log is dropped it is counted once more:
 * - the finished matches of the user teams are added to the totals (only the last
 *   run of a stage is there: replaying a stage always deleted the older one);
 * - each finished match gets its list of goals with the assists in
 *   `latest_snapshot.matchStats.goals`, and loses the AI data of its last frame.
 *
 * `down` brings the empty table back; the log itself cannot be rebuilt.
 */
const COLUMNS = ["goals", "assists", "passes", "passes_completed", "dribbles"].map(
  (name) => new TableColumn({ name, type: "int", unsigned: true, isNullable: false, default: 0 }),
);

/** The AI's working data on the last frame (match-client-snapshot.util.ts names the same fields). */
const DEBUG_PLAYER_FIELDS = [
  "instructions", "aiProfileBase", "markTargetId", "aiProfile", "stats", "teamTactics", "defensiveTactics",
  "attackingIntent", "runTiming", "defensiveAssignment", "offside", "tackleState",
];
type StoredPlayer = Record<string, unknown> & { userPlayerId: number; name?: string };
type StoredSnapshot = Record<string, unknown> & {
  homePlayers?: StoredPlayer[];
  awayPlayers?: StoredPlayer[];
  matchStats?: Record<string, unknown> & { goals?: unknown[] };
  substitutions?: Record<"home" | "away", { off?: StoredPlayer[] }>;
};

function trimPlayers(players: StoredPlayer[] | undefined) {
  return players?.map((player) => {
    const copy = { ...player };
    DEBUG_PLAYER_FIELDS.forEach((field) => delete (copy as Record<string, unknown>)[field]);
    return copy;
  });
}

export class AddPlayerMatchTotals1788873600000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    // The server's synchronize() may have added them already.
    for (const column of COLUMNS) {
      if (!(await queryRunner.hasColumn("user_players", column.name))) {
        await queryRunner.addColumn("user_players", column);
      }
    }
    if (!(await queryRunner.hasTable("match_events"))) return;

    // `type` 2 is a BOT team: its players collect nothing (logic.md 5.8 X6).
    const matches: Array<{ id: number; home: number; away: number; homeUser: number | null; awayUser: number | null }> =
      await queryRunner.query(
        `SELECT m.id, m.home_team_id AS home, m.away_team_id AS away,
           IF(h.type = 2, NULL, h.user_id) AS homeUser, IF(a.type = 2, NULL, a.user_id) AS awayUser
         FROM matches m LEFT JOIN teams h ON h.id = m.home_team_id LEFT JOIN teams a ON a.id = m.away_team_id
         WHERE m.status = 'finished'`,
      );
    for (const match of matches) {
      const { players, goals } = countLoggedEvents(await readLoggedEvents(queryRunner, match.id));
      const owners = [match.homeUser, match.awayUser].filter((id) => id != null);
      for (const [id, done] of owners.length ? players : []) {
        await queryRunner.query(
          `UPDATE user_players SET goals = goals + ?, assists = assists + ?, passes = passes + ?,
             passes_completed = passes_completed + ?, dribbles = dribbles + ? WHERE id = ? AND user_id IN (?)`,
          [done.goals, done.assists, done.passes, done.passesCompleted, done.dribbles, id, owners],
        );
      }

      const [row] = await queryRunner.query("SELECT latest_snapshot AS snapshot FROM matches WHERE id = ?", [match.id]);
      const snapshot = (typeof row?.snapshot === "string" ? JSON.parse(row.snapshot) : row?.snapshot) as StoredSnapshot | null;
      if (!snapshot) continue;
      const names = new Map(
        [
          ...(snapshot.homePlayers ?? []),
          ...(snapshot.awayPlayers ?? []),
          ...(snapshot.substitutions?.home?.off ?? []),
          ...(snapshot.substitutions?.away?.off ?? []),
        ].map((player) => [Number(player.userPlayerId), String(player.name ?? "")]),
      );
      const { tactical: _tactical, ...kept } = snapshot;
      await queryRunner.query("UPDATE matches SET latest_snapshot = ? WHERE id = ?", [
        JSON.stringify({
          ...kept,
          homePlayers: trimPlayers(snapshot.homePlayers),
          awayPlayers: trimPlayers(snapshot.awayPlayers),
          ...(snapshot.matchStats
            ? {
                matchStats: {
                  ...snapshot.matchStats,
                  goals:
                    snapshot.matchStats.goals ??
                    goals.map((goal) => ({
                      side: goal.teamId === match.home ? "home" : "away",
                      minute: String(Math.max(1, goal.minute)),
                      playerId: goal.playerId,
                      name: names.get(goal.playerId) || "Player",
                      assistId: goal.assistId,
                      assistName: goal.assistId == null ? null : names.get(goal.assistId) || "Player",
                    })),
                },
              }
            : {}),
        }),
        match.id,
      ]);
    }
    await queryRunner.dropTable("match_events");
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    if (!(await queryRunner.hasTable("match_events"))) {
      await queryRunner.query(
        `CREATE TABLE match_events (
          created_at timestamp(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
          updated_at timestamp(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
          id int unsigned NOT NULL AUTO_INCREMENT,
          match_id int unsigned NOT NULL,
          event enum('1','2','3','4','5','6','7','8','35','36','37','38','39','40','41','42','43','44','45','46','47','48','49','50','51','52','53') NOT NULL,
          minute int unsigned NOT NULL,
          team_id int unsigned NULL,
          actor_player_id int unsigned NULL,
          secondary_player_id int unsigned NULL,
          payload json NULL,
          PRIMARY KEY (id),
          INDEX IDX_match_events_match_minute_id (match_id, minute, id),
          CONSTRAINT FK_match_events_match FOREIGN KEY (match_id) REFERENCES matches (id) ON DELETE CASCADE
        ) ENGINE=InnoDB`,
      );
    }
    for (const column of COLUMNS) {
      if (await queryRunner.hasColumn("user_players", column.name)) {
        await queryRunner.dropColumn("user_players", column.name);
      }
    }
  }
}
