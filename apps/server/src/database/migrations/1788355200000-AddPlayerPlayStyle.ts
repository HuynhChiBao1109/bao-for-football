import { MigrationInterface, QueryRunner, TableColumn } from "typeorm";

/**
 * logic.md 5.10 ST1: `players.play_style`, the card's player style
 * (goal_poacher, target_man, …, build_up, or "none"). NULL means "not set":
 * the server derives the style from the stats (ST4) until the seed
 * (npm run migrate) writes it. Not the coach's team play style
 * (`teams.play_style`, 1788268800000-AddTeamPlayStyle).
 *
 * Nullable VARCHAR, no ENUM, no foreign key. Adds the column only when it is
 * missing (the dev server's synchronize or the seed may already have added
 * it), so it is safe to run more than once.
 */
const COLUMN = new TableColumn({
  name: "play_style",
  type: "varchar",
  length: "32",
  isNullable: true,
});

export class AddPlayerPlayStyle1788355200000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    if (!(await queryRunner.hasColumn("players", COLUMN.name))) {
      await queryRunner.addColumn("players", COLUMN);
    }
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    if (await queryRunner.hasColumn("players", COLUMN.name)) {
      await queryRunner.dropColumn("players", COLUMN.name);
    }
  }
}
