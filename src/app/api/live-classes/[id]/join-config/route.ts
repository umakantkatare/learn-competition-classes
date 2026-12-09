import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { isValidUserRole } from "@/lib/permissions";
import { handleApiError } from "@/helper/errors/handle-api-error";
import { liveSessionService } from "@/server/services/live-class/live-session.service";

export const runtime = "nodejs";
const idSchema = z.string().trim().uuid();

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await auth.api.getSession({ headers: request.headers });
    if (!session?.user?.id || !isValidUserRole(session.user.role)) {
      return NextResponse.json(
        { success: false, code: "UNAUTHORIZED", message: "Authentication required.", error: "Authentication required." },
        { status: 401, headers: { "Cache-Control": "no-store" } },
      );
    }
    const id = idSchema.parse((await params).id);
    const config = await liveSessionService.getStudentJoinConfig(id, { id: session.user.id, role: session.user.role });
    return NextResponse.json(
      { success: true, data: config },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error: unknown) {
    return handleApiError(error);
  }
}
