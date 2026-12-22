export const EPlayerSkill = {
  SHOOT_THUNDER: 1,
  DRIBBLE_MAGIC: 2,
  TANK_TACKLE: 3,
  LIGHTNING_DRIBBLE: 4,
  KAISER_SHOT: 5,
  EAGLE_EYE: 6,
  /** logic.md 8.5: keeper's spectacular save. */
  IRON_GRIP: 7,
  /** logic.md 8.5: whipped lofted cross. */
  ARC_CROSS: 8,
  /** logic.md 8.5: cut inside, outside-of-the-foot curler. */
  CRESCENT_SHOT: 9,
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
  [EPlayerSkill.IRON_GRIP]: {
    name: 'Iron Grip',
    image: '/skills/icons/iron-grip.svg',
  },
  [EPlayerSkill.ARC_CROSS]: {
    name: 'Arc Cross',
    image: '/skills/icons/arc-cross.svg',
  },
  [EPlayerSkill.CRESCENT_SHOT]: {
    name: 'Crescent Shot',
    image: '/skills/icons/crescent-shot.svg',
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
