import { NextResponse } from "next/server";

export const runtime = "nodejs";

export async function POST() {
  return NextResponse.json(
    {
      success: false,
      code: "ROUTE_DEPRECATED",
      message: "Use POST /api/live-classes to schedule a live class.",
      error: "Use POST /api/live-classes to schedule a live class.",
    },
    { status: 410, headers: { "Cache-Control": "no-store" } },
  );
}
