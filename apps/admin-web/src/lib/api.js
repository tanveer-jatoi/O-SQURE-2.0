const API_BASE = '/api/v1';

let accessToken = null;
let refreshPromise = null;

export function setAccessToken(token) {
  accessToken = token || null;
}

export function getAccessToken() {
  return accessToken;
}

async function refreshAccessToken() {
  if (!refreshPromise) {
    refreshPromise = fetch(`${API_BASE}/auth/refresh`, {
      method: 'POST',
      credentials: 'include',
    })
      .then(async (res) => {
        if (!res.ok) {
          setAccessToken(null);
          return null;
        }
        const data = await res.json();
        setAccessToken(data.accessToken);
        return data;
      })
      .catch(() => {
        setAccessToken(null);
        return null;
      })
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

export class ApiError extends Error {
  constructor(message, status, code, details = null) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export async function apiFetch(path, options = {}) {
  const { method = 'GET', body, headers = {}, skipAuthRefresh = false } = options;

  const requestHeaders = {
    ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
    ...headers,
  };

  let res = await fetch(`${API_BASE}${path}`, {
    method,
    credentials: 'include',
    headers: requestHeaders,
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });

  if (res.status === 401 && !skipAuthRefresh && !path.startsWith('/auth/')) {
    const refreshed = await refreshAccessToken();
    if (refreshed?.accessToken) {
      res = await fetch(`${API_BASE}${path}`, {
        method,
        credentials: 'include',
        headers: {
          ...requestHeaders,
          Authorization: `Bearer ${refreshed.accessToken}`,
        },
        ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
      });
    }
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const errObj = data.error || {};
    throw new ApiError(
      errObj.message || 'Request failed',
      res.status,
      errObj.code || 'API_ERROR',
      errObj.details || null
    );
  }

  return data;
}

export { refreshAccessToken };
