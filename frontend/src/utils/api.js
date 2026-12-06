const SESSION_TOKEN_KEY = 'namma_session_token';
const SESSION_CASE_KEY = 'namma_session_case';

export function getApiBase() {
  if (typeof window !== 'undefined' && window.__NAMMA_API_BASE__) {
    return window.__NAMMA_API_BASE__;
  }
  return '';
}

export function getStoredSession() {
  try {
    const token = window.sessionStorage.getItem(SESSION_TOKEN_KEY);
    const caseInfo = JSON.parse(window.sessionStorage.getItem(SESSION_CASE_KEY) || 'null');
    if (token && caseInfo) return { token, ...caseInfo };
  } catch (_) {
    // ignore
  }
  return null;
}

export function saveSession({ token, caseId, caseCode, isDemo }) {
  try {
    window.sessionStorage.setItem(SESSION_TOKEN_KEY, token);
    window.sessionStorage.setItem(
      SESSION_CASE_KEY,
      JSON.stringify({ caseId, caseCode, isDemo: Boolean(isDemo) })
    );
  } catch (_) {
    // ignore
  }
}

export function clearSession() {
  try {
    window.sessionStorage.removeItem(SESSION_TOKEN_KEY);
    window.sessionStorage.removeItem(SESSION_CASE_KEY);
  } catch (_) {
    // ignore
  }
}

export async function apiRequest(path, { method = 'GET', body, token, isFormData = false } = {}) {
  const base = getApiBase();
  const headers = {};
  const authToken = token || getStoredSession()?.token;
  if (authToken) {
    headers.Authorization = `Bearer ${authToken}`;
  }
  if (!isFormData && body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  const resp = await fetch(`${base}${path}`, {
    method,
    headers,
    body: isFormData ? body : body !== undefined ? JSON.stringify(body) : undefined
  });

  if (!resp.ok) {
    let errMsg = `Request failed (${resp.status})`;
    try {
      const errData = await resp.json();
      if (errData?.error) errMsg = errData.error;
    } catch (_) {
      // ignore
    }
    const error = new Error(errMsg);
    error.status = resp.status;
    throw error;
  }

  const contentType = resp.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    return resp.json();
  }
  return resp.blob();
}

export function triggerBlobDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
