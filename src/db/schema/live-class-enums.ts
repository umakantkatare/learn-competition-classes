import { pgEnum } from "drizzle-orm/pg-core";

export const liveSessionProviderEnum = pgEnum(
  "live_session_provider",
  ["ZOOM"],
);

export const liveSessionStatusEnum = pgEnum(
  "live_session_status",
  ["CREATED", "LIVE", "ENDED", "CANCELLED", "FAILED"],
);

export const recordingStatusEnum = pgEnum(
  "recording_status",
  ["PROCESSING", "AVAILABLE", "PUBLISHED", "FAILED", "DELETED"],
);

export const attendanceEventTypeEnum = pgEnum(
  "attendance_event_type",
  ["JOINED", "LEFT"],
);

// import { pgEnum } from "drizzle-orm/pg-core";

// export const liveSessionProviderEnum = pgEnum("live_session_provider", [
//   "ZOOM",
// ]);

// export const liveSessionStatusEnum = pgEnum("live_session_status", [
//   "CREATED",
//   "LIVE",
//   "ENDED",
//   "CANCELLED",
//   "FAILED",
// ]);

// export const recordingStatusEnum = pgEnum("recording_status", [
//   "PROCESSING",
//   "AVAILABLE",
//   "PUBLISHED",
//   "FAILED",
//   "DELETED",
// ]);

// export const attendanceEventTypeEnum = pgEnum("attendance_event_type", [
//   "JOINED",
//   "LEFT",
// ]);
