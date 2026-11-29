import { db } from "@/db";
import {
  batch,
  batchTeachers,
  teacherProfiles,
} from "@/db/schema/academic-schema";
import { user } from "@/db/schema/auth-schema";

import { and, eq, inArray, sql } from "drizzle-orm";

import type { DbExecutor } from "./batch-repository";

// --------------------------------------------------------------------------
// Types
// --------------------------------------------------------------------------

export type BatchTeacher = typeof batchTeachers.$inferSelect;
export type NewBatchTeacher = typeof batchTeachers.$inferInsert;

// --------------------------------------------------------------------------
// Batch Teacher Repository
// --------------------------------------------------------------------------

export class BatchTeacherRepository {
  // ------------------------------------------------------------------------
  // Assign One Teacher To A Batch
  // ------------------------------------------------------------------------

  async create(
    data: NewBatchTeacher,
    executor: DbExecutor = db,
  ): Promise<BatchTeacher> {
    const [result] = await executor
      .insert(batchTeachers)
      .values(data)
      .returning();

    if (!result) {
      throw new Error("Failed to assign teacher to batch.");
    }

    return result;
  }

  // ------------------------------------------------------------------------
  // Assign Multiple Teachers To A Batch
  // ------------------------------------------------------------------------

  async createMany(
    data: NewBatchTeacher[],
    executor: DbExecutor = db,
  ): Promise<BatchTeacher[]> {
    if (data.length === 0) {
      return [];
    }

    return executor
      .insert(batchTeachers)
      .values(data)
      .onConflictDoNothing()
      .returning();
  }

  // ------------------------------------------------------------------------
  // Get Teacher Assignments By Batch ID
  // ------------------------------------------------------------------------

  async findByBatchId(
    batchId: string,
    executor: DbExecutor = db,
  ): Promise<BatchTeacher[]> {
    return executor
      .select()
      .from(batchTeachers)
      .where(eq(batchTeachers.batchId, batchId));
  }

  // ------------------------------------------------------------------------
  // Get Teacher Assignments By Teacher ID
  // ------------------------------------------------------------------------

  async findByTeacherId(
    teacherId: string,
    executor: DbExecutor = db,
  ): Promise<BatchTeacher[]> {
    return executor
      .select()
      .from(batchTeachers)
      .where(eq(batchTeachers.teacherId, teacherId));
  }

  // ------------------------------------------------------------------------
  // Get Teachers With Profile And User Details By Batch ID
  // ------------------------------------------------------------------------

  async findTeachersByBatchId(batchId: string, executor: DbExecutor = db) {
    return executor
      .select({
        batchId: batchTeachers.batchId,
        teacherId: batchTeachers.teacherId,
        teacher: teacherProfiles,
        user: user,
      })
      .from(batchTeachers)
      .innerJoin(
        teacherProfiles,
        eq(batchTeachers.teacherId, teacherProfiles.id),
      )
      .innerJoin(user, eq(teacherProfiles.userId, user.id))
      .where(eq(batchTeachers.batchId, batchId));
  }

  // ------------------------------------------------------------------------
  // Get Teachers For Multiple Batches (BULK)
  // ------------------------------------------------------------------------

  async findTeachersByBatchIds(batchIds: string[], executor: DbExecutor = db) {
    const uniqueBatchIds = [...new Set(batchIds)];

    if (uniqueBatchIds.length === 0) {
      return [];
    }

    return executor
      .select({
        batchId: batchTeachers.batchId,
        teacherId: batchTeachers.teacherId,
        teacher: teacherProfiles,
        user: user,
      })
      .from(batchTeachers)
      .innerJoin(
        teacherProfiles,
        eq(batchTeachers.teacherId, teacherProfiles.id),
      )
      .innerJoin(user, eq(teacherProfiles.userId, user.id))
      .where(inArray(batchTeachers.batchId, uniqueBatchIds));
  }

  // ------------------------------------------------------------------------
  // Get All Batches Assigned To A Teacher
  // ------------------------------------------------------------------------

  async findBatchesByTeacherId(teacherId: string, executor: DbExecutor = db) {
    return executor
      .select({
        batch,
        assignment: batchTeachers,
      })
      .from(batchTeachers)
      .innerJoin(batch, eq(batchTeachers.batchId, batch.id))
      .where(eq(batchTeachers.teacherId, teacherId));
  }

  // ------------------------------------------------------------------------
  // Find Specific Teacher Assignment
  // ------------------------------------------------------------------------

  async findAssignment(
    batchId: string,
    teacherId: string,
    executor: DbExecutor = db,
  ): Promise<BatchTeacher | undefined> {
    const [result] = await executor
      .select()
      .from(batchTeachers)
      .where(
        and(
          eq(batchTeachers.batchId, batchId),
          eq(batchTeachers.teacherId, teacherId),
        ),
      )
      .limit(1);

    return result;
  }

  // ------------------------------------------------------------------------
  // Check Whether Teacher Is Assigned To Batch
  // ------------------------------------------------------------------------

  async exists(
    batchId: string,
    teacherId: string,
    executor: DbExecutor = db,
  ): Promise<boolean> {
    const [result] = await executor
      .select({
        exists: sql<boolean>`true`,
      })
      .from(batchTeachers)
      .where(
        and(
          eq(batchTeachers.batchId, batchId),
          eq(batchTeachers.teacherId, teacherId),
        ),
      )
      .limit(1);

    return Boolean(result);
  }

  // ------------------------------------------------------------------------
  // Remove One Teacher From A Batch
  // ------------------------------------------------------------------------

  async delete(
    batchId: string,
    teacherId: string,
    executor: DbExecutor = db,
  ): Promise<BatchTeacher | undefined> {
    const [result] = await executor
      .delete(batchTeachers)
      .where(
        and(
          eq(batchTeachers.batchId, batchId),
          eq(batchTeachers.teacherId, teacherId),
        ),
      )
      .returning();

    return result;
  }

  // ------------------------------------------------------------------------
  // Remove All Teachers From A Batch
  // ------------------------------------------------------------------------

  async deleteByBatchId(
    batchId: string,
    executor: DbExecutor = db,
  ): Promise<BatchTeacher[]> {
    return executor
      .delete(batchTeachers)
      .where(eq(batchTeachers.batchId, batchId))
      .returning();
  }

  // ------------------------------------------------------------------------
  // Remove Teacher From All Batches
  // ------------------------------------------------------------------------

  async deleteByTeacherId(
    teacherId: string,
    executor: DbExecutor = db,
  ): Promise<BatchTeacher[]> {
    return executor
      .delete(batchTeachers)
      .where(eq(batchTeachers.teacherId, teacherId))
      .returning();
  }
}

// --------------------------------------------------------------------------
// Repository Instance
// --------------------------------------------------------------------------

export const batchTeacherRepository = new BatchTeacherRepository();
