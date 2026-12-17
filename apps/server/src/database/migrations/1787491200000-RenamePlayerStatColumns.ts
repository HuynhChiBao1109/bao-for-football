import { MigrationInterface, QueryRunner, TableColumn } from "typeorm";

/**
 * plan.md 11.3: give the renamed player stats (logic.md 5.0) their own column names
 *
 *   shoot     -> finish
 *   pass      -> low_pass
 *   long_pass -> lofted_pass
 *
 * and fill heading, jumping and kicking_power where they are still NULL, with the
 * formulas of src/modules/player/player-stats.util.ts.
 *
 * RUN IT WITH THE SERVER STOPPED, IN THE SAME STEP AS SWITCHING THE ENTITY COLUMN NAMES.
 * The server calls dataSource.synchronize() at every start (watch mode restarts it on every
 * save), and synchronize drops any column the entity does not name:
 *   - started after this migration with the old entity names, it drops finish / low_pass /
 *     lofted_pass and re-creates shoot / pass / long_pass filled with the default 75;
 *   - started with the new entity names before this migration, it drops shoot / pass /
 *     long_pass the same way.
 * Order: stop the server; run this migration; in player-admin.entity.ts change the @Column
 * names "shoot" -> "finish", "pass" -> "low_pass", "long_pass" -> "lofted_pass"; change the
 * SQL in migrate.js the same way; then start the server.
 *
 * Note: the migrations glob in data-source.ts also matches migrate.js, which seeds the
 * database as soon as it is loaded. Narrow the glob (or move migrate.js) before using
 * `npm run migration:run`.
 */
const RENAMES: Array<[from: string, to: string]> = [
  ["shoot", "finish"],
  ["pass", "low_pass"],
  ["long_pass", "lofted_pass"],
];

const NULLABLE_STATS = ["heading", "jumping", "kicking_power"];

// h = clamp(50 + (height - 175) * 2.2, 30, 99); a missing height counts as 180 cm.
const HEIGHT_FACTOR = "LEAST(99, GREATEST(30, 50 + (COALESCE(height, 180) - 175) * 2.2))";

function toStat(expression: string): string {
  return `ROUND(LEAST(99, GREATEST(1, ${expression})))`;
}

const FILL_QUERIES = [
  `UPDATE players SET heading = ${toStat(
    `finish * 0.4 + balance * 0.25 + ${HEIGHT_FACTOR} * 0.35`,
  )} WHERE heading IS NULL`,
  `UPDATE players SET jumping = ${toStat(
    `acceleration * 0.45 + balance * 0.25 + ${HEIGHT_FACTOR} * 0.3`,
  )} WHERE jumping IS NULL`,
  `UPDATE players SET kicking_power = ${toStat(
    "finish * 0.45 + lofted_pass * 0.35 + balance * 0.2",
  )} WHERE kicking_power IS NULL`,
];

export class RenamePlayerStatColumns1787491200000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    for (const [from, to] of RENAMES) {
      await queryRunner.renameColumn("players", from, to);
    }

    // Normally added already by synchronize; added here when the server never ran with them.
    for (const name of NULLABLE_STATS) {
      if (!(await queryRunner.hasColumn("players", name))) {
        await queryRunner.addColumn(
          "players",
          new TableColumn({ name, type: "int", isNullable: true }),
        );
      }
    }

    for (const query of FILL_QUERIES) {
      await queryRunner.query(query);
    }
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    for (const [from, to] of RENAMES) {
      await queryRunner.renameColumn("players", to, from);
    }
    // The filled heading / jumping / kicking_power values are kept: they match what the
    // server derives for a NULL value, and rows that had real values cannot be told apart.
  }
}
