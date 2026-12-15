import { NextRequest, NextResponse } from "next/server";
import { ExamCategoryService } from "@/server/services/academic/exam-category-service";
import { createExamCategorySchema } from "@/validations/academic/academic-validations";
import { requireAdminOrManager } from "@/lib/authorize";
import { handleApiError } from "@/helper/errors/handle-api-error";
import { revalidatePublicSeoRoutes } from "@/lib/seo-cache";

const examCategoryService = new ExamCategoryService();

// GET /api/exam-categories?activeOnly=true
export async function GET(req: NextRequest) {
  try {
    const activeOnly = req.nextUrl.searchParams.get("activeOnly") !== "false";

    if (!activeOnly) {
      const access = await requireAdminOrManager();

      if (!access.authorized) {
        const message =
          access.status === 401
            ? "Authentication required."
            : "You do not have permission to view inactive categories.";

        return NextResponse.json(
          { success: false, message, error: message },
          { status: access.status },
        );
      }
    }

    const categories = activeOnly
      ? await examCategoryService.getActiveCategories()
      : await examCategoryService.getAllCategories();

    return NextResponse.json(
      { success: true, data: categories },
      { status: 200 },
    );
  } catch (error: unknown) {
    return handleApiError(error);
  }
}

// POST /api/exam-categories
export async function POST(req: NextRequest) {
  try {
    const access = await requireAdminOrManager();

    if (!access.authorized) {
      const message =
        access.status === 401
          ? "Authentication required."
          : "You do not have permission to create exam categories.";

      return NextResponse.json(
        { success: false, message, error: message },
        { status: access.status },
      );
    }

    const body: unknown = await req.json();
    const validatedData = createExamCategorySchema.parse(body);

    const newCategory = await examCategoryService.createCategory(validatedData);
    revalidatePublicSeoRoutes();

    return NextResponse.json(
      {
        success: true,
        message: "Exam category created successfully.",
        data: newCategory,
      },
      { status: 201 },
    );
  } catch (error: unknown) {
    return handleApiError(error);
  }
}