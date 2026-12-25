import { AbstractEntity } from "src/database/database.abjact";
import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
  Unique,
} from "typeorm";
import { EPlayerSkill } from "../enum/player-skill.enum";
import { UserEntity } from "src/modules/user/entities/user.entity";
import { PlayerPositionFormat } from "../types/player-position-format.type";

// logic.md 6.6 SN1: one number per owner. shirt_number first, so MySQL keeps its own user_id index.
@Index("UQ_user_players_shirt_number", ["shirtNumber", "userId"], { unique: true })
@Entity("user_players")
export class UserPlayerEntity extends AbstractEntity {
  @PrimaryGeneratedColumn({ type: "int", unsigned: true })
  id: number;

  @Column({ name: "user_id", type: "int", unsigned: true })
  userId: number;

  @Column({ name: "player_id", type: "int", unsigned: true })
  playerId: number;

  /** logic.md 5.8: total EXP; stops counting at the max level. */
  @Column({ type: "int", default: 0 })
  exp: number;

  /** logic.md 5.8: the level whose stat growth has been applied (1–30). */
  @Column({ type: "int", default: 1 })
  level: number;

  /**
   * logic.md 5.8 G6: points gained by levelling, per engine stat key (finish,
   * speed, gkReflex…). Stored on the owned copy, never on the shared template.
   * JSON so a new stat needs no migration; it is always read with this row.
   */
  @Column({ name: "stat_growth", type: "json", nullable: true })
  statGrowth: Partial<Record<string, number>> | null;

  @Column({ name: "bonus_attack", type: "int", default: 0 })
  bonusAttack: number;

  @Column({ name: "bonus_defense", type: "int", default: 0 })
  bonusDefense: number;

  @Column({ name: "bonus_agility", type: "int", default: 0 })
  bonusAgility: number;

  @Column({ name: "bonus_pass", type: "int", default: 0 })
  bonusPass: number;

  @Column({ name: "bonus_goalkeeping", type: "int", default: 0 })
  bonusGoalkeeping: number;

  @Column({ name: "positions", type: "json" })
  positions: PlayerPositionFormat[];

  /**
   * logic.md 6.6 SN1: shirt number 1–99, unique among the owner's players.
   * NULL = none yet (only left when the owner has more than 99 players).
   * Migration 1788441600000.
   */
  @Column({ name: "shirt_number", type: "tinyint", unsigned: true, nullable: true })
  shirtNumber: number | null;

  /** logic.md 22.2 TK6: his totals over every finished match, added with the EXP of the match. */
  @Column({ type: "int", unsigned: true, default: 0 })
  goals: number;

  /** TK8: matches he was named in, the starting XI or the bench, whether he came on or not. */
  @Column({ type: "int", unsigned: true, default: 0 })
  matches: number;

  @Column({ type: "int", unsigned: true, default: 0 })
  assists: number;

  /** Passes played, completed or not. */
  @Column({ type: "int", unsigned: true, default: 0 })
  passes: number;

  @Column({ name: "passes_completed", type: "int", unsigned: true, default: 0 })
  passesCompleted: number;

  /** Men he went past with the ball. */
  @Column({ type: "int", unsigned: true, default: 0 })
  dribbles: number;

  @OneToMany(() => UserPlayerSkillEntity, (skill) => skill.userPlayer)
  skills: UserPlayerSkillEntity[];

  @ManyToOne(() => UserEntity, (user) => user.id, { onDelete: "CASCADE" })
  @JoinColumn({ name: "user_id" })
  user: UserEntity;
}

/** logic.md 22.2 TK6: his match totals, or what one match adds to them. */
export type PlayerMatchTotals = Pick<
  UserPlayerEntity,
  "matches" | "goals" | "assists" | "passes" | "passesCompleted" | "dribbles"
>;

@Entity("user_player_skills")
@Unique(["userPlayerId", "skill"])
export class UserPlayerSkillEntity extends AbstractEntity {
  @PrimaryGeneratedColumn({ type: "int", unsigned: true })
  id: number;

  @Column({ name: "user_player_id", type: "int", unsigned: true })
  userPlayerId: number;

  @Column({ name: "skill", type: "enum", enum: EPlayerSkill })
  skill: EPlayerSkill;

  @ManyToOne(() => UserPlayerEntity, (player) => player.skills, {
    onDelete: "CASCADE",
  })
  @JoinColumn({ name: "user_player_id" })
  userPlayer: UserPlayerEntity;
}
