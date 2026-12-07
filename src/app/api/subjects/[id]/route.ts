import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { SubjectService } from "@/server/services/academic/subject-service";
import { updateSubjectSchema } from "@/validations/academic/academic-validations";
import { requireAdminOrManager } from "@/lib/authorize";
import { handleApiError } from "@/helper/errors/handle-api-error";

const subjectService = new SubjectService();
const uuidSchema = z.string().trim().uuid("Invalid subject ID.");

type RouteContext = {
  params: Promise<{ id: string }>;
};

// GET /api/subjects/:id
export async function GET(_req: NextRequest, { params }: RouteContext) {
  try {
    const id = uuidSchema.parse((await params).id);
    const subject = await subjectService.getSubjectById(id);

    return NextResponse.json(
      { success: true, data: subject },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error: unknown) {
    return handleApiError(error);
  }
}

// PATCH /api/subjects/:id
export async function PATCH(req: NextRequest, { params }: RouteContext) {
  try {
    const access = await requireAdminOrManager();

    if (!access.authorized) {
      const message =
        access.status === 401
          ? "Authentication required."
          : "You do not have permission to update subjects.";

      return NextResponse.json(
        { success: false, message, error: message },
        { status: access.status },
      );
    }

    const id = uuidSchema.parse((await params).id);
    const body: unknown = await req.json();
    const validatedData = updateSubjectSchema.parse(body);
    const currentSubject = await subjectService.getSubjectById(id);

    const updatedSubject = await subjectService.updateSubject(
      id,
      { ...validatedData, name: validatedData.name ?? currentSubject.name },
    );

    return NextResponse.json(
      {
        success: true,
        message: "Subject updated successfully.",
        data: updatedSubject,
      },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error: unknown) {
    return handleApiError(error);
  }
}

// DELETE /api/subjects/:id
export async function DELETE(_req: NextRequest, { params }: RouteContext) {
  try {
    const access = await requireAdminOrManager();

    if (!access.authorized) {
      const message =
        access.status === 401
          ? "Authentication required."
          : "You do not have permission to delete subjects.";

      return NextResponse.json(
        { success: false, message, error: message },
        { status: access.status },
      );
    }

    const id = uuidSchema.parse((await params).id);
    const deletedSubject = await subjectService.deleteSubject(id);

    return NextResponse.json(
      {
        success: true,
        message: "Subject deleted successfully.",
        data: deletedSubject,
      },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error: unknown) {
    return handleApiError(error);
  }
}