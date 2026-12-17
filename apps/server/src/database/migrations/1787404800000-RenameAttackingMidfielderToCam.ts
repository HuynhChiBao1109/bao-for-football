import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * The attacking midfielder position is written CAM everywhere (it was AM).
 * Player positions are JSON arrays like [{"position": "AM", "rating": 1}];
 * saved lineups are JSON objects like {"slotId": "cm", "position": "AM", …}.
 */
const POSITION_ARRAYS = ["players", "user_players"];

function renameInArrays(from: string, to: string) {
  return POSITION_ARRAYS.map(
    (table) => `
      UPDATE \`${table}\`
      SET positions = CAST(
        REPLACE(CAST(positions AS CHAR), '"position": "${from}"', '"position": "${to}"') AS JSON
      )
      WHERE JSON_SEARCH(positions, 'one', '${from}', NULL, '$[*].position') IS NOT NULL`,
  );
}

function renameInLineups(from: string, to: string) {
  return `
    UPDATE team_formations
    SET position = JSON_SET(position, '$.position', '${to}')
    WHERE JSON_UNQUOTE(JSON_EXTRACT(position, '$.position')) = '${from}'`;
}

export class RenameAttackingMidfielderToCam1787404800000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    for (const query of [...renameInArrays("AM", "CAM"), renameInLineups("AM", "CAM")]) {
      await queryRunner.query(query);
    }
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    for (const query of [...renameInArrays("CAM", "AM"), renameInLineups("CAM", "AM")]) {
      await queryRunner.query(query);
    }
  }
}
