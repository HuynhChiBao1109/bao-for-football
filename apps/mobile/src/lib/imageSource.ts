/**
 * Which image <GameImage> shows. Kept apart from the component and from the
 * asset table so the rule can be tested in plain Node.
 */
import type { ImageSource } from './referenceImage';

/** null = no address has failed. */
export type ImageSourceKey = number | string | null;

/**
 * What makes two sources the same image: the bundled asset or the address,
 * never the object. `resolveMedia` builds a new `{ uri }` on every call.
 */
export function imageSourceKey(source: ImageSource | null | undefined): ImageSourceKey {
  if (source === null || source === undefined) return null;
  return typeof source === 'number' ? source : source.uri;
}

/**
 * The source while it has not failed, otherwise the fallback. A source whose
 * address failed stays on the fallback whatever object carries it; another
 * address is tried again.
 */
export function pickImageSource(
  source: ImageSource | null | undefined,
  fallback: ImageSource,
  failedKey: ImageSourceKey,
): ImageSource {
  const key = imageSourceKey(source);
  return source && key !== null && key !== failedKey ? source : fallback;
}
