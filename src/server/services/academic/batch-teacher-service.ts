import { db } from "@/db";

import { BatchTeacherRepository } from "@/server/repositories/academic/batch-teacher-repository";
import { BatchRepository } from "@/server/repositories/academic/batch-repository";
import { TeacherRepository } from "@/server/repositories/academic/teacher-repository";

// --------------------------------------------------------------------------
// BATCH TEACHER SERVICE
// --------------------------------------------------------------------------

export class BatchTeacherService {
  private readonly batchTeacherRepo: BatchTeacherRepository;
  private readonly batchRepo: BatchRepository;
  private readonly teacherRepo: TeacherRepository;

  constructor() {
    this.batchTeacherRepo = new BatchTeacherRepository();
    this.batchRepo = new BatchRepository();
    this.teacherRepo = new TeacherRepository();
  }

  // ------------------------------------------------------------------------
  // PRIVATE HELPERS
  // ------------------------------------------------------------------------

  private async validateBatch(batchId: string): Promise<void> {
    const existingBatch = await this.batchRepo.findById(batchId);

    if (!existingBatch) {
      throw new Error("Batch not found.");
    }
  }

  private async validateTeacher(teacherId: string): Promise<void> {
    const teacher = await this.teacherRepo.findById(teacherId);

    if (!teacher) {
      throw new Error("Teacher profile not found.");
    }
  }

  private async validateTeachers(teacherIds: string[]): Promise<void> {
    if (teacherIds.length === 0) return;

    const uniqueTeacherIds = [...new Set(teacherIds)];

    if (uniqueTeacherIds.length !== teacherIds.length) {
      throw new Error("Duplicate teachers are not allowed.");
    }

    const teachers = await this.teacherRepo.findManyByIds(uniqueTeacherIds);

    if (teachers.length !== uniqueTeacherIds.length) {
      throw new Error("One or more teacher profiles were not found.");
    }
  }

  private async validateBatchAndTeachers(
    batchId: string,
    teacherIds: string[],
  ): Promise<void> {
    await Promise.all([
      this.validateBatch(batchId),
      this.validateTeachers(teacherIds),
    ]);
  }

  // ------------------------------------------------------------------------
  // ASSIGN ONE TEACHER TO BATCH
  // ------------------------------------------------------------------------

  async assignTeacherToBatch(batchId: string, teacherId: string) {
    await this.validateBatchAndTeachers(batchId, [teacherId]);

    // onConflictDoNothing handles concurrent duplicate assignments.
    const [assignment] = await this.batchTeacherRepo.createMany([
      {
        batchId,
        teacherId,
      },
    ]);

    if (!assignment) {
      throw new Error("This teacher is already assigned to this batch.");
    }

    return assignment;
  }

  // ------------------------------------------------------------------------
  // ASSIGN MULTIPLE TEACHERS TO BATCH
  // ------------------------------------------------------------------------

  async assignMultipleTeachers(batchId: string, teacherIds: string[]) {
    await this.validateBatchAndTeachers(batchId, teacherIds);

    if (teacherIds.length === 0) {
      return [];
    }

    return db.transaction(async (tx) => {
      const existingAssignments = await this.batchTeacherRepo.findByBatchId(
        batchId,
        tx,
      );

      const existingTeacherIds = new Set(
        existingAssignments.map((item) => item.teacherId),
      );

      const newTeacherIds = teacherIds.filter(
        (id) => !existingTeacherIds.has(id),
      );

      if (newTeacherIds.length === 0) {
        return [];
      }

      return this.batchTeacherRepo.createMany(
        newTeacherIds.map((teacherId) => ({
          batchId,
          teacherId,
        })),
        tx,
      );
    });
  }

  // ------------------------------------------------------------------------
  // GET TEACHERS ASSIGNED TO BATCH
  // ------------------------------------------------------------------------

  async getTeachersForBatch(batchId: string) {
    await this.validateBatch(batchId);

    return this.batchTeacherRepo.findTeachersByBatchId(batchId);
  }

  // ------------------------------------------------------------------------
  // GET BATCHES ASSIGNED TO TEACHER
  // ------------------------------------------------------------------------

  async getBatchesForTeacher(teacherId: string) {
    await this.validateTeacher(teacherId);

    return this.batchTeacherRepo.findBatchesByTeacherId(teacherId);
  }

  // ------------------------------------------------------------------------
  // CHECK TEACHER ASSIGNMENT
  // ------------------------------------------------------------------------

  async isTeacherAssigned(
    batchId: string,
    teacherId: string,
  ): Promise<boolean> {
    await this.validateBatch(batchId);

    return this.batchTeacherRepo.exists(batchId, teacherId);
  }

  // ------------------------------------------------------------------------
  // REMOVE TEACHER FROM BATCH
  // ------------------------------------------------------------------------

  async removeTeacherFromBatch(batchId: string, teacherId: string) {
    await this.validateBatch(batchId);

    const deletedRecord = await this.batchTeacherRepo.delete(
      batchId,
      teacherId,
    );

    if (!deletedRecord) {
      throw new Error(
        "Assignment not found. The teacher is not assigned to this batch.",
      );
    }

    return deletedRecord;
  }

  // ------------------------------------------------------------------------
  // REMOVE ALL TEACHERS FROM BATCH
  // ------------------------------------------------------------------------

  async removeAllTeachersFromBatch(batchId: string) {
    await this.validateBatch(batchId);

    return this.batchTeacherRepo.deleteByBatchId(batchId);
  }

  // ------------------------------------------------------------------------
  // SYNC BATCH TEACHERS
  // ------------------------------------------------------------------------

  async syncBatchTeachers(batchId: string, teacherIds: string[]) {
    await this.validateBatchAndTeachers(batchId, teacherIds);

    return db.transaction(async (tx) => {
      const existingAssignments = await this.batchTeacherRepo.findByBatchId(
        batchId,
        tx,
      );

      const existingTeacherIds = new Set(
        existingAssignments.map((item) => item.teacherId),
      );

      const requestedTeacherIds = new Set(teacherIds);

      // Find teachers to remove
      const teachersToRemove = existingAssignments.filter(
        (item) => !requestedTeacherIds.has(item.teacherId),
      );

      // Find new teachers
      const teachersToAdd = teacherIds.filter(
        (teacherId) => !existingTeacherIds.has(teacherId),
      );

      // Remove obsolete assignments
      if (teachersToRemove.length > 0) {
        await Promise.all(
          teachersToRemove.map((item) =>
            this.batchTeacherRepo.delete(batchId, item.teacherId, tx),
          ),
        );
      }

      // Add new assignments
      const added =
        teachersToAdd.length > 0
          ? await this.batchTeacherRepo.createMany(
              teachersToAdd.map((teacherId) => ({
                batchId,
                teacherId,
              })),
              tx,
            )
          : [];

      return {
        added,
        removed: teachersToRemove,
      };
    });
  }
}

// --------------------------------------------------------------------------
// SERVICE INSTANCE
// --------------------------------------------------------------------------

export const batchTeacherService = new BatchTeacherService();
