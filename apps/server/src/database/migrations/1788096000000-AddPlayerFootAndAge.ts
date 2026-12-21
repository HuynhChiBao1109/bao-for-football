import { MigrationInterface, QueryRunner, TableColumn } from "typeorm";
import {
  deriveAge,
  derivePreferredFoot,
  deriveWeakFoot,
} from "../../modules/player/player-stats.util";

/**
 * logic.md 5.0 / 25.38: `preferred_foot` ('left' | 'right', VARCHAR, not ENUM),
 * `weak_foot` (1–5) and `age` (display only) on players.
 *
 * - Adds the columns when they are missing. The server's dataSource.synchronize()
 *   adds them as soon as it starts with the new entity, so usually only the fill runs.
 * - Fills rows that are still NULL with the same fallback rules the code uses when a
 *   value is missing (player-stats.util.ts), so stored and derived values agree.
 *
 * No ENUM, no foreign key. Safe to run more than once.
 */
const COLUMNS = [
  new TableColumn({ name: "preferred_foot", type: "varchar", length: "5", isNullable: true }),
  new TableColumn({ name: "weak_foot", type: "int", isNullable: true }),
  new TableColumn({ name: "age", type: "int", isNullable: true }),
];

type PlayerRow = {
  id: number;
  positions: string | Array<{ position?: string }> | null;
  dribbling: number;
  low_pass: number;
  preferred_foot: string | null;
  weak_foot: number | null;
  age: number | null;
};

function parsePositions(value: PlayerRow["positions"]): Array<{ position?: string }> {
  if (Array.isArray(value)) return value;
  try {
    const parsed = JSON.parse(String(value ?? "[]"));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export class AddPlayerFootAndAge1788096000000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    for (const column of COLUMNS) {
      if (!(await queryRunner.hasColumn("players", column.name))) {
        await queryRunner.addColumn("players", column);
      }
    }

    const rows: PlayerRow[] = await queryRunner.query(
      "SELECT id, positions, dribbling, low_pass, preferred_foot, weak_foot, age FROM players " +
        "WHERE preferred_foot IS NULL OR weak_foot IS NULL OR age IS NULL",
    );
    for (const row of rows) {
      const source = {
        id: Number(row.id),
        positions: parsePositions(row.positions),
        dribbling: Number(row.dribbling),
        lowPass: Number(row.low_pass),
      };
      await queryRunner.query(
        "UPDATE players SET preferred_foot = COALESCE(preferred_foot, ?), " +
          "weak_foot = COALESCE(weak_foot, ?), age = COALESCE(age, ?) WHERE id = ?",
        [derivePreferredFoot(source), deriveWeakFoot(source), deriveAge(source), row.id],
      );
    }
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    for (const column of [...COLUMNS].reverse()) {
      if (await queryRunner.hasColumn("players", column.name)) {
        await queryRunner.dropColumn("players", column.name);
      }
    }
  }
}
