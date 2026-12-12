"use server";

import { z } from "zod";
import { getCurrentUser } from "@/lib/authorize";
import { ROLES } from "@/lib/permissions";
import {
  handleActionError,
  type ActionResult,
} from "@/helper/errors/handle-action-error";
import { lectureProgressService } from "@/server/services/academic/lecture-progress-service";
import type { LectureProgressSnapshot } from "@/types/lecture-progress";

const saveProgressSchema = z
  .object({
    batchId: z.string().uuid("Invalid batch ID."),
    lectureId: z.string().uuid("Invalid lesson ID."),
    currentPosition: z.number().finite().nonnegative(),
    duration: z.number().finite().positive().max(24 * 60 * 60),
    isCompleted: z.boolean(),
  })
  .strict()
  .refine((input) => input.currentPosition <= input.duration, {
    message: "Playback position cannot exceed the video duration.",
    path: ["currentPosition"],
  });

export async function saveLectureProgressAction(
  input: unknown,
): Promise<ActionResult<LectureProgressSnapshot>> {
  try {
    const user = await getCurrentUser();

    if (!user) {
      return {
        success: false,
        code: "UNAUTHORIZED",
        message: "Sign in to save lesson progress.",
        error: "Sign in to save lesson progress.",
        status: 401,
      };
    }

    if (user.role !== ROLES.STUDENT) {
      return {
        success: false,
        code: "FORBIDDEN",
        message: "Only students can save lesson progress.",
        error: "Only students can save lesson progress.",
        status: 403,
      };
    }

    const progressInput = saveProgressSchema.parse(input);
    const progress = await lectureProgressService.saveProgress(
      user.id,
      progressInput,
    );

    return {
      success: true,
      data: {
        duration: progress.duration,
        lastWatchedPosition: progress.lastWatchedPosition,
        isCompleted: progress.isCompleted,
        lastUpdatedAt: progress.lastUpdatedAt.toISOString(),
      },
      status: 200,
    };
  } catch (error: unknown) {
    return handleActionError(error);
  }
}
