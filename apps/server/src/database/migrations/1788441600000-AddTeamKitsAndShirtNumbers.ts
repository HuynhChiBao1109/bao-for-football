import { MigrationInterface, QueryRunner, TableColumn, TableIndex } from "typeorm";
import {
  assignMissingShirtNumbers,
  type ShirtNumberPlayer,
} from "../../modules/player/shirt-number.util";
import { getDefaultTeamKits } from "../../modules/team/team-kit.util";

/**
 * logic.md 6.6: team kits and shirt numbers.
 *
 * - `teams.kits` (JSON, NULL allowed): home and away kit. Teams that have none
 *   get their default kits (KT3), the same ones the server derives while the
 *   column is NULL.
 * - `user_players.shirt_number` (TINYINT UNSIGNED, NULL allowed) with a unique
 *   index per owner, and a number for every player who has none (SN5: the
 *   saved lineup first, by slot position, then the others by id).
 *
 * Additive only: it adds two nullable columns and one index and fills NULL
 * values. It never changes a kit or a number that is already there. The
 * server's dataSource.synchronize() creates the same columns and index as
 * soon as it starts with the new entities, so every step is skipped when it
 * is already done. Safe to run more than once.
 *
 * The index is (shirt_number, user_id), not (user_id, shirt_number): MySQL
 * would otherwise use it for the user_id foreign key and silently drop the
 * index it keeps for that key.
 */
const KITS = new TableColumn({ name: "kits", type: "json", isNullable: true });
const SHIRT_NUMBER = new TableColumn({
  name: "shirt_number",
  type: "tinyint",
  unsigned: true,
  isNullable: true,
});
const SHIRT_NUMBER_INDEX = new TableIndex({
  name: "UQ_user_players_shirt_number",
  columnNames: ["shirt_number", "user_id"],
  isUnique: true,
});

function parseJson<T>(value: unknown): T | null {
  if (typeof value !== "string") return (value ?? null) as T | null;
  try {
    return JSON.parse(value) as T;
  } catch {
    return null;
  }
}

export class AddTeamKitsAndShirtNumbers1788441600000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    if (!(await queryRunner.hasColumn("teams", KITS.name))) {
      await queryRunner.addColumn("teams", KITS);
    }
    if (!(await queryRunner.hasColumn("user_players", SHIRT_NUMBER.name))) {
      await queryRunner.addColumn("user_players", SHIRT_NUMBER);
    }
    const userPlayers = await queryRunner.getTable("user_players");
    if (userPlayers && !userPlayers.indices.some((index) => index.name === SHIRT_NUMBER_INDEX.name)) {
      await queryRunner.createIndex("user_players", SHIRT_NUMBER_INDEX);
    }

    const teams: Array<{ id: number; team_name: string; img_url: string | null }> = await queryRunner.query(
      "SELECT id, team_name, img_url FROM teams WHERE kits IS NULL",
    );
    for (const team of teams) {
      const kits = getDefaultTeamKits({ teamName: team.team_name, imgUrl: team.img_url });
      await queryRunner.query("UPDATE teams SET kits = ? WHERE id = ? AND kits IS NULL", [
        JSON.stringify(kits),
        team.id,
      ]);
    }

    const owned: Array<{ id: number; user_id: number; positions: unknown; shirt_number: number | null }> =
      await queryRunner.query(
        "SELECT id, user_id, positions, shirt_number FROM user_players ORDER BY user_id ASC, id ASC",
      );
    const slots: Array<{ user_player_id: number; position: unknown }> = await queryRunner.query(
      `SELECT tf.user_player_id, tf.position
         FROM team_formations tf
         INNER JOIN teams t ON t.id = tf.team_id
        ORDER BY tf.team_id ASC, tf.id ASC`,
    );
    const lineup = new Map<number, { order: number; position: string | null }>();
    slots.forEach((slot, order) => {
      const id = Number(slot.user_player_id);
      if (lineup.has(id)) return;
      const position = parseJson<{ position?: unknown }>(slot.position)?.position;
      lineup.set(id, { order, position: position ? String(position) : null });
    });

    const squads = new Map<number, ShirtNumberPlayer[]>();
    for (const row of owned) {
      const positions = parseJson<Array<{ position?: unknown }>>(row.positions) ?? [];
      const slot = lineup.get(Number(row.id));
      const squad = squads.get(Number(row.user_id)) ?? [];
      squad.push({
        id: Number(row.id),
        position: positions[0]?.position ? String(positions[0].position) : null,
        number: row.shirt_number === null || row.shirt_number === undefined ? null : Number(row.shirt_number),
        lineupOrder: slot?.order ?? null,
        lineupPosition: slot?.position ?? null,
      });
      squads.set(Number(row.user_id), squad);
    }
    for (const squad of squads.values()) {
      for (const update of assignMissingShirtNumbers(squad)) {
        if (update.number === null) continue;
        // Only fills an empty number: a number that is already stored is never replaced here.
        await queryRunner.query(
          "UPDATE user_players SET shirt_number = ? WHERE id = ? AND shirt_number IS NULL",
          [update.number, update.id],
        );
      }
    }
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    const userPlayers = await queryRunner.getTable("user_players");
    if (userPlayers?.indices.some((index) => index.name === SHIRT_NUMBER_INDEX.name)) {
      await queryRunner.dropIndex("user_players", SHIRT_NUMBER_INDEX.name);
    }
    if (await queryRunner.hasColumn("user_players", SHIRT_NUMBER.name)) {
      await queryRunner.dropColumn("user_players", SHIRT_NUMBER.name);
    }
    if (await queryRunner.hasColumn("teams", KITS.name)) {
      await queryRunner.dropColumn("teams", KITS.name);
    }
  }
}
