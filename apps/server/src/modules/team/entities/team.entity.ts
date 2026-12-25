import { Column, Entity, JoinColumn, ManyToOne, OneToMany, PrimaryGeneratedColumn } from "typeorm";
import { ETeamFormation } from "../enums/team-formation.enum";
import { ETeamType } from "../enums/team-type.enum";
import { UserEntity } from "src/modules/user/entities/user.entity";
import { TeamFormationEntity } from "./team-formatition.entity";
import { AbstractEntity } from "src/database/database.abjact";
import { CampainEntity } from "src/modules/campain/entities/campain.entity";
import { CampainMatchEntity } from "src/modules/campain/entities/campain-match.entity";
import type { CoachPlayStyle, TeamMentality, TeamPlayStyle } from "../team-tactics";
import type { TeamKits } from "../team-kit.util";
import type { TeamPlayerInstructions } from "../player-instructions";

@Entity("teams")
export class TeamEntity extends AbstractEntity {
  @PrimaryGeneratedColumn({ type: "int", unsigned: true })
  id: number;

  @Column({ name: "user_id", type: "int", unsigned: true, nullable: true })
  userId!: number;

  @Column({ name: "team_name", type: "varchar", length: 191 })
  teamName!: string;

  @Column({ name: "img_url", type: "varchar", length: 512, nullable: true })
  imgUrl!: string;

  /**
   * logic.md 1.9 OB7: the manager (player's) name; story {hlv}. Migration 1788182400000.
   * NULL = a team older than the set-up screen: read it through resolveManagerName.
   */
  @Column({ name: "manager_name", type: "varchar", length: 64, nullable: true })
  managerName!: string | null;

  @Column({ name: "formation", type: "enum", enum: ETeamFormation })
  formation: ETeamFormation;

  @Column({ name: "pass_ratio", type: "double", default: 0 })
  passRatio: number;

  @Column({ name: "shot_ratio", type: "double", default: 0 })
  shotRatio: number;

  @Column({ name: "pressure", type: "int", default: 50, unsigned: true })
  pressure: number;

  @Column({ name: "mentality", type: "varchar", length: 32, default: "balanced" })
  mentality: TeamMentality;

  @Column({ name: "defensive_width", type: "tinyint", unsigned: true, default: 5 })
  defensiveWidth: number;

  @Column({ name: "defensive_depth", type: "tinyint", unsigned: true, default: 5 })
  defensiveDepth: number;

  @Column({ name: "build_up_play", type: "varchar", length: 32, default: "balanced" })
  buildUpPlay: TeamPlayStyle;

  @Column({ name: "chance_creation", type: "varchar", length: 32, default: "balanced" })
  chanceCreation: TeamPlayStyle;

  @Column({ name: "attacking_width", type: "tinyint", unsigned: true, default: 5 })
  attackingWidth: number;

  @Column({ name: "players_in_box", type: "tinyint", unsigned: true, default: 5 })
  playersInBox: number;

  @Column({ name: "corners", type: "tinyint", unsigned: true, default: 3 })
  corners: number;

  @Column({ name: "free_kicks", type: "tinyint", unsigned: true, default: 3 })
  freeKicks: number;

  /** logic.md 7.7 PS1: the coach's play style; NULL = never picked (plays as before). */
  @Column({ name: "play_style", type: "varchar", length: 32, nullable: true })
  playStyle!: CoachPlayStyle | null;

  /** logic.md 6.6 KT2: home and away kit; NULL = never saved (default kits, KT3). Migration 1788441600000. */
  @Column({ name: "kits", type: "json", nullable: true })
  kits!: TeamKits | null;

  /**
   * logic.md 7.8 PI8: the coach's instructions per player, keyed by userPlayerId;
   * NULL = none (everyone plays as before). Migration 1788528000000.
   */
  @Column({ name: "player_instructions", type: "json", nullable: true })
  playerInstructions!: TeamPlayerInstructions | null;

  /**
   * logic.md 6.7 SG2: the bench the coach picked, by userPlayerId; NULL = never
   * picked (the server picks the bench of a match). Migration 1788787200000.
   */
  @Column({ name: "bench_player_ids", type: "json", nullable: true })
  benchPlayerIds!: number[] | null;

  @Column({ name: "rank_point", type: "int", default: 0 })
  rankPoint: number;

  @Column({ type: "int", default: 360000000 })
  budget: number;

  @Column({
    name: "type",
    type: "enum",
    enum: ETeamType,
    default: ETeamType.BOT,
  })
  type!: ETeamType;

  @ManyToOne(() => UserEntity, (user) => user.teams, { onDelete: "CASCADE" })
  @JoinColumn({ name: "user_id" })
  user: UserEntity;

  @OneToMany(() => TeamFormationEntity, (formation) => formation.team)
  teamFormations: TeamFormationEntity[];

  @OneToMany(() => CampainEntity, (campain) => campain.team)
  campains: CampainEntity[];

  @OneToMany(() => CampainMatchEntity, (campainMatch) => campainMatch.competitor)
  campainMatches: CampainMatchEntity[];
}
