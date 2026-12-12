"use client";

import { useMutation } from "@tanstack/react-query";
import { saveLectureProgressAction } from "@/actions/academic/lecture-progress-actions";
import { ActionError, unwrapActionResult } from "@/helper/errors/action-error";
import type {
  LectureProgressSnapshot,
  SaveLectureProgressInput,
} from "@/types/lecture-progress";

export function useSaveLectureProgress() {
  return useMutation<
    LectureProgressSnapshot,
    ActionError,
    SaveLectureProgressInput
  >({
    mutationFn: async (input) => {
      const result = await saveLectureProgressAction(input);
      return unwrapActionResult(result, "Unable to save lesson progress.");
    },
  });
}
