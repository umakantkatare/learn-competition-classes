"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getCurrentUser, type AuthorizedUser } from "@/lib/authorize";
import { ROLES } from "@/lib/permissions";
import { OrderService } from "@/server/services/academic/order-service";
import { PaymentService } from "@/server/services/academic/payment-service";
import { verifyRazorpayPaymentSchema } from "@/validations/academic/payment-validation";
import {
  handleActionError,
  type ActionResult,
} from "@/helper/errors/handle-action-error";

const paymentService = new PaymentService();
const orderService = new OrderService();
const uuidSchema = z.string().trim().uuid("Invalid order ID.");

function isAdminOrManager(role: AuthorizedUser["role"]): boolean {
  return role === ROLES.ADMIN || role === ROLES.MANAGER;
}

// 1. Disabled: Payment records must only be created via verified payment flow / webhook
export async function createPaymentAction(): Promise<ActionResult<never>> {
  const message =
    "Payment records are created by the verified payment processing flow.";

  return {
    success: false,
    code: "FORBIDDEN",
    error: message,
    message,
    status: 403,
  };
}

// 2. Verify Razorpay Payment & Process Enrollment (Order Owner only)
export async function verifyRazorpayPaymentAction(
  input: z.input<typeof verifyRazorpayPaymentSchema>,
): Promise<
  ActionResult<
    Awaited<ReturnType<PaymentService["verifyAndProcessPayment"]>>["payment"]
  >
> {
  try {
    const user = await getCurrentUser();

    if (!user) {
      return {
        success: false,
        code: "UNAUTHORIZED",
        error: "You must be logged in to verify this payment.",
        message: "You must be logged in to verify this payment.",
        status: 401,
      };
    }

    const { orderId, razorpayPaymentId, razorpaySignature } =
      verifyRazorpayPaymentSchema.parse(input);

    // Service verifies order existence, ownership (user.id), signature, and processes enrollment.
    const result = await paymentService.verifyAndProcessPayment(
      orderId,
      razorpayPaymentId,
      razorpaySignature,
      user.id,
    );

    revalidatePath("/dashboard/my-courses");
    revalidatePath("/dashboard/purchases");

    return {
      success: true,
      data: result.payment,
      message: result.message,
      status: 200,
    };
  } catch (error: unknown) {
    return handleActionError(error);
  }
}

// 3. Disabled: Failure processing must use trusted server-side flow / webhook
export async function handleFailedPaymentAction(): Promise<
  ActionResult<never>
> {
  const message =
    "Payment failure must be processed by the trusted server-side payment flow.";

  return {
    success: false,
    code: "FORBIDDEN",
    error: message,
    message,
    status: 403,
  };
}

// 4. Retrieve Payment Details by Order ID (Owner or Admin / Manager only)
export async function getPaymentByOrderIdAction(
  orderId: string,
): Promise<
  ActionResult<Awaited<ReturnType<PaymentService["getPaymentByOrderId"]>>>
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

    const validatedOrderId = uuidSchema.parse(orderId);
    const order = await orderService.getOrderById(validatedOrderId);

    const isOwner = order.userId === user.id;

    if (!isOwner && !isAdminOrManager(user.role)) {
      return {
        success: false,
        code: "FORBIDDEN",
        error: "You are not allowed to access this payment.",
        message: "You are not allowed to access this payment.",
        status: 403,
      };
    }

    const payment = await paymentService.getPaymentByOrderId(validatedOrderId);

    return {
      success: true,
      data: payment,
      status: 200,
    };
  } catch (error: unknown) {
    return handleActionError(error);
  }
}