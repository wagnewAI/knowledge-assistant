
import { NextRequest, NextResponse } from "next/server";

const ACCESS_COOKIE = "researchai_access";
const REFRESH_COOKIE = "researchai_refresh";
const CSRF_COOKIE = "researchai_csrf";

const ACCESS_TOKEN_MAX_AGE = 15 * 60;
const REFRESH_TOKEN_MAX_AGE = 24 * 60 * 60;

interface RefreshedTokens {
  access: string;
  refresh?: string;
}

// Shared refresh operations within this Next.js server process.
const refreshOperations = new Map<
  string,
  Promise<RefreshedTokens | null>
>();

async function getRefreshKey(refreshToken: string): Promise<string> {
  const data = new TextEncoder().encode(refreshToken);
  const digest = await crypto.subtle.digest("SHA-256", data);

  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, "0")
  ).join("");
}

async function refreshOnce(
  backendUrl: string,
  refreshToken: string
): Promise<RefreshedTokens | null> {
  const key = await getRefreshKey(refreshToken);

  const existingOperation = refreshOperations.get(key);

  if (existingOperation) {
    return existingOperation;
  }

  const operation = (async (): Promise<RefreshedTokens | null> => {
    try {
      const response = await fetch(
        `${backendUrl}/api/accounts/refresh/`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ refresh: refreshToken }),
          cache: "no-store",
        }
      );

      if (!response.ok) {
        return null;
      }

      const data = await response.json();

      if (typeof data.access !== "string") {
        return null;
      }

      return {
        access: data.access,
        refresh:
          typeof data.refresh === "string"
            ? data.refresh
            : undefined,
      };
    } catch (error) {
      console.error("Token refresh error:", error);
      return null;
    }
  })();

  refreshOperations.set(key, operation);

  try {
    return await operation;
  } finally {
    if (refreshOperations.get(key) === operation) {
      refreshOperations.delete(key);
    }
  }
}

async function checkBackendSession(
  backendUrl: string,
  accessToken: string
): Promise<Response> {
  return fetch(`${backendUrl}/api/accounts/me/`, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
    cache: "no-store",
  });
}

function createCsrfToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));

  return Array.from(bytes, (byte) =>
    byte.toString(16).padStart(2, "0")
  ).join("");
}

function setAuthCookies(
  response: NextResponse,
  tokens: RefreshedTokens
): void {
  response.cookies.set(ACCESS_COOKIE, tokens.access, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: ACCESS_TOKEN_MAX_AGE,
  });

  if (tokens.refresh) {
    response.cookies.set(REFRESH_COOKIE, tokens.refresh, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: REFRESH_TOKEN_MAX_AGE,
    });
  }
}

export async function GET(request: NextRequest) {
  try {
    const backendUrl = process.env.DJANGO_API_URL;

    if (!backendUrl) {
      return NextResponse.json(
        { authenticated: false },
        { status: 500 }
      );
    }

    let accessToken =
      request.cookies.get(ACCESS_COOKIE)?.value;

    const refreshToken =
      request.cookies.get(REFRESH_COOKIE)?.value;

    let backendResponse: Response | null = null;
    let refreshedTokens: RefreshedTokens | null = null;

    // First, check the existing access token.
    if (accessToken) {
      backendResponse = await checkBackendSession(
        backendUrl,
        accessToken
      );
    }

    // Refresh only when access is missing or expired.
    if (
      (!backendResponse || backendResponse.status === 401) &&
      refreshToken
    ) {
      refreshedTokens = await refreshOnce(
        backendUrl,
        refreshToken
      );

      if (refreshedTokens) {
        accessToken = refreshedTokens.access;

        backendResponse = await checkBackendSession(
          backendUrl,
          accessToken
        );
      }
    }

    // Invalid session.
    if (!backendResponse || !backendResponse.ok) {
      const response = NextResponse.json(
        { authenticated: false },
        {
          status: 401,
          headers: {
            "Cache-Control": "no-store",
          },
        }
      );

      response.cookies.delete(ACCESS_COOKIE);
      response.cookies.delete(REFRESH_COOKIE);

      return response;
    }

    // Valid session.
    const response = NextResponse.json(
      { authenticated: true },
      {
        status: 200,
        headers: {
          "Cache-Control": "no-store",
        },
      }
    );

    // Every request sharing a refresh operation receives
    // the same rotated tokens.
    if (refreshedTokens) {
      setAuthCookies(response, refreshedTokens);
    }

    // Ensure CSRF cookie exists.
    if (!request.cookies.get(CSRF_COOKIE)?.value) {
      response.cookies.set(
        CSRF_COOKIE,
        createCsrfToken(),
        {
          httpOnly: false,
          secure: process.env.NODE_ENV === "production",
          sameSite: "lax",
          path: "/",
          maxAge: REFRESH_TOKEN_MAX_AGE,
        }
      );
    }

    return response;
  } catch (error) {
    console.error("Session check error:", error);

    return NextResponse.json(
      { authenticated: false },
      { status: 500 }
    );
  }
}

