import { Body, Controller, Get, Param, Post, Put } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { TeamService } from "./team.service";
import { CurrentUser } from "src/common/decorations/currentUser.decoration";
import { AuthUser } from "../auth/types";
import { CreateStarterTeamBodyDTO, CreateTeamByClubBodyDTO } from "./dto/create-team-by-club.dto";

@ApiTags("teams")
@Controller("api/v1/teams")
export class TeamController {
  constructor(private readonly teamService: TeamService) {}

  /** logic.md 1.9 OB7–OB8: crest + club name + manager name, the standard starter squad. */
  @Post()
  async createStarterTeam(@CurrentUser() user: AuthUser, @Body() body: CreateStarterTeamBodyDTO) {
    return this.teamService.createStarterTeam({
      user,
      logo: body.logo,
      name: body.name,
      managerName: body.managerName,
    });
  }

  /** logic.md 1.10: the ten players' clubs whose starting XI has the highest overall. */
  @Get("leaderboard")
  async getLeaderboard(@CurrentUser() user: AuthUser) {
    return this.teamService.getLeaderboard(user);
  }

  @Post("club/:clubId")
  async createByClub(
    @Param("clubId") clubId: number,
    @CurrentUser() user: AuthUser,
    @Body() body?: CreateTeamByClubBodyDTO,
  ) {
    return this.teamService.createByClub({ clubId, user, name: body?.name });
  }

  /**
   * logic.md 6.6 KT6–KT7, SN7: what both teams wear in one match (kit per
   * side, goalkeeper shirts, shirt number by player id). Asked once per match.
   */
  @Get("matches/:matchId/appearance")
  async getMatchAppearance(@Param("matchId") matchId: string) {
    return this.teamService.getMatchAppearance(matchId);
  }

  /** logic.md 6.6 KT2: home and away kit of the manager's own team, with the goalkeeper shirt and the defaults. */
  @Get(":teamId/kit")
  async getKit(@Param("teamId") teamId: string, @CurrentUser() user: AuthUser) {
    return this.teamService.getKit(teamId, user);
  }

  /** logic.md 6.6 KT4: body { home, away }, each { pattern, primary, secondary, number }. */
  @Put(":teamId/kit")
  async saveKit(
    @Param("teamId") teamId: string,
    @CurrentUser() user: AuthUser,
    @Body() body: Record<string, unknown>,
  ) {
    return this.teamService.saveKit(user, teamId, body);
  }
}
