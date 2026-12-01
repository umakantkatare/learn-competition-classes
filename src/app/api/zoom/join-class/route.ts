import { NextRequest, NextResponse } from "next/server";
import { SignJWT } from "jose";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();

    const meetingNumber = String(body.meetingNumber ?? "").trim();
    const role = Number(body.role);

    // 1. Validate input
    if (!meetingNumber || !/^\d+$/.test(meetingNumber)) {
      return NextResponse.json(
        { success: false, error: "Invalid meeting number" },
        { status: 400 },
      );
    }

    if (![0, 1].includes(role)) {
      return NextResponse.json(
        {
          success: false,
          error: "Invalid role. Use 0 for student and 1 for teacher.",
        },
        { status: 400 },
      );
    }

    // IMPORTANT:
    // Authenticate the user and verify their role and meeting access
    // using your server-side session and database.
    // Never trust the client-provided role in production.

    // 2. Meeting SDK credentials
    const sdkKey = process.env.ZOOM_MEETING_SDK_CLIENT_ID?.trim();
    const sdkSecret = process.env.ZOOM_MEETING_SDK_CLIENT_SECRET?.trim();

    if (!sdkKey || !sdkSecret) {
      return NextResponse.json(
        { success: false, error: "Meeting SDK credentials missing" },
        { status: 500 },
      );
    }

    // 3. Generate Meeting SDK Signature
    const iat = Math.floor(Date.now() / 1000) - 30;
    const exp = iat + 60 * 60 * 2;

    const signature = await new SignJWT({
      sdkKey,
      mn: meetingNumber,
      role,
      iat,
      exp,
      appKey: sdkKey,
      tokenExp: exp,
    })
      .setProtectedHeader({ alg: "HS256", typ: "JWT" })
      .sign(new TextEncoder().encode(sdkSecret));

    // 4. Generate ZAK token only for teacher
    let zakToken: string | null = null;

    if (role === 1) {
      const accountId = process.env.ZOOM_ACCOUNT_ID?.trim();
      const clientId = process.env.ZOOM_SERVER_CLIENT_ID?.trim();
      const clientSecret = process.env.ZOOM_SERVER_CLIENT_SECRET?.trim();
      const hostUserId = process.env.ZOOM_HOST_USER_ID?.trim();

      if (!accountId || !clientId || !clientSecret || !hostUserId) {
        return NextResponse.json(
          {
            success: false,
            error: "Zoom Server OAuth credentials missing",
          },
          { status: 500 },
        );
      }

      // 5. Generate OAuth Access Token
      const auth = Buffer.from(`${clientId}:${clientSecret}`).toString(
        "base64",
      );

      const tokenUrl = new URL("https://zoom.us/oauth/token");

      tokenUrl.searchParams.set("grant_type", "account_credentials");
      tokenUrl.searchParams.set("account_id", accountId);

      const tokenRes = await fetch(tokenUrl, {
        method: "POST",
        headers: {
          Authorization: `Basic ${auth}`,
        },
        cache: "no-store",
      });

      const tokenData = await tokenRes.json();

      if (!tokenRes.ok || !tokenData.access_token) {
        console.error("Zoom OAuth Error:", tokenData);

        return NextResponse.json(
          {
            success: false,
            error: "Failed to generate Zoom access token",
          },
          { status: 502 },
        );
      }

      // 6. Generate Teacher ZAK Token
      const zakUrl = new URL(
        `https://api.zoom.us/v2/users/${encodeURIComponent(hostUserId)}/token`,
      );

      zakUrl.searchParams.set("type", "zak");

      const zakRes = await fetch(zakUrl, {
        method: "GET",
        headers: {
          Authorization: `Bearer ${tokenData.access_token}`,
        },
        cache: "no-store",
      });

      const zakData = await zakRes.json();

      if (!zakRes.ok || !zakData.token) {
        console.error("Zoom ZAK Error:", {
          status: zakRes.status,
          response: zakData,
          hostUserId,
        });

        return NextResponse.json(
          {
            success: false,
            error: "Failed to generate teacher ZAK token",
          },
          { status: 502 },
        );
      }

      zakToken = zakData.token;
    }

    // 7. Return Join Configuration
    return NextResponse.json(
      {
        success: true,
        meetingNumber,
        role,
        signature,
        zakToken,
      },
      {
        headers: {
          "Cache-Control": "no-store",
        },
      },
    );
  } catch (error) {
    console.error("Zoom Join Config Error:", error);

    return NextResponse.json(
      {
        success: false,
        error:
          error instanceof Error
            ? error.message
            : "Failed to generate join configuration",
      },
      { status: 500 },
    );
  }
}
