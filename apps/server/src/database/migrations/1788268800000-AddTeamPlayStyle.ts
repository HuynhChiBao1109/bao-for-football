import { MigrationInterface, QueryRunner, TableColumn } from "typeorm";

/**
 * logic.md 7.7 PS1: `teams.play_style`, the coach's play style
 * (possession_game, quick_counter, long_ball_counter, out_wide, long_ball,
 * overload). NULL means the coach never picked one: the team plays with its
 * build-up / chance-creation selects as before.
 *
 * Nullable VARCHAR, no ENUM, no foreign key. Adds the column only when it is
 * missing (the dev server's synchronize may already have added it), so it is
 * safe to run more than once.
 */
const COLUMN = new TableColumn({
  name: "play_style",
  type: "varchar",
  length: "32",
  isNullable: true,
});

export class AddTeamPlayStyle1788268800000 implements MigrationInterface {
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
