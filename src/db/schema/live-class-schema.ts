import { sql } from "drizzle-orm";
import {
  pgTable,
  text,
  timestamp,
  integer,
  index,
  check,
  uniqueIndex,
} from "drizzle-orm/pg-core";

import {
  attendanceEventTypeEnum,
  liveSessionProviderEnum,
  liveSessionStatusEnum,
  recordingStatusEnum,
} from "./live-class-enums";

import { batch, lecture } from "./academic-schema";
import { user } from "./auth-schema";

export const liveSessions = pgTable(
  "live_sessions",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),

    batchId: text("batch_id")
      .notNull()
      .references(() => batch.id, { onDelete: "restrict" }),

    lectureId: text("lecture_id")
      .notNull()
      .references(() => lecture.id, { onDelete: "restrict" }),

    idempotencyKey: text("idempotency_key"),

    requestFingerprint: text("request_fingerprint"),

    createdBy: text("created_by")
      .notNull()
      .references(() => user.id, {
        onDelete: "restrict",
      }),

    provider: liveSessionProviderEnum("provider").default("ZOOM").notNull(),

    status: liveSessionStatusEnum("status").default("CREATED").notNull(),

    zoomMeetingId: text("zoom_meeting_id"),

    zoomMeetingUuid: text("zoom_meeting_uuid").unique(),

    zoomPasscodeEncrypted: text("zoom_passcode_encrypted"),

    scheduledAt: timestamp("scheduled_at", {
      withTimezone: true,
    }).notNull(),

    startedAt: timestamp("started_at", {
      withTimezone: true,
    }),

    endedAt: timestamp("ended_at", {
      withTimezone: true,
    }),

    durationMinutes: integer("duration_minutes").default(60).notNull(),

    createdAt: timestamp("created_at", {
      withTimezone: true,
    })
      .defaultNow()
      .notNull(),

    updatedAt: timestamp("updated_at", {
      withTimezone: true,
    })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    index("live_sessions_batch_scheduled_at_idx").on(
      table.batchId,
      table.scheduledAt,
    ),

    index("live_sessions_created_by_idx").on(table.createdBy),

    index("live_sessions_zoom_meeting_id_idx").on(table.zoomMeetingId),

    uniqueIndex("live_sessions_idempotency_key_unique_idx")
      .on(table.idempotencyKey)
      .where(sql`${table.idempotencyKey} IS NOT NULL`),

    index("live_sessions_status_idx").on(table.status),

    check("live_sessions_duration_positive", sql`${table.durationMinutes} > 0`),

    check(
      "live_sessions_ended_after_started",
      sql`
        ${table.endedAt} IS NULL
        OR ${table.startedAt} IS NULL
        OR ${table.endedAt} >= ${table.startedAt}
      `,
    ),
  ],
);

export const lectureRecordings = pgTable(
  "lecture_recordings",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),

    liveSessionId: text("live_session_id")
      .notNull()
      .references(() => liveSessions.id, {
        onDelete: "cascade",
      }),

    // Recording identifier returned by Zoom
    zoomRecordingId: text("zoom_recording_id").notNull(),

    // Video identifier returned by Bunny Stream
    bunnyVideoId: text("bunny_video_id"),

    status: recordingStatusEnum("status").default("PROCESSING").notNull(),

    durationSeconds: integer("duration_seconds"),

    publishedAt: timestamp("published_at", {
      withTimezone: true,
    }),

    createdAt: timestamp("created_at", {
      withTimezone: true,
    })
      .defaultNow()
      .notNull(),

    updatedAt: timestamp("updated_at", {
      withTimezone: true,
    })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    uniqueIndex("lecture_recordings_zoom_recording_unique_idx").on(
      table.zoomRecordingId,
    ),

    uniqueIndex("lecture_recordings_bunny_video_unique_idx")
      .on(table.bunnyVideoId)
      .where(sql`${table.bunnyVideoId} IS NOT NULL`),

    index("lecture_recordings_live_session_idx").on(table.liveSessionId),

    index("lecture_recordings_status_idx").on(table.status),

    check(
      "lecture_recordings_duration_positive",
      sql`
        ${table.durationSeconds} IS NULL
        OR ${table.durationSeconds} > 0
      `,
    ),

    check(
      "lecture_recordings_published_status_check",
      sql`
        ${table.status} <> 'PUBLISHED'
        OR (
          ${table.bunnyVideoId} IS NOT NULL
          AND ${table.publishedAt} IS NOT NULL
        )
      `,
    ),
  ],
);

