"use client";

import { useQuery } from "@tanstack/react-query";
import { getLiveClassesAction } from "@/actions/live-class/get-live-classes-actions";
import { ActionError, unwrapActionResult } from "@/helper/errors/action-error";

export type LiveClassesData = NonNullable<
  Awaited<ReturnType<typeof getLiveClassesAction>>["data"]
>;

export const liveClassKeys = {
  all: ["live-classes"] as const,
  lists: () => [...liveClassKeys.all, "list"] as const,
  details: () => [...liveClassKeys.all, "detail"] as const,
  detail: (id: string) => [...liveClassKeys.details(), id] as const,
};

export function useLiveClasses() {
  return useQuery<LiveClassesData, ActionError>({
    queryKey: liveClassKeys.lists(),
    queryFn: async () => {
      const result = await getLiveClassesAction();
      return unwrapActionResult(result, "Failed to fetch live classes.");
    },
    staleTime: 0,
    refetchOnMount: "always",
    refetchOnWindowFocus: true,
  });
}
