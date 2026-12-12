CREATE TABLE "lecture_progress" (
	"student_id" text NOT NULL,
	"batch_id" text NOT NULL,
	"lecture_id" text NOT NULL,
	"duration" real NOT NULL,
	"last_watched_position" real DEFAULT 0 NOT NULL,
	"is_completed" boolean DEFAULT false NOT NULL,
	"last_updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "lecture_progress_student_id_batch_id_lecture_id_pk" PRIMARY KEY("student_id","batch_id","lecture_id"),
	CONSTRAINT "lecture_progress_student_id_user_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."user"("id") ON DELETE cascade,
	CONSTRAINT "lecture_progress_batch_lecture_fk" FOREIGN KEY ("batch_id","lecture_id") REFERENCES "public"."batch_lectures"("batch_id","lecture_id") ON DELETE cascade,
	CONSTRAINT "lecture_progress_positions_valid" CHECK (
		"duration" > 0
		AND "last_watched_position" >= 0
		AND "last_watched_position" <= "duration"
	)
);
