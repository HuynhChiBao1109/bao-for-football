import { Controller, Get, Param, ParseIntPipe, Post } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { CurrentUser } from "src/common/decorations/currentUser.decoration";
import { AuthUser } from "../auth/types";
import { LeagueService } from "./league.service";

/** logic.md 1.11 LG14. The match of a fixture is started by POST /matches/league/start. */
@ApiTags("leagues")
@Controller("api/v1/leagues")
export class LeagueController {
  constructor(private readonly leagueService: LeagueService) {}

  @Get("team/:teamId")
  async getLeague(@Param("teamId", ParseIntPipe) teamId: number, @CurrentUser() user: AuthUser) {
    return this.leagueService.getLeague(teamId, user);
  }

  /** Enters the next season; the running one is returned as it is. */
  @Post("team/:teamId/seasons")
  async startSeason(@Param("teamId", ParseIntPipe) teamId: number, @CurrentUser() user: AuthUser) {
    return this.leagueService.startSeason(teamId, user);
  }

  @Get("seasons/:seasonId/rounds/:round")
  async getRound(
    @Param("seasonId", ParseIntPipe) seasonId: number,
    @Param("round", ParseIntPipe) round: number,
    @CurrentUser() user: AuthUser,
  ) {
    return this.leagueService.getRound(seasonId, round, user);
  }
}
