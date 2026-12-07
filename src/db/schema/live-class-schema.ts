import { sql } from "drizzle-orm";
import {
  pgTable,
  text,
  timestamp,
  integer,
  index,
  check,
} from "drizzle-orm/pg-core";
import {
  liveSessionProviderEnum,
  liveSessionStatusEnum,
} from "./live-class-enums";
import { lecture } from "./academic-schema";
import { user } from "./auth-schema";

export const liveSessions = pgTable(
  "live_sessions",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    lectureId: text("lecture_id")
      .notNull()
      .references(() => lecture.id, { onDelete: "cascade" }),
    createdBy: text("created_by")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    provider: liveSessionProviderEnum("provider").notNull().default("ZOOM"),
    status: liveSessionStatusEnum("status").notNull().default("CREATED"),
    zoomMeetingId: text("zoom_meeting_id"),
    zoomMeetingUuid: text("zoom_meeting_uuid").unique(),
    zoomPasscodeEncrypted: text("zoom_passcode_encrypted"),
    scheduledAt: timestamp("scheduled_at", { withTimezone: true }),
    startedAt: timestamp("started_at", { withTimezone: true }),
    endedAt: timestamp("ended_at", { withTimezone: true }),
    durationMinutes: integer("duration_minutes"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    index("live_sessions_lecture_id_idx").on(table.lectureId),
    index("live_sessions_created_by_idx").on(table.createdBy),
    index("live_sessions_zoom_meeting_id_idx").on(table.zoomMeetingId),
    index("live_sessions_status_idx").on(table.status),
    check(
      "live_sessions_duration_positive",
      sql`${table.durationMinutes} IS NULL OR ${table.durationMinutes} > 0`,
    ),
    check(
      "live_sessions_ended_after_started",
      sql`${table.endedAt} IS NULL OR ${table.startedAt} IS NULL OR ${table.endedAt} >= ${table.startedAt}`,
    ),
  ],
);
