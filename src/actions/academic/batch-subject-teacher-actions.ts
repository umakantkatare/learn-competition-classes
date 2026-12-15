"use server";

import { revalidatePath } from "next/cache";
import { revalidatePublicSeoRoutes } from "@/lib/seo-cache";
import { z } from "zod";
import { getCurrentUser, requireAdminOrManager } from "@/lib/authorize";
import { ROLES } from "@/lib/permissions";
import { BatchSubjectTeachersService } from "@/server/services/academic/batch-subject-teacher-service";
import { TeacherRepository } from "@/server/repositories/academic/teacher-repository";
import { AppError } from "@/helper/errors/app-error";
import {
  assignBatchSubjectTeacherSchema,
  syncBatchSubjectTeachersSchema,
  updateBatchSubjectTeacherStatusSchema,
  replaceBatchSubjectTeacherSchema,
} from "@/validations/academic/batch-subject-teachers-validation";
import {
  handleActionError,
  type ActionResult,
} from "@/helper/errors/handle-action-error";

const batchSubjectTeacherService = new BatchSubjectTeachersService();
const teacherRepository = new TeacherRepository();
const uuidSchema = z.string().trim().uuid("Invalid ID format.");

function revalidateBatchPaths(batchId: string) {
  revalidatePublicSeoRoutes();
  revalidatePath("/admin/batches");
  revalidatePath(`/admin/batches/${batchId}`);
  revalidatePath("/manager/batches");
  revalidatePath(`/manager/batches/${batchId}`);
}

async function authorizeAction(): Promise<ActionResult<never> | null> {
  const authorization = await requireAdminOrManager();

  if (!authorization.authorized) {
    return {
      success: false,
      code: authorization.status === 401 ? "UNAUTHORIZED" : "FORBIDDEN",
      error: authorization.error,
      message: authorization.message,
      status: authorization.status,
    };
  }

  return null;
}

// 1. Assign or Reactivate Single Teacher (Admin / Manager)
export async function assignBatchSubjectTeacherAction(
  payload: z.input<typeof assignBatchSubjectTeacherSchema>,
): Promise<
  ActionResult<Awaited<ReturnType<BatchSubjectTeachersService["assignTeacher"]>>>
> {
  try {
    const authError = await authorizeAction();
    if (authError) return authError;

    const validatedData = assignBatchSubjectTeacherSchema.parse(payload);
    const assignment =
      await batchSubjectTeacherService.assignTeacher(validatedData);

    revalidateBatchPaths(validatedData.batchId);

    return {
      success: true,
      data: assignment,
      message: "Teacher assigned to batch subject successfully.",
      status: 201,
    };
  } catch (error: unknown) {
    return handleActionError(error);
  }
}

// 2. Atomically Sync All Teachers for a Batch + Subject (Admin / Manager)
export async function syncBatchSubjectTeachersAction(
  payload: z.input<typeof syncBatchSubjectTeachersSchema>,
): Promise<
  ActionResult<Awaited<ReturnType<BatchSubjectTeachersService["syncTeachers"]>>>
> {
  try {
    const authError = await authorizeAction();
    if (authError) return authError;

    const validatedData = syncBatchSubjectTeachersSchema.parse(payload);
    const syncedTeachers =
      await batchSubjectTeacherService.syncTeachers(validatedData);

    revalidateBatchPaths(validatedData.batchId);

    return {
      success: true,
      data: syncedTeachers,
      message: "Batch subject teachers synchronized successfully.",
      status: 200,
    };
  } catch (error: unknown) {
    return handleActionError(error);
  }
}

// 3. Unassign or Reactivate Teacher (Admin / Manager)
export async function updateBatchSubjectTeacherStatusAction(
  payload: z.input<typeof updateBatchSubjectTeacherStatusSchema>,
): Promise<
  ActionResult<
    Awaited<ReturnType<BatchSubjectTeachersService["updateTeacherStatus"]>>
  >
