/**
 * The language the game is shown in (logic.md 29.2 LG1, LG3).
 *
 * One value for the whole app, readable outside React (`getLanguage`) and
 * inside it (`useLanguage`). The player's choice is saved on the device; until
 * a choice is made the app follows the language of the phone.
 */
import { useSyncExternalStore } from 'react';
import { kv } from '../lib/storage';
import { LANGUAGE_CODES, type Language } from './define';
import { detectDeviceLanguage } from './deviceLanguage';

export const LANGUAGE_STORAGE_KEY = 'b4f.settings.language';

/** Each language under its own name, the way a language picker shows it. Never translated. */
export const LANGUAGES: readonly { code: Language; name: string }[] = [
  { code: 'vi', name: 'Tiếng Việt' },
  { code: 'en', name: 'English' },
];

const listeners = new Set<() => void>();
let current: Language | null = null;

export function isLanguage(value: unknown): value is Language {
  return (LANGUAGE_CODES as readonly unknown[]).includes(value);
}

function readSaved(): Language | null {
  const saved = kv.getItem(LANGUAGE_STORAGE_KEY);
  return isLanguage(saved) ? saved : null;
}

function apply(next: Language) {
  if (next === current) return;
  current = next;
  for (const listener of [...listeners]) listener();
}

/**
 * Reads the saved choice. The root layout calls this once, after the storage
 * is hydrated and before the first screen renders.
 */
export function initLanguage() {
  apply(readSaved() ?? detectDeviceLanguage());
}

export function getLanguage(): Language {
  // Asked before initLanguage (a module that runs at import time): the phone's language for now.
  current ??= readSaved() ?? detectDeviceLanguage();
  return current;
}

/** The player's choice: applies at once and is saved at once (logic.md 29.3 SE3). */
export function setLanguage(next: Language) {
  kv.setItem(LANGUAGE_STORAGE_KEY, next);
  apply(next);
}

/** Called after every change of language. Returns the function that stops the calls. */
export function subscribeLanguage(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** The current language; the component renders again when it changes. */
export function useLanguage(): Language {
  return useSyncExternalStore(subscribeLanguage, getLanguage, getLanguage);
}
