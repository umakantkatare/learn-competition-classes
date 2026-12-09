"use client";

import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { getStudentJoinConfigAction } from "@/actions/live-class/get-student-join-config-actions";
import { ActionError, unwrapActionResult } from "@/helper/errors/action-error";

export type StudentJoinConfigData = NonNullable<
  Awaited<ReturnType<typeof getStudentJoinConfigAction>>["data"]
>;

export function useStudentJoinConfig() {
  return useMutation<StudentJoinConfigData, ActionError, string>({
    mutationFn: async (id) => {
      const result = await getStudentJoinConfigAction(id);
      return unwrapActionResult(
        result,
        "Failed to prepare live class join configuration.",
      );
    },
    onError: (error) => {
      toast.error(error.message || "Failed to join live class.");
    },
  });
}
