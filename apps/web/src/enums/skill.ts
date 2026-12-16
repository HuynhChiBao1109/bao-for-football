export const EPlayerSkill = {
  SHOOT_THUNDER: 1,
  DRIBBLE_MAGIC: 2,
  TANK_TACKLE: 3,
  LIGHTNING_DRIBBLE: 4,
  KAISER_SHOT: 5,
  EAGLE_EYE: 6,
} as const;

export type EPlayerSkill = (typeof EPlayerSkill)[keyof typeof EPlayerSkill];

export const SKILL_META: Record<
  EPlayerSkill,
  { name: string; image: string }
> = {
  [EPlayerSkill.SHOOT_THUNDER]: {
    name: 'Thunder Shot',
    image: '/skills/icons/thunder-shot.svg',
  },
  [EPlayerSkill.DRIBBLE_MAGIC]: {
    name: 'Magic Dribble',
    image: '/skills/icons/magic-dribble.svg',
  },
  [EPlayerSkill.TANK_TACKLE]: {
    name: 'Tank Tackle',
    image: '/skills/icons/tank-tackle.svg',
  },
  [EPlayerSkill.LIGHTNING_DRIBBLE]: {
    name: 'Lightning Dribble',
    image: '/skills/icons/lightning-dribble.svg',
  },
  [EPlayerSkill.KAISER_SHOT]: {
    name: 'Kaiser Shot',
    image: '/skills/icons/kaiser-shot.svg',
  },
  [EPlayerSkill.EAGLE_EYE]: {
    name: 'Eagle Eye',
    image: '/skills/icons/eagle-eye.svg',
  },
};

export function skillImage(skill?: number | null) {
  if (skill && skill in SKILL_META) {
    return SKILL_META[skill as EPlayerSkill].image;
  }
  return '/app/redlock-mark.svg';
}

export function skillName(skill?: number | null) {
  if (skill && skill in SKILL_META) {
    return SKILL_META[skill as EPlayerSkill].name;
  }
  return null;
}
