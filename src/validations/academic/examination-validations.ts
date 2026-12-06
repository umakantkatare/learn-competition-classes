import { z } from "zod";
import { slugSchema } from "./exam-category-validation";

const categoryIdSchema = z
  .string()
  .trim()
  .uuid("Please select a valid exam category.");

// Base object bina .default() ke (update schema ke liye safe)
const baseExaminationSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Examination name must be at least 2 characters")
    .max(150, "Examination name cannot exceed 150 characters"),
  slug: slugSchema,
  categoryId: categoryIdSchema,
  isActive: z.boolean(),
});

// Create Examination
export const createExaminationSchema = baseExaminationSchema
  .extend({
    isActive: z.boolean().default(true),
  })
  .strict();

// Update Examination
export const updateExaminationSchema = baseExaminationSchema
  .partial()
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field is required to update an examination.",
  });

export type CreateExaminationInput = z.input<typeof createExaminationSchema>;
export type CreateExaminationOutput = z.output<typeof createExaminationSchema>;
export type UpdateExaminationInput = z.input<typeof updateExaminationSchema>;
export type UpdateExaminationOutput = z.output<typeof updateExaminationSchema>;
