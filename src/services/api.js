const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || 'https://hiring-dev.internal.kloudspot.com';

export const SOCKET_URL =
  import.meta.env.VITE_SOCKET_URL || API_BASE_URL;

const TOKEN_STORAGE_KEY = 'kloudspot_jwt_token';
const USER_STORAGE_KEY = 'kloudspot_user_info';

export function getStoredToken() {
  try {
    return localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setStoredAuth(token, user) {
  localStorage.setItem(TOKEN_STORAGE_KEY, token);
  if (user) {
    localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(user));
  }
}

export function getStoredUser() {
  try {
    const raw = localStorage.getItem(USER_STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function clearStoredAuth() {
  try {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
    localStorage.removeItem(USER_STORAGE_KEY);
  } catch {
    // ignore storage failures
  }
}

export function decodeJwtPayload(token) {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const json = decodeURIComponent(
      atob(base64)
        .split('')
        .map((c) => `%${`00${c.charCodeAt(0).toString(16)}`.slice(-2)}`)
        .join('')
    );
    return JSON.parse(json);
  } catch {
    return null;
  }
}

let unauthorizedHandler = null;
export function registerUnauthorizedHandler(handler) {
  unauthorizedHandler = handler;
}

async function fetchWithTransientRetry(url, options) {
  try {
    const res = await fetch(url, options);
    if (res.status >= 502 && res.status <= 504 && !options.signal?.aborted) {
      await new Promise((r) => setTimeout(r, 250));
      return fetch(url, options);
    }
    return res;
  } catch (err) {
    if (err?.name === 'AbortError' || options.signal?.aborted) {
      throw err;
    }
    await new Promise((r) => setTimeout(r, 250));
    return fetch(url, options);
  }
}

async function apiRequest(path, { method = 'GET', body, auth = true, signal } = {}) {
  const headers = {
    'Content-Type': 'application/json',
  };

  if (auth) {
    const token = getStoredToken();
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
  }

  const response = await fetchWithTransientRetry(`${API_BASE_URL}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
    signal,
  });

  const text = await response.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { message: text };
  }

  if (response.status === 401 && auth) {
    clearStoredAuth();
    if (typeof unauthorizedHandler === 'function') {
      unauthorizedHandler();
    }
  }

  if (!response.ok) {
    const errMsg =
      data?.errorMessage ||
      data?.message ||
      data?.error ||
      `Request failed (${response.status})`;
    const error = new Error(errMsg);
    error.status = response.status;
    error.data = data;
    throw error;
  }

  return data;
}

export const authApi = {
  login: (email, password) =>
    apiRequest('/api/auth/login', {
      method: 'POST',
      body: { email, password },
      auth: false,
    }),
  healthSecure: () => apiRequest('/api/health/secure'),
};

export const sitesApi = {
  getAll: (signal) => apiRequest('/api/sites', { signal }),
  getById: (siteId, signal) => apiRequest(`/api/sites/${encodeURIComponent(siteId)}`, { signal }),
};

export const analyticsApi = {
  getFootfall: ({ siteId, fromUtc, toUtc }, signal) =>
    apiRequest('/api/analytics/footfall', {
      method: 'POST',
      body: { siteId, fromUtc, toUtc },
      signal,
    }),

  getDwell: ({ siteId, fromUtc, toUtc }, signal) =>
    apiRequest('/api/analytics/dwell', {
      method: 'POST',
      body: { siteId, fromUtc, toUtc },
      signal,
    }),

  getOccupancy: ({ siteId, fromUtc, toUtc }, signal) =>
    apiRequest('/api/analytics/occupancy', {
      method: 'POST',
      body: { siteId, fromUtc, toUtc },
      signal,
    }),

  getDemographics: ({ siteId, fromUtc, toUtc }, signal) =>
    apiRequest('/api/analytics/demographics', {
      method: 'POST',
      body: { siteId, fromUtc, toUtc },
      signal,
    }),

  getEntryExit: ({ siteId, fromUtc, toUtc, pageSize = 10, pageNumber = 1 }, signal) =>
    apiRequest('/api/analytics/entry-exit', {
      method: 'POST',
      body: { siteId, fromUtc, toUtc, pageSize, pageNumber },
      signal,
    }),
};

export const simApi = {
  start: () => apiRequest('/api/sim/start'),
  stop: () => apiRequest('/api/sim/stop'),
};
