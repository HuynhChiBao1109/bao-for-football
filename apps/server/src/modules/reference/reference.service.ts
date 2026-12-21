import { Injectable } from "@nestjs/common";
import { IReferenceService } from "./interfaces/reference-service.interface";
import { ReferenceRepository } from "./reference.repository";
import { ClubEntity } from "./entities/club.entity";
import { LeagueEntity } from "./entities/league.entity";
import { CountryEntity } from "./entities/country.entity";
import { PlayerEntity } from "../player/entities/player-admin.entity";
import {
  resolveAttackAwareness,
  resolveDefenseAwareness,
  resolveHeading,
  resolveJumping,
  resolveAge,
  resolveKickingPower,
  resolvePreferredFoot,
  resolveWeakFoot,
} from "../player/player-stats.util";
import { computeOvr } from "../player/player-progress.util";

@Injectable()
export class ReferenceService implements IReferenceService {
  constructor(private readonly repository: ReferenceRepository) {}

  async getListClubByLeague(leagueId: number): Promise<ClubEntity[]> {
    return this.repository.getListClubByLeague(leagueId);
  }

  async getListLeague(): Promise<LeagueEntity[]> {
    return this.repository.getListLeague();
  }

  async getListLeagueByCountry(countryId: number): Promise<LeagueEntity[]> {
    return this.repository.getListLeagueByCountry(countryId);
  }

  async getListCountry(): Promise<CountryEntity[]> {
    return this.repository.getListCountry();
  }

  async getClubById(clubId: number): Promise<ClubEntity> {
    return this.repository.getClubById(clubId);
  }

  async getPlayersByClub(clubId: number): Promise<Array<PlayerEntity & { overall: number }>> {
    const players = await this.repository.getPlayersByClub(clubId);
    // Response only (never saved): older rows have NULL in these columns.
    return players.map((player) => {
      player.heading = resolveHeading(player);
      player.jumping = resolveJumping(player);
      player.kickingPower = resolveKickingPower(player);
      player.attackAwareness = resolveAttackAwareness(player);
      player.defenseAwareness = resolveDefenseAwareness(player);
      // logic.md 25.38 feet and the display-only age (5.0).
      player.preferredFoot = resolvePreferredFoot(player);
      player.weakFoot = resolveWeakFoot(player);
      player.age = resolveAge(player);
      // logic.md 5.8: the same position OVR the club page shows and levels raise by 10.
      return Object.assign(player, {
        overall: Math.round(computeOvr(player, player.positions?.[0]?.position)),
      });
    });
  }
}
