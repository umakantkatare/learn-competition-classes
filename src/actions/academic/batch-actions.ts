
"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { requireAdminOrManager } from "@/lib/authorize";
import { BatchService } from "@/server/services/academic/batch-service";

import {
  createBatchSchema,
  updateBatchSchema,
} from "@/validations/academic/batch-validation";

// --------------------------------------------------
// Service
// --------------------------------------------------

const batchService = new BatchService();

// --------------------------------------------------
// Types
// --------------------------------------------------

type ActionResult<T = unknown> = {
  success: boolean;
  data?: T;
  message?: string;
  error?: string;
  issues?: {
    field: string;
    message: string;
  }[];
};

type BatchAuthorization =
  | {
      authorized: true;
      userId: string;
    }
  | {
      authorized: false;
      result: ActionResult;
    };

// --------------------------------------------------
// Validation
// --------------------------------------------------

const idSchema = z.string().trim().min(1, "ID is required.");

function getErrorMessage(error: unknown): string {
  if (error instanceof z.ZodError) {
    return error.issues[0]?.message ?? "Invalid input.";
  }

  if (error instanceof Error) {
    return error.message;
  }

  return "An unexpected error occurred.";
}

function getValidationError(error: z.ZodError): ActionResult {
  return {
    success: false,
    error: error.issues[0]?.message ?? "Invalid input.",
    issues: error.issues.map((issue) => ({
      field: issue.path.join("."),
      message: issue.message,
    })),
  };
}

function validateId(id: string) {
  return idSchema.safeParse(id);
}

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
        error: authorization.message,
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
  revalidatePath("/admin/batches");
  revalidatePath(`/admin/batches/${id}`);

  revalidatePath("/manager/batches");
  revalidatePath(`/manager/batches/${id}`);

  for (const slug of new Set(slugs.filter(Boolean))) {
    revalidatePath(`/batch/${slug}`);
  }
}

function revalidateExaminationPaths(examinationId: string) {
  revalidatePath(`/admin/examinations/${examinationId}`);
  revalidatePath(`/manager/examinations/${examinationId}`);
}

// --------------------------------------------------
// 1. Create Batch
// --------------------------------------------------

export async function createBatchAction(
  formData: z.input<typeof createBatchSchema>,
): Promise<ActionResult> {
  try {
    const authorization = await authorizeBatchAction();

    if (!authorization.authorized) {
      return authorization.result;
    }

    const parsed = createBatchSchema.safeParse(formData);

    if (!parsed.success) {
      return getValidationError(parsed.error);
    }

    const batchData = {
      ...parsed.data,
      thumbnail: parsed.data.thumbnail ?? "",
      thumbnailFileId: parsed.data.thumbnailFileId ?? null,
      previewVideo: parsed.data.previewVideo ?? null,
      previewVideoFileId: parsed.data.previewVideoFileId ?? null,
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
    };
  } catch (error: unknown) {
    console.error("createBatchAction error:", error);

    return {
      success: false,
      error: getErrorMessage(error),
    };
  }
}

// --------------------------------------------------
// 2. Get All Batches (Admin / Manager)
// --------------------------------------------------

export async function getAllBatchesAction(): Promise<ActionResult> {
  try {
    const authorization = await authorizeBatchAction();

    if (!authorization.authorized) {
      return authorization.result;
    }

    const batches = await batchService.getAllBatches();

    return {
      success: true,
      data: batches,
    };
  } catch (error: unknown) {
    console.error("getAllBatchesAction error:", error);

    return {
      success: false,
      error: getErrorMessage(error),
    };
  }
}

// --------------------------------------------------
// 3. Get All Published Batches (Public / Student)
// --------------------------------------------------

export async function getAllPublishedBatchesAction(): Promise<ActionResult> {
  try {
    const batches = await batchService.getAllPublishedBatches();

    return {
      success: true,
      data: batches,
    };
  } catch (error: unknown) {
    console.error("getAllPublishedBatchesAction error:", error);

    return {
      success: false,
      error: getErrorMessage(error),
    };
  }
}

// --------------------------------------------------
// 4. Update Batch
// --------------------------------------------------

