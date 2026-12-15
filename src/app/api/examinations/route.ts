import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { ExaminationService } from "@/server/services/academic/examination-service";
import { createExaminationSchema } from "@/validations/academic/academic-validations";
import { requireAdminOrManager } from "@/lib/authorize";
import { handleApiError } from "@/helper/errors/handle-api-error";
import { revalidatePublicSeoRoutes } from "@/lib/seo-cache";

const examinationService = new ExaminationService();
const uuidSchema = z.string().trim().uuid("Invalid category ID.");

// GET /api/examinations?categoryId=<uuid>&activeOnly=true
export async function GET(req: NextRequest) {
  try {
    const categoryIdParam = req.nextUrl.searchParams.get("categoryId");
    const activeOnly = req.nextUrl.searchParams.get("activeOnly") !== "false";

    if (!activeOnly) {
      const access = await requireAdminOrManager();

      if (!access.authorized) {
        const message =
          access.status === 401
            ? "Authentication required."
            : "You do not have permission to view inactive examinations.";

        return NextResponse.json(
          { success: false, message, error: message },
          { status: access.status },
        );
      }
    }

    if (categoryIdParam) {
      const categoryId = uuidSchema.parse(categoryIdParam);
      const examinations = activeOnly
        ? await examinationService.getActiveExaminationsByCategory(categoryId)
        : await examinationService.getExaminationsByCategory(categoryId);

      return NextResponse.json(
        { success: true, data: examinations },
        { status: 200 },
      );
    }

    const allExaminations = await examinationService.getAllExaminations();
    const data = activeOnly
      ? allExaminations.filter((exam) => exam.isActive)
      : allExaminations;

    return NextResponse.json({ success: true, data }, { status: 200 });
  } catch (error: unknown) {
    return handleApiError(error);
  }
}

// POST /api/examinations
export async function POST(req: NextRequest) {
  try {
    const access = await requireAdminOrManager();

    if (!access.authorized) {
      const message =
        access.status === 401
          ? "Authentication required."
          : "You do not have permission to create examinations.";

      return NextResponse.json(
        { success: false, message, error: message },
        { status: access.status },
      );
    }

    const body: unknown = await req.json();
    const validatedData = createExaminationSchema.parse(body);

    const newExamination =
      await examinationService.createExamination(validatedData);
    revalidatePublicSeoRoutes();

    return NextResponse.json(
      {
        success: true,
        message: "Examination created successfully.",
        data: newExamination,
      },
      { status: 201 },
    );
  } catch (error: unknown) {
    return handleApiError(error);
  }
}