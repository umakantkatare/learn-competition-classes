import { NextRequest, NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { OrderService } from "@/server/services/academic/order-service";
import { createOrderRequestSchema } from "@/validations/academic/order-validation";
import { handleApiError } from "@/helper/errors/handle-api-error";

export const runtime = "nodejs";

const orderService = new OrderService();

// POST /api/v1/payments/create-order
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
    const { batchId } = createOrderRequestSchema.parse(body);

    const order = await orderService.createOrder({
      userId: session.user.id,
      batchId,
    });

    return NextResponse.json(
      {
        success: true,
        message: "Razorpay order created successfully.",
        data: {
          orderId: order.id,
          razorpayOrderId: order.razorpayOrderId,
          amount: order.amount,
          currency: order.currency,
          keyId: order.keyId,
        },
      },
      { status: 201, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error: unknown) {
    return handleApiError(error);
  }
}