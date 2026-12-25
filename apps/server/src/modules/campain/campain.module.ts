import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { CampainEntity } from "./entities/campain.entity";
import { CampainMatchEntity } from "./entities/campain-match.entity";
import { TeamEntity } from "../team/entities/team.entity";
import { CampainRepository } from "./campain.respository";
import { CampainController } from "./campain.controller";
import { CampainService } from "./campain.service";
import { GameModesService } from "./game-modes.service";
import { ClubEntity } from "../reference/entities/club.entity";
import { CountryEntity } from "../reference/entities/country.entity";
import { GeneratedTeamEntity } from "./entities/generated-team.entity";

@Module({
  imports: [
    TypeOrmModule.forFeature([
      CampainEntity,
      CampainMatchEntity,
      TeamEntity,
      ClubEntity,
      CountryEntity,
      GeneratedTeamEntity,
    ]),
  ],
  controllers: [CampainController],
  providers: [CampainService, GameModesService, CampainRepository],
  exports: [CampainRepository],
})
export class CampainModule {}
