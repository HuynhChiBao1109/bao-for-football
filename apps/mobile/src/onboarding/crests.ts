import { withTexts } from '../i18n';

/**
 * logic.md 1.9 OB7: the club crests a new team can pick (public/crests/<slug>.svg,
 * drawn in the "Đêm thẻ đỏ" palette). Keep the slugs in step with the server's
 * STARTER_CRESTS (apps/server/src/modules/team/starter-squad.config.ts).
 *
 * A label says what the picture shows. It is read from the dictionary each
 * time it is read (`onboarding.crest.<slug>`, the slug written with `_`).
 */
export const STARTER_CRESTS = [
  withTexts({ slug: 'red-card' } as const, { label: 'onboarding.crest.red_card' }),
  withTexts({ slug: 'iron-lion' } as const, { label: 'onboarding.crest.iron_lion' }),
  withTexts({ slug: 'night-hawk' } as const, { label: 'onboarding.crest.night_hawk' }),
  withTexts({ slug: 'crown-shield' } as const, { label: 'onboarding.crest.crown_shield' }),
  withTexts({ slug: 'thunder-bolt' } as const, { label: 'onboarding.crest.thunder_bolt' }),
  withTexts({ slug: 'river-waves' } as const, { label: 'onboarding.crest.river_waves' }),
  withTexts({ slug: 'red-star' } as const, { label: 'onboarding.crest.red_star' }),
  withTexts({ slug: 'stadium-light' } as const, { label: 'onboarding.crest.stadium_light' }),
  withTexts({ slug: 'twin-keys' } as const, { label: 'onboarding.crest.twin_keys' }),
  withTexts({ slug: 'mountain-peak' } as const, { label: 'onboarding.crest.mountain_peak' }),
  withTexts({ slug: 'black-bull' } as const, { label: 'onboarding.crest.black_bull' }),
  withTexts({ slug: 'phoenix-flame' } as const, { label: 'onboarding.crest.phoenix_flame' }),
] as const;

export type CrestSlug = (typeof STARTER_CRESTS)[number]['slug'];

export function crestUrl(slug: string) {
  return `/crests/${slug}.svg`;
}
