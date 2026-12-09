"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdminOrManager } from "@/lib/authorize";
import { BatchLectureService } from "@/server/services/academic/batch-lecture-service";
import { batchLectureSchema } from "@/validations/academic/academic-validations";
import {
  handleActionError,
  type ActionResult,
} from "@/helper/errors/handle-action-error";

const batchLectureService = new BatchLectureService();
const uuidSchema = z.string().trim().uuid("Invalid ID format.");

const bulkAssignmentSchema = z.object({
  batchId: z.string().trim().uuid("Invalid batch ID."),
  lectureIds: z
    .array(z.string().trim().uuid("Invalid lecture ID."))
    .min(1, "At least one lecture ID is required.")
    .max(500, "Cannot assign more than 500 lectures at once."),
});

function revalidateBatchLecturePaths(batchId: string, lectureIds: string[] = []) {
  revalidatePath(`/admin/batches/${batchId}`);
  revalidatePath(`/manager/batches/${batchId}`);
  revalidatePath("/admin/lectures");
  revalidatePath("/manager/lectures");

  for (const lectureId of new Set(lectureIds)) {
    revalidatePath(`/admin/lectures/${lectureId}`);
    revalidatePath(`/manager/lectures/${lectureId}`);
  }
}

async function authorizeBatchLectureAction(): Promise<ActionResult<never> | null> {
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

// 1. Assign One Lecture to a Batch (Admin / Manager)
export async function assignLectureToBatchAction(
  formData: z.input<typeof batchLectureSchema>,
): Promise<
  ActionResult<Awaited<ReturnType<BatchLectureService["assignLectureToBatch"]>>>
> {
  try {
    const authError = await authorizeBatchLectureAction();
    if (authError) return authError;

    const { batchId, lectureId } = batchLectureSchema.parse(formData);

    const assignment = await batchLectureService.assignLectureToBatch(
      batchId,
      lectureId,
    );

    revalidateBatchLecturePaths(batchId, [lectureId]);

    return {
      success: true,
      data: assignment,
      message: "Lecture assigned to batch successfully.",
      status: 201,
    };
  } catch (error: unknown) {
    return handleActionError(error);
  }
}

// 2. Assign Multiple Lectures to a Batch (Admin / Manager)
export async function assignMultipleLecturesAction(
  batchId: string,
  lectureIds: string[],
): Promise<
  ActionResult<
    Awaited<ReturnType<BatchLectureService["assignMultipleLectures"]>>
  >
> {
  try {
    const authError = await authorizeBatchLectureAction();
    if (authError) return authError;

    const validated = bulkAssignmentSchema.parse({ batchId, lectureIds });
    const uniqueLectureIds = [...new Set(validated.lectureIds)];

    const assignments = await batchLectureService.assignMultipleLectures(
      validated.batchId,
      uniqueLectureIds,
    );

    revalidateBatchLecturePaths(validated.batchId, uniqueLectureIds);

    return {
      success: true,
      data: assignments,
      message: `${assignments.length} new lecture assignment(s) created.`,
      status: 201,
    };
  } catch (error: unknown) {
    return handleActionError(error);
  }
}

// 3. Remove a Lecture from a Batch (Admin / Manager)
export async function removeLectureFromBatchAction(
  formData: z.input<typeof batchLectureSchema>,
): Promise<ActionResult<void>> {
  try {
    const authError = await authorizeBatchLectureAction();
    if (authError) return authError;

    const { batchId, lectureId } = batchLectureSchema.parse(formData);

    await batchLectureService.removeLectureFromBatch(batchId, lectureId);

    revalidateBatchLecturePaths(batchId, [lectureId]);

    return {
      success: true,
      message: "Lecture removed from batch successfully.",
      status: 200,
    };
  } catch (error: unknown) {
    return handleActionError(error);
  }
}

// 4. Get academic options for scheduling a live class (Admin / Manager)
export async function getLiveClassScheduleOptionsAction(
  batchId: string,
): Promise<
  ActionResult<
    Awaited<ReturnType<BatchLectureService["getLiveClassScheduleOptions"]>>
  >
> {
  try {
    const authError = await authorizeBatchLectureAction();
    if (authError) return authError;

    const validatedBatchId = uuidSchema.parse(batchId);
    const options =
      await batchLectureService.getLiveClassScheduleOptions(validatedBatchId);

    return { success: true, data: options, status: 200 };
  } catch (error: unknown) {
    return handleActionError(error);
  }
}

// 5. Get Batches Containing a Lecture (Admin / Manager)
export async function getBatchesForLectureAction(
  lectureId: string,
): Promise<
  ActionResult<Awaited<ReturnType<BatchLectureService["getBatchesForLecture"]>>>
> {
  try {
    const authError = await authorizeBatchLectureAction();
    if (authError) return authError;

    const validatedLectureId = uuidSchema.parse(lectureId);
    const batches =
      await batchLectureService.getBatchesForLecture(validatedLectureId);

    return { success: true, data: batches, status: 200 };
  } catch (error: unknown) {
    return handleActionError(error);
  }
}