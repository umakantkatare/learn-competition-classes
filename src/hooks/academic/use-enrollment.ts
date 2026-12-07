"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  checkValidAccessAction,
  enrollInFreeBatchAction,
  getUserEnrollmentsAction,
  getMyBatchesAction,
  createEnrollmentAction,
  updateEnrollmentAction,
  revokeEnrollmentAction,
  extendValidityAction,
} from "@/actions/academic/enrollment-actions";
import { ActionError, unwrapActionResult } from "@/helper/errors/action-error";

// -----------------------------------------------------------------------------
// Inferred Types
// -----------------------------------------------------------------------------

export type CreateEnrollmentInput = Parameters<
  typeof createEnrollmentAction
>[0];
export type UpdateEnrollmentInput = Parameters<
  typeof updateEnrollmentAction
>[1];

export type UserEnrollmentsData = NonNullable<
  Awaited<ReturnType<typeof getUserEnrollmentsAction>>["data"]
>;
export type MyBatchesData = NonNullable<
  Awaited<ReturnType<typeof getMyBatchesAction>>["data"]
>;
export type CreatedEnrollmentData = NonNullable<
  Awaited<ReturnType<typeof createEnrollmentAction>>["data"]
>;
export type UpdatedEnrollmentData = NonNullable<
  Awaited<ReturnType<typeof updateEnrollmentAction>>["data"]
>;
export type RevokedEnrollmentData = NonNullable<
  Awaited<ReturnType<typeof revokeEnrollmentAction>>["data"]
>;
export type ExtendedEnrollmentData = NonNullable<
  Awaited<ReturnType<typeof extendValidityAction>>["data"]
>;

// -----------------------------------------------------------------------------
// Query Keys
// -----------------------------------------------------------------------------

export const enrollmentKeys = {
  all: ["enrollments"] as const,
  lists: () => [...enrollmentKeys.all, "list"] as const,
  userEnrollments: () => [...enrollmentKeys.lists(), "me"] as const,
  myBatches: () => [...enrollmentKeys.lists(), "my-batches"] as const,
  details: () => [...enrollmentKeys.all, "detail"] as const,
  access: (batchId: string) =>
    [...enrollmentKeys.details(), "access", batchId] as const,
};

// -----------------------------------------------------------------------------
// Query Hooks
// -----------------------------------------------------------------------------

// 1. Check Current User Batch Access
export function useCheckValidAccess(batchId?: string) {
  const normalizedBatchId = batchId?.trim() ?? "";

  return useQuery<boolean, ActionError>({
    queryKey: enrollmentKeys.access(normalizedBatchId),
    queryFn: async () => {
      if (!normalizedBatchId) {
        throw new ActionError("Batch ID is required.", {
          code: "INVALID_INPUT",
          status: 400,
        });
      }

      const result = await checkValidAccessAction(normalizedBatchId);
      const data = unwrapActionResult(result, "Failed to verify batch access.");
      return data.hasAccess;
    },
    enabled: Boolean(normalizedBatchId),
    staleTime: 1000 * 60 * 2,
    refetchOnWindowFocus: true,
  });
}

export function useEnrollInFreeBatch() {
  const queryClient = useQueryClient();

  return useMutation<CreatedEnrollmentData, ActionError, string>({
    mutationFn: async (batchId) => {
      const result = await enrollInFreeBatchAction(batchId);
      return unwrapActionResult(result, "Failed to enroll in batch.");
    },
    onSuccess: async () => {
      toast.success("You have enrolled successfully.");
      await queryClient.invalidateQueries({
        queryKey: enrollmentKeys.all,
      });
    },
  });
}

// 2. Get Current User Enrollment History
export function useGetUserEnrollments() {
  return useQuery<UserEnrollmentsData, ActionError>({
    queryKey: enrollmentKeys.userEnrollments(),
    queryFn: async () => {
      const result = await getUserEnrollmentsAction();
      return unwrapActionResult(result, "Failed to fetch enrollments.");
    },
    staleTime: 1000 * 60 * 2,
  });
}

// 3. Get Current User My Batches
export function useGetMyBatches() {
  return useQuery<MyBatchesData, ActionError>({
    queryKey: enrollmentKeys.myBatches(),
    queryFn: async () => {
      const result = await getMyBatchesAction();
      return unwrapActionResult(result, "Failed to fetch your batches.");
    },
    staleTime: 1000 * 60 * 2,
  });
}

// -----------------------------------------------------------------------------
// Mutation Hooks (Admin)
// -----------------------------------------------------------------------------

// 4. Create Enrollment
export function useCreateEnrollment() {
  const queryClient = useQueryClient();

  return useMutation<CreatedEnrollmentData, ActionError, CreateEnrollmentInput>(
    {
      mutationFn: async (input) => {
        const result = await createEnrollmentAction(input);
        return unwrapActionResult(result, "Failed to enroll student.");
      },
      onSuccess: async () => {
        toast.success("Student enrolled successfully.");
        await queryClient.invalidateQueries({
          queryKey: enrollmentKeys.all,
        });
      },
      onError: (error) => {
        toast.error(error.message || "Failed to enroll student.");
      },
    },
  );
}

// 5. Update Enrollment Expiry
export function useUpdateEnrollment() {
  const queryClient = useQueryClient();

  return useMutation<
    UpdatedEnrollmentData,
    ActionError,
    { id: string; data: UpdateEnrollmentInput }
  >({
    mutationFn: async ({ id, data }) => {
      const result = await updateEnrollmentAction(id, data);
      return unwrapActionResult(result, "Failed to update enrollment.");
    },
    onSuccess: async () => {
      toast.success("Enrollment updated successfully.");
      await queryClient.invalidateQueries({
        queryKey: enrollmentKeys.all,
      });
    },
    onError: (error) => {
      toast.error(error.message || "Failed to update enrollment.");
    },
  });
}

// 6. Revoke Enrollment
export function useRevokeEnrollment() {
  const queryClient = useQueryClient();

  return useMutation<RevokedEnrollmentData, ActionError, string>({
    mutationFn: async (enrollmentId) => {
      const result = await revokeEnrollmentAction(enrollmentId);
      return unwrapActionResult(result, "Failed to revoke enrollment.");
    },
    onSuccess: async () => {
      toast.success("Enrollment access has been revoked.");
      await queryClient.invalidateQueries({
        queryKey: enrollmentKeys.all,
      });
    },
    onError: (error) => {
      toast.error(error.message || "Failed to revoke enrollment.");
    },
  });
}

// 7. Extend Enrollment Validity
export function useExtendEnrollmentValidity() {
  const queryClient = useQueryClient();

  return useMutation<
    ExtendedEnrollmentData,
    ActionError,
    { enrollmentId: string; extraMonths: number }
  >({
    mutationFn: async ({ enrollmentId, extraMonths }) => {
      const result = await extendValidityAction(enrollmentId, extraMonths);
      return unwrapActionResult(
        result,
        "Failed to extend enrollment validity.",
      );
    },
    onSuccess: async (_data, { extraMonths }) => {
      toast.success(`Validity extended by ${extraMonths} month(s).`);
      await queryClient.invalidateQueries({
        queryKey: enrollmentKeys.all,
      });
    },
    onError: (error) => {
      toast.error(error.message || "Failed to extend enrollment validity.");
    },
  });
}