"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdminOrManager } from "@/lib/authorize";
import { ChapterService } from "@/server/services/academic/chapter-service";
import {
  createChapterSchema,
  updateChapterSchema,
} from "@/validations/academic/academic-validations";
import {
  handleActionError,
  type ActionResult,
} from "@/helper/errors/handle-action-error";

const chapterService = new ChapterService();
const uuidSchema = z.string().trim().uuid("Invalid ID format.");

function revalidateChapterPaths(
  chapterId?: string,
  subjectIds: (string | undefined)[] = [],
) {
  revalidatePath("/admin/chapters");
  revalidatePath("/manager/chapters");
  revalidatePath("/admin/lectures");
  revalidatePath("/manager/lectures");

  if (chapterId) {
    revalidatePath(`/admin/chapters/${chapterId}`);
    revalidatePath(`/manager/chapters/${chapterId}`);
  }

  for (const subjectId of new Set(subjectIds.filter(Boolean))) {
    revalidatePath(`/admin/subjects/${subjectId}`);
    revalidatePath(`/manager/subjects/${subjectId}`);
  }
}

async function authorizeChapterAction(): Promise<ActionResult<never> | null> {
  const authorization = await requireAdminOrManager();

  if (!authorization.authorized) {
    return {
      success: false,
      code: authorization.status === 401 ? "UNAUTHORIZED" : "FORBIDDEN",
      error: authorization.error ?? "Authorization failed.",
      message: authorization.message,
      status: authorization.status,
    };
  }

  return null;
}

// 1. Create Chapter (Admin / Manager)
export async function createChapterAction(
  formData: z.input<typeof createChapterSchema>,
): Promise<ActionResult<Awaited<ReturnType<ChapterService["createChapter"]>>>> {
  try {
    const authError = await authorizeChapterAction();
    if (authError) return authError;

    const validatedData = createChapterSchema.parse(formData);
    const chapter = await chapterService.createChapter(validatedData);

    revalidateChapterPaths(chapter.id, [chapter.subjectId]);
    if (validatedData.batchId) {
      revalidatePath(`/admin/batches/${validatedData.batchId}`);
      revalidatePath(`/manager/batches/${validatedData.batchId}`);
    }

    return {
      success: true,
      data: chapter,
      message: "Chapter created successfully.",
      status: 201,
    };
  } catch (error: unknown) {
    return handleActionError(error);
  }
}

// 2. Update Chapter (Admin / Manager)
export async function updateChapterAction(
  id: string,
  formData: z.input<typeof updateChapterSchema>,
): Promise<ActionResult<Awaited<ReturnType<ChapterService["updateChapter"]>>>> {
  try {
    const authError = await authorizeChapterAction();
    if (authError) return authError;

    const validatedId = uuidSchema.parse(id);
    const validatedData = updateChapterSchema.parse(formData);

    // Purana subjectId sirf tab fetch karo jab subjectId update ho raha ho
    let previousSubjectId: string | undefined;
    if (validatedData.subjectId !== undefined) {
      const existingChapter = await chapterService.getChapterById(validatedId);
      previousSubjectId = existingChapter.subjectId;
    }

    const updatedChapter = await chapterService.updateChapter(
      validatedId,
      validatedData,
    );

    revalidateChapterPaths(validatedId, [
      previousSubjectId,
      updatedChapter.subjectId,
    ]);

    return {
      success: true,
      data: updatedChapter,
      message: "Chapter updated successfully.",
      status: 200,
    };
  } catch (error: unknown) {
    return handleActionError(error);
  }
}

// 3. Get Chapters by Subject (Admin / Manager)
export async function getChaptersBySubjectAction(
  subjectId: string,
): Promise<
  ActionResult<Awaited<ReturnType<ChapterService["getChaptersBySubject"]>>>
> {
  try {
    const authError = await authorizeChapterAction();
    if (authError) return authError;

    const validatedSubjectId = uuidSchema.parse(subjectId);
    const chapters =
      await chapterService.getChaptersBySubject(validatedSubjectId);

    return { success: true, data: chapters, status: 200 };
  } catch (error: unknown) {
    return handleActionError(error);
  }
}

export async function getChaptersByBatchAndSubjectAction(
  batchId: string,
  subjectId: string,
): Promise<
  ActionResult<
    Awaited<ReturnType<ChapterService["getChaptersByBatchAndSubject"]>>
  >
> {
  try {
    const authError = await authorizeChapterAction();
    if (authError) return authError;

    const validatedBatchId = uuidSchema.parse(batchId);
    const validatedSubjectId = uuidSchema.parse(subjectId);
    const chapters = await chapterService.getChaptersByBatchAndSubject(
      validatedBatchId,
      validatedSubjectId,
    );

    return { success: true, data: chapters, status: 200 };
  } catch (error: unknown) {
    return handleActionError(error);
  }
}

// 4. Get Chapter by ID (Admin / Manager)
export async function getChapterByIdAction(
  id: string,
): Promise<
  ActionResult<Awaited<ReturnType<ChapterService["getChapterById"]>>>
> {
  try {
    const authError = await authorizeChapterAction();
    if (authError) return authError;

    const validatedId = uuidSchema.parse(id);
    const chapter = await chapterService.getChapterById(validatedId);

    return { success: true, data: chapter, status: 200 };
  } catch (error: unknown) {
    return handleActionError(error);
  }
}

// 5. Delete Chapter (Admin / Manager)
export async function deleteChapterAction(
  id: string,
): Promise<ActionResult<Awaited<ReturnType<ChapterService["deleteChapter"]>>>> {
  try {
    const authError = await authorizeChapterAction();
    if (authError) return authError;

    const validatedId = uuidSchema.parse(id);
    const deletedChapter = await chapterService.deleteChapter(validatedId);

    revalidateChapterPaths(validatedId, [deletedChapter.subjectId]);

    return {
      success: true,
      data: deletedChapter,
      message: "Chapter deleted successfully.",
      status: 200,
    };
  } catch (error: unknown) {
    return handleActionError(error);
  }
}