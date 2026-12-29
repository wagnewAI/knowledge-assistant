import { NextRequest, NextResponse } from "next/server";

const ACCESS_COOKIE = "researchai_access";
const REFRESH_COOKIE = "researchai_refresh";

const ACCESS_TOKEN_MAX_AGE = 15 * 60;
const REFRESH_TOKEN_MAX_AGE = 24 * 60 * 60;

export async function POST(request: NextRequest) {
  try {
    const refreshToken = request.cookies.get(REFRESH_COOKIE)?.value;

    if (!refreshToken) {
      return NextResponse.json(
        { detail: "Your session has expired. Please log in again." },
        { status: 401 }
      );
    }

    const backendUrl = process.env.DJANGO_API_URL;

    if (!backendUrl) {
      return NextResponse.json(
        { detail: "Authentication service is not configured." },
        { status: 500 }
      );
    }

    const backendResponse = await fetch(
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

    const data = await backendResponse.json();

    if (!backendResponse.ok) {
      const response = NextResponse.json(
        { detail: "Your session has expired. Please log in again." },
        { status: 401 }
      );

      response.cookies.delete(ACCESS_COOKIE);
      response.cookies.delete(REFRESH_COOKIE);

      return response;
    }

    if (typeof data.access !== "string") {
      return NextResponse.json(
        { detail: "Invalid refresh response." },
        { status: 502 }
      );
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

    response.cookies.set(ACCESS_COOKIE, data.access, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: ACCESS_TOKEN_MAX_AGE,
    });

    if (typeof data.refresh === "string") {
      response.cookies.set(REFRESH_COOKIE, data.refresh, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/",
        maxAge: REFRESH_TOKEN_MAX_AGE,
      });
    }

    return response;
  } catch (error) {
    console.error("Refresh route error:", error);

    return NextResponse.json(
      { detail: "Unable to refresh your session." },
      { status: 500 }
    );
  }
}