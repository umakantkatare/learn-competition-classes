CREATE TABLE "batch_chapters" (
	"batch_id" text NOT NULL,
	"subject_id" text NOT NULL,
	"chapter_id" text NOT NULL,
	CONSTRAINT "batch_chapters_batch_id_chapter_id_pk" PRIMARY KEY("batch_id","chapter_id"),
	CONSTRAINT "batch_chapters_batch_subject_fk" FOREIGN KEY ("batch_id","subject_id") REFERENCES "public"."batch_subjects"("batch_id","subject_id") ON DELETE cascade,
	CONSTRAINT "batch_chapters_chapter_subject_fk" FOREIGN KEY ("chapter_id","subject_id") REFERENCES "public"."chapter"("id","subject_id") ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX "batch_chapters_batch_subject_idx" ON "batch_chapters" USING btree ("batch_id","subject_id");
--> statement-breakpoint
CREATE INDEX "batch_chapters_chapterId_idx" ON "batch_chapters" USING btree ("chapter_id");
--> statement-breakpoint
INSERT INTO "batch_chapters" ("batch_id", "subject_id", "chapter_id")
SELECT DISTINCT batch_lectures."batch_id", batch_lectures."subject_id", lecture."chapter_id"
FROM "batch_lectures"
INNER JOIN "lecture" ON "lecture"."id" = batch_lectures."lecture_id"
ON CONFLICT ("batch_id", "chapter_id") DO NOTHING;
