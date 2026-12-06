"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  getExamCategoriesAction,
  createExamCategoryAction,
  updateExamCategoryAction,
  deactivateExamCategoryAction,
  type ExamCategoryPayload,
} from "@/actions/academic/exam-category-actions";
import type { ExamCategory } from "@/server/repositories/academic/exam-category-repository";
import { ActionError, unwrapActionResult } from "@/helper/errors/action-error";

export type { ExamCategoryPayload };

// --------------------------------------------------
// Query Keys
// --------------------------------------------------

export const examCategoryKeys = {
  all: ["examCategories"] as const,
  lists: () => [...examCategoryKeys.all, "list"] as const,
  list: (onlyActive: boolean) =>
    [...examCategoryKeys.lists(), { onlyActive }] as const,
};

// --------------------------------------------------
// GET: Exam Categories
// --------------------------------------------------

export function useGetExamCategories(onlyActive = false) {
  return useQuery<ExamCategory[], ActionError>({
    queryKey: examCategoryKeys.list(onlyActive),
    queryFn: async () => {
      const result = await getExamCategoriesAction(onlyActive);
      return unwrapActionResult(result, "Failed to fetch exam categories.");
    },
    staleTime: 60_000,
  });
}

// --------------------------------------------------
// CREATE: Exam Category
// --------------------------------------------------

export function useCreateExamCategory() {
  const queryClient = useQueryClient();

  return useMutation<ExamCategory, ActionError, ExamCategoryPayload>({
    mutationFn: async (payload) => {
      const result = await createExamCategoryAction(payload);
      return unwrapActionResult(result, "Failed to create exam category.");
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: examCategoryKeys.all,
      });
    },
  });
}

// --------------------------------------------------
// UPDATE: Exam Category
// --------------------------------------------------

export function useUpdateExamCategory() {
  const queryClient = useQueryClient();

  return useMutation<
    ExamCategory,
    ActionError,
    { id: string; data: Partial<ExamCategoryPayload> }
  >({
    mutationFn: async ({ id, data }) => {
      const result = await updateExamCategoryAction(id, data);
      return unwrapActionResult(result, "Failed to update exam category.");
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: examCategoryKeys.all,
      });
    },
  });
}

// --------------------------------------------------
// DEACTIVATE: Exam Category
// --------------------------------------------------

export function useDeactivateExamCategory() {
  const queryClient = useQueryClient();

  return useMutation<ExamCategory, ActionError, string>({
    mutationFn: async (id) => {
      const result = await deactivateExamCategoryAction(id);
      return unwrapActionResult(result, "Failed to deactivate exam category.");
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: examCategoryKeys.all,
      });
    },
  });
}