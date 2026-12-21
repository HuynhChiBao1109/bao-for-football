/**
 * logic.md 1.9 OB7: the club crests a new team can pick (public/crests/<slug>.svg,
 * drawn in the "Đêm thẻ đỏ" palette). Keep the slugs in step with the server's
 * STARTER_CRESTS (apps/server/src/modules/team/starter-squad.config.ts).
 */
export const STARTER_CRESTS = [
  { slug: 'red-card', label: 'Thẻ đỏ' },
  { slug: 'iron-lion', label: 'Sư tử thép' },
  { slug: 'night-hawk', label: 'Chim ưng đêm' },
  { slug: 'crown-shield', label: 'Vương miện' },
  { slug: 'thunder-bolt', label: 'Tia sét' },
  { slug: 'river-waves', label: 'Sóng sông' },
  { slug: 'red-star', label: 'Ngôi sao đỏ' },
  { slug: 'stadium-light', label: 'Đèn sân' },
  { slug: 'twin-keys', label: 'Chìa khoá đôi' },
  { slug: 'mountain-peak', label: 'Đỉnh núi' },
  { slug: 'black-bull', label: 'Bò tót' },
  { slug: 'phoenix-flame', label: 'Phượng lửa' },
] as const;

export type CrestSlug = (typeof STARTER_CRESTS)[number]['slug'];

export function crestUrl(slug: string) {
  return `/crests/${slug}.svg`;
}
