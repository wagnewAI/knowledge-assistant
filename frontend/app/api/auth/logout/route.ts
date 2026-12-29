
import { NextRequest, NextResponse } from "next/server";

const ACCESS_COOKIE = "researchai_access";
const REFRESH_COOKIE = "researchai_refresh";
const CSRF_COOKIE = "researchai_csrf";

const ACCESS_MAX_AGE = 15 * 60;
const REFRESH_MAX_AGE = 24 * 60 * 60;

function clearAuthCookies(response: NextResponse) {
  const secure = process.env.NODE_ENV === "production";

  response.cookies.set(ACCESS_COOKIE, "", {
    httpOnly: true,
    secure,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });

  response.cookies.set(REFRESH_COOKIE, "", {
    httpOnly: true,
    secure,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });

  response.cookies.set(CSRF_COOKIE, "", {
    secure,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
}

export async function POST(request: NextRequest) {
  const csrfCookie = request.cookies.get(CSRF_COOKIE)?.value;
  const csrfHeader = request.headers.get("X-CSRF-Token");

  if (!csrfCookie || !csrfHeader || csrfCookie !== csrfHeader) {
    return NextResponse.json(
      { error: "Invalid CSRF token." },
      { status: 403 }
    );
  }

  const backendUrl = process.env.DJANGO_API_URL;

  if (!backendUrl) {
    return NextResponse.json(
      { error: "Backend URL is not configured." },
      { status: 500 }
    );
  }

  let accessToken = request.cookies.get(ACCESS_COOKIE)?.value;
  let refreshToken = request.cookies.get(REFRESH_COOKIE)?.value;

  let revoked = false;

  try {
    if (refreshToken) {
      // Refresh access if it is missing.
      if (!accessToken) {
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

          accessToken = data.access;
          refreshToken = data.refresh ?? refreshToken;
        }
      }

      // Attempt to blacklist the current refresh token.
      if (accessToken) {
        const logoutResponse = await fetch(
          `${backendUrl}/api/accounts/logout/`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${accessToken}`,
            },
            body: JSON.stringify({
              refresh: refreshToken,
            }),
            cache: "no-store",
          }
        );

        revoked = logoutResponse.ok;
      }
    }
  } catch (error) {
    console.error("Backend logout failed:", error);
  }

  const response = NextResponse.json({
    authenticated: false,
    refreshTokenRevoked: revoked,
  });

  clearAuthCookies(response);

  return response;
}
