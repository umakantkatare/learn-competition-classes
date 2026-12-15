"use server";

import { revalidatePath } from "next/cache";
import { revalidatePublicSeoRoutes } from "@/lib/seo-cache";
import { z } from "zod";
import { requireAdminOrManager } from "@/lib/authorize";
import { BatchService } from "@/server/services/academic/batch-service";
import {
  createBatchSchema,
  updateBatchSchema,
} from "@/validations/academic/batch-validation";
import {
  handleActionError,
  type ActionResult,
} from "@/helper/errors/handle-action-error";

const batchService = new BatchService();

const uuidSchema = z.string().trim().uuid("Invalid ID format.");
const slugSchema = z
  .string()
  .trim()
  .min(1, "Slug is required.")
  .transform((val) => val.toLowerCase());

type BatchAuthorization =
  | { authorized: true; userId: string }
  | { authorized: false; result: ActionResult<never> };

// --------------------------------------------------
// Authorization
// --------------------------------------------------

async function authorizeBatchAction(): Promise<BatchAuthorization> {
  const authorization = await requireAdminOrManager();

  if (!authorization.authorized) {
    return {
      authorized: false,
      result: {
        success: false,
        code: authorization.status === 401 ? "UNAUTHORIZED" : "FORBIDDEN",
        error: authorization.message,
        message: authorization.message,
        status: authorization.status,
      },
    };
  }

  return {
    authorized: true,
    userId: authorization.user.id,
  };
}

// --------------------------------------------------
// Cache Revalidation
// --------------------------------------------------

function revalidateBatchPaths(
  id: string,
  slugs: (string | undefined)[] = [],
) {
  revalidatePublicSeoRoutes();
  revalidatePath("/admin/batches");
  revalidatePath(`/admin/batches/${id}`);
  revalidatePath("/manager/batches");
  revalidatePath(`/manager/batches/${id}`);

  for (const slug of new Set(slugs.filter(Boolean))) {
    revalidatePath(`/batches/${slug}`);
  }
}

function revalidateExaminationPaths(examinationId: string) {
  revalidatePath(`/admin/examinations/${examinationId}`);
  revalidatePath(`/manager/examinations/${examinationId}`);
}

// --------------------------------------------------
// 1. Create Batch (Admin / Manager)
// --------------------------------------------------

export async function createBatchAction(
  formData: z.input<typeof createBatchSchema>,
): Promise<ActionResult<Awaited<ReturnType<BatchService["createBatch"]>>>> {
  try {
    const authorization = await authorizeBatchAction();
    if (!authorization.authorized) return authorization.result;

    const parsed = createBatchSchema.parse(formData);

    const batchData = {
      ...parsed,
      thumbnail: parsed.thumbnail ?? "",
      thumbnailFileId: parsed.thumbnailFileId ?? null,
      previewVideo: parsed.previewVideo ?? null,
      previewVideoFileId: parsed.previewVideoFileId ?? null,
    };

    const newBatch = await batchService.createBatch(
      batchData,
      authorization.userId,
    );

    revalidateBatchPaths(newBatch.id, [newBatch.slug]);
    revalidateExaminationPaths(newBatch.examinationId);

    return {
      success: true,
      data: newBatch,
      message: "Batch created successfully.",
      status: 201,
    };
  } catch (error: unknown) {
    return handleActionError(error);
  }
}

// --------------------------------------------------
// 2. Get All Batches (Admin / Manager)
// --------------------------------------------------

export async function getAllBatchesAction(): Promise<
  ActionResult<Awaited<ReturnType<BatchService["getAllBatches"]>>>
> {
  try {
    const authorization = await authorizeBatchAction();
    if (!authorization.authorized) return authorization.result;

    const batches = await batchService.getAllBatches();

    return { success: true, data: batches, status: 200 };
  } catch (error: unknown) {
    return handleActionError(error);
  }
}

// --------------------------------------------------
// 3. Get All Published Batches (Public / Student)
// --------------------------------------------------

export async function getAllPublishedBatchesAction(): Promise<
  ActionResult<Awaited<ReturnType<BatchService["getAllPublishedBatches"]>>>
> {
  try {
    const batches = await batchService.getAllPublishedBatches();

    return { success: true, data: batches, status: 200 };
  } catch (error: unknown) {
    return handleActionError(error);
  }
}

// --------------------------------------------------
// 4. Update Batch (Admin / Manager)
// --------------------------------------------------

