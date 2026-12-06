import { NextResponse } from "next/server";
import { requireAdminOrManager } from "@/lib/authorize";
import { studentService } from "@/server/services/academic/student-service";
import { handleApiError } from "@/helper/errors/handle-api-error";

// GET /api/students/stats (Admin / Manager only)
export async function GET() {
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

    const [totalStudents, batches] = await Promise.all([
      studentService.getTotalStudents(),
      studentService.getStudentsPerBatch(),
    ]);

    return NextResponse.json(
      {
        success: true,
        data: {
          totalStudents,
          batches,
        },
      },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error: unknown) {
    return handleApiError(error);
  }
}