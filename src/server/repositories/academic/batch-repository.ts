
import { db } from "@/db";
import { batch } from "@/db/schema/academic-schema";
import { and, eq, desc } from "drizzle-orm";

// --------------------------------------------------------------------------
// Types
// --------------------------------------------------------------------------

export type Batch = typeof batch.$inferSelect;
export type NewBatch = typeof batch.$inferInsert;

export type UpdateBatch = Partial<
  Omit<NewBatch, "id" | "createdBy" | "createdAt">
>;

export type DbTransaction = Parameters<
  Parameters<typeof db.transaction>[0]
>[0];

export type DbExecutor = typeof db | DbTransaction;

export type BatchPagination = {
  page?: number;
  limit?: number;
};

export type PaginatedBatches = {
  data: Batch[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
};

// --------------------------------------------------------------------------
// Batch Repository
// --------------------------------------------------------------------------

export class BatchRepository {
  // ------------------------------------------------------------------------
  // Create Batch
  // ------------------------------------------------------------------------

  async create(
    data: NewBatch,
    executor: DbExecutor = db,
  ): Promise<Batch> {
    const [result] = await executor
      .insert(batch)
      .values(data)
      .returning();

    if (!result) {
      throw new Error("Failed to create batch.");
    }

    return result;
  }

  // ------------------------------------------------------------------------
  // Find All Batches
  // ------------------------------------------------------------------------

  async findAll(
    executor: DbExecutor = db,
  ): Promise<Batch[]> {
    return executor
      .select()
      .from(batch)
      .orderBy(desc(batch.createdAt));
  }

  // ------------------------------------------------------------------------
  // Find Paginated Batches
  // ------------------------------------------------------------------------

  async findPaginated(
    { page = 1, limit = 10 }: BatchPagination = {},
    executor: DbExecutor = db,
  ): Promise<PaginatedBatches> {
    const safePage = Math.max(1, page);
    const safeLimit = Math.max(1, Math.min(100, limit));
    const offset = (safePage - 1) * safeLimit;

    const [data, countResult] = await Promise.all([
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
      total: countResult,
      totalPages: Math.ceil(countResult / safeLimit),
    };
  }

  // ------------------------------------------------------------------------
  // Find All Published Batches
  // ------------------------------------------------------------------------

  async findAllPublished(
    executor: DbExecutor = db,
  ): Promise<Batch[]> {
    return executor
      .select()
      .from(batch)
      .where(eq(batch.isPublished, true))
      .orderBy(desc(batch.createdAt));
  }

  // ------------------------------------------------------------------------
  // Find Published Batches With Pagination
  // ------------------------------------------------------------------------

  async findPublishedPaginated(
    { page = 1, limit = 10 }: BatchPagination = {},
    executor: DbExecutor = db,
  ): Promise<PaginatedBatches> {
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

  // ------------------------------------------------------------------------
  // Find Batch By ID
  // ------------------------------------------------------------------------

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

  // ------------------------------------------------------------------------
  // Find Published Batch By ID
  // ------------------------------------------------------------------------

  async findPublishedById(
    id: string,
    executor: DbExecutor = db,
  ): Promise<Batch | undefined> {
    const [result] = await executor
      .select()
      .from(batch)
      .where(
        and(
          eq(batch.id, id),
          eq(batch.isPublished, true),
        ),
      )
      .limit(1);

    return result;
  }

  // ------------------------------------------------------------------------
  // Find Batch By Slug
  // ------------------------------------------------------------------------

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

  // ------------------------------------------------------------------------
  // Find Published Batch By Slug
  // ------------------------------------------------------------------------

  async findPublishedBySlug(
    slug: string,
    executor: DbExecutor = db,
  ): Promise<Batch | undefined> {
    const [result] = await executor
      .select()
      .from(batch)
      .where(
        and(
          eq(batch.slug, slug),
          eq(batch.isPublished, true),
        ),
      )
      .limit(1);

    return result;
  }

  // ------------------------------------------------------------------------
  // Find Batches By Examination
  // ------------------------------------------------------------------------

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

  // ------------------------------------------------------------------------
  // Find Published Batches By Examination
  // ------------------------------------------------------------------------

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

  // ------------------------------------------------------------------------
  // Update Batch
  // ------------------------------------------------------------------------

  async update(
    id: string,
    data: UpdateBatch,
    executor: DbExecutor = db,
  ): Promise<Batch | undefined> {
    if (Object.keys(data).length === 0) {
      throw new Error(
        "At least one field is required to update a batch.",
      );
    }

    const updateData: UpdateBatch = { ...data };

    // Keep expiryDate and validityMonths mutually exclusive.
    if (data.expiryDate != null) {
      updateData.validityMonths = null;
    }

    if (data.validityMonths != null) {
      updateData.expiryDate = null;
    }

    const [result] = await executor
      .update(batch)
      .set(updateData)
      .where(eq(batch.id, id))
      .returning();

    return result;
  }

  // ------------------------------------------------------------------------
  // Publish Batch
  // ------------------------------------------------------------------------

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

  // ------------------------------------------------------------------------
  // Unpublish Batch
  // ------------------------------------------------------------------------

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

  // ------------------------------------------------------------------------
  // Delete Batch
  // ------------------------------------------------------------------------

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
}

export const batchRepository = new BatchRepository();
