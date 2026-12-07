import { NextRequest, NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { OrderService } from "@/server/services/academic/order-service";
import { createOrderRequestSchema } from "@/validations/academic/order-validation";
import { handleApiError } from "@/helper/errors/handle-api-error";

const orderService = new OrderService();
const ADMIN_ROLES = new Set(["admin", "manager"]);

function isAdminOrManager(role: string | null | undefined) {
  return ADMIN_ROLES.has(role?.toLowerCase() ?? "");
}

// GET /api/orders?userId=<id>
export async function GET(req: NextRequest) {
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

    const requestedUserId = req.nextUrl.searchParams.get("userId")?.trim();

    if (
      requestedUserId &&
      requestedUserId !== session.user.id &&
      !isAdminOrManager(session.user.role)
    ) {
      return NextResponse.json(
        {
          success: false,
          code: "FORBIDDEN",
          message: "You are not authorized to view these orders.",
          error: "You are not authorized to view these orders.",
        },
        { status: 403 },
      );
    }

    const userId = requestedUserId || session.user.id;
    const orders = await orderService.getUserOrders(userId);

    return NextResponse.json(
      { success: true, data: orders },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error: unknown) {
    return handleApiError(error);
  }
}

// POST /api/orders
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
        { status: 401 },
      );
    }

    const body: unknown = await req.json();
    const validatedData = createOrderRequestSchema.parse(body);

    const order = await orderService.createOrder({
      userId: session.user.id,
      batchId: validatedData.batchId,
    });

    return NextResponse.json(
      {
        success: true,
        message: "Order created successfully.",
        data: order,
      },
      { status: 201, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error: unknown) {
    return handleApiError(error);
  }
}