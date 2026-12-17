import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * logic.md 8.5: three new skills (7 Iron Grip, 8 Arc Cross, 9 Crescent Shot).
 *
 * The skill columns of player_skills and user_player_skills are MySQL ENUMs of
 * the skill numbers, so the new values must be added before a player can own
 * them. Safe to run more than once, and also after dataSource.synchronize()
 * has already widened the columns. The four new special players themselves
 * come from special_player.json through the seed script (npm run migrate).
 */
const SKILLS_BEFORE = ["1", "2", "3", "4", "5", "6"];
const SKILLS_AFTER = [...SKILLS_BEFORE, "7", "8", "9"];
const TABLES = ["player_skills", "user_player_skills"];

function toEnum(values: string[]): string {
  return values.map((value) => `'${value}'`).join(",");
}

export class AddSpecialPlayerSkills1787750400000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    for (const table of TABLES) {
      if (!(await queryRunner.hasTable(table))) continue;
      await queryRunner.query(
        `ALTER TABLE \`${table}\` MODIFY \`skill\` ENUM(${toEnum(SKILLS_AFTER)}) NOT NULL`,
      );
    }
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    for (const table of TABLES) {
      if (!(await queryRunner.hasTable(table))) continue;
      await queryRunner.query(`DELETE FROM \`${table}\` WHERE \`skill\` IN ('7','8','9')`);
      await queryRunner.query(
        `ALTER TABLE \`${table}\` MODIFY \`skill\` ENUM(${toEnum(SKILLS_BEFORE)}) NOT NULL`,
      );
    }
  }
}
