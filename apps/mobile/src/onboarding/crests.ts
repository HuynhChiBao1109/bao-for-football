import { withTexts } from '../i18n';

/**
 * logic.md 1.9 OB7–OB8: the twenty default clubs a new manager chooses from. `slug` is
 * the crest (assets/game/crests/<slug>.svg) and what the server is sent (`logo`);
 * the club's 20 players come with it. Keep in step with the server's STARTER_CLUBS
 * (apps/server/src/modules/team/starter-squad.config.ts).
 *
 * `label` says what the crest shows, `trait` what the club is good at. Both are read
 * from the dictionary each time (`onboarding.crest.<slug>`, `onboarding.clubTrait.<slug>`,
 * the slug written with `_`). A club's name is a name: the same in every language.
 */
export const STARTER_CLUBS = [
  withTexts({ slug: 'red-card', name: 'Crimson Rovers' } as const, {
    label: 'onboarding.crest.red_card',
    trait: 'onboarding.clubTrait.red_card',
  }),
  withTexts({ slug: 'iron-lion', name: 'Iron Lions' } as const, {
    label: 'onboarding.crest.iron_lion',
    trait: 'onboarding.clubTrait.iron_lion',
  }),
  withTexts({ slug: 'night-hawk', name: 'Night Hawks' } as const, {
    label: 'onboarding.crest.night_hawk',
    trait: 'onboarding.clubTrait.night_hawk',
  }),
  withTexts({ slug: 'crown-shield', name: 'Crown Athletic' } as const, {
    label: 'onboarding.crest.crown_shield',
    trait: 'onboarding.clubTrait.crown_shield',
  }),
  withTexts({ slug: 'thunder-bolt', name: 'Thunder City' } as const, {
    label: 'onboarding.crest.thunder_bolt',
    trait: 'onboarding.clubTrait.thunder_bolt',
  }),
  withTexts({ slug: 'river-waves', name: 'Riverside United' } as const, {
    label: 'onboarding.crest.river_waves',
    trait: 'onboarding.clubTrait.river_waves',
  }),
  withTexts({ slug: 'red-star', name: 'Starlight FC' } as const, {
    label: 'onboarding.crest.red_star',
    trait: 'onboarding.clubTrait.red_star',
  }),
  withTexts({ slug: 'stadium-light', name: 'Floodlight Town' } as const, {
    label: 'onboarding.crest.stadium_light',
    trait: 'onboarding.clubTrait.stadium_light',
  }),
  withTexts({ slug: 'mountain-peak', name: 'Summit Wanderers' } as const, {
    label: 'onboarding.crest.mountain_peak',
    trait: 'onboarding.clubTrait.mountain_peak',
  }),
  withTexts({ slug: 'black-bull', name: 'Black Bulls' } as const, {
    label: 'onboarding.crest.black_bull',
    trait: 'onboarding.clubTrait.black_bull',
  }),
  withTexts({ slug: 'phoenix-flame', name: 'Phoenix Borough' } as const, {
    label: 'onboarding.crest.phoenix_flame',
    trait: 'onboarding.clubTrait.phoenix_flame',
  }),
  withTexts({ slug: 'twin-keys', name: 'Keystone Union' } as const, {
    label: 'onboarding.crest.twin_keys',
    trait: 'onboarding.clubTrait.twin_keys',
  }),
  withTexts({ slug: 'sea-anchor', name: 'Anchor Bay' } as const, {
    label: 'onboarding.crest.sea_anchor',
    trait: 'onboarding.clubTrait.sea_anchor',
  }),
  withTexts({ slug: 'gear-wheel', name: 'Gearworks FC' } as const, {
    label: 'onboarding.crest.gear_wheel',
    trait: 'onboarding.clubTrait.gear_wheel',
  }),
  withTexts({ slug: 'oak-tree', name: 'Oakheart Athletic' } as const, {
    label: 'onboarding.crest.oak_tree',
    trait: 'onboarding.clubTrait.oak_tree',
  }),
  withTexts({ slug: 'wolf-fang', name: 'Grey Wolves' } as const, {
    label: 'onboarding.crest.wolf_fang',
    trait: 'onboarding.clubTrait.wolf_fang',
  }),
  withTexts({ slug: 'castle-gate', name: 'Castle Rangers' } as const, {
    label: 'onboarding.crest.castle_gate',
    trait: 'onboarding.clubTrait.castle_gate',
  }),
  withTexts({ slug: 'swift-arrow', name: 'Swift Arrows' } as const, {
    label: 'onboarding.crest.swift_arrow',
    trait: 'onboarding.clubTrait.swift_arrow',
  }),
  withTexts({ slug: 'diamond-gem', name: 'Diamond City' } as const, {
    label: 'onboarding.crest.diamond_gem',
    trait: 'onboarding.clubTrait.diamond_gem',
  }),
  withTexts({ slug: 'crescent-moon', name: 'Moonlight Sporting' } as const, {
    label: 'onboarding.crest.crescent_moon',
    trait: 'onboarding.clubTrait.crescent_moon',
  }),
] as const;

export function crestUrl(slug: string) {
  return `/crests/${slug}.svg`;
}
