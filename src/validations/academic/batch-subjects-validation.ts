import { z } from "zod";

const idSchema = z.string().trim().uuid("Invalid ID");

const sortOrderSchema = z.coerce
  .number()
  .int("Sort order must be a whole number")
  .positive("Sort order must be greater than 0");

// Batch me naya subject add karne ke liye
export const createBatchSubjectSchema = z
  .object({
    batchId: idSchema,
    subjectId: idSchema,
    sortOrder: sortOrderSchema.default(1),
  })
  .strict();

// Sirf sortOrder update karne ke liye
export const updateBatchSubjectSchema = z
  .object({
    sortOrder: sortOrderSchema,
  })
  .strict();

// Batch se subject remove karne ke liye
export const removeBatchSubjectSchema = z
  .object({
    batchId: idSchema,
    subjectId: idSchema,
  })
  .strict();

// UI se drag-and-drop / bulk reorder karne ke liye
export const reorderBatchSubjectsSchema = z
  .object({
    batchId: idSchema,
    items: z
      .array(
        z
          .object({
            subjectId: idSchema,
            sortOrder: sortOrderSchema,
          })
          .strict(),
      )
      .min(1, "At least one subject is required")
      .refine(
        (items) =>
          new Set(items.map((item) => item.subjectId)).size === items.length,
        "Duplicate subject IDs are not allowed",
      ),
  })
  .strict();

export type CreateBatchSubjectInput = z.input<typeof createBatchSubjectSchema>;
export type CreateBatchSubjectPayload = z.output<
  typeof createBatchSubjectSchema
>;
export type UpdateBatchSubjectInput = z.input<typeof updateBatchSubjectSchema>;
export type UpdateBatchSubjectPayload = z.output<
  typeof updateBatchSubjectSchema
>;
export type RemoveBatchSubjectPayload = z.output<
  typeof removeBatchSubjectSchema
>;
export type ReorderBatchSubjectsPayload = z.output<
  typeof reorderBatchSubjectsSchema
>;
