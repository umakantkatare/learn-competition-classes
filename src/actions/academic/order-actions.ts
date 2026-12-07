"use server";

import { z } from "zod";
import { getCurrentUser, type AuthorizedUser } from "@/lib/authorize";
import { ROLES } from "@/lib/permissions";
import { OrderService } from "@/server/services/academic/order-service";
import { createOrderRequestSchema } from "@/validations/academic/order-validation";
import {
  handleActionError,
  type ActionResult,
} from "@/helper/errors/handle-action-error";

const orderService = new OrderService();

const uuidSchema = z.string().trim().uuid("Invalid order ID.");
const razorpayOrderIdSchema = z
  .string()
  .trim()
  .min(1, "Razorpay order ID is required.");

function isAdminOrManager(role: AuthorizedUser["role"]): boolean {
  return role === ROLES.ADMIN || role === ROLES.MANAGER;
}

// 1. Create an Order for the Authenticated User
// Client provides batchId only; price and PENDING status are derived server-side.
export async function createOrderAction(
  input: z.input<typeof createOrderRequestSchema>,
): Promise<ActionResult<Awaited<ReturnType<OrderService["createOrder"]>>>> {
  try {
    const user = await getCurrentUser();

    if (!user) {
      return {
        success: false,
        code: "UNAUTHORIZED",
        error: "You must be logged in to purchase.",
        message: "You must be logged in to purchase.",
        status: 401,
      };
    }

    const { batchId } = createOrderRequestSchema.parse(input);

    const order = await orderService.createOrder({
      userId: user.id,
      batchId,
    });

    return {
      success: true,
      data: order,
      message: "Order created successfully.",
      status: 201,
    };
  } catch (error: unknown) {
    return handleActionError(error);
  }
}

// 2. Fetch One Order (Owner or Admin / Manager only)
export async function getOrderByIdAction(
  id: string,
): Promise<ActionResult<Awaited<ReturnType<OrderService["getOrderById"]>>>> {
  try {
    const user = await getCurrentUser();

    if (!user) {
      return {
        success: false,
        code: "UNAUTHORIZED",
        error: "You must be logged in.",
        message: "You must be logged in.",
        status: 401,
      };
    }

    const validatedId = uuidSchema.parse(id);
    const order = await orderService.getOrderById(validatedId);

    const isOwner = order.userId === user.id;

    if (!isOwner && !isAdminOrManager(user.role)) {
      return {
        success: false,
        code: "FORBIDDEN",
        error: "You are not allowed to access this order.",
        message: "You are not allowed to access this order.",
        status: 403,
      };
    }

    return {
      success: true,
      data: order,
      status: 200,
    };
  } catch (error: unknown) {
    return handleActionError(error);
  }
}

// 3. Fetch Orders (Own orders by default; Admin / Manager can pass a target userId)
export async function getUserOrdersAction(
  requestedUserId?: string,
): Promise<ActionResult<Awaited<ReturnType<OrderService["getUserOrders"]>>>> {
  try {
    const user = await getCurrentUser();

    if (!user) {
      return {
        success: false,
        code: "UNAUTHORIZED",
        error: "You must be logged in.",
        message: "You must be logged in.",
        status: 401,
      };
    }

    const targetUserId = requestedUserId?.trim() || user.id;

    if (targetUserId !== user.id && !isAdminOrManager(user.role)) {
      return {
        success: false,
        code: "FORBIDDEN",
        error: "You are not allowed to view these orders.",
        message: "You are not allowed to view these orders.",
        status: 403,
      };
    }

    const orders = await orderService.getUserOrders(targetUserId);

    return {
      success: true,
      data: orders,
      status: 200,
    };
  } catch (error: unknown) {
    return handleActionError(error);
  }
}

// 4. Fetch Order by Razorpay Order ID (Owner or Admin / Manager only)
export async function getOrderByRazorpayIdAction(
  razorpayOrderId: string,
): Promise<
  ActionResult<
    NonNullable<Awaited<ReturnType<OrderService["getOrderByRazorpayId"]>>>
  >
> {
  try {
    const user = await getCurrentUser();

    if (!user) {
      return {
        success: false,
        code: "UNAUTHORIZED",
        error: "You must be logged in.",
        message: "You must be logged in.",
        status: 401,
      };
    }

    const validatedRazorpayOrderId =
      razorpayOrderIdSchema.parse(razorpayOrderId);

    const order = await orderService.getOrderByRazorpayId(
      validatedRazorpayOrderId,
    );

    if (!order) {
      return {
        success: false,
        code: "NOT_FOUND",
        error: "Order not found.",
        message: "Order not found.",
        status: 404,
      };
    }

    const isOwner = order.userId === user.id;

    if (!isOwner && !isAdminOrManager(user.role)) {
      return {
        success: false,
        code: "FORBIDDEN",
        error: "You are not allowed to access this order.",
        message: "You are not allowed to access this order.",
        status: 403,
      };
    }

    return {
      success: true,
      data: order,
      status: 200,
    };
  } catch (error: unknown) {
    return handleActionError(error);
  }
}