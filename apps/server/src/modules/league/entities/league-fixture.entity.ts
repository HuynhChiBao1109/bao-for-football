import { Column, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from "typeorm";
import { AbstractEntity } from "src/database/database.abjact";
import { MatchEntity } from "src/modules/match/entities/match.entity";
import type { LeagueGoal } from "../league-match.util";
import { LeagueClubEntity } from "./league-club.entity";
import { LeagueSeasonEntity } from "./league-season.entity";

/** logic.md 1.11 LG2, LG11: a match of a season; the scores are NULL until it is played. */
@Index("IDX_league_fixtures_season_round", ["seasonId", "round"])
@Index("UQ_league_fixtures_match", ["matchId"], { unique: true })
@Entity("league_fixtures")
export class LeagueFixtureEntity extends AbstractEntity {
  @PrimaryGeneratedColumn({ type: "int", unsigned: true })
  id: number;

  @Column({ name: "season_id", type: "int", unsigned: true })
  seasonId: number;

  @Column({ name: "round", type: "tinyint", unsigned: true })
  round: number;

  @Column({ name: "home_club_id", type: "int", unsigned: true })
  homeClubId: number;

  @Column({ name: "away_club_id", type: "int", unsigned: true })
  awayClubId: number;

  @Column({ name: "home_score", type: "tinyint", unsigned: true, nullable: true })
  homeScore: number | null;

  @Column({ name: "away_score", type: "tinyint", unsigned: true, nullable: true })
  awayScore: number | null;

  /** Who scored and who set it up, in order. */
  @Column({ name: "goals", type: "json", nullable: true })
  goals: LeagueGoal[] | null;

  /** The engine match, only for the user's own fixtures. */
  @Column({ name: "match_id", type: "int", unsigned: true, nullable: true })
  matchId: number | null;

  @ManyToOne(() => LeagueSeasonEntity, { onDelete: "CASCADE" })
  @JoinColumn({ name: "season_id" })
  season: LeagueSeasonEntity;

  @ManyToOne(() => LeagueClubEntity, { onDelete: "CASCADE" })
  @JoinColumn({ name: "home_club_id" })
  homeClub: LeagueClubEntity;

  @ManyToOne(() => LeagueClubEntity, { onDelete: "CASCADE" })
  @JoinColumn({ name: "away_club_id" })
  awayClub: LeagueClubEntity;

  @ManyToOne(() => MatchEntity, { nullable: true, onDelete: "SET NULL" })
  @JoinColumn({ name: "match_id" })
  match: MatchEntity | null;
}
