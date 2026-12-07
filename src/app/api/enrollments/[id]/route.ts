import { NextRequest, NextResponse } from "next/server";
import { headers } from "next/headers";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { EnrollmentService } from "@/server/services/academic/enrollment-service";
import { updateEnrollmentSchema } from "@/validations/academic/academic-validations";
import { handleApiError } from "@/helper/errors/handle-api-error";

const enrollmentService = new EnrollmentService();
const ADMIN_ROLES = new Set(["admin", "manager"]);
const uuidSchema = z.string().trim().uuid("Invalid enrollment ID.");

type RouteContext = {
  params: Promise<{ id: string }>;
};

function isAdminOrManager(role?: string | null) {
  return ADMIN_ROLES.has(role?.toLowerCase() ?? "");
}

// PATCH /api/enrollments/:id (Admin / Manager only)
export async function PATCH(req: NextRequest, { params }: RouteContext) {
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
          message: "You are not authorized to update enrollments.",
          error: "You are not authorized to update enrollments.",
        },
        { status: 403, headers: { "Cache-Control": "no-store" } },
      );
    }

    const enrollmentId = uuidSchema.parse((await params).id);
    const body: unknown = await req.json();
    const validatedData = updateEnrollmentSchema.parse(body);

    const updatedEnrollment = await enrollmentService.updateEnrollment(
      enrollmentId,
      validatedData,
    );

    return NextResponse.json(
      {
        success: true,
        message: "Enrollment updated successfully.",
        data: updatedEnrollment,
      },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error: unknown) {
    return handleApiError(error);
  }
}