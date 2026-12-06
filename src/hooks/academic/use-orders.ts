"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  createOrderAction,
  getOrderByIdAction,
  getUserOrdersAction,
  getOrderByRazorpayIdAction,
} from "@/actions/academic/order-actions";
import { ActionError, unwrapActionResult } from "@/helper/errors/action-error";

// -----------------------------------------------------------------------------
// Inferred Types
// -----------------------------------------------------------------------------

export type CreateOrderInput = Parameters<typeof createOrderAction>[0];

export type CreatedOrderData = NonNullable<
  Awaited<ReturnType<typeof createOrderAction>>["data"]
>;
export type OrderDetailData = NonNullable<
  Awaited<ReturnType<typeof getOrderByIdAction>>["data"]
>;
export type UserOrdersData = NonNullable<
  Awaited<ReturnType<typeof getUserOrdersAction>>["data"]
>;
export type OrderByRazorpayIdData = NonNullable<
  Awaited<ReturnType<typeof getOrderByRazorpayIdAction>>["data"]
>;

// -----------------------------------------------------------------------------
// Query Keys
// -----------------------------------------------------------------------------

export const orderKeys = {
  all: ["orders"] as const,
  lists: () => [...orderKeys.all, "list"] as const,
  userOrders: (userId?: string) =>
    [...orderKeys.lists(), { userId: userId?.trim() || "me" }] as const,
  details: () => [...orderKeys.all, "detail"] as const,
  detail: (id: string) => [...orderKeys.details(), id] as const,
  byRazorpayId: (razorpayOrderId: string) =>
    [...orderKeys.details(), "razorpay", razorpayOrderId] as const,
};

// -----------------------------------------------------------------------------
// Query Hooks
// -----------------------------------------------------------------------------

// 1. Get Orders (Own orders by default; Admin / Manager can pass target userId)
export function useGetUserOrders(requestedUserId?: string) {
  const normalizedUserId = requestedUserId?.trim() || undefined;

  return useQuery<UserOrdersData, ActionError>({
    queryKey: orderKeys.userOrders(normalizedUserId),
    queryFn: async () => {
      const result = await getUserOrdersAction(normalizedUserId);
      return unwrapActionResult(result, "Failed to fetch orders.");
    },
    staleTime: 60_000,
  });
}

// 2. Get Order by ID (Owner or Admin / Manager)
export function useGetOrderById(id?: string) {
  const normalizedId = id?.trim() ?? "";

  return useQuery<OrderDetailData, ActionError>({
    queryKey: orderKeys.detail(normalizedId),
    queryFn: async () => {
      if (!normalizedId) {
        throw new ActionError("Order ID is required.", {
          code: "INVALID_INPUT",
          status: 400,
        });
      }

      const result = await getOrderByIdAction(normalizedId);
      return unwrapActionResult(result, "Failed to fetch order details.");
    },
    enabled: Boolean(normalizedId),
    staleTime: 60_000,
  });
}

// 3. Get Order by Razorpay Order ID (Owner or Admin / Manager)
export function useGetOrderByRazorpayId(razorpayOrderId?: string) {
  const normalizedRazorpayId = razorpayOrderId?.trim() ?? "";

  return useQuery<OrderByRazorpayIdData, ActionError>({
    queryKey: orderKeys.byRazorpayId(normalizedRazorpayId),
    queryFn: async () => {
      if (!normalizedRazorpayId) {
        throw new ActionError("Razorpay order ID is required.", {
          code: "INVALID_INPUT",
          status: 400,
        });
      }

      const result = await getOrderByRazorpayIdAction(normalizedRazorpayId);
      return unwrapActionResult(result, "Failed to fetch order.");
    },
    enabled: Boolean(normalizedRazorpayId),
    staleTime: 60_000,
  });
}

// -----------------------------------------------------------------------------
// Mutation Hooks
// -----------------------------------------------------------------------------

// 4. Create Order (Authenticated User)
export function useCreateOrder() {
  const queryClient = useQueryClient();

  return useMutation<CreatedOrderData, ActionError, CreateOrderInput>({
    mutationFn: async (input) => {
      const result = await createOrderAction(input);
      return unwrapActionResult(result, "Failed to initiate order.");
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: orderKeys.all,
      });
    },
    onError: (error) => {
      toast.error(error.message || "Failed to initiate order.");
    },
  });
}