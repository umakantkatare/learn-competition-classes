import { db } from "@/db";
import {
  batch,
  batchChapters,
  batchLectures,
  batchSubjects,
  batchSubjectTeachers,
  chapter,
  lecture,
  subject,
  teacherProfiles,
} from "@/db/schema/academic-schema";
import {
  lectureRecordings,
  liveSessions,
} from "@/db/schema/live-class-schema";
import { user } from "@/db/schema/auth-schema";
import {
  and,
  asc,
  desc,
  eq,
  exists,
  isNotNull,
  notExists,
  notInArray,
  or,
  sql,
} from "drizzle-orm";

export type BatchLecture = typeof batchLectures.$inferSelect;
export type NewBatchLecture = typeof batchLectures.$inferInsert;

export type DbTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0];
export type DbExecutor = typeof db | DbTransaction;

export class BatchLectureRepository {
  async create(
    data: NewBatchLecture,
    executor: DbExecutor = db,
  ): Promise<BatchLecture> {
    const [result] = await executor
      .insert(batchLectures)
      .values(data)
      .returning();

    return result;
  }

  // Bulk insert (duplicates automatically ignore honge)
  async createMany(
    data: NewBatchLecture[],
    executor: DbExecutor = db,
  ): Promise<BatchLecture[]> {
    if (data.length === 0) return [];

    return executor
      .insert(batchLectures)
      .values(data)
      .onConflictDoNothing({
        target: [batchLectures.batchId, batchLectures.lectureId],
      })
      .returning();
  }

  // Batch ke saare lectures + teacher info (1 query, zero N+1)
  async findLecturesByBatchId(batchId: string, executor: DbExecutor = db) {
    return executor
      .select({
        lecture,
        teacher: {
          id: teacherProfiles.id,
          name: user.name,
          image: user.image,
        },
      })
      .from(batchLectures)
      .innerJoin(lecture, eq(batchLectures.lectureId, lecture.id))
      .innerJoin(teacherProfiles, eq(lecture.teacherId, teacherProfiles.id))
      .innerJoin(user, eq(teacherProfiles.userId, user.id))
      .where(eq(batchLectures.batchId, batchId))
      .orderBy(asc(lecture.createdAt));
  }

  async findPlayableLecturesByBatchId(
    batchId: string,
    executor: DbExecutor = db,
  ) {
    const liveSessionForLecture = executor
      .select({ id: liveSessions.id })
      .from(liveSessions)
      .where(
        and(
          eq(liveSessions.batchId, batchId),
          eq(liveSessions.lectureId, lecture.id),
        ),
      );

    const publishedBunnyVideoForLecture = executor
      .select({ bunnyVideoId: lectureRecordings.bunnyVideoId })
      .from(lectureRecordings)
      .innerJoin(
        liveSessions,
        eq(lectureRecordings.liveSessionId, liveSessions.id),
      )
      .where(
        and(
          eq(liveSessions.batchId, batchId),
          eq(liveSessions.lectureId, lecture.id),
          eq(lectureRecordings.status, "PUBLISHED"),
          isNotNull(lectureRecordings.bunnyVideoId),
          isNotNull(lectureRecordings.publishedAt),
        ),
      )
      .orderBy(
        desc(lectureRecordings.publishedAt),
        desc(lectureRecordings.createdAt),
      )
      .limit(1);

    return executor
      .select({
        lecture,
        bunnyVideoId: sql<string | null>`(${publishedBunnyVideoForLecture})`,
        teacher: {
          id: teacherProfiles.id,
          name: user.name,
          image: user.image,
        },
      })
      .from(batchLectures)
      .innerJoin(lecture, eq(batchLectures.lectureId, lecture.id))
      .innerJoin(teacherProfiles, eq(lecture.teacherId, teacherProfiles.id))
      .innerJoin(user, eq(teacherProfiles.userId, user.id))
      .where(
        and(
          eq(batchLectures.batchId, batchId),
          or(
            notExists(liveSessionForLecture),
            exists(publishedBunnyVideoForLecture),
          ),
        ),
      )
      .orderBy(asc(lecture.createdAt));
  }

  async findPublishedBunnyVideoForLesson(
    batchId: string,
    lectureId: string,
    executor: DbExecutor = db,
  ): Promise<string | null> {
    const [recording] = await executor
      .select({
        bunnyVideoId: lectureRecordings.bunnyVideoId,
      })
      .from(batchLectures)
      .innerJoin(
        liveSessions,
        and(
          eq(liveSessions.batchId, batchLectures.batchId),
          eq(liveSessions.lectureId, batchLectures.lectureId),
        ),
      )
      .innerJoin(
        lectureRecordings,
        eq(lectureRecordings.liveSessionId, liveSessions.id),
      )
      .where(
        and(
          eq(batchLectures.batchId, batchId),
          eq(batchLectures.lectureId, lectureId),
          eq(lectureRecordings.status, "PUBLISHED"),
          isNotNull(lectureRecordings.bunnyVideoId),
          isNotNull(lectureRecordings.publishedAt),
        ),
      )
      .orderBy(
        desc(lectureRecordings.publishedAt),
        desc(lectureRecordings.createdAt),
      )
      .limit(1);

    return recording?.bunnyVideoId ?? null;
  }

