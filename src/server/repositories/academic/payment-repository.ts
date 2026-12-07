import { db } from "@/db";
import { batch, orders, payments } from "@/db/schema/academic-schema";
import { desc, eq } from "drizzle-orm";

export type Payment = typeof payments.$inferSelect;
export type NewPayment = typeof payments.$inferInsert;
export type UpdatePayment = Partial<
  Omit<NewPayment, "id" | "orderId" | "userId" | "createdAt">
>;

export type DbTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0];
export type DbExecutor = typeof db | DbTransaction;

export class PaymentRepository {
  async create(data: NewPayment, executor: DbExecutor = db): Promise<Payment> {
    const [result] = await executor.insert(payments).values(data).returning();
    return result;
  }

  async findById(
    id: string,
    executor: DbExecutor = db,
  ): Promise<Payment | undefined> {
    const [result] = await executor
      .select()
      .from(payments)
      .where(eq(payments.id, id))
      .limit(1);

    return result;
  }

  async findByRazorpayPaymentId(
    razorpayPaymentId: string,
    executor: DbExecutor = db,
  ): Promise<Payment | undefined> {
    const [result] = await executor
      .select()
      .from(payments)
      .where(eq(payments.razorpayPaymentId, razorpayPaymentId))
      .limit(1);

    return result;
  }

  async findAllByOrderId(
    orderId: string,
    executor: DbExecutor = db,
  ): Promise<Payment[]> {
    return executor
      .select()
      .from(payments)
      .where(eq(payments.orderId, orderId))
      .orderBy(desc(payments.createdAt));
  }

  // User ki payment history + order & batch details (1 query, zero N+1)
  async findByUserId(userId: string, executor: DbExecutor = db) {
    return executor
      .select({
        id: payments.id,
        orderId: payments.orderId,
        amount: payments.amount,
        paymentMethod: payments.paymentMethod,
        status: payments.status,
        razorpayPaymentId: payments.razorpayPaymentId,
        createdAt: payments.createdAt,
        batch: {
          id: batch.id,
          title: batch.title,
          slug: batch.slug,
        },
      })
      .from(payments)
      .innerJoin(orders, eq(payments.orderId, orders.id))
      .innerJoin(batch, eq(orders.batchId, batch.id))
      .where(eq(payments.userId, userId))
      .orderBy(desc(payments.createdAt));
  }

  async update(
    id: string,
    data: UpdatePayment,
    executor: DbExecutor = db,
  ): Promise<Payment | undefined> {
    const [result] = await executor
      .update(payments)
      .set(data)
      .where(eq(payments.id, id))
      .returning();

    return result;
  }

  async updateByRazorpayPaymentId(
    razorpayPaymentId: string,
    data: UpdatePayment,
    executor: DbExecutor = db,
  ): Promise<Payment | undefined> {
    const [result] = await executor
      .update(payments)
      .set(data)
      .where(eq(payments.razorpayPaymentId, razorpayPaymentId))
      .returning();

    return result;
  }
}

export const paymentRepository = new PaymentRepository();