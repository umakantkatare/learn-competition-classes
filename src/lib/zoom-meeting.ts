import "server-only";
import { SignJWT } from "jose";

const ZOOM_API = process.env.ZOOM_API;
const ZOOM_OAUTH_URL = process.env.ZOOM_OAUTH_URL;

export class ZoomIntegrationError extends Error {
  constructor(
    message: string,
    public readonly statusCode: 502 | 504 = 502,
  ) {
    super(message);
    this.name = "ZoomIntegrationError";
  }
}

export type ZoomMeeting = {
  id: string | number;
  uuid: string | null;
  password: string | null;
  join_url: string | null;
  topic: string;
  start_time: string | null;
  duration: number;
  timezone: string | null;
};

type ZoomMeetingInput = {
  topic: string;
  startTime?: Date;
  durationMinutes: number;
};

type ZoomCredentials = {
  accountId: string;
  clientId: string;
  clientSecret: string;
  hostUserId: string;
};

function getZoomServerCredentials(): ZoomCredentials {
  const accountId = process.env.ZOOM_ACCOUNT_ID?.trim();
  const clientId = process.env.ZOOM_SERVER_CLIENT_ID?.trim();
  const clientSecret = process.env.ZOOM_SERVER_CLIENT_SECRET?.trim();
  const hostUserId = process.env.ZOOM_HOST_USER_ID?.trim();

  if (!accountId || !clientId || !clientSecret || !hostUserId) {
    throw new ZoomIntegrationError("Zoom credentials are not configured.");
  }

  return { accountId, clientId, clientSecret, hostUserId };
}

async function getZoomAccessToken(
  credentials: ZoomCredentials,
): Promise<string> {
  if (!ZOOM_OAUTH_URL) {
    throw new ZoomIntegrationError("Zoom OAuth URL is not configured.");
  }

  const auth = Buffer.from(
    `${credentials.clientId}:${credentials.clientSecret}`,
  ).toString("base64");
  const tokenUrl = new URL(ZOOM_OAUTH_URL);
  tokenUrl.searchParams.set("grant_type", "account_credentials");
  tokenUrl.searchParams.set("account_id", credentials.accountId);

  const response = await fetch(tokenUrl, {
    method: "POST",
    headers: { Authorization: `Basic ${auth}` },
    cache: "no-store",
    signal: AbortSignal.timeout(15000),
  });
  const data = await readJson(response);

  if (
    !response.ok ||
    !isRecord(data) ||
    typeof data.access_token !== "string" ||
    !data.access_token
  ) {
    console.error("[ZOOM_AUTHENTICATION_FAILED]", {
      status: response.status,
    });
    throw new ZoomIntegrationError("Failed to authenticate with Zoom.");
  }

  return data.access_token;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    console.error("[ZOOM_INVALID_RESPONSE]", { status: response.status });
    throw new ZoomIntegrationError("Zoom returned an invalid response.");
  }
}

function getZoomApiEndpoint(path: string): string {
  if (!ZOOM_API) {
    throw new ZoomIntegrationError("Zoom API URL is not configured.");
  }

  try {
    return new URL(path, `${ZOOM_API.replace(/\/+$/, "")}/`).toString();
  } catch {
    throw new ZoomIntegrationError("Zoom API URL is invalid.");
  }
}

