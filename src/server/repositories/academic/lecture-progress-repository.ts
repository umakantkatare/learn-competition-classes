import "server-only";

import { db } from "@/db";
import {
  batchLectures,
  lectureProgress,
} from "@/db/schema/academic-schema";
import { and, eq, sql } from "drizzle-orm";

export type LectureProgress = typeof lectureProgress.$inferSelect;

export class LectureProgressRepository {
  async findByStudentAndBatch(
    studentId: string,
    batchId: string,
  ): Promise<LectureProgress[]> {
    return db
      .select({
        studentId: lectureProgress.studentId,
        batchId: lectureProgress.batchId,
        lectureId: lectureProgress.lectureId,
        duration: lectureProgress.duration,
        lastWatchedPosition: lectureProgress.lastWatchedPosition,
        isCompleted: lectureProgress.isCompleted,
        lastUpdatedAt: lectureProgress.lastUpdatedAt,
      })
      .from(lectureProgress)
      .innerJoin(
        batchLectures,
        and(
          eq(lectureProgress.batchId, batchLectures.batchId),
          eq(lectureProgress.lectureId, batchLectures.lectureId),
        ),
      )
      .where(
        and(
          eq(lectureProgress.studentId, studentId),
          eq(lectureProgress.batchId, batchId),
        ),
      );
  }

  async hasLessonAccess(batchId: string, lectureId: string): Promise<boolean> {
    const [assignedLesson] = await db
      .select({ lectureId: batchLectures.lectureId })
      .from(batchLectures)
      .where(
        and(
          eq(batchLectures.batchId, batchId),
          eq(batchLectures.lectureId, lectureId),
        ),
      )
      .limit(1);

    return Boolean(assignedLesson);
  }

  async save(
    data: Pick<
      LectureProgress,
      | "studentId"
      | "batchId"
      | "lectureId"
      | "duration"
      | "lastWatchedPosition"
      | "isCompleted"
    >,
  ): Promise<LectureProgress> {
    const [savedProgress] = await db
      .insert(lectureProgress)
      .values(data)
      .onConflictDoUpdate({
        target: [
          lectureProgress.studentId,
          lectureProgress.batchId,
          lectureProgress.lectureId,
        ],
        set: {
          duration: sql`excluded.duration`,
          lastWatchedPosition: sql`excluded.last_watched_position`,
          isCompleted: sql`${lectureProgress.isCompleted} OR excluded.is_completed`,
          lastUpdatedAt: new Date(),
        },
      })
      .returning();

    return savedProgress;
  }
}

export const lectureProgressRepository = new LectureProgressRepository();
