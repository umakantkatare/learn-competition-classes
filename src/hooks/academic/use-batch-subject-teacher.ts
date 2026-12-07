"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  assignBatchSubjectTeacherAction,
  syncBatchSubjectTeachersAction,
  updateBatchSubjectTeacherStatusAction,
  replaceBatchSubjectTeacherAction,
  getTeachersByBatchSubjectAction,
  getTeachersByBatchAction,
  getAssignmentsByTeacherAction,
  getMyBatchAssignmentsAction,
} from "@/actions/academic/batch-subject-teacher-actions";
import { ActionError, unwrapActionResult } from "@/helper/errors/action-error";

// -----------------------------------------------------------------------------
// Inferred Types
// -----------------------------------------------------------------------------

export type AssignBatchSubjectTeacherInput = Parameters<
  typeof assignBatchSubjectTeacherAction
>[0];
export type SyncBatchSubjectTeachersInput = Parameters<
  typeof syncBatchSubjectTeachersAction
>[0];
export type UpdateBatchSubjectTeacherStatusInput = Parameters<
  typeof updateBatchSubjectTeacherStatusAction
>[0];
export type ReplaceBatchSubjectTeacherInput = Parameters<
  typeof replaceBatchSubjectTeacherAction
>[0];

export type BatchSubjectTeachersData = NonNullable<
  Awaited<ReturnType<typeof getTeachersByBatchSubjectAction>>["data"]
>;
export type BatchTeachersData = NonNullable<
  Awaited<ReturnType<typeof getTeachersByBatchAction>>["data"]
>;
export type TeacherAssignmentsData = NonNullable<
  Awaited<ReturnType<typeof getAssignmentsByTeacherAction>>["data"]
>;
export type AssignedTeacherData = NonNullable<
  Awaited<ReturnType<typeof assignBatchSubjectTeacherAction>>["data"]
>;
export type SyncedTeachersData = NonNullable<
  Awaited<ReturnType<typeof syncBatchSubjectTeachersAction>>["data"]
>;
export type UpdatedTeacherStatusData = NonNullable<
  Awaited<ReturnType<typeof updateBatchSubjectTeacherStatusAction>>["data"]
>;
export type ReplacedTeacherData = NonNullable<
  Awaited<ReturnType<typeof replaceBatchSubjectTeacherAction>>["data"]
>;

// -----------------------------------------------------------------------------
// Query Keys
// -----------------------------------------------------------------------------

export const batchSubjectTeacherKeys = {
  all: ["batchSubjectTeachers"] as const,
  byBatchSubject: (batchId: string, subjectId: string, activeOnly: boolean) =>
    [
      ...batchSubjectTeacherKeys.all,
      "batch-subject",
      batchId,
      subjectId,
      { activeOnly },
    ] as const,
  byBatch: (batchId: string, activeOnly: boolean) =>
    [...batchSubjectTeacherKeys.all, "batch", batchId, { activeOnly }] as const,
  byTeacher: (teacherId: string, activeOnly: boolean) =>
    [
      ...batchSubjectTeacherKeys.all,
      "teacher",
      teacherId,
      { activeOnly },
    ] as const,
};

// -----------------------------------------------------------------------------
// Query Hooks
// -----------------------------------------------------------------------------

// 1. Get Teachers by Batch + Subject
export function useGetTeachersByBatchSubject(
  batchId?: string,
  subjectId?: string,
  activeOnly = true,
) {
  return useQuery<BatchSubjectTeachersData, ActionError>({
    queryKey: batchSubjectTeacherKeys.byBatchSubject(
      batchId ?? "",
      subjectId ?? "",
      activeOnly,
    ),
    queryFn: async () => {
      if (!batchId || !subjectId) {
        throw new ActionError("Batch ID and Subject ID are required.", {
          code: "INVALID_INPUT",
          status: 400,
        });
      }

      const result = await getTeachersByBatchSubjectAction(
        batchId,
        subjectId,
        activeOnly,
      );
      return unwrapActionResult(
        result,
        "Failed to fetch teachers for this batch subject.",
      );
    },
    enabled: Boolean(batchId && subjectId),
    staleTime: 60_000,
  });
}

// 2. Get All Teachers Assigned to a Batch
export function useGetTeachersByBatch(batchId?: string, activeOnly = true) {
  return useQuery<BatchTeachersData, ActionError>({
    queryKey: batchSubjectTeacherKeys.byBatch(batchId ?? "", activeOnly),
    queryFn: async () => {
      if (!batchId) {
        throw new ActionError("Batch ID is required.", {
          code: "INVALID_INPUT",
          status: 400,
        });
      }

      const result = await getTeachersByBatchAction(batchId, activeOnly);
      return unwrapActionResult(
        result,
        "Failed to fetch teachers for this batch.",
      );
    },
    enabled: Boolean(batchId),
    staleTime: 60_000,
  });
}

