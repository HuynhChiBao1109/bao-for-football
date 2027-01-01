/**
 * Whether the match makes sounds (logic.md 21.4 TD25). One value for the whole
 * app, kept on the device like the language (i18n/language.ts): on until the
 * player turns it off.
 */
import { useSyncExternalStore } from 'react';
import { kv } from './storage';

export const SOUND_STORAGE_KEY = 'b4f.settings.sound';

export type SoundSetting = 'on' | 'off';

const listeners = new Set<() => void>();
let current: SoundSetting | null = null;

export function getSoundSetting(): SoundSetting {
  // Read at the first use: the storage is hydrated before the first screen renders.
  current ??= kv.getItem(SOUND_STORAGE_KEY) === 'off' ? 'off' : 'on';
  return current;
}

/** Applies at once and is saved at once (logic.md 29.3 SE3). */
export function setSoundSetting(next: SoundSetting) {
  kv.setItem(SOUND_STORAGE_KEY, next);
  if (next === current) return;
  current = next;
  for (const listener of [...listeners]) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useSoundSetting(): SoundSetting {
  return useSyncExternalStore(subscribe, getSoundSetting, getSoundSetting);
}
