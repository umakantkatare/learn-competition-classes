import { db } from "@/db";
import {
  batch,
  batchSubjects,
  batchSubjectTeachers,
  subject,
  teacherProfiles,
} from "@/db/schema/academic-schema";
import { user } from "@/db/schema/auth-schema";
import { and, asc, desc, eq, inArray } from "drizzle-orm";

export type Batch = typeof batch.$inferSelect;
export type NewBatch = typeof batch.$inferInsert;
export type UpdateBatch = Partial<
  Omit<NewBatch, "id" | "createdBy" | "createdAt">
>;

export type DbTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0];
export type DbExecutor = typeof db | DbTransaction;

export type BatchPagination = {
  page?: number;
  limit?: number;
};

export type PaginatedResult<T> = {
  data: T[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
};

export type BatchSubjectTeacherInput = {
  subjectId: string;
  sortOrder: number;
  teacherIds: string[];
};

export class BatchRepository {
  async create(data: NewBatch, executor: DbExecutor = db): Promise<Batch> {
    const [result] = await executor.insert(batch).values(data).returning();
    return result;
  }

  async findAll(executor: DbExecutor = db): Promise<Batch[]> {
    return executor.select().from(batch).orderBy(desc(batch.createdAt));
  }

  async findPaginated(
    { page = 1, limit = 10 }: BatchPagination = {},
    executor: DbExecutor = db,
  ): Promise<PaginatedResult<Batch>> {
    const safePage = Math.max(1, page);
    const safeLimit = Math.max(1, Math.min(100, limit));
    const offset = (safePage - 1) * safeLimit;

    const [data, total] = await Promise.all([
      executor
        .select()
        .from(batch)
        .orderBy(desc(batch.createdAt))
        .limit(safeLimit)
        .offset(offset),
      executor.$count(batch),
    ]);

    return {
      data,
      page: safePage,
      limit: safeLimit,
      total,
      totalPages: Math.ceil(total / safeLimit),
    };
  }

  async findAllPublished(executor: DbExecutor = db): Promise<Batch[]> {
    return executor
      .select()
      .from(batch)
      .where(eq(batch.isPublished, true))
      .orderBy(desc(batch.createdAt));
  }

  async findPublishedPaginated(
    { page = 1, limit = 10 }: BatchPagination = {},
    executor: DbExecutor = db,
  ): Promise<PaginatedResult<Batch>> {
    const safePage = Math.max(1, page);
    const safeLimit = Math.max(1, Math.min(100, limit));
    const offset = (safePage - 1) * safeLimit;
    const condition = eq(batch.isPublished, true);

    const [data, total] = await Promise.all([
      executor
        .select()
        .from(batch)
        .where(condition)
        .orderBy(desc(batch.createdAt))
        .limit(safeLimit)
        .offset(offset),
      executor.$count(batch, condition),
    ]);

    return {
      data,
      page: safePage,
      limit: safeLimit,
      total,
      totalPages: Math.ceil(total / safeLimit),
    };
  }

  async findById(
    id: string,
    executor: DbExecutor = db,
  ): Promise<Batch | undefined> {
    const [result] = await executor
      .select()
      .from(batch)
      .where(eq(batch.id, id))
      .limit(1);

    return result;
  }

  async findPublishedById(
    id: string,
    executor: DbExecutor = db,
  ): Promise<Batch | undefined> {
    const [result] = await executor
      .select()
      .from(batch)
      .where(and(eq(batch.id, id), eq(batch.isPublished, true)))
      .limit(1);

    return result;
  }

  async findBySlug(
    slug: string,
    executor: DbExecutor = db,
  ): Promise<Batch | undefined> {
    const [result] = await executor
      .select()
      .from(batch)
      .where(eq(batch.slug, slug))
      .limit(1);

    return result;
  }

  async findPublishedBySlug(
    slug: string,
    executor: DbExecutor = db,
  ): Promise<Batch | undefined> {
    const [result] = await executor
      .select()
      .from(batch)
      .where(and(eq(batch.slug, slug), eq(batch.isPublished, true)))
      .limit(1);

    return result;
  }

  async findByExaminationId(
    examinationId: string,
    executor: DbExecutor = db,
  ): Promise<Batch[]> {
    return executor
      .select()
      .from(batch)
      .where(eq(batch.examinationId, examinationId))
      .orderBy(desc(batch.createdAt));
  }

  async findPublishedByExaminationId(
    examinationId: string,
    executor: DbExecutor = db,
  ): Promise<Batch[]> {
    return executor
      .select()
      .from(batch)
      .where(
        and(
          eq(batch.examinationId, examinationId),
          eq(batch.isPublished, true),
        ),
      )
      .orderBy(desc(batch.createdAt));
  }

  async update(
    id: string,
    data: UpdateBatch,
    executor: DbExecutor = db,
  ): Promise<Batch | undefined> {
    const updateData: UpdateBatch = { ...data };

    if (data.expiryDate != null) {
      updateData.validityMonths = null;
    } else if (data.validityMonths != null) {
      updateData.expiryDate = null;
    }

    const [result] = await executor
      .update(batch)
      .set(updateData)
      .where(eq(batch.id, id))
      .returning();

    return result;
  }

  async bulkUpdateStatus(
    ids: string[],
    status: Batch["status"],
    executor: DbExecutor = db,
  ): Promise<void> {
    if (ids.length === 0) return;

    await executor
      .update(batch)
      .set({ status })
      .where(inArray(batch.id, ids));
  }

  async publish(
    id: string,
    executor: DbExecutor = db,
  ): Promise<Batch | undefined> {
    const [result] = await executor
      .update(batch)
      .set({ isPublished: true })
      .where(eq(batch.id, id))
      .returning();

    return result;
  }

  async unpublish(
    id: string,
    executor: DbExecutor = db,
  ): Promise<Batch | undefined> {
    const [result] = await executor
      .update(batch)
      .set({ isPublished: false })
      .where(eq(batch.id, id))
      .returning();

    return result;
  }

  async delete(
    id: string,
    executor: DbExecutor = db,
  ): Promise<Batch | undefined> {
    const [result] = await executor
      .delete(batch)
      .where(eq(batch.id, id))
      .returning();

    return result;
  }

  // Batch ke subjects aur unke active teachers sync karne ke liye (inside tx)
  async syncSubjectsAndTeachers(
    batchId: string,
    subjects: BatchSubjectTeacherInput[],
    executor: DbExecutor = db,
  ): Promise<void> {
    // Cascade delete automatically purane batch_subject_teachers bhi clear kar dega
    await executor
      .delete(batchSubjects)
      .where(eq(batchSubjects.batchId, batchId));

    if (subjects.length === 0) return;

    await executor.insert(batchSubjects).values(
      subjects.map((item) => ({
        batchId,
        subjectId: item.subjectId,
        sortOrder: item.sortOrder,
      })),
    );

    const teacherRows = subjects.flatMap((item) =>
      [...new Set(item.teacherIds)].map((teacherId) => ({
        batchId,
        subjectId: item.subjectId,
        teacherId,
        isActive: true,
      })),
    );

    if (teacherRows.length > 0) {
      await executor.insert(batchSubjectTeachers).values(teacherRows);
    }
  }

  // 2 flat queries me multiple batches ke subjects + active teachers fetch karne ke liye
  async findSubjectsAndTeachersByBatchIds(
    batchIds: string[],
    executor: DbExecutor = db,
  ) {
    if (batchIds.length === 0) {
      return { subjectRows: [], teacherRows: [] };
    }

    const [subjectRows, teacherRows] = await Promise.all([
      executor
        .select({
          batchId: batchSubjects.batchId,
          subjectId: subject.id,
          subjectName: subject.name,
          sortOrder: batchSubjects.sortOrder,
        })
        .from(batchSubjects)
        .innerJoin(subject, eq(batchSubjects.subjectId, subject.id))
        .where(inArray(batchSubjects.batchId, batchIds))
        .orderBy(asc(batchSubjects.sortOrder), asc(subject.name)),

      executor
        .select({
          batchId: batchSubjectTeachers.batchId,
          subjectId: batchSubjectTeachers.subjectId,
          teacherId: teacherProfiles.id,
          experienceYears: teacherProfiles.experienceYears,
          qualification: teacherProfiles.qualification,
          bio: teacherProfiles.bio,
          user: {
            id: user.id,
            name: user.name,
            image: user.image,
          },
        })
        .from(batchSubjectTeachers)
        .innerJoin(
          teacherProfiles,
          eq(batchSubjectTeachers.teacherId, teacherProfiles.id),
        )
        .innerJoin(user, eq(teacherProfiles.userId, user.id))
        .where(
          and(
            inArray(batchSubjectTeachers.batchId, batchIds),
            eq(batchSubjectTeachers.isActive, true),
          ),
        ),
    ]);

    return { subjectRows, teacherRows };
  }
}

export const batchRepository = new BatchRepository();