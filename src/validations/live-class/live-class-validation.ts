import { z } from "zod";
import {
  attendanceEventTypeEnum,
  liveSessionProviderEnum,
  liveSessionStatusEnum,
  recordingStatusEnum,
} from "@/db/schema/live-class-enums";

export const liveSessionProviderSchema = z.enum(
  liveSessionProviderEnum.enumValues,
);
export const liveSessionStatusSchema = z.enum(
  liveSessionStatusEnum.enumValues,
);
export const recordingStatusSchema = z.enum(recordingStatusEnum.enumValues);
export const attendanceEventTypeSchema = z.enum(
  attendanceEventTypeEnum.enumValues,
);

const requiredTextSchema = z.string().trim().min(1);
const optionalNullableTextSchema = z.preprocess(
  (value) => (value === "" ? null : value),
  z.string().trim().min(1).nullable().optional(),
);

export const createLiveSessionSchema = z
  .object({
    batchId: requiredTextSchema,
    lectureId: requiredTextSchema,
    provider: liveSessionProviderSchema.default("ZOOM"),
    scheduledAt: z.coerce.date(),
    durationMinutes: z.coerce.number().int().positive().default(60),
  })
  .strict();

export const updateLiveSessionSchema = z
  .object({
    scheduledAt: z.coerce.date().optional(),
    durationMinutes: z.coerce.number().int().positive().max(1440).optional(),
  })
  .strict()
  .refine(
    (value) => value.scheduledAt !== undefined || value.durationMinutes !== undefined,
    { message: "At least one editable field is required." },
  );

export const createLectureRecordingSchema = z
  .object({
    liveSessionId: requiredTextSchema,
    zoomRecordingId: requiredTextSchema,
  })
  .strict();

export const createLiveSessionAttendanceEventSchema = z
  .object({
    liveSessionId: requiredTextSchema,
    userId: optionalNullableTextSchema,
    zoomParticipantId: optionalNullableTextSchema,
    eventType: attendanceEventTypeSchema,
    occurredAt: z.coerce.date(),
    zoomEventId: optionalNullableTextSchema,
  })
  .strict();

export type CreateLiveSessionInput = z.input<typeof createLiveSessionSchema>;
export type CreateLiveSessionOutput = z.output<typeof createLiveSessionSchema>;
export type CreateLectureRecordingInput = z.input<
  typeof createLectureRecordingSchema
>;
export type CreateLectureRecordingOutput = z.output<
  typeof createLectureRecordingSchema
>;
export type CreateLiveSessionAttendanceEventInput = z.input<
  typeof createLiveSessionAttendanceEventSchema
>;
export type CreateLiveSessionAttendanceEventOutput = z.output<
  typeof createLiveSessionAttendanceEventSchema
>;
