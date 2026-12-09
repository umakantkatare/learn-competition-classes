"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { startLiveClassAction } from "@/actions/live-class/start-live-class-actions";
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
