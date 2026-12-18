import { MigrationInterface, QueryRunner, Table, TableColumn, TableColumnOptions, TableIndex } from "typeorm";

/**
 * logic.md 1.7 (friendly tour by country) and 1.8 (story).
 *
 * - campains: `mode` ('normal' | 'tour' | 'story', varchar, not ENUM),
 *   `country_id` (tour) and `chapter_key` (story). Existing rows get
 *   mode = 'normal', so the old 10-stage campaign keeps working.
 * - campain_matches: `stage_key` ("tour:vietnam:3", "story:chuong-1/man-2").
 * - generated_teams: the opponents whose players are generated at kickoff
 *   (one BOT `teams` row each, no rows in players / user_players).
 *
 * No ENUM changes and no foreign keys. The server's dataSource.synchronize()
 * creates the same columns and table as soon as it starts with the new
 * entities, so every step is skipped when it is already there. Safe to run
 * more than once.
 */

const timestamps: TableColumnOptions[] = [
  { name: "created_at", type: "timestamp", precision: 6, default: "CURRENT_TIMESTAMP(6)" },
  {
    name: "updated_at",
    type: "timestamp",
    precision: 6,
    default: "CURRENT_TIMESTAMP(6)",
    onUpdate: "CURRENT_TIMESTAMP(6)",
  },
];

const COLUMNS: Array<{ table: string; column: TableColumn }> = [
  {
    table: "campains",
    column: new TableColumn({ name: "mode", type: "varchar", length: "16", default: "'normal'" }),
  },
  {
    table: "campains",
    column: new TableColumn({ name: "country_id", type: "int", unsigned: true, isNullable: true }),
  },
  {
    table: "campains",
    column: new TableColumn({ name: "chapter_key", type: "varchar", length: "64", isNullable: true }),
  },
  {
    table: "campain_matches",
    column: new TableColumn({ name: "stage_key", type: "varchar", length: "96", isNullable: true }),
  },
];

const GENERATED_TEAMS = new Table({
  name: "generated_teams",
  columns: [
    ...timestamps,
    {
      name: "id",
      type: "int",
      unsigned: true,
      isPrimary: true,
      isGenerated: true,
      generationStrategy: "increment",
    },
    { name: "key", type: "varchar", length: "96" },
    { name: "team_id", type: "int", unsigned: true },
    { name: "kind", type: "varchar", length: "16" },
    { name: "country_id", type: "int", unsigned: true, isNullable: true },
    { name: "strength", type: "int", unsigned: true },
    { name: "seed", type: "int", unsigned: true },
    { name: "spec", type: "json", isNullable: true },
  ],
});

const GENERATED_TEAM_INDEXES = [
  new TableIndex({ name: "UQ_generated_teams_key", columnNames: ["key"], isUnique: true }),
  new TableIndex({ name: "UQ_generated_teams_team", columnNames: ["team_id"], isUnique: true }),
];

export class AddGameModes1788009600000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    for (const { table, column } of COLUMNS) {
      if (!(await queryRunner.hasColumn(table, column.name))) {
        await queryRunner.addColumn(table, column);
      }
    }

    if (!(await queryRunner.hasTable(GENERATED_TEAMS.name))) {
      await queryRunner.createTable(GENERATED_TEAMS);
    }
    const current = await queryRunner.getTable(GENERATED_TEAMS.name);
    for (const index of GENERATED_TEAM_INDEXES) {
      if (current && !current.indices.some((item) => item.name === index.name)) {
        await queryRunner.createIndex(GENERATED_TEAMS.name, index);
      }
    }
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    if (await queryRunner.hasTable(GENERATED_TEAMS.name)) {
      await queryRunner.dropTable(GENERATED_TEAMS.name);
    }
    for (const { table, column } of [...COLUMNS].reverse()) {
      if (await queryRunner.hasColumn(table, column.name)) {
        await queryRunner.dropColumn(table, column.name);
      }
    }
  }
}
