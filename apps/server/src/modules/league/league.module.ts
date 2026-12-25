import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { CampainModule } from "../campain/campain.module";
import { GeneratedTeamEntity } from "../campain/entities/generated-team.entity";
import { MatchEntity } from "../match/entities/match.entity";
import { PlayerEntity } from "../player/entities/player-admin.entity";
import { TeamEntity } from "../team/entities/team.entity";
import { LeagueClubEntity } from "./entities/league-club.entity";
import { LeagueFixtureEntity } from "./entities/league-fixture.entity";
import { LeaguePlayerStatEntity } from "./entities/league-player-stat.entity";
import { LeagueSeasonEntity } from "./entities/league-season.entity";
import { LeagueController } from "./league.controller";
import { LeagueRepository } from "./league.repository";
import { LeagueService } from "./league.service";

/** logic.md 1.11. MatchModule uses LeagueService to start and to settle a match, never the other way round. */
@Module({
  imports: [
    CampainModule,
    TypeOrmModule.forFeature([
      LeagueSeasonEntity,
      LeagueClubEntity,
      LeagueFixtureEntity,
      LeaguePlayerStatEntity,
      TeamEntity,
      GeneratedTeamEntity,
      MatchEntity,
      PlayerEntity,
    ]),
  ],
  controllers: [LeagueController],
  providers: [LeagueService, LeagueRepository],
  exports: [LeagueService],
})
export class LeagueModule {}
