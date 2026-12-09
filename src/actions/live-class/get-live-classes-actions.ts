"use server";

import { getCurrentUser } from "@/lib/authorize";
import { liveSessionService } from "@/server/services/live-class/live-session.service";
import {
  handleActionError,
  type ActionResult,
} from "@/helper/errors/handle-action-error";

export async function getLiveClassesAction(): Promise<
  ActionResult<Awaited<ReturnType<typeof liveSessionService.listLiveClasses>>>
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

    const sessions = await liveSessionService.listLiveClasses({
      id: user.id,
      role: user.role,
    });

    return { success: true, data: sessions, status: 200 };
  } catch (error: unknown) {
    return handleActionError(error);
  }
}
