import { Body, Controller, Get, Param, Patch, Post } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { CurrentUser } from "../../common/decorations/currentUser.decoration";
import { MatchService } from "./match.service";
import { AuthUser } from "../auth/types";
import { toClientMatchSnapshot } from "./match-client-snapshot.util";

@ApiTags("matches")
@Controller("api/v1/matches")
export class MatchController {
  constructor(private readonly matchService: MatchService) {}

  @Post("campaign/start")
  async start(
    @CurrentUser() user: AuthUser,
    @Body("campainMatchId") campainMatchId?: number,
    @Body("campainId") legacyCampainId?: number,
  ) {
    return this.matchService.startCampaignMatch(user, campainMatchId ?? legacyCampainId);
  }

  @Get(":matchId")
  async getById(@Param("matchId") matchId: number) {
    return this.matchService.getById(matchId);
  }

  @Post(":matchId/next-tick")
  async getNextTick(@Param("matchId") matchId: number) {
    const result = await this.matchService.stepNextTick(matchId);
    return { ...result, snapshot: toClientMatchSnapshot(result.snapshot) };
  }

  /**
   * plan.md 2.1: coach command {type, payload}, queued and applied when due
   * (the next tick for "tactics"). Same as the match:command socket message.
   */
  @Post(":matchId/commands")
  async submitCommand(
    @Param("matchId") matchId: number,
    @CurrentUser() user: AuthUser,
    @Body() body: Record<string, unknown>,
  ) {
    return this.matchService.submitCommand(matchId, user, {
      type: body?.type,
      payload: body?.payload,
    });
  }

  @Post(":matchId/auto-tick/start")
  async startAutoTick(@Param("matchId") matchId: number) {
    return this.matchService.startAutoTick(matchId);
  }

  @Post(":matchId/auto-tick/stop")
  async stopAutoTick(@Param("matchId") matchId: number) {
    return this.matchService.stopAutoTick(matchId);
  }

  /** Alias of a "tactics" command (plan.md 2.1), kept for existing clients. */
  @Patch(":matchId/tactics")
  async updateTactics(
    @Param("matchId") matchId: number,
    @CurrentUser() user: AuthUser,
    @Body() body: Record<string, unknown>,
  ) {
    return this.matchService.updateTactics(matchId, user, body);
  }

  @Post(":matchId/reset")
  async resetMatch(@Param("matchId") matchId: number) {
    return this.matchService.resetMatch(matchId);
  }
}
