
import { NextRequest, NextResponse } from "next/server";

const ACCESS_COOKIE = "researchai_access";
const REFRESH_COOKIE = "researchai_refresh";

const ACCESS_TOKEN_MAX_AGE = 15 * 60;
const REFRESH_TOKEN_MAX_AGE = 24 * 60 * 60;

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();

    const { username, password } = body;

    if (
      typeof username !== "string" ||
      typeof password !== "string" ||
      !username.trim() ||
      !password
    ) {
      return NextResponse.json(
        { detail: "Username and password are required." },
        { status: 400 }
      );
    }

    const backendUrl = process.env.DJANGO_API_URL;

    if (!backendUrl) {
      console.error("DJANGO_API_URL is not configured.");

      return NextResponse.json(
        { detail: "Authentication service is not configured." },
        { status: 500 }
      );
    }

    const backendResponse = await fetch(
      `${backendUrl}/api/accounts/login/`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          username,
          password,
        }),
        cache: "no-store",
      }
    );

    const data = await backendResponse.json();

    if (!backendResponse.ok) {
      return NextResponse.json(
        data,
        {
          status: backendResponse.status,
          headers: {
            "Cache-Control": "no-store",
          },
        }
      );
    }

    if (
      typeof data.access !== "string" ||
      typeof data.refresh !== "string"
    ) {
      return NextResponse.json(
        { detail: "Invalid authentication response." },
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

    const csrfBytes = crypto.getRandomValues(new Uint8Array(32));

    const csrfToken = Array.from(csrfBytes, (byte) =>
      byte.toString(16).padStart(2, "0")
    ).join("");

    response.cookies.set("researchai_csrf", csrfToken, {
      httpOnly: false,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: 24 * 60 * 60,
    });

    const secure = process.env.NODE_ENV === "production";

    response.cookies.set(ACCESS_COOKIE, data.access, {
      httpOnly: true,
      secure,
      sameSite: "lax",
      path: "/",
      maxAge: ACCESS_TOKEN_MAX_AGE,
    });

    response.cookies.set(REFRESH_COOKIE, data.refresh, {
      httpOnly: true,
      secure,
      sameSite: "lax",
      path: "/",
      maxAge: REFRESH_TOKEN_MAX_AGE,
    });

    return response;
  } catch (error) {
    console.error("Login route error:", error);

    return NextResponse.json(
      { detail: "Unable to complete login." },
      { status: 500 }
    );
  }
}
