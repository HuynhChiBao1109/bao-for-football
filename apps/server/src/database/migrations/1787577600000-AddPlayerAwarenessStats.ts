import { MigrationInterface, QueryRunner, TableColumn } from "typeorm";

/**
 * logic.md 5.0 / 25.27: two new player stats, `attack_awareness` and `defense_awareness`.
 *
 * - Adds the columns when they are missing. The server's dataSource.synchronize() adds them
 *   as soon as it starts with the new entity, so usually only the fill below does anything.
 * - Fills rows that are still NULL with the formulas of src/modules/player/player-stats.util.ts,
 *   capped at 97 so that nobody reaches the top value of the two special forwards.
 * - Loki and Isagi Yoichi get attack_awareness 99, the highest of all players (user request,
 *   2026-12-17); nobody else keeps a value of 98 or more.
 *
 * Safe to run more than once.
 */
const COLUMNS = ["attack_awareness", "defense_awareness"];
const TOP_ATTACK_AWARENESS = 99;
const OTHERS_MAX = 97;
const TOP_ATTACKERS = ["Loki", "Isagi Yoichi"];

function toStat(expression: string): string {
  return `ROUND(LEAST(${OTHERS_MAX}, GREATEST(1, ${expression})))`;
}

export class AddPlayerAwarenessStats1787577600000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    for (const name of COLUMNS) {
      if (!(await queryRunner.hasColumn("players", name))) {
        await queryRunner.addColumn(
          "players",
          new TableColumn({ name, type: "int", isNullable: true }),
        );
      }
    }

    await queryRunner.query(
      `UPDATE players SET attack_awareness = ${toStat(
        "vision * 0.45 + finish * 0.25 + dribbling * 0.15 + acceleration * 0.15",
      )} WHERE attack_awareness IS NULL`,
    );
    await queryRunner.query(
      `UPDATE players SET defense_awareness = ${toStat(
        "tackle * 0.55 + vision * 0.25 + balance * 0.2",
      )} WHERE defense_awareness IS NULL`,
    );

    const names = TOP_ATTACKERS.map(() => "?").join(", ");
    await queryRunner.query(
      `UPDATE players SET attack_awareness = ? WHERE attack_awareness > ? AND name NOT IN (${names})`,
      [OTHERS_MAX, OTHERS_MAX, ...TOP_ATTACKERS],
    );
    await queryRunner.query(`UPDATE players SET attack_awareness = ? WHERE name IN (${names})`, [
      TOP_ATTACK_AWARENESS,
      ...TOP_ATTACKERS,
    ]);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    for (const name of COLUMNS) {
      if (await queryRunner.hasColumn("players", name)) {
        await queryRunner.dropColumn("players", name);
      }
    }
  }
}
