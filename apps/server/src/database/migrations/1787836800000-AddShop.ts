import { MigrationInterface, QueryRunner, Table, TableColumnOptions, TableIndex } from "typeorm";

/**
 * logic.md 5.9: shop inventory, purchase log and item-use log.
 *
 * Item codes are varchar (no ENUM) and there are no foreign keys, so adding an
 * item never needs a schema change and synchronize never drops an index a
 * constraint needs. The catalogue (training cards) lives in code
 * (src/modules/shop/shop.catalogue.ts), so there is nothing to seed.
 *
 * The server's dataSource.synchronize() creates the same tables as soon as it
 * starts with the new entities, so every step is skipped when it is already
 * there. Safe to run more than once.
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

const id: TableColumnOptions = {
  name: "id",
  type: "int",
  unsigned: true,
  isPrimary: true,
  isGenerated: true,
  generationStrategy: "increment",
};

const TABLES: Array<{ table: Table; index: TableIndex }> = [
  {
    table: new Table({
      name: "user_items",
      columns: [
        ...timestamps,
        id,
        { name: "user_id", type: "int", unsigned: true },
        { name: "item_code", type: "varchar", length: "64" },
        { name: "quantity", type: "int", unsigned: true, default: 0 },
      ],
    }),
    index: new TableIndex({
      name: "UQ_user_items_user_item",
      columnNames: ["user_id", "item_code"],
      isUnique: true,
    }),
  },
  {
    table: new Table({
      name: "shop_purchases",
      columns: [
        ...timestamps,
        id,
        { name: "user_id", type: "int", unsigned: true },
        { name: "team_id", type: "int", unsigned: true },
        { name: "item_code", type: "varchar", length: "64" },
        { name: "quantity", type: "int", unsigned: true },
        { name: "unit_price", type: "int", unsigned: true },
        { name: "total_price", type: "int", unsigned: true },
        { name: "request_id", type: "varchar", length: "64", isNullable: true },
      ],
    }),
    index: new TableIndex({
      name: "UQ_shop_purchases_user_request",
      columnNames: ["user_id", "request_id"],
      isUnique: true,
    }),
  },
  {
    table: new Table({
      name: "item_uses",
      columns: [
        ...timestamps,
        id,
        { name: "user_id", type: "int", unsigned: true },
        { name: "user_player_id", type: "int", unsigned: true },
        { name: "item_code", type: "varchar", length: "64" },
        { name: "request_id", type: "varchar", length: "64", isNullable: true },
        { name: "exp_before", type: "int", default: 0 },
        { name: "exp_after", type: "int", default: 0 },
        { name: "exp_gained", type: "int", default: 0 },
        { name: "exp_wasted", type: "int", default: 0 },
        { name: "level_before", type: "int", default: 1 },
        { name: "level_after", type: "int", default: 1 },
        { name: "stat_gains", type: "json", isNullable: true },
      ],
    }),
    index: new TableIndex({
      name: "UQ_item_uses_user_request",
      columnNames: ["user_id", "request_id"],
      isUnique: true,
    }),
  },
];

export class AddShop1787836800000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    for (const { table, index } of TABLES) {
      if (!(await queryRunner.hasTable(table.name))) {
        await queryRunner.createTable(table);
      }
      const current = await queryRunner.getTable(table.name);
      if (current && !current.indices.some((item) => item.name === index.name)) {
        await queryRunner.createIndex(table.name, index);
      }
    }
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    for (const { table } of [...TABLES].reverse()) {
      if (await queryRunner.hasTable(table.name)) {
        await queryRunner.dropTable(table.name);
      }
    }
  }
}
