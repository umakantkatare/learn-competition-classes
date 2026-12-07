"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  createManagerAction,
  updateManagerProfileAction,
  updateOwnManagerProfileAction,
  getManagerProfileByUserIdAction,
  getManagerProfileByIdAction,
  getAllManagerProfilesAction,
  deleteManagerProfileAction,
} from "@/actions/academic/manager-actions";
import { ActionError, unwrapActionResult } from "@/helper/errors/action-error";

// -----------------------------------------------------------------------------
// Inferred Types
// -----------------------------------------------------------------------------

export type CreateManagerInput = Parameters<typeof createManagerAction>[0];
export type UpdateManagerProfileInput = Parameters<
  typeof updateManagerProfileAction
>[1];
export type UpdateOwnManagerProfileInput = Parameters<
  typeof updateOwnManagerProfileAction
>[0];

export type ManagersListData = NonNullable<
  Awaited<ReturnType<typeof getAllManagerProfilesAction>>["data"]
>;
export type ManagerDetailData = NonNullable<
  Awaited<ReturnType<typeof getManagerProfileByIdAction>>["data"]
>;
export type ManagerByUserIdData = NonNullable<
  Awaited<ReturnType<typeof getManagerProfileByUserIdAction>>["data"]
>;
export type CreatedManagerData = NonNullable<
  Awaited<ReturnType<typeof createManagerAction>>["data"]
>;
export type UpdatedManagerData = NonNullable<
  Awaited<ReturnType<typeof updateManagerProfileAction>>["data"]
>;
export type UpdatedOwnManagerData = NonNullable<
  Awaited<ReturnType<typeof updateOwnManagerProfileAction>>["data"]
>;
export type DeletedManagerData = NonNullable<
  Awaited<ReturnType<typeof deleteManagerProfileAction>>["data"]
>;

// -----------------------------------------------------------------------------
// Query Keys
// -----------------------------------------------------------------------------

export const managerKeys = {
  all: ["managers"] as const,
  lists: () => [...managerKeys.all, "list"] as const,
  details: () => [...managerKeys.all, "detail"] as const,
  detail: (id: string) => [...managerKeys.details(), id] as const,
  byUserId: (userId: string) => [...managerKeys.all, "user", userId] as const,
};

export const MY_MANAGER_PROFILE_KEY = ["myManagerProfile"] as const;

// -----------------------------------------------------------------------------
// Query Hooks
// -----------------------------------------------------------------------------

// 1. Get All Managers (Admin only)
export function useGetAllManagers() {
  return useQuery<ManagersListData, ActionError>({
    queryKey: managerKeys.lists(),
    queryFn: async () => {
      const result = await getAllManagerProfilesAction();
      return unwrapActionResult(result, "Failed to fetch managers.");
    },
    staleTime: 5 * 60 * 1000,
  });
}

// 2. Get Manager Profile by Profile ID (Admin or Owner)
export function useGetManagerById(id?: string) {
  const normalizedId = id?.trim() ?? "";

  return useQuery<ManagerDetailData, ActionError>({
    queryKey: managerKeys.detail(normalizedId),
    queryFn: async () => {
      if (!normalizedId) {
        throw new ActionError("Manager profile ID is required.", {
          code: "INVALID_INPUT",
          status: 400,
        });
      }

      const result = await getManagerProfileByIdAction(normalizedId);
      return unwrapActionResult(result, "Failed to fetch manager profile.");
    },
    enabled: Boolean(normalizedId),
    staleTime: 5 * 60 * 1000,
  });
}

// 3. Get Manager Profile by User ID (Admin or Owner)
export function useGetManagerByUserId(userId?: string) {
  const normalizedUserId = userId?.trim() ?? "";

  return useQuery<ManagerByUserIdData, ActionError>({
    queryKey: managerKeys.byUserId(normalizedUserId),
    queryFn: async () => {
      if (!normalizedUserId) {
        throw new ActionError("User ID is required.", {
          code: "INVALID_INPUT",
          status: 400,
        });
      }

      const result = await getManagerProfileByUserIdAction(normalizedUserId);
      return unwrapActionResult(result, "Failed to fetch manager profile.");
    },
    enabled: Boolean(normalizedUserId),
    staleTime: 5 * 60 * 1000,
  });
}

// -----------------------------------------------------------------------------
// Mutation Hooks
// -----------------------------------------------------------------------------

// 4. Create Manager (Admin only)
export function useCreateManager() {
  const queryClient = useQueryClient();

  return useMutation<CreatedManagerData, ActionError, CreateManagerInput>({
    mutationFn: async (formData) => {
      const result = await createManagerAction(formData);
      return unwrapActionResult(result, "Failed to create manager.");
    },
    onSuccess: async () => {
      toast.success("Manager created successfully.");
      await queryClient.invalidateQueries({
        queryKey: managerKeys.all,
      });
    },
    onError: (error) => {
      toast.error(error.message || "Failed to create manager.");
    },
  });
}

// 5. Update Manager Profile by ID (Admin only)
export function useUpdateManagerProfile() {
  const queryClient = useQueryClient();

  return useMutation<
    UpdatedManagerData,
    ActionError,
    { id: string; formData: UpdateManagerProfileInput }
  >({
    mutationFn: async ({ id, formData }) => {
      const result = await updateManagerProfileAction(id, formData);
      return unwrapActionResult(result, "Failed to update manager profile.");
    },
    onSuccess: async () => {
      toast.success("Manager profile updated successfully.");
      await queryClient.invalidateQueries({
        queryKey: managerKeys.all,
      });
    },
    onError: (error) => {
      toast.error(error.message || "Failed to update manager profile.");
    },
  });
}

// 6. Update Own Profile (Manager only)
export function useUpdateOwnManagerProfile() {
  const queryClient = useQueryClient();

  return useMutation<
    UpdatedOwnManagerData,
    ActionError,
    UpdateOwnManagerProfileInput
  >({
    mutationFn: async (formData) => {
      const result = await updateOwnManagerProfileAction(formData);
      return unwrapActionResult(result, "Failed to update your profile.");
    },
    onSuccess: async () => {
      toast.success("Your profile has been updated successfully.");
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: MY_MANAGER_PROFILE_KEY }),
        queryClient.invalidateQueries({ queryKey: managerKeys.all }),
      ]);
    },
    onError: (error) => {
      toast.error(error.message || "Failed to update your profile.");
    },
  });
}

// 7. Delete Manager Profile (Admin only)
export function useDeleteManagerProfile() {
  const queryClient = useQueryClient();

  return useMutation<DeletedManagerData, ActionError, string>({
    mutationFn: async (id) => {
      const result = await deleteManagerProfileAction(id);
      return unwrapActionResult(result, "Failed to delete manager profile.");
    },
    onSuccess: async (deletedProfile, id) => {
      toast.success("Manager profile deleted successfully.");
      queryClient.removeQueries({
        queryKey: managerKeys.detail(id.trim()),
      });

      if (deletedProfile?.userId) {
        queryClient.removeQueries({
          queryKey: managerKeys.byUserId(deletedProfile.userId),
        });
      }

      await queryClient.invalidateQueries({
        queryKey: managerKeys.all,
      });
    },
    onError: (error) => {
      toast.error(error.message || "Failed to delete manager profile.");
    },
  });
}
