
import { NextRequest, NextResponse } from "next/server";

const ACCESS_COOKIE = "researchai_access";
const REFRESH_COOKIE = "researchai_refresh";
const CSRF_COOKIE = "researchai_csrf";
const CSRF_HEADER = "x-csrf-token";

const ACCESS_TOKEN_MAX_AGE = 15 * 60;
const REFRESH_TOKEN_MAX_AGE = 24 * 60 * 60;

const SAFE_METHODS = ["GET", "HEAD", "OPTIONS"];

function createCsrfToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));

  return Array.from(bytes, (byte) =>
    byte.toString(16).padStart(2, "0")
  ).join("");
}

function csrfIsValid(request: NextRequest): boolean {
  const cookieToken = request.cookies.get(CSRF_COOKIE)?.value;
  const headerToken = request.headers.get(CSRF_HEADER);

  return Boolean(
    cookieToken &&
    headerToken &&
    cookieToken === headerToken
  );
}

function clearAuthCookies(response: NextResponse): void {
  response.cookies.delete(ACCESS_COOKIE);
  response.cookies.delete(REFRESH_COOKIE);
}

async function refreshAccessToken(
  refreshToken: string,
  backendUrl: string
): Promise<{ access: string; refresh?: string } | null> {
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
}

async function sendToBackend(
  request: NextRequest,
  targetUrl: URL,
  accessToken: string,
  body: ArrayBuffer | undefined
): Promise<Response> {
  const headers = new Headers();

  headers.set("Authorization", `Bearer ${accessToken}`);

  const contentType = request.headers.get("content-type");

  if (contentType) {
    headers.set("Content-Type", contentType);
  }

  return fetch(targetUrl, {
    method: request.method,
    headers,
    body,
    cache: "no-store",
  });
}

async function proxyRequest(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> }
) {
  try {
    const { path } = await context.params;

    const backendUrl = process.env.DJANGO_API_URL;

    if (!backendUrl) {
      return NextResponse.json(
        { detail: "Backend service is not configured." },
        { status: 500 }
      );
    }

    // Validate the request origin.
    const origin = request.headers.get("origin");
    const expectedOrigin = request.nextUrl.origin;

    if (origin && origin !== expectedOrigin) {
      return NextResponse.json(
        { detail: "Invalid request origin." },
        { status: 403 }
      );
    }

    // Protect state-changing requests against CSRF.
    if (!SAFE_METHODS.includes(request.method)) {
      if (!csrfIsValid(request)) {
        return NextResponse.json(
          { detail: "CSRF validation failed." },
          { status: 403 }
        );
      }
    }

    let accessToken = request.cookies.get(ACCESS_COOKIE)?.value;
    const refreshToken = request.cookies.get(REFRESH_COOKIE)?.value;

    if (!accessToken) {
      return NextResponse.json(
        { detail: "Authentication required. Please log in." },
        { status: 401 }
      );
    }

    const endpoint = path.map(encodeURIComponent).join("/");
    const targetUrl = new URL(`/api/${endpoint}/`, backendUrl);

    targetUrl.search = request.nextUrl.search;

    // Read the request body only once.
    const requestBody = SAFE_METHODS.includes(request.method)
      ? undefined
      : await request.arrayBuffer();

    // First request to Django.
    let backendResponse = await sendToBackend(
      request,
      targetUrl,
      accessToken,
      requestBody
    );

    let refreshedTokens:
      | { access: string; refresh?: string }
      | null = null;

    // Refresh once if the access token has expired.
    if (backendResponse.status === 401 && refreshToken) {
      refreshedTokens = await refreshAccessToken(
        refreshToken,
        backendUrl
      );

      if (refreshedTokens) {
        accessToken = refreshedTokens.access;

        // Retry using the same buffered request body.
        backendResponse = await sendToBackend(
          request,
          targetUrl,
          accessToken,
          requestBody
        );
      }
    }

    const responseBody = await backendResponse.arrayBuffer();

    const response = new NextResponse(responseBody, {
      status: backendResponse.status,
    });

    const responseContentType =
      backendResponse.headers.get("content-type");

    if (responseContentType) {
      response.headers.set("Content-Type", responseContentType);
    }

    response.headers.set("Cache-Control", "no-store");

    // Save refreshed tokens in HttpOnly cookies.
    if (refreshedTokens) {
      response.cookies.set(ACCESS_COOKIE, refreshedTokens.access, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/",
        maxAge: ACCESS_TOKEN_MAX_AGE,
      });

      if (refreshedTokens.refresh) {
        response.cookies.set(REFRESH_COOKIE, refreshedTokens.refresh, {
          httpOnly: true,
          secure: process.env.NODE_ENV === "production",
          sameSite: "lax",
          path: "/",
          maxAge: REFRESH_TOKEN_MAX_AGE,
        });
      }
    }

    // Clear authentication cookies if refresh fails.
    if (
      backendResponse.status === 401 &&
      refreshToken &&
      !refreshedTokens
    ) {
      clearAuthCookies(response);
    }

    // Issue a CSRF token if the user does not have one.
    if (!request.cookies.get(CSRF_COOKIE)?.value) {
      response.cookies.set(CSRF_COOKIE, createCsrfToken(), {
        httpOnly: false,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/",
        maxAge: REFRESH_TOKEN_MAX_AGE,
      });
    }

    return response;
  } catch (error) {
    console.error("Backend proxy error:", error);

    return NextResponse.json(
      { detail: "Unable to communicate with the backend." },
      { status: 500 }
    );
  }
}

export const GET = proxyRequest;
export const POST = proxyRequest;
export const PUT = proxyRequest;
export const PATCH = proxyRequest;
export const DELETE = proxyRequest;
export const HEAD = proxyRequest;
