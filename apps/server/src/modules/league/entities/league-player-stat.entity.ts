import { Column, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from "typeorm";
import { AbstractEntity } from "src/database/database.abjact";
import { LeagueClubEntity } from "./league-club.entity";
import { LeagueSeasonEntity } from "./league-season.entity";

/** logic.md 1.11 LG11: goals and assists of a player in a season; no row before his first one. */
@Index("UQ_league_player_stats_season_player", ["seasonId", "playerId"], { unique: true })
@Entity("league_player_stats")
export class LeaguePlayerStatEntity extends AbstractEntity {
  @PrimaryGeneratedColumn({ type: "int", unsigned: true })
  id: number;

  @Column({ name: "season_id", type: "int", unsigned: true })
  seasonId: number;

  @Column({ name: "club_id", type: "int", unsigned: true })
  clubId: number;

  /** user_players.id, or the reserved id of a generated player (1.7 T5). */
  @Column({ name: "player_id", type: "int", unsigned: true })
  playerId: number;

  @Column({ name: "name", type: "varchar", length: 191 })
  name: string;

  @Column({ name: "goals", type: "smallint", unsigned: true, default: 0 })
  goals: number;

  @Column({ name: "assists", type: "smallint", unsigned: true, default: 0 })
  assists: number;

  @ManyToOne(() => LeagueSeasonEntity, { onDelete: "CASCADE" })
  @JoinColumn({ name: "season_id" })
  season: LeagueSeasonEntity;

  @ManyToOne(() => LeagueClubEntity, { onDelete: "CASCADE" })
  @JoinColumn({ name: "club_id" })
  club: LeagueClubEntity;
}
