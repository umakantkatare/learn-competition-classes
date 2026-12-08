import { z } from "zod";
import { orderStatusEnum } from "@/db/schema/academic-enums";

export const orderStatusSchema = z.enum(orderStatusEnum.enumValues);
export type OrderStatus = z.infer<typeof orderStatusSchema>;

const userIdSchema = z.string().trim().min(1, "User ID is required");
const batchIdSchema = z.string().trim().uuid("Invalid batch ID");

const decimalSchema = z
  .union([z.string(), z.number()])
  .refine(
    (val) => {
      const str = String(val).trim();
      const num = Number(str);
      return (
        str !== "" &&
        Number.isFinite(num) &&
        num >= 0 &&
        num <= 99_999_999.99 &&
        /^\d+(?:\.\d{1,2})?$/.test(str)
      );
    },
    { message: "Must be a valid non-negative amount" },
  )
  .transform((val) => Number(val).toFixed(2));

const optionalRazorpayOrderIdSchema = z.preprocess(
  (val) => (val === "" ? null : val),
  z
    .string()
    .trim()
    .min(1, "Razorpay order ID cannot be empty")
    .nullable()
    .optional(),
);

// Client API request ke liye (sirf batchId accept karo)
export const createOrderRequestSchema = z
  .object({
    batchId: batchIdSchema,
  })
  .strict();

// Server-side DB insert ke liye
export const createOrderSchema = z
  .object({
    userId: userIdSchema,
    batchId: batchIdSchema,
    amount: decimalSchema,
    status: orderStatusSchema.default("PENDING"),
    razorpayOrderId: optionalRazorpayOrderIdSchema,
  })
  .strict();

// Order status update ke liye
export const updateOrderStatusSchema = z
  .object({
    status: orderStatusSchema,
    razorpayOrderId: z
      .string()
      .trim()
      .min(1, "Razorpay order ID cannot be empty")
      .optional(),
  })
  .strict();

export type CreateOrderRequest = z.infer<typeof createOrderRequestSchema>;
export type CreateOrderInput = z.input<typeof createOrderSchema>;
export type CreateOrderOutput = z.output<typeof createOrderSchema>;
export type UpdateOrderStatusInput = z.infer<typeof updateOrderStatusSchema>;
