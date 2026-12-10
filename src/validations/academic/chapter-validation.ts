import { z } from "zod";

const idSchema = z.string().trim().uuid("Invalid ID");

export const createChapterSchema = z
  .object({
    batchId: idSchema.optional(),
    subjectId: idSchema,
    title: z
      .string()
      .trim()
      .min(2, "Chapter title is required.")
      .max(150, "Chapter title cannot exceed 150 characters."),
    sortOrder: z.coerce.number().int().positive("Sort order must be greater than 0").default(1),
  })
  .strict();

export const updateChapterSchema = z
  .object({
    subjectId: idSchema.optional(),
    title: z
      .string()
      .trim()
      .min(2, "Chapter title is required.")
      .max(150, "Chapter title cannot exceed 150 characters.")
      .optional(),
    sortOrder: z.coerce
      .number()
      .int("Sort order must be a whole number")
      .positive("Sort order must be greater than 0")
      .optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field is required to update a chapter.",
  });

export type CreateChapterInput = z.input<typeof createChapterSchema>;
export type UpdateChapterInput = z.input<typeof updateChapterSchema>;
