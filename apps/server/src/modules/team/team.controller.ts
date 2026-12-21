import { Body, Controller, Param, Post } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { TeamService } from "./team.service";
import { CurrentUser } from "src/common/decorations/currentUser.decoration";
import { AuthUser } from "../auth/types";
import { CreateTeamByClubBodyDTO } from "./dto/create-team-by-club.dto";

@ApiTags("teams")
@Controller("api/v1/teams")
export class TeamController {
  constructor(private readonly teamService: TeamService) {}

  @Post("club/:clubId")
  async createByClub(
    @Param("clubId") clubId: number,
    @CurrentUser() user: AuthUser,
    @Body() body?: CreateTeamByClubBodyDTO,
  ) {
    return this.teamService.createByClub({ clubId, user, name: body?.name });
  }
}
