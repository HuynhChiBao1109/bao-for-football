import { AbstractEntity } from "src/database/database.abjact";
import { Column, Entity, Index, PrimaryGeneratedColumn } from "typeorm";

/**
 * logic.md 5.8: one row per player per finished run of a match. The unique key
 * makes sure a run is never awarded twice; the rows also feed the result screen.
 */
@Index("UQ_match_exp_awards_run_player", ["matchId", "runId", "userPlayerId"], { unique: true })
@Entity("match_exp_awards")
export class MatchExpAwardEntity extends AbstractEntity {
  @PrimaryGeneratedColumn({ type: "int", unsigned: true })
  id: number;

  @Column({ name: "match_id", type: "int", unsigned: true })
  matchId: number;

  /** The match's simulationRunId: a replayed stage is a new run. */
  @Column({ name: "run_id", type: "varchar", length: 64 })
  runId: string;

  @Column({ name: "user_player_id", type: "int", unsigned: true })
  userPlayerId: number;

  @Column({ name: "team_id", type: "int", unsigned: true })
  teamId: number;

  @Column({ name: "exp_gained", type: "int", default: 0 })
  expGained: number;

  @Column({ name: "level_before", type: "int", default: 1 })
  levelBefore: number;

  @Column({ name: "level_after", type: "int", default: 1 })
  levelAfter: number;

  /** Engine stat points gained in this award (only when he levelled up). */
  @Column({ name: "stat_gains", type: "json", nullable: true })
  statGains: Partial<Record<string, number>> | null;
}
