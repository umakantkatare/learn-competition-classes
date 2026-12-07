"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getCurrentUser } from "@/lib/authorize";
import { ROLES } from "@/lib/permissions";
import { EnrollmentService } from "@/server/services/academic/enrollment-service";
import { BatchService } from "@/server/services/academic/batch-service";
import { createEnrollmentSchema } from "@/validations/academic/academic-validations";
import {
  handleActionError,
  type ActionResult,
} from "@/helper/errors/handle-action-error";

const enrollmentService = new EnrollmentService();
const batchService = new BatchService();

// ---------------------------------------------
// Validation
// ---------------------------------------------

const uuidSchema = z.string().trim().uuid("Invalid ID format.");

const enrollmentExpiryUpdateSchema = z
  .object({
    expiresAt: z.coerce.date().nullable(),
  })
  .strict();

const extraMonthsSchema = z
  .number()
  .int("Extra months must be a whole number.")
  .min(1, "At least one month is required.")
  .max(24, "Cannot extend by more than 24 months at once.");

// ---------------------------------------------
// Helpers
// ---------------------------------------------

async function authorizeAdminAction(): Promise<ActionResult<never> | null> {
  const user = await getCurrentUser();

  if (!user) {
    return {
      success: false,
      code: "UNAUTHORIZED",
      error: "Authentication is required. Please log in.",
      message: "Authentication is required. Please log in.",
      status: 401,
    };
  }

  if (user.role !== ROLES.ADMIN) {
    return {
      success: false,
      code: "FORBIDDEN",
      error: "Only administrators can perform this action.",
      message: "Only administrators can perform this action.",
      status: 403,
    };
  }

  return null;
}

function revalidateEnrollmentPaths(): void {
  revalidatePath("/admin/enrollments");
  revalidatePath("/manager/enrollments");
  revalidatePath("/dashboard/my-batches");
  revalidatePath("/student/my-batches");
}

// ---------------------------------------------
// 1. Create Enrollment (Admin only)
// ---------------------------------------------

export async function createEnrollmentAction(
  input: z.input<typeof createEnrollmentSchema>,
): Promise<
  ActionResult<Awaited<ReturnType<EnrollmentService["enrollStudent"]>>>
> {
  try {
    const authError = await authorizeAdminAction();
    if (authError) return authError;

    const validatedData = createEnrollmentSchema.parse(input);

    const enrollment = await enrollmentService.enrollStudent(
      validatedData.userId,
      validatedData.batchId,
      validatedData.orderId ?? undefined,
    );

    revalidateEnrollmentPaths();

    return {
      success: true,
      data: enrollment,
      message: "Student enrolled successfully.",
      status: 201,
    };
  } catch (error: unknown) {
    return handleActionError(error);
  }
}

// ---------------------------------------------
// 2. Update Enrollment Expiry (Admin only)
// ---------------------------------------------

export async function updateEnrollmentAction(
  id: string,
  input: z.input<typeof enrollmentExpiryUpdateSchema>,
): Promise<
  ActionResult<Awaited<ReturnType<EnrollmentService["updateEnrollment"]>>>
> {
  try {
    const authError = await authorizeAdminAction();
    if (authError) return authError;

    const enrollmentId = uuidSchema.parse(id);
    const validatedData = enrollmentExpiryUpdateSchema.parse(input);

    const updatedEnrollment = await enrollmentService.updateEnrollment(
      enrollmentId,
      validatedData,
    );

    revalidateEnrollmentPaths();

    return {
      success: true,
      data: updatedEnrollment,
      message: "Enrollment updated successfully.",
      status: 200,
    };
  } catch (error: unknown) {
    return handleActionError(error);
  }
}

// ---------------------------------------------
// 3. Check Valid Access (Authenticated User)
// ---------------------------------------------

export async function checkValidAccessAction(
  batchId: string,
): Promise<ActionResult<{ hasAccess: boolean }>> {
  try {
    const user = await getCurrentUser();

    if (!user) {
      return {
        success: false,
        code: "UNAUTHORIZED",
        error: "You must be logged in.",
        message: "You must be logged in.",
        status: 401,
      };
    }

    const validatedBatchId = uuidSchema.parse(batchId);
    const hasAccess = await enrollmentService.hasValidAccess(
      user.id,
      validatedBatchId,
    );

    return {
      success: true,
      data: { hasAccess },
      status: 200,
    };
  } catch (error: unknown) {
    return handleActionError(error);
  }
}

