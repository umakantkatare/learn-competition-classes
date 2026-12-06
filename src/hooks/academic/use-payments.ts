"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  verifyRazorpayPaymentAction,
  getPaymentByOrderIdAction,
} from "@/actions/academic/payment-actions";
import { orderKeys } from "@/hooks/academic/use-orders";
import { ActionError, unwrapActionResult } from "@/helper/errors/action-error";

// -----------------------------------------------------------------------------
// Inferred Types
// -----------------------------------------------------------------------------

export type VerifyRazorpayPaymentInput = Parameters<
  typeof verifyRazorpayPaymentAction
>[0];

export type VerifiedPaymentData = NonNullable<
  Awaited<ReturnType<typeof verifyRazorpayPaymentAction>>["data"]
>;
export type PaymentByOrderIdData = NonNullable<
  Awaited<ReturnType<typeof getPaymentByOrderIdAction>>["data"]
>;

// -----------------------------------------------------------------------------
// Query Keys
// -----------------------------------------------------------------------------

export const paymentKeys = {
  all: ["payments"] as const,
  byOrderId: (orderId: string) =>
    [...paymentKeys.all, "order", orderId] as const,
};

// -----------------------------------------------------------------------------
// Query Hooks
// -----------------------------------------------------------------------------

// 1. Get Payment Details by Order ID (Owner or Admin / Manager)
export function useGetPaymentByOrderId(orderId?: string) {
  const normalizedOrderId = orderId?.trim() ?? "";

  return useQuery<PaymentByOrderIdData, ActionError>({
    queryKey: paymentKeys.byOrderId(normalizedOrderId),
    queryFn: async () => {
      if (!normalizedOrderId) {
        throw new ActionError("Order ID is required.", {
          code: "INVALID_INPUT",
          status: 400,
        });
      }

      const result = await getPaymentByOrderIdAction(normalizedOrderId);
      return unwrapActionResult(result, "Failed to fetch payment details.");
    },
    enabled: Boolean(normalizedOrderId),
    staleTime: 60_000,
  });
}

// -----------------------------------------------------------------------------
// Mutation Hooks
// -----------------------------------------------------------------------------

// 2. Verify Razorpay Payment & Unlock Enrollment (Order Owner)
export function useVerifyRazorpayPayment() {
  const queryClient = useQueryClient();

  return useMutation<
    VerifiedPaymentData,
    ActionError,
    VerifyRazorpayPaymentInput
  >({
    mutationFn: async (input) => {
      const result = await verifyRazorpayPaymentAction(input);
      return unwrapActionResult(result, "Payment verification failed.");
    },
    onSuccess: async () => {
      toast.success("Payment verified! Your batch is now unlocked.");
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: paymentKeys.all }),
        queryClient.invalidateQueries({ queryKey: orderKeys.all }),
        queryClient.invalidateQueries({ queryKey: ["enrollments"] }),
      ]);
    },
    onError: (error) => {
      toast.error(error.message || "Payment verification failed.");
    },
  });
}