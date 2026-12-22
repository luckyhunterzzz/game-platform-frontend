export const AUTH_REQUIRED_EVENT = 'gameops:auth-required';

export type BffSessionUser = {
  id: string;
  username: string | null;
  email: string | null;
  roles: string[];
};

export type BffSession = {
  authenticated: boolean;
  user: BffSessionUser | null;
};

export type CsrfToken = {
  headerName: string;
  parameterName: string;
  token: string;
};

const csrfTokens = new Map<string, Promise<CsrfToken>>();
const sessionVerifications = new Map<string, Promise<BffSession | null>>();
const AUTH_REFRESH_PENDING_HEADER = 'X-Auth-Refresh-Pending';
const AUTH_REFRESH_RETRY_DELAY_MS = 1000;

export function gatewayUrl(apiBaseUrl: string, path: string): string {
  return `${apiBaseUrl.replace(/\/$/, '')}/${path.replace(/^\//, '')}`;
}

export function isUnsafeMethod(method?: string): boolean {
  const normalizedMethod = (method ?? 'GET').toUpperCase();
  return !['GET', 'HEAD', 'OPTIONS', 'TRACE'].includes(normalizedMethod);
}

export async function fetchBffSession(
  apiBaseUrl: string,
  signal?: AbortSignal,
): Promise<BffSession> {
  const performRequest = () => fetch(gatewayUrl(apiBaseUrl, '/api/session'), {
    cache: 'no-store',
    credentials: 'include',
    headers: {
      Accept: 'application/json',
    },
    signal,
  });

  let response = await performRequest();

  if (
    response.status === 503 &&
    response.headers.get(AUTH_REFRESH_PENDING_HEADER) === 'true'
  ) {
    await new Promise((resolve) => setTimeout(resolve, AUTH_REFRESH_RETRY_DELAY_MS));
    response = await performRequest();
  }

  if (!response.ok) {
    throw new Error(`Session request failed with status ${response.status}`);
  }

  return response.json() as Promise<BffSession>;
}

export function verifyBffSession(apiBaseUrl: string): Promise<BffSession | null> {
  const cacheKey = apiBaseUrl.replace(/\/$/, '');
  const activeVerification = sessionVerifications.get(cacheKey);

  if (activeVerification) {
    return activeVerification;
  }

  const verification = fetchBffSession(apiBaseUrl)
    .then(async (session) => {
      if (session.authenticated !== false) return session;
      // Another request may still be refreshing the session cookie.
      await new Promise((resolve) => setTimeout(resolve, AUTH_REFRESH_RETRY_DELAY_MS));
      return fetchBffSession(apiBaseUrl);
    })
    .catch(() => null)
    .finally(() => sessionVerifications.delete(cacheKey));

  sessionVerifications.set(cacheKey, verification);
  return verification;
}

export function getCsrfToken(apiBaseUrl: string): Promise<CsrfToken> {
  const cacheKey = apiBaseUrl.replace(/\/$/, '');
  const cachedToken = csrfTokens.get(cacheKey);

  if (cachedToken) {
    return cachedToken;
  }

  const tokenPromise = fetch(gatewayUrl(apiBaseUrl, '/api/session/csrf'), {
    cache: 'no-store',
    credentials: 'include',
    headers: {
      Accept: 'application/json',
    },
  }).then(async (response) => {
    if (!response.ok) {
      throw new Error(`CSRF request failed with status ${response.status}`);
    }

    return response.json() as Promise<CsrfToken>;
  }).catch((error) => {
    csrfTokens.delete(cacheKey);
    throw error;
  });

  csrfTokens.set(cacheKey, tokenPromise);
  return tokenPromise;
}

export function clearCsrfToken(apiBaseUrl: string): void {
  csrfTokens.delete(apiBaseUrl.replace(/\/$/, ''));
}

export function notifyAuthenticationRequired(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(AUTH_REQUIRED_EVENT));
  }
}