export async function updateBatchAction(
  id: string,
  formData: z.input<typeof updateBatchSchema>,
): Promise<ActionResult<Awaited<ReturnType<BatchService["updateBatch"]>>>> {
  try {
    const authorization = await authorizeBatchAction();
    if (!authorization.authorized) return authorization.result;

    const validatedId = uuidSchema.parse(id);
    const updateData = updateBatchSchema.parse(formData);

    if (Object.keys(updateData).length === 0) {
      return {
        success: false,
        code: "EMPTY_UPDATE",
        error: "At least one field is required to update a batch.",
        message: "At least one field is required to update a batch.",
        status: 400,
      };
    }

    // Purana slug/examinationId sirf tab fetch karo jab wo change ho rahe hon
    let previousSlug: string | undefined;
    let previousExaminationId: string | undefined;

    if (
      updateData.slug !== undefined ||
      updateData.examinationId !== undefined
    ) {
      const currentBatch = await batchService.getBatchById(validatedId);
      previousSlug = currentBatch.slug;
      previousExaminationId = currentBatch.examinationId;
    }

    const updatedBatch = await batchService.updateBatch(
      validatedId,
      updateData,
    );

    revalidateBatchPaths(validatedId, [previousSlug, updatedBatch.slug]);
    revalidateExaminationPaths(updatedBatch.examinationId);

    if (
      previousExaminationId &&
      previousExaminationId !== updatedBatch.examinationId
    ) {
      revalidateExaminationPaths(previousExaminationId);
    }

    return {
      success: true,
      data: updatedBatch,
      message: "Batch updated successfully.",
      status: 200,
    };
  } catch (error: unknown) {
    return handleActionError(error);
  }
}

// --------------------------------------------------
// 5. Publish / Unpublish Batch (Admin / Manager)
// --------------------------------------------------

export async function toggleBatchPublishStatusAction(
  id: string,
  isPublished: boolean,
): Promise<ActionResult<Awaited<ReturnType<BatchService["publishBatch"]>>>> {
  try {
    const authorization = await authorizeBatchAction();
    if (!authorization.authorized) return authorization.result;

    const validatedId = uuidSchema.parse(id);

    if (typeof isPublished !== "boolean") {
      return {
        success: false,
        code: "INVALID_INPUT",
        error: "Invalid publish status.",
        message: "Invalid publish status.",
        status: 400,
      };
    }

    const updatedBatch = isPublished
      ? await batchService.publishBatch(validatedId)
      : await batchService.unpublishBatch(validatedId);

    revalidateBatchPaths(validatedId, [updatedBatch.slug]);
    revalidateExaminationPaths(updatedBatch.examinationId);

    return {
      success: true,
      data: updatedBatch,
      message: isPublished
        ? "Batch published successfully."
        : "Batch unpublished successfully.",
      status: 200,
    };
  } catch (error: unknown) {
    return handleActionError(error);
  }
}

// --------------------------------------------------
// 6. Get Batches By Examination (Admin / Manager)
// --------------------------------------------------

export async function getBatchesByExaminationAction(
  examinationId: string,
): Promise<
  ActionResult<Awaited<ReturnType<BatchService["getBatchesByExamination"]>>>
> {
  try {
    const authorization = await authorizeBatchAction();
    if (!authorization.authorized) return authorization.result;

    const validatedId = uuidSchema.parse(examinationId);
    const batches = await batchService.getBatchesByExamination(validatedId);

    return { success: true, data: batches, status: 200 };
  } catch (error: unknown) {
    return handleActionError(error);
  }
}

// --------------------------------------------------
// 7. Get Batch By Slug (Public: published only; Admin/Manager: any)
// --------------------------------------------------

export async function getBatchBySlugAction(
  slug: string,
): Promise<ActionResult<Awaited<ReturnType<BatchService["getBatchBySlug"]>>>> {
  try {
    const validatedSlug = slugSchema.parse(slug);
    const batch = await batchService.getBatchBySlug(validatedSlug);

    if (!batch.isPublished) {
      const authorization = await authorizeBatchAction();

      if (!authorization.authorized) {
        return {
          success: false,
          code: "NOT_FOUND",
          error: "Batch not found.",
          message: "Batch not found.",
          status: 404,
        };
      }
    }

    return { success: true, data: batch, status: 200 };
  } catch (error: unknown) {
    return handleActionError(error);
  }
}

// --------------------------------------------------
// 8. Delete Batch (Soft Delete / Unpublish - Admin / Manager)
// --------------------------------------------------

export async function deleteBatchAction(
  id: string,
): Promise<ActionResult<Awaited<ReturnType<BatchService["unpublishBatch"]>>>> {
  try {
    const authorization = await authorizeBatchAction();
    if (!authorization.authorized) return authorization.result;

    const validatedId = uuidSchema.parse(id);
    const updatedBatch = await batchService.unpublishBatch(validatedId);

    revalidateBatchPaths(validatedId, [updatedBatch.slug]);
    revalidateExaminationPaths(updatedBatch.examinationId);

    return {
      success: true,
      data: updatedBatch,
      message: "Batch unpublished successfully.",
      status: 200,
    };
  } catch (error: unknown) {
    return handleActionError(error);
  }
}