import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";
import { db } from "@/db";
import { razorpay } from "@/lib/razorpay";
import { AppError } from "@/helper/errors/app-error";
import {
  PaymentRepository,
  type DbExecutor,
  type NewPayment,
  type Payment,
} from "@/server/repositories/academic/payment-repository";
import {
  OrderRepository,
  type Order,
} from "@/server/repositories/academic/order-repository";
import { EnrollmentService } from "@/server/services/academic/enrollment-service";
import type { PaymentMethod } from "@/validations/academic/payment-validation";

type VerifyPaymentResult = {
  success: true;
  message: string;
  payment: Payment;
};

type FailedPaymentResult = {
  success: true;
  message: string;
  payment: Payment;
};

const RAZORPAY_METHOD_MAP: Record<string, PaymentMethod> = {
  upi: "UPI",
  card: "CARD",
  netbanking: "NETBANKING",
  wallet: "WALLET",
  emi: "EMI",
};

export class PaymentService {
  constructor(
    private readonly paymentRepo = new PaymentRepository(),
    private readonly orderRepo = new OrderRepository(),
    private readonly enrollmentService = new EnrollmentService(),
  ) {}

  // ------------------------------------------------
  // Helpers
  // ------------------------------------------------

  private mapPaymentMethod(method?: string | null): PaymentMethod {
    if (!method) return "OTHER";
    return RAZORPAY_METHOD_MAP[method.toLowerCase()] ?? "OTHER";
  }

  private toPaise(amount: string | number): number {
    const value = String(amount).trim();

    if (!/^\d+(?:\.\d{1,2})?$/.test(value)) {
      throw new AppError("Invalid payment amount.", 400, "INVALID_AMOUNT");
    }

    const [rupees, fraction = ""] = value.split(".");
    const paise = Number(`${rupees}${fraction.padEnd(2, "0")}`);

    if (!Number.isSafeInteger(paise) || paise <= 0) {
      throw new AppError(
        "Payment amount must be positive.",
        400,
        "INVALID_AMOUNT",
      );
    }

    return paise;
  }

  private verifyRazorpaySignature(
    razorpayOrderId: string,
    razorpayPaymentId: string,
    razorpaySignature: string,
  ): boolean {
    const secret = process.env.RAZORPAY_KEY_SECRET;

    if (!secret) {
      throw new AppError(
        "Razorpay secret is not configured.",
        500,
        "RAZORPAY_CONFIGURATION_ERROR",
      );
    }

    if (
      !razorpayOrderId ||
      !razorpayPaymentId ||
      !/^[a-fA-F0-9]{64}$/.test(razorpaySignature)
    ) {
      return false;
    }

    const expectedSignature = createHmac("sha256", secret)
      .update(`${razorpayOrderId}|${razorpayPaymentId}`)
      .digest();

    const receivedSignature = Buffer.from(razorpaySignature, "hex");

    if (receivedSignature.length !== expectedSignature.length) {
      return false;
    }

    return timingSafeEqual(expectedSignature, receivedSignature);
  }

  private async fetchVerifiedPayment(
    razorpayOrderId: string,
    razorpayPaymentId: string,
    razorpaySignature: string,
    expectedAmount: number,
  ) {
    const isValid = this.verifyRazorpaySignature(
      razorpayOrderId,
      razorpayPaymentId,
      razorpaySignature,
    );

    if (!isValid) {
      throw new AppError(
        "Invalid Razorpay payment signature.",
        400,
        "INVALID_SIGNATURE",
      );
    }

    let rzpPayment;
    try {
      rzpPayment = await razorpay.payments.fetch(razorpayPaymentId);
    } catch (error) {
      console.error("[PaymentService] Razorpay fetch failed:", error);
      throw new AppError(
        "Unable to verify payment with Razorpay.",
        502,
        "RAZORPAY_FETCH_FAILED",
      );
    }

    if (rzpPayment.order_id !== razorpayOrderId) {
      throw new AppError(
        "Payment does not belong to this order.",
        400,
        "ORDER_MISMATCH",
      );
    }

    if (rzpPayment.currency !== "INR") {
      throw new AppError(
        "Payment currency does not match INR.",
        400,
        "CURRENCY_MISMATCH",
      );
    }

    if (rzpPayment.amount !== expectedAmount) {
      throw new AppError(
        "Payment amount does not match the order amount.",
        400,
        "AMOUNT_MISMATCH",
      );
    }

    if (rzpPayment.status !== "captured" || rzpPayment.captured !== true) {
      throw new AppError(
        "Payment has not been captured successfully.",
        409,
        "PAYMENT_NOT_CAPTURED",
      );
    }

    return rzpPayment;
  }

  // ------------------------------------------------
  // Create Pending Payment Attempt
  // ------------------------------------------------

