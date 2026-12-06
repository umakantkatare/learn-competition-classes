import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { TeacherService } from "@/server/services/academic/teacher-service";
import { requireAdminOrManager } from "@/lib/authorize";
import { updateTeacherSchema } from "@/validations/academic/teacher-validations";
import { handleApiError } from "@/helper/errors/handle-api-error";

const teacherService = new TeacherService();
const uuidSchema = z.string().trim().uuid("Invalid teacher ID.");

type RouteContext = {
  params: Promise<{ id: string }>;
};

// GET /api/teachers/:id
export async function GET(_req: NextRequest, { params }: RouteContext) {
  try {
    const id = uuidSchema.parse((await params).id);
    const profile = await teacherService.getProfileById(id);

    return NextResponse.json(
      {
        success: true,
        message: "Teacher profile fetched successfully.",
        data: profile,
      },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error: unknown) {
    return handleApiError(error);
  }
}

// PATCH /api/teachers/:id (Admin / Manager only)
export async function PATCH(req: NextRequest, { params }: RouteContext) {
  try {
    const access = await requireAdminOrManager();

    if (!access.authorized) {
      const message =
        access.status === 401
          ? "Authentication required."
          : "Unauthorized: Admin or Manager access required.";

      return NextResponse.json(
        { success: false, message, error: message },
        { status: access.status },
      );
    }

    const id = uuidSchema.parse((await params).id);
    const body: unknown = await req.json();
    const validatedData = updateTeacherSchema.parse(body);

    const updatedProfile = await teacherService.updateProfile(
      id,
      validatedData,
    );

    return NextResponse.json(
      {
        success: true,
        message: "Teacher profile updated successfully.",
        data: updatedProfile,
      },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error: unknown) {
    return handleApiError(error);
  }
}

// DELETE /api/teachers/:id (Admin / Manager only — deletes profile, not auth user)
export async function DELETE(_req: NextRequest, { params }: RouteContext) {
  try {
    const access = await requireAdminOrManager();

    if (!access.authorized) {
      const message =
        access.status === 401
          ? "Authentication required."
          : "Unauthorized: Admin or Manager access required.";

      return NextResponse.json(
        { success: false, message, error: message },
        { status: access.status },
      );
    }

    const id = uuidSchema.parse((await params).id);
    const deleted = await teacherService.deleteProfile(id);

    return NextResponse.json(
      {
        success: true,
        message: deleted.message,
        data: { id: deleted.id },
      },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error: unknown) {
    return handleApiError(error);
  }
}