"use server";

import { revalidatePath } from "next/cache";
import { revalidatePublicSeoRoutes } from "@/lib/seo-cache";
import { z } from "zod";
import { ExaminationService } from "@/server/services/academic/examination-service";
import {
  createExaminationSchema,
  updateExaminationSchema,
} from "@/validations/academic/examination-validations";
import { requireAdminOrManager } from "@/lib/authorize";
import {
  handleActionError,
  type ActionResult,
} from "@/helper/errors/handle-action-error";

const examinationService = new ExaminationService();
const uuidSchema = z.string().trim().uuid("Invalid ID format.");

function revalidateExaminationPaths(id?: string, categoryId?: string) {
  revalidatePublicSeoRoutes();
  revalidatePath("/admin/examinations");
  revalidatePath("/manager/examinations");

  if (id) {
    revalidatePath(`/admin/examinations/${id}`);
    revalidatePath(`/manager/examinations/${id}`);
  }

  if (categoryId) {
    revalidatePath(`/admin/exam-categories/${categoryId}`);
    revalidatePath(`/manager/exam-categories/${categoryId}`);
  }
}

// 1. Create Examination (Admin / Manager only)
export async function createExaminationAction(
  formData: z.input<typeof createExaminationSchema>,
): Promise<ActionResult<Awaited<ReturnType<ExaminationService["createExamination"]>>>> {
  try {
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

    const validatedData = createExaminationSchema.parse(formData);
    const examination =
      await examinationService.createExamination(validatedData);

    revalidateExaminationPaths(examination.id, validatedData.categoryId);

    return {
      success: true,
      data: examination,
      message: "Examination created successfully.",
      status: 201,
    };
  } catch (error: unknown) {
    return handleActionError(error);
  }
}

// 2. Get All Examinations (with category fields)
export async function getAllExaminationsAction(
  onlyActive = true,
): Promise<ActionResult<Awaited<ReturnType<ExaminationService["getAllExaminations"]>>>> {
  try {
    if (!onlyActive) {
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
    }

    const examinations = await examinationService.getAllExaminations();
    const data = onlyActive
      ? examinations.filter((exam) => exam.isActive)
      : examinations;

    return { success: true, data, status: 200 };
  } catch (error: unknown) {
    return handleActionError(error);
  }
}

// 3. Update Examination (Admin / Manager only)
export async function updateExaminationAction(
  id: string,
  formData: z.infer<typeof updateExaminationSchema>,
): Promise<ActionResult<Awaited<ReturnType<ExaminationService["updateExamination"]>>>> {
  try {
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

    const validatedId = uuidSchema.parse(id);
    const validatedData = updateExaminationSchema.parse(formData);

    const examination = await examinationService.updateExamination(
      validatedId,
      validatedData,
    );

    revalidateExaminationPaths(validatedId, examination.categoryId);

    return {
      success: true,
      data: examination,
      message: "Examination updated successfully.",
      status: 200,
    };
  } catch (error: unknown) {
    return handleActionError(error);
  }
}

// 4. Get Examinations by Category
export async function getExaminationsByCategoryAction(
  categoryId: string,
  onlyActive = true,
): Promise<ActionResult<Awaited<ReturnType<ExaminationService["getExaminationsByCategory"]>>>> {
  try {
    if (!onlyActive) {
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
    }

    const validatedCategoryId = uuidSchema.parse(categoryId);

    const examinations = onlyActive
      ? await examinationService.getActiveExaminationsByCategory(
          validatedCategoryId,
        )
      : await examinationService.getExaminationsByCategory(validatedCategoryId);

    return { success: true, data: examinations, status: 200 };
  } catch (error: unknown) {
    return handleActionError(error);
  }
}

// 5. Get Examination by Slug
export async function getExaminationBySlugAction(
  slug: string,
): Promise<ActionResult<Awaited<ReturnType<ExaminationService["getExaminationBySlug"]>>>> {
  try {
    const normalizedSlug = slug?.trim().toLowerCase();

    if (!normalizedSlug) {
      return {
        success: false,
        code: "INVALID_SLUG",
        error: "Examination slug is required.",
        message: "Examination slug is required.",
        status: 400,
      };
    }

    const examination =
      await examinationService.getExaminationBySlug(normalizedSlug);

    return { success: true, data: examination, status: 200 };
  } catch (error: unknown) {
    return handleActionError(error);
  }
}

// 6. Deactivate Examination (Admin / Manager only)
export async function deactivateExaminationAction(
  id: string,
): Promise<ActionResult<Awaited<ReturnType<ExaminationService["deactivateExamination"]>>>> {
  try {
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

    const validatedId = uuidSchema.parse(id);
    const examination =
      await examinationService.deactivateExamination(validatedId);

    revalidateExaminationPaths(validatedId, examination.categoryId);

    return {
      success: true,
      data: examination,
      message: "Examination deactivated successfully.",
      status: 200,
    };
  } catch (error: unknown) {
    return handleActionError(error);
  }
}