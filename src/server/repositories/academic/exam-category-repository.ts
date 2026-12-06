import { db } from "@/db";
import { examCategory } from "@/db/schema/academic-schema";
import { asc, desc, eq } from "drizzle-orm";

export type ExamCategory = typeof examCategory.$inferSelect;
export type NewExamCategory = typeof examCategory.$inferInsert;
export type UpdateExamCategory = Partial<
  Omit<NewExamCategory, "id" | "createdAt">
>;

export class ExamCategoryRepository {
  async create(data: NewExamCategory): Promise<ExamCategory> {
    const [result] = await db.insert(examCategory).values(data).returning();
    return result;
  }

  async findById(id: string): Promise<ExamCategory | undefined> {
    const [result] = await db
      .select()
      .from(examCategory)
      .where(eq(examCategory.id, id))
      .limit(1);

    return result;
  }

  async findBySlug(slug: string): Promise<ExamCategory | undefined> {
    const [result] = await db
      .select()
      .from(examCategory)
      .where(eq(examCategory.slug, slug))
      .limit(1);

    return result;
  }

  async findAllCategories(): Promise<ExamCategory[]> {
    return db.select().from(examCategory).orderBy(desc(examCategory.createdAt));
  }

  async findAllActive(): Promise<ExamCategory[]> {
    return db
      .select()
      .from(examCategory)
      .where(eq(examCategory.isActive, true))
      .orderBy(asc(examCategory.name));
  }

  async update(
    id: string,
    data: UpdateExamCategory,
  ): Promise<ExamCategory | undefined> {
    const [result] = await db
      .update(examCategory)
      .set(data)
      .where(eq(examCategory.id, id))
      .returning();

    return result;
  }

  async deactivate(id: string): Promise<ExamCategory | undefined> {
    const [result] = await db
      .update(examCategory)
      .set({ isActive: false })
      .where(eq(examCategory.id, id))
      .returning();

    return result;
  }
}
