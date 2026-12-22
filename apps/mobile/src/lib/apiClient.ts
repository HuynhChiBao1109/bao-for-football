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
    const error = new Error('Phiên đăng nhập đã hết. Đăng nhập lại để tiếp tục.') as ApiError;
    error.status = 401;
    throw error;
  }

  let response: Response;
  try {
    response = await fetch(`${getApiBaseUrl()}${path}`, {
      ...rest,
      headers: {
        Accept: 'application/json',
        ...(body ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...headers,
      },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    const error = new Error('Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.') as ApiError;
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
      Array.isArray(message) ? message.join('\n') : message || 'Yêu cầu không thành công. Thử lại sau.',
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
