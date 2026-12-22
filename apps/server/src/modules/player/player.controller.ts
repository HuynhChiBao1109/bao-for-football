import { Body, Controller, Get, Param, Patch } from "@nestjs/common";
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