function asOptionalString(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

export async function createZoomMeeting({
  topic,
  startTime,
  durationMinutes,
}: ZoomMeetingInput): Promise<ZoomMeeting> {
  const credentials = getZoomServerCredentials();

  if (
    !topic.trim() ||
    topic.length > 200 ||
    !Number.isInteger(durationMinutes) ||
    durationMinutes < 1 ||
    durationMinutes > 1440 ||
    (startTime !== undefined && !Number.isFinite(startTime.getTime()))
  ) {
    throw new ZoomIntegrationError("Invalid Zoom meeting details.");
  }

  try {
    const accessToken = await getZoomAccessToken(credentials);

    const meetingResponse = await fetch(
      getZoomApiEndpoint(
        `users/${encodeURIComponent(credentials.hostUserId)}/meetings`,
      ),
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          topic: topic.trim(),
          type: startTime ? 2 : 1,
          ...(startTime && { start_time: startTime.toISOString() }),
          duration: durationMinutes,
          timezone: "Asia/Kolkata",
          settings: {
            host_video: true,
            participant_video: true,
            join_before_host: false,
            mute_upon_entry: true,
            waiting_room: false,
          },
        }),
        cache: "no-store",
        signal: AbortSignal.timeout(15000),
      },
    );
    const meetingData = await readJson(meetingResponse);

    if (!meetingResponse.ok || !isRecord(meetingData)) {
      throw new ZoomIntegrationError("Failed to create Zoom meeting.");
    }

    const meetingId =
      typeof meetingData.id === "number" || typeof meetingData.id === "string"
        ? meetingData.id
        : "";

    if (!String(meetingId)) {
      throw new ZoomIntegrationError("Zoom returned an invalid meeting.");
    }

    return {
      id: meetingId,
      uuid: asOptionalString(meetingData.uuid),
      password: asOptionalString(meetingData.password),
      join_url: asOptionalString(meetingData.join_url),
      topic:
        typeof meetingData.topic === "string"
          ? meetingData.topic
          : topic.trim(),
      start_time: asOptionalString(meetingData.start_time),
      duration:
        typeof meetingData.duration === "number"
          ? meetingData.duration
          : durationMinutes,
      timezone: asOptionalString(meetingData.timezone),
    };
  } catch (error) {
    if (error instanceof ZoomIntegrationError) {
      throw error;
    }

    if (error instanceof Error && error.name === "TimeoutError") {
      throw new ZoomIntegrationError("Zoom API request timed out.", 504);
    }

    throw new ZoomIntegrationError("Unable to communicate with Zoom.");
  }
}

export async function generateMeetingSdkSignature(
  meetingNumber: string,
  role: 0 | 1,
): Promise<string> {
  const sdkKey = process.env.ZOOM_MEETING_SDK_CLIENT_ID?.trim();
  const sdkSecret = process.env.ZOOM_MEETING_SDK_CLIENT_SECRET?.trim();

  if (!sdkKey || !sdkSecret) {
    throw new ZoomIntegrationError(
      "Meeting SDK credentials are not configured.",
    );
  }
  if (!/^\d+$/.test(meetingNumber)) {
    throw new ZoomIntegrationError("Invalid Zoom meeting number.");
  }

  const iat = Math.floor(Date.now() / 1000) - 30;
  const exp = iat + 60 * 60 * 2;

  return new SignJWT({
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
}

export async function getZoomZakToken(): Promise<string> {
  const credentials = getZoomServerCredentials();

  try {
    const accessToken = await getZoomAccessToken(credentials);
    const zakUrl = new URL(
      getZoomApiEndpoint(
        `users/${encodeURIComponent(credentials.hostUserId)}/token`,
      ),
    );
    zakUrl.searchParams.set("type", "zak");

    const response = await fetch(zakUrl, {
      method: "GET",
      headers: { Authorization: `Bearer ${accessToken}` },
      cache: "no-store",
      signal: AbortSignal.timeout(15000),
    });
    const data = await readJson(response);

    if (
      !response.ok ||
      !isRecord(data) ||
      typeof data.token !== "string" ||
      !data.token
    ) {
      console.error("[ZOOM_ZAK_REQUEST_FAILED]", {
        status: response.status,
      });
      throw new ZoomIntegrationError(
        "Failed to generate the teacher ZAK token.",
      );
    }

    return data.token;
  } catch (error) {
    if (error instanceof ZoomIntegrationError) throw error;
    if (error instanceof Error && error.name === "TimeoutError") {
      throw new ZoomIntegrationError("Zoom ZAK request timed out.", 504);
    }
    throw new ZoomIntegrationError("Unable to generate the teacher ZAK token.");
  }
}

export async function cancelZoomMeeting(meetingNumber: string): Promise<void> {
  if (!meetingNumber.trim()) {
    throw new ZoomIntegrationError("Invalid Zoom meeting number.");
  }

  const credentials = getZoomServerCredentials();

  try {
    const accessToken = await getZoomAccessToken(credentials);
    const response = await fetch(
      getZoomApiEndpoint(`meetings/${encodeURIComponent(meetingNumber.trim())}`),
      {
        method: "DELETE",
        headers: { Authorization: `Bearer ${accessToken}` },
        cache: "no-store",
        signal: AbortSignal.timeout(15000),
      },
    );

    if (!response.ok && response.status !== 404) {
      throw new ZoomIntegrationError("Failed to cancel the Zoom meeting.");
    }
  } catch (error) {
    if (error instanceof ZoomIntegrationError) throw error;
    if (error instanceof Error && error.name === "TimeoutError") {
      throw new ZoomIntegrationError("Zoom cancellation timed out.", 504);
    }
    throw new ZoomIntegrationError("Unable to cancel the Zoom meeting.");
  }
}
