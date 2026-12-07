import { db } from "@/db";
import { chapter } from "@/db/schema/academic-schema";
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