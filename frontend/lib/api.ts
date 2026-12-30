
const API_BASE_URL = "/api";

export interface LoginResponse {
  authenticated: boolean;
}

function getCsrfToken(): string | null {
  if (typeof document === "undefined") {
    return null;
  }

  const cookie = document.cookie
    .split("; ")
    .find((item) => item.startsWith("researchai_csrf="));

  return cookie
    ? decodeURIComponent(cookie.substring("researchai_csrf=".length))
    : null;
}

function buildHeaders(options: RequestInit = {}): Headers {
  const headers = new Headers(options.headers);

  const method = (options.method ?? "GET").toUpperCase();

  if (!["GET", "HEAD", "OPTIONS"].includes(method)) {
    const csrfToken = getCsrfToken();

    if (!csrfToken) {
      throw new Error("CSRF token is missing. Please log in again.");
    }

    headers.set("X-CSRF-Token", csrfToken);
  }

  return headers;
}

async function getErrorMessage(response: Response): Promise<string> {
  try {
    const data = await response.json();

    return (
      data.detail ??
      data.message ??
      JSON.stringify(data)
    );
  } catch {
    return response.statusText || "An unexpected error occurred.";
  }
}

export async function loginRequest(
  username: string,
  password: string
): Promise<LoginResponse> {
  const response = await fetch(`${API_BASE_URL}/auth/login/`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    credentials: "same-origin",
    cache: "no-store",
    body: JSON.stringify({ username, password }),
  });

  if (!response.ok) {
    throw new Error(
      `Login failed (${response.status}): ${await getErrorMessage(response)}`
    );
  }

  return response.json() as Promise<LoginResponse>;
}

export async function logoutRequest(): Promise<void> {
  const response = await fetch(`${API_BASE_URL}/auth/logout/`, {
    method: "POST",
    headers: buildHeaders({ method: "POST" }),
    credentials: "same-origin",
    cache: "no-store",
  });

  if (!response.ok) {
    throw new Error(
      `Logout failed (${response.status}): ${await getErrorMessage(response)}`
    );
  }
}

export async function checkSession(): Promise<boolean> {
  const response = await fetch(`${API_BASE_URL}/auth/session/`, {
    method: "GET",
    credentials: "same-origin",
    cache: "no-store",
  });

  return response.ok;
}

let sessionRefreshPromise: Promise<boolean> | null = null;

async function refreshSessionOnce(): Promise<boolean> {
  if (!sessionRefreshPromise) {
    sessionRefreshPromise = checkSession().finally(() => {
      sessionRefreshPromise = null;
    });
  }

  return sessionRefreshPromise;
}

async function authorizedFetch(
  endpoint: string,
  options: RequestInit = {}
): Promise<Response> {
  const normalizedEndpoint = endpoint
    .replace(/^\/api\//, "")
    .replace(/^\/+/, "");

  const url = `${API_BASE_URL}/backend/${normalizedEndpoint}`;

  const sendRequest = () => {
    const headers = buildHeaders(options);

    return fetch(url, {
      ...options,
      headers,
      credentials: "same-origin",
      cache: "no-store",
    });
  };

  let response = await sendRequest();

  if (response.status !== 401) {
    return response;
  }

  const sessionValid = await refreshSessionOnce();

  if (!sessionValid) {
    return response;
  }

  return sendRequest();
}

export async function apiRequest<T>(
  endpoint: string,
  options: RequestInit = {}
): Promise<T> {
  const response = await authorizedFetch(endpoint, options);

  if (!response.ok) {
    throw new Error(
      `API error (${response.status}): ${await getErrorMessage(response)}`
    );
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return response.json() as Promise<T>;
}

export async function apiFileRequest(
  endpoint: string
): Promise<Response> {
  const response = await authorizedFetch(endpoint);

  if (!response.ok) {
    throw new Error(
      `API error (${response.status}): ${await getErrorMessage(response)}`
    );
  }

  return response;
}
