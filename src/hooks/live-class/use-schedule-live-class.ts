"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { scheduleLiveClassAction } from "@/actions/live-class/schedule-live-class-actions";
import { ActionError, unwrapActionResult } from "@/helper/errors/action-error";
import { liveClassKeys } from "@/hooks/live-class/use-live-classes";

export type ScheduleLiveClassInput = Parameters<
  typeof scheduleLiveClassAction
>[0];
export type ScheduledLiveClassData = NonNullable<
  Awaited<ReturnType<typeof scheduleLiveClassAction>>["data"]
>;

export function useScheduleLiveClass() {
  const queryClient = useQueryClient();

  return useMutation<
    ScheduledLiveClassData,
    ActionError,
    ScheduleLiveClassInput
  >({
    mutationFn: async (payload) => {
      const result = await scheduleLiveClassAction(payload);
      return unwrapActionResult(result, "Failed to schedule live class.");
    },
    onSuccess: async () => {
      toast.success("Live class scheduled successfully.");
      await queryClient.invalidateQueries({
        queryKey: liveClassKeys.all,
      });
    },
    onError: (error) => {
      toast.error(error.message || "Failed to schedule live class.");
    },
  });
}
