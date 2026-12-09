"use server";

import { z } from "zod";
import { getCurrentUser } from "@/lib/authorize";
import { liveSessionService } from "@/server/services/live-class/live-session.service";
import {
  handleActionError,
  type ActionResult,
} from "@/helper/errors/handle-action-error";

const liveClassIdSchema = z.string().trim().uuid("Invalid live class ID.");

export async function getStudentJoinConfigAction(
  id: string,
): Promise<
  ActionResult<
    Awaited<ReturnType<typeof liveSessionService.getStudentJoinConfig>>
  >
> {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return {
        success: false,
        code: "UNAUTHORIZED",
        message: "Authentication is required. Please log in.",
        error: "Authentication is required. Please log in.",
        status: 401,
      };
    }

    const validatedId = liveClassIdSchema.parse(id);
    const config = await liveSessionService.getStudentJoinConfig(validatedId, {
      id: user.id,
      role: user.role,
    });

    return { success: true, data: config, status: 200 };
  } catch (error: unknown) {
    return handleActionError(error);
  }
}
