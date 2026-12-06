import { db } from "@/db";
import {
  batch,
  batchSubjectTeachers,
  subject,
  teacherProfiles,
} from "@/db/schema/academic-schema";
import { user } from "@/db/schema/auth-schema";
import { and, asc, desc, eq, notInArray } from "drizzle-orm";

export type BatchSubjectTeacher = typeof batchSubjectTeachers.$inferSelect;
export type NewBatchSubjectTeacher = typeof batchSubjectTeachers.$inferInsert;

export type DbTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0];
export type DbExecutor = typeof db | DbTransaction;

export class BatchSubjectTeacherRepository {
  // Assign ya reactivate (agar pehle unassigned tha)
  async upsertActive(
    batchId: string,
    subjectId: string,
    teacherId: string,
    executor: DbExecutor = db,
  ): Promise<BatchSubjectTeacher> {
    const now = new Date();

    const [result] = await executor
      .insert(batchSubjectTeachers)
      .values({
        batchId,
        subjectId,
        teacherId,
        isActive: true,
        assignedAt: now,
        unassignedAt: null,
      })
      .onConflictDoUpdate({
        target: [
          batchSubjectTeachers.batchId,
          batchSubjectTeachers.subjectId,
          batchSubjectTeachers.teacherId,
        ],
        set: {
          isActive: true,
          assignedAt: now,
          unassignedAt: null,
        },
      })
      .returning();

    return result;
  }

  // Bulk upsert active teachers (sync ke liye)
  async bulkUpsertActive(
    batchId: string,
    subjectId: string,
    teacherIds: string[],
    executor: DbExecutor = db,
  ): Promise<BatchSubjectTeacher[]> {
    if (teacherIds.length === 0) return [];

    const now = new Date();

    return executor
      .insert(batchSubjectTeachers)
      .values(
        teacherIds.map((teacherId) => ({
          batchId,
          subjectId,
          teacherId,
          isActive: true,
          assignedAt: now,
          unassignedAt: null,
        })),
      )
      .onConflictDoUpdate({
        target: [
          batchSubjectTeachers.batchId,
          batchSubjectTeachers.subjectId,
          batchSubjectTeachers.teacherId,
        ],
        set: {
          isActive: true,
          assignedAt: now,
          unassignedAt: null,
        },
      })
      .returning();
  }

  // Active / Inactive toggle
  async updateStatus(
    batchId: string,
    subjectId: string,
    teacherId: string,
    isActive: boolean,
    executor: DbExecutor = db,
  ): Promise<BatchSubjectTeacher | undefined> {
    const now = new Date();

    const [result] = await executor
      .update(batchSubjectTeachers)
      .set({
        isActive,
        unassignedAt: isActive ? null : now,
        ...(isActive ? { assignedAt: now } : {}),
      })
      .where(
        and(
          eq(batchSubjectTeachers.batchId, batchId),
          eq(batchSubjectTeachers.subjectId, subjectId),
          eq(batchSubjectTeachers.teacherId, teacherId),
        ),
      )
      .returning();

    return result;
  }

  // Sync ke dauran jo teachers list me nahi hain unko soft-deactivate karo
  async deactivateExcept(
    batchId: string,
    subjectId: string,
    keepTeacherIds: string[],
    executor: DbExecutor = db,
  ): Promise<void> {
    const baseCondition = and(
      eq(batchSubjectTeachers.batchId, batchId),
      eq(batchSubjectTeachers.subjectId, subjectId),
      eq(batchSubjectTeachers.isActive, true),
    );

    const condition =
      keepTeacherIds.length > 0
        ? and(
            baseCondition,
            notInArray(batchSubjectTeachers.teacherId, keepTeacherIds),
          )
        : baseCondition;

    await executor
      .update(batchSubjectTeachers)
      .set({
        isActive: false,
        unassignedAt: new Date(),
      })
      .where(condition);
  }

