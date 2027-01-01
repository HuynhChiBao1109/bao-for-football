import { Body, Controller, Delete, Get, Param, Patch, Post } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { CurrentUser } from "../../common/decorations/currentUser.decoration";
import { MatchService } from "./match.service";
import { AuthUser } from "../auth/types";
import { toClientMatchSnapshot, withoutCoachOrders } from "./match-client-snapshot.util";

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
    // logic.md 7.8 IA: the kick-off lineups go out without the coach's orders.
    return withoutCoachOrders(
      await this.matchService.startCampaignMatch(user, campainMatchId ?? legacyCampainId),
    );
  }

  /** logic.md 1.11 LG14: the user's fixture of the current round. */
  @Post("league/start")
  async startLeague(@CurrentUser() user: AuthUser, @Body("fixtureId") fixtureId?: number) {
    return withoutCoachOrders(await this.matchService.startLeagueMatch(user, fixtureId));
  }

  /** logic.md 7.8 IA: `instructions` is the asking coach's own side only. */
  @Get(":matchId")
  async getById(@Param("matchId") matchId: number, @CurrentUser() user: AuthUser) {
    return this.matchService.getById(matchId, user);
  }

  @Post(":matchId/next-tick")
  async getNextTick(@Param("matchId") matchId: number) {
    const result = await this.matchService.stepNextTick(matchId);
    // logic.md 7.10 YD5: what each coach is told goes to him alone (socket, GET).
    return {
      ...result,
      coachMessages: undefined,
      snapshot: toClientMatchSnapshot(result.snapshot),
    };
  }

  /**
   * plan.md 2.1: coach command {type, payload}, queued and applied when due
   * (the next tick for "tactics"). Same as the match:command socket message.
   * logic.md 7.10: {type: "formation", payload: {formation: "4-4-2"}} and
   * {type: "shout", payload: {shout: "push_up" | "keep_ball" | "press_now"}}.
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

  /**
   * logic.md 7.9 LA3: takes back a substitution that is still waiting for a
   * stoppage. One already applied cannot be undone (404 command_not_found).
   */
  @Delete(":matchId/commands/:commandId")
  async cancelCommand(
    @Param("matchId") matchId: number,
    @Param("commandId") commandId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.matchService.cancelCommand(matchId, user, commandId);
  }

  /**
   * logic.md 7.9 LA: alias of a "substitution" command. Body
   * `{ offUserPlayerId, onUserPlayerId }`: applied at the next stoppage; or
   * `{ assistant: true | false }`: the assistant makes the side's substitutions.
   */
  @Post(":matchId/substitutions")
  async submitSubstitution(
    @Param("matchId") matchId: number,
    @CurrentUser() user: AuthUser,
    @Body() body: Record<string, unknown>,
  ) {
    return this.matchService.submitSubstitution(matchId, user, body);
  }

  @Post(":matchId/auto-tick/start")
  async startAutoTick(@Param("matchId") matchId: number) {
    return this.matchService.startAutoTick(matchId);
  }

  @Post(":matchId/auto-tick/stop")
  async stopAutoTick(@Param("matchId") matchId: number) {
    return this.matchService.stopAutoTick(matchId);
  }

  /** logic.md 21.4 TD5: body `{ speed: 1 | 2 }`; everybody in the match room gets `match:playback`. */
  @Post(":matchId/speed")
  async setPlaybackSpeed(
    @Param("matchId") matchId: number,
    @CurrentUser() user: AuthUser,
    @Body("speed") speed: unknown,
  ) {
    return this.matchService.setPlaybackSpeed(matchId, user, speed);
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

  /**
   * logic.md 7.8 PI9: alias of an "instructions" command. Body
   * `{ userPlayerId, instructions }` replaces every instruction of one player
   * on the pitch from the next tick (null or {} clears them); the team's saved
   * instructions are not changed.
   */
  @Patch(":matchId/instructions")
  async updateInstructions(
    @Param("matchId") matchId: number,
    @CurrentUser() user: AuthUser,
    @Body() body: Record<string, unknown>,
  ) {
    return this.matchService.updateInstructions(matchId, user, body);
  }

  @Post(":matchId/reset")
  async resetMatch(@Param("matchId") matchId: number) {
    return withoutCoachOrders(await this.matchService.resetMatch(matchId));
  }
}
