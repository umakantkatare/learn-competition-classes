CREATE TYPE "batch_medium" AS ENUM('HINDI', 'ENGLISH', 'HINGLISH');--> statement-breakpoint
CREATE TYPE "batch_status" AS ENUM('UPCOMING', 'ONGOING', 'COMPLETED');--> statement-breakpoint
CREATE TYPE "enrollment_status" AS ENUM('ACTIVE', 'EXPIRED', 'REFUNDED');--> statement-breakpoint
CREATE TYPE "lecture_type" AS ENUM('LIVE', 'VOD');--> statement-breakpoint
CREATE TYPE "order_status" AS ENUM('PENDING', 'PAID', 'FAILED', 'CANCELLED');--> statement-breakpoint
CREATE TYPE "payment_method" AS ENUM('UPI', 'CARD', 'NETBANKING', 'WALLET', 'EMI', 'OTHER');--> statement-breakpoint
CREATE TYPE "payment_status" AS ENUM('SUCCESS', 'FAILED', 'PENDING', 'REFUNDED');--> statement-breakpoint
CREATE TYPE "user_role" AS ENUM('admin', 'manager', 'teacher', 'student');--> statement-breakpoint
CREATE TYPE "attendance_event_type" AS ENUM('JOINED', 'LEFT');--> statement-breakpoint
CREATE TYPE "live_session_provider" AS ENUM('ZOOM');--> statement-breakpoint
CREATE TYPE "live_session_status" AS ENUM('CREATED', 'LIVE', 'ENDED', 'CANCELLED', 'FAILED');--> statement-breakpoint
CREATE TYPE "recording_status" AS ENUM('PROCESSING', 'AVAILABLE', 'PUBLISHED', 'FAILED', 'DELETED');--> statement-breakpoint
CREATE TYPE "webhook_event_status" AS ENUM('PROCESSING', 'PROCESSED', 'FAILED');--> statement-breakpoint
CREATE TABLE "batch" (
	"id" text PRIMARY KEY,
	"examination_id" text NOT NULL,
	"created_by" text NOT NULL,
	"title" text NOT NULL,
	"slug" text NOT NULL UNIQUE,
	"description" text NOT NULL,
	"features" text[] DEFAULT '{}'::text[] NOT NULL,
	"thumbnail" text NOT NULL,
	"thumbnail_file_id" text,
	"preview_video" text,
	"preview_video_file_id" text,
	"original_price" numeric(10,2) NOT NULL,
	"discount_price" numeric(10,2) NOT NULL,
	"is_free" boolean DEFAULT false NOT NULL,
	"start_date" timestamp with time zone NOT NULL,
	"expiry_date" timestamp with time zone,
	"validity_months" integer,
	"medium" "batch_medium" DEFAULT 'HINGLISH'::"batch_medium" NOT NULL,
	"status" "batch_status" DEFAULT 'UPCOMING'::"batch_status" NOT NULL,
	"is_published" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "batch_schedule_xor_check" CHECK (("expiry_date" IS NOT NULL) <> ("validity_months" IS NOT NULL)),
	CONSTRAINT "batch_validity_positive_check" CHECK ("validity_months" IS NULL OR "validity_months" > 0),
	CONSTRAINT "batch_expiry_after_start_check" CHECK ("expiry_date" IS NULL OR "expiry_date" > "start_date"),
	CONSTRAINT "batch_price_valid_check" CHECK ("original_price" >= 0 AND "discount_price" >= 0 AND "discount_price" <= "original_price"),
	CONSTRAINT "batch_free_price_check" CHECK (NOT "is_free" OR "discount_price" = 0)
);
--> statement-breakpoint
CREATE TABLE "batch_chapters" (
	"batch_id" text,
	"subject_id" text NOT NULL,
	"chapter_id" text,
	CONSTRAINT "batch_chapters_pkey" PRIMARY KEY("batch_id","chapter_id")
);
--> statement-breakpoint
CREATE TABLE "batch_lectures" (
	"batch_id" text,
	"subject_id" text NOT NULL,
	"teacher_id" text NOT NULL,
	"lecture_id" text,
	CONSTRAINT "batch_lectures_pkey" PRIMARY KEY("batch_id","lecture_id")
);
--> statement-breakpoint
CREATE TABLE "batch_subject_teachers" (
	"batch_id" text,
	"subject_id" text,
	"teacher_id" text,
	"is_active" boolean DEFAULT true NOT NULL,
	"assigned_at" timestamp with time zone DEFAULT now() NOT NULL,
	"unassigned_at" timestamp with time zone,
	CONSTRAINT "batch_subject_teachers_pkey" PRIMARY KEY("batch_id","subject_id","teacher_id"),
	CONSTRAINT "batch_subject_teachers_assignment_status_check" CHECK (
        (
          "is_active" = true
          AND "unassigned_at" IS NULL
        )
        OR
        (
          "is_active" = false
          AND "unassigned_at" IS NOT NULL
        )
      ),
	CONSTRAINT "batch_subject_teachers_unassigned_after_assigned_check" CHECK (
        "unassigned_at" IS NULL
        OR "unassigned_at" >= "assigned_at"
      )
);
--> statement-breakpoint
CREATE TABLE "batch_subjects" (
	"batch_id" text,
	"subject_id" text,
	"sort_order" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "batch_subjects_pkey" PRIMARY KEY("batch_id","subject_id")
);
--> statement-breakpoint
CREATE TABLE "chapter" (
	"id" text PRIMARY KEY,
	"subject_id" text NOT NULL,
	"title" text NOT NULL,
	"sort_order" integer DEFAULT 1 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "enrollment" (
	"id" text PRIMARY KEY,
	"user_id" text NOT NULL,
	"batch_id" text NOT NULL,
	"order_id" text,
	"status" "enrollment_status" DEFAULT 'ACTIVE'::"enrollment_status" NOT NULL,
	"enrolled_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "enrollment_expiry_after_enrolled_check" CHECK (
        "expires_at" IS NULL
        OR "expires_at" > "enrolled_at"
      )
);
--> statement-breakpoint
CREATE TABLE "exam_category" (
	"id" text PRIMARY KEY,
	"name" text NOT NULL UNIQUE,
	"slug" text NOT NULL UNIQUE,
	"logo" text,
	"logo_file_id" text,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "examination" (
	"id" text PRIMARY KEY,
	"name" text NOT NULL,
	"slug" text NOT NULL UNIQUE,
	"category_id" text NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "lecture" (
	"id" text PRIMARY KEY,
	"title" text NOT NULL,
	"subject_id" text NOT NULL,
	"chapter_id" text NOT NULL,
	"teacher_id" text NOT NULL,
	"lecture_type" "lecture_type" DEFAULT 'LIVE'::"lecture_type" NOT NULL,
	"is_free_demo" boolean DEFAULT false NOT NULL,
	"class_notes_pdf_url" text,
	"dpp_pdf_url" text,
	"recording_url" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "lecture_progress" (
	"student_id" text,
	"batch_id" text,
	"lecture_id" text,
	"duration" real NOT NULL,
	"last_watched_position" real DEFAULT 0 NOT NULL,
	"is_completed" boolean DEFAULT false NOT NULL,
	"last_updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "lecture_progress_pkey" PRIMARY KEY("student_id","batch_id","lecture_id"),
	CONSTRAINT "lecture_progress_positions_valid" CHECK (
        "duration" > 0
        AND "last_watched_position" >= 0
        AND "last_watched_position" <= "duration"
      )
);
--> statement-breakpoint
CREATE TABLE "manager_profiles" (
	"id" text PRIMARY KEY,
	"user_id" text NOT NULL UNIQUE,
	"employee_code" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "manager_employee_code_not_blank" CHECK (
        length(btrim("employee_code")) > 0
        AND "employee_code" = btrim("employee_code")
      )
);
--> statement-breakpoint
CREATE TABLE "orders" (
	"id" text PRIMARY KEY,
	"user_id" text NOT NULL,
	"batch_id" text NOT NULL,
	"amount" numeric(10,2) NOT NULL,
	"status" "order_status" DEFAULT 'PENDING'::"order_status" NOT NULL,
	"razorpay_order_id" text UNIQUE,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "orders_amount_non_negative" CHECK ("amount" >= 0)
);
--> statement-breakpoint
CREATE TABLE "payments" (
	"id" text PRIMARY KEY,
	"order_id" text NOT NULL,
	"user_id" text NOT NULL,
	"razorpay_payment_id" text UNIQUE,
	"razorpay_signature" text,
	"amount" numeric(10,2) NOT NULL,
	"payment_method" "payment_method",
	"status" "payment_status" DEFAULT 'PENDING'::"payment_status" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "payments_amount_non_negative" CHECK ("amount" >= 0)
);
--> statement-breakpoint
CREATE TABLE "student_profiles" (
	"id" text PRIMARY KEY,
	"user_id" text NOT NULL UNIQUE,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "subject" (
	"id" text PRIMARY KEY,
	"name" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "subject_name_not_blank" CHECK (length(btrim("name")) > 0 AND "name" = btrim("name"))
);
--> statement-breakpoint
CREATE TABLE "teacher_profiles" (
	"id" text PRIMARY KEY,
	"user_id" text NOT NULL UNIQUE,
	"experience_years" integer DEFAULT 1 NOT NULL,
	"qualification" text,
	"bio" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "teacher_experience_non_negative" CHECK ("experience_years" >= 0)
);
--> statement-breakpoint
CREATE TABLE "teacher_subjects" (
	"teacher_id" text,
	"subject_id" text,
	CONSTRAINT "teacher_subjects_pkey" PRIMARY KEY("teacher_id","subject_id")
);
--> statement-breakpoint
CREATE TABLE "account" (
	"id" text PRIMARY KEY,
	"account_id" text NOT NULL,
	"provider_id" text NOT NULL,
	"user_id" text NOT NULL,
	"access_token" text,
	"refresh_token" text,
	"id_token" text,
	"access_token_expires_at" timestamp with time zone,
	"refresh_token_expires_at" timestamp with time zone,
	"scope" text,
	"password" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "rate_limit" (
	"id" text PRIMARY KEY,
	"key" text NOT NULL UNIQUE,
	"count" integer DEFAULT 0 NOT NULL,
	"last_request" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "session" (
	"id" text PRIMARY KEY,
	"expires_at" timestamp with time zone NOT NULL,
	"token" text NOT NULL UNIQUE,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"ip_address" text,
	"user_agent" text,
	"user_id" text NOT NULL,
	"impersonated_by" text
);
--> statement-breakpoint
CREATE TABLE "user" (
	"id" text PRIMARY KEY,
	"name" text NOT NULL,
	"email" text NOT NULL UNIQUE,
	"email_verified" boolean DEFAULT false NOT NULL,
	"avatar" text,
	"avatar_file_id" text,
	"role" "user_role" DEFAULT 'student'::"user_role" NOT NULL,
	"banned" boolean DEFAULT false,
	"ban_reason" text,
	"ban_expires" timestamp with time zone,
	"phone_number" text UNIQUE,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "verification" (
	"id" text PRIMARY KEY,
	"identifier" text NOT NULL,
	"value" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "lecture_recordings" (
	"id" text PRIMARY KEY,
	"live_session_id" text NOT NULL,
	"zoom_recording_id" text NOT NULL,
	"bunny_video_id" text,
	"status" "recording_status" DEFAULT 'PROCESSING'::"recording_status" NOT NULL,
	"duration_seconds" integer,
	"published_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "lecture_recordings_duration_positive" CHECK (
        "duration_seconds" IS NULL
        OR "duration_seconds" > 0
      ),
	CONSTRAINT "lecture_recordings_published_status_check" CHECK (
        "status" <> 'PUBLISHED'
        OR (
          "bunny_video_id" IS NOT NULL
          AND "published_at" IS NOT NULL
        )
      )
);
--> statement-breakpoint
CREATE TABLE "live_session_attendance_events" (
	"id" text PRIMARY KEY,
	"live_session_id" text NOT NULL,
	"user_id" text,
	"zoom_participant_id" text,
	"event_type" "attendance_event_type" NOT NULL,
	"occurred_at" timestamp with time zone NOT NULL,
	"zoom_event_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "live_sessions" (
	"id" text PRIMARY KEY,
	"batch_id" text NOT NULL,
	"lecture_id" text NOT NULL,
	"idempotency_key" text,
	"request_fingerprint" text,
	"created_by" text NOT NULL,
	"provider" "live_session_provider" DEFAULT 'ZOOM'::"live_session_provider" NOT NULL,
	"status" "live_session_status" DEFAULT 'CREATED'::"live_session_status" NOT NULL,
	"zoom_meeting_id" text,
	"zoom_meeting_uuid" text UNIQUE,
	"zoom_passcode_encrypted" text,
	"scheduled_at" timestamp with time zone NOT NULL,
	"started_at" timestamp with time zone,
	"ended_at" timestamp with time zone,
	"duration_minutes" integer DEFAULT 60 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "live_sessions_duration_positive" CHECK ("duration_minutes" > 0),
	CONSTRAINT "live_sessions_ended_after_started" CHECK (
        "ended_at" IS NULL
        OR "started_at" IS NULL
        OR "ended_at" >= "started_at"
      )
);
--> statement-breakpoint
CREATE TABLE "zoom_meeting_cleanup" (
	"id" text PRIMARY KEY,
	"zoom_meeting_id" text NOT NULL UNIQUE,
	"idempotency_key" text NOT NULL,
	"attempt_count" integer DEFAULT 1 NOT NULL,
	"last_attempt_at" timestamp with time zone DEFAULT now() NOT NULL,
	"resolved_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "webhook_events" (
	"id" text PRIMARY KEY,
	"event_id" text NOT NULL,
	"event_type" text NOT NULL,
	"status" "webhook_event_status" DEFAULT 'PROCESSING'::"webhook_event_status" NOT NULL,
	"payload" jsonb,
	"attempts" integer DEFAULT 1 NOT NULL,
	"error_message" text,
	"received_at" timestamp DEFAULT now() NOT NULL,
	"processed_at" timestamp,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "batch_examinationId_idx" ON "batch" ("examination_id");--> statement-breakpoint
CREATE INDEX "batch_createdBy_idx" ON "batch" ("created_by");--> statement-breakpoint
CREATE UNIQUE INDEX "batch_chapters_batch_subject_chapter_unique" ON "batch_chapters" ("batch_id","subject_id","chapter_id");--> statement-breakpoint
CREATE INDEX "batch_chapters_batch_subject_idx" ON "batch_chapters" ("batch_id","subject_id");--> statement-breakpoint
CREATE INDEX "batch_chapters_chapterId_idx" ON "batch_chapters" ("chapter_id");--> statement-breakpoint
CREATE INDEX "batch_lectures_lectureId_idx" ON "batch_lectures" ("lecture_id");--> statement-breakpoint
CREATE INDEX "batch_lectures_subjectId_idx" ON "batch_lectures" ("subject_id");--> statement-breakpoint
CREATE INDEX "batch_lectures_teacherId_idx" ON "batch_lectures" ("teacher_id");--> statement-breakpoint
CREATE INDEX "batch_subject_teachers_teacherId_idx" ON "batch_subject_teachers" ("teacher_id");--> statement-breakpoint
CREATE INDEX "batch_subject_teachers_subjectId_idx" ON "batch_subject_teachers" ("subject_id");--> statement-breakpoint
CREATE INDEX "batch_subjects_subjectId_idx" ON "batch_subjects" ("subject_id");--> statement-breakpoint
CREATE INDEX "chapter_subjectId_idx" ON "chapter" ("subject_id");--> statement-breakpoint
CREATE UNIQUE INDEX "chapter_id_subjectId_unique_idx" ON "chapter" ("id","subject_id");--> statement-breakpoint
CREATE INDEX "enrollment_user_batch_idx" ON "enrollment" ("user_id","batch_id");--> statement-breakpoint
CREATE UNIQUE INDEX "enrollment_user_batch_active_unique_idx" ON "enrollment" ("user_id","batch_id") WHERE "status" = 'ACTIVE';--> statement-breakpoint
CREATE INDEX "enrollment_batchId_idx" ON "enrollment" ("batch_id");--> statement-breakpoint
CREATE INDEX "enrollment_orderId_idx" ON "enrollment" ("order_id");--> statement-breakpoint
CREATE INDEX "examination_categoryId_idx" ON "examination" ("category_id");--> statement-breakpoint
CREATE INDEX "lecture_subjectId_idx" ON "lecture" ("subject_id");--> statement-breakpoint
CREATE INDEX "lecture_chapterId_idx" ON "lecture" ("chapter_id");--> statement-breakpoint
CREATE INDEX "lecture_teacherId_idx" ON "lecture" ("teacher_id");--> statement-breakpoint
CREATE UNIQUE INDEX "lecture_id_subject_teacher_unique_idx" ON "lecture" ("id","subject_id","teacher_id");--> statement-breakpoint
CREATE UNIQUE INDEX "manager_employee_code_unique" ON "manager_profiles" (lower("employee_code"));--> statement-breakpoint
CREATE INDEX "orders_userId_idx" ON "orders" ("user_id");--> statement-breakpoint
CREATE INDEX "orders_batchId_idx" ON "orders" ("batch_id");--> statement-breakpoint
CREATE INDEX "payments_orderId_idx" ON "payments" ("order_id");--> statement-breakpoint
CREATE INDEX "payments_userId_idx" ON "payments" ("user_id");--> statement-breakpoint
CREATE INDEX "payments_status_idx" ON "payments" ("status");--> statement-breakpoint
CREATE UNIQUE INDEX "subject_name_unique" ON "subject" (lower(btrim("name")));--> statement-breakpoint
CREATE INDEX "teacher_subjects_subjectId_idx" ON "teacher_subjects" ("subject_id");--> statement-breakpoint
CREATE INDEX "account_userId_idx" ON "account" ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "account_provider_account_idx" ON "account" ("provider_id","account_id");--> statement-breakpoint
CREATE INDEX "session_userId_idx" ON "session" ("user_id");--> statement-breakpoint
CREATE INDEX "verification_identifier_idx" ON "verification" ("identifier");--> statement-breakpoint
CREATE INDEX "verification_expiresAt_idx" ON "verification" ("expires_at");--> statement-breakpoint
CREATE UNIQUE INDEX "lecture_recordings_zoom_recording_unique_idx" ON "lecture_recordings" ("zoom_recording_id");--> statement-breakpoint
CREATE UNIQUE INDEX "lecture_recordings_bunny_video_unique_idx" ON "lecture_recordings" ("bunny_video_id") WHERE "bunny_video_id" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "lecture_recordings_live_session_idx" ON "lecture_recordings" ("live_session_id");--> statement-breakpoint
CREATE INDEX "lecture_recordings_status_idx" ON "lecture_recordings" ("status");--> statement-breakpoint
CREATE INDEX "live_attendance_session_idx" ON "live_session_attendance_events" ("live_session_id");--> statement-breakpoint
CREATE INDEX "live_attendance_user_idx" ON "live_session_attendance_events" ("user_id");--> statement-breakpoint
CREATE INDEX "live_attendance_session_user_idx" ON "live_session_attendance_events" ("live_session_id","user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "live_attendance_zoom_event_unique_idx" ON "live_session_attendance_events" ("zoom_event_id") WHERE "zoom_event_id" is not null;--> statement-breakpoint
CREATE INDEX "live_sessions_batch_scheduled_at_idx" ON "live_sessions" ("batch_id","scheduled_at");--> statement-breakpoint
CREATE INDEX "live_sessions_created_by_idx" ON "live_sessions" ("created_by");--> statement-breakpoint
CREATE INDEX "live_sessions_zoom_meeting_id_idx" ON "live_sessions" ("zoom_meeting_id");--> statement-breakpoint
CREATE UNIQUE INDEX "live_sessions_idempotency_key_unique_idx" ON "live_sessions" ("idempotency_key") WHERE "idempotency_key" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "live_sessions_status_idx" ON "live_sessions" ("status");--> statement-breakpoint
CREATE INDEX "zoom_meeting_cleanup_pending_idx" ON "zoom_meeting_cleanup" ("resolved_at","last_attempt_at");--> statement-breakpoint
CREATE UNIQUE INDEX "webhook_events_event_id_unique" ON "webhook_events" ("event_id");--> statement-breakpoint
CREATE INDEX "webhook_events_status_idx" ON "webhook_events" ("status");--> statement-breakpoint
CREATE INDEX "webhook_events_received_at_idx" ON "webhook_events" ("received_at");--> statement-breakpoint
ALTER TABLE "batch" ADD CONSTRAINT "batch_examination_id_examination_id_fkey" FOREIGN KEY ("examination_id") REFERENCES "examination"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "batch" ADD CONSTRAINT "batch_created_by_user_id_fkey" FOREIGN KEY ("created_by") REFERENCES "user"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "batch_chapters" ADD CONSTRAINT "batch_chapters_batch_subject_fk" FOREIGN KEY ("batch_id","subject_id") REFERENCES "batch_subjects"("batch_id","subject_id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "batch_chapters" ADD CONSTRAINT "batch_chapters_chapter_subject_fk" FOREIGN KEY ("chapter_id","subject_id") REFERENCES "chapter"("id","subject_id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "batch_lectures" ADD CONSTRAINT "batch_lectures_batch_subject_fk" FOREIGN KEY ("batch_id","subject_id") REFERENCES "batch_subjects"("batch_id","subject_id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "batch_lectures" ADD CONSTRAINT "batch_lectures_batch_subject_teacher_fk" FOREIGN KEY ("batch_id","subject_id","teacher_id") REFERENCES "batch_subject_teachers"("batch_id","subject_id","teacher_id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "batch_lectures" ADD CONSTRAINT "batch_lectures_lecture_subject_teacher_fk" FOREIGN KEY ("lecture_id","subject_id","teacher_id") REFERENCES "lecture"("id","subject_id","teacher_id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "batch_subject_teachers" ADD CONSTRAINT "batch_subject_teachers_batch_id_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "batch"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "batch_subject_teachers" ADD CONSTRAINT "batch_subject_teachers_subject_id_subject_id_fkey" FOREIGN KEY ("subject_id") REFERENCES "subject"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "batch_subject_teachers" ADD CONSTRAINT "batch_subject_teachers_teacher_id_teacher_profiles_id_fkey" FOREIGN KEY ("teacher_id") REFERENCES "teacher_profiles"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "batch_subject_teachers" ADD CONSTRAINT "batch_subject_teachers_batch_subject_fk" FOREIGN KEY ("batch_id","subject_id") REFERENCES "batch_subjects"("batch_id","subject_id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "batch_subject_teachers" ADD CONSTRAINT "batch_subject_teachers_teacher_subject_fk" FOREIGN KEY ("teacher_id","subject_id") REFERENCES "teacher_subjects"("teacher_id","subject_id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "batch_subjects" ADD CONSTRAINT "batch_subjects_batch_id_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "batch"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "batch_subjects" ADD CONSTRAINT "batch_subjects_subject_id_subject_id_fkey" FOREIGN KEY ("subject_id") REFERENCES "subject"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "chapter" ADD CONSTRAINT "chapter_subject_id_subject_id_fkey" FOREIGN KEY ("subject_id") REFERENCES "subject"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "enrollment" ADD CONSTRAINT "enrollment_user_id_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "enrollment" ADD CONSTRAINT "enrollment_batch_id_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "batch"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "enrollment" ADD CONSTRAINT "enrollment_order_id_orders_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "examination" ADD CONSTRAINT "examination_category_id_exam_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "exam_category"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "lecture" ADD CONSTRAINT "lecture_teacher_id_teacher_profiles_id_fkey" FOREIGN KEY ("teacher_id") REFERENCES "teacher_profiles"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "lecture" ADD CONSTRAINT "lecture_chapter_subject_fk" FOREIGN KEY ("chapter_id","subject_id") REFERENCES "chapter"("id","subject_id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "lecture_progress" ADD CONSTRAINT "lecture_progress_student_id_user_id_fkey" FOREIGN KEY ("student_id") REFERENCES "user"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "lecture_progress" ADD CONSTRAINT "lecture_progress_batch_lecture_fk" FOREIGN KEY ("batch_id","lecture_id") REFERENCES "batch_lectures"("batch_id","lecture_id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "manager_profiles" ADD CONSTRAINT "manager_profiles_user_id_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "orders_user_id_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "orders_batch_id_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "batch"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_order_id_orders_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_user_id_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "student_profiles" ADD CONSTRAINT "student_profiles_user_id_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "teacher_profiles" ADD CONSTRAINT "teacher_profiles_user_id_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "teacher_subjects" ADD CONSTRAINT "teacher_subjects_teacher_id_teacher_profiles_id_fkey" FOREIGN KEY ("teacher_id") REFERENCES "teacher_profiles"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "teacher_subjects" ADD CONSTRAINT "teacher_subjects_subject_id_subject_id_fkey" FOREIGN KEY ("subject_id") REFERENCES "subject"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "account" ADD CONSTRAINT "account_user_id_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "session" ADD CONSTRAINT "session_user_id_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "lecture_recordings" ADD CONSTRAINT "lecture_recordings_live_session_id_live_sessions_id_fkey" FOREIGN KEY ("live_session_id") REFERENCES "live_sessions"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "live_session_attendance_events" ADD CONSTRAINT "live_session_attendance_events_gBB0Nhdn8Zse_fkey" FOREIGN KEY ("live_session_id") REFERENCES "live_sessions"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "live_session_attendance_events" ADD CONSTRAINT "live_session_attendance_events_user_id_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "live_sessions" ADD CONSTRAINT "live_sessions_batch_id_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "batch"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "live_sessions" ADD CONSTRAINT "live_sessions_lecture_id_lecture_id_fkey" FOREIGN KEY ("lecture_id") REFERENCES "lecture"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "live_sessions" ADD CONSTRAINT "live_sessions_created_by_user_id_fkey" FOREIGN KEY ("created_by") REFERENCES "user"("id") ON DELETE RESTRICT;