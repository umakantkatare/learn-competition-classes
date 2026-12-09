import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { isValidUserRole, ROLES } from "@/lib/permissions";
import { handleApiError } from "@/helper/errors/handle-api-error";
import { liveSessionService } from "@/server/services/live-class/live-session.service";

export const runtime = "nodejs";

async function getActor(request: NextRequest) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session?.user?.id) return null;
  if (!isValidUserRole(session.user.role)) return null;
  return { id: session.user.id, role: session.user.role };
}

export async function GET(request: NextRequest) {
  try {
    const actor = await getActor(request);
    if (!actor) {
      return NextResponse.json(
        { success: false, code: "UNAUTHORIZED", message: "Authentication required.", error: "Authentication required." },
        { status: 401, headers: { "Cache-Control": "no-store" } },
      );
    }

    const sessions = await liveSessionService.listLiveClasses(actor);
    return NextResponse.json(
      { success: true, data: sessions },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error: unknown) {
    return handleApiError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const actor = await getActor(request);
    if (!actor) {
      return NextResponse.json(
        { success: false, code: "UNAUTHORIZED", message: "Authentication required.", error: "Authentication required." },
        { status: 401, headers: { "Cache-Control": "no-store" } },
      );
    }
    if (actor.role !== ROLES.ADMIN && actor.role !== ROLES.MANAGER) {
      return NextResponse.json(
        { success: false, code: "FORBIDDEN", message: "Only admins and managers can schedule live classes.", error: "Only admins and managers can schedule live classes." },
        { status: 403, headers: { "Cache-Control": "no-store" } },
      );
    }

    const body: unknown = await request.json();
    const session = await liveSessionService.scheduleLiveClass(body, actor.id, actor.role);
    return NextResponse.json(
      { success: true, message: "Live class scheduled successfully.", data: session },
      { status: 201, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error: unknown) {
    return handleApiError(error);
  }
}
