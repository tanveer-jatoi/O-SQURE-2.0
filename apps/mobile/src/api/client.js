import {
  clearSessionStorage,
  getStoredTokens,
  saveStoredUser,
  saveTokens,
} from '../auth/storage';

const API_URL = (
  process.env.EXPO_PUBLIC_API_URL || 'http://192.168.18.203:4000/api/v1'
).replace(/\/$/, '');

export function getApiUrl() {
  return API_URL;
}

let onSessionExpiredHandler = null;
let refreshPromise = null;

export function setOnSessionExpired(handler) {
  onSessionExpiredHandler = handler;
}

export class ApiError extends Error {
  constructor(message, status, code) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function getErrorMessage(err, fallback = 'Server error. Please try again.') {
  if (typeof __DEV__ !== 'undefined' && __DEV__) {
    console.log('API ERROR:', err?.status, err?.message);
    return `${err?.status ?? 'no-status'}: ${err?.message || String(err)}`;
  }
  if (!err || !err.status) {
    return 'No internet or the server is not reachable';
  }
  return fallback;
}

async function refreshAppSession() {
  if (!refreshPromise) {
    refreshPromise = (async () => {
      const { refreshToken } = await getStoredTokens();
      if (!refreshToken) return null;

      try {
        const res = await fetch(`${API_URL}/auth/refresh`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ refreshToken, client: 'app' }),
        });

        if (!res.ok) {
          await clearSessionStorage();
          if (onSessionExpiredHandler) onSessionExpiredHandler();
          return null;
        }

        const data = await res.json();
        await saveTokens({
          accessToken: data.accessToken,
          refreshToken: data.refreshToken || refreshToken,
        });
        if (data.user) {
          await saveStoredUser(data.user);
        }
        return data;
      } catch {
        return null;
      }
    })().finally(() => {
      refreshPromise = null;
    });
  }
  return refreshPromise;
}

export async function apiRequest(path, options = {}) {
  const { method = 'GET', body, skipAuthRefresh = false } = options;
  const { accessToken } = await getStoredTokens();

  const headers = {
    ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
  };

  let res;
  try {
    res = await fetch(`${API_URL}${path}`, {
      method,
      headers,
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
  } catch {
    throw new ApiError('Unable to reach the school server. Check your Wi-Fi.', 0, 'NETWORK_ERROR');
  }

  if (res.status === 401 && !skipAuthRefresh && !path.startsWith('/auth/')) {
    const refreshed = await refreshAppSession();
    if (refreshed?.accessToken) {
      try {
        res = await fetch(`${API_URL}${path}`, {
          method,
          headers: {
            ...headers,
            Authorization: `Bearer ${refreshed.accessToken}`,
          },
          ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
        });
      } catch (e) {
        throw new ApiError(`${path} -> ${e.message}`, 0, 'NETWORK_ERROR');
      }
    }
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const errObj = data.error || {};
    const code = errObj.code || 'API_ERROR';
    const message =
      res.status === 423 || code === 'ACCOUNT_LOCKED'
        ? 'Too many attempts. Try again in 15 minutes.'
        : errObj.message || 'Something went wrong. Please try again.';
    throw new ApiError(message, res.status, code);
  }

  return data;
}

export const api = {
  get: (path) => apiRequest(path),
  post: (path, body) => apiRequest(path, { method: 'POST', body }),
};

export default api;
