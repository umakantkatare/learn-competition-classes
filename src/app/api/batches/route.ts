import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { revalidatePublicSeoRoutes } from "@/lib/seo-cache";
import { z } from "zod";
import { requireAdminOrManager } from "@/lib/authorize";
import { BatchService } from "@/server/services/academic/batch-service";
import { createBatchSchema } from "@/validations/academic/batch-validation";
import { handleApiError } from "@/helper/errors/handle-api-error";

const batchService = new BatchService();
const uuidSchema = z.string().trim().uuid("Invalid examination ID.");

// GET /api/batches?examinationId=<uuid>&publishedOnly=true
export async function GET(req: NextRequest) {
  try {
    const examinationIdParam = req.nextUrl.searchParams
      .get("examinationId")
      ?.trim();
    const publishedOnly =
      req.nextUrl.searchParams.get("publishedOnly") !== "false";

    if (!publishedOnly) {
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

    let batches;

    if (examinationIdParam) {
      const examinationId = uuidSchema.parse(examinationIdParam);
      const examinationBatches =
        await batchService.getBatchesByExamination(examinationId);

      batches = publishedOnly
        ? examinationBatches.filter((b) => b.isPublished)
        : examinationBatches;
    } else {
      batches = publishedOnly
        ? await batchService.getAllPublishedBatches()
        : await batchService.getAllBatches();
    }

    return NextResponse.json(
      {
        success: true,
        message: "Batches fetched successfully.",
        data: batches,
      },
      {
        status: 200,
        headers: { "Cache-Control": "no-store" },
      },
    );
  } catch (error: unknown) {
    return handleApiError(error);
  }
}

// POST /api/batches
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
    const validatedData = createBatchSchema.parse(body);

    const newBatch = await batchService.createBatch(
      validatedData,
      access.user.id,
    );

    revalidatePath("/admin/batches");
    revalidatePath("/manager/batches");
    revalidatePublicSeoRoutes();

    return NextResponse.json(
      {
        success: true,
        message: "Batch created successfully.",
        data: newBatch,
      },
      {
        status: 201,
        headers: { "Cache-Control": "no-store" },
      },
    );
  } catch (error: unknown) {
    return handleApiError(error);
  }
}