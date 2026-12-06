import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { ChapterService } from "@/server/services/academic/chapter-service";
import { updateChapterSchema } from "@/validations/academic/academic-validations";
import { requireAdminOrManager } from "@/lib/authorize";
import { handleApiError } from "@/helper/errors/handle-api-error";

const chapterService = new ChapterService();
const uuidSchema = z.string().trim().uuid("Invalid chapter ID.");

type RouteContext = {
  params: Promise<{ id: string }>;
};

// GET /api/chapters/:id
export async function GET(_req: NextRequest, { params }: RouteContext) {
  try {
    const id = uuidSchema.parse((await params).id);
    const chapter = await chapterService.getChapterById(id);

    return NextResponse.json(
      { success: true, data: chapter },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error: unknown) {
    return handleApiError(error);
  }
}

// PATCH /api/chapters/:id (Admin / Manager only)
export async function PATCH(req: NextRequest, { params }: RouteContext) {
  try {
    const access = await requireAdminOrManager();

    if (!access.authorized) {
      const message =
        access.status === 401
          ? "Authentication required."
          : "You do not have permission to update chapters.";

      return NextResponse.json(
        { success: false, message, error: message },
        { status: access.status },
      );
    }

    const id = uuidSchema.parse((await params).id);
    const body: unknown = await req.json();
    const validatedData = updateChapterSchema.parse(body);

    const updatedChapter = await chapterService.updateChapter(
      id,
      validatedData,
    );

    return NextResponse.json(
      {
        success: true,
        message: "Chapter updated successfully.",
        data: updatedChapter,
      },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error: unknown) {
    return handleApiError(error);
  }
}

// DELETE /api/chapters/:id (Admin / Manager only)
export async function DELETE(_req: NextRequest, { params }: RouteContext) {
  try {
    const access = await requireAdminOrManager();

    if (!access.authorized) {
      const message =
        access.status === 401
          ? "Authentication required."
          : "You do not have permission to delete chapters.";

      return NextResponse.json(
        { success: false, message, error: message },
        { status: access.status },
      );
    }

    const id = uuidSchema.parse((await params).id);
    const deletedChapter = await chapterService.deleteChapter(id);

    return NextResponse.json(
      {
        success: true,
        message: "Chapter deleted successfully.",
        data: deletedChapter,
      },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error: unknown) {
    return handleApiError(error);
  }
}