  async createPayment(data: NewPayment): Promise<Payment> {
    const [order, attempts] = await Promise.all([
      this.orderRepo.findById(data.orderId),
      this.paymentRepo.findAllByOrderId(data.orderId),
    ]);

    if (!order) {
      throw new AppError("Order not found.", 404, "ORDER_NOT_FOUND");
    }

    if (order.userId !== data.userId) {
      throw new AppError(
        "Payment user does not match order owner.",
        403,
        "ORDER_ACCESS_DENIED",
      );
    }

    if (order.status !== "PENDING") {
      throw new AppError(
        "Only pending orders can be paid.",
        409,
        "ORDER_NOT_PAYABLE",
      );
    }

    if (this.toPaise(data.amount) !== this.toPaise(order.amount)) {
      throw new AppError(
        "Payment amount does not match order amount.",
        400,
        "AMOUNT_MISMATCH",
      );
    }

    const pendingAttempt = attempts.find((a) => a.status === "PENDING");
    if (pendingAttempt) return pendingAttempt;

    if (attempts.some((a) => a.status === "SUCCESS")) {
      throw new AppError(
        "A successful payment already exists for this order.",
        409,
        "PAYMENT_ALREADY_SUCCESSFUL",
      );
    }

    const created = await this.paymentRepo.create({
      orderId: order.id,
      userId: order.userId,
      amount: order.amount,
      paymentMethod: null,
      status: "PENDING",
      razorpayPaymentId: null,
      razorpaySignature: null,
    });

    if (!created) {
      throw new AppError(
        "Failed to create payment record.",
        500,
        "PAYMENT_CREATE_FAILED",
      );
    }

    return created;
  }

  // ------------------------------------------------
  // Atomic Payment + Order Persistence Helpers
  // ------------------------------------------------

  private async saveSuccessfulPayment(
    order: Order,
    razorpayPaymentId: string,
    razorpaySignature: string,
    paymentMethod: PaymentMethod,
    executor: DbExecutor,
  ): Promise<Payment> {
    const existingByPaymentId = await this.paymentRepo.findByRazorpayPaymentId(
      razorpayPaymentId,
      executor,
    );

    if (existingByPaymentId) {
      if (
        existingByPaymentId.orderId !== order.id ||
        existingByPaymentId.userId !== order.userId
      ) {
        throw new AppError(
          "Payment record does not match the order.",
          409,
          "PAYMENT_RECORD_MISMATCH",
        );
      }

      if (existingByPaymentId.status === "SUCCESS") {
        return existingByPaymentId;
      }

      const updated = await this.paymentRepo.update(
        existingByPaymentId.id,
        {
          status: "SUCCESS",
          amount: order.amount,
          paymentMethod,
          razorpayPaymentId,
          razorpaySignature,
        },
        executor,
      );

      if (!updated) {
        throw new AppError(
          "Failed to update payment record.",
          500,
          "PAYMENT_UPDATE_FAILED",
        );
      }

      return updated;
    }

    const attempts = await this.paymentRepo.findAllByOrderId(order.id, executor);
    const pendingAttempt = attempts.find((a) => a.status === "PENDING");

    if (pendingAttempt) {
      const updated = await this.paymentRepo.update(
        pendingAttempt.id,
        {
          status: "SUCCESS",
          amount: order.amount,
          paymentMethod,
          razorpayPaymentId,
          razorpaySignature,
        },
        executor,
      );

      if (!updated) {
        throw new AppError(
          "Failed to update payment record.",
          500,
          "PAYMENT_UPDATE_FAILED",
        );
      }

      return updated;
    }

    return this.paymentRepo.create(
      {
        orderId: order.id,
        userId: order.userId,
        amount: order.amount,
        paymentMethod,
        status: "SUCCESS",
        razorpayPaymentId,
        razorpaySignature,
      },
      executor,
    );
  }

  private async ensureOrderPaid(
    order: Order,
    executor: DbExecutor,
  ): Promise<void> {
    if (order.status === "PAID") return;

    if (order.status !== "PENDING") {
      throw new AppError(
        "Order is not eligible for payment processing.",
        409,
        "ORDER_NOT_PAYABLE",
      );
    }

    const updated = await this.orderRepo.updateStatusIfPending(
      order.id,
      "PAID",
      executor,
    );

    if (!updated) {
      const latest = await this.orderRepo.findById(order.id, executor);
      if (latest?.status === "PAID") return;

      throw new AppError(
        "Payment succeeded, but order update failed.",
        500,
        "ORDER_UPDATE_FAILED",
      );
    }
  }

  private async ensureEnrollment(
    userId: string,
    batchId: string,
    orderId: string,
  ): Promise<void> {
    try {
      const hasAccess = await this.enrollmentService.hasValidAccess(
        userId,
        batchId,
      );

      if (hasAccess) return;

      await this.enrollmentService.enrollStudent(userId, batchId, orderId);
    } catch (error) {
      console.error("[PaymentService] Enrollment failed:", {
        userId,
        batchId,
        orderId,
        error,
      });

      if (error instanceof AppError) throw error;

      throw new AppError(
        "Payment succeeded, but enrollment processing failed. Please contact support.",
        500,
        "ENROLLMENT_PROCESSING_FAILED",
      );
    }
  }

