import { NextRequest, NextResponse } from "next/server";
import { headers } from "next/headers";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { EnrollmentService } from "@/server/services/academic/enrollment-service";
import { handleApiError } from "@/helper/errors/handle-api-error";

const enrollmentService = new EnrollmentService();
const ADMIN_ROLES = new Set(["admin", "manager"]);
const uuidSchema = z.string().trim().uuid("Invalid enrollment ID.");

const enrollmentActionSchema = z
  .object({
    action: z.enum(["REVOKE", "EXTEND"]),
    extraMonths: z.number().int().min(1).max(24).optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.action === "EXTEND" && data.extraMonths === undefined) {
      ctx.addIssue({
        code: "custom",
        message: "extraMonths is required when extending validity.",
        path: ["extraMonths"],
      });
    }

    if (data.action === "REVOKE" && data.extraMonths !== undefined) {
      ctx.addIssue({
        code: "custom",
        message: "extraMonths is not allowed when revoking enrollment.",
        path: ["extraMonths"],
      });
    }
  });

type RouteContext = {
  params: Promise<{ id: string }>;
};

function isAdminOrManager(role?: string | null) {
  return ADMIN_ROLES.has(role?.toLowerCase() ?? "");
}

// POST /api/enrollments/:id/actions (Admin / Manager only)
export async function POST(req: NextRequest, { params }: RouteContext) {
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
          message: "You are not authorized to modify enrollments.",
          error: "You are not authorized to modify enrollments.",
        },
        { status: 403, headers: { "Cache-Control": "no-store" } },
      );
    }

    const enrollmentId = uuidSchema.parse((await params).id);
    const body: unknown = await req.json();
    const { action, extraMonths } = enrollmentActionSchema.parse(body);

    const result =
      action === "REVOKE"
        ? await enrollmentService.revokeEnrollment(enrollmentId)
        : await enrollmentService.extendValidity(enrollmentId, extraMonths!);

    return NextResponse.json(
      {
        success: true,
        message:
          action === "REVOKE"
            ? "Enrollment revoked successfully."
            : "Enrollment validity extended successfully.",
        data: result,
      },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error: unknown) {
    return handleApiError(error);
  }
}