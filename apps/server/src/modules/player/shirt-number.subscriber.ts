import { Injectable, Logger } from "@nestjs/common";
import { InjectDataSource } from "@nestjs/typeorm";
import { DataSource, EntityManager, EntitySubscriberInterface, InsertEvent, IsNull } from "typeorm";
import { UserPlayerEntity } from "./entities/player-user.entity";
import { normalizeShirtNumber, pickShirtNumber } from "./shirt-number.util";

/** How many other numbers are tried when the one picked was taken a moment before. */
const ATTEMPTS = 3;

/**
 * logic.md 6.6 SN4: a player who joins a squad gets a shirt number at once,
 * whichever route brought him (starter squad, gacha, daily login, story
 * reward): the number of his position when it is free, else the next free
 * one. It runs inside the insert's own transaction.
 *
 * A number that cannot be written never fails the join: the player keeps no
 * number and the squad list gives him one at the next read (SN5).
 */
@Injectable()
export class ShirtNumberSubscriber implements EntitySubscriberInterface<UserPlayerEntity> {
  private readonly logger = new Logger(ShirtNumberSubscriber.name);
  /** One owner's joins are numbered one after another: a 10-pull inserts ten players at once. */
  private readonly queues = new Map<number, Promise<void>>();

  constructor(@InjectDataSource() dataSource: DataSource) {
    dataSource.subscribers.push(this);
  }

  listenTo() {
    return UserPlayerEntity;
  }

  async afterInsert(event: InsertEvent<UserPlayerEntity>): Promise<void> {
    const entity = event.entity;
    const id = Number(entity?.id);
    const userId = Number(entity?.userId);
    if (!entity || !Number.isInteger(id) || id <= 0 || !Number.isInteger(userId)) return;
    if (normalizeShirtNumber(entity.shirtNumber) !== null) return;

    const before = this.queues.get(userId) ?? Promise.resolve();
    const run = before.then(() => this.giveNumber(event.manager, entity, id, userId));
    const settled = run.then(
      () => undefined,
      () => undefined,
    );
    this.queues.set(userId, settled);
    try {
      await run;
    } finally {
      if (this.queues.get(userId) === settled) this.queues.delete(userId);
    }
  }

  private async giveNumber(
    manager: EntityManager,
    entity: UserPlayerEntity,
    id: number,
    userId: number,
  ): Promise<void> {
    try {
      const squad = await manager.find(UserPlayerEntity, {
        where: { userId },
        select: { id: true, shirtNumber: true },
      });
      const taken = new Set<number>();
      for (const item of squad) {
        const number = normalizeShirtNumber(item.shirtNumber);
        if (number !== null) taken.add(number);
      }
      const position = entity.positions?.[0]?.position ? String(entity.positions[0].position) : null;
      for (let attempt = 0; attempt < ATTEMPTS; attempt += 1) {
        const number = pickShirtNumber(position, taken);
        if (number === null) return;
        try {
          await manager.update(UserPlayerEntity, { id, shirtNumber: IsNull() }, { shirtNumber: number });
          entity.shirtNumber = number;
          return;
        } catch (error) {
          // Another join of the same owner took this number between the read and the write.
          if ((error as { code?: string })?.code !== "ER_DUP_ENTRY") throw error;
          taken.add(number);
        }
      }
    } catch (error) {
      // MySQL has already rolled the whole transaction back: the insert is gone too.
      if ((error as { code?: string })?.code === "ER_LOCK_DEADLOCK") throw error;
      this.logger.warn(`Player ${id} of user ${userId} joined without a shirt number: ${(error as Error)?.message}`);
    }
  }
}
