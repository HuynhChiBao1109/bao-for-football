import { MigrationInterface, QueryRunner, Table, TableColumn, TableIndex } from "typeorm";

/**
 * logic.md 5.8: player EXP, levels and stat growth.
 *
 * - user_players.level (applied level, 1–30) and user_players.stat_growth (JSON of
 *   points gained per engine stat). Growth lives on the owned copy only.
 * - match_exp_awards: one row per player per finished run of a match; the unique
 *   key stops a run from being awarded twice.
 *
 * The server's dataSource.synchronize() creates the same columns and table as
 * soon as it starts with the new entities, so every step is skipped when it is
 * already there. Safe to run more than once.
 */
const AWARDS = "match_exp_awards";
const AWARD_INDEX = "UQ_match_exp_awards_run_player";

export class AddPlayerProgress1787664000000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    if (!(await queryRunner.hasColumn("user_players", "level"))) {
      await queryRunner.addColumn(
        "user_players",
        new TableColumn({ name: "level", type: "int", isNullable: false, default: 1 }),
      );
    }
    if (!(await queryRunner.hasColumn("user_players", "stat_growth"))) {
      await queryRunner.addColumn(
        "user_players",
        new TableColumn({ name: "stat_growth", type: "json", isNullable: true }),
      );
    }

    if (!(await queryRunner.hasTable(AWARDS))) {
      await queryRunner.createTable(
        new Table({
          name: AWARDS,
          columns: [
            {
              name: "created_at",
              type: "timestamp",
              precision: 6,
              default: "CURRENT_TIMESTAMP(6)",
            },
            {
              name: "updated_at",
              type: "timestamp",
              precision: 6,
              default: "CURRENT_TIMESTAMP(6)",
              onUpdate: "CURRENT_TIMESTAMP(6)",
            },
            {
              name: "id",
              type: "int",
              unsigned: true,
              isPrimary: true,
              isGenerated: true,
              generationStrategy: "increment",
            },
            { name: "match_id", type: "int", unsigned: true },
            { name: "run_id", type: "varchar", length: "64" },
            { name: "user_player_id", type: "int", unsigned: true },
            { name: "team_id", type: "int", unsigned: true },
            { name: "exp_gained", type: "int", default: 0 },
            { name: "level_before", type: "int", default: 1 },
            { name: "level_after", type: "int", default: 1 },
            { name: "stat_gains", type: "json", isNullable: true },
          ],
        }),
      );
    }

    const table = await queryRunner.getTable(AWARDS);
    if (table && !table.indices.some((index) => index.name === AWARD_INDEX)) {
      await queryRunner.createIndex(
        AWARDS,
        new TableIndex({
          name: AWARD_INDEX,
          columnNames: ["match_id", "run_id", "user_player_id"],
          isUnique: true,
        }),
      );
    }

    // Players who already have EXP keep level 1 until their next award, which
    // levels them up to what their EXP gives and adds the growth level by level.
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    if (await queryRunner.hasTable(AWARDS)) {
      await queryRunner.dropTable(AWARDS);
    }
    for (const name of ["stat_growth", "level"]) {
      if (await queryRunner.hasColumn("user_players", name)) {
        await queryRunner.dropColumn("user_players", name);
      }
    }
  }
}