// 3. Get All Batch/Subject Assignments for a Teacher
export function useGetAssignmentsByTeacher(
  teacherId?: string,
  activeOnly = true,
) {
  return useQuery<TeacherAssignmentsData, ActionError>({
    queryKey: batchSubjectTeacherKeys.byTeacher(teacherId ?? "", activeOnly),
    queryFn: async () => {
      if (!teacherId) {
        throw new ActionError("Teacher ID is required.", {
          code: "INVALID_INPUT",
          status: 400,
        });
      }

      const result = await getAssignmentsByTeacherAction(teacherId, activeOnly);
      return unwrapActionResult(
        result,
        "Failed to fetch assignments for this teacher.",
      );
    },
    enabled: Boolean(teacherId),
    staleTime: 60_000,
  });
}

export function useMyBatches() {
  return useQuery({
    queryKey: [...batchSubjectTeacherKeys.all, "mine"],
    queryFn: async () => {
      const result = await getMyBatchAssignmentsAction();
      const assignments = unwrapActionResult(
        result,
        "Failed to fetch your batch assignments.",
      );
      const batches = new Map<
        string,
        {
          id: string;
          title: string;
          slug: string;
          status: (typeof assignments)[number]["batchStatus"];
          thumbnail: string;
          startDate: Date;
          expiryDate: Date | null;
          validityMonths: number | null;
        }
      >();

      for (const assignment of assignments) {
        if (!batches.has(assignment.batchId)) {
          batches.set(assignment.batchId, {
            id: assignment.batchId,
            title: assignment.batchTitle,
            slug: assignment.batchSlug,
            status: assignment.batchStatus,
            thumbnail: assignment.batchThumbnail,
            startDate: assignment.batchStartDate,
            expiryDate: assignment.batchExpiryDate,
            validityMonths: assignment.batchValidityMonths,
          });
        }
      }

      return [...batches.values()];
    },
    staleTime: 60_000,
  });
}

// -----------------------------------------------------------------------------
// Mutation Hooks
// -----------------------------------------------------------------------------

// 4. Assign or Reactivate Single Teacher
export function useAssignBatchSubjectTeacher() {
  const queryClient = useQueryClient();

  return useMutation<
    AssignedTeacherData,
    ActionError,
    AssignBatchSubjectTeacherInput
  >({
    mutationFn: async (payload) => {
      const result = await assignBatchSubjectTeacherAction(payload);
      return unwrapActionResult(
        result,
        "Failed to assign teacher to batch subject.",
      );
    },
    onSuccess: async () => {
      toast.success("Teacher assigned to batch subject successfully.");
      await queryClient.invalidateQueries({
        queryKey: batchSubjectTeacherKeys.all,
      });
    },
    onError: (error) => {
      toast.error(error.message || "Failed to assign teacher.");
    },
  });
}

// 5. Atomically Sync All Teachers for a Batch + Subject
export function useSyncBatchSubjectTeachers() {
  const queryClient = useQueryClient();

  return useMutation<
    SyncedTeachersData,
    ActionError,
    SyncBatchSubjectTeachersInput
  >({
    mutationFn: async (payload) => {
      const result = await syncBatchSubjectTeachersAction(payload);
      return unwrapActionResult(
        result,
        "Failed to synchronize batch subject teachers.",
      );
    },
    onSuccess: async () => {
      toast.success("Batch subject teachers synchronized successfully.");
      await queryClient.invalidateQueries({
        queryKey: batchSubjectTeacherKeys.all,
      });
    },
    onError: (error) => {
      toast.error(error.message || "Failed to synchronize teachers.");
    },
  });
}

// 6. Unassign or Reactivate Teacher
export function useUpdateBatchSubjectTeacherStatus() {
  const queryClient = useQueryClient();

  return useMutation<
    UpdatedTeacherStatusData,
    ActionError,
    UpdateBatchSubjectTeacherStatusInput
  >({
    mutationFn: async (payload) => {
      const result = await updateBatchSubjectTeacherStatusAction(payload);
      return unwrapActionResult(result, "Failed to update teacher status.");
    },
    onSuccess: async (_data, { isActive }) => {
      toast.success(
        isActive
          ? "Teacher reactivated for batch subject."
          : "Teacher unassigned from batch subject.",
      );
      await queryClient.invalidateQueries({
        queryKey: batchSubjectTeacherKeys.all,
      });
    },
    onError: (error) => {
      toast.error(error.message || "Failed to update teacher status.");
    },
  });
}

// 7. Atomically Replace Teacher
export function useReplaceBatchSubjectTeacher() {
  const queryClient = useQueryClient();

  return useMutation<
    ReplacedTeacherData,
    ActionError,
    ReplaceBatchSubjectTeacherInput
  >({
    mutationFn: async (payload) => {
      const result = await replaceBatchSubjectTeacherAction(payload);
      return unwrapActionResult(result, "Failed to replace teacher.");
    },
    onSuccess: async () => {
      toast.success("Teacher replaced successfully.");
      await queryClient.invalidateQueries({
        queryKey: batchSubjectTeacherKeys.all,
      });
    },
    onError: (error) => {
      toast.error(error.message || "Failed to replace teacher.");
    },
  });
}