"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdminOrManager } from "@/lib/authorize";
import { liveSessionService } from "@/server/services/live-class/live-session.service";
import { createLiveSessionSchema } from "@/validations/live-class/live-class-validation";
import {
  handleActionError,
  type ActionResult,
} from "@/helper/errors/handle-action-error";

export async function scheduleLiveClassAction(
  input: z.input<typeof createLiveSessionSchema>,
): Promise<
  ActionResult<Awaited<ReturnType<typeof liveSessionService.scheduleLiveClass>>>
> {
  try {
    const authorization = await requireAdminOrManager();
    if (!authorization.authorized) {
      return {
        success: false,
        code: authorization.status === 401 ? "UNAUTHORIZED" : "FORBIDDEN",
        message: authorization.message,
        error: authorization.error,
        status: authorization.status,
      };
    }

    const validatedInput = createLiveSessionSchema.parse(input);
    const session = await liveSessionService.scheduleLiveClass(
      validatedInput,
      authorization.user.id,
      authorization.user.role,
    );

    revalidatePath("/live-class");
    revalidatePath("/admin/live-classes");
    revalidatePath("/manager/live-classes");
    revalidatePath("/teacher/live-classes");
    revalidatePath("/student/live-classes");

    return {
      success: true,
      data: session,
      message: "Live class scheduled successfully.",
      status: 201,
    };
  } catch (error: unknown) {
    return handleActionError(error);
  }
}
