"use client";

import { useQuery } from "@tanstack/react-query";
import { getLiveClassScheduleOptionsAction } from "@/actions/academic/batch-lecture-actions";
import { unwrapActionResult, ActionError } from "@/helper/errors/action-error";

export type LiveClassScheduleOptions = NonNullable<
  Awaited<ReturnType<typeof getLiveClassScheduleOptionsAction>>["data"]
>;

export const liveClassScheduleOptionsKeys = {
  all: ["live-class-options", "lectures"] as const,
  byBatch: (batchId: string) =>
    [...liveClassScheduleOptionsKeys.all, batchId] as const,
};

export function useLiveClassLectures(batchId?: string) {
  const normalizedBatchId = batchId?.trim() ?? "";

  return useQuery<LiveClassScheduleOptions, ActionError>({
    queryKey: liveClassScheduleOptionsKeys.byBatch(normalizedBatchId),
    enabled: Boolean(normalizedBatchId),
    staleTime: 60_000,
    queryFn: async () => {
      if (!normalizedBatchId) {
        throw new ActionError("Batch ID is required.", {
          code: "INVALID_INPUT",
          status: 400,
        });
      }

      const result =
        await getLiveClassScheduleOptionsAction(normalizedBatchId);
      return unwrapActionResult(result, "Failed to fetch live-class options.");
    },
  });
}