// ---------------------------------------------
// Enroll in a Free Batch (Authenticated User)
// ---------------------------------------------

export async function enrollInFreeBatchAction(
  batchId: string,
): Promise<ActionResult<Awaited<ReturnType<EnrollmentService["enrollStudent"]>>>> {
  try {
    const user = await getCurrentUser();

    if (!user) {
      return {
        success: false,
        code: "UNAUTHORIZED",
        error: "You must be logged in.",
        message: "You must be logged in.",
        status: 401,
      };
    }

    const validatedBatchId = uuidSchema.parse(batchId);
    const batch = await batchService.getPublishedBatchById(validatedBatchId);

    if (!batch.isFree) {
      return {
        success: false,
        code: "PAID_BATCH",
        error: "This batch requires payment.",
        message: "This batch requires payment.",
        status: 400,
      };
    }

    const enrollment = await enrollmentService.enrollStudent(
      user.id,
      validatedBatchId,
    );

    revalidateEnrollmentPaths();

    return {
      success: true,
      data: enrollment,
      message: "You have enrolled successfully.",
      status: 201,
    };
  } catch (error: unknown) {
    return handleActionError(error);
  }
}

// ---------------------------------------------
// 4. Get User Enrollment History (Authenticated User)
// ---------------------------------------------

export async function getUserEnrollmentsAction(): Promise<
  ActionResult<Awaited<ReturnType<EnrollmentService["getUserEnrollments"]>>>
> {
  try {
    const user = await getCurrentUser();

    if (!user) {
      return {
        success: false,
        code: "UNAUTHORIZED",
        error: "You must be logged in.",
        message: "You must be logged in.",
        status: 401,
      };
    }

    const enrollments = await enrollmentService.getUserEnrollments(user.id);

    return {
      success: true,
      data: enrollments,
      status: 200,
    };
  } catch (error: unknown) {
    return handleActionError(error);
  }
}

// ---------------------------------------------
// 5. Get My Batches (Authenticated User)
// ---------------------------------------------

export async function getMyBatchesAction(): Promise<
  ActionResult<
    Awaited<ReturnType<EnrollmentService["getUserEnrollmentsWithBatch"]>>
  >
> {
  try {
    const user = await getCurrentUser();

    if (!user) {
      return {
        success: false,
        code: "UNAUTHORIZED",
        error: "You must be logged in.",
        message: "You must be logged in.",
        status: 401,
      };
    }

    const batches = await enrollmentService.getUserEnrollmentsWithBatch(
      user.id,
    );

    return {
      success: true,
      data: batches,
      status: 200,
    };
  } catch (error: unknown) {
    return handleActionError(error);
  }
}

// ---------------------------------------------
// 6. Revoke Enrollment (Admin only)
// ---------------------------------------------

export async function revokeEnrollmentAction(
  enrollmentId: string,
): Promise<
  ActionResult<Awaited<ReturnType<EnrollmentService["revokeEnrollment"]>>>
> {
  try {
    const authError = await authorizeAdminAction();
    if (authError) return authError;

    const validatedId = uuidSchema.parse(enrollmentId);
    const enrollment = await enrollmentService.revokeEnrollment(validatedId);

    revalidateEnrollmentPaths();

    return {
      success: true,
      data: enrollment,
      message: "Enrollment access has been revoked.",
      status: 200,
    };
  } catch (error: unknown) {
    return handleActionError(error);
  }
}

// ---------------------------------------------
// 7. Extend Enrollment Validity (Admin only)
// ---------------------------------------------

export async function extendValidityAction(
  enrollmentId: string,
  extraMonths: number,
): Promise<
  ActionResult<Awaited<ReturnType<EnrollmentService["extendValidity"]>>>
> {
  try {
    const authError = await authorizeAdminAction();
    if (authError) return authError;

    const validatedId = uuidSchema.parse(enrollmentId);
    const validatedMonths = extraMonthsSchema.parse(extraMonths);

    const updatedEnrollment = await enrollmentService.extendValidity(
      validatedId,
      validatedMonths,
    );

    revalidateEnrollmentPaths();

    return {
      success: true,
      data: updatedEnrollment,
      message: `Validity extended by ${validatedMonths} month(s).`,
      status: 200,
    };
  } catch (error: unknown) {
    return handleActionError(error);
  }
}