  // Ek batch ke ek subject ke saare teachers (1 query, zero N+1)
  async findByBatchAndSubject(
    batchId: string,
    subjectId: string,
    { activeOnly = true }: { activeOnly?: boolean } = {},
    executor: DbExecutor = db,
  ) {
    const condition = activeOnly
      ? and(
          eq(batchSubjectTeachers.batchId, batchId),
          eq(batchSubjectTeachers.subjectId, subjectId),
          eq(batchSubjectTeachers.isActive, true),
        )
      : and(
          eq(batchSubjectTeachers.batchId, batchId),
          eq(batchSubjectTeachers.subjectId, subjectId),
        );

    return executor
      .select({
        batchId: batchSubjectTeachers.batchId,
        subjectId: batchSubjectTeachers.subjectId,
        teacherId: teacherProfiles.id,
        isActive: batchSubjectTeachers.isActive,
        assignedAt: batchSubjectTeachers.assignedAt,
        unassignedAt: batchSubjectTeachers.unassignedAt,
        experienceYears: teacherProfiles.experienceYears,
        qualification: teacherProfiles.qualification,
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          image: user.image,
        },
      })
      .from(batchSubjectTeachers)
      .innerJoin(
        teacherProfiles,
        eq(batchSubjectTeachers.teacherId, teacherProfiles.id),
      )
      .innerJoin(user, eq(teacherProfiles.userId, user.id))
      .where(condition)
      .orderBy(desc(batchSubjectTeachers.isActive), asc(user.name));
  }

  // Ek batch ke saare subject-teacher assignments (1 query, zero N+1)
  async findByBatchId(
    batchId: string,
    { activeOnly = true }: { activeOnly?: boolean } = {},
    executor: DbExecutor = db,
  ) {
    const condition = activeOnly
      ? and(
          eq(batchSubjectTeachers.batchId, batchId),
          eq(batchSubjectTeachers.isActive, true),
        )
      : eq(batchSubjectTeachers.batchId, batchId);

    return executor
      .select({
        batchId: batchSubjectTeachers.batchId,
        subjectId: subject.id,
        subjectName: subject.name,
        teacherId: teacherProfiles.id,
        isActive: batchSubjectTeachers.isActive,
        assignedAt: batchSubjectTeachers.assignedAt,
        unassignedAt: batchSubjectTeachers.unassignedAt,
        user: {
          id: user.id,
          name: user.name,
          image: user.image,
        },
      })
      .from(batchSubjectTeachers)
      .innerJoin(subject, eq(batchSubjectTeachers.subjectId, subject.id))
      .innerJoin(
        teacherProfiles,
        eq(batchSubjectTeachers.teacherId, teacherProfiles.id),
      )
      .innerJoin(user, eq(teacherProfiles.userId, user.id))
      .where(condition)
      .orderBy(asc(subject.name), asc(user.name));
  }

  // Teacher dashboard ke liye: ek teacher ke saare assigned batches & subjects (1 query)
  async findByTeacherId(
    teacherId: string,
    { activeOnly = true }: { activeOnly?: boolean } = {},
    executor: DbExecutor = db,
  ) {
    const condition = activeOnly
      ? and(
          eq(batchSubjectTeachers.teacherId, teacherId),
          eq(batchSubjectTeachers.isActive, true),
        )
      : eq(batchSubjectTeachers.teacherId, teacherId);

    return executor
      .select({
        batchId: batch.id,
        batchTitle: batch.title,
        batchSlug: batch.slug,
        batchStatus: batch.status,
        batchThumbnail: batch.thumbnail,
        batchStartDate: batch.startDate,
        batchExpiryDate: batch.expiryDate,
        batchValidityMonths: batch.validityMonths,
        subjectId: subject.id,
        subjectName: subject.name,
        isActive: batchSubjectTeachers.isActive,
        assignedAt: batchSubjectTeachers.assignedAt,
        unassignedAt: batchSubjectTeachers.unassignedAt,
      })
      .from(batchSubjectTeachers)
      .innerJoin(batch, eq(batchSubjectTeachers.batchId, batch.id))
      .innerJoin(subject, eq(batchSubjectTeachers.subjectId, subject.id))
      .where(condition)
      .orderBy(desc(batchSubjectTeachers.assignedAt));
  }
}

export const batchSubjectTeacherRepository =
  new BatchSubjectTeacherRepository();