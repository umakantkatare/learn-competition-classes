"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { ROLES } from "@/lib/permissions";
import { requireAuth, requireAdminOrManager } from "@/lib/authorize";

import { BatchTeacherService } from "@/server/services/academic/batch-teacher-service";
import { TeacherService } from "@/server/services/academic/teacher-service";

import {
  assignBatchTeacherSchema,
  assignBatchTeachersSchema,
  removeBatchTeacherSchema,
} from "@/validations/academic/batch-teacher-validations";

// --------------------------------------------------
// Services
// --------------------------------------------------

const batchTeacherService = new BatchTeacherService();
const teacherService = new TeacherService();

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

type AdminAuthorization =
  | {
      authorized: true;
    }
  | {
      authorized: false;
      result: ActionResult;
    };

// --------------------------------------------------
// Validation
// --------------------------------------------------

const idSchema = z.string().trim().min(1, "ID is required.");

const bulkAssignmentSchema = z.object({
  batchId: idSchema,
  teacherIds: assignBatchTeachersSchema.shape.teacherIds
    .unwrap()
    .min(1, "At least one teacher must be selected.")
    .max(100, "You cannot assign more than 100 teachers at once."),
});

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

async function authorizeAssignmentAction(): Promise<AdminAuthorization> {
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

  return { authorized: true };
}

// --------------------------------------------------
// Cache Revalidation
// --------------------------------------------------

function revalidateBatch(batchId: string) {
  revalidatePath("/admin/batches");
  revalidatePath(`/admin/batches/${batchId}`);

  revalidatePath("/manager/batches");
  revalidatePath(`/manager/batches/${batchId}`);

  revalidatePath("/teacher/batches");
  revalidatePath("/teacher/dashboard");
}

// --------------------------------------------------
// 1. Assign One Teacher To Batch
// --------------------------------------------------

export async function assignTeacherToBatchAction(
  formData: z.input<typeof assignBatchTeacherSchema>,
): Promise<ActionResult> {
  try {
    const authorization = await authorizeAssignmentAction();

    if (!authorization.authorized) {
      return authorization.result;
    }

    const parsed = assignBatchTeacherSchema.safeParse(formData);

    if (!parsed.success) {
      return getValidationError(parsed.error);
    }

    const assignment = await batchTeacherService.assignTeacherToBatch(
      parsed.data.batchId,
      parsed.data.teacherId,
    );

    revalidateBatch(parsed.data.batchId);

    return {
      success: true,
      data: assignment,
      message: "Teacher assigned to batch successfully.",
    };
  } catch (error: unknown) {
    console.error("assignTeacherToBatchAction error:", error);

    return {
      success: false,
      error: getErrorMessage(error),
    };
  }
}

// --------------------------------------------------
// 2. Assign Multiple Teachers To Batch
// --------------------------------------------------

export async function assignMultipleTeachersAction(
  batchId: string,
  teacherIds: string[],
): Promise<ActionResult> {
  try {
    const authorization = await authorizeAssignmentAction();

    if (!authorization.authorized) {
      return authorization.result;
    }

    const parsed = bulkAssignmentSchema.safeParse({
      batchId,
      teacherIds,
    });

    if (!parsed.success) {
      return getValidationError(parsed.error);
    }

    // Remove duplicate IDs before calling the service.
    const uniqueTeacherIds = [...new Set(parsed.data.teacherIds)];

    const assignments = await batchTeacherService.assignMultipleTeachers(
      parsed.data.batchId,
      uniqueTeacherIds,
    );

    revalidateBatch(parsed.data.batchId);

    return {
      success: true,
      data: assignments,
      message: `${assignments.length} new teacher assignment(s) created.`,
    };
  } catch (error: unknown) {
    console.error("assignMultipleTeachersAction error:", error);

    return {
      success: false,
      error: getErrorMessage(error),
    };
  }
}

// --------------------------------------------------
// 3. Remove Teacher From Batch
// --------------------------------------------------

export async function removeTeacherFromBatchAction(
  formData: z.input<typeof removeBatchTeacherSchema>,
): Promise<ActionResult> {
  try {
    const authorization = await authorizeAssignmentAction();

    if (!authorization.authorized) {
      return authorization.result;
    }

    const parsed = removeBatchTeacherSchema.safeParse(formData);

    if (!parsed.success) {
      return getValidationError(parsed.error);
    }

    const deletedAssignment = await batchTeacherService.removeTeacherFromBatch(
      parsed.data.batchId,
      parsed.data.teacherId,
    );

    revalidateBatch(parsed.data.batchId);

    return {
      success: true,
      data: deletedAssignment,
      message: "Teacher removed from batch successfully.",
    };
  } catch (error: unknown) {
    console.error("removeTeacherFromBatchAction error:", error);

    return {
      success: false,
      error: getErrorMessage(error),
    };
  }
}

// --------------------------------------------------
// 4. Get Teachers Assigned To Batch (Admin / Manager)
// --------------------------------------------------

export async function getTeachersForBatchAction(
  batchId: string,
): Promise<ActionResult> {
  try {
    const authorization = await authorizeAssignmentAction();

    if (!authorization.authorized) {
      return authorization.result;
    }

    const parsedId = validateId(batchId);

    if (!parsedId.success) {
      return getValidationError(parsedId.error);
    }

    const teachers = await batchTeacherService.getTeachersForBatch(
      parsedId.data,
    );

    return {
      success: true,
      data: teachers,
    };
  } catch (error: unknown) {
    console.error("getTeachersForBatchAction error:", error);

    return {
      success: false,
      error: getErrorMessage(error),
    };
  }
}

// --------------------------------------------------
// 5. Get Batches For Authenticated Teacher
// --------------------------------------------------

export async function getBatchesForTeacherAction(): Promise<ActionResult> {
  try {
    const user = await requireAuth();

    if (user.role !== ROLES.TEACHER) {
      return {
        success: false,
        error: "Only teachers can access their assigned batches.",
      };
    }

    const profile = await teacherService.getProfileByUserId(user.id);

    if (!profile) {
      return {
        success: false,
        error: "Teacher profile not found.",
      };
    }

    const batches = await batchTeacherService.getBatchesForTeacher(profile.id);

    return {
      success: true,
      data: batches,
      message: "Assigned batches fetched successfully.",
    };
  } catch (error: unknown) {
    console.error("getBatchesForTeacherAction error:", error);

    return {
      success: false,
      error: getErrorMessage(error),
    };
  }
}
