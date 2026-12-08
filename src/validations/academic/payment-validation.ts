import { z } from "zod";
import {
  paymentMethodEnum,
  paymentStatusEnum,
} from "@/db/schema/academic-enums";

export const paymentStatusSchema = z.enum(paymentStatusEnum.enumValues);
export const paymentMethodSchema = z.enum(paymentMethodEnum.enumValues);

export type PaymentStatus = z.infer<typeof paymentStatusSchema>;
export type PaymentMethod = z.infer<typeof paymentMethodSchema>;

const orderIdSchema = z.string().trim().uuid("Invalid order ID");
const userIdSchema = z.string().trim().min(1, "User ID is required");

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

const razorpayPaymentIdSchema = z
  .string()
  .trim()
  .min(1, "Razorpay Payment ID is required");

const razorpayOrderIdSchema = z
  .string()
  .trim()
  .min(1, "Razorpay Order ID is required");

const razorpaySignatureSchema = z
  .string()
  .trim()
  .regex(/^[a-fA-F0-9]{64}$/, "Invalid Razorpay signature");

const optionalNullableString = <T extends z.ZodTypeAny>(schema: T) =>
  z.preprocess(
    (val) => (val === "" ? null : val),
    schema.nullable().optional(),
  );

// Server-side DB insert ke liye
export const createPaymentSchema = z
  .object({
    orderId: orderIdSchema,
    userId: userIdSchema,
    amount: decimalSchema,
    paymentMethod: paymentMethodSchema.nullable().optional(),
    status: paymentStatusSchema.default("PENDING"),
    razorpayPaymentId: optionalNullableString(razorpayPaymentIdSchema),
    razorpaySignature: optionalNullableString(razorpaySignatureSchema),
  })
  .strict();

// Client se payment verify request ke liye
export const verifyRazorpayPaymentSchema = z
  .object({
    orderId: orderIdSchema,
    razorpayOrderId: razorpayOrderIdSchema,
    razorpayPaymentId: razorpayPaymentIdSchema,
    razorpaySignature: razorpaySignatureSchema,
  })
  .strict();

// Webhook ya verification ke baad status + paymentMethod update karne ke liye
export const updatePaymentStatusSchema = z
  .object({
    status: paymentStatusSchema,
    paymentMethod: paymentMethodSchema.nullable().optional(),
    razorpayPaymentId: razorpayPaymentIdSchema.optional(),
    razorpaySignature: razorpaySignatureSchema.optional(),
  })
  .strict();

export type CreatePaymentInput = z.input<typeof createPaymentSchema>;
export type CreatePaymentOutput = z.output<typeof createPaymentSchema>;
export type VerifyRazorpayPaymentInput = z.infer<
  typeof verifyRazorpayPaymentSchema
>;
export type UpdatePaymentStatusInput = z.infer<
  typeof updatePaymentStatusSchema
>;
