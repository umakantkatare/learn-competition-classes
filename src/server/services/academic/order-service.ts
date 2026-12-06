import "server-only";

import {
  OrderRepository,
  type DbExecutor,
  type NewOrder,
} from "@/server/repositories/academic/order-repository";
import { BatchRepository } from "@/server/repositories/academic/batch-repository";
import { EnrollmentRepository } from "@/server/repositories/academic/enrollment-repository";
import { AppError, getPgError } from "@/helper/errors/app-error";
import { razorpay, razorpayKeyId } from "@/lib/razorpay";
import {
  createOrderSchema,
  type OrderStatus,
} from "@/validations/academic/order-validation";

type CreateOrderParams = {
  userId: string;
  batchId: string;
};

type CreateOrderResult = {
  id: string;
  amount: string;
  currency: "INR";
  razorpayOrderId: string;
  keyId: string;
};

export class OrderService {
  constructor(
    private readonly orderRepo = new OrderRepository(),
    private readonly batchRepo = new BatchRepository(),
    private readonly enrollmentRepo = new EnrollmentRepository(),
  ) {}

  private handleDbError(error: unknown): never {
    const pgError = getPgError(error);

    if (pgError?.code === "23505") {
      throw new AppError(
        "An order with this Razorpay order ID already exists.",
        409,
        "DUPLICATE_RAZORPAY_ORDER",
      );
    }

    if (pgError?.code === "23503") {
      throw new AppError(
        "Invalid user or batch reference.",
        400,
        "INVALID_REFERENCE",
      );
    }

    throw error;
  }

  async createOrder(data: CreateOrderParams): Promise<CreateOrderResult> {
    const { userId, batchId } = data;

    // Parallel read (1 roundtrip)
    const [batchItem, existingEnrollment] = await Promise.all([
      this.batchRepo.findById(batchId),
      this.enrollmentRepo.checkEnrollment(userId, batchId),
    ]);

    if (!batchItem) {
      throw new AppError("Batch not found.", 404, "BATCH_NOT_FOUND", "batchId");
    }

    if (!batchItem.isPublished) {
      throw new AppError(
        "This batch is not available for purchase.",
        400,
        "BATCH_UNPUBLISHED",
        "batchId",
      );
    }

    if (batchItem.status === "COMPLETED") {
      throw new AppError(
        "This batch has already ended and is no longer available for purchase.",
        400,
        "BATCH_COMPLETED",
        "batchId",
      );
    }

    if (batchItem.isFree) {
      throw new AppError(
        "This is a free batch. Please enroll directly without payment.",
        400,
        "FREE_BATCH",
        "batchId",
      );
    }

    if (existingEnrollment?.status === "ACTIVE") {
      throw new AppError(
        "You are already enrolled in this batch.",
        409,
        "ALREADY_ENROLLED",
        "batchId",
      );
    }

    const originalPrice = Number(batchItem.originalPrice);
    const discountPrice = Number(batchItem.discountPrice);

    if (
      !Number.isFinite(originalPrice) ||
      !Number.isFinite(discountPrice) ||
      discountPrice <= 0 ||
      discountPrice > originalPrice
    ) {
      throw new AppError(
        "Batch pricing is invalid and cannot be processed.",
        400,
        "INVALID_BATCH_PRICE",
      );
    }

    const amountInPaise = Math.round(discountPrice * 100);

    if (
      !Number.isSafeInteger(amountInPaise) ||
      amountInPaise <= 0 ||
      Math.abs(discountPrice * 100 - amountInPaise) > 1e-7
    ) {
      throw new AppError(
        "Batch price cannot be processed.",
        400,
        "INVALID_AMOUNT",
      );
    }

    const validatedOrder = createOrderSchema.parse({
      userId,
      batchId,
      amount: discountPrice.toFixed(2),
      status: "PENDING",
    });

    let localOrder;
    try {
      localOrder = await this.orderRepo.create({
        userId: validatedOrder.userId,
        batchId: validatedOrder.batchId,
        amount: validatedOrder.amount,
        status: validatedOrder.status,
      } satisfies NewOrder);
    } catch (error) {
      this.handleDbError(error);
    }

    let razorpayOrderCreated = false;

    try {
      const razorpayOrder = await razorpay.orders.create({
        amount: amountInPaise,
        currency: "INR",
        receipt: `order_${localOrder.id}`,
        notes: {
          internalOrderId: localOrder.id,
          userId,
          batchId,
        },
      });

      razorpayOrderCreated = true;

      const updatedOrder = await this.orderRepo.update(localOrder.id, {
        razorpayOrderId: razorpayOrder.id,
      });

      if (!updatedOrder) {
        throw new AppError(
          "Order synchronization failed. Please contact support.",
          500,
          "ORDER_SYNC_FAILED",
        );
      }

      return {
        id: updatedOrder.id,
        amount: validatedOrder.amount,
        currency: "INR",
        razorpayOrderId: razorpayOrder.id,
        keyId: razorpayKeyId,
      };
    } catch (error) {
      // Agar Razorpay order create hi nahi hua, toh local order ko FAILED mark karo
      if (!razorpayOrderCreated) {
        await this.orderRepo
          .update(localOrder.id, { status: "FAILED" })
          .catch(() => {});
      }

      if (error instanceof AppError) throw error;

      console.error("[ORDER_CREATE_ERROR]", {
        localOrderId: localOrder.id,
        razorpayOrderCreated,
        error,
      });

      throw new AppError(
        "Unable to initiate payment right now. Please try again.",
        502,
        "PAYMENT_GATEWAY_ERROR",
      );
    }
  }

  async getOrderById(id: string) {
    const order = await this.orderRepo.findById(id);

    if (!order) {
      throw new AppError("Order not found.", 404, "ORDER_NOT_FOUND");
    }

    return order;
  }

  async getUserOrders(userId: string) {
    return this.orderRepo.findByUserId(userId);
  }

  async getOrderByRazorpayId(razorpayOrderId: string) {
    const order = await this.orderRepo.findByRazorpayOrderId(razorpayOrderId);

    if (!order) {
      throw new AppError("Order not found.", 404, "ORDER_NOT_FOUND");
    }

    return order;
  }

  // Trusted server-side workflows (e.g. payment verification / webhook) ke liye
  async updateOrderStatus(
    id: string,
    status: OrderStatus,
    executor?: DbExecutor,
  ) {
    const updated = await this.orderRepo.updateStatusIfPending(
      id,
      status,
      executor,
    );

    if (updated) return updated;

    const existing = await this.orderRepo.findById(id, executor);

    if (!existing) {
      throw new AppError("Order not found.", 404, "ORDER_NOT_FOUND");
    }

    if (existing.status === status) {
      return existing;
    }

    throw new AppError(
      `Cannot change order status from ${existing.status} to ${status}.`,
      409,
      "INVALID_ORDER_TRANSITION",
    );
  }
}

export const orderService = new OrderService();