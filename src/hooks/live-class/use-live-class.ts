"use client";

import { useQuery } from "@tanstack/react-query";
import { getLiveClassAction } from "@/actions/live-class/get-live-class-actions";
import { ActionError, unwrapActionResult } from "@/helper/errors/action-error";
import { liveClassKeys } from "@/hooks/live-class/use-live-classes";

export type LiveClassData = NonNullable<
  Awaited<ReturnType<typeof getLiveClassAction>>["data"]
>;

export function useLiveClass(id?: string) {
  const normalizedId = id?.trim() ?? "";

  return useQuery<LiveClassData, ActionError>({
    queryKey: liveClassKeys.detail(normalizedId),
    queryFn: async () => {
      if (!normalizedId) {
        throw new ActionError("Live class ID is required.", {
          code: "INVALID_INPUT",
          status: 400,
        });
      }

      const result = await getLiveClassAction(normalizedId);
      return unwrapActionResult(result, "Failed to fetch live class.");
    },
    enabled: Boolean(normalizedId),
    staleTime: 60_000,
  });
}
