"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { APIError } from "better-auth/api";
import { requireAdminOrManager } from "@/lib/authorize";
import { TeacherService } from "@/server/services/academic/teacher-service";
import {
  createTeacherSchema,
  updateTeacherSchema,
} from "@/validations/academic/teacher-validations";
import {
  createTeacherAuthUser,
  deleteTeacherAuthUser,
} from "@/helper/createTeacherAuthUser";
import {
  handleActionError,
  type ActionResult,
} from "@/helper/errors/handle-action-error";

const teacherService = new TeacherService();

const uuidSchema = z.string().trim().uuid("Invalid teacher profile ID.");
const userIdSchema = z.string().trim().min(1, "User ID is required.");

// ---------------------------------------------
// Helpers
// ---------------------------------------------

function handleTeacherActionError<T = never>(error: unknown): ActionResult<T> {
  if (error instanceof APIError) {
    return {
      success: false,
      code: error.body?.code ?? "AUTH_ERROR",
      message: error.message,
      error: error.message,
      status: error.statusCode,
    };
  }

  return handleActionError<T>(error);
}

async function authorizeTeacherAction(): Promise<ActionResult<never> | null> {
  const authResult = await requireAdminOrManager();

  if (!authResult.authorized) {
    return {
      success: false,
      code: authResult.status === 401 ? "UNAUTHORIZED" : "FORBIDDEN",
      error: authResult.error ?? "Access denied.",
      message: authResult.message,
      status: authResult.status,
    };
  }

  return null;
}

function revalidateTeacherPaths(id?: string): void {
  revalidatePath("/admin/teachers");
  revalidatePath("/manager/teachers");

  if (id) {
    revalidatePath(`/admin/teachers/${id}`);
    revalidatePath(`/manager/teachers/${id}`);
  }
}

// 1. Create Teacher (Admin / Manager)
export async function createTeacherProfileAction(
  formData: z.input<typeof createTeacherSchema>,
): Promise<ActionResult<Awaited<ReturnType<TeacherService["createProfile"]>>>> {
  try {
    const authError = await authorizeTeacherAction();
    if (authError) return authError;

    const validatedData = createTeacherSchema.parse(formData);
    const requestHeaders = await headers();

    const profile = await teacherService.createProfile(validatedData, {
      createAuthUser: (input) =>
        createTeacherAuthUser({
          ...input,
          headers: requestHeaders,
        }),
      deleteAuthUser: deleteTeacherAuthUser,
    });

    revalidateTeacherPaths();

    return {
      success: true,
      data: profile,
      message: "Teacher created successfully.",
      status: 201,
    };
  } catch (error: unknown) {
    return handleTeacherActionError(error);
  }
}

// 2. Get All Teachers (Admin / Manager)
export async function getAllTeachersAction(): Promise<
  ActionResult<Awaited<ReturnType<TeacherService["getAllTeachers"]>>>
> {
  try {
    const authError = await authorizeTeacherAction();
    if (authError) return authError;

    const teachers = await teacherService.getAllTeachers();

    return {
      success: true,
      data: teachers,
      message: "Teachers fetched successfully.",
      status: 200,
    };
  } catch (error: unknown) {
    return handleTeacherActionError(error);
  }
}

// 3. Get Teacher Profile by ID (Admin / Manager)
export async function getTeacherProfileByIdAction(
  id: string,
): Promise<
  ActionResult<Awaited<ReturnType<TeacherService["getProfileById"]>>>
> {
  try {
    const authError = await authorizeTeacherAction();
    if (authError) return authError;

    const validatedId = uuidSchema.parse(id);
    const profile = await teacherService.getProfileById(validatedId);

    return {
      success: true,
      data: profile,
      message: "Teacher profile fetched successfully.",
      status: 200,
    };
  } catch (error: unknown) {
    return handleTeacherActionError(error);
  }
}

// 4. Get Teacher Profile by User ID (Admin / Manager)
export async function getTeacherProfileByUserIdAction(
  userId: string,
): Promise<
  ActionResult<Awaited<ReturnType<TeacherService["getProfileByUserId"]>>>
> {
  try {
    const authError = await authorizeTeacherAction();
    if (authError) return authError;

    const validatedUserId = userIdSchema.parse(userId);
    const profile = await teacherService.getProfileByUserId(validatedUserId);

    return {
      success: true,
      data: profile,
      message: "Teacher profile fetched successfully.",
      status: 200,
    };
  } catch (error: unknown) {
    return handleTeacherActionError(error);
  }
}

// 5. Update Teacher Profile (Admin / Manager)
export async function updateTeacherProfileAction(
  id: string,
  formData: z.input<typeof updateTeacherSchema>,
): Promise<ActionResult<Awaited<ReturnType<TeacherService["updateProfile"]>>>> {
  try {
    const authError = await authorizeTeacherAction();
    if (authError) return authError;

    const validatedId = uuidSchema.parse(id);
    const validatedData = updateTeacherSchema.parse(formData);

    const updatedProfile = await teacherService.updateProfile(
      validatedId,
      validatedData,
    );

    revalidateTeacherPaths(validatedId);

    return {
      success: true,
      data: updatedProfile,
      message: "Teacher profile updated successfully.",
      status: 200,
    };
  } catch (error: unknown) {
    return handleTeacherActionError(error);
  }
}

// 6. Delete Teacher Profile (Admin / Manager)
export async function deleteTeacherProfileAction(
  id: string,
): Promise<ActionResult<Awaited<ReturnType<TeacherService["deleteProfile"]>>>> {
  try {
    const authError = await authorizeTeacherAction();
    if (authError) return authError;

    const validatedId = uuidSchema.parse(id);
    const deletedProfile = await teacherService.deleteProfile(validatedId);

    revalidateTeacherPaths(validatedId);

    return {
      success: true,
      data: deletedProfile,
      message: "Teacher profile deleted successfully.",
      status: 200,
    };
  } catch (error: unknown) {
    return handleTeacherActionError(error);
  }
}