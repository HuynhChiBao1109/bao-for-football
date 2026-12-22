/**
 * The language of the phone, read without a native module of our own
 * (logic.md 29.2 LG1): a Vietnamese device starts in Vietnamese, any other
 * device in English.
 *
 * Sources, first one that answers wins:
 * 1. web: `navigator.languages`
 * 2. iOS: `Settings.get('AppleLanguages')`, the user's preferred languages.
 *    `NSLocale.currentLocale` (what `Intl` and `I18nManager` report on iOS)
 *    only names a language the app bundle declares, so it cannot be trusted
 *    while the app ships no localisations.
 * 3. Android: `I18nManager.getConstants().localeIdentifier` ("vi_VN")
 * 4. everywhere: the default locale of `Intl` on Hermes
 * 5. nothing answered: Vietnamese
 */
import { I18nManager, Platform, Settings } from 'react-native';
import type { Language } from './define';

/** What a device gets when its language cannot be read at all. */
export const FALLBACK_LANGUAGE: Language = 'vi';

function fromWeb(): string | null {
  if (Platform.OS !== 'web' || typeof navigator === 'undefined') return null;
  return navigator.languages?.[0] ?? navigator.language ?? null;
}

function fromApple(): string | null {
  if (Platform.OS !== 'ios') return null;
  const preferred: unknown = Settings.get('AppleLanguages');
  const first: unknown = Array.isArray(preferred) ? preferred[0] : null;
  return typeof first === 'string' ? first : null;
}

function fromAndroid(): string | null {
  if (Platform.OS !== 'android') return null;
  return I18nManager.getConstants().localeIdentifier ?? null;
}

function fromIntl(): string | null {
  if (typeof Intl === 'undefined') return null;
  return Intl.DateTimeFormat().resolvedOptions().locale || null;
}

/** "vi-VN", "vi_VN" or "en-US" as the device reports it, or null. */
export function readDeviceLocale(): string | null {
  for (const source of [fromWeb, fromApple, fromAndroid, fromIntl]) {
    try {
      const tag = source();
      if (tag) return tag;
    } catch {
      // This source is missing on this platform or build: try the next one.
    }
  }
  return null;
}

export function languageOfLocale(tag: string | null): Language {
  if (!tag) return FALLBACK_LANGUAGE;
  return /^vi(?:[-_]|$)/i.test(tag.trim()) ? 'vi' : 'en';
}

export function detectDeviceLanguage(): Language {
  return languageOfLocale(readDeviceLocale());
}
