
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

    let accessToken: string | undefined = request.cookies.get(ACCESS_COOKIE)?.value;
    const refreshToken = request.cookies.get(REFRESH_COOKIE)?.value;

    let backendResponse: Response | null = null;

    // First, try the existing access token.
    if (accessToken) {
      backendResponse = await checkBackendSession(
        backendUrl,
        accessToken
      );
    }

    let refreshedTokens:
      | { access: string; refresh?: string }
      | null = null;

    // Refresh if access token is missing or expired.
    if (
      (!backendResponse || backendResponse.status === 401) &&
      refreshToken
    ) {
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
          const refreshedAccessToken = data.access;

          refreshedTokens = {
            access: refreshedAccessToken,
            refresh:
              typeof data.refresh === "string"
                ? data.refresh
                : undefined,
          };

          accessToken = refreshedAccessToken;

          // Verify the newly refreshed access token.
          backendResponse = await checkBackendSession(
            backendUrl,
            refreshedAccessToken
          );
        }
      }
    }

    // No valid session.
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

    // Session is valid.
    const response = NextResponse.json(
      { authenticated: true },
      {
        status: 200,
        headers: {
          "Cache-Control": "no-store",
        },
      }
    );

    // Save refreshed tokens.
    if (refreshedTokens) {
      response.cookies.set(
        ACCESS_COOKIE,
        refreshedTokens.access,
        {
          httpOnly: true,
          secure: process.env.NODE_ENV === "production",
          sameSite: "lax",
          path: "/",
          maxAge: ACCESS_TOKEN_MAX_AGE,
        }
      );

      if (refreshedTokens.refresh) {
        response.cookies.set(
          REFRESH_COOKIE,
          refreshedTokens.refresh,
          {
            httpOnly: true,
            secure: process.env.NODE_ENV === "production",
            sameSite: "lax",
            path: "/",
            maxAge: REFRESH_TOKEN_MAX_AGE,
          }
        );
      }
    }

    // Ensure CSRF cookie exists.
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
