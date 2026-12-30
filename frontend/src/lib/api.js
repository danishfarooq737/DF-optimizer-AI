const deployedFrontendHostnames = ['dfoptimize.vercel.app', 'frontend-pbyk.vercel.app']; const apiBaseUrl = deployedFrontendHostnames.includes(window.location.hostname) ? '/api/v1' : (import.meta.env.VITE_API_URL || 'http://localhost:5000/api/v1').replace(/\/$/, '');
let csrfToken = '';

export function setCsrfToken(tokenValue) {
  csrfToken = tokenValue || '';
}

function createIdempotencyKey() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  return `df-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function wait(milliseconds) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

export async function apiRequest(path, options = {}) {
  const requestMethod = options.method || 'GET';
  const maximumAttempts = requestMethod === 'GET' ? 3 : 1;
  let lastError = null;

  for (let attemptNumber = 1; attemptNumber <= maximumAttempts; attemptNumber += 1) {
    const abortController = new AbortController();
    const timeoutHandle = setTimeout(() => abortController.abort(), options.timeout || 90000);
    try {
      const response = await fetch(`${apiBaseUrl}${path}`, {
        method: requestMethod,
        credentials: 'include',
        signal: abortController.signal,
        headers: {
          'Content-Type': 'application/json',
          ...(csrfToken && requestMethod !== 'GET' ? { 'X-CSRF-Token': csrfToken } : {}),
          ...(options.idempotent ? { 'Idempotency-Key': options.idempotencyKey || createIdempotencyKey() } : {}),
          ...(options.headers || {}),
        },
        body: options.body ? JSON.stringify(options.body) : undefined,
      });
      const responseBody = await response.json().catch(() => ({}));
      if (!response.ok) {
        const requestError = new Error(responseBody.message || 'Request failed. Please try again.');
        requestError.status = response.status;
        throw requestError;
      }
      if (responseBody.csrfToken) setCsrfToken(responseBody.csrfToken);
      return responseBody;
    } catch (error) {
      lastError = error.name === 'AbortError'
        ? new Error('The request timed out. Check your connection and try again.')
        : error;
      const retryableError = !error.status || error.status >= 500;
      if (attemptNumber >= maximumAttempts || !retryableError) break;
      await wait(500 * (2 ** (attemptNumber - 1)));
    } finally {
      clearTimeout(timeoutHandle);
    }
  }
  throw lastError || new Error('Request failed. Please try again.');
}

export const api = {
  me: () => apiRequest('/auth/me'),
  login: (credentials) => apiRequest('/auth/login', { method: 'POST', body: credentials }),
  register: (registrationData) => apiRequest('/auth/register', { method: 'POST', body: registrationData }),
  logout: () => apiRequest('/auth/logout', { method: 'POST' }),
  dashboard: () => apiRequest('/dashboard'),
  createSite: (siteData, idempotencyKey) => apiRequest('/sites', {
    method: 'POST', body: siteData, idempotent: true, idempotencyKey,
  }),
  scan: (scanData, idempotencyKey) => apiRequest('/scans', {
    method: 'POST', body: scanData, idempotent: true, idempotencyKey, timeout: 120000,
  }),
  compare: (compareData) => apiRequest('/compare', { method: 'POST', body: compareData, timeout: 120000 }), autoOptimize: (autoData, idempotencyKey) => apiRequest('/auto-optimize', {
    method: 'POST', body: autoData, idempotent: true, idempotencyKey, timeout: 120000,
  }),
  optimize: (optimizationData, idempotencyKey) => apiRequest('/optimize', {
    method: 'POST', body: optimizationData, idempotent: true, idempotencyKey,
  }),
  rollback: (jobId, idempotencyKey) => apiRequest(`/jobs/${jobId}/rollback`, {
    method: 'POST', idempotent: true, idempotencyKey,
  }),
};

export function scoreLabel(scoreValue) {
  if (scoreValue >= 90) return 'Excellent';
  if (scoreValue >= 70) return 'Good';
  if (scoreValue >= 50) return 'Needs work';
  return 'Critical';
}