  // ------------------------------------------------
  // Verify and Process Payment
  // ------------------------------------------------

  async verifyAndProcessPayment(
    orderId: string,
    razorpayPaymentId: string,
    razorpaySignature: string,
    userId: string,
  ): Promise<VerifyPaymentResult> {
    const order = await this.orderRepo.findById(orderId);

    if (!order) {
      throw new AppError("Order not found.", 404, "ORDER_NOT_FOUND");
    }

    if (order.userId !== userId) {
      throw new AppError(
        "You are not authorized to access this order.",
        403,
        "ORDER_ACCESS_DENIED",
      );
    }

    if (!order.razorpayOrderId) {
      throw new AppError(
        "Razorpay order ID is missing.",
        409,
        "RAZORPAY_ORDER_MISSING",
      );
    }

    // 1. Verify directly with Razorpay (outside DB transaction)
    const rzpPayment = await this.fetchVerifiedPayment(
      order.razorpayOrderId,
      razorpayPaymentId,
      razorpaySignature,
      this.toPaise(order.amount),
    );

    const paymentMethod = this.mapPaymentMethod(rzpPayment.method);

    // 2. Atomically record payment + mark order PAID
    const payment = await db.transaction(async (tx) => {
      const savedPayment = await this.saveSuccessfulPayment(
        order,
        razorpayPaymentId,
        razorpaySignature,
        paymentMethod,
        tx,
      );

      await this.ensureOrderPaid(order, tx);

      return savedPayment;
    });

    // 3. Synchronize enrollment
    await this.ensureEnrollment(order.userId, order.batchId, order.id);

    return {
      success: true,
      message: "Payment verified and enrollment synchronized successfully.",
      payment,
    };
  }

  // ------------------------------------------------
  // Handle Failed Payment
  // ------------------------------------------------

  async handleFailedPayment(
    orderId: string,
    userId: string,
    errorReason?: string,
  ): Promise<FailedPaymentResult> {
    const [order, attempts] = await Promise.all([
      this.orderRepo.findById(orderId),
      this.paymentRepo.findAllByOrderId(orderId),
    ]);

    if (!order) {
      throw new AppError("Order not found.", 404, "ORDER_NOT_FOUND");
    }

    if (order.userId !== userId) {
      throw new AppError(
        "You are not authorized to access this order.",
        403,
        "ORDER_ACCESS_DENIED",
      );
    }

    if (order.status === "PAID") {
      throw new AppError(
        "A paid order cannot be marked as failed.",
        409,
        "ORDER_ALREADY_PAID",
      );
    }

    if (order.status !== "PENDING") {
      throw new AppError(
        "Order is not eligible for payment retries.",
        409,
        "ORDER_NOT_PAYABLE",
      );
    }

    if (attempts.some((a) => a.status === "SUCCESS")) {
      throw new AppError(
        "A successful payment already exists.",
        409,
        "PAYMENT_ALREADY_SUCCESSFUL",
      );
    }

    console.warn("[PaymentService] Payment failed:", {
      orderId,
      userId,
      reason: errorReason,
    });

    const latestAttempt = attempts[0];

    if (latestAttempt?.status === "PENDING") {
      const updated = await this.paymentRepo.update(latestAttempt.id, {
        status: "FAILED",
      });

      if (!updated) {
        throw new AppError(
          "Failed to record payment failure.",
          500,
          "PAYMENT_UPDATE_FAILED",
        );
      }

      return {
        success: true,
        message: "Failed payment attempt recorded.",
        payment: updated,
      };
    }

    const payment = await this.paymentRepo.create({
      orderId: order.id,
      userId: order.userId,
      amount: order.amount,
      paymentMethod: null,
      status: "FAILED",
      razorpayPaymentId: null,
      razorpaySignature: null,
    });

    return {
      success: true,
      message: "Failed payment attempt recorded.",
      payment,
    };
  }

  // ------------------------------------------------
  // Reads
  // ------------------------------------------------

  async getPaymentByOrderId(orderId: string): Promise<Payment> {
    const attempts = await this.paymentRepo.findAllByOrderId(orderId);
    const payment =
      attempts.find((item) => item.status === "SUCCESS") ?? attempts[0];

    if (!payment) {
      throw new AppError(
        "Payment record not found for this order.",
        404,
        "PAYMENT_NOT_FOUND",
      );
    }

    return payment;
  }

  async getUserPayments(userId: string) {
    return this.paymentRepo.findByUserId(userId);
  }
}

export const paymentService = new PaymentService();