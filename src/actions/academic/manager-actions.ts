"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { APIError } from "better-auth/api";
import { getCurrentUser } from "@/lib/authorize";
import { ROLES } from "@/lib/permissions";
import { ManagerService } from "@/server/services/academic/manager-service";
import {
  createManagerSchema,
  updateManagerProfileSchema,
  updateOwnManagerProfileSchema,
} from "@/validations/academic/manager-validations";
import {
  createManagerAuthUser,
  deleteManagerAuthUser,
} from "@/helper/createManagerAuthUser";
import {
  handleActionError,
  type ActionResult,
} from "@/helper/errors/handle-action-error";

const managerService = new ManagerService();

const uuidSchema = z.string().trim().uuid("Invalid manager profile ID.");
const userIdSchema = z.string().trim().min(1, "User ID is required.");

// ---------------------------------------------
// Helpers
// ---------------------------------------------

function handleManagerActionError<T = never>(error: unknown): ActionResult<T> {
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

function revalidateManagerPaths(id?: string): void {
  revalidatePath("/admin/managers");
  if (id) {
    revalidatePath(`/admin/managers/${id}`);
  }
}

// ---------------------------------------------
// 1. Create Manager (Admin only)
// ---------------------------------------------

export async function createManagerAction(
  formData: z.input<typeof createManagerSchema>,
): Promise<ActionResult<Awaited<ReturnType<ManagerService["createManager"]>>>> {
  try {
    const authError = await authorizeAdminAction();
    if (authError) return authError;

    const validatedData = createManagerSchema.parse(formData);
    const requestHeaders = await headers();

    const result = await managerService.createManager(validatedData, {
      createAuthUser: (input) =>
        createManagerAuthUser({
          ...input,
          headers: requestHeaders,
        }),
      deleteAuthUser: deleteManagerAuthUser,
    });

    revalidateManagerPaths();

    return {
      success: true,
      data: result,
      message: "Manager created successfully.",
      status: 201,
    };
  } catch (error: unknown) {
    return handleManagerActionError(error);
  }
}

// ---------------------------------------------
// 2. Update Manager Profile (Admin only)
// ---------------------------------------------

export async function updateManagerProfileAction(
  id: string,
  formData: z.input<typeof updateManagerProfileSchema>,
): Promise<
  ActionResult<Awaited<ReturnType<ManagerService["updateManagerProfile"]>>>
> {
  try {
    const authError = await authorizeAdminAction();
    if (authError) return authError;

    const validatedId = uuidSchema.parse(id);
    const validatedData = updateManagerProfileSchema.parse(formData);

    const updatedProfile = await managerService.updateManagerProfile(
      validatedId,
      validatedData,
    );

    revalidateManagerPaths(validatedId);

    return {
      success: true,
      data: updatedProfile,
      message: "Manager profile updated successfully.",
      status: 200,
    };
  } catch (error: unknown) {
    return handleManagerActionError(error);
  }
}

// ---------------------------------------------
// 3. Update Own Profile (Manager only)
// ---------------------------------------------

export async function updateOwnManagerProfileAction(
  formData: z.input<typeof updateOwnManagerProfileSchema>,
): Promise<
  ActionResult<Awaited<ReturnType<ManagerService["updateOwnProfile"]>>>
> {
  try {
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

    if (user.role !== ROLES.MANAGER) {
      return {
        success: false,
        code: "FORBIDDEN",
        error: "You do not have permission to perform this action.",
        message: "You do not have permission to perform this action.",
        status: 403,
      };
    }

    const validatedData = updateOwnManagerProfileSchema.parse(formData);

    const updatedUser = await managerService.updateOwnProfile(
      user.id,
      validatedData,
    );

    revalidatePath("/manager/profile");
    revalidatePath("/manager/dashboard");

    return {
      success: true,
      data: updatedUser,
      message: "Your profile has been updated successfully.",
      status: 200,
    };
  } catch (error: unknown) {
    return handleManagerActionError(error);
  }
}

// ---------------------------------------------
// 4. Get Manager Profile by User ID (Admin or Owner)
// ---------------------------------------------

export async function getManagerProfileByUserIdAction(
  userId: string,
): Promise<
  ActionResult<Awaited<ReturnType<ManagerService["getProfileByUserId"]>>>
> {
  try {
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

    const validatedUserId = userIdSchema.parse(userId);

    const isAdmin = user.role === ROLES.ADMIN;
    const isOwner = user.role === ROLES.MANAGER && user.id === validatedUserId;

    if (!isAdmin && !isOwner) {
      return {
        success: false,
        code: "FORBIDDEN",
        error: "You do not have permission to access this profile.",
        message: "You do not have permission to access this profile.",
        status: 403,
      };
    }

    const profile = await managerService.getProfileByUserId(validatedUserId);

    return {
      success: true,
      data: profile,
      message: "Manager profile retrieved successfully.",
      status: 200,
    };
  } catch (error: unknown) {
    return handleManagerActionError(error);
  }
}

// ---------------------------------------------
// 5. Get Manager Profile by Profile ID (Admin or Owner)
// ---------------------------------------------

export async function getManagerProfileByIdAction(
  id: string,
): Promise<
  ActionResult<Awaited<ReturnType<ManagerService["getProfileById"]>>>
> {
  try {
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

    const validatedId = uuidSchema.parse(id);
    const profile = await managerService.getProfileById(validatedId);

    const isAdmin = user.role === ROLES.ADMIN;
    const isOwner = user.role === ROLES.MANAGER && profile.userId === user.id;

    if (!isAdmin && !isOwner) {
      return {
        success: false,
        code: "FORBIDDEN",
        error: "You do not have permission to access this profile.",
        message: "You do not have permission to access this profile.",
        status: 403,
      };
    }

    return {
      success: true,
      data: profile,
      message: "Manager profile retrieved successfully.",
      status: 200,
    };
  } catch (error: unknown) {
    return handleManagerActionError(error);
  }
}

// ---------------------------------------------
// 6. Get All Managers (Admin only)
// ---------------------------------------------

export async function getAllManagerProfilesAction(): Promise<
  ActionResult<Awaited<ReturnType<ManagerService["getAllManagers"]>>>
> {
  try {
    const authError = await authorizeAdminAction();
    if (authError) return authError;

    const profiles = await managerService.getAllManagers();

    return {
      success: true,
      data: profiles,
      message: "Managers retrieved successfully.",
      status: 200,
    };
  } catch (error: unknown) {
    return handleManagerActionError(error);
  }
}

// ---------------------------------------------
// 7. Delete Manager Profile (Admin only)
// ---------------------------------------------

export async function deleteManagerProfileAction(
  id: string,
): Promise<ActionResult<Awaited<ReturnType<ManagerService["deleteProfile"]>>>> {
  try {
    const authError = await authorizeAdminAction();
    if (authError) return authError;

    const validatedId = uuidSchema.parse(id);
    const deletedProfile = await managerService.deleteProfile(validatedId);

    revalidateManagerPaths(validatedId);

    return {
      success: true,
      data: deletedProfile,
      message: "Manager profile deleted successfully.",
      status: 200,
    };
  } catch (error: unknown) {
    return handleManagerActionError(error);
  }
}