> {
  try {
    const authError = await authorizeAction();
    if (authError) return authError;

    const validatedData = updateBatchSubjectTeacherStatusSchema.parse(payload);
    const updated =
      await batchSubjectTeacherService.updateTeacherStatus(validatedData);

    revalidateBatchPaths(validatedData.batchId);

    return {
      success: true,
      data: updated,
      message: validatedData.isActive
        ? "Teacher reactivated for batch subject."
        : "Teacher unassigned from batch subject.",
      status: 200,
    };
  } catch (error: unknown) {
    return handleActionError(error);
  }
}

// 4. Atomically Replace Teacher (Admin / Manager)
export async function replaceBatchSubjectTeacherAction(
  payload: z.input<typeof replaceBatchSubjectTeacherSchema>,
): Promise<
  ActionResult<
    Awaited<ReturnType<BatchSubjectTeachersService["replaceTeacher"]>>
  >
> {
  try {
    const authError = await authorizeAction();
    if (authError) return authError;

    const validatedData = replaceBatchSubjectTeacherSchema.parse(payload);
    const result =
      await batchSubjectTeacherService.replaceTeacher(validatedData);

    revalidateBatchPaths(validatedData.batchId);

    return {
      success: true,
      data: result,
      message: "Teacher replaced successfully.",
      status: 200,
    };
  } catch (error: unknown) {
    return handleActionError(error);
  }
}

// 5. Get Teachers by Batch + Subject
export async function getTeachersByBatchSubjectAction(
  batchId: string,
  subjectId: string,
  activeOnly = true,
): Promise<
  ActionResult<
    Awaited<ReturnType<BatchSubjectTeachersService["getTeachersByBatchSubject"]>>
  >
> {
  try {
    if (!activeOnly) {
      const authError = await authorizeAction();
      if (authError) return authError;
    }

    const validatedBatchId = uuidSchema.parse(batchId);
    const validatedSubjectId = uuidSchema.parse(subjectId);

    const data = await batchSubjectTeacherService.getTeachersByBatchSubject(
      validatedBatchId,
      validatedSubjectId,
      activeOnly,
    );

    return { success: true, data, status: 200 };
  } catch (error: unknown) {
    return handleActionError(error);
  }
}

// 6. Get All Teachers Assigned to a Batch
export async function getTeachersByBatchAction(
  batchId: string,
  activeOnly = true,
): Promise<
  ActionResult<
    Awaited<ReturnType<BatchSubjectTeachersService["getTeachersByBatch"]>>
  >
> {
  try {
    if (!activeOnly) {
      const authError = await authorizeAction();
      if (authError) return authError;
    }

    const validatedBatchId = uuidSchema.parse(batchId);

    const data = await batchSubjectTeacherService.getTeachersByBatch(
      validatedBatchId,
      activeOnly,
    );

    return { success: true, data, status: 200 };
  } catch (error: unknown) {
    return handleActionError(error);
  }
}

// 7. Get All Batch/Subject Assignments for a Teacher
export async function getAssignmentsByTeacherAction(
  teacherId: string,
  activeOnly = true,
): Promise<
  ActionResult<
    Awaited<ReturnType<BatchSubjectTeachersService["getAssignmentsByTeacher"]>>
  >
> {
  try {
    if (!activeOnly) {
      const authError = await authorizeAction();
      if (authError) return authError;
    }

    const validatedTeacherId = uuidSchema.parse(teacherId);

    const data = await batchSubjectTeacherService.getAssignmentsByTeacher(
      validatedTeacherId,
      activeOnly,
    );

    return { success: true, data, status: 200 };
  } catch (error: unknown) {
    return handleActionError(error);
  }
}

export async function getMyBatchAssignmentsAction(): Promise<
  ActionResult<
    Awaited<ReturnType<BatchSubjectTeachersService["getAssignmentsByTeacher"]>>
  >
> {
  try {
    const user = await getCurrentUser();

    if (!user || user.role !== ROLES.TEACHER) {
      throw new AppError("Teacher authentication is required.", 403, "FORBIDDEN");
    }

    const teacher = await teacherRepository.findByUserId(user.id);

    if (!teacher) {
      throw new AppError("Teacher profile not found.", 404, "NOT_FOUND");
    }

    const data =
      await batchSubjectTeacherService.getAssignmentsByTeacher(teacher.id);

    return { success: true, data, status: 200 };
  } catch (error: unknown) {
    return handleActionError(error);
  }
}