  async findScheduleOptionsByBatchId(
    batchId: string,
    executor: DbExecutor = db,
  ) {
    return executor
      .select({
        subjectId: subject.id,
        subjectName: subject.name,
        subjectSortOrder: batchSubjects.sortOrder,
        chapterId: chapter.id,
        chapterTitle: chapter.title,
        chapterSortOrder: chapter.sortOrder,
        lectureId: lecture.id,
        lectureTitle: lecture.title,
        lectureType: lecture.lectureType,
        assignedLectureId: batchLectures.lectureId,
        teacherName: user.name,
        teacherAssignmentActive: batchSubjectTeachers.isActive,
      })
      .from(batchSubjects)
      .innerJoin(subject, eq(batchSubjects.subjectId, subject.id))
      .leftJoin(
        batchChapters,
        and(
          eq(batchSubjects.batchId, batchChapters.batchId),
          eq(batchSubjects.subjectId, batchChapters.subjectId),
        ),
      )
      .leftJoin(
        chapter,
        and(
          eq(batchChapters.chapterId, chapter.id),
          eq(batchChapters.subjectId, chapter.subjectId),
        ),
      )
      .leftJoin(
        lecture,
        and(
          eq(subject.id, lecture.subjectId),
          eq(chapter.id, lecture.chapterId),
        ),
      )
      .leftJoin(
        batchLectures,
        and(
          eq(batchSubjects.batchId, batchLectures.batchId),
          eq(batchSubjects.subjectId, batchLectures.subjectId),
          eq(batchLectures.lectureId, lecture.id),
          eq(batchLectures.subjectId, lecture.subjectId),
          eq(batchLectures.teacherId, lecture.teacherId),
        ),
      )
      .leftJoin(
        batchSubjectTeachers,
        and(
          eq(batchLectures.batchId, batchSubjectTeachers.batchId),
          eq(batchLectures.subjectId, batchSubjectTeachers.subjectId),
          eq(batchLectures.teacherId, batchSubjectTeachers.teacherId),
        ),
      )
      .leftJoin(
        teacherProfiles,
        eq(batchSubjectTeachers.teacherId, teacherProfiles.id),
      )
      .leftJoin(user, eq(teacherProfiles.userId, user.id))
      .where(eq(batchSubjects.batchId, batchId))
      .orderBy(
        asc(batchSubjects.sortOrder),
        asc(subject.name),
        asc(chapter.sortOrder),
        asc(chapter.title),
        asc(lecture.createdAt),
      );
  }

  // Ek lecture kis-kis batch me assigned hai (1 query, zero N+1)
  async findBatchesByLectureId(lectureId: string, executor: DbExecutor = db) {
    return executor
      .select({
        id: batch.id,
        title: batch.title,
        slug: batch.slug,
        status: batch.status,
        isPublished: batch.isPublished,
      })
      .from(batchLectures)
      .innerJoin(batch, eq(batchLectures.batchId, batch.id))
      .where(eq(batchLectures.lectureId, lectureId))
      .orderBy(desc(batch.createdAt));
  }

  async delete(
    batchId: string,
    lectureId: string,
    executor: DbExecutor = db,
  ): Promise<BatchLecture | undefined> {
    const [result] = await executor
      .delete(batchLectures)
      .where(
        and(
          eq(batchLectures.batchId, batchId),
          eq(batchLectures.lectureId, lectureId),
        ),
      )
      .returning();

    return result;
  }

  async deleteByBatchId(
    batchId: string,
    executor: DbExecutor = db,
  ): Promise<BatchLecture[]> {
    return executor
      .delete(batchLectures)
      .where(eq(batchLectures.batchId, batchId))
      .returning();
  }

  // Sync ke liye: jo lectures nayi list me nahi hain unko remove karo
  async deleteByBatchExcept(
    batchId: string,
    keepLectureIds: string[],
    executor: DbExecutor = db,
  ): Promise<void> {
    const condition =
      keepLectureIds.length > 0
        ? and(
            eq(batchLectures.batchId, batchId),
            notInArray(batchLectures.lectureId, keepLectureIds),
          )
        : eq(batchLectures.batchId, batchId);

    await executor.delete(batchLectures).where(condition);
  }
}

export const batchLectureRepository = new BatchLectureRepository();