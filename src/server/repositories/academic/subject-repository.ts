import { db } from "@/db";
import { batchSubjects, subject } from "@/db/schema/academic-schema";
import { asc, eq, inArray } from "drizzle-orm";

export type Subject = typeof subject.$inferSelect;
export type NewSubject = typeof subject.$inferInsert;
export type UpdateSubject = Pick<NewSubject, "name">;

export type DbTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0];
export type DbExecutor = typeof db | DbTransaction;

export class SubjectRepository {
  async create(data: NewSubject, executor: DbExecutor = db): Promise<Subject> {
    const [result] = await executor.insert(subject).values(data).returning();
    return result;
  }

  async findById(
    id: string,
    executor: DbExecutor = db,
  ): Promise<Subject | undefined> {
    const [result] = await executor
      .select()
      .from(subject)
      .where(eq(subject.id, id))
      .limit(1);

    return result;
  }

  async findManyByIds(
    ids: string[],
    executor: DbExecutor = db,
  ): Promise<Subject[]> {
    if (ids.length === 0) return [];

    return executor
      .select()
      .from(subject)
      .where(inArray(subject.id, ids))
      .orderBy(asc(subject.name));
  }

  async findAll(executor: DbExecutor = db): Promise<Subject[]> {
    return executor.select().from(subject).orderBy(asc(subject.name));
  }

  // Single join query via batch_subjects (zero N+1)
  async findByBatchId(batchId: string, executor: DbExecutor = db) {
    return executor
      .select({
        id: subject.id,
        name: subject.name,
        sortOrder: batchSubjects.sortOrder,
        createdAt: subject.createdAt,
      })
      .from(batchSubjects)
      .innerJoin(subject, eq(batchSubjects.subjectId, subject.id))
      .where(eq(batchSubjects.batchId, batchId))
      .orderBy(asc(batchSubjects.sortOrder), asc(subject.name));
  }

  async update(
    id: string,
    data: UpdateSubject,
    executor: DbExecutor = db,
  ): Promise<Subject | undefined> {
    const [result] = await executor
      .update(subject)
      .set(data)
      .where(eq(subject.id, id))
      .returning();

    return result;
  }

  async delete(
    id: string,
    executor: DbExecutor = db,
  ): Promise<Subject | undefined> {
    const [result] = await executor
      .delete(subject)
      .where(eq(subject.id, id))
      .returning();

    return result;
  }
}

export const subjectRepository = new SubjectRepository();