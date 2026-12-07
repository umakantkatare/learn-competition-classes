"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  createExaminationAction,
  updateExaminationAction,
  getExaminationsByCategoryAction,
  getExaminationBySlugAction,
  deactivateExaminationAction,
  getAllExaminationsAction,
} from "@/actions/academic/examination-actions";
import { ActionError, unwrapActionResult } from "@/helper/errors/action-error";

// --------------------------------------------------
// Inferred Types
// --------------------------------------------------

export type CreateExaminationInput = Parameters<
  typeof createExaminationAction
>[0];

export type UpdateExaminationInput = Parameters<
  typeof updateExaminationAction
>[1];

type AllExaminationsData = NonNullable<
  Awaited<ReturnType<typeof getAllExaminationsAction>>["data"]
>;
export type Examination = AllExaminationsData[number];
type CategoryExaminationsData = NonNullable<
  Awaited<ReturnType<typeof getExaminationsByCategoryAction>>["data"]
>;
type ExaminationDetailData = NonNullable<
  Awaited<ReturnType<typeof getExaminationBySlugAction>>["data"]
>;
type MutatedExaminationData = NonNullable<
  Awaited<ReturnType<typeof createExaminationAction>>["data"]
>;

// --------------------------------------------------
// Query Keys
// --------------------------------------------------

export const examinationKeys = {
  all: ["examinations"] as const,
  lists: () => [...examinationKeys.all, "list"] as const,
  list: (onlyActive: boolean) =>
    [...examinationKeys.lists(), { onlyActive }] as const,
  byCategory: (categoryId: string, onlyActive: boolean) =>
    [...examinationKeys.all, "category", categoryId, { onlyActive }] as const,
  bySlug: (slug: string) => [...examinationKeys.all, "slug", slug] as const,
};

// --------------------------------------------------
// 1. Get All Examinations
// --------------------------------------------------

export function useGetAllExaminations(onlyActive = false) {
  return useQuery<AllExaminationsData, ActionError>({
    queryKey: examinationKeys.list(onlyActive),
    queryFn: async () => {
      const result = await getAllExaminationsAction(onlyActive);
      return unwrapActionResult(result, "Failed to fetch examinations.");
    },
    staleTime: 60_000,
  });
}

// --------------------------------------------------
// 2. Get Examinations by Category
// --------------------------------------------------

export function useGetExaminationsByCategory(
  categoryId: string,
  onlyActive = true,
) {
  return useQuery<CategoryExaminationsData, ActionError>({
    queryKey: examinationKeys.byCategory(categoryId, onlyActive),
    queryFn: async () => {
      const result = await getExaminationsByCategoryAction(
        categoryId,
        onlyActive,
      );
      return unwrapActionResult(
        result,
        "Failed to fetch examinations for this category.",
      );
    },
    enabled: Boolean(categoryId),
    staleTime: 60_000,
  });
}

// --------------------------------------------------
// 3. Get Examination by Slug
// --------------------------------------------------

export function useGetExaminationBySlug(slug: string) {
  return useQuery<ExaminationDetailData, ActionError>({
    queryKey: examinationKeys.bySlug(slug),
    queryFn: async () => {
      const result = await getExaminationBySlugAction(slug);
      return unwrapActionResult(result, "Failed to fetch examination.");
    },
    enabled: Boolean(slug),
    staleTime: 60_000,
  });
}

// --------------------------------------------------
// 4. Create Examination
// --------------------------------------------------

export function useCreateExamination() {
  const queryClient = useQueryClient();

  return useMutation<MutatedExaminationData, ActionError, CreateExaminationInput>(
    {
      mutationFn: async (payload) => {
        const result = await createExaminationAction(payload);
        return unwrapActionResult(result, "Failed to create examination.");
      },
      onSuccess: async () => {
        await queryClient.invalidateQueries({
          queryKey: examinationKeys.all,
        });
      },
    },
  );
}

// --------------------------------------------------
// 5. Update Examination
// --------------------------------------------------

export function useUpdateExamination() {
  const queryClient = useQueryClient();

  return useMutation<
    MutatedExaminationData,
    ActionError,
    { id: string; payload: UpdateExaminationInput }
  >({
    mutationFn: async ({ id, payload }) => {
      const result = await updateExaminationAction(id, payload);
      return unwrapActionResult(result, "Failed to update examination.");
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: examinationKeys.all,
      });
    },
  });
}

// --------------------------------------------------
// 6. Deactivate Examination
// --------------------------------------------------

export function useDeactivateExamination() {
  const queryClient = useQueryClient();

  return useMutation<MutatedExaminationData, ActionError, string>({
    mutationFn: async (id) => {
      const result = await deactivateExaminationAction(id);
      return unwrapActionResult(result, "Failed to deactivate examination.");
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: examinationKeys.all,
      });
    },
  });
}