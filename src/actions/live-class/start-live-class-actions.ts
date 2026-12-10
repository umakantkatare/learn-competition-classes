"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getCurrentUser } from "@/lib/authorize";
import { liveSessionService } from "@/server/services/live-class/live-session.service";
import {
  handleActionError,
  type ActionResult,
} from "@/helper/errors/handle-action-error";

const liveClassIdSchema = z.string().trim().uuid("Invalid live class ID.");

export async function startLiveClassAction(
  id: string,
): Promise<
  ActionResult<Awaited<ReturnType<typeof liveSessionService.startLiveClass>>>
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
    const config = await liveSessionService.startLiveClass(validatedId, {
      id: user.id,
      role: user.role,
    });

    revalidatePath("/live-class");
    revalidatePath("/teacher/live-classes");
    revalidatePath(`/live-class/${validatedId}`);

    return { success: true, data: config, status: 200 };
  } catch (error: unknown) {
    return handleActionError(error);
  }
}

export async function confirmLiveClassStartedAction(
  id: string,
): Promise<ActionResult<void>> {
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
    await liveSessionService.confirmLiveClassStarted(validatedId, {
      id: user.id,
      role: user.role,
    });

    revalidatePath("/live-class");
    revalidatePath("/teacher/live-classes");
    revalidatePath(`/live-class/${validatedId}`);
    return { success: true, status: 200 };
  } catch (error: unknown) {
    return handleActionError(error);
  }
}

export async function completeLiveClassAction(
  id: string,
): Promise<ActionResult<void>> {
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
    await liveSessionService.completeLiveClass(validatedId, {
      id: user.id,
      role: user.role,
    });

    revalidatePath("/live-class");
    revalidatePath("/teacher/live-classes");
    revalidatePath(`/live-class/${validatedId}`);
    return { success: true, status: 200 };
  } catch (error: unknown) {
    return handleActionError(error);
  }
}
