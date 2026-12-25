import { Body, Controller, Get, HttpCode, Param, Patch, Post } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { CurrentUser } from "../../common/decorations/currentUser.decoration";
import { PlayerService } from "./player.service";
import { AuthUser } from "../auth/types";

@ApiTags("players")
@Controller("api/v1/players")
export class PlayerController {
  constructor(private readonly playerService: PlayerService) {}

  @Get()
  async getMyPlayers(@CurrentUser() user: AuthUser) {
    return this.playerService.getMyPlayers(user);
  }

  /** logic.md 5.8 G9: spends every free stat point of the squad with the auto spread. */
  @Post("auto-allocate")
  @HttpCode(200)
  async autoAllocate(@CurrentUser() user: AuthUser) {
    return this.playerService.autoAllocateStats(user);
  }

  /** logic.md 5.8 G7: body `{ finish: 2, speed: 1 }` in engine stats; answers the player's card. */
  @Post(":userPlayerId/allocate")
  @HttpCode(200)
  async allocate(
    @CurrentUser() user: AuthUser,
    @Param("userPlayerId") userPlayerId: string,
    @Body() body: Record<string, unknown>,
  ) {
    return this.playerService.allocateStats(user, userPlayerId, body);
  }

  /** logic.md 6.6 SN6: body `{ number }`; a taken number is traded with its holder. */
  @Patch(":userPlayerId/shirt-number")
  async changeShirtNumber(
    @CurrentUser() user: AuthUser,
    @Param("userPlayerId") userPlayerId: string,
    @Body() body: { number?: unknown },
  ) {
    return this.playerService.changeShirtNumber(user, userPlayerId, body?.number);
  }
}
