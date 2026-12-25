import { Column, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from "typeorm";
import { AbstractEntity } from "src/database/database.abjact";
import { TeamEntity } from "src/modules/team/entities/team.entity";
import { LeagueSeasonEntity } from "./league-season.entity";

/**
 * logic.md 1.11 LG11: a club of a season with its row of the table. The row is
 * counted again from the results after every round (LG4), never added to.
 */
@Index("UQ_league_clubs_season_team", ["seasonId", "teamId"], { unique: true })
@Entity("league_clubs")
export class LeagueClubEntity extends AbstractEntity {
  @PrimaryGeneratedColumn({ type: "int", unsigned: true })
  id: number;

  @Column({ name: "season_id", type: "int", unsigned: true })
  seasonId: number;

  @Column({ name: "team_id", type: "int", unsigned: true })
  teamId: number;

  @Column({ name: "is_user", type: "boolean", default: false })
  isUser: boolean;

  /** Average OVR of the XI of a generated club; NULL for the user's. */
  @Column({ name: "rating", type: "float", nullable: true })
  rating: number | null;

  @Column({ name: "table_rank", type: "tinyint", unsigned: true, default: 0 })
  rank: number;

  @Column({ name: "played", type: "tinyint", unsigned: true, default: 0 })
  played: number;

  @Column({ name: "won", type: "tinyint", unsigned: true, default: 0 })
  won: number;

  @Column({ name: "drawn", type: "tinyint", unsigned: true, default: 0 })
  drawn: number;

  @Column({ name: "lost", type: "tinyint", unsigned: true, default: 0 })
  lost: number;

  @Column({ name: "goals_for", type: "smallint", unsigned: true, default: 0 })
  goalsFor: number;

  @Column({ name: "goals_against", type: "smallint", unsigned: true, default: 0 })
  goalsAgainst: number;

  @Column({ name: "points", type: "smallint", unsigned: true, default: 0 })
  points: number;

  @ManyToOne(() => LeagueSeasonEntity, { onDelete: "CASCADE" })
  @JoinColumn({ name: "season_id" })
  season: LeagueSeasonEntity;

  @ManyToOne(() => TeamEntity, { onDelete: "CASCADE" })
  @JoinColumn({ name: "team_id" })
  team: TeamEntity;
}
