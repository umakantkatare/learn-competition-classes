"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  createSubjectAction,
  updateSubjectAction,
  getAllSubjectsAction,
  getSubjectByIdAction,
  deleteSubjectAction,
} from "@/actions/academic/subject-actions";
import { ActionError, unwrapActionResult } from "@/helper/errors/action-error";

// -----------------------------------------------------------------------------
// Inferred Types
// -----------------------------------------------------------------------------

export type CreateSubjectInput = Parameters<typeof createSubjectAction>[0];
export type UpdateSubjectInput = Parameters<typeof updateSubjectAction>[1];

export type SubjectsListData = NonNullable<
  Awaited<ReturnType<typeof getAllSubjectsAction>>["data"]
>;
export type SubjectDetailData = NonNullable<
  Awaited<ReturnType<typeof getSubjectByIdAction>>["data"]
>;
export type MutatedSubjectData = NonNullable<
  Awaited<ReturnType<typeof createSubjectAction>>["data"]
>;

// -----------------------------------------------------------------------------
// Query Keys
// -----------------------------------------------------------------------------

export const subjectKeys = {
  all: ["subjects"] as const,
  lists: () => [...subjectKeys.all, "list"] as const,
  details: () => [...subjectKeys.all, "detail"] as const,
  detail: (id: string) => [...subjectKeys.details(), id] as const,
};

// -----------------------------------------------------------------------------
// Query Hooks
// -----------------------------------------------------------------------------

// 1. Get All Subjects (Admin / Manager)
export function useGetAllSubjects(enabled = true) {
  return useQuery<SubjectsListData, ActionError>({
    queryKey: subjectKeys.lists(),
    queryFn: async () => {
      const result = await getAllSubjectsAction();
      return unwrapActionResult(result, "Failed to fetch subjects.");
    },
    enabled,
    staleTime: 60_000,
  });
}

// 2. Get Subject by ID (Admin / Manager)
export function useGetSubjectById(id?: string) {
  return useQuery<SubjectDetailData, ActionError>({
    queryKey: subjectKeys.detail(id ?? ""),
    queryFn: async () => {
      if (!id) {
        throw new ActionError("Subject ID is required.", {
          code: "INVALID_INPUT",
          status: 400,
        });
      }

      const result = await getSubjectByIdAction(id);
      return unwrapActionResult(result, "Failed to fetch subject.");
    },
    enabled: Boolean(id),
    staleTime: 60_000,
  });
}

// -----------------------------------------------------------------------------
// Mutation Hooks
// -----------------------------------------------------------------------------

// 3. Create Subject
export function useCreateSubject() {
  const queryClient = useQueryClient();

  return useMutation<MutatedSubjectData, ActionError, CreateSubjectInput>({
    mutationFn: async (formData) => {
      const result = await createSubjectAction(formData);
      return unwrapActionResult(result, "Failed to create subject.");
    },
    onSuccess: async () => {
      toast.success("Subject created successfully.");
      await queryClient.invalidateQueries({ queryKey: subjectKeys.all });
    },
    onError: (error) => {
      toast.error(error.message || "Failed to create subject.");
    },
  });
}

// 4. Update Subject
export function useUpdateSubject() {
  const queryClient = useQueryClient();

  return useMutation<
    MutatedSubjectData,
    ActionError,
    { id: string; formData: UpdateSubjectInput }
  >({
    mutationFn: async ({ id, formData }) => {
      const result = await updateSubjectAction(id, formData);
      return unwrapActionResult(result, "Failed to update subject.");
    },
    onSuccess: async () => {
      toast.success("Subject updated successfully.");
      await queryClient.invalidateQueries({ queryKey: subjectKeys.all });
    },
    onError: (error) => {
      toast.error(error.message || "Failed to update subject.");
    },
  });
}

// 5. Delete Subject
export function useDeleteSubject() {
  const queryClient = useQueryClient();

  return useMutation<MutatedSubjectData, ActionError, string>({
    mutationFn: async (id) => {
      const result = await deleteSubjectAction(id);
      return unwrapActionResult(result, "Failed to delete subject.");
    },
    onSuccess: async () => {
      toast.success("Subject deleted successfully.");
      await queryClient.invalidateQueries({ queryKey: subjectKeys.all });
    },
    onError: (error) => {
      toast.error(error.message || "Failed to delete subject.");
    },
  });
}