import { Body, Controller, Get, Param, Post } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { CampainService } from "./campain.service";
import { GameModesService } from "./game-modes.service";
import { AuthUser } from "../auth/types";
import { CurrentUser } from "src/common/decorations/currentUser.decoration";

@ApiTags("campains")
@Controller("api/v1/campains")
export class CampainController {
  constructor(
    private readonly campainService: CampainService,
    private readonly gameModesService: GameModesService,
  ) {}

  @Get("team/:teamId")
  async getListCampainByTeamId(@Param("teamId") teamId: number) {
    return this.campainService.getListCampainByTeamId(teamId);
  }

  @Post("team/:teamId/normal")
  async createCompainNormal(@Param("teamId") teamId: number, @CurrentUser() user: AuthUser) {
    return this.campainService.createCompainNormal(teamId, user);
  }

  /** logic.md 1.7: the friendly tour, country by country. */
  @Get("team/:teamId/tour")
  async getTour(@Param("teamId") teamId: number, @CurrentUser() user: AuthUser) {
    return this.gameModesService.getTour(Number(teamId), user);
  }

  @Post("team/:teamId/tour/:countryId")
  async startTourCountry(
    @Param("teamId") teamId: number,
    @Param("countryId") countryId: number,
    @CurrentUser() user: AuthUser,
  ) {
    return this.gameModesService.startTourCountry(Number(teamId), Number(countryId), user);
  }

  /** logic.md 1.8: story chapters from story.md. */
  @Get("team/:teamId/story")
  async getStory(@Param("teamId") teamId: number, @CurrentUser() user: AuthUser) {
    return this.gameModesService.getStory(Number(teamId), user);
  }

  @Post("team/:teamId/story/:chapterKey")
  async startStoryChapter(
    @Param("teamId") teamId: number,
    @Param("chapterKey") chapterKey: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.gameModesService.startStoryChapter(Number(teamId), String(chapterKey), user);
  }
}
