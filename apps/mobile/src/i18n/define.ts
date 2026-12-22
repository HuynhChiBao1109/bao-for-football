/**
 * The shape of a dictionary (logic.md 29.2 LG2).
 *
 * Every entry carries all languages side by side, so a text cannot exist in
 * one language only: leaving `en` or `vi` out is a compile error.
 *
 * This file and the files in `locales/` import nothing from React Native, so
 * `scripts/check-i18n.js` can load them in plain Node.
 */

/** The first code is the source language: texts fall back to it. */
export const LANGUAGE_CODES = ['vi', 'en'] as const;

export type Language = (typeof LANGUAGE_CODES)[number];

/** A text that depends on `count` in languages that have a plural form. */
export type Plural = { one: string; other: string };

/** `{name}` marks a parameter. */
export type Message = string | Plural;

export type Entry = Record<Language, Message>;

export type Locale = Record<string, Entry>;

/** Declares the dictionary of one feature. The file name is the namespace of its keys. */
export function defineLocale<T extends Locale>(entries: T): T {
  return entries;
}
