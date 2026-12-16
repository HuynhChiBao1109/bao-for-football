import { MigrationInterface, QueryRunner, TableColumn } from "typeorm";

const REPLAY_LOG_COLUMN = new TableColumn({ name: "replay_log", type: "json", isNullable: true });

export class AddMatchReplayLog1787318400000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    const table = await queryRunner.getTable("matches");
    if (!table || table.findColumnByName(REPLAY_LOG_COLUMN.name)) return;
    await queryRunner.addColumn("matches", REPLAY_LOG_COLUMN);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    const table = await queryRunner.getTable("matches");
    if (!table?.findColumnByName(REPLAY_LOG_COLUMN.name)) return;
    await queryRunner.dropColumn("matches", REPLAY_LOG_COLUMN.name);
  }
}
