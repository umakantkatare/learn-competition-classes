import { db } from "@/db";
import {
  batch,
  batchLectures,
  chapter,
  subject,
  batchSubjectTeachers,
  enrollment,
  lecture,
  teacherProfiles,
} from "@/db/schema/academic-schema";
import { liveSessions } from "@/db/schema/live-class-schema";
import { user } from "@/db/schema/auth-schema";
import { and, desc, eq, ne, or, gt, isNull, inArray } from "drizzle-orm";

export type LiveSession = typeof liveSessions.$inferSelect;
export type NewLiveSession = typeof liveSessions.$inferInsert;
export type UpdateLiveSession = Partial<
  Pick<
    NewLiveSession,
    "scheduledAt" | "durationMinutes" | "status" | "startedAt" | "endedAt"
  >
>;
export type LiveSessionDetails = LiveSession & {
  batchName: string;
  subjectName: string;
  chapterTitle: string;
  lectureTitle: string;
  teacherName: string;
  teacherProfileId: string | null;
  teacherUserId: string | null;
};

export type DbTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0];
export type DbExecutor = typeof db | DbTransaction;

export class LiveSessionRepository {
  async findLectureAssignedToBatch(
    batchId: string,
    lectureId: string,
    executor: DbExecutor = db,
  ): Promise<typeof lecture.$inferSelect | undefined> {
    const [result] = await executor
      .select({ lecture })
      .from(batchLectures)
      .innerJoin(
        lecture,
        and(
          eq(batchLectures.lectureId, lecture.id),
          eq(batchLectures.subjectId, lecture.subjectId),
          eq(batchLectures.teacherId, lecture.teacherId),
        ),
      )
      .where(
        and(
          eq(batchLectures.batchId, batchId),
          eq(batchLectures.lectureId, lectureId),
        ),
      )
      .limit(1);

    return result?.lecture;
  }

  async hasActiveTeacherAssignment(
    batchId: string,
    lectureId: string,
    teacherProfileId: string,
    executor: DbExecutor = db,
  ): Promise<boolean> {
    const [result] = await executor
      .select({ teacherId: batchSubjectTeachers.teacherId })
      .from(batchSubjectTeachers)
      .innerJoin(
        batchLectures,
        and(
          eq(batchSubjectTeachers.batchId, batchLectures.batchId),
          eq(batchSubjectTeachers.subjectId, batchLectures.subjectId),
          eq(batchSubjectTeachers.teacherId, batchLectures.teacherId),
        ),
      )
      .where(
        and(
          eq(batchLectures.batchId, batchId),
          eq(batchLectures.lectureId, lectureId),
          eq(batchSubjectTeachers.teacherId, teacherProfileId),
          eq(batchSubjectTeachers.isActive, true),
        ),
      )
      .limit(1);

    return result !== undefined;
  }

  async findDuplicateSchedule(
    batchId: string,
    lectureId: string,
    scheduledAt: Date,
    excludeId?: string,
    executor: DbExecutor = db,
  ): Promise<LiveSession | undefined> {
    const [result] = await executor
      .select()
      .from(liveSessions)
      .where(
        and(
          eq(liveSessions.batchId, batchId),
          eq(liveSessions.lectureId, lectureId),
          eq(liveSessions.scheduledAt, scheduledAt),
          ne(liveSessions.status, "CANCELLED"),
          excludeId ? ne(liveSessions.id, excludeId) : undefined,
        ),
      )
      .limit(1);

    return result;
  }

  async create(
    data: NewLiveSession,
    executor: DbExecutor = db,
  ): Promise<LiveSession> {
    const [result] = await executor
      .insert(liveSessions)
      .values(data)
      .returning();

    return result;
  }

  async findById(
    id: string,
    executor: DbExecutor = db,
  ): Promise<LiveSession | undefined> {
    const [result] = await executor
      .select()
      .from(liveSessions)
      .where(eq(liveSessions.id, id))
      .limit(1);

    return result;
  }

  private mapDetails(
    rows: {
      session: LiveSession;
      batchName: string | null;
      subjectName: string | null;
      chapterTitle: string | null;
      lectureTitle: string | null;
      teacherName: string | null;
      teacherProfileId: string | null;
      teacherUserId: string | null;
    }[],
  ): LiveSessionDetails[] {
    return rows.map((row) => ({
      ...row.session,
      batchName: row.batchName?.trim() || "Unknown batch",
      subjectName: row.subjectName?.trim() || "Unknown subject",
      chapterTitle: row.chapterTitle?.trim() || "Unassigned chapter",
      lectureTitle: row.lectureTitle?.trim() || "Untitled lecture",
      teacherName: row.teacherName?.trim() || "Unknown teacher",
      teacherProfileId: row.teacherProfileId,
      teacherUserId: row.teacherUserId,
    }));
  }

