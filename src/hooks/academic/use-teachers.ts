"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  createTeacherProfileAction,
  getAllTeachersAction,
  getTeacherProfileByIdAction,
  getTeacherProfileByUserIdAction,
  updateTeacherProfileAction,
  deleteTeacherProfileAction,
} from "@/actions/academic/teacher-actions";
import { ActionError, unwrapActionResult } from "@/helper/errors/action-error";

// -----------------------------------------------------------------------------
// Inferred Types
// -----------------------------------------------------------------------------

export type CreateTeacherInput = Parameters<
  typeof createTeacherProfileAction
>[0];
export type UpdateTeacherInput = Parameters<
  typeof updateTeacherProfileAction
>[1];

export type TeachersListData = NonNullable<
  Awaited<ReturnType<typeof getAllTeachersAction>>["data"]
>;
export type TeacherDetailData = NonNullable<
  Awaited<ReturnType<typeof getTeacherProfileByIdAction>>["data"]
>;
export type TeacherByUserIdData = NonNullable<
  Awaited<ReturnType<typeof getTeacherProfileByUserIdAction>>["data"]
>;
export type CreatedTeacherData = NonNullable<
  Awaited<ReturnType<typeof createTeacherProfileAction>>["data"]
>;
export type UpdatedTeacherData = NonNullable<
  Awaited<ReturnType<typeof updateTeacherProfileAction>>["data"]
>;
export type DeletedTeacherData = NonNullable<
  Awaited<ReturnType<typeof deleteTeacherProfileAction>>["data"]
>;

// -----------------------------------------------------------------------------
// Query Keys
// -----------------------------------------------------------------------------

export const teacherKeys = {
  all: ["teachers"] as const,
  lists: () => [...teacherKeys.all, "list"] as const,
  details: () => [...teacherKeys.all, "detail"] as const,
  detail: (id: string) => [...teacherKeys.details(), id] as const,
  byUserId: (userId: string) => [...teacherKeys.all, "user", userId] as const,
};

// -----------------------------------------------------------------------------
// Query Hooks
// -----------------------------------------------------------------------------

// 1. Get All Teachers
export function useGetAllTeachers() {
  return useQuery<TeachersListData, ActionError>({
    queryKey: teacherKeys.lists(),
    queryFn: async () => {
      const result = await getAllTeachersAction();
      return unwrapActionResult(result, "Failed to fetch teachers.");
    },
    staleTime: 5 * 60 * 1000,
  });
}

// 2. Get Teacher by Profile ID
export function useGetTeacherById(id?: string) {
  return useQuery<TeacherDetailData, ActionError>({
    queryKey: teacherKeys.detail(id ?? ""),
    queryFn: async () => {
      if (!id?.trim()) {
        throw new ActionError("Teacher ID is required.", {
          code: "INVALID_INPUT",
          status: 400,
        });
      }

      const result = await getTeacherProfileByIdAction(id);
      return unwrapActionResult(result, "Failed to fetch teacher.");
    },
    enabled: Boolean(id?.trim()),
    staleTime: 5 * 60 * 1000,
  });
}

// 3. Get Teacher by User ID
export function useGetTeacherByUserId(userId?: string) {
  return useQuery<TeacherByUserIdData, ActionError>({
    queryKey: teacherKeys.byUserId(userId ?? ""),
    queryFn: async () => {
      if (!userId?.trim()) {
        throw new ActionError("User ID is required.", {
          code: "INVALID_INPUT",
          status: 400,
        });
      }

      const result = await getTeacherProfileByUserIdAction(userId);
      return unwrapActionResult(result, "Failed to fetch teacher profile.");
    },
    enabled: Boolean(userId?.trim()),
    staleTime: 5 * 60 * 1000,
  });
}

// -----------------------------------------------------------------------------
// Mutation Hooks
// -----------------------------------------------------------------------------

// 4. Create Teacher
export function useCreateTeacher() {
  const queryClient = useQueryClient();

  return useMutation<CreatedTeacherData, ActionError, CreateTeacherInput>({
    mutationFn: async (payload) => {
      const result = await createTeacherProfileAction(payload);
      return unwrapActionResult(result, "Failed to create teacher.");
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: teacherKeys.all,
      });
    },
  });
}

// 5. Update Teacher
export function useUpdateTeacher() {
  const queryClient = useQueryClient();

  return useMutation<
    UpdatedTeacherData,
    ActionError,
    { id: string; payload: UpdateTeacherInput }
  >({
    mutationFn: async ({ id, payload }) => {
      const result = await updateTeacherProfileAction(id, payload);
      return unwrapActionResult(result, "Failed to update teacher.");
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: teacherKeys.all,
      });
    },
  });
}

// 6. Delete Teacher
export function useDeleteTeacher() {
  const queryClient = useQueryClient();

  return useMutation<DeletedTeacherData, ActionError, string>({
    mutationFn: async (id) => {
      const result = await deleteTeacherProfileAction(id);
      return unwrapActionResult(result, "Failed to delete teacher.");
    },
    onSuccess: async (_data, id) => {
      queryClient.removeQueries({
        queryKey: teacherKeys.detail(id),
      });
      await queryClient.invalidateQueries({
        queryKey: teacherKeys.all,
      });
    },
  });
}