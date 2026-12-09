import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { isValidUserRole, ROLES } from "@/lib/permissions";
import { handleApiError } from "@/helper/errors/handle-api-error";
import { liveSessionService } from "@/server/services/live-class/live-session.service";

export const runtime = "nodejs";
const idSchema = z.string().trim().uuid();

async function getActor(request: NextRequest) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session?.user?.id || !isValidUserRole(session.user.role)) return null;
  return { id: session.user.id, role: session.user.role };
}

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const actor = await getActor(request);
    if (!actor) return NextResponse.json(
      { success: false, code: "UNAUTHORIZED", message: "Authentication required.", error: "Authentication required." },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
    const id = idSchema.parse((await params).id);
    const session = await liveSessionService.getLiveClass(id, actor);
    return NextResponse.json({ success: true, data: session }, { status: 200, headers: { "Cache-Control": "no-store" } });
  } catch (error: unknown) {
    return handleApiError(error);
  }
}

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const actor = await getActor(request);
    if (!actor) return NextResponse.json(
      { success: false, code: "UNAUTHORIZED", message: "Authentication required.", error: "Authentication required." },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
    if (actor.role !== ROLES.ADMIN && actor.role !== ROLES.MANAGER) return NextResponse.json(
      { success: false, code: "FORBIDDEN", message: "Only admins and managers can update live classes.", error: "Only admins and managers can update live classes." },
      { status: 403, headers: { "Cache-Control": "no-store" } },
    );
    const id = idSchema.parse((await params).id);
    const updated = await liveSessionService.updateLiveClass(id, await request.json(), actor);
    return NextResponse.json({ success: true, message: "Live class updated successfully.", data: updated }, { status: 200, headers: { "Cache-Control": "no-store" } });
  } catch (error: unknown) {
    return handleApiError(error);
  }
}

export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const actor = await getActor(request);
    if (!actor) return NextResponse.json(
      { success: false, code: "UNAUTHORIZED", message: "Authentication required.", error: "Authentication required." },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
    if (actor.role !== ROLES.ADMIN && actor.role !== ROLES.MANAGER) return NextResponse.json(
      { success: false, code: "FORBIDDEN", message: "Only admins and managers can cancel live classes.", error: "Only admins and managers can cancel live classes." },
      { status: 403, headers: { "Cache-Control": "no-store" } },
    );
    const id = idSchema.parse((await params).id);
    const cancelled = await liveSessionService.cancelLiveClass(id, actor);
    return NextResponse.json({ success: true, message: "Live class cancelled successfully.", data: cancelled }, { status: 200, headers: { "Cache-Control": "no-store" } });
  } catch (error: unknown) {
    return handleApiError(error);
  }
}
