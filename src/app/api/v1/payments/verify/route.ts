import { NextRequest, NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { PaymentService } from "@/server/services/academic/payment-service";
import { verifyRazorpayPaymentSchema } from "@/validations/academic/payment-validation";
import { handleApiError } from "@/helper/errors/handle-api-error";

export const runtime = "nodejs";

const paymentService = new PaymentService();

// POST /api/v1/payments/verify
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
    const { orderId, razorpayPaymentId, razorpaySignature } =
      verifyRazorpayPaymentSchema.parse(body);

    const result = await paymentService.verifyAndProcessPayment(
      orderId,
      razorpayPaymentId,
      razorpaySignature,
      session.user.id,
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