"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  createBatchAction,
  getAllBatchesAction,
  getAllPublishedBatchesAction,
  getBatchesByExaminationAction,
  getBatchBySlugAction,
  updateBatchAction,
  toggleBatchPublishStatusAction,
  deleteBatchAction,
} from "@/actions/academic/batch-actions";
import { ActionError, unwrapActionResult } from "@/helper/errors/action-error";

// -----------------------------------------------------------------------------
// Inferred Types
// -----------------------------------------------------------------------------

export type CreateBatchInput = Parameters<typeof createBatchAction>[0];
export type UpdateBatchInput = Parameters<typeof updateBatchAction>[1];

export type AdminBatchesData = NonNullable<
  Awaited<ReturnType<typeof getAllBatchesAction>>["data"]
>;
export type Batch = AdminBatchesData[number];
export type PublishedBatchesData = NonNullable<
  Awaited<ReturnType<typeof getAllPublishedBatchesAction>>["data"]
>;
export type ExaminationBatchesData = NonNullable<
  Awaited<ReturnType<typeof getBatchesByExaminationAction>>["data"]
>;
export type BatchDetailData = NonNullable<
  Awaited<ReturnType<typeof getBatchBySlugAction>>["data"]
>;
export type MutatedBatchData = NonNullable<
  Awaited<ReturnType<typeof createBatchAction>>["data"]
>;

// -----------------------------------------------------------------------------
// Query Keys
// -----------------------------------------------------------------------------

export const batchKeys = {
  all: ["batches"] as const,
  lists: () => [...batchKeys.all, "list"] as const,
  adminList: () => [...batchKeys.lists(), "admin"] as const,
  publishedList: () => [...batchKeys.lists(), "published"] as const,
  byExamination: (examinationId: string) =>
    [...batchKeys.lists(), "examination", examinationId] as const,
  details: () => [...batchKeys.all, "detail"] as const,
  detailBySlug: (slug: string) =>
    [...batchKeys.details(), "slug", slug] as const,
};

// -----------------------------------------------------------------------------
// Query Hooks
// -----------------------------------------------------------------------------

// Fetch all batches (Admin / Manager)
export function useGetBatches() {
  return useQuery<AdminBatchesData, ActionError>({
    queryKey: batchKeys.adminList(),
    queryFn: async () => {
      const result = await getAllBatchesAction();
      return unwrapActionResult(result, "Failed to fetch batches.");
    },
    staleTime: 60_000,
  });
}

// Alias sharing the same cache key
export function useGetAllBatches() {
  return useGetBatches();
}

// Fetch all published batches (Public / Student)
export function useGetPublishedBatches() {
  return useQuery<PublishedBatchesData, ActionError>({
    queryKey: batchKeys.publishedList(),
    queryFn: async () => {
      const result = await getAllPublishedBatchesAction();
      return unwrapActionResult(result, "Failed to fetch published batches.");
    },
    staleTime: 60_000,
  });
}

// Fetch batches belonging to a specific examination (Admin / Manager)
export function useGetBatchesByExamination(examinationId?: string) {
  return useQuery<ExaminationBatchesData, ActionError>({
    queryKey: batchKeys.byExamination(examinationId ?? ""),
    queryFn: async () => {
      if (!examinationId) {
        throw new ActionError("Examination ID is required.", {
          code: "INVALID_INPUT",
          status: 400,
        });
      }

      const result = await getBatchesByExaminationAction(examinationId);
      return unwrapActionResult(
        result,
        "Failed to fetch examination batches.",
      );
    },
    enabled: Boolean(examinationId),
    staleTime: 60_000,
  });
}

// Fetch a batch by slug (Public: published only; Admin / Manager: any)
export function useGetBatchBySlug(slug?: string) {
  return useQuery<BatchDetailData, ActionError>({
    queryKey: batchKeys.detailBySlug(slug ?? ""),
    queryFn: async () => {
      if (!slug) {
        throw new ActionError("Batch slug is required.", {
          code: "INVALID_INPUT",
          status: 400,
        });
      }

      const result = await getBatchBySlugAction(slug);
      return unwrapActionResult(result, "Failed to fetch batch.");
    },
    enabled: Boolean(slug),
    staleTime: 60_000,
  });
}

// -----------------------------------------------------------------------------
// Mutation Hooks
// -----------------------------------------------------------------------------

// Create a new batch
export function useCreateBatch() {
  const queryClient = useQueryClient();

  return useMutation<MutatedBatchData, ActionError, CreateBatchInput>({
    mutationFn: async (formData) => {
      const result = await createBatchAction(formData);
      return unwrapActionResult(result, "Failed to create batch.");
    },
    onSuccess: async () => {
      toast.success("Batch created successfully.");
      await queryClient.invalidateQueries({ queryKey: batchKeys.all });
    },
    onError: (error) => {
      toast.error(error.message || "Failed to create batch.");
    },
  });
}

// Update an existing batch
export function useUpdateBatch() {
  const queryClient = useQueryClient();

  return useMutation<
    MutatedBatchData,
    ActionError,
    { id: string; formData: UpdateBatchInput }
  >({
    mutationFn: async ({ id, formData }) => {
      const result = await updateBatchAction(id, formData);
      return unwrapActionResult(result, "Failed to update batch.");
    },
    onSuccess: async () => {
      toast.success("Batch updated successfully.");
      await queryClient.invalidateQueries({ queryKey: batchKeys.all });
    },
    onError: (error) => {
      toast.error(error.message || "Failed to update batch.");
    },
  });
}

// Publish or unpublish a batch
export function useToggleBatchPublishStatus() {
  const queryClient = useQueryClient();

  return useMutation<
    MutatedBatchData,
    ActionError,
    { id: string; isPublished: boolean }
  >({
    mutationFn: async ({ id, isPublished }) => {
      const result = await toggleBatchPublishStatusAction(id, isPublished);
      return unwrapActionResult(result, "Failed to update batch status.");
    },
    onSuccess: async (_data, { isPublished }) => {
      toast.success(
        isPublished
          ? "Batch published successfully."
          : "Batch unpublished successfully.",
      );
      await queryClient.invalidateQueries({ queryKey: batchKeys.all });
    },
    onError: (error) => {
      toast.error(error.message || "Failed to update batch status.");
    },
  });
}

// Soft-delete (unpublish) a batch
export function useDeleteBatch() {
  const queryClient = useQueryClient();

  return useMutation<MutatedBatchData, ActionError, string>({
    mutationFn: async (id) => {
      const result = await deleteBatchAction(id);
      return unwrapActionResult(result, "Failed to unpublish batch.");
    },
    onSuccess: async () => {
      toast.success("Batch unpublished successfully.");
      await queryClient.invalidateQueries({ queryKey: batchKeys.all });
    },
    onError: (error) => {
      toast.error(error.message || "Failed to unpublish batch.");
    },
  });
}