import { z } from "zod";

export const slugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(2, "Slug must be at least 2 characters")
  .max(120, "Slug must not exceed 120 characters")
  .regex(
    /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
    "Slug must contain lowercase letters, numbers, and single hyphens only",
  );

const optionalUrlSchema = z.preprocess(
  (val) => (val === "" ? null : val),
  z.string().trim().url("Invalid logo URL").nullable().optional(),
);

const optionalFileIdSchema = z.preprocess(
  (val) => (val === "" ? null : val),
  z.string().trim().min(1, "Invalid logo file ID").nullable().optional(),
);

// Base object bina .default() ke (update schema ke liye safe)
const baseExamCategorySchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Category name must be at least 2 characters")
    .max(100, "Category name cannot exceed 100 characters"),
  slug: slugSchema,
  logo: optionalUrlSchema,
  logoFileId: optionalFileIdSchema,
  isActive: z.boolean(),
});

// Create Exam Category
export const createExamCategorySchema = baseExamCategorySchema
  .extend({
    isActive: z.boolean().default(true),
  })
  .strict();

// Update Exam Category
export const updateExamCategorySchema = baseExamCategorySchema
  .partial()
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field must be provided for update",
  });

export type CreateExamCategoryInput = z.input<typeof createExamCategorySchema>;
export type CreateExamCategoryOutput = z.output<
  typeof createExamCategorySchema
>;
export type UpdateExamCategoryInput = z.input<typeof updateExamCategorySchema>;
export type UpdateExamCategoryOutput = z.output<
  typeof updateExamCategorySchema
>;
