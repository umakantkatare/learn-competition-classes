"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { createScheduledLectureAction } from "@/actions/academic/lecture-actions";
import { ActionError, unwrapActionResult } from "@/helper/errors/action-error";
import { liveClassScheduleOptionsKeys } from "@/hooks/live-class/use-live-class-options";

export type CreateScheduledLectureInput = Parameters<
  typeof createScheduledLectureAction
>[0];
export type CreatedScheduledLecture = NonNullable<
  Awaited<ReturnType<typeof createScheduledLectureAction>>["data"]
>;

export function useCreateScheduledLecture() {
  const queryClient = useQueryClient();

  return useMutation<
    CreatedScheduledLecture,
    ActionError,
    CreateScheduledLectureInput
  >({
    mutationFn: async (input) => {
      const result = await createScheduledLectureAction(input);
      return unwrapActionResult(result, "Failed to create lecture.");
    },
    onSuccess: async (_result, { batchId }) => {
      toast.success("Lecture created successfully.");
      await queryClient.invalidateQueries({
        queryKey: liveClassScheduleOptionsKeys.byBatch(batchId),
      });
    },
    onError: (error) => {
      toast.error(error.message || "Failed to create lecture.");
    },
  });
}
