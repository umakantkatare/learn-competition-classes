"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdminOrManager } from "@/lib/authorize";
import { LectureService } from "@/server/services/academic/lecture-service";
import {
  createLectureSchema,
  createScheduledLectureSchema,
  updateLectureSchema,
} from "@/validations/academic/academic-validations";
import {
  handleActionError,
  type ActionResult,
} from "@/helper/errors/handle-action-error";

const lectureService = new LectureService();
const uuidSchema = z.string().trim().uuid("Invalid ID format.");

function revalidateLecturePaths(
  lectureId?: string,
  chapterIds: (string | undefined)[] = [],
  subjectIds: (string | undefined)[] = [],
) {
  revalidatePath("/admin/lectures");
  revalidatePath("/manager/lectures");

  if (lectureId) {
    revalidatePath(`/admin/lectures/${lectureId}`);
    revalidatePath(`/manager/lectures/${lectureId}`);
  }

  for (const chapterId of new Set(chapterIds.filter(Boolean))) {
    revalidatePath(`/admin/chapters/${chapterId}`);
    revalidatePath(`/manager/chapters/${chapterId}`);
  }

  for (const subjectId of new Set(subjectIds.filter(Boolean))) {
    revalidatePath(`/admin/subjects/${subjectId}`);
    revalidatePath(`/manager/subjects/${subjectId}`);
  }
}

async function authorizeLectureAction(): Promise<ActionResult<never> | null> {
  const authorization = await requireAdminOrManager();

  if (!authorization.authorized) {
    return {
      success: false,
      code: authorization.status === 401 ? "UNAUTHORIZED" : "FORBIDDEN",
      error: authorization.error ?? "You do not have permission to perform this action.",
      message: authorization.message,
      status: authorization.status,
    };
  }

  return null;
}

// 1. Create Lecture (Admin / Manager)
export async function createLectureAction(
  formData: z.input<typeof createLectureSchema>,
): Promise<ActionResult<Awaited<ReturnType<LectureService["createLecture"]>>>> {
  try {
    const authError = await authorizeLectureAction();
    if (authError) return authError;

    const validatedData = createLectureSchema.parse(formData);
    const lecture = await lectureService.createLecture(validatedData);

    revalidateLecturePaths(
      lecture.id,
      [lecture.chapterId],
      [lecture.subjectId],
    );

    return {
      success: true,
      data: lecture,
      message: "Lecture created successfully.",
      status: 201,
    };
  } catch (error: unknown) {
    return handleActionError(error);
  }
}

export async function createScheduledLectureAction(
  input: z.input<typeof createScheduledLectureSchema>,
): Promise<
  ActionResult<
    Awaited<ReturnType<LectureService["createScheduledLecture"]>>
  >
> {
  try {
    const authError = await authorizeLectureAction();
    if (authError) return authError;

    const validatedData = createScheduledLectureSchema.parse(input);
    const result = await lectureService.createScheduledLecture(validatedData);

    revalidateLecturePaths(
      result.lecture.id,
      [result.lecture.chapterId],
      [result.lecture.subjectId],
    );
    revalidatePath(`/admin/batches/${validatedData.batchId}`);
    revalidatePath(`/manager/batches/${validatedData.batchId}`);

    return {
      success: true,
      data: result,
      message: "Lecture created successfully.",
      status: 201,
    };
  } catch (error: unknown) {
    return handleActionError(error);
  }
}

// 2. Update Lecture (Admin / Manager)
export async function updateLectureAction(
  id: string,
  formData: z.input<typeof updateLectureSchema>,
): Promise<ActionResult<Awaited<ReturnType<LectureService["updateLecture"]>>>> {
  try {
    const authError = await authorizeLectureAction();
    if (authError) return authError;

    const validatedId = uuidSchema.parse(id);
    const validatedData = updateLectureSchema.parse(formData);

    // Purane relationships sirf tab fetch karo jab chapterId ya subjectId update ho raha ho
    let previousChapterId: string | undefined;
    let previousSubjectId: string | undefined;

    if (
      validatedData.chapterId !== undefined ||
      validatedData.subjectId !== undefined
    ) {
      const existingLecture = await lectureService.getLectureById(validatedId);
      previousChapterId = existingLecture.chapterId;
      previousSubjectId = existingLecture.subjectId;
    }

    const updatedLecture = await lectureService.updateLecture(
      validatedId,
      validatedData,
    );

    revalidateLecturePaths(
      validatedId,
      [previousChapterId, updatedLecture.chapterId],
      [previousSubjectId, updatedLecture.subjectId],
    );

    return {
      success: true,
      data: updatedLecture,
      message: "Lecture updated successfully.",
      status: 200,
    };
  } catch (error: unknown) {
    return handleActionError(error);
  }
}

// 3. Get Lectures by Chapter (Admin / Manager)
export async function getLecturesByChapterAction(
  chapterId: string,
): Promise<
  ActionResult<Awaited<ReturnType<LectureService["getLecturesByChapter"]>>>
> {
  try {
    const authError = await authorizeLectureAction();
    if (authError) return authError;

    const validatedChapterId = uuidSchema.parse(chapterId);
    const lectures =
      await lectureService.getLecturesByChapter(validatedChapterId);

    return { success: true, data: lectures, status: 200 };
  } catch (error: unknown) {
    return handleActionError(error);
  }
}

// 4. Get Lectures by Batch (Admin / Manager)
export async function getLecturesByBatchAction(
  batchId: string,
): Promise<
  ActionResult<Awaited<ReturnType<LectureService["getLecturesByBatch"]>>>
> {
  try {
    const authError = await authorizeLectureAction();
    if (authError) return authError;

    const validatedBatchId = uuidSchema.parse(batchId);
    const lectures = await lectureService.getLecturesByBatch(validatedBatchId);

    return { success: true, data: lectures, status: 200 };
  } catch (error: unknown) {
    return handleActionError(error);
  }
}

// 5. Get Lecture by ID (Admin / Manager)
export async function getLectureByIdAction(
  id: string,
): Promise<
  ActionResult<Awaited<ReturnType<LectureService["getLectureById"]>>>
> {
  try {
    const authError = await authorizeLectureAction();
    if (authError) return authError;

    const validatedId = uuidSchema.parse(id);
    const lecture = await lectureService.getLectureById(validatedId);

    return { success: true, data: lecture, status: 200 };
  } catch (error: unknown) {
    return handleActionError(error);
  }
}

// 6. Delete Lecture (Admin / Manager)
export async function deleteLectureAction(
  id: string,
): Promise<ActionResult<Awaited<ReturnType<LectureService["deleteLecture"]>>>> {
  try {
    const authError = await authorizeLectureAction();
    if (authError) return authError;

    const validatedId = uuidSchema.parse(id);
    const deletedLecture = await lectureService.deleteLecture(validatedId);

    revalidateLecturePaths(
      validatedId,
      [deletedLecture.chapterId],
      [deletedLecture.subjectId],
    );

    return {
      success: true,
      data: deletedLecture,
      message: "Lecture deleted successfully.",
      status: 200,
    };
  } catch (error: unknown) {
    return handleActionError(error);
  }
}
