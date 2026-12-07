import { z } from "zod";
import { lectureStatusEnum, lectureTypeEnum } from "@/db/schema/academic-enums";

export const lectureTypeSchema = z.enum(lectureTypeEnum.enumValues);
export const lectureStatusSchema = z.enum(lectureStatusEnum.enumValues);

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

const optionalDurationSchema = z.preprocess(
  (value) => (value === "" ? null : value),
  z.coerce
    .number()
    .int("Duration must be a whole number")
    .positive("Duration must be greater than 0")
    .max(600, "Duration cannot exceed 600 minutes")
    .nullable()
    .optional(),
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
  status: lectureStatusSchema,
  scheduledAt: optionalDateSchema,
  durationMinutes: optionalDurationSchema,
  isFreeDemo: z.boolean(),
  recordingUrl: optionalUrlSchema("Invalid lecture recording URL"),
  classNotesPdfUrl: optionalUrlSchema("Invalid class notes PDF URL"),
  dppPdfUrl: optionalUrlSchema("Invalid DPP PDF URL"),
});

export const createLectureSchema = baseLectureSchema
  .extend({
    lectureType: lectureTypeSchema.default("LIVE"),
    status: lectureStatusSchema.default("UPCOMING"),
    isFreeDemo: z.boolean().default(false),
  })
  .strict()
  .refine((data) => !(data.lectureType === "LIVE" && !data.scheduledAt), {
    message: "Scheduled date/time is required for LIVE lectures",
    path: ["scheduledAt"],
  });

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

    if (data.lectureType === "LIVE" && !data.scheduledAt) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Scheduled date/time is required for LIVE lectures",
        path: ["scheduledAt"],
      });
    }

    if (data.scheduledAt === null && data.lectureType !== "VOD") {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Cannot remove scheduledAt unless lectureType is VOD",
        path: ["scheduledAt"],
      });
    }
  });

export type CreateLectureInput = z.input<typeof createLectureSchema>;
export type CreateLecturePayload = z.output<typeof createLectureSchema>;
export type UpdateLectureInput = z.input<typeof updateLectureSchema>;
export type UpdateLecturePayload = z.output<typeof updateLectureSchema>;
