import { Column, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from "typeorm";
import { AbstractEntity } from "src/database/database.abjact";
import { TeamEntity } from "src/modules/team/entities/team.entity";
import type { LeagueDivision, LeagueOutcome } from "../league.config";

export type LeagueSeasonStatus = "active" | "finished";

/** logic.md 1.11 LG11: one season of a user's club in one division. */
@Index("UQ_league_seasons_team_number", ["teamId", "number"], { unique: true })
@Entity("league_seasons")
export class LeagueSeasonEntity extends AbstractEntity {
  @PrimaryGeneratedColumn({ type: "int", unsigned: true })
  id: number;

  @Column({ name: "team_id", type: "int", unsigned: true })
  teamId: number;

  /** 1 for the club's first season. */
  @Column({ name: "number", type: "int", unsigned: true })
  number: number;

  /** 5 = the lowest division, 0 = the elite division. */
  @Column({ name: "division", type: "tinyint", unsigned: true })
  division: LeagueDivision;

  /** Draws the fixtures, the lots and the matches of the generated clubs. */
  @Column({ name: "seed", type: "int", unsigned: true })
  seed: number;

  @Column({ name: "status", type: "varchar", length: 16, default: "active" })
  status: LeagueSeasonStatus;

  /** The round to play next; stays at the last one when the season is over. */
  @Column({ name: "current_round", type: "tinyint", unsigned: true, default: 1 })
  currentRound: number;

  @Column({ name: "final_rank", type: "tinyint", unsigned: true, nullable: true })
  finalRank: number | null;

  @Column({ name: "outcome", type: "varchar", length: 16, nullable: true })
  outcome: LeagueOutcome | null;

  @ManyToOne(() => TeamEntity, { onDelete: "CASCADE" })
  @JoinColumn({ name: "team_id" })
  team: TeamEntity;
}
