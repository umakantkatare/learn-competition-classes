import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";

const ZOOM_API = "https://api.zoom.us/v2";
const ZOOM_OAUTH_URL = "https://zoom.us/oauth/token";

export async function POST(request: NextRequest) {
  try {
    // 1. Parse and validate request
    const body = await request.json();

    const topic =
      typeof body.topic === "string" && body.topic.trim()
        ? body.topic.trim()
        : "Live Class";

    const startTime =
      typeof body.startTime === "string" && body.startTime.trim()
        ? body.startTime.trim()
        : undefined;

    const duration = Number(body.duration ?? 30);

    if (topic.length > 200) {
      return NextResponse.json(
        { success: false, error: "Topic cannot exceed 200 characters" },
        { status: 400 },
      );
    }

    if (!Number.isInteger(duration) || duration < 1 || duration > 1440) {
      return NextResponse.json(
        { success: false, error: "Invalid meeting duration" },
        { status: 400 },
      );
    }

    if (startTime && !Number.isFinite(Date.parse(startTime))) {
      return NextResponse.json(
        { success: false, error: "Invalid meeting start time" },
        { status: 400 },
      );
    }

    // 2. Read Zoom credentials
    const accountId = process.env.ZOOM_ACCOUNT_ID?.trim();
    const clientId = process.env.ZOOM_SERVER_CLIENT_ID?.trim();
    const clientSecret = process.env.ZOOM_SERVER_CLIENT_SECRET?.trim();
    const hostUserId = process.env.ZOOM_HOST_USER_ID?.trim();

    if (!accountId || !clientId || !clientSecret || !hostUserId) {
      return NextResponse.json(
        { success: false, error: "Zoom credentials are missing" },
        { status: 500 },
      );
    }

    // IMPORTANT:
    // Verify Better Auth session and teacher/admin permissions here.
    // Only authorized teachers should create meetings.

    // 3. Generate Server-to-Server OAuth token
    const auth = Buffer.from(`${clientId}:${clientSecret}`).toString("base64");

    const tokenUrl = new URL(ZOOM_OAUTH_URL);
    tokenUrl.searchParams.set("grant_type", "account_credentials");
    tokenUrl.searchParams.set("account_id", accountId);

    const tokenRes = await fetch(tokenUrl, {
      method: "POST",
      headers: {
        Authorization: `Basic ${auth}`,
      },
      cache: "no-store",
      signal: AbortSignal.timeout(15000),
    });

    const tokenData = await tokenRes.json();

    if (!tokenRes.ok || !tokenData.access_token) {
      console.error("Zoom OAuth Error:", tokenData);

      return NextResponse.json(
        {
          success: false,
          error: "Failed to authenticate with Zoom",
        },
        { status: 502 },
      );
    }

    // 4. Create Zoom meeting
    const meetingPayload = {
      topic,
      type: startTime ? 2 : 1,
      ...(startTime && { start_time: startTime }),
      duration,
      timezone: "Asia/Kolkata",

      settings: {
        host_video: true,
        participant_video: true,

        // Students can join after host starts the meeting
        join_before_host: false,

        mute_upon_entry: true,

        // Students are admitted directly after host starts
        waiting_room: false,

        // Disable participant screen sharing if not required
        // allow_participants_to_share: false,
      },
    };

    const meetingRes = await fetch(
      `${ZOOM_API}/users/${encodeURIComponent(hostUserId)}/meetings`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${tokenData.access_token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(meetingPayload),
        cache: "no-store",
        signal: AbortSignal.timeout(15000),
      },
    );

    const meeting = await meetingRes.json();

    if (!meetingRes.ok) {
      console.error("Zoom Meeting Creation Error:", meeting);

      return NextResponse.json(
        {
          success: false,
          error: meeting.message || "Failed to create Zoom meeting",
        },
        { status: 502 },
      );
    }

    // 5. Return meeting details
    return NextResponse.json(
      {
        success: true,
        meetingId: meeting.id,
        meetingNumber: String(meeting.id),
        password: meeting.password,
        joinUrl: meeting.join_url,
        topic: meeting.topic,
        startTime: meeting.start_time,
        duration: meeting.duration,
        timezone: meeting.timezone,
        status: "SCHEDULED",
      },
      {
        status: 201,
        headers: {
          "Cache-Control": "no-store",
        },
      },
    );
  } catch (error) {
    console.error("Zoom Create Meeting Error:", error);

    const isTimeout = error instanceof Error && error.name === "TimeoutError";

    return NextResponse.json(
      {
        success: false,
        error: isTimeout
          ? "Zoom API request timed out"
          : error instanceof Error
            ? error.message
            : "Unknown server error",
      },
      { status: 500 },
    );
  }
}
