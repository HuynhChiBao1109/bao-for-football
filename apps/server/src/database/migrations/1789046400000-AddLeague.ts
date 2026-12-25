import {
  MigrationInterface,
  QueryRunner,
  Table,
  TableColumnOptions,
  TableForeignKeyOptions,
} from "typeorm";

/**
 * logic.md 1.11 LG11, LG12: the league. Four new tables, and
 * `matches.campain_id` may be NULL: a league match belongs to no campaign stage.
 *
 * Additive: no existing row changes. The server's dataSource.synchronize() makes
 * the same tables as soon as it starts with the new entities, so every step is
 * skipped when it is already there. Safe to run more than once.
 */

const number = (name: string, type: string, options: Partial<TableColumnOptions> = {}): TableColumnOptions => ({
  name,
  type,
  unsigned: true,
  ...options,
});

const count = (name: string, type: string) => number(name, type, { default: 0 });

const commonColumns: TableColumnOptions[] = [
  { name: "created_at", type: "timestamp", precision: 6, default: "CURRENT_TIMESTAMP(6)" },
  {
    name: "updated_at",
    type: "timestamp",
    precision: 6,
    default: "CURRENT_TIMESTAMP(6)",
    onUpdate: "CURRENT_TIMESTAMP(6)",
  },
  number("id", "int", { isPrimary: true, isGenerated: true, generationStrategy: "increment" }),
];

const reference = (column: string, table: string, onDelete = "CASCADE"): TableForeignKeyOptions => ({
  columnNames: [column],
  referencedTableName: table,
  referencedColumnNames: ["id"],
  onDelete,
});

const TABLES = [
  new Table({
    name: "league_seasons",
    columns: [
      ...commonColumns,
      number("team_id", "int"),
      number("number", "int"),
      number("division", "tinyint"),
      number("seed", "int"),
      { name: "status", type: "varchar", length: "16", default: "'active'" },
      number("current_round", "tinyint", { default: 1 }),
      number("final_rank", "tinyint", { isNullable: true }),
      { name: "outcome", type: "varchar", length: "16", isNullable: true },
    ],
    indices: [{ name: "UQ_league_seasons_team_number", columnNames: ["team_id", "number"], isUnique: true }],
    foreignKeys: [reference("team_id", "teams")],
  }),
  new Table({
    name: "league_clubs",
    columns: [
      ...commonColumns,
      number("season_id", "int"),
      number("team_id", "int"),
      { name: "is_user", type: "tinyint", default: 0 },
      { name: "rating", type: "float", isNullable: true },
      ...["table_rank", "played", "won", "drawn", "lost"].map((name) => count(name, "tinyint")),
      ...["goals_for", "goals_against", "points"].map((name) => count(name, "smallint")),
    ],
    indices: [{ name: "UQ_league_clubs_season_team", columnNames: ["season_id", "team_id"], isUnique: true }],
    foreignKeys: [reference("season_id", "league_seasons"), reference("team_id", "teams")],
  }),
  new Table({
    name: "league_fixtures",
    columns: [
      ...commonColumns,
      number("season_id", "int"),
      number("round", "tinyint"),
      number("home_club_id", "int"),
      number("away_club_id", "int"),
      number("home_score", "tinyint", { isNullable: true }),
      number("away_score", "tinyint", { isNullable: true }),
      { name: "goals", type: "json", isNullable: true },
      number("match_id", "int", { isNullable: true }),
    ],
    indices: [
      { name: "IDX_league_fixtures_season_round", columnNames: ["season_id", "round"] },
      { name: "UQ_league_fixtures_match", columnNames: ["match_id"], isUnique: true },
    ],
    foreignKeys: [
      reference("season_id", "league_seasons"),
      reference("home_club_id", "league_clubs"),
      reference("away_club_id", "league_clubs"),
      reference("match_id", "matches", "SET NULL"),
    ],
  }),
  new Table({
    name: "league_player_stats",
    columns: [
      ...commonColumns,
      number("season_id", "int"),
      number("club_id", "int"),
      number("player_id", "int"),
      { name: "name", type: "varchar", length: "191" },
      count("goals", "smallint"),
      count("assists", "smallint"),
    ],
    indices: [
      {
        name: "UQ_league_player_stats_season_player",
        columnNames: ["season_id", "player_id"],
        isUnique: true,
      },
    ],
    foreignKeys: [reference("season_id", "league_seasons"), reference("club_id", "league_clubs")],
  }),
];

export class AddLeague1789046400000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query("ALTER TABLE `matches` MODIFY `campain_id` int UNSIGNED NULL");
    for (const table of TABLES) {
      if (!(await queryRunner.hasTable(table.name))) await queryRunner.createTable(table);
    }
  }

  /** The league and its matches go; a match without a stage cannot stay when the column is required again. */
  async down(queryRunner: QueryRunner): Promise<void> {
    for (const table of [...TABLES].reverse()) {
      if (await queryRunner.hasTable(table.name)) await queryRunner.dropTable(table.name);
    }
    await queryRunner.query("DELETE FROM `matches` WHERE `campain_id` IS NULL");
    await queryRunner.query("ALTER TABLE `matches` MODIFY `campain_id` int UNSIGNED NOT NULL");
  }
}
