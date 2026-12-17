import { MigrationInterface, QueryRunner, TableColumn } from "typeorm";
import { deriveIdentityKey } from "../../modules/player/player-identity.util";

/**
 * logic.md 6.5: players.identity_key, the footballer behind the card, so that two
 * versions of the same player are never in one matchday squad.
 *
 * - Adds the VARCHAR column when it is missing (the server's synchronize() adds it
 *   as soon as it starts with the new entity, so usually only the fill runs).
 * - Fills rows that are still NULL from the name, with the same rule as the server
 *   (player-identity.util.ts). Rows an admin or the seed already set are kept.
 *
 * Safe to run more than once.
 */
export class AddPlayerIdentityKey1787923200000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    if (!(await queryRunner.hasColumn("players", "identity_key"))) {
      await queryRunner.addColumn(
        "players",
        new TableColumn({ name: "identity_key", type: "varchar", length: "120", isNullable: true }),
      );
    }

    const rows: Array<{ id: number; name: string }> = await queryRunner.query(
      "SELECT id, name FROM players WHERE identity_key IS NULL OR identity_key = ''",
    );
    for (const row of rows) {
      await queryRunner.query("UPDATE players SET identity_key = ? WHERE id = ?", [
        deriveIdentityKey(row.name),
        row.id,
      ]);
    }
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    if (await queryRunner.hasColumn("players", "identity_key")) {
      await queryRunner.dropColumn("players", "identity_key");
    }
  }
}
