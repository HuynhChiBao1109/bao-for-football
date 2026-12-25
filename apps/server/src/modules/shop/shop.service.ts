import {
  BadRequestException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from "@nestjs/common";
import { DataSource, EntityManager } from "typeorm";
import { PlayerEntity } from "../player/entities/player-admin.entity";
import { UserPlayerEntity } from "../player/entities/player-user.entity";
import { getGrowthOwner } from "../player/player-owned-stats.util";
import {
  applyExpGain,
  getEarnedStatPoints,
  getLevelProgress,
  getMaxTotalExp,
  PLAYER_PROGRESS_BALANCE,
} from "../player/player-progress.util";
import { TeamEntity } from "../team/entities/team.entity";
import { ItemUseEntity, ShopPurchaseEntity, UserItemEntity } from "./entities/shop.entity";
import { findShopItem, SHOP_BALANCE, SHOP_ITEMS, type ShopItem } from "./shop.catalogue";

export type ShopItemView = ShopItem & { owned: number };

export type ShopState = { budget: number; items: ShopItemView[] };

export type ShopPurchaseResult = {
  purchaseId: number;
  itemCode: string;
  quantity: number;
  totalPrice: number;
  /** How many of the item the user owns now. */
  owned: number;
  budget: number;
  /** SH5: the same request id was already handled; nothing was charged again. */
  repeated: boolean;
};

export type ItemUseResult = {
  useId: number;
  itemCode: string;
  userPlayerId: number;
  expGained: number;
  /** EXP lost because the max level was reached (SH4). */
  expWasted: number;
  totalExp: number;
  levelBefore: number;
  levelAfter: number;
  /** logic.md 5.8 G4: stat points the level-ups gave, for the manager to spend. */
  pointsGained: number;
  /** Cards of this kind left. */
  remaining: number;
  level: number;
  maxLevel: number;
  currentExp: number;
  expToNextLevel: number;
  repeated: boolean;
};

/** SH5: the request id the client sends with each click; anything odd is ignored. */
function normalizeRequestId(value: unknown): string | null {
  const text = String(value ?? "").trim();
  if (!text || text.length > SHOP_BALANCE.maxRequestIdLength) return null;
  return /^[A-Za-z0-9_.:-]+$/.test(text) ? text : null;
}

function isDuplicateKeyError(error: unknown): boolean {
  const record = error as { code?: string; driverError?: { code?: string } } | null;
  return record?.code === "ER_DUP_ENTRY" || record?.driverError?.code === "ER_DUP_ENTRY";
}

function formatMoney(value: number): string {
  return Math.round(value).toLocaleString("vi-VN");
}

@Injectable()
export class ShopService {
  constructor(private readonly dataSource: DataSource) {}

  /** SH1 + SH2: the catalogue with what the user owns, and his budget. */
  async getShop(userId: number): Promise<ShopState> {
    const manager = this.dataSource.manager;
    const [budget, owned] = await Promise.all([
      this.getBudget(manager, userId),
      manager.find(UserItemEntity, { where: { userId } }),
    ]);
    const ownedByCode = new Map(owned.map((row) => [row.itemCode, Number(row.quantity)]));
    return {
      budget,
      items: [...SHOP_ITEMS]
        .sort((left, right) => left.sortOrder - right.sortOrder)
        .map((item) => ({ ...item, owned: ownedByCode.get(item.code) ?? 0 })),
    };
  }

  /** SH2: the items the user owns (quantity > 0) that the shop still knows. */
  async getInventory(userId: number): Promise<ShopItemView[]> {
    return (await this.getShop(userId)).items.filter((item) => item.owned > 0);
  }

  /** SH3 + SH5: buy `quantity` of an item with the team budget. */
  async buy(
    userId: number,
    input: { itemCode?: string; quantity?: number; requestId?: string },
  ): Promise<ShopPurchaseResult> {
    const item = findShopItem(input.itemCode);
    if (!item) throw new BadRequestException("Món này không có trong shop.");
    const quantity = Math.floor(Number(input.quantity ?? 1));
    if (!Number.isFinite(quantity) || quantity < 1 || quantity > SHOP_BALANCE.maxQuantityPerPurchase) {
      throw new BadRequestException(
        `Số lượng phải từ 1 đến ${SHOP_BALANCE.maxQuantityPerPurchase}.`,
      );
    }
    const requestId = normalizeRequestId(input.requestId);
    const totalPrice = item.price * quantity;

    try {
      return await this.dataSource.transaction(async (manager) => {
        if (requestId) {
          const previous = await manager.findOne(ShopPurchaseEntity, { where: { userId, requestId } });
          if (previous) return this.describePurchase(manager, previous, true);
        }
        const team = await manager.findOne(TeamEntity, {
          where: { userId },
          order: { id: "ASC" },
          lock: { mode: "pessimistic_write" },
        });
        if (!team) throw new BadRequestException("Chọn câu lạc bộ trước khi mua.");

        // The log first: a second request with the same id stops here (unique key).
        const purchase = await manager.save(
          ShopPurchaseEntity,
          manager.create(ShopPurchaseEntity, {
            userId,
            teamId: team.id,
            itemCode: item.code,
            quantity,
            unitPrice: item.price,
            totalPrice,
            requestId,
          }),
        );
        // Never below zero, even with two different requests at once.
        const charged = await manager
          .createQueryBuilder()
          .update(TeamEntity)
          .set({ budget: () => "budget - :totalPrice" })
          .where("id = :teamId AND budget >= :totalPrice", { teamId: team.id, totalPrice })
          .setParameters({ totalPrice })
          .execute();
        if (charged.affected !== 1) {
          throw new BadRequestException(
            `Không đủ ngân sách: cần ${formatMoney(totalPrice)}, đội đang có ${formatMoney(
              Number(team.budget),
            )}.`,
          );
        }
        await manager.query(
          "INSERT INTO user_items (user_id, item_code, quantity) VALUES (?, ?, ?) " +
            "ON DUPLICATE KEY UPDATE quantity = quantity + VALUES(quantity)",
          [userId, item.code, quantity],
        );
        return this.describePurchase(manager, purchase, false);
      });
    } catch (error) {
      if (requestId && isDuplicateKeyError(error)) {
        const previous = await this.dataSource.manager.findOne(ShopPurchaseEntity, {
          where: { userId, requestId },
        });
        if (previous) return this.describePurchase(this.dataSource.manager, previous, true);
      }
      throw error;
    }
  }

  /** SH4 + SH5: use one training card on one of the user's own players. */
  async useItem(
    userId: number,
    input: { itemCode?: string; userPlayerId?: number; requestId?: string },
  ): Promise<ItemUseResult> {
    const item = findShopItem(input.itemCode);
    if (!item) throw new BadRequestException("Món này không có trong shop.");
    if (item.type !== "training_card") {
      throw new BadRequestException("Món này không dùng lên cầu thủ được.");
    }
    const userPlayerId = Math.floor(Number(input.userPlayerId));
    if (!Number.isFinite(userPlayerId) || userPlayerId <= 0) {
      throw new BadRequestException("Chọn một cầu thủ để dùng thẻ.");
    }
    const requestId = normalizeRequestId(input.requestId);

    try {
      return await this.dataSource.transaction(async (manager) => {
        if (requestId) {
          const previous = await manager.findOne(ItemUseEntity, { where: { userId, requestId } });
          if (previous) return this.describeUse(manager, previous, true);
        }
        const stock = await manager.findOne(UserItemEntity, {
          where: { userId, itemCode: item.code },
          lock: { mode: "pessimistic_write" },
        });
        if (!stock || Number(stock.quantity) < 1) {
          throw new BadRequestException(`Bạn không còn ${item.name}. Mua thêm trong shop.`);
        }
        const owned = await manager.findOne(UserPlayerEntity, {
          where: { id: userPlayerId },
          lock: { mode: "pessimistic_write" },
        });
        if (!owned || Number(owned.userId) !== Number(userId)) {
          throw new NotFoundException("Không tìm thấy cầu thủ này trong đội của bạn.");
        }
        const atMax =
          Number(owned.level ?? 1) >= PLAYER_PROGRESS_BALANCE.maxLevel ||
          Number(owned.exp ?? 0) >= getMaxTotalExp();
        if (atMax) {
          throw new BadRequestException(
            `Cầu thủ đã đạt cấp ${PLAYER_PROGRESS_BALANCE.maxLevel}, thẻ không còn tác dụng. Thẻ chưa bị trừ.`,
          );
        }
        const template = await manager.findOne(PlayerEntity, { where: { id: owned.playerId } });
        if (!template) {
          throw new ServiceUnavailableException("Thiếu dữ liệu gốc của cầu thủ. Chạy lại seed dữ liệu.");
        }

        // The same level-up path as after a match (logic.md 5.8, 5.9 SH4); the points wait for the manager.
        const gain = applyExpGain({
          ...getGrowthOwner(template, owned),
          exp: owned.exp,
          amount: item.exp,
        });
        await manager.update(
          UserPlayerEntity,
          { id: owned.id },
          { exp: gain.totalExp, level: gain.levelAfter },
        );
        const taken = await manager
          .createQueryBuilder()
          .update(UserItemEntity)
          .set({ quantity: () => "quantity - 1" })
          .where("id = :id AND quantity >= 1", { id: stock.id })
          .execute();
        if (taken.affected !== 1) {
          throw new BadRequestException(`Bạn không còn ${item.name}. Mua thêm trong shop.`);
        }
        const use = await manager.save(
          ItemUseEntity,
          manager.create(ItemUseEntity, {
            userId,
            userPlayerId: owned.id,
            itemCode: item.code,
            requestId,
            expBefore: gain.expBefore,
            expAfter: gain.totalExp,
            expGained: gain.expGained,
            expWasted: gain.expWasted,
            levelBefore: gain.levelBefore,
            levelAfter: gain.levelAfter,
            statGains: null,
          }),
        );
        return this.describeUse(manager, use, false);
      });
    } catch (error) {
      if (requestId && isDuplicateKeyError(error)) {
        const previous = await this.dataSource.manager.findOne(ItemUseEntity, {
          where: { userId, requestId },
        });
        if (previous) return this.describeUse(this.dataSource.manager, previous, true);
      }
      throw error;
    }
  }

  private async getBudget(manager: EntityManager, userId: number): Promise<number> {
    const team = await manager.findOne(TeamEntity, { where: { userId }, order: { id: "ASC" } });
    return Number(team?.budget ?? 0);
  }

  private async describePurchase(
    manager: EntityManager,
    purchase: ShopPurchaseEntity,
    repeated: boolean,
  ): Promise<ShopPurchaseResult> {
    const [stock, team] = await Promise.all([
      manager.findOne(UserItemEntity, {
        where: { userId: purchase.userId, itemCode: purchase.itemCode },
      }),
      manager.findOne(TeamEntity, { where: { id: purchase.teamId } }),
    ]);
    return {
      purchaseId: Number(purchase.id),
      itemCode: purchase.itemCode,
      quantity: Number(purchase.quantity),
      totalPrice: Number(purchase.totalPrice),
      owned: Number(stock?.quantity ?? 0),
      budget: Number(team?.budget ?? 0),
      repeated,
    };
  }

  private async describeUse(
    manager: EntityManager,
    use: ItemUseEntity,
    repeated: boolean,
  ): Promise<ItemUseResult> {
    const stock = await manager.findOne(UserItemEntity, {
      where: { userId: use.userId, itemCode: use.itemCode },
    });
    const progress = getLevelProgress(Number(use.expAfter));
    const owned = await manager.findOne(UserPlayerEntity, { where: { id: use.userPlayerId } });
    const template = owned
      ? await manager.findOne(PlayerEntity, { where: { id: owned.playerId } })
      : null;
    // A use from before the points (statGains stored) had them spread at once.
    const owner = owned && template && !use.statGains ? getGrowthOwner(template, owned) : null;
    return {
      useId: Number(use.id),
      itemCode: use.itemCode,
      userPlayerId: Number(use.userPlayerId),
      expGained: Number(use.expGained),
      expWasted: Number(use.expWasted),
      totalExp: Number(use.expAfter),
      levelBefore: Number(use.levelBefore),
      levelAfter: Number(use.levelAfter),
      pointsGained: owner
        ? getEarnedStatPoints(owner, Number(use.levelAfter)) - getEarnedStatPoints(owner, Number(use.levelBefore))
        : 0,
      remaining: Number(stock?.quantity ?? 0),
      level: Number(use.levelAfter),
      maxLevel: PLAYER_PROGRESS_BALANCE.maxLevel,
      currentExp: progress.expInLevel,
      expToNextLevel: progress.expToNextLevel,
      repeated,
    };
  }
}
