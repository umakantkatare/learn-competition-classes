import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { LectureService } from "@/server/services/academic/lecture-service";
import { updateLectureSchema } from "@/validations/academic/academic-validations";
import { requireAdminOrManager } from "@/lib/authorize";
import { handleApiError } from "@/helper/errors/handle-api-error";

const lectureService = new LectureService();
const uuidSchema = z.string().trim().uuid("Invalid lecture ID.");

type RouteContext = {
  params: Promise<{ id: string }>;
};

// GET /api/lectures/:id
export async function GET(_req: NextRequest, { params }: RouteContext) {
  try {
    const id = uuidSchema.parse((await params).id);
    const lecture = await lectureService.getLectureById(id);

    return NextResponse.json(
      { success: true, data: lecture },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error: unknown) {
    return handleApiError(error);
  }
}

// PATCH /api/lectures/:id (Admin / Manager only)
export async function PATCH(req: NextRequest, { params }: RouteContext) {
  try {
    const access = await requireAdminOrManager();

    if (!access.authorized) {
      const message =
        access.status === 401
          ? "Authentication required."
          : "You do not have permission to update lectures.";

      return NextResponse.json(
        { success: false, message, error: message },
        { status: access.status },
      );
    }

    const id = uuidSchema.parse((await params).id);
    const body: unknown = await req.json();
    const validatedData = updateLectureSchema.parse(body);

    const updatedLecture = await lectureService.updateLecture(
      id,
      validatedData,
    );

    return NextResponse.json(
      {
        success: true,
        message: "Lecture updated successfully.",
        data: updatedLecture,
      },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error: unknown) {
    return handleApiError(error);
  }
}

// DELETE /api/lectures/:id (Admin / Manager only)
export async function DELETE(_req: NextRequest, { params }: RouteContext) {
  try {
    const access = await requireAdminOrManager();

    if (!access.authorized) {
      const message =
        access.status === 401
          ? "Authentication required."
          : "You do not have permission to delete lectures.";

      return NextResponse.json(
        { success: false, message, error: message },
        { status: access.status },
      );
    }

    const id = uuidSchema.parse((await params).id);
    const deletedLecture = await lectureService.deleteLecture(id);

    return NextResponse.json(
      {
        success: true,
        message: "Lecture deleted successfully.",
        data: deletedLecture,
      },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error: unknown) {
    return handleApiError(error);
  }
}