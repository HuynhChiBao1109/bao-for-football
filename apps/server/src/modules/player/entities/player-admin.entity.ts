import {
  Column,
  Entity,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
  Unique,
} from "typeorm";
import { EPlayerBody } from "../enum/player-body.enum";
import { IsEnum } from "class-validator";
import { EPlayerSkill } from "../enum/player-skill.enum";
import { EPlayerSeason } from "../enum/player-season.enum";
import { ClubEntity } from "../../reference/entities/club.entity";
import { CountryEntity } from "../../reference/entities/country.entity";
import { AbstractEntity } from "src/database/database.abjact";
import { PlayerPositionFormat } from "../types/player-position-format.type";

@Entity("players")
@Unique(["name", "season"])
export class PlayerEntity extends AbstractEntity {
  @PrimaryGeneratedColumn({ type: "int", unsigned: true })
  id: number;

  @Column({ type: "varchar", length: 191 })
  name: string;

  @Column({ name: "slug", type: "varchar", length: 191, nullable: true })
  slug: string | null;

  /**
   * logic.md 6.5: the footballer behind the card. Versions of the same player
   * (another season, "… Legend") share it and cannot be in one matchday squad.
   * NULL = derived from the name (player-identity.util.ts).
   */
  @Column({ name: "identity_key", type: "varchar", length: 120, nullable: true })
  identityKey: string | null;

  @Column({
    name: "season",
    type: "enum",
    enum: EPlayerSeason,
  })
  @IsEnum(EPlayerSeason)
  season: EPlayerSeason;

  @Column({
    name: "country_id",
    type: "int",
    unsigned: true,
  })
  countryId: number | null;

  @Column({ name: "club_id", type: "int", unsigned: true, nullable: true })
  clubId: number | null;

  @Column({ name: "height", type: "int", default: 180 })
  height!: number;

  @Column({
    name: "body_type",
    type: "enum",
    enum: EPlayerBody,
    default: EPlayerBody.NORMAL,
  })
  bodyType: EPlayerBody;

  // logic.md 5.0. Renamed from pass, long_pass, shoot by migration
  // 1787491200000-RenamePlayerStatColumns (plan.md 11.3).
  @Column({ name: "low_pass", type: "int", default: 75 })
  lowPass: number;

  @Column({ name: "lofted_pass", type: "int", default: 75 })
  loftedPass: number;

  @Column({ name: "vision", type: "int", default: 75 })
  vision: number;

  @Column({ name: "finish", type: "int", default: 75 })
  finish: number;

  // Nullable: older rows have no value yet. Read through resolveHeading,
  // resolveJumping and resolveKickingPower (player-stats.util.ts).
  @Column({ name: "heading", type: "int", nullable: true })
  heading: number | null;

  @Column({ name: "jumping", type: "int", nullable: true })
  jumping: number | null;

  @Column({ name: "kicking_power", type: "int", nullable: true })
  kickingPower: number | null;

  // logic.md 5.0 / 25.27: reading the game with and without the ball. Nullable like the
  // stats above; read through resolveAttackAwareness / resolveDefenseAwareness.
  @Column({ name: "attack_awareness", type: "int", nullable: true })
  attackAwareness: number | null;

  @Column({ name: "defense_awareness", type: "int", nullable: true })
  defenseAwareness: number | null;

  // logic.md 5.0 / 25.66 / 25.67. NULL = derived from the position and the other stats:
  // resolveDefensiveEngagement / resolveAggression / resolveSetPieceTaking.
  @Column({ name: "defensive_engagement", type: "int", nullable: true })
  defensiveEngagement: number | null;

  @Column({ name: "aggression", type: "int", nullable: true })
  aggression: number | null;

  @Column({ name: "set_piece_taking", type: "int", nullable: true })
  setPieceTaking: number | null;

  /** logic.md 25.38: "left" | "right"; NULL = derived (resolvePreferredFoot). VARCHAR, not ENUM. */
  @Column({ name: "preferred_foot", type: "varchar", length: 5, nullable: true })
  preferredFoot: string | null;

  /** logic.md 25.38: weak-foot level 1–5; NULL = derived (resolveWeakFoot). */
  @Column({ name: "weak_foot", type: "int", nullable: true })
  weakFoot: number | null;

  /** logic.md 5.0: display only, never used by the engine, OVR or EXP. NULL = derived. */
  @Column({ name: "age", type: "int", nullable: true })
  age: number | null;

  /**
   * logic.md 5.10 ST1: the card's player style (player-style.util.ts key, or
   * "none"); NULL = derived (resolveTemplatePlayStyle). VARCHAR, not ENUM.
   * Not the coach's team play style (`teams.play_style`, 7.7).
   */
  @Column({ name: "play_style", type: "varchar", length: 32, nullable: true })
  playStyle: string | null;

  @Column({ name: "tackle", type: "int", default: 75 })
  tackle: number;

  @Column({ name: "balance", type: "int", default: 75 })
  balance: number;

  @Column({ name: "dribbling", type: "int", default: 75 })
  dribbling: number;

  @Column({ name: "acceleration", type: "int", default: 75 })
  acceleration: number;

  @Column({ name: "speed", type: "int", default: 75 })
  speed: number;

  @Column({ name: "stamina", type: "int", default: 75 })
  stamina: number;

  @Column({ name: "gk_keeping", type: "int", default: 75 })
  gkKeeping: number;

  @Column({ name: "gk_reflex", type: "int", default: 75 })
  gkReflex: number;

  @Column({ name: "gk_diving", type: "int", default: 75 })
  gkDiving: number;

  @Column({ name: "gk_reach", type: "int", default: 75 })
  gkReach: number;

  @Column({ name: "positions", type: "json" })
  positions: PlayerPositionFormat[];

  @ManyToOne(() => CountryEntity, { nullable: true })
  @JoinColumn({ name: "country_id" })
  country: CountryEntity | null;

  @ManyToOne(() => ClubEntity, { nullable: true })
  @JoinColumn({ name: "club_id" })
  club: ClubEntity | null;

  @OneToMany(() => PlayerSkillEntity, (skill) => skill.player, {
    cascade: true,
  })
  skills: PlayerSkillEntity[];
}

@Entity("player_skills")
@Unique(["playerId", "skill"])
export class PlayerSkillEntity extends AbstractEntity {
  @PrimaryGeneratedColumn({ type: "int", unsigned: true })
  id: number;

  @Column({ name: "player_id", type: "int", unsigned: true })
  playerId: number;

  @Column({
    name: "skill",
    type: "enum",
    enum: EPlayerSkill,
  })
  @IsEnum(EPlayerSkill)
  skill: EPlayerSkill;

  @Column({ name: "slug", type: "varchar", length: 191, nullable: true })
  slug: string | null;

  @ManyToOne(() => PlayerEntity, (player) => player.skills, {
    onDelete: "CASCADE",
  })
  @JoinColumn({ name: "player_id" })
  player: PlayerEntity;
}
