"use client";

import { useMutation } from "@tanstack/react-query";
import { getBunnyLessonEmbedAction } from "@/actions/academic/bunny-playback-actions";
import { ActionError, unwrapActionResult } from "@/helper/errors/action-error";
import type { BunnyEmbedAuthorization } from "@/types/bunny-playback";

interface LessonPlaybackRequest {
  batchId: string;
  lectureId: string;
}

export function useBunnyLessonEmbed() {
  return useMutation<
    BunnyEmbedAuthorization,
    ActionError,
    LessonPlaybackRequest
  >({
    mutationFn: async ({ batchId, lectureId }) => {
      const result = await getBunnyLessonEmbedAction(batchId, lectureId);
      return unwrapActionResult(
        result,
        "Unable to authorize this lesson's video.",
      );
    },
  });
}
