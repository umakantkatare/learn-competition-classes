import { z } from "zod";

const subjectNameSchema = z
  .string()
  .refine((value) => value === value.trim(), "Subject name cannot have leading or trailing whitespace.")
  .trim()
  .min(1, "Subject name is required.")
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
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field is required to update a subject.",
  });

export type CreateSubjectInput = z.input<typeof createSubjectSchema>;
export type CreateSubjectPayload = z.output<typeof createSubjectSchema>;
export type UpdateSubjectInput = z.input<typeof updateSubjectSchema>;
export type UpdateSubjectPayload = z.output<typeof updateSubjectSchema>;
