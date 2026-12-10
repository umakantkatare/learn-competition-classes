import { db } from "@/db";
import {
  batchChapters,
  chapter,
} from "@/db/schema/academic-schema";
import { and, asc, eq, gt, max, sql } from "drizzle-orm";

export type Chapter = typeof chapter.$inferSelect;
export type NewChapter = typeof chapter.$inferInsert;
export type UpdateChapter = Partial<Omit<NewChapter, "id" | "createdAt">>;

export type DbTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0];
export type DbExecutor = typeof db | DbTransaction;

export class ChapterRepository {
  async getNextSortOrder(
    subjectId: string,
    executor: DbExecutor = db,
  ): Promise<number> {
    const [result] = await executor
      .select({ maxSortOrder: max(chapter.sortOrder) })
      .from(chapter)
      .where(eq(chapter.subjectId, subjectId));

    return (result?.maxSortOrder ?? 0) + 1;
  }

  async create(data: NewChapter, executor: DbExecutor = db): Promise<Chapter> {
    const [created] = await executor.insert(chapter).values(data).returning();
    return created;
  }

  async findById(
    id: string,
    executor: DbExecutor = db,
  ): Promise<Chapter | undefined> {
    const [result] = await executor
      .select()
      .from(chapter)
      .where(eq(chapter.id, id))
      .limit(1);

    return result;
  }

  async findBySubjectId(
    subjectId: string,
    executor: DbExecutor = db,
  ): Promise<Chapter[]> {
    return executor
      .select()
      .from(chapter)
      .where(eq(chapter.subjectId, subjectId))
      .orderBy(asc(chapter.sortOrder));
  }

  async findByBatchAndSubject(
    batchId: string,
    subjectId: string,
    executor: DbExecutor = db,
  ): Promise<Chapter[]> {
    const rows = await executor
      .select({ chapter })
      .from(batchChapters)
      .innerJoin(chapter, eq(batchChapters.chapterId, chapter.id))
      .where(
        and(
          eq(batchChapters.batchId, batchId),
          eq(batchChapters.subjectId, subjectId),
          eq(chapter.subjectId, subjectId),
        ),
      )
      .orderBy(asc(chapter.sortOrder));

    return rows.map(({ chapter: item }) => item);
  }

  async associateWithBatch(
    batchId: string,
    subjectId: string,
    chapterId: string,
    executor: DbExecutor = db,
  ): Promise<boolean> {
    const [association] = await executor
      .insert(batchChapters)
      .values({ batchId, subjectId, chapterId })
      .onConflictDoNothing({
        target: [batchChapters.batchId, batchChapters.chapterId],
      })
      .returning();

    return Boolean(association);
  }

  async isAssociatedWithBatch(
    batchId: string,
    subjectId: string,
    chapterId: string,
    executor: DbExecutor = db,
  ): Promise<boolean> {
    const [association] = await executor
      .select({ chapterId: batchChapters.chapterId })
      .from(batchChapters)
      .where(
        and(
          eq(batchChapters.batchId, batchId),
          eq(batchChapters.subjectId, subjectId),
          eq(batchChapters.chapterId, chapterId),
        ),
      )
      .limit(1);

    return Boolean(association);
  }

  async update(
    id: string,
    data: UpdateChapter,
    executor: DbExecutor = db,
  ): Promise<Chapter | undefined> {
    const [result] = await executor
      .update(chapter)
      .set(data)
      .where(eq(chapter.id, id))
      .returning();

    return result;
  }

  async delete(
    id: string,
    executor: DbExecutor = db,
  ): Promise<Chapter | undefined> {
    const [deleted] = await executor
      .delete(chapter)
      .where(eq(chapter.id, id))
      .returning();

    return deleted;
  }

  async decrementSortOrderAfter(
    subjectId: string,
    deletedSortOrder: number,
    executor: DbExecutor = db,
  ): Promise<void> {
    await executor
      .update(chapter)
      .set({
        sortOrder: sql`${chapter.sortOrder} - 1`,
      })
      .where(
        and(
          eq(chapter.subjectId, subjectId),
          gt(chapter.sortOrder, deletedSortOrder),
        ),
      );
  }
}

export const chapterRepository = new ChapterRepository();