  async findDetailsById(
    id: string,
    executor: DbExecutor = db,
  ): Promise<LiveSessionDetails | undefined> {
    const rows = await executor
      .select({
        session: liveSessions,
        batchName: batch.title,
        subjectName: subject.name,
        chapterTitle: chapter.title,
        lectureTitle: lecture.title,
        teacherName: user.name,
        teacherProfileId: teacherProfiles.id,
        teacherUserId: user.id,
      })
      .from(liveSessions)
      .leftJoin(batch, eq(liveSessions.batchId, batch.id))
      .leftJoin(
        batchLectures,
        and(
          eq(liveSessions.batchId, batchLectures.batchId),
          eq(liveSessions.lectureId, batchLectures.lectureId),
        ),
      )
      .leftJoin(lecture, eq(batchLectures.lectureId, lecture.id))
      .leftJoin(subject, eq(lecture.subjectId, subject.id))
      .leftJoin(
        chapter,
        and(
          eq(lecture.chapterId, chapter.id),
          eq(lecture.subjectId, chapter.subjectId),
        ),
      )
      .leftJoin(
        teacherProfiles,
        eq(batchLectures.teacherId, teacherProfiles.id),
      )
      .leftJoin(user, eq(teacherProfiles.userId, user.id))
      .where(eq(liveSessions.id, id))
      .limit(1);

    return this.mapDetails(rows)[0];
  }

  async findAllDetails(
    executor: DbExecutor = db,
  ): Promise<LiveSessionDetails[]> {
    const rows = await executor
      .select({
        session: liveSessions,
        batchName: batch.title,
        subjectName: subject.name,
        chapterTitle: chapter.title,
        lectureTitle: lecture.title,
        teacherName: user.name,
        teacherProfileId: teacherProfiles.id,
        teacherUserId: user.id,
      })
      .from(liveSessions)
      .leftJoin(batch, eq(liveSessions.batchId, batch.id))
      .leftJoin(
        batchLectures,
        and(
          eq(liveSessions.batchId, batchLectures.batchId),
          eq(liveSessions.lectureId, batchLectures.lectureId),
        ),
      )
      .leftJoin(lecture, eq(batchLectures.lectureId, lecture.id))
      .leftJoin(subject, eq(lecture.subjectId, subject.id))
      .leftJoin(
        chapter,
        and(
          eq(lecture.chapterId, chapter.id),
          eq(lecture.subjectId, chapter.subjectId),
        ),
      )
      .leftJoin(
        teacherProfiles,
        eq(batchLectures.teacherId, teacherProfiles.id),
      )
      .leftJoin(user, eq(teacherProfiles.userId, user.id))
      .orderBy(desc(liveSessions.scheduledAt));

    return this.mapDetails(rows);
  }

  async findDetailsByIds(
    ids: string[],
    executor: DbExecutor = db,
  ): Promise<LiveSessionDetails[]> {
    if (ids.length === 0) return [];

    const rows = await executor
      .select({
        session: liveSessions,
        batchName: batch.title,
        subjectName: subject.name,
        chapterTitle: chapter.title,
        lectureTitle: lecture.title,
        teacherName: user.name,
        teacherProfileId: teacherProfiles.id,
        teacherUserId: user.id,
      })
      .from(liveSessions)
      .leftJoin(batch, eq(liveSessions.batchId, batch.id))
      .leftJoin(
        batchLectures,
        and(
          eq(liveSessions.batchId, batchLectures.batchId),
          eq(liveSessions.lectureId, batchLectures.lectureId),
        ),
      )
      .leftJoin(lecture, eq(batchLectures.lectureId, lecture.id))
      .leftJoin(subject, eq(lecture.subjectId, subject.id))
      .leftJoin(
        chapter,
        and(
          eq(lecture.chapterId, chapter.id),
          eq(lecture.subjectId, chapter.subjectId),
        ),
      )
      .leftJoin(
        teacherProfiles,
        eq(batchLectures.teacherId, teacherProfiles.id),
      )
      .leftJoin(user, eq(teacherProfiles.userId, user.id))
      .where(inArray(liveSessions.id, ids))
      .orderBy(desc(liveSessions.scheduledAt));

    return this.mapDetails(rows);
  }

  async update(
    id: string,
    data: UpdateLiveSession,
    executor: DbExecutor = db,
  ): Promise<LiveSession | undefined> {
    const [result] = await executor
      .update(liveSessions)
      .set(data)
      .where(eq(liveSessions.id, id))
      .returning();

    return result;
  }

