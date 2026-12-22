/**
 * Turns the image paths the server and the web app use ("/clubs/arsenal.svg",
 * "/crests/red-card.svg", "/uploads/image/x.png", full URLs) into something
 * <GameImage> can show: a bundled asset when the app ships it, otherwise a URL
 * on the game server.
 */
import { getApiBaseUrl } from './config';
import {
  BRAND_MARK,
  CLUB_IMAGES,
  COUNTRY_IMAGES,
  CREST_IMAGES,
  PLAYER_IMAGES,
  SKILL_ICON_IMAGES,
} from './assetRegistry';

export type ImageSource = number | { uri: string };

export const DEFAULT_CLUB_SOURCE: ImageSource = CLUB_IMAGES['default-club'];
export const DEFAULT_COUNTRY_SOURCE: ImageSource = COUNTRY_IMAGES['default-country'];
export const DEFAULT_PLAYER_SOURCE: ImageSource = PLAYER_IMAGES['default-avatar'];
export const BRAND_MARK_SOURCE: ImageSource = BRAND_MARK;

const BUNDLED: [RegExp, Record<string, number>][] = [
  [/^\/?clubs\/([^/]+)\.(svg|png)$/i, CLUB_IMAGES],
  [/^\/?countries\/([^/]+)\.(svg|png)$/i, COUNTRY_IMAGES],
  [/^\/?crests\/([^/]+)\.(svg|png)$/i, CREST_IMAGES],
  [/^\/?skills\/icons\/([^/]+)\.(svg|png)$/i, SKILL_ICON_IMAGES],
  [/^\/?player\/([^/]+)\.(svg|png)$/i, PLAYER_IMAGES],
];

function bundled(path: string): number | null {
  for (const [pattern, table] of BUNDLED) {
    const match = pattern.exec(path);
    if (match) return table[match[1]] ?? null;
  }
  return null;
}

/** Any stored path or URL. Returns null when there is nothing to show. */
export function resolveMedia(value?: string | null): ImageSource | null {
  const source = String(value || '').trim();
  if (!source) return null;
  if (/^https?:\/\//i.test(source)) {
    // The web app's own static images are bundled here.
    try {
      const local = bundled(new URL(source).pathname);
      if (local) return local;
    } catch {
      // Not a parseable URL: let the image component try it as is.
    }
    return { uri: source };
  }
  const local = bundled(source);
  if (local) return local;
  return { uri: `${getApiBaseUrl()}${source.startsWith('/') ? '' : '/'}${source}` };
}

type CountryImageSource = { slug?: string | null; flag?: string | null; name?: string | null };
type ClubImageSource = { slug?: string | null; imgUrl?: string | null; logo?: string | null; name?: string | null };

export function resolveCountryImage(country?: CountryImageSource | null): ImageSource {
  if (country?.slug && COUNTRY_IMAGES[country.slug]) return COUNTRY_IMAGES[country.slug];
  return resolveMedia(country?.flag) ?? DEFAULT_COUNTRY_SOURCE;
}

export function resolveClubImage(club?: ClubImageSource | null): ImageSource {
  if (club?.slug && CLUB_IMAGES[club.slug]) return CLUB_IMAGES[club.slug];
  return resolveMedia(club?.imgUrl ?? club?.logo) ?? DEFAULT_CLUB_SOURCE;
}

export function resolveAnyImage(value?: string | null): ImageSource {
  return resolveMedia(value) ?? DEFAULT_CLUB_SOURCE;
}

export function resolvePlayerImage(value?: string | null): ImageSource {
  return resolveMedia(value) ?? DEFAULT_PLAYER_SOURCE;
}

/**
 * The bundled art of a special player, assets/game/player/<identity>.svg
 * (drawn by scripts/story-art/portraits.js from story/art/manifest.json),
 * or null when the player has none.
 */
export function specialPlayerArt(identity?: string | null): ImageSource | null {
  const key = String(identity ?? '').trim();
  if (!key || key === 'default-avatar') return null;
  return PLAYER_IMAGES[key] ?? null;
}

export function crestSource(slug: string): ImageSource {
  return CREST_IMAGES[slug] ?? DEFAULT_CLUB_SOURCE;
}

export function skillIconSource(slug: string): ImageSource | null {
  return SKILL_ICON_IMAGES[slug] ?? null;
}
