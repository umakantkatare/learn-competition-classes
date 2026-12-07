"use server";

import { z } from "zod";
import { requireAdminOrManager } from "@/lib/authorize";
import { studentService } from "@/server/services/academic/student-service";
import {
  handleActionError,
  type ActionResult,
} from "@/helper/errors/handle-action-error";

const uuidSchema = z.string().trim().uuid("Invalid batch ID.");

async function authorizeStudentAction(): Promise<ActionResult<never> | null> {
  const authResult = await requireAdminOrManager();

  if (!authResult.authorized) {
    return {
      success: false,
      code: authResult.status === 401 ? "UNAUTHORIZED" : "FORBIDDEN",
      error: authResult.error ?? "Access denied. You do not have permission to perform this action.",
      message: authResult.message,
      status: authResult.status,
    };
  }

  return null;
}

// 1. Get Total Students (Admin / Manager)
export async function getTotalStudentsAction(): Promise<
  ActionResult<Awaited<ReturnType<typeof studentService.getTotalStudents>>>
> {
  try {
    const authError = await authorizeStudentAction();
    if (authError) return authError;

    const totalStudents = await studentService.getTotalStudents();

    return {
      success: true,
      data: totalStudents,
      status: 200,
    };
  } catch (error: unknown) {
    return handleActionError(error);
  }
}

// 2. Get Students Count Per Batch (Admin / Manager)
export async function getStudentsPerBatchAction(): Promise<
  ActionResult<Awaited<ReturnType<typeof studentService.getStudentsPerBatch>>>
> {
  try {
    const authError = await authorizeStudentAction();
    if (authError) return authError;

    const students = await studentService.getStudentsPerBatch();

    return {
      success: true,
      data: students,
      status: 200,
    };
  } catch (error: unknown) {
    return handleActionError(error);
  }
}

// 3. Get Students Count by Batch ID (Admin / Manager)
export async function getStudentsByBatchIdAction(
  batchId: string,
): Promise<
  ActionResult<Awaited<ReturnType<typeof studentService.getStudentsByBatchId>>>
> {
  try {
    const authError = await authorizeStudentAction();
    if (authError) return authError;

    const validatedBatchId = uuidSchema.parse(batchId);
    const totalStudents =
      await studentService.getStudentsByBatchId(validatedBatchId);

    return {
      success: true,
      data: totalStudents,
      status: 200,
    };
  } catch (error: unknown) {
    return handleActionError(error);
  }
}