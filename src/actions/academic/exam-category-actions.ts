"use server";

import { revalidatePath } from "next/cache";
import { revalidatePublicSeoRoutes } from "@/lib/seo-cache";
import { z } from "zod";
import { ExamCategoryService } from "@/server/services/academic/exam-category-service";
import type { ExamCategory } from "@/server/repositories/academic/exam-category-repository";
import { requireAdminOrManager } from "@/lib/authorize";
import {
  createExamCategorySchema,
  updateExamCategorySchema,
} from "@/validations/academic/exam-category-validation";
import {
  handleActionError,
  type ActionResult,
} from "@/helper/errors/handle-action-error";

const examCategoryService = new ExamCategoryService();
const uuidSchema = z.string().trim().uuid("Invalid exam category ID.");

export type ExamCategoryPayload = {
  name: string;
  slug: string;
  isActive: boolean;
  logo: string | null;
  logoFileId: string | null;
};

function revalidateExamCategoryPaths(id?: string) {
  revalidatePublicSeoRoutes();
  revalidatePath("/admin/exam-categories");
  revalidatePath("/manager/exam-categories");

  if (id) {
    revalidatePath(`/admin/exam-categories/${id}`);
    revalidatePath(`/manager/exam-categories/${id}`);
  }
}

export async function createExamCategoryAction(
  payload: ExamCategoryPayload,
): Promise<ActionResult<ExamCategory>> {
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

    const validatedData = createExamCategorySchema.parse(payload);
    const category = await examCategoryService.createCategory(validatedData);

    revalidateExamCategoryPaths();

    return {
      success: true,
      data: category,
      message: "Exam category created successfully.",
      status: 201,
    };
  } catch (error: unknown) {
    return handleActionError(error);
  }
}

export async function updateExamCategoryAction(
  id: string,
  payload: Partial<ExamCategoryPayload>,
): Promise<ActionResult<ExamCategory>> {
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
    const validatedData = updateExamCategorySchema.parse(payload);

    const category = await examCategoryService.updateCategory(
      validatedId,
      validatedData,
    );

    revalidateExamCategoryPaths(validatedId);

    return {
      success: true,
      data: category,
      message: "Exam category updated successfully.",
      status: 200,
    };
  } catch (error: unknown) {
    return handleActionError(error);
  }
}

export async function getExamCategoriesAction(
  onlyActive = true,
): Promise<ActionResult<ExamCategory[]>> {
  try {
    if (typeof onlyActive !== "boolean") {
      return {
        success: false,
        code: "INVALID_INPUT",
        error: "Invalid onlyActive value.",
        message: "Invalid onlyActive value.",
        status: 400,
      };
    }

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

    const categories = onlyActive
      ? await examCategoryService.getActiveCategories()
      : await examCategoryService.getAllCategories();

    return {
      success: true,
      data: categories,
      status: 200,
    };
  } catch (error: unknown) {
    return handleActionError(error);
  }
}

export async function deactivateExamCategoryAction(
  id: string,
): Promise<ActionResult<ExamCategory>> {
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
    const result = await examCategoryService.deactivateCategory(validatedId);

    revalidateExamCategoryPaths(validatedId);

    return {
      success: true,
      data: result,
      message: "Exam category deactivated successfully.",
      status: 200,
    };
  } catch (error: unknown) {
    return handleActionError(error);
  }
}