import { z } from "zod";

const uuidSchema = (label: string) =>
  z.string().trim().uuid(`Invalid ${label} ID.`);

// Single subject assign ya remove karne ke liye
export const teacherSubjectSchema = z
  .object({
    teacherId: uuidSchema("teacher"),
    subjectId: uuidSchema("subject"),
  })
  .strict();

// Ek teacher ke multiple subjects ek saath assign / sync karne ke liye
export const syncTeacherSubjectsSchema = z
  .object({
    teacherId: uuidSchema("teacher"),
    subjectIds: z
      .array(uuidSchema("subject"))
      .min(1, "Select at least one subject.")
      .max(10, "A teacher can be assigned a maximum of 10 subjects.")
      .refine(
        (ids) => new Set(ids).size === ids.length,
        "Duplicate subject IDs are not allowed.",
      ),
  })
  .strict();

export type TeacherSubjectInput = z.input<typeof teacherSubjectSchema>;
export type TeacherSubjectPayload = z.output<typeof teacherSubjectSchema>;
export type SyncTeacherSubjectsInput = z.input<
  typeof syncTeacherSubjectsSchema
>;
export type SyncTeacherSubjectsPayload = z.output<
  typeof syncTeacherSubjectsSchema
>;
