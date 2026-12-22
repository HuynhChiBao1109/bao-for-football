import { MigrationInterface, QueryRunner, TableColumn } from "typeorm";

/**
 * logic.md 7.8 PI8: `teams.player_instructions`, the coach's instructions for
 * single players, `{ "<userPlayerId>": { ...groups } }`. NULL means the team
 * has none: every player plays as before (PI1).
 *
 * Additive only: one nullable JSON column, no default, no index, no data
 * written. Adds the column only when it is missing (the dev server's
 * synchronize may already have added it), so it is safe to run more than once.
 */
const COLUMN = new TableColumn({
  name: "player_instructions",
  type: "json",
  isNullable: true,
});

export class AddTeamPlayerInstructions1788528000000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    if (!(await queryRunner.hasColumn("teams", COLUMN.name))) {
      await queryRunner.addColumn("teams", COLUMN);
    }
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    if (await queryRunner.hasColumn("teams", COLUMN.name)) {
      await queryRunner.dropColumn("teams", COLUMN.name);
    }
  }
}
