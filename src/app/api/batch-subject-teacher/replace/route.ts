import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { requireAdminOrManager } from "@/lib/authorize";
import { BatchSubjectTeachersService } from "@/server/services/academic/batch-subject-teacher-service";
import { replaceBatchSubjectTeacherSchema } from "@/validations/academic/batch-subject-teachers-validation";
import { handleApiError } from "@/helper/errors/handle-api-error";

const batchSubjectTeachersService = new BatchSubjectTeachersService();

// POST /api/batch-subject-teachers/replace
export async function POST(req: NextRequest) {
  try {
    const access = await requireAdminOrManager();

    if (!access.authorized) {
      return NextResponse.json(
        {
          success: false,
          error: access.error,
          message: access.message,
        },
        { status: access.status },
      );
    }

    const body: unknown = await req.json();
    const validatedData = replaceBatchSubjectTeacherSchema.parse(body);

    const result =
      await batchSubjectTeachersService.replaceTeacher(validatedData);

    revalidatePath("/admin/batches");
    revalidatePath(`/admin/batches/${validatedData.batchId}`);
    revalidatePath("/manager/batches");
    revalidatePath(`/manager/batches/${validatedData.batchId}`);

    return NextResponse.json(
      {
        success: true,
        message: "Teacher replaced successfully.",
        data: result,
      },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error: unknown) {
    return handleApiError(error);
  }
}