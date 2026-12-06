"use client";

import { useQuery } from "@tanstack/react-query";
import {
  getTotalStudentsAction,
  getStudentsPerBatchAction,
  getStudentsByBatchIdAction,
} from "@/actions/academic/student-actions";
import { ActionError, unwrapActionResult } from "@/helper/errors/action-error";

// -----------------------------------------------------------------------------
// Inferred Types
// -----------------------------------------------------------------------------

export type TotalStudentsData = NonNullable<
  Awaited<ReturnType<typeof getTotalStudentsAction>>["data"]
>;
export type StudentsPerBatchData = NonNullable<
  Awaited<ReturnType<typeof getStudentsPerBatchAction>>["data"]
>;
export type StudentsByBatchIdData = NonNullable<
  Awaited<ReturnType<typeof getStudentsByBatchIdAction>>["data"]
>;

// -----------------------------------------------------------------------------
// Query Keys
// -----------------------------------------------------------------------------

export const studentKeys = {
  all: ["students"] as const,
  total: () => [...studentKeys.all, "total"] as const,
  perBatch: () => [...studentKeys.all, "per-batch"] as const,
  byBatchId: (batchId: string) =>
    [...studentKeys.all, "batch", batchId] as const,
};

// -----------------------------------------------------------------------------
// Query Hooks
// -----------------------------------------------------------------------------

// 1. Get Total Unique Students (Admin / Manager)
export function useTotalStudents() {
  return useQuery<TotalStudentsData, ActionError>({
    queryKey: studentKeys.total(),
    queryFn: async () => {
      const result = await getTotalStudentsAction();
      return unwrapActionResult(result, "Failed to fetch total students.");
    },
    staleTime: 5 * 60 * 1000,
  });
}

// 2. Get Students Count Per Batch (Admin / Manager)
export function useStudentsPerBatch() {
  return useQuery<StudentsPerBatchData, ActionError>({
    queryKey: studentKeys.perBatch(),
    queryFn: async () => {
      const result = await getStudentsPerBatchAction();
      return unwrapActionResult(result, "Failed to fetch students per batch.");
    },
    staleTime: 5 * 60 * 1000,
  });
}

// 3. Get Students Count for a Specific Batch (Admin / Manager)
export function useStudentsByBatchId(batchId?: string) {
  const normalizedBatchId = batchId?.trim() ?? "";

  return useQuery<StudentsByBatchIdData, ActionError>({
    queryKey: studentKeys.byBatchId(normalizedBatchId),
    queryFn: async () => {
      if (!normalizedBatchId) {
        throw new ActionError("Batch ID is required.", {
          code: "INVALID_INPUT",
          status: 400,
        });
      }

      const result = await getStudentsByBatchIdAction(normalizedBatchId);
      return unwrapActionResult(result, "Failed to fetch batch students.");
    },
    enabled: Boolean(normalizedBatchId),
    staleTime: 5 * 60 * 1000,
  });
}
