import { z } from "zod";
import { lectureTypeEnum } from "@/db/schema/academic-enums";

export const lectureTypeSchema = z.enum(lectureTypeEnum.enumValues);

const idSchema = z.string().trim().uuid("Invalid ID");

const optionalUrlSchema = (message: string) =>
  z.preprocess(
    (value) => (value === "" ? null : value),
    z.string().trim().url(message).nullable().optional(),
  );

const optionalDateSchema = z.preprocess(
  (value) => (value === "" ? null : value),
  z.coerce.date().nullable().optional(),
);

const baseLectureSchema = z.object({
  title: z
    .string()
    .trim()
    .min(3, "Lecture title must be at least 3 characters")
    .max(200, "Lecture title cannot exceed 200 characters"),
  subjectId: idSchema,
  chapterId: idSchema,
  teacherId: idSchema,
  lectureType: lectureTypeSchema,
  isFreeDemo: z.boolean(),
  classNotesPdfUrl: optionalUrlSchema("Invalid class notes PDF URL"),
  dppPdfUrl: optionalUrlSchema("Invalid DPP PDF URL"),
});

export const createLectureSchema = baseLectureSchema
  .extend({
    lectureType: lectureTypeSchema.default("LIVE"),
    isFreeDemo: z.boolean().default(false),
  })
  .strict();

export const createScheduledLectureSchema = createLectureSchema
  .pick({
    title: true,
    subjectId: true,
    chapterId: true,
  })
  .extend({
    batchId: idSchema,
    teacherId: idSchema,
  })
  .strict();

export const updateLectureSchema = baseLectureSchema
  .partial()
  .strict()
  .superRefine((data, ctx) => {
    if (Object.keys(data).length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "At least one field must be provided for update",
      });
    }

  });

export type CreateLectureInput = z.input<typeof createLectureSchema>;
export type CreateLecturePayload = z.output<typeof createLectureSchema>;
export type CreateScheduledLectureInput = z.output<
  typeof createScheduledLectureSchema
>;
export type UpdateLectureInput = z.input<typeof updateLectureSchema>;
export type UpdateLecturePayload = z.output<typeof updateLectureSchema>;
