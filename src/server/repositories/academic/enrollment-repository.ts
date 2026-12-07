import "server-only";

import { db } from "@/db";
import { batch, enrollment } from "@/db/schema/academic-schema";
import { and, desc, eq } from "drizzle-orm";

export type Enrollment = typeof enrollment.$inferSelect;
type EnrollmentInsert = typeof enrollment.$inferInsert;

export type CreateEnrollmentData = Pick<
  EnrollmentInsert,
  "userId" | "batchId" | "orderId" | "expiresAt"
>;

export type UpdateEnrollment = Partial<
  Pick<Enrollment, "status" | "expiresAt">
>;

export type DbTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0];
export type DbExecutor = typeof db | DbTransaction;

export class EnrollmentRepository {
  async create(
    data: CreateEnrollmentData,
    executor: DbExecutor = db,
  ): Promise<Enrollment> {
    const [result] = await executor.insert(enrollment).values(data).returning();
    return result;
  }

  async findById(
    id: string,
    executor: DbExecutor = db,
  ): Promise<Enrollment | undefined> {
    const [result] = await executor
      .select()
      .from(enrollment)
      .where(eq(enrollment.id, id))
      .limit(1);

    return result;
  }

  async findUserEnrollments(
    userId: string,
    executor: DbExecutor = db,
  ): Promise<Enrollment[]> {
    return executor
      .select()
      .from(enrollment)
      .where(eq(enrollment.userId, userId))
      .orderBy(desc(enrollment.createdAt));
  }

  // My Batches: single innerJoin query (zero N+1)
  async findUserEnrollmentsWithBatch(
    userId: string,
    executor: DbExecutor = db,
  ) {
    return executor
      .select({
        enrollment,
        batch,
      })
      .from(enrollment)
      .innerJoin(batch, eq(enrollment.batchId, batch.id))
      .where(
        and(eq(enrollment.userId, userId), eq(enrollment.status, "ACTIVE")),
      )
      .orderBy(desc(enrollment.createdAt));
  }

  async checkEnrollment(
    userId: string,
    batchId: string,
    executor: DbExecutor = db,
  ): Promise<Enrollment | undefined> {
    const [result] = await executor
      .select()
      .from(enrollment)
      .where(
        and(eq(enrollment.userId, userId), eq(enrollment.batchId, batchId)),
      )
      .orderBy(desc(enrollment.createdAt))
      .limit(1);

    return result;
  }

  async findActiveEnrollment(
    userId: string,
    batchId: string,
    executor: DbExecutor = db,
  ): Promise<Enrollment | undefined> {
    const [result] = await executor
      .select()
      .from(enrollment)
      .where(
        and(
          eq(enrollment.userId, userId),
          eq(enrollment.batchId, batchId),
          eq(enrollment.status, "ACTIVE"),
        ),
      )
      .limit(1);

    return result;
  }

  async update(
    id: string,
    data: UpdateEnrollment,
    executor: DbExecutor = db,
  ): Promise<Enrollment | undefined> {
    const [result] = await executor
      .update(enrollment)
      .set(data)
      .where(eq(enrollment.id, id))
      .returning();

    return result;
  }
}

export const enrollmentRepository = new EnrollmentRepository();