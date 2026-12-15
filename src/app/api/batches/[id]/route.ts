import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { revalidatePublicSeoRoutes } from "@/lib/seo-cache";
import { z } from "zod";
import { requireAdminOrManager } from "@/lib/authorize";
import { BatchService } from "@/server/services/academic/batch-service";
import { updateBatchSchema } from "@/validations/academic/batch-validation";
import { handleApiError } from "@/helper/errors/handle-api-error";

const batchService = new BatchService();
const uuidSchema = z.string().trim().uuid("Invalid batch ID.");

type RouteContext = {
  params: Promise<{ id: string }>;
};

function revalidateBatchPaths(id: string, slug?: string) {
  revalidatePublicSeoRoutes();
  revalidatePath("/admin/batches");
  revalidatePath(`/admin/batches/${id}`);
  revalidatePath("/manager/batches");
  revalidatePath(`/manager/batches/${id}`);

  if (slug) {
    revalidatePath(`/batches/${slug}`);
  }
}

// GET /api/batches/:id
export async function GET(_req: NextRequest, { params }: RouteContext) {
  try {
    const id = uuidSchema.parse((await params).id);
    const batch = await batchService.getBatchById(id);

    // Unpublished batch sirf admin/manager ko dikhega
    if (!batch.isPublished) {
      const access = await requireAdminOrManager();

      if (!access.authorized) {
        return NextResponse.json(
          {
            success: false,
            code: "NOT_FOUND",
            message: "Batch not found.",
            error: "Batch not found.",
          },
          { status: 404 },
        );
      }
    }

    return NextResponse.json(
      {
        success: true,
        message: "Batch fetched successfully.",
        data: batch,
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

// PATCH /api/batches/:id
export async function PATCH(req: NextRequest, { params }: RouteContext) {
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

    const id = uuidSchema.parse((await params).id);
    const body: unknown = await req.json();
    const validatedData = updateBatchSchema.parse(body);

    // Purana slug sirf tab fetch karo jab slug update ho raha ho
    let previousSlug: string | undefined;
    if (validatedData.slug !== undefined) {
      const currentBatch = await batchService.getBatchById(id);
      previousSlug = currentBatch.slug;
    }

    const updatedBatch = await batchService.updateBatch(id, validatedData);

    revalidateBatchPaths(id, updatedBatch.slug);

    if (previousSlug && previousSlug !== updatedBatch.slug) {
      revalidatePath(`/batches/${previousSlug}`);
    }

    return NextResponse.json(
      {
        success: true,
        message: "Batch updated successfully.",
        data: updatedBatch,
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

// DELETE /api/batches/:id (Soft delete: unpublish)
export async function DELETE(_req: NextRequest, { params }: RouteContext) {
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

    const id = uuidSchema.parse((await params).id);
    const updatedBatch = await batchService.unpublishBatch(id);

    revalidateBatchPaths(id, updatedBatch.slug);

    return NextResponse.json(
      {
        success: true,
        message: "Batch unpublished successfully.",
        data: updatedBatch,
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