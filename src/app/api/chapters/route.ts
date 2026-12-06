import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { ChapterService } from "@/server/services/academic/chapter-service";
import { createChapterSchema } from "@/validations/academic/academic-validations";
import { requireAdminOrManager } from "@/lib/authorize";
import { handleApiError } from "@/helper/errors/handle-api-error";

const chapterService = new ChapterService();
const uuidSchema = z.string().trim().uuid("Invalid subject ID.");

// GET /api/chapters?subjectId=<uuid>
export async function GET(req: NextRequest) {
  try {
    const subjectIdParam = req.nextUrl.searchParams.get("subjectId")?.trim();

    if (!subjectIdParam) {
      return NextResponse.json(
        {
          success: false,
          code: "MISSING_QUERY_PARAM",
          message: "Please provide a subjectId query parameter.",
          error: "Please provide a subjectId query parameter.",
        },
        { status: 400 },
      );
    }

    const subjectId = uuidSchema.parse(subjectIdParam);
    const chapters = await chapterService.getChaptersBySubject(subjectId);

    return NextResponse.json(
      { success: true, data: chapters },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error: unknown) {
    return handleApiError(error);
  }
}

// POST /api/chapters (Admin / Manager only)
export async function POST(req: NextRequest) {
  try {
    const access = await requireAdminOrManager();

    if (!access.authorized) {
      const message =
        access.status === 401
          ? "Authentication required."
          : "You do not have permission to create chapters.";

      return NextResponse.json(
        { success: false, message, error: message },
        { status: access.status },
      );
    }

    const body: unknown = await req.json();
    const validatedData = createChapterSchema.parse(body);

    const newChapter = await chapterService.createChapter(validatedData);

    return NextResponse.json(
      {
        success: true,
        message: "Chapter created successfully.",
        data: newChapter,
      },
      { status: 201, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error: unknown) {
    return handleApiError(error);
  }
}