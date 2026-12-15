import { timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { revalidatePublicSeoRoutes } from "@/lib/seo-cache";
import { BatchService } from "@/server/services/academic/batch-service";
import { handleApiError } from "@/helper/errors/handle-api-error";

const batchService = new BatchService();

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function isValidCronAuth(authHeader: string | null, secret: string): boolean {
  if (!authHeader) return false;

  const expected = Buffer.from(`Bearer ${secret}`);
  const received = Buffer.from(authHeader);

  if (expected.length !== received.length) return false;

  return timingSafeEqual(expected, received);
}

// GET /api/cron/update-batch-status
export async function GET(req: NextRequest) {
  try {
    const cronSecret = process.env.CRON_SECRET;

    if (!cronSecret) {
      console.error("[CRON] CRON_SECRET is not configured.");
      return NextResponse.json(
        {
          success: false,
          code: "CRON_CONFIG_ERROR",
          message: "Cron configuration error.",
          error: "Cron configuration error.",
        },
        { status: 500, headers: { "Cache-Control": "no-store" } },
      );
    }

    const authHeader = req.headers.get("authorization");

    if (!isValidCronAuth(authHeader, cronSecret)) {
      return NextResponse.json(
        {
          success: false,
          code: "UNAUTHORIZED",
          message: "Unauthorized cron request.",
          error: "Unauthorized cron request.",
        },
        { status: 401, headers: { "Cache-Control": "no-store" } },
      );
    }

    const result = await batchService.updateBatchStatuses();

    revalidatePath("/admin/batches");
    revalidatePath("/manager/batches");
    revalidatePublicSeoRoutes();

    return NextResponse.json(
      {
        success: true,
        message: "Batch statuses updated successfully.",
        data: result,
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