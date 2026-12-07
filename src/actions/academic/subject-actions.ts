"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdminOrManager } from "@/lib/authorize";
import { SubjectService } from "@/server/services/academic/subject-service";
import {
  createSubjectSchema,
  updateSubjectSchema,
} from "@/validations/academic/subject-validation";
import {
  handleActionError,
  type ActionResult,
} from "@/helper/errors/handle-action-error";

const subjectService = new SubjectService();
const uuidSchema = z.string().trim().uuid("Invalid subject ID.");

function revalidateSubjectPaths(id?: string) {
  revalidatePath("/admin/subjects");
  revalidatePath("/manager/subjects");
  revalidatePath("/admin/chapters");
  revalidatePath("/manager/chapters");
  revalidatePath("/admin/lectures");
  revalidatePath("/manager/lectures");

  if (id) {
    revalidatePath(`/admin/subjects/${id}`);
    revalidatePath(`/manager/subjects/${id}`);
  }
}

async function authorizeSubjectAction(): Promise<ActionResult<never> | null> {
  const authorization = await requireAdminOrManager();

  if (!authorization.authorized) {
    return {
      success: false,
      code: authorization.status === 401 ? "UNAUTHORIZED" : "FORBIDDEN",
      error: authorization.error ?? "You are not authorized to perform this action.",
      message: authorization.error ?? "You are not authorized to perform this action.",
      status: authorization.status,
    };
  }

  return null;
}

// 1. Create Subject (Admin / Manager)
export async function createSubjectAction(
  formData: z.input<typeof createSubjectSchema>,
): Promise<ActionResult<Awaited<ReturnType<SubjectService["createSubject"]>>>> {
  try {
    const authError = await authorizeSubjectAction();
    if (authError) return authError;

    const validatedData = createSubjectSchema.parse(formData);
    const subject = await subjectService.createSubject(validatedData);

    revalidateSubjectPaths(subject.id);

    return {
      success: true,
      data: subject,
      message: "Subject created successfully.",
      status: 201,
    };
  } catch (error: unknown) {
    return handleActionError(error);
  }
}

// 2. Update Subject (Admin / Manager)
export async function updateSubjectAction(
  id: string,
  formData: z.input<typeof updateSubjectSchema>,
): Promise<ActionResult<Awaited<ReturnType<SubjectService["updateSubject"]>>>> {
  try {
    const authError = await authorizeSubjectAction();
    if (authError) return authError;

    const validatedId = uuidSchema.parse(id);
    const validatedData = updateSubjectSchema.parse(formData);
    const validatedName = z
      .string()
      .trim()
      .min(1, "Subject name is required.")
      .parse(validatedData.name);

    const subject = await subjectService.updateSubject(
      validatedId,
      { ...validatedData, name: validatedName },
    );

    revalidateSubjectPaths(validatedId);

    return {
      success: true,
      data: subject,
      message: "Subject updated successfully.",
      status: 200,
    };
  } catch (error: unknown) {
    return handleActionError(error);
  }
}

// 3. Get All Subjects (Admin / Manager)
export async function getAllSubjectsAction(): Promise<
  ActionResult<Awaited<ReturnType<SubjectService["getAllSubjects"]>>>
> {
  try {
    const authError = await authorizeSubjectAction();
    if (authError) return authError;

    const subjects = await subjectService.getAllSubjects();

    return { success: true, data: subjects, status: 200 };
  } catch (error: unknown) {
    return handleActionError(error);
  }
}

// 4. Get Subject by ID (Admin / Manager)
export async function getSubjectByIdAction(
  id: string,
): Promise<
  ActionResult<Awaited<ReturnType<SubjectService["getSubjectById"]>>>
> {
  try {
    const authError = await authorizeSubjectAction();
    if (authError) return authError;

    const validatedId = uuidSchema.parse(id);
    const subject = await subjectService.getSubjectById(validatedId);

    return { success: true, data: subject, status: 200 };
  } catch (error: unknown) {
    return handleActionError(error);
  }
}

// 5. Delete Subject (Admin / Manager)
export async function deleteSubjectAction(
  id: string,
): Promise<ActionResult<Awaited<ReturnType<SubjectService["deleteSubject"]>>>> {
  try {
    const authError = await authorizeSubjectAction();
    if (authError) return authError;

    const validatedId = uuidSchema.parse(id);
    const deletedSubject = await subjectService.deleteSubject(validatedId);

    revalidateSubjectPaths(validatedId);

    return {
      success: true,
      data: deletedSubject,
      message: "Subject deleted successfully.",
      status: 200,
    };
  } catch (error: unknown) {
    return handleActionError(error);
  }
}