import { getLanguage, t } from '../i18n';
import { getApiBaseUrl } from './config';

export type ApiError = Error & { status?: number; payload?: unknown };

type ApiRequestOptions = Omit<RequestInit, 'body' | 'headers'> & {
  token?: string;
  headers?: Record<string, string>;
  body?: unknown;
};

let unauthorizedHandler: (() => void) | null = null;

/** The auth provider registers how to sign out when the server rejects the token. */
export function setUnauthorizedHandler(handler: (() => void) | null) {
  unauthorizedHandler = handler;
}

/** Same name as on web: drops the session; the route guard then shows sign-in. */
export function redirectToLogin() {
  unauthorizedHandler?.();
}

export async function apiClient(path: string, options: ApiRequestOptions = {}) {
  const { token, headers, body, ...rest } = options;
  const requiresAuth = Object.prototype.hasOwnProperty.call(options, 'token');

  if (requiresAuth && !token) {
    redirectToLogin();
    const error = new Error(t('common.errorSessionExpired')) as ApiError;
    error.status = 401;
    throw error;
  }

  let response: Response;
  try {
    response = await fetch(`${getApiBaseUrl()}${path}`, {
      ...rest,
      headers: {
        Accept: 'application/json',
        // logic.md 29.2 LG4: the server answers in the player's language.
        'Accept-Language': getLanguage(),
        ...(body ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...headers,
      },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    const error = new Error(t('common.errorNetwork')) as ApiError;
    error.status = 0;
    throw error;
  }

  const isJSON = response.headers.get('content-type')?.includes('application/json');
  const payload = isJSON ? await response.json().catch(() => null) : null;

  if (!response.ok) {
    if (response.status === 401 && requiresAuth) {
      redirectToLogin();
    }

    const message = payload?.error || payload?.message;
    const error = new Error(
      Array.isArray(message) ? message.join('\n') : message || t('common.errorRequest'),
    ) as ApiError;
    error.status = response.status;
    error.payload = payload;
    throw error;
  }

  if (payload && typeof payload === 'object' && 'status_code' in payload && 'data' in payload) {
    return (payload as { data: unknown }).data;
  }

  return payload;
}