export async function updateBatchAction(
  id: string,
  formData: z.input<typeof updateBatchSchema>,
): Promise<ActionResult> {
  try {
    const authorization = await authorizeBatchAction();

    if (!authorization.authorized) {
      return authorization.result;
    }

    const parsedId = validateId(id);

    if (!parsedId.success) {
      return getValidationError(parsedId.error);
    }

    const parsed = updateBatchSchema.safeParse(formData);

    if (!parsed.success) {
      return getValidationError(parsed.error);
    }

    const updateData = parsed.data;

    if (Object.keys(updateData).length === 0) {
      return {
        success: false,
        error: "At least one field is required to update a batch.",
      };
    }

    const currentBatch = await batchService.getBatchById(
      parsedId.data,
    );

    const updatedBatch = await batchService.updateBatch(
      parsedId.data,
      updateData,
    );

    revalidateBatchPaths(parsedId.data, [
      currentBatch.slug,
      updatedBatch.slug,
    ]);

    revalidateExaminationPaths(currentBatch.examinationId);

    if (
      updatedBatch.examinationId !== currentBatch.examinationId
    ) {
      revalidateExaminationPaths(updatedBatch.examinationId);
    }

    return {
      success: true,
      data: updatedBatch,
      message: "Batch updated successfully.",
    };
  } catch (error: unknown) {
    console.error("updateBatchAction error:", error);

    return {
      success: false,
      error: getErrorMessage(error),
    };
  }
}

// --------------------------------------------------
// 5. Publish / Unpublish Batch
// --------------------------------------------------

export async function toggleBatchPublishStatusAction(
  id: string,
  isPublished: boolean,
): Promise<ActionResult> {
  try {
    const authorization = await authorizeBatchAction();

    if (!authorization.authorized) {
      return authorization.result;
    }

    const parsedId = validateId(id);

    if (!parsedId.success) {
      return getValidationError(parsedId.error);
    }

    if (typeof isPublished !== "boolean") {
      return {
        success: false,
        error: "Invalid publish status.",
      };
    }

    const updatedBatch = isPublished
      ? await batchService.publishBatch(parsedId.data)
      : await batchService.unpublishBatch(parsedId.data);

    revalidateBatchPaths(parsedId.data, [updatedBatch.slug]);

    return {
      success: true,
      data: updatedBatch,
      message: isPublished
        ? "Batch published successfully."
        : "Batch unpublished successfully.",
    };
  } catch (error: unknown) {
    console.error("toggleBatchPublishStatusAction error:", error);

    return {
      success: false,
      error: getErrorMessage(error),
    };
  }
}

// --------------------------------------------------
// 6. Get Batches By Examination (Admin / Manager)
// --------------------------------------------------

export async function getBatchesByExaminationAction(
  examinationId: string,
): Promise<ActionResult> {
  try {
    const authorization = await authorizeBatchAction();

    if (!authorization.authorized) {
      return authorization.result;
    }

    const parsedId = validateId(examinationId);

    if (!parsedId.success) {
      return getValidationError(parsedId.error);
    }

    const batches = await batchService.getBatchesByExamination(
      parsedId.data,
    );

    return {
      success: true,
      data: batches,
    };
  } catch (error: unknown) {
    console.error("getBatchesByExaminationAction error:", error);

    return {
      success: false,
      error: getErrorMessage(error),
    };
  }
}

// --------------------------------------------------
// 7. Get Published Batch By Slug (Public)
// --------------------------------------------------

export async function getBatchBySlugAction(
  slug: string,
): Promise<ActionResult> {
  try {
    const parsedSlug = validateId(slug);

    if (!parsedSlug.success) {
      return getValidationError(parsedSlug.error);
    }

    const batch = await batchService.getBatchBySlug(
      parsedSlug.data,
    );

    return {
      success: true,
      data: batch,
    };
  } catch (error: unknown) {
    console.error("getBatchBySlugAction error:", error);

    return {
      success: false,
      error: getErrorMessage(error),
    };
  }
}

// --------------------------------------------------
// 8. Delete Batch (Soft Delete / Unpublish)
// --------------------------------------------------

export async function deleteBatchAction(
  id: string,
): Promise<ActionResult> {
  try {
    const authorization = await authorizeBatchAction();

    if (!authorization.authorized) {
      return authorization.result;
    }

    const parsedId = validateId(id);

    if (!parsedId.success) {
      return getValidationError(parsedId.error);
    }

    // This is an unpublish operation, not physical deletion.
    const updatedBatch = await batchService.unpublishBatch(
      parsedId.data,
    );

    revalidateBatchPaths(parsedId.data, [updatedBatch.slug]);

    return {
      success: true,
      data: updatedBatch,
      message: "Batch unpublished successfully.",
    };
  } catch (error: unknown) {
    console.error("deleteBatchAction error:", error);

    return {
      success: false,
      error: getErrorMessage(error),
    };
  }
}
