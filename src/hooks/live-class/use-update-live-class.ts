"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { updateLiveClassAction } from "@/actions/live-class/update-live-class-actions";
import { ActionError, unwrapActionResult } from "@/helper/errors/action-error";
import { liveClassKeys } from "@/hooks/live-class/use-live-classes";

export type UpdateLiveClassInput = Parameters<
  typeof updateLiveClassAction
>[1];
export type UpdatedLiveClassData = NonNullable<
  Awaited<ReturnType<typeof updateLiveClassAction>>["data"]
>;

export function useUpdateLiveClass() {
  const queryClient = useQueryClient();

  return useMutation<
    UpdatedLiveClassData,
    ActionError,
    { id: string; payload: UpdateLiveClassInput }
  >({
    mutationFn: async ({ id, payload }) => {
      const result = await updateLiveClassAction(id, payload);
      return unwrapActionResult(result, "Failed to update live class.");
    },
    onSuccess: async (_data, { id }) => {
      toast.success("Live class updated successfully.");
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
      toast.error(error.message || "Failed to update live class.");
    },
  });
}
