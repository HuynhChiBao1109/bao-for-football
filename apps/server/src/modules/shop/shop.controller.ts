import { Body, Controller, Get, Post } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { CurrentUser } from "../../common/decorations/currentUser.decoration";
import { ShopService } from "./shop.service";

/** logic.md 5.9: shop catalogue, inventory, buying and using training cards. */
@ApiTags("shop")
@Controller("api/v1/shop")
export class ShopController {
  constructor(private readonly shopService: ShopService) {}

  @Get()
  async getShop(@CurrentUser("id") userId: number) {
    return { data: await this.shopService.getShop(Number(userId)) };
  }

  @Get("inventory")
  async getInventory(@CurrentUser("id") userId: number) {
    return { data: await this.shopService.getInventory(Number(userId)) };
  }

  @Post("buy")
  async buy(
    @CurrentUser("id") userId: number,
    @Body() body: { itemCode?: string; quantity?: number; requestId?: string },
  ) {
    const result = await this.shopService.buy(Number(userId), body ?? {});
    return { message: result.repeated ? "already purchased" : "purchase successful", data: result };
  }

  @Post("use")
  async use(
    @CurrentUser("id") userId: number,
    @Body() body: { itemCode?: string; userPlayerId?: number; requestId?: string },
  ) {
    const result = await this.shopService.useItem(Number(userId), body ?? {});
    return { message: result.repeated ? "already used" : "item used", data: result };
  }
}
