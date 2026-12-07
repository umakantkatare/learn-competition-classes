import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { LectureService } from "@/server/services/academic/lecture-service";
import { createLectureSchema } from "@/validations/academic/academic-validations";
import { requireAdminOrManager } from "@/lib/authorize";
import { handleApiError } from "@/helper/errors/handle-api-error";

const lectureService = new LectureService();
const uuidSchema = z.string().trim().uuid("Invalid ID format.");

// GET /api/lectures?chapterId=<uuid> | ?batchId=<uuid>
export async function GET(req: NextRequest) {
  try {
    const chapterIdParam = req.nextUrl.searchParams.get("chapterId")?.trim();
    const batchIdParam = req.nextUrl.searchParams.get("batchId")?.trim();

    if (chapterIdParam) {
      const chapterId = uuidSchema.parse(chapterIdParam);
      const lectures = await lectureService.getLecturesByChapter(chapterId);

      return NextResponse.json(
        { success: true, data: lectures },
        { status: 200, headers: { "Cache-Control": "no-store" } },
      );
    }

    if (batchIdParam) {
      const batchId = uuidSchema.parse(batchIdParam);
      const lectures = await lectureService.getLecturesByBatch(batchId);

      return NextResponse.json(
        { success: true, data: lectures },
        { status: 200, headers: { "Cache-Control": "no-store" } },
      );
    }

    return NextResponse.json(
      {
        success: false,
        code: "MISSING_QUERY_PARAM",
        message: "Please provide a chapterId or batchId query parameter.",
        error: "Please provide a chapterId or batchId query parameter.",
      },
      { status: 400 },
    );
  } catch (error: unknown) {
    return handleApiError(error);
  }
}

// POST /api/lectures (Admin / Manager only)
export async function POST(req: NextRequest) {
  try {
    const access = await requireAdminOrManager();

    if (!access.authorized) {
      const message =
        access.status === 401
          ? "Authentication required."
          : "You do not have permission to create lectures.";

      return NextResponse.json(
        { success: false, message, error: message },
        { status: access.status },
      );
    }

    const body: unknown = await req.json();
    const validatedData = createLectureSchema.parse(body);

    const newLecture = await lectureService.createLecture(validatedData);

    return NextResponse.json(
      {
        success: true,
        message: "Lecture created successfully.",
        data: newLecture,
      },
      { status: 201, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error: unknown) {
    return handleApiError(error);
  }
}