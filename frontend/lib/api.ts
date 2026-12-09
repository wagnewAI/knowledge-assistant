
const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000";

export function createAuthHeader(username: string, password: string) {
  const credentials = btoa(`${username}:${password}`);

  return {
    Authorization: `Basic ${credentials}`,
  };
}

export async function apiRequest<T>(
  endpoint: string,
  username: string,
  password: string,
  options: RequestInit = {}
): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${endpoint}`, {
    ...options,
    headers: {
      ...createAuthHeader(username, password),
      ...options.headers,
    },
  });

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
  username: string,
  password: string
): Promise<Response> {
  const response = await fetch(`${API_BASE_URL}${endpoint}`, {
    method: "GET",
    headers: {
      ...createAuthHeader(username, password),
    },
  });

  if (!response.ok) {
    const message = await response.text();
    throw new Error(`API error (${response.status}): ${message}`);
  }

  return response;
}
