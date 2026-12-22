/**
 * Where the game server lives.
 *
 * EXPO_PUBLIC_API_BASE_URL       REST base (default: production)
 * EXPO_PUBLIC_SOCKET_BASE_URL    Socket.IO base (default: same as REST)
 * EXPO_PUBLIC_SOCKET_PATH        Socket.IO path (default: /socket.io)
 * EXPO_PUBLIC_SOCKET_WIRE_FORMAT msgpack (default) or json; must match the server
 *
 * A phone cannot reach the computer's "localhost", so in development that host
 * is swapped for the address the app bundle was loaded from.
 */
import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { kv } from './storage';

const PRODUCTION_API = 'https://apifootball.b4f.site';
const SERVER_OVERRIDE_KEY = 'redlock.server';

function trimSlash(url: string) {
  return url.trim().replace(/\/+$/, '');
}

function devHost(): string | null {
  const hostUri = Constants.expoConfig?.hostUri ?? '';
  const host = hostUri.split(':')[0];
  return host || null;
}

function reachable(url: string) {
  if (Platform.OS === 'web') return url;
  const host = devHost();
  if (!host) return url;
  return url.replace(/\/\/(localhost|127\.0\.0\.1)(?=[:/]|$)/i, `//${host}`);
}

const envApi = trimSlash(process.env.EXPO_PUBLIC_API_BASE_URL || '') || PRODUCTION_API;
const envSocket = trimSlash(process.env.EXPO_PUBLIC_SOCKET_BASE_URL || '');

export const SOCKET_PATH = process.env.EXPO_PUBLIC_SOCKET_PATH || '/socket.io';

export const DEFAULT_API_BASE_URL = envApi;

/** The address typed on the sign-in screen, if any. */
export function getServerOverride(): string {
  return kv.getItem(SERVER_OVERRIDE_KEY) ?? '';
}

export function setServerOverride(url: string) {
  const next = trimSlash(url);
  if (next) kv.setItem(SERVER_OVERRIDE_KEY, next);
  else kv.removeItem(SERVER_OVERRIDE_KEY);
}

export function getApiBaseUrl(): string {
  return reachable(getServerOverride() || envApi);
}

export function getSocketBaseUrl(): string {
  const override = getServerOverride();
  if (override) return reachable(override);
  return reachable(envSocket || envApi);
}
