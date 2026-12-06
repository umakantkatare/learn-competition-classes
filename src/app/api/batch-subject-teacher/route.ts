import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdminOrManager } from "@/lib/authorize";
import { BatchSubjectTeachersService } from "@/server/services/academic/batch-subject-teacher-service";
import {
  assignBatchSubjectTeacherSchema,
  syncBatchSubjectTeachersSchema,
  updateBatchSubjectTeacherStatusSchema,
} from "@/validations/academic/batch-subject-teachers-validation";
import { handleApiError } from "@/helper/errors/handle-api-error";

const batchSubjectTeacherService = new BatchSubjectTeachersService();
const uuidSchema = z.string().trim().uuid("Invalid ID format.");

function revalidateBatchPaths(batchId: string) {
  revalidatePath("/admin/batches");
  revalidatePath(`/admin/batches/${batchId}`);
  revalidatePath("/manager/batches");
  revalidatePath(`/manager/batches/${batchId}`);
}

// GET /api/batch-subject-teachers?batchId=...&subjectId=... | ?teacherId=...&activeOnly=true
export async function GET(req: NextRequest) {
  try {
    const searchParams = req.nextUrl.searchParams;
    const batchIdParam = searchParams.get("batchId")?.trim();
    const subjectIdParam = searchParams.get("subjectId")?.trim();
    const teacherIdParam = searchParams.get("teacherId")?.trim();
    const activeOnly = searchParams.get("activeOnly") !== "false";

    if (!activeOnly) {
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
    }

    if (batchIdParam && subjectIdParam) {
      const batchId = uuidSchema.parse(batchIdParam);
      const subjectId = uuidSchema.parse(subjectIdParam);

      const data = await batchSubjectTeacherService.getTeachersByBatchSubject(
        batchId,
        subjectId,
        activeOnly,
      );

      return NextResponse.json(
        { success: true, data },
        { status: 200, headers: { "Cache-Control": "no-store" } },
      );
    }

    if (batchIdParam) {
      const batchId = uuidSchema.parse(batchIdParam);
      const data = await batchSubjectTeacherService.getTeachersByBatch(
        batchId,
        activeOnly,
      );

      return NextResponse.json(
        { success: true, data },
        { status: 200, headers: { "Cache-Control": "no-store" } },
      );
    }

    if (teacherIdParam) {
      const teacherId = uuidSchema.parse(teacherIdParam);
      const data = await batchSubjectTeacherService.getAssignmentsByTeacher(
        teacherId,
        activeOnly,
      );

      return NextResponse.json(
        { success: true, data },
        { status: 200, headers: { "Cache-Control": "no-store" } },
      );
    }

    return NextResponse.json(
      {
        success: false,
        code: "MISSING_QUERY_PARAM",
        message: "Provide either batchId or teacherId query parameter.",
        error: "Provide either batchId or teacherId query parameter.",
      },
      { status: 400 },
    );
  } catch (error: unknown) {
    return handleApiError(error);
  }
}

// POST /api/batch-subject-teachers (Assign or reactivate single teacher)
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
    const validatedData = assignBatchSubjectTeacherSchema.parse(body);

    const assignment =
      await batchSubjectTeacherService.assignTeacher(validatedData);

    revalidateBatchPaths(validatedData.batchId);

    return NextResponse.json(
      {
        success: true,
        message: "Teacher assigned to batch subject successfully.",
        data: assignment,
      },
      { status: 201, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error: unknown) {
    return handleApiError(error);
  }
}

// PUT /api/batch-subject-teachers (Atomically sync all teachers for a batch + subject)
export async function PUT(req: NextRequest) {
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
    const validatedData = syncBatchSubjectTeachersSchema.parse(body);

    const syncedTeachers =
      await batchSubjectTeacherService.syncTeachers(validatedData);

    revalidateBatchPaths(validatedData.batchId);

    return NextResponse.json(
      {
        success: true,
        message: "Batch subject teachers synchronized successfully.",
        data: syncedTeachers,
      },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error: unknown) {
    return handleApiError(error);
  }
}

// PATCH /api/batch-subject-teachers (Unassign or reactivate a teacher)
export async function PATCH(req: NextRequest) {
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
    const validatedData = updateBatchSubjectTeacherStatusSchema.parse(body);

    const updated =
      await batchSubjectTeacherService.updateTeacherStatus(validatedData);

    revalidateBatchPaths(validatedData.batchId);

    return NextResponse.json(
      {
        success: true,
        message: validatedData.isActive
          ? "Teacher reactivated for batch subject."
          : "Teacher unassigned from batch subject.",
        data: updated,
      },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error: unknown) {
    return handleApiError(error);
  }
}