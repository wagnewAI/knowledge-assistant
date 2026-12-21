
const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000";

export interface LoginResponse {
  access: string;
  refresh: string;
}

// Central token storage shared by all API requests.
let latestTokens: LoginResponse | null = null;

// Shared refresh operation prevents simultaneous token rotation.
let refreshPromise: Promise<LoginResponse> | null = null;

export function setAuthTokens(tokens: LoginResponse | null): void {
  latestTokens = tokens;
}

export function getAuthTokens(): LoginResponse | null {
  return latestTokens;
}

export async function loginRequest(
  username: string,
  password: string
): Promise<LoginResponse> {
  const response = await fetch(`${API_BASE_URL}/api/accounts/login/`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ username, password }),
  });

  if (!response.ok) {
    const message = await response.text();
    throw new Error(`Login failed (${response.status}): ${message}`);
  }

  const tokens = (await response.json()) as LoginResponse;

  setAuthTokens(tokens);

  return tokens;
}

export async function refreshAccessToken(
  refreshToken: string
): Promise<LoginResponse> {
  const response = await fetch(`${API_BASE_URL}/api/accounts/refresh/`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ refresh: refreshToken }),
  });

  if (!response.ok) {
    const message = await response.text();
    throw new Error(
      `Token refresh failed (${response.status}): ${message}`
    );
  }

  const tokens = (await response.json()) as LoginResponse;

  setAuthTokens(tokens);

  return tokens;
}

// Only one refresh request can run at a time.
async function getRefreshedTokens(
  refreshToken: string
): Promise<LoginResponse> {
  // Another request may already have refreshed the tokens.
  if (
    latestTokens &&
    latestTokens.refresh !== refreshToken
  ) {
    return latestTokens;
  }

  // Reuse an existing refresh operation.
  if (refreshPromise) {
    return refreshPromise;
  }

  const tokenToUse = latestTokens?.refresh ?? refreshToken;

  refreshPromise = refreshAccessToken(tokenToUse).finally(() => {
    refreshPromise = null;
  });

  return refreshPromise;
}

function notifyTokenRefresh(
  tokens: LoginResponse,
  callback?: (tokens: LoginResponse) => void
): void {
  callback?.(tokens);
}

async function authorizedFetch(
  endpoint: string,
  accessToken: string,
  refreshToken?: string,
  onTokenRefresh?: (tokens: LoginResponse) => void,
  options: RequestInit = {}
): Promise<Response> {
  const sendRequest = (token: string) =>
    fetch(`${API_BASE_URL}${endpoint}`, {
      ...options,
      headers: {
        ...options.headers,
        Authorization: `Bearer ${token}`,
      },
    });

  // Prefer the latest centrally stored access token.
  const requestToken = latestTokens?.access ?? accessToken;

  let response = await sendRequest(requestToken);

  if (response.status === 401) {
    // Another request may already have refreshed the token.
    const currentAccessToken = latestTokens?.access;

    if (currentAccessToken && currentAccessToken !== requestToken) {
      response = await sendRequest(currentAccessToken);
    } else {
      const currentRefreshToken =
        latestTokens?.refresh ?? refreshToken;

      if (!currentRefreshToken) {
        throw new Error("Your session has expired. Please log in again.");
      }

      try {
        const tokens = await getRefreshedTokens(currentRefreshToken);

        notifyTokenRefresh(tokens, onTokenRefresh);

        response = await sendRequest(tokens.access);
      } catch {
        throw new Error(
          "Your session has expired. Please log in again."
        );
      }
    }
  }

  return response;
}

export async function apiRequest<T>(
  endpoint: string,
  accessToken: string,
  options: RequestInit = {},
  refreshToken?: string,
  onTokenRefresh?: (tokens: LoginResponse) => void
): Promise<T> {
  const response = await authorizedFetch(
    endpoint,
    accessToken,
    refreshToken,
    onTokenRefresh,
    options
  );

  if (!response.ok) {
    const message = await response.text();
    throw new Error(`API error (${response.status}): ${message}`);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return response.json() as Promise<T>;
}

export async function apiFileRequest(
  endpoint: string,
  accessToken: string,
  refreshToken?: string,
  onTokenRefresh?: (tokens: LoginResponse) => void
): Promise<Response> {
  const response = await authorizedFetch(
    endpoint,
    accessToken,
    refreshToken,
    onTokenRefresh
  );

  if (!response.ok) {
    const message = await response.text();
    throw new Error(`API error (${response.status}): ${message}`);
  }

  return response;
}


export async function logoutRequest(
  onTokenRefresh?: (tokens: LoginResponse) => void
): Promise<void> {
  let tokens = getAuthTokens();

  if (!tokens) {
    return;
  }

  const sendLogout = (currentTokens: LoginResponse) =>
    fetch(`${API_BASE_URL}/api/accounts/logout/`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${currentTokens.access}`,
      },
      body: JSON.stringify({
        refresh: currentTokens.refresh,
      }),
    });

  let response = await sendLogout(tokens);

  // If the access token expired, refresh first.
  if (response.status === 401) {
    tokens = await getRefreshedTokens(tokens.refresh);

    setAuthTokens(tokens);
    onTokenRefresh?.(tokens);

    // Retry with both newly rotated tokens.
    response = await sendLogout(tokens);
  }

  if (!response.ok) {
    const message = await response.text();
    throw new Error(`Logout failed (${response.status}): ${message}`);
  }
}
