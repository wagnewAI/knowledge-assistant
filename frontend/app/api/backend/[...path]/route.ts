
import { NextRequest, NextResponse } from "next/server";

const ACCESS_COOKIE = "researchai_access";
const CSRF_COOKIE = "researchai_csrf";
const CSRF_HEADER = "x-csrf-token";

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

    // Validate request origin.
    const origin = request.headers.get("origin");
    const expectedOrigin = request.nextUrl.origin;

    if (origin && origin !== expectedOrigin) {
      return NextResponse.json(
        { detail: "Invalid request origin." },
        { status: 403 }
      );
    }

    // Validate CSRF for state-changing requests.
    if (!SAFE_METHODS.includes(request.method)) {
      if (!csrfIsValid(request)) {
        return NextResponse.json(
          { detail: "CSRF validation failed." },
          { status: 403 }
        );
      }
    }

    const accessToken =
      request.cookies.get(ACCESS_COOKIE)?.value;

    if (!accessToken) {
      return NextResponse.json(
        { detail: "Authentication required. Please log in." },
        { status: 401 }
      );
    }

    const endpoint = path.map(encodeURIComponent).join("/");
    const targetUrl = new URL(`/api/${endpoint}/`, backendUrl);

    targetUrl.search = request.nextUrl.search;

    // Read request body only once.
    const requestBody = SAFE_METHODS.includes(request.method)
      ? undefined
      : await request.arrayBuffer();

    // Forward the request. Token refresh is handled only
    // by the dedicated session endpoint.
    const backendResponse = await sendToBackend(
      request,
      targetUrl,
      accessToken,
      requestBody
    );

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

    // Issue a CSRF token if one does not exist.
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
