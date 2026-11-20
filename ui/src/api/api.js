// Central API client for MK Home Service.
// Every request: fetch + JSON body + cookies (PHP session) + consistent errors.

export const API_BASE = (
  import.meta.env.VITE_API_URL || 'https://iot.mkdesigning.in/api/v1'
).replace(/\/+$/, '');

// Fired when the API answers 401 so AuthContext can drop the user state.
export const UNAUTHORIZED_EVENT = 'mk:unauthorized';

export class ApiError extends Error {
  constructor(message, { status = 0, code = 'error', errors = null } = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code; // network | invalid_json | unauthorized | forbidden | validation | server | error
    this.errors = errors; // optional field-level validation errors
  }
}

const GENERIC_SERVER_MESSAGE = 'Something went wrong on the server. Please try again later.';

/**
 * Low-level request helper.
 * Returns the parsed JSON body or throws an ApiError with a user-friendly message.
 */
async function request(path, { method = 'GET', body, signal } = {}) {
  let response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method,
      credentials: 'include', // PHP session cookie
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal,
    });
  } catch (err) {
    if (err?.name === 'AbortError') throw err;
    throw new ApiError('Unable to reach the server. Check your connection and try again.', {
      code: 'network',
    });
  }

  // Parse JSON safely - PHP may return HTML on fatal errors.
  const text = await response.text();
  let data = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      throw new ApiError('The server returned an unexpected response.', {
        status: response.status,
        code: 'invalid_json',
      });
    }
  }

  if (response.status === 401) {
    window.dispatchEvent(new Event(UNAUTHORIZED_EVENT));
    throw new ApiError(data?.message || 'Your session has expired. Please sign in again.', {
      status: 401,
      code: 'unauthorized',
    });
  }

  if (response.status === 403) {
    throw new ApiError(data?.message || 'Access denied. You do not have permission for this action.', {
      status: 403,
      code: 'forbidden',
    });
  }

  // Endpoint not deployed on the server (PHP returns an HTML 404 or an empty body).
  if (response.status === 404 && !data) {
    throw new ApiError('This feature is not available on the server yet.', { status: 404, code: 'not_found' });
  }

  const failed = !response.ok || (data && data.success === false);
  if (failed) {
    // Never surface raw PHP/SQL text for server faults.
    if (response.status >= 500) {
      throw new ApiError(GENERIC_SERVER_MESSAGE, { status: response.status, code: 'server' });
    }
    throw new ApiError(data?.message || data?.error || 'The request could not be completed.', {
      status: response.status,
      code: response.status === 422 || data?.errors ? 'validation' : 'error',
      errors: data?.errors || null,
    });
  }

  return data ?? { success: true };
}

export const apiGet = (path, options = {}) => request(path, { ...options, method: 'GET' });
export const apiPost = (path, body = {}, options = {}) =>
  request(path, { ...options, method: 'POST', body });