  async cancel(
    id: string,
    executor: DbExecutor = db,
  ): Promise<LiveSession | undefined> {
    const [result] = await executor
      .update(liveSessions)
      .set({ status: "CANCELLED" })
      .where(eq(liveSessions.id, id))
      .returning();

    return result;
  }

  async updateIfCreated(
    id: string,
    data: UpdateLiveSession,
    executor: DbExecutor = db,
  ): Promise<LiveSession | undefined> {
    const [result] = await executor
      .update(liveSessions)
      .set(data)
      .where(and(eq(liveSessions.id, id), eq(liveSessions.status, "CREATED")))
      .returning();
    return result;
  }

  async startIfCreated(
    id: string,
    startedAt: Date,
    executor: DbExecutor = db,
  ): Promise<LiveSession | undefined> {
    const [result] = await executor
      .update(liveSessions)
      .set({ status: "LIVE", startedAt })
      .where(and(eq(liveSessions.id, id), eq(liveSessions.status, "CREATED")))
      .returning();
    return result;
  }

  async endIfLive(
    id: string,
    endedAt: Date,
    executor: DbExecutor = db,
  ): Promise<LiveSession | undefined> {
    const [result] = await executor
      .update(liveSessions)
      .set({ status: "ENDED", endedAt })
      .where(and(eq(liveSessions.id, id), eq(liveSessions.status, "LIVE")))
      .returning();
    return result;
  }

  async cancelIfCancellable(
    id: string,
    executor: DbExecutor = db,
  ): Promise<LiveSession | undefined> {
    const [result] = await executor
      .update(liveSessions)
      .set({ status: "CANCELLED" })
      .where(
        and(
          eq(liveSessions.id, id),
          ne(liveSessions.status, "CANCELLED"),
          ne(liveSessions.status, "ENDED"),
        ),
      )
      .returning();
    return result;
  }

  async findAll(executor: DbExecutor = db): Promise<LiveSession[]> {
    return executor
      .select()
      .from(liveSessions)
      .orderBy(desc(liveSessions.scheduledAt));
  }

  async findForTeacher(
    teacherProfileId: string,
    executor: DbExecutor = db,
  ): Promise<LiveSession[]> {
    return executor
      .select({ session: liveSessions })
      .from(liveSessions)
      .innerJoin(
        batchLectures,
        and(
          eq(liveSessions.batchId, batchLectures.batchId),
          eq(liveSessions.lectureId, batchLectures.lectureId),
        ),
      )
      .where(eq(batchLectures.teacherId, teacherProfileId))
      .orderBy(desc(liveSessions.scheduledAt))
      .then((rows) => rows.map((row) => row.session));
  }

  async findForStudent(
    userId: string,
    executor: DbExecutor = db,
  ): Promise<LiveSession[]> {
    const now = new Date();
    return executor
      .select({ session: liveSessions })
      .from(liveSessions)
      .innerJoin(
        enrollment,
        eq(liveSessions.batchId, enrollment.batchId),
      )
      .where(
        and(
          eq(enrollment.userId, userId),
          eq(enrollment.status, "ACTIVE"),
          or(
            isNull(enrollment.expiresAt),
            gt(enrollment.expiresAt, now),
          ),
        ),
      )
      .orderBy(desc(liveSessions.scheduledAt))
      .then((rows) => rows.map((row) => row.session));
  }

  async findSessionTeacher(
    sessionId: string,
    executor: DbExecutor = db,
  ): Promise<{ teacherProfileId: string; teacherUserId: string } | undefined> {
    const [result] = await executor
      .select({
        teacherProfileId: teacherProfiles.id,
        teacherUserId: teacherProfiles.userId,
      })
      .from(liveSessions)
      .innerJoin(
        batchLectures,
        and(
          eq(liveSessions.batchId, batchLectures.batchId),
          eq(liveSessions.lectureId, batchLectures.lectureId),
        ),
      )
      .innerJoin(
        teacherProfiles,
        eq(batchLectures.teacherId, teacherProfiles.id),
      )
      .where(eq(liveSessions.id, sessionId))
      .limit(1);

    return result;
  }

  async hasActiveEnrollment(
    userId: string,
    batchId: string,
    executor: DbExecutor = db,
  ): Promise<boolean> {
    const [result] = await executor
      .select({ id: enrollment.id })
      .from(enrollment)
      .where(
        and(
          eq(enrollment.userId, userId),
          eq(enrollment.batchId, batchId),
          eq(enrollment.status, "ACTIVE"),
          or(isNull(enrollment.expiresAt), gt(enrollment.expiresAt, new Date())),
        ),
      )
      .limit(1);

    return result !== undefined;
  }
}

export const liveSessionRepository = new LiveSessionRepository();
