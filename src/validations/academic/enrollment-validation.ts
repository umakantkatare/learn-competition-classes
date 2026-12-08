import { z } from "zod";
import { enrollmentStatusEnum } from "@/db/schema/academic-enums";

export const enrollmentStatusSchema = z.enum(enrollmentStatusEnum.enumValues);
export type EnrollmentStatus = z.infer<typeof enrollmentStatusSchema>;

const userIdSchema = z.string().trim().min(1, "User ID is required");
const uuidSchema = (field: string) =>
  z.string().trim().uuid(`Invalid ${field}`);

const optionalOrderIdSchema = z.preprocess(
  (val) => (val === "" ? null : val),
  uuidSchema("Order ID").nullable().optional(),
);

const optionalFutureDateSchema = z.preprocess(
  (val) => (val === "" ? null : val),
  z.coerce
    .date()
    .refine((date) => date.getTime() > Date.now(), {
      message: "Expiry date must be in the future.",
    })
    .nullable()
    .optional(),
);

const optionalDateSchema = z.preprocess(
  (val) => (val === "" ? null : val),
  z.coerce.date().nullable().optional(),
);

// Server-side / Admin enrollment create ke liye
export const createEnrollmentSchema = z
  .object({
    userId: userIdSchema,
    batchId: uuidSchema("Batch ID"),
    orderId: optionalOrderIdSchema,
    status: enrollmentStatusSchema.default("ACTIVE"),
    expiresAt: optionalFutureDateSchema,
  })
  .strict();

// Admin enrollment status ya expiry update ke liye
export const updateEnrollmentSchema = z
  .object({
    status: enrollmentStatusSchema.optional(),
    expiresAt: optionalDateSchema,
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.status === undefined && data.expiresAt === undefined) {
      ctx.addIssue({
        code: "custom",
        message: "At least one field is required to update enrollment.",
      });
    }

    if (data.expiresAt instanceof Date && data.expiresAt.getTime() <= Date.now()) {
      ctx.addIssue({
        code: "custom",
        message: "Expiry date must be later than the enrollment date.",
        path: ["expiresAt"],
      });
    }
  });

export type CreateEnrollmentInput = z.input<typeof createEnrollmentSchema>;
export type CreateEnrollmentOutput = z.output<typeof createEnrollmentSchema>;
export type UpdateEnrollmentInput = z.input<typeof updateEnrollmentSchema>;
export type UpdateEnrollmentOutput = z.output<typeof updateEnrollmentSchema>;
