"use server";

import { z } from "zod";
import { getCurrentUser } from "@/lib/authorize";
import { ROLES } from "@/lib/permissions";
import {
  handleActionError,
  type ActionResult,
} from "@/helper/errors/handle-action-error";
import { bunnyStreamService } from "@/server/services/video/bunny-stream-service";
import type { BunnyEmbedAuthorization } from "@/types/bunny-playback";

const lessonPlaybackSchema = z
  .object({
    batchId: z.string().uuid("Invalid batch ID."),
    lectureId: z.string().uuid("Invalid lesson ID."),
  })
  .strict();

export async function getBunnyLessonEmbedAction(
  batchId: string,
  lectureId: string,
): Promise<ActionResult<BunnyEmbedAuthorization>> {
  try {
    const user = await getCurrentUser();

    if (!user) {
      return {
        success: false,
        code: "UNAUTHORIZED",
        message: "Sign in to watch this lesson.",
        error: "Sign in to watch this lesson.",
        status: 401,
      };
    }

    if (user.role !== ROLES.STUDENT) {
      return {
        success: false,
        code: "FORBIDDEN",
        message: "Only enrolled students can watch this lesson.",
        error: "Only enrolled students can watch this lesson.",
        status: 403,
      };
    }

    const input = lessonPlaybackSchema.parse({ batchId, lectureId });
    const authorization =
      await bunnyStreamService.createLessonEmbedAuthorization(
        user.id,
        input.batchId,
        input.lectureId,
      );

    return {
      success: true,
      data: authorization,
      status: 200,
    };
  } catch (error: unknown) {
    return handleActionError(error);
  }
}
