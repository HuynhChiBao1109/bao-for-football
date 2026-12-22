/**
 * Small synchronous key-value store over AsyncStorage. It is read once before
 * the first screen renders (hydrateStorage), so the rest of the app can read
 * it synchronously, the way the web app reads localStorage.
 *
 * The session (auth token) goes to the device keychain on iOS and Android.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

const PREFIX = 'redlock';
const SESSION_KEY = 'redlock.session';
const secure = Platform.OS === 'ios' || Platform.OS === 'android';

const cache = new Map<string, string>();
let sessionRaw: string | null = null;
let hydrated = false;

export async function hydrateStorage() {
  if (hydrated) return;
  try {
    const keys = (await AsyncStorage.getAllKeys()).filter((key) => key.startsWith(PREFIX));
    const pairs = keys.length ? await AsyncStorage.multiGet(keys) : [];
    for (const [key, value] of pairs) {
      if (value !== null) cache.set(key, value);
    }
  } catch {
    // Storage unavailable: the app still works, it just forgets between launches.
  }

  try {
    sessionRaw = secure ? await SecureStore.getItemAsync(SESSION_KEY) : (cache.get(SESSION_KEY) ?? null);
  } catch {
    sessionRaw = null;
  }
  hydrated = true;
}

export const kv = {
  getItem(key: string): string | null {
    return cache.get(key) ?? null;
  },
  setItem(key: string, value: string) {
    cache.set(key, value);
    AsyncStorage.setItem(key, value).catch(() => undefined);
  },
  removeItem(key: string) {
    cache.delete(key);
    AsyncStorage.removeItem(key).catch(() => undefined);
  },
};

export function readStoredSession(): string | null {
  return sessionRaw;
}

export function writeStoredSession(value: string | null) {
  sessionRaw = value;
  if (secure) {
    const task = value === null ? SecureStore.deleteItemAsync(SESSION_KEY) : SecureStore.setItemAsync(SESSION_KEY, value);
    task.catch(() => undefined);
    return;
  }
  if (value === null) kv.removeItem(SESSION_KEY);
  else kv.setItem(SESSION_KEY, value);
}
