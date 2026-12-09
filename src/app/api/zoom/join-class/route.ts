import { NextResponse } from "next/server";

export const runtime = "nodejs";

export async function POST() {
  return NextResponse.json(
    {
      success: false,
      code: "ROUTE_DEPRECATED",
      message: "Use the live-class start or join-config route.",
      error: "Use the live-class start or join-config route.",
    },
    { status: 410, headers: { "Cache-Control": "no-store" } },
  );
}
