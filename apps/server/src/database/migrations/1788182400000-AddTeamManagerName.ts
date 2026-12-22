import { MigrationInterface, QueryRunner, TableColumn } from "typeorm";

/**
 * logic.md 1.9 OB7: `teams.manager_name`, the manager (player's) name chosen
 * when the team is created; story text fills {hlv} with it (NULL: the account's
 * name stands in, see resolveManagerName and migration 1788614400000).
 *
 * Nullable VARCHAR, no ENUM, no foreign key. Adds the column only when it is
 * missing (the dev server's synchronize may already have added it), so it is
 * safe to run more than once.
 */
const COLUMN = new TableColumn({
  name: "manager_name",
  type: "varchar",
  length: "64",
  isNullable: true,
});

export class AddTeamManagerName1788182400000 implements MigrationInterface {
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
