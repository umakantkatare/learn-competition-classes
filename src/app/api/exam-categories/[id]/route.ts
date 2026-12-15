import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { ExamCategoryService } from "@/server/services/academic/exam-category-service";
import { updateExamCategorySchema } from "@/validations/academic/academic-validations";
import { requireAdminOrManager } from "@/lib/authorize";
import { handleApiError } from "@/helper/errors/handle-api-error";
import { revalidatePublicSeoRoutes } from "@/lib/seo-cache";

const examCategoryService = new ExamCategoryService();
const uuidSchema = z.string().trim().uuid("Invalid category ID.");

type RouteContext = {
  params: Promise<{ id: string }>;
};

// GET /api/exam-categories/:id
export async function GET(_req: NextRequest, { params }: RouteContext) {
  try {
    const id = uuidSchema.parse((await params).id);
    const category = await examCategoryService.getCategoryById(id);

    // Inactive category sirf admin/manager ko dikhegi
    if (!category.isActive) {
      const access = await requireAdminOrManager();

      if (!access.authorized) {
        return NextResponse.json(
          {
            success: false,
            code: "NOT_FOUND",
            message: "Exam category not found.",
            error: "Exam category not found.",
          },
          { status: 404 },
        );
      }
    }

    return NextResponse.json(
      { success: true, data: category },
      { status: 200 },
    );
  } catch (error: unknown) {
    return handleApiError(error);
  }
}

// PATCH /api/exam-categories/:id
export async function PATCH(req: NextRequest, { params }: RouteContext) {
  try {
    const access = await requireAdminOrManager();

    if (!access.authorized) {
      const message =
        access.status === 401
          ? "Authentication required."
          : "You do not have permission to update exam categories.";

      return NextResponse.json(
        { success: false, message, error: message },
        { status: access.status },
      );
    }

    const id = uuidSchema.parse((await params).id);
    const body: unknown = await req.json();
    const validatedData = updateExamCategorySchema.parse(body);

    const updatedCategory = await examCategoryService.updateCategory(
      id,
      validatedData,
    );
    revalidatePublicSeoRoutes();

    return NextResponse.json(
      {
        success: true,
        message: "Exam category updated successfully.",
        data: updatedCategory,
      },
      { status: 200 },
    );
  } catch (error: unknown) {
    return handleApiError(error);
  }
}

// DELETE /api/exam-categories/:id (Soft delete)
export async function DELETE(_req: NextRequest, { params }: RouteContext) {
  try {
    const access = await requireAdminOrManager();

    if (!access.authorized) {
      const message =
        access.status === 401
          ? "Authentication required."
          : "You do not have permission to deactivate exam categories.";

      return NextResponse.json(
        { success: false, message, error: message },
        { status: access.status },
      );
    }

    const id = uuidSchema.parse((await params).id);
    const deactivatedCategory =
      await examCategoryService.deactivateCategory(id);
    revalidatePublicSeoRoutes();

    return NextResponse.json(
      {
        success: true,
        message: "Exam category deactivated successfully.",
        data: deactivatedCategory,
      },
      { status: 200 },
    );
  } catch (error: unknown) {
    return handleApiError(error);
  }
}