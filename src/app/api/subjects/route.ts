import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { SubjectService } from "@/server/services/academic/subject-service";
import { createSubjectSchema } from "@/validations/academic/academic-validations";
import { requireAdminOrManager } from "@/lib/authorize";
import { handleApiError } from "@/helper/errors/handle-api-error";

const subjectService = new SubjectService();
const uuidSchema = z.string().trim().uuid("Invalid batch ID.");

// GET /api/subjects?batchId=<uuid>
export async function GET(req: NextRequest) {
  try {
    const batchIdParam = req.nextUrl.searchParams.get("batchId")?.trim();

    const subjects = batchIdParam
      ? await subjectService.getSubjectsByBatchId(uuidSchema.parse(batchIdParam))
      : await subjectService.getAllSubjects();

    return NextResponse.json(
      { success: true, data: subjects },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error: unknown) {
    return handleApiError(error);
  }
}

// POST /api/subjects
export async function POST(req: NextRequest) {
  try {
    const access = await requireAdminOrManager();

    if (!access.authorized) {
      const message =
        access.status === 401
          ? "Authentication required."
          : "You do not have permission to create subjects.";

      return NextResponse.json(
        { success: false, message, error: message },
        { status: access.status },
      );
    }

    const body: unknown = await req.json();
    const validatedData = createSubjectSchema.parse(body);

    const newSubject = await subjectService.createSubject(validatedData);

    return NextResponse.json(
      {
        success: true,
        message: "Subject created successfully.",
        data: newSubject,
      },
      { status: 201, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error: unknown) {
    return handleApiError(error);
  }
}