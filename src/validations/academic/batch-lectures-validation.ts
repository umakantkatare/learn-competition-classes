import { z } from "zod";

const idSchema = (label: string) =>
  z.string().trim().uuid(`Invalid ${label} ID`);

// Single lecture ko batch me assign ya remove karne ke liye
export const batchLectureSchema = z
  .object({
    batchId: idSchema("batch"),
    lectureId: idSchema("lecture"),
  })
  .strict();

// Ek batch me multiple lectures bulk assign / sync karne ke liye
export const syncBatchLecturesSchema = z
  .object({
    batchId: idSchema("batch"),
    lectureIds: z
      .array(idSchema("lecture"))
      .min(1, "Select at least one lecture")
      .refine(
        (ids) => new Set(ids).size === ids.length,
        "Duplicate lecture IDs are not allowed",
      ),
  })
  .strict();

// Ek hi lecture ko multiple batches me share / assign karne ke liye
export const assignLectureToBatchesSchema = z
  .object({
    lectureId: idSchema("lecture"),
    batchIds: z
      .array(idSchema("batch"))
      .min(1, "Select at least one batch")
      .refine(
        (ids) => new Set(ids).size === ids.length,
        "Duplicate batch IDs are not allowed",
      ),
  })
  .strict();

export type BatchLectureInput = z.input<typeof batchLectureSchema>;
export type BatchLecturePayload = z.output<typeof batchLectureSchema>;
export type SyncBatchLecturesPayload = z.output<typeof syncBatchLecturesSchema>;
export type AssignLectureToBatchesPayload = z.output<
  typeof assignLectureToBatchesSchema
>;
