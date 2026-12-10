"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  completeLiveClassAction,
  confirmLiveClassStartedAction,
  startLiveClassAction,
} from "@/actions/live-class/start-live-class-actions";
import { ActionError, unwrapActionResult } from "@/helper/errors/action-error";
import { liveClassKeys } from "@/hooks/live-class/use-live-classes";

export type TeacherStartLiveClassData = NonNullable<
  Awaited<ReturnType<typeof startLiveClassAction>>["data"]
>;

export function useStartLiveClass() {
  const queryClient = useQueryClient();

  return useMutation<TeacherStartLiveClassData, ActionError, string>({
    mutationFn: async (id) => {
      const result = await startLiveClassAction(id);
      return unwrapActionResult(
        result,
        "Failed to start live class for the teacher.",
      );
    },
    onSuccess: async (_data, id) => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: liveClassKeys.lists(),
        }),
        queryClient.invalidateQueries({
          queryKey: liveClassKeys.detail(id.trim()),
        }),
      ]);
    },
    onError: (error) => {
      toast.error(error.message || "Failed to start live class.");
    },
  });
}

function useInvalidateLiveClassQueries() {
  const queryClient = useQueryClient();

  return async (id: string) => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: liveClassKeys.lists() }),
      queryClient.invalidateQueries({
        queryKey: liveClassKeys.detail(id.trim()),
      }),
    ]);
  };
}

export function useConfirmLiveClassStarted() {
  const invalidateLiveClassQueries = useInvalidateLiveClassQueries();

  return useMutation<void, ActionError, string>({
    mutationFn: async (id) => {
      const result = await confirmLiveClassStartedAction(id);
      unwrapActionResult(result, "Could not confirm the Zoom meeting startup.");
    },
    onSuccess: (_data, id) => invalidateLiveClassQueries(id),
  });
}

export function useCompleteLiveClass() {
  const invalidateLiveClassQueries = useInvalidateLiveClassQueries();

  return useMutation<void, ActionError, string>({
    mutationFn: async (id) => {
      const result = await completeLiveClassAction(id);
      unwrapActionResult(result, "Could not update the completed live class.");
    },
    onSuccess: (_data, id) => invalidateLiveClassQueries(id),
  });
}
