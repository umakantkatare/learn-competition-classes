import { db } from "@/db";
import { batch, orders } from "@/db/schema/academic-schema";
import { and, desc, eq } from "drizzle-orm";

export type Order = typeof orders.$inferSelect;
export type NewOrder = typeof orders.$inferInsert;
export type UpdateOrder = Partial<
  Omit<NewOrder, "id" | "userId" | "batchId" | "createdAt">
>;

export type DbTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0];
export type DbExecutor = typeof db | DbTransaction;

export class OrderRepository {
  async create(data: NewOrder, executor: DbExecutor = db): Promise<Order> {
    const [result] = await executor.insert(orders).values(data).returning();
    return result;
  }

  async findById(
    id: string,
    executor: DbExecutor = db,
  ): Promise<Order | undefined> {
    const [result] = await executor
      .select()
      .from(orders)
      .where(eq(orders.id, id))
      .limit(1);

    return result;
  }

  // User ke saare orders + batch details (1 query, zero N+1)
  async findByUserId(userId: string, executor: DbExecutor = db) {
    return executor
      .select({
        id: orders.id,
        userId: orders.userId,
        batchId: orders.batchId,
        amount: orders.amount,
        status: orders.status,
        razorpayOrderId: orders.razorpayOrderId,
        createdAt: orders.createdAt,
        updatedAt: orders.updatedAt,
        batch: {
          id: batch.id,
          title: batch.title,
          slug: batch.slug,
          thumbnail: batch.thumbnail,
        },
      })
      .from(orders)
      .innerJoin(batch, eq(orders.batchId, batch.id))
      .where(eq(orders.userId, userId))
      .orderBy(desc(orders.createdAt));
  }

  async findByRazorpayOrderId(
    razorpayOrderId: string,
    executor: DbExecutor = db,
  ): Promise<Order | undefined> {
    const [result] = await executor
      .select()
      .from(orders)
      .where(eq(orders.razorpayOrderId, razorpayOrderId))
      .limit(1);

    return result;
  }

  async update(
    id: string,
    data: UpdateOrder,
    executor: DbExecutor = db,
  ): Promise<Order | undefined> {
    const [result] = await executor
      .update(orders)
      .set(data)
      .where(eq(orders.id, id))
      .returning();

    return result;
  }

  // Atomic conditional update: sirf tab update hoga jab status PENDING ho
  async updateStatusIfPending(
    id: string,
    status: Order["status"],
    executor: DbExecutor = db,
  ): Promise<Order | undefined> {
    const [result] = await executor
      .update(orders)
      .set({ status })
      .where(and(eq(orders.id, id), eq(orders.status, "PENDING")))
      .returning();

    return result;
  }
}

export const orderRepository = new OrderRepository();