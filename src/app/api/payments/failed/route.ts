import { NextRequest, NextResponse } from "next/server";
import { headers } from "next/headers";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { PaymentService } from "@/server/services/academic/payment-service";
import { handleApiError } from "@/helper/errors/handle-api-error";

const paymentService = new PaymentService();

const failedPaymentSchema = z
  .object({
    orderId: z.string().trim().uuid("Invalid order ID."),
    errorReason: z.string().trim().max(500).optional(),
  })
  .strict();

// POST /api/payments/failed
export async function POST(req: NextRequest) {
  try {
    const session = await auth.api.getSession({
      headers: await headers(),
    });

    if (!session?.user?.id) {
      return NextResponse.json(
        {
          success: false,
          code: "UNAUTHORIZED",
          message: "Authentication required.",
          error: "Authentication required.",
        },
        { status: 401, headers: { "Cache-Control": "no-store" } },
      );
    }

    const body: unknown = await req.json();
    const { orderId, errorReason } = failedPaymentSchema.parse(body);

    const result = await paymentService.handleFailedPayment(
      orderId,
      session.user.id,
      errorReason,
    );

    return NextResponse.json(
      {
        success: true,
        message: result.message,
        data: result.payment,
      },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error: unknown) {
    return handleApiError(error);
  }
}