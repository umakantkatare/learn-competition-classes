"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { cancelLiveClassAction } from "@/actions/live-class/cancel-live-class-actions";
import { ActionError, unwrapActionResult } from "@/helper/errors/action-error";
import { liveClassKeys } from "@/hooks/live-class/use-live-classes";

export type CancelledLiveClassData = NonNullable<
  Awaited<ReturnType<typeof cancelLiveClassAction>>["data"]
>;

export function useCancelLiveClass() {
  const queryClient = useQueryClient();

  return useMutation<CancelledLiveClassData, ActionError, string>({
    mutationFn: async (id) => {
      const result = await cancelLiveClassAction(id);
      return unwrapActionResult(result, "Failed to cancel live class.");
    },
    onSuccess: async (_data, id) => {
      toast.success("Live class cancelled successfully.");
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
      toast.error(error.message || "Failed to cancel live class.");
    },
  });
}