export const zoomMeetingCleanup = pgTable(
  "zoom_meeting_cleanup",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),

    zoomMeetingId: text("zoom_meeting_id").notNull().unique(),

    idempotencyKey: text("idempotency_key").notNull(),

    attemptCount: integer("attempt_count").default(1).notNull(),

    lastAttemptAt: timestamp("last_attempt_at", {
      withTimezone: true,
    })
      .defaultNow()
      .notNull(),

    resolvedAt: timestamp("resolved_at", {
      withTimezone: true,
    }),

    createdAt: timestamp("created_at", {
      withTimezone: true,
    })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("zoom_meeting_cleanup_pending_idx").on(
      table.resolvedAt,
      table.lastAttemptAt,
    ),
  ],
);

export const liveSessionAttendanceEvents = pgTable(
  "live_session_attendance_events",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),

    liveSessionId: text("live_session_id")
      .notNull()
      .references(() => liveSessions.id, {
        onDelete: "cascade",
      }),

    userId: text("user_id").references(() => user.id, {
      onDelete: "set null",
    }),

    // Zoom participant identifier
    zoomParticipantId: text("zoom_participant_id"),

    eventType: attendanceEventTypeEnum("event_type").notNull(),

    occurredAt: timestamp("occurred_at", {
      withTimezone: true,
    }).notNull(),

    // Unique Zoom event ID helps prevent duplicate webhook processing
    zoomEventId: text("zoom_event_id"),

    createdAt: timestamp("created_at", {
      withTimezone: true,
    })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("live_attendance_session_idx").on(table.liveSessionId),

    index("live_attendance_user_idx").on(table.userId),

    index("live_attendance_session_user_idx").on(
      table.liveSessionId,
      table.userId,
    ),

    uniqueIndex("live_attendance_zoom_event_unique_idx")
      .on(table.zoomEventId)
      .where(sql`${table.zoomEventId} is not null`),
  ],
);

// import { sql } from "drizzle-orm";
// import {
//   pgTable,
//   text,
//   timestamp,
//   integer,
//   index,
//   check,
// } from "drizzle-orm/pg-core";
// import {
//   liveSessionProviderEnum,
//   liveSessionStatusEnum,
// } from "./live-class-enums";
// import { lecture } from "./academic-schema";
// import { user } from "./auth-schema";

// export const liveSessions = pgTable(
//   "live_sessions",
//   {
//     id: text("id")
//       .primaryKey()
//       .$defaultFn(() => crypto.randomUUID()),
//     lectureId: text("lecture_id")
//       .notNull()
//       .references(() => lecture.id, { onDelete: "cascade" }),
//     createdBy: text("created_by")
//       .notNull()
//       .references(() => user.id, { onDelete: "restrict" }),
//     provider: liveSessionProviderEnum("provider").notNull().default("ZOOM"),
//     status: liveSessionStatusEnum("status").notNull().default("CREATED"),
//     zoomMeetingId: text("zoom_meeting_id"),
//     zoomMeetingUuid: text("zoom_meeting_uuid").unique(),
//     zoomPasscodeEncrypted: text("zoom_passcode_encrypted"),
//     scheduledAt: timestamp("scheduled_at", { withTimezone: true }),
//     startedAt: timestamp("started_at", { withTimezone: true }),
//     endedAt: timestamp("ended_at", { withTimezone: true }),
//     durationMinutes: integer("duration_minutes"),
//     createdAt: timestamp("created_at", { withTimezone: true })
//       .defaultNow()
//       .notNull(),
//     updatedAt: timestamp("updated_at", { withTimezone: true })
//       .defaultNow()
//       .$onUpdate(() => new Date())
//       .notNull(),
//   },
//   (table) => [
//     index("live_sessions_lecture_id_idx").on(table.lectureId),
//     index("live_sessions_created_by_idx").on(table.createdBy),
//     index("live_sessions_zoom_meeting_id_idx").on(table.zoomMeetingId),
//     index("live_sessions_status_idx").on(table.status),
//     check(
//       "live_sessions_duration_positive",
//       sql`${table.durationMinutes} IS NULL OR ${table.durationMinutes} > 0`,
//     ),
//     check(
//       "live_sessions_ended_after_started",
//       sql`${table.endedAt} IS NULL OR ${table.startedAt} IS NULL OR ${table.endedAt} >= ${table.startedAt}`,
//     ),
//   ],
// );
