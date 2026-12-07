import { db } from "@/db";
import { examCategory, examination } from "@/db/schema/academic-schema";
import { and, asc, desc, eq } from "drizzle-orm";

export type Examination = typeof examination.$inferSelect;
export type NewExamination = typeof examination.$inferInsert;
export type UpdateExamination = Partial<
  Omit<NewExamination, "id" | "createdAt">
>;

export class ExaminationRepository {
  async create(data: NewExamination): Promise<Examination> {
    const [result] = await db.insert(examination).values(data).returning();
    return result;
  }

  async getAllExaminations() {
    return db
      .select({
        id: examination.id,
        name: examination.name,
        slug: examination.slug,
        isActive: examination.isActive,
        categoryId: examCategory.id,
        categoryName: examCategory.name,
        categorySlug: examCategory.slug,
        createdAt: examination.createdAt,
      })
      .from(examination)
      .innerJoin(examCategory, eq(examination.categoryId, examCategory.id))
      .orderBy(desc(examination.createdAt));
  }

  async findById(id: string): Promise<Examination | undefined> {
    const [result] = await db
      .select()
      .from(examination)
      .where(eq(examination.id, id))
      .limit(1);

    return result;
  }

  async findBySlug(slug: string): Promise<Examination | undefined> {
    const [result] = await db
      .select()
      .from(examination)
      .where(eq(examination.slug, slug))
      .limit(1);

    return result;
  }

  async findByCategory(categoryId: string): Promise<Examination[]> {
    return db
      .select()
      .from(examination)
      .where(eq(examination.categoryId, categoryId))
      .orderBy(asc(examination.name));
  }

  async findActiveByCategory(categoryId: string): Promise<Examination[]> {
    return db
      .select()
      .from(examination)
      .where(
        and(
          eq(examination.categoryId, categoryId),
          eq(examination.isActive, true),
        ),
      )
      .orderBy(asc(examination.name));
  }

  async update(
    id: string,
    data: UpdateExamination,
  ): Promise<Examination | undefined> {
    const [result] = await db
      .update(examination)
      .set(data)
      .where(eq(examination.id, id))
      .returning();

    return result;
  }

  async deactivate(id: string): Promise<Examination | undefined> {
    const [result] = await db
      .update(examination)
      .set({ isActive: false })
      .where(eq(examination.id, id))
      .returning();

    return result;
  }
}