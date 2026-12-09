"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdminOrManager } from "@/lib/authorize";
import { liveSessionService } from "@/server/services/live-class/live-session.service";
import { updateLiveSessionSchema } from "@/validations/live-class/live-class-validation";
import {
  handleActionError,
  type ActionResult,
} from "@/helper/errors/handle-action-error";

const liveClassIdSchema = z.string().trim().uuid("Invalid live class ID.");

export async function updateLiveClassAction(
  id: string,
  input: z.input<typeof updateLiveSessionSchema>,
): Promise<
  ActionResult<Awaited<ReturnType<typeof liveSessionService.updateLiveClass>>>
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

    const validatedId = liveClassIdSchema.parse(id);
    const validatedInput = updateLiveSessionSchema.parse(input);
    const session = await liveSessionService.updateLiveClass(
      validatedId,
      validatedInput,
      {
        id: authorization.user.id,
        role: authorization.user.role,
      },
    );

    revalidatePath("/live-class");
    revalidatePath("/admin/live-classes");
    revalidatePath("/manager/live-classes");
    revalidatePath("/teacher/live-classes");
    revalidatePath("/student/live-classes");
    revalidatePath(`/live-class/${validatedId}`);

    return {
      success: true,
      data: session,
      message: "Live class updated successfully.",
      status: 200,
    };
  } catch (error: unknown) {
    return handleActionError(error);
  }
}
