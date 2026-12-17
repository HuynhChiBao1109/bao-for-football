import { AbstractEntity } from "src/database/database.abjact";
import { Column, Entity, Index, PrimaryGeneratedColumn } from "typeorm";

/*
 * logic.md 5.9. Item codes are plain strings (no MySQL ENUM: adding an item must
 * never need a schema change), and there are no foreign keys, so the app's
 * synchronize never has to drop an index a constraint depends on.
 */

/** SH2: how many of each item a user owns. */
@Index("UQ_user_items_user_item", ["userId", "itemCode"], { unique: true })
@Entity("user_items")
export class UserItemEntity extends AbstractEntity {
  @PrimaryGeneratedColumn({ type: "int", unsigned: true })
  id: number;

  @Column({ name: "user_id", type: "int", unsigned: true })
  userId: number;

  @Column({ name: "item_code", type: "varchar", length: 64 })
  itemCode: string;

  @Column({ name: "quantity", type: "int", unsigned: true, default: 0 })
  quantity: number;
}

/** SH3 / SH5: one row per purchase; the request id makes a repeated click a no-op. */
@Index("UQ_shop_purchases_user_request", ["userId", "requestId"], { unique: true })
@Entity("shop_purchases")
export class ShopPurchaseEntity extends AbstractEntity {
  @PrimaryGeneratedColumn({ type: "int", unsigned: true })
  id: number;

  @Column({ name: "user_id", type: "int", unsigned: true })
  userId: number;

  @Column({ name: "team_id", type: "int", unsigned: true })
  teamId: number;

  @Column({ name: "item_code", type: "varchar", length: 64 })
  itemCode: string;

  @Column({ name: "quantity", type: "int", unsigned: true })
  quantity: number;

  @Column({ name: "unit_price", type: "int", unsigned: true })
  unitPrice: number;

  @Column({ name: "total_price", type: "int", unsigned: true })
  totalPrice: number;

  @Column({ name: "request_id", type: "varchar", length: 64, nullable: true })
  requestId: string | null;
}

/** SH4 / SH5: one row per item used on a player. */
@Index("UQ_item_uses_user_request", ["userId", "requestId"], { unique: true })
@Entity("item_uses")
export class ItemUseEntity extends AbstractEntity {
  @PrimaryGeneratedColumn({ type: "int", unsigned: true })
  id: number;

  @Column({ name: "user_id", type: "int", unsigned: true })
  userId: number;

  @Column({ name: "user_player_id", type: "int", unsigned: true })
  userPlayerId: number;

  @Column({ name: "item_code", type: "varchar", length: 64 })
  itemCode: string;

  @Column({ name: "request_id", type: "varchar", length: 64, nullable: true })
  requestId: string | null;

  @Column({ name: "exp_before", type: "int", default: 0 })
  expBefore: number;

  @Column({ name: "exp_after", type: "int", default: 0 })
  expAfter: number;

  @Column({ name: "exp_gained", type: "int", default: 0 })
  expGained: number;

  @Column({ name: "exp_wasted", type: "int", default: 0 })
  expWasted: number;

  @Column({ name: "level_before", type: "int", default: 1 })
  levelBefore: number;

  @Column({ name: "level_after", type: "int", default: 1 })
  levelAfter: number;

  /** Engine stat points the level-ups gave (null when he did not level up). */
  @Column({ name: "stat_gains", type: "json", nullable: true })
  statGains: Partial<Record<string, number>> | null;
}
