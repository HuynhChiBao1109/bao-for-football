import { Column, Entity, Index, PrimaryGeneratedColumn } from "typeorm";
import { AbstractEntity } from "src/database/database.abjact";
import type { CoachPlayStyle } from "../../team/team-tactics";

/** logic.md 1.7 T5 / 1.8 S4: what the generated roster is built from. */
export type GeneratedTeamSpec = {
  /** Team average around which stats are generated (sim-roster level). */
  strength: number;
  /** Country slug for player names (countries.slug). */
  countrySlug: string | null;
  /** "4-3-3" style; null lets the seed choose. */
  formation: string | null;
  /** Template player names (players.name) placed in their own positions. */
  stars: string[];
  /** logic.md 1.8 S10: story-only stars written in story.md (```sao blocks). */
  customStars?: StoryCustomStar[];
  /** logic.md 1.8 S17: ordinary players of the team who have a name in the story. */
  namedPlayers?: StoryNamedPlayer[];
  /**
   * logic.md 1.7 T8 / 7.7 PS13: the opponent coach's play style, picked from
   * the seed (pickGeneratedCoachStyle). Missing on specs saved before it.
   */
  coachStyle?: CoachPlayStyle | null;
  /**
   * logic.md 1.11 LG9: clubs.slug of a default club; the team is then its own 20
   * template players and nothing is generated.
   */
  starterClub?: string;
};

/** logic.md 1.8 S17: only the name is his own; stats are the team's, no skill, no star card. */
export type StoryNamedPlayer = { name: string; position: string };

/** logic.md 1.8 S10: a star of a story opponent, defined in story.md. */
export type StoryCustomStar = {
  name: string;
  /** GK, CB, LB, RB, CDM, CM, CAM, LM, RM, LW, RW or ST. */
  position: string;
  /** 30–99: the level his stats are generated at. */
  strength: number;
  /** EPlayerSkill value, or null. */
  skill: number | null;
  skillSlug: string | null;
  /** One line shown on the kickoff star card. */
  intro: string;
};

/**
 * logic.md 1.7 T5: an opponent of the tour or of a story stage. The team is an
 * ordinary BOT `teams` row without owner; its players are generated when the
 * match starts, from `seed` and `spec`, so no rows go into the shared
 * `players` / `user_players` tables.
 */
@Index("UQ_generated_teams_key", ["key"], { unique: true })
@Index("UQ_generated_teams_team", ["teamId"], { unique: true })
@Entity("generated_teams")
export class GeneratedTeamEntity extends AbstractEntity {
  @PrimaryGeneratedColumn({ type: "int", unsigned: true })
  id: number;

  /** "tour:vietnam:3", "story:chuong-1/man-2" or "league:5:12", "league:6:iron-lions". */
  @Column({ name: "key", type: "varchar", length: 96 })
  key: string;

  @Column({ name: "team_id", type: "int", unsigned: true })
  teamId: number;

  /** "tour", "story" or "league". */
  @Column({ name: "kind", type: "varchar", length: 16 })
  kind: string;

  @Column({ name: "country_id", type: "int", unsigned: true, nullable: true })
  countryId: number | null;

  @Column({ name: "strength", type: "int", unsigned: true })
  strength: number;

  @Column({ name: "seed", type: "int", unsigned: true })
  seed: number;

  @Column({ name: "spec", type: "json", nullable: true })
  spec: GeneratedTeamSpec | null;
}
