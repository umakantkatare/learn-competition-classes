import { z } from "zod";

const subjectNameSchema = z
  .string()
  .trim()
  .min(2, "Subject name must be at least 2 characters.")
  .max(100, "Subject name cannot exceed 100 characters.");

export const createSubjectSchema = z
  .object({
    name: subjectNameSchema,
  })
  .strict();

export const updateSubjectSchema = z
  .object({
    name: subjectNameSchema,
  })
  .strict();

export type CreateSubjectInput = z.input<typeof createSubjectSchema>;
export type CreateSubjectPayload = z.output<typeof createSubjectSchema>;
export type UpdateSubjectInput = z.input<typeof updateSubjectSchema>;
export type UpdateSubjectPayload = z.output<typeof updateSubjectSchema>;
