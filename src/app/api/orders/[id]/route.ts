import { NextRequest, NextResponse } from "next/server";
import { headers } from "next/headers";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { OrderService } from "@/server/services/academic/order-service";
import { updateOrderStatusSchema } from "@/validations/academic/order-validation";
import { handleApiError } from "@/helper/errors/handle-api-error";

const orderService = new OrderService();
const ADMIN_ROLES = new Set(["admin", "manager"]);
const uuidSchema = z.string().trim().uuid("Invalid order ID.");

type RouteContext = {
  params: Promise<{ id: string }>;
};

function isAdminOrManager(role: string | null | undefined) {
  return ADMIN_ROLES.has(role?.toLowerCase() ?? "");
}

// GET /api/orders/:id
export async function GET(_req: NextRequest, { params }: RouteContext) {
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
        { status: 401 },
      );
    }

    const id = uuidSchema.parse((await params).id);
    const order = await orderService.getOrderById(id);

    if (
      !isAdminOrManager(session.user.role) &&
      order.userId !== session.user.id
    ) {
      return NextResponse.json(
        {
          success: false,
          code: "FORBIDDEN",
          message: "You are not authorized to view this order.",
          error: "You are not authorized to view this order.",
        },
        { status: 403 },
      );
    }

    return NextResponse.json(
      { success: true, data: order },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error: unknown) {
    return handleApiError(error);
  }
}

// PATCH /api/orders/:id (Admin / Manager only)
export async function PATCH(req: NextRequest, { params }: RouteContext) {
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
        { status: 401 },
      );
    }

    if (!isAdminOrManager(session.user.role)) {
      return NextResponse.json(
        {
          success: false,
          code: "FORBIDDEN",
          message: "You are not authorized to perform this action.",
          error: "You are not authorized to perform this action.",
        },
        { status: 403 },
      );
    }

    const id = uuidSchema.parse((await params).id);
    const body: unknown = await req.json();
    const { status } = updateOrderStatusSchema.parse(body);

    if (status === "PAID") {
      return NextResponse.json(
        {
          success: false,
          code: "PAYMENT_VERIFICATION_REQUIRED",
          message:
            "Payment status must be updated through verified payment processing.",
          error:
            "Payment status must be updated through verified payment processing.",
        },
        { status: 403 },
      );
    }

    const updatedOrder = await orderService.updateOrderStatus(id, status);

    return NextResponse.json(
      {
        success: true,
        message: "Order status updated successfully.",
        data: updatedOrder,
      },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error: unknown) {
    return handleApiError(error);
  }
}