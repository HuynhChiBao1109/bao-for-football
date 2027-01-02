import { MigrationInterface, QueryRunner, TableColumn } from "typeorm";

/**
 * logic.md 5.0: three new player stats, `defensive_engagement`, `aggression` and
 * `set_piece_taking`.
 *
 * Only adds the columns when they are missing (dataSource.synchronize() of the server adds
 * them as soon as it starts with the new entity). They stay NULL: every reader derives the
 * value from the position and the other stats (src/modules/player/player-stats.util.ts), so
 * a stat written here wins over the formula and nothing has to be filled in.
 *
 * Safe to run more than once.
 */
const COLUMNS = ["defensive_engagement", "aggression", "set_piece_taking"];

export class AddPlayerDefendingAndSetPieceStats1789132800000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    for (const name of COLUMNS) {
      if (!(await queryRunner.hasColumn("players", name))) {
        await queryRunner.addColumn(
          "players",
          new TableColumn({ name, type: "int", isNullable: true }),
        );
      }
    }
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    for (const name of COLUMNS) {
      if (await queryRunner.hasColumn("players", name)) {
        await queryRunner.dropColumn("players", name);
      }
    }
  }
}
