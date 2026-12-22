/** How a skill looks on the match screen: its icon, its two-letter code, its colour. */
import { EPlayerSkill, SKILL_META } from '@/enums/skill';
import { BRAND_MARK_SOURCE, skillIconSource, type ImageSource } from '@/lib/referenceImage';

/** Power skills burn cyan; finesse skills are white. */
export type SkillTone = 'cyan' | 'white';

const POWER_SKILLS: ReadonlySet<number> = new Set([
  EPlayerSkill.SHOOT_THUNDER,
  EPlayerSkill.TANK_TACKLE,
  EPlayerSkill.KAISER_SHOT,
]);

const FINESSE_SKILLS: ReadonlySet<number> = new Set([
  EPlayerSkill.DRIBBLE_MAGIC,
  EPlayerSkill.LIGHTNING_DRIBBLE,
  EPlayerSkill.EAGLE_EYE,
]);

/** The announcement over the pitch: cyan for Thunder, Tank and Kaiser, white for the rest. */
export function skillAnnounceTone(skill: number | null | undefined): SkillTone {
  return POWER_SKILLS.has(Number(skill)) ? 'cyan' : 'white';
}

/** The charge on the player and the ball: white for Magic, Lightning and Eagle Eye, cyan for the rest. */
export function skillCastTone(skill: number | null | undefined): SkillTone {
  return FINESSE_SKILLS.has(Number(skill)) ? 'white' : 'cyan';
}

export function skillCode(skill: number) {
  if (skill === EPlayerSkill.SHOOT_THUNDER) return 'TS';
  if (skill === EPlayerSkill.DRIBBLE_MAGIC) return 'MD';
  if (skill === EPlayerSkill.TANK_TACKLE) return 'TT';
  if (skill === EPlayerSkill.LIGHTNING_DRIBBLE) return 'LD';
  if (skill === EPlayerSkill.KAISER_SHOT) return 'KS';
  if (skill === EPlayerSkill.EAGLE_EYE) return 'EE';
  if (skill === EPlayerSkill.IRON_GRIP) return 'IG';
  if (skill === EPlayerSkill.ARC_CROSS) return 'AC';
  if (skill === EPlayerSkill.CRESCENT_SHOT) return 'CS';
  return 'SK';
}

/** "thunder-shot" for a skill number, from the path the web uses for its icon. */
export function skillSlug(skill: number | null | undefined): string | null {
  if (!skill || !(skill in SKILL_META)) return null;
  const match = /([^/]+)\.(?:svg|png)$/i.exec(SKILL_META[skill as EPlayerSkill].image);
  return match ? match[1] : null;
}

/** The bundled icon of a skill; the club mark when the skill is unknown. */
export function skillIcon(skill: number | null | undefined, slug?: string | null): ImageSource {
  const name = slug || skillSlug(skill);
  return (name ? skillIconSource(name) : null) ?? BRAND_MARK_SOURCE;
}
