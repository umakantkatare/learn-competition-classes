import { z } from "zod";

const idSchema = (label: string) =>
  z.string().trim().uuid(`Invalid ${label} ID`);

// Single teacher assign karne ke liye
export const assignBatchSubjectTeacherSchema = z
  .object({
    batchId: idSchema("batch"),
    subjectId: idSchema("subject"),
    teacherId: idSchema("teacher"),
  })
  .strict();

// Teacher ko unassign (isActive: false) ya reactivate (isActive: true) karne ke liye
export const updateBatchSubjectTeacherStatusSchema = z
  .object({
    batchId: idSchema("batch"),
    subjectId: idSchema("subject"),
    teacherId: idSchema("teacher"),
    isActive: z.boolean(),
    unassignedAt: z.coerce.date().nullable().optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.isActive && data.unassignedAt != null) {
      ctx.addIssue({
        code: "custom",
        message: "An active assignment must not have an unassigned timestamp",
        path: ["unassignedAt"],
      });
    }
  });

// Purane teacher ko naye teacher se replace karne ke liye
export const replaceBatchSubjectTeacherSchema = z
  .object({
    batchId: idSchema("batch"),
    subjectId: idSchema("subject"),
    oldTeacherId: idSchema("old teacher"),
    newTeacherId: idSchema("new teacher"),
  })
  .strict()
  .refine((data) => data.oldTeacherId !== data.newTeacherId, {
    message: "New teacher must be different from the current teacher",
    path: ["newTeacherId"],
  });

// Ek batch ke ek subject ke multiple teachers ek saath sync karne ke liye
export const syncBatchSubjectTeachersSchema = z
  .object({
    batchId: idSchema("batch"),
    subjectId: idSchema("subject"),
    teacherIds: z
      .array(idSchema("teacher"))
      .min(1, "Select at least one teacher")
      .max(10, "Maximum 10 teachers can be assigned to a subject")
      .refine(
        (ids) => new Set(ids).size === ids.length,
        "Duplicate teacher IDs are not allowed",
      ),
  })
  .strict();

export type AssignBatchSubjectTeacherPayload = z.output<
  typeof assignBatchSubjectTeacherSchema
>;
export type UpdateBatchSubjectTeacherStatusPayload = z.output<
  typeof updateBatchSubjectTeacherStatusSchema
>;
export type ReplaceBatchSubjectTeacherPayload = z.output<
  typeof replaceBatchSubjectTeacherSchema
>;
export type SyncBatchSubjectTeachersPayload = z.output<
  typeof syncBatchSubjectTeachersSchema
>;
