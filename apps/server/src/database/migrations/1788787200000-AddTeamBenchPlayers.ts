import { MigrationInterface, QueryRunner, TableColumn } from "typeorm";

/**
 * logic.md 6.7 SG2: `teams.bench_player_ids`, the bench the coach picked (a
 * list of userPlayerId). NULL means he never picked one: the bench of a match
 * is chosen by the server, as before (logic.md 7.9 GD3).
 *
 * Additive only: one nullable JSON column, no data written. Added only when it
 * is missing (the dev server's synchronize may already have added it).
 */
export class AddTeamBenchPlayers1788787200000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    if (!(await queryRunner.hasColumn("teams", "bench_player_ids"))) {
      await queryRunner.addColumn(
        "teams",
        new TableColumn({ name: "bench_player_ids", type: "json", isNullable: true }),
      );
    }
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    if (await queryRunner.hasColumn("teams", "bench_player_ids")) {
      await queryRunner.dropColumn("teams", "bench_player_ids");
    }
  }
}
