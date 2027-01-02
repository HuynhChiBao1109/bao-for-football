import { withTexts, type TKey } from '../i18n';

/** One attribute of a card: `{ key, label }`. The label is read from the dictionary each time it is read. */
function field<K extends string>(key: K, label: TKey) {
  return withTexts({ key }, { label });
}

export const STAT_FIELDS = [
  field('finish', 'stats.attr.finish'),
  field('heading', 'stats.attr.heading'),
  field('kickingPower', 'stats.attr.kickingPower'),
  field('lowPass', 'stats.attr.lowPass'),
  field('loftedPass', 'stats.attr.loftedPass'),
  field('vision', 'stats.attr.vision'),
  field('attackingAwareness', 'stats.attr.attackingAwareness'),
  field('defensiveAwareness', 'stats.attr.defensiveAwareness'),
  field('defensiveEngagement', 'stats.attr.defensiveEngagement'),
  field('aggression', 'stats.attr.aggression'),
  field('setPieceTaking', 'stats.attr.setPieceTaking'),
  field('duels', 'stats.attr.duels'),
  field('pace', 'stats.attr.pace'),
  field('stamina', 'stats.attr.stamina'),
  field('balance', 'stats.attr.balance'),
  field('jumping', 'stats.attr.jumping'),
  field('technique', 'stats.attr.technique'),
  field('determination', 'stats.attr.determination'),
  field('strength', 'stats.attr.strength'),
  field('standingTackle', 'stats.attr.standingTackle'),
  field('slidingTackle', 'stats.attr.slidingTackle'),
  field('dribbling', 'stats.attr.dribbling'),
  field('curve', 'stats.attr.curve'),
  field('gkParrying', 'stats.attr.gkParrying'),
  field('gkReflex', 'stats.attr.gkReflex'),
  field('gkReach', 'stats.attr.gkReach'),
] as const;

export type StatKey = (typeof STAT_FIELDS)[number]['key'];

export const STAT_KEYS = STAT_FIELDS.map((f) => f.key) as StatKey[];

export const DEFAULT_STATS = STAT_KEYS.reduce(
  (acc, key) => ({ ...acc, [key]: 0 }),
  {} as Record<StatKey, number>,
);
