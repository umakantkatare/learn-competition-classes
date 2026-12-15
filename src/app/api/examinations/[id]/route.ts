import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { ExaminationService } from "@/server/services/academic/examination-service";
import { updateExaminationSchema } from "@/validations/academic/academic-validations";
import { requireAdminOrManager } from "@/lib/authorize";
import { handleApiError } from "@/helper/errors/handle-api-error";
import { revalidatePublicSeoRoutes } from "@/lib/seo-cache";

const examinationService = new ExaminationService();
const uuidSchema = z.string().trim().uuid("Invalid examination ID.");

type RouteContext = {
  params: Promise<{ id: string }>;
};

// GET /api/examinations/:id
export async function GET(_req: NextRequest, { params }: RouteContext) {
  try {
    const id = uuidSchema.parse((await params).id);
    const examination = await examinationService.getExaminationById(id);

    // Inactive examination sirf admin/manager ko dikhega
    if (!examination.isActive) {
      const access = await requireAdminOrManager();

      if (!access.authorized) {
        return NextResponse.json(
          {
            success: false,
            code: "NOT_FOUND",
            message: "Examination not found.",
            error: "Examination not found.",
          },
          { status: 404 },
        );
      }
    }

    return NextResponse.json(
      { success: true, data: examination },
      { status: 200 },
    );
  } catch (error: unknown) {
    return handleApiError(error);
  }
}

// PATCH /api/examinations/:id
export async function PATCH(req: NextRequest, { params }: RouteContext) {
  try {
    const access = await requireAdminOrManager();

    if (!access.authorized) {
      const message =
        access.status === 401
          ? "Authentication required."
          : "You do not have permission to update examinations.";

      return NextResponse.json(
        { success: false, message, error: message },
        { status: access.status },
      );
    }

    const id = uuidSchema.parse((await params).id);
    const body: unknown = await req.json();
    const validatedData = updateExaminationSchema.parse(body);

    const updatedExamination = await examinationService.updateExamination(
      id,
      validatedData,
    );
    revalidatePublicSeoRoutes();

    return NextResponse.json(
      {
        success: true,
        message: "Examination updated successfully.",
        data: updatedExamination,
      },
      { status: 200 },
    );
  } catch (error: unknown) {
    return handleApiError(error);
  }
}

// DELETE /api/examinations/:id (Soft delete)
export async function DELETE(_req: NextRequest, { params }: RouteContext) {
  try {
    const access = await requireAdminOrManager();

    if (!access.authorized) {
      const message =
        access.status === 401
          ? "Authentication required."
          : "You do not have permission to deactivate examinations.";

      return NextResponse.json(
        { success: false, message, error: message },
        { status: access.status },
      );
    }

    const id = uuidSchema.parse((await params).id);
    const deactivatedExamination =
      await examinationService.deactivateExamination(id);
    revalidatePublicSeoRoutes();

    return NextResponse.json(
      {
        success: true,
        message: "Examination deactivated successfully.",
        data: deactivatedExamination,
      },
      { status: 200 },
    );
  } catch (error: unknown) {
    return handleApiError(error);
  }
}