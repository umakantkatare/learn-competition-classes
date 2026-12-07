import { NextRequest, NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { EnrollmentService } from "@/server/services/academic/enrollment-service";
import { createEnrollmentSchema } from "@/validations/academic/academic-validations";
import { handleApiError } from "@/helper/errors/handle-api-error";

const enrollmentService = new EnrollmentService();
const ADMIN_ROLES = new Set(["admin", "manager"]);

function isAdminOrManager(role?: string | null) {
  return ADMIN_ROLES.has(role?.toLowerCase() ?? "");
}

// GET /api/enrollments?userId=<id>&includeBatch=true
export async function GET(req: NextRequest) {
  try {
    const session = await auth.api.getSession({
      headers: await headers(),
    });

    if (!session?.user?.id) {
      return NextResponse.json(
        {
          success: false,
          code: "UNAUTHORIZED",
          message: "Authentication required.",
          error: "Authentication required.",
        },
        { status: 401, headers: { "Cache-Control": "no-store" } },
      );
    }

    const requestedUserId = req.nextUrl.searchParams.get("userId")?.trim();
    const includeBatch =
      req.nextUrl.searchParams.get("includeBatch") === "true";

    const targetUserId = requestedUserId || session.user.id;

    if (
      targetUserId !== session.user.id &&
      !isAdminOrManager(session.user.role)
    ) {
      return NextResponse.json(
        {
          success: false,
          code: "FORBIDDEN",
          message: "You are not authorized to view these enrollments.",
          error: "You are not authorized to view these enrollments.",
        },
        { status: 403, headers: { "Cache-Control": "no-store" } },
      );
    }

    const enrollments = includeBatch
      ? await enrollmentService.getUserEnrollmentsWithBatch(targetUserId)
      : await enrollmentService.getUserEnrollments(targetUserId);

    return NextResponse.json(
      { success: true, data: enrollments },
      { status: 200, headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error: unknown) {
    return handleApiError(error);
  }
}

// POST /api/enrollments (Admin / Manager only)
export async function POST(req: NextRequest) {
  try {
    const session = await auth.api.getSession({
      headers: await headers(),
    });

    if (!session?.user?.id) {
      return NextResponse.json(
        {
          success: false,
          code: "UNAUTHORIZED",
          message: "Authentication required.",
          error: "Authentication required.",
        },
        { status: 401, headers: { "Cache-Control": "no-store" } },
      );
    }

    if (!isAdminOrManager(session.user.role)) {
      return NextResponse.json(
        {
          success: false,
          code: "FORBIDDEN",
          message: "You are not authorized to create enrollments.",
          error: "You are not authorized to create enrollments.",
        },
        { status: 403, headers: { "Cache-Control": "no-store" } },
      );
    }

    const body: unknown = await req.json();
    const { userId, batchId, orderId } = createEnrollmentSchema.parse(body);

    const enrollment = await enrollmentService.enrollStudent(
      userId,
      batchId,
      orderId || undefined,
    );

    return NextResponse.json(
      {
        success: true,
        message: "Student enrolled successfully.",
        data: enrollment,
      },
      { status: 201, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error: unknown) {
    return handleApiError(error);
  }
}