import { Column, Entity, JoinColumn, ManyToOne, OneToMany, PrimaryGeneratedColumn } from "typeorm";
import { AbstractEntity } from "src/database/database.abjact";
import { ECampainType } from "src/modules/campain/enum/campain-type.enum";
import { TeamEntity } from "src/modules/team/entities/team.entity";
import { CampainMatchEntity } from "./campain-match.entity";

export type CampainMode = "normal" | "tour" | "story";

@Entity("campains")
export class CampainEntity extends AbstractEntity {
  @PrimaryGeneratedColumn({ type: "int", unsigned: true })
  id: number;

  @Column({
    name: "type",
    type: "enum",
    enum: ECampainType,
    default: ECampainType.NORMAL,
  })
  type: ECampainType;

  @Column({ name: "level", type: "int" })
  level: number;

  @Column({ name: "team_id", type: "int", unsigned: true })
  teamId: number;

  /**
   * logic.md 1.7 / 1.8: "normal" (the old 10-stage campaign), "tour" (one
   * country of the friendly tour) or "story" (one chapter). VARCHAR on purpose:
   * an ENUM change crashes the dev server's synchronize.
   */
  @Column({ name: "mode", type: "varchar", length: 16, default: "normal" })
  mode: CampainMode;

  /** Tour: the country (countries.id). */
  @Column({ name: "country_id", type: "int", unsigned: true, nullable: true })
  countryId: number | null;

  /** Story: the chapter key from story.md. */
  @Column({ name: "chapter_key", type: "varchar", length: 64, nullable: true })
  chapterKey: string | null;

  @ManyToOne(() => TeamEntity, (team) => team.campains, { onDelete: "CASCADE" })
  @JoinColumn({ name: "team_id" })
  team: TeamEntity;

  @OneToMany(() => CampainMatchEntity, (match) => match.campain)
  campainMatches: CampainMatchEntity[];
}
