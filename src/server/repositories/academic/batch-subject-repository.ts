import { db } from "@/db";
import { batchSubjects } from "@/db/schema/academic-schema";
import { and, eq } from "drizzle-orm";

export type DbTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0];
export type DbExecutor = typeof db | DbTransaction;

export class BatchSubjectRepository {
  async exists(
    batchId: string,
    subjectId: string,
    executor: DbExecutor = db,
  ): Promise<boolean> {
    const [result] = await executor
      .select({ batchId: batchSubjects.batchId })
      .from(batchSubjects)
      .where(
        and(
          eq(batchSubjects.batchId, batchId),
          eq(batchSubjects.subjectId, subjectId),
        ),
      )
      .limit(1);

    return Boolean(result);
  }
}

export const batchSubjectRepository = new BatchSubjectRepository();
