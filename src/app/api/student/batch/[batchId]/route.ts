import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAdminOrManager } from "@/lib/authorize";
import { studentService } from "@/server/services/academic/student-service";
import { handleApiError } from "@/helper/errors/handle-api-error";

const uuidSchema = z.string().trim().uuid("Invalid batch ID.");

type RouteContext = {
  params: Promise<{
    batchId: string;
  }>;
};

// GET /api/students/batch/:batchId (Admin / Manager only)
export async function GET(_request: NextRequest, { params }: RouteContext) {
  try {
    const authResult = await requireAdminOrManager();

    if (!authResult.authorized) {
      return NextResponse.json(
        {
          success: false,
          error: authResult.error,
          message: authResult.message,
        },
        { status: authResult.status, headers: { "Cache-Control": "no-store" } },
      );
    }

    const batchId = uuidSchema.parse((await params).batchId);
    const totalStudents = await studentService.getStudentsByBatchId(batchId);

    return NextResponse.json(
      {
        success: true,
        data: {
          batchId,
          totalStudents,
        },
      },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error: unknown) {
    return handleApiError(error);
  }
}