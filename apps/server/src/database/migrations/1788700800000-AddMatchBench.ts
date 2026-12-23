import { MigrationInterface, QueryRunner, TableColumn } from "typeorm";

/**
 * logic.md 7.9 GD1: `matches.home_bench` / `matches.away_bench`, the bench of
 * each team as it was fixed when the match was set up (a list of roster
 * players). NULL means the match has no bench: nobody is substituted and it
 * plays as before (TN1).
 *
 * Additive only: two nullable JSON columns, no default, no index, no data
 * written. Each column is added only when it is missing (the dev server's
 * synchronize may already have added it), so it is safe to run more than once.
 */
const COLUMNS = ["home_bench", "away_bench"].map(
  (name) => new TableColumn({ name, type: "json", isNullable: true }),
);

export class AddMatchBench1788700800000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    for (const column of COLUMNS) {
      if (!(await queryRunner.hasColumn("matches", column.name))) {
        await queryRunner.addColumn("matches", column);
      }
    }
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    for (const column of COLUMNS) {
      if (await queryRunner.hasColumn("matches", column.name)) {
        await queryRunner.dropColumn("matches", column.name);
      }
    }
  }
}
