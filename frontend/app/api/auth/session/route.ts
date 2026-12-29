
import { NextRequest, NextResponse } from "next/server";

const ACCESS_COOKIE = "researchai_access";
const REFRESH_COOKIE = "researchai_refresh";
const CSRF_COOKIE = "researchai_csrf";

const ACCESS_TOKEN_MAX_AGE = 15 * 60;
const REFRESH_TOKEN_MAX_AGE = 24 * 60 * 60;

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

export async function GET(request: NextRequest) {
  try {
    const backendUrl = process.env.DJANGO_API_URL;

    if (!backendUrl) {
      return NextResponse.json(
        { authenticated: false },
        { status: 500 }
      );
    }

    let accessToken = request.cookies.get(ACCESS_COOKIE)?.value;
    const refreshToken = request.cookies.get(REFRESH_COOKIE)?.value;

    if (!accessToken) {
      return NextResponse.json(
        { authenticated: false },
        { status: 401 }
      );
    }

    let backendResponse = await checkBackendSession(
      backendUrl,
      accessToken
    );

    let refreshedTokens:
      | { access: string; refresh?: string }
      | null = null;

    if (backendResponse.status === 401 && refreshToken) {
      const refreshResponse = await fetch(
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

      if (refreshResponse.ok) {
        const data = await refreshResponse.json();

        if (typeof data.access === "string") {
          refreshedTokens = {
            access: data.access,
            refresh:
              typeof data.refresh === "string"
                ? data.refresh
                : undefined,
          };

        const refreshedAccessToken: string = data.access;

        accessToken = refreshedAccessToken;

        backendResponse = await checkBackendSession(
            backendUrl,
            refreshedAccessToken
        );
        }
      }
    }

    if (!backendResponse.ok) {
      const response = NextResponse.json(
        { authenticated: false },
        { status: 401 }
      );

      response.cookies.delete(ACCESS_COOKIE);
      response.cookies.delete(REFRESH_COOKIE);

      return response;
    }

    const response = NextResponse.json(
      { authenticated: true },
      {
        status: 200,
        headers: {
          "Cache-Control": "no-store",
        },
      }
    );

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

    if (!request.cookies.get(CSRF_COOKIE)?.value) {
      const bytes = crypto.getRandomValues(new Uint8Array(32));

      const csrfToken = Array.from(bytes, (byte) =>
        byte.toString(16).padStart(2, "0")
      ).join("");

      response.cookies.set(CSRF_COOKIE, csrfToken, {
        httpOnly: false,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/",
        maxAge: REFRESH_TOKEN_MAX_AGE,
      });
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
