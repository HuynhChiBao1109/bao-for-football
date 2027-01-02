import { UI_IMAGES } from './assetRegistry';

/**
 * The artwork of the interface, by slot. The pictures are made outside the repo from the prompts
 * in story/art/prompts/ui.md: save one in assets/game/ui as <slot>.webp (or .png, .jpg), run
 * `npm run sync-assets`, and it replaces the drawing the app shows in its place until then.
 */
export type UiArtSlot =
  | 'hub-hero'
  | 'page-ground'
  | 'login-hero'
  | 'card-match'
  | 'card-story'
  | 'card-league'
  | 'card-tour'
  | 'card-pvp'
  | 'gacha-banner'
  | 'gacha-stage'
  | 'lineup-stadium';

/** The picture of a slot, or null while it has not been made yet. */
export function uiArt(slot: UiArtSlot): number | null {
  return UI_IMAGES[slot] ?? null;
}
