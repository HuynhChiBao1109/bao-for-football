import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { PlayerEntity } from "../player/entities/player-admin.entity";
import { UserPlayerEntity } from "../player/entities/player-user.entity";
import { TeamEntity } from "../team/entities/team.entity";
import { ItemUseEntity, ShopPurchaseEntity, UserItemEntity } from "./entities/shop.entity";
import { ShopController } from "./shop.controller";
import { ShopService } from "./shop.service";

@Module({
  imports: [
    TypeOrmModule.forFeature([
      UserItemEntity,
      ShopPurchaseEntity,
      ItemUseEntity,
      PlayerEntity,
      UserPlayerEntity,
      TeamEntity,
    ]),
  ],
  controllers: [ShopController],
  providers: [ShopService],
})
export class ShopModule {}
