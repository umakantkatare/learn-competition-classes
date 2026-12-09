import { db } from "@/db";
import {
  batchLectures,
  lecture,
  teacherProfiles,
} from "@/db/schema/academic-schema";
import { user } from "@/db/schema/auth-schema";
import { asc, eq, inArray } from "drizzle-orm";

export type Lecture = typeof lecture.$inferSelect;
export type NewLecture = typeof lecture.$inferInsert;
export type UpdateLecture = Partial<Omit<NewLecture, "id" | "createdAt">>;

export type DbTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0];
export type DbExecutor = typeof db | DbTransaction;

export class LectureRepository {
  async create(data: NewLecture, executor: DbExecutor = db): Promise<Lecture> {
    const [result] = await executor.insert(lecture).values(data).returning();
    return result;
  }

  async findById(
    id: string,
    executor: DbExecutor = db,
  ): Promise<Lecture | undefined> {
    const [result] = await executor
      .select()
      .from(lecture)
      .where(eq(lecture.id, id))
      .limit(1);

    return result;
  }

  async findManyByIds(
    ids: string[],
    executor: DbExecutor = db,
  ): Promise<Lecture[]> {
    if (ids.length === 0) return [];

    return executor
      .select()
      .from(lecture)
      .where(inArray(lecture.id, ids));
  }

  // Chapter ke saare lectures teacher info ke saath (1 query, zero N+1)
  async findByChapterId(chapterId: string, executor: DbExecutor = db) {
    return executor
      .select({
        lecture,
        teacher: {
          id: teacherProfiles.id,
          name: user.name,
          image: user.image,
        },
      })
      .from(lecture)
      .innerJoin(teacherProfiles, eq(lecture.teacherId, teacherProfiles.id))
      .innerJoin(user, eq(teacherProfiles.userId, user.id))
      .where(eq(lecture.chapterId, chapterId))
      .orderBy(asc(lecture.createdAt));
  }

  // Batch ke saare lectures (via batch_lectures, 1 query, zero N+1)
  async findByBatchId(batchId: string, executor: DbExecutor = db) {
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

  async update(
    id: string,
    data: UpdateLecture,
    executor: DbExecutor = db,
  ): Promise<Lecture | undefined> {
    const [result] = await executor
      .update(lecture)
      .set(data)
      .where(eq(lecture.id, id))
      .returning();

    return result;
  }

  async delete(
    id: string,
    executor: DbExecutor = db,
  ): Promise<Lecture | undefined> {
    const [result] = await executor
      .delete(lecture)
      .where(eq(lecture.id, id))
      .returning();

    return result;
  }
}

export const lectureRepository = new LectureRepository();