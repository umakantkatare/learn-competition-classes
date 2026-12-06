import { db } from "@/db";
import { BatchSubjectTeacherRepository } from "@/server/repositories/academic/batch-subject-teacher-repository";
import { AppError, getPgError } from "@/helper/errors/app-error";
import type {
  AssignBatchSubjectTeacherPayload,
  ReplaceBatchSubjectTeacherPayload,
  SyncBatchSubjectTeachersPayload,
  UpdateBatchSubjectTeacherStatusPayload,
} from "@/validations/academic/batch-subject-teachers-validation";

export class BatchSubjectTeachersService {
  constructor(private readonly repo = new BatchSubjectTeacherRepository()) {}

  private handleDbError(error: unknown): never {
    const pgError = getPgError(error);

    if (pgError?.code === "23503") {
      const constraint = pgError.constraint ?? "";

      if (constraint.includes("batch_subject_fk")) {
        throw new AppError(
          "This subject is not assigned to the specified batch.",
          400,
          "BATCH_SUBJECT_NOT_FOUND",
          "subjectId",
        );
      }

      if (constraint.includes("teacher")) {
        throw new AppError(
          "One or more teacher profiles do not exist.",
          404,
          "TEACHER_NOT_FOUND",
          "teacherId",
        );
      }

      if (constraint.includes("batch")) {
        throw new AppError(
          "Batch not found.",
          404,
          "BATCH_NOT_FOUND",
          "batchId",
        );
      }

      if (constraint.includes("subject")) {
        throw new AppError(
          "Subject not found.",
          404,
          "SUBJECT_NOT_FOUND",
          "subjectId",
        );
      }
    }

    throw error;
  }

  // Single teacher assign ya reactivate
  async assignTeacher(data: AssignBatchSubjectTeacherPayload) {
    try {
      return await this.repo.upsertActive(
        data.batchId,
        data.subjectId,
        data.teacherId,
      );
    } catch (error) {
      if (error instanceof AppError) throw error;
      this.handleDbError(error);
    }
  }

  // Teacher ko unassign (isActive: false) ya reactivate (isActive: true)
  async updateTeacherStatus(data: UpdateBatchSubjectTeacherStatusPayload) {
    const updated = await this.repo.updateStatus(
      data.batchId,
      data.subjectId,
      data.teacherId,
      data.isActive,
    );

    if (!updated) {
      throw new AppError(
        "Teacher assignment not found for this batch and subject.",
        404,
        "ASSIGNMENT_NOT_FOUND",
      );
    }

    return updated;
  }

  // Purane teacher ko naye teacher se atomically replace karo
  async replaceTeacher(data: ReplaceBatchSubjectTeacherPayload) {
    if (data.oldTeacherId === data.newTeacherId) {
      throw new AppError(
        "New teacher must be different from the current teacher.",
        400,
        "SAME_TEACHER",
        "newTeacherId",
      );
    }

    try {
      return await db.transaction(async (tx) => {
        const unassigned = await this.repo.updateStatus(
          data.batchId,
          data.subjectId,
          data.oldTeacherId,
          false,
          tx,
        );

        if (!unassigned) {
          throw new AppError(
            "Current teacher assignment not found.",
            404,
            "OLD_TEACHER_NOT_FOUND",
            "oldTeacherId",
          );
        }

        const assigned = await this.repo.upsertActive(
          data.batchId,
          data.subjectId,
          data.newTeacherId,
          tx,
        );

        return { unassigned, assigned };
      });
    } catch (error) {
      if (error instanceof AppError) throw error;
      this.handleDbError(error);
    }
  }

  // Ek batch ke ek subject ke multiple teachers sync karo (history preserve karke)
  async syncTeachers(data: SyncBatchSubjectTeachersPayload) {
    const uniqueTeacherIds = [...new Set(data.teacherIds)];

    try {
      await db.transaction(async (tx) => {
        await this.repo.deactivateExcept(
          data.batchId,
          data.subjectId,
          uniqueTeacherIds,
          tx,
        );

        await this.repo.bulkUpsertActive(
          data.batchId,
          data.subjectId,
          uniqueTeacherIds,
          tx,
        );
      });

      return this.repo.findByBatchAndSubject(data.batchId, data.subjectId, {
        activeOnly: true,
      });
    } catch (error) {
      if (error instanceof AppError) throw error;
      this.handleDbError(error);
    }
  }

  // Read queries
  async getTeachersByBatchSubject(
    batchId: string,
    subjectId: string,
    activeOnly = true,
  ) {
    return this.repo.findByBatchAndSubject(batchId, subjectId, { activeOnly });
  }

  async getTeachersByBatch(batchId: string, activeOnly = true) {
    return this.repo.findByBatchId(batchId, { activeOnly });
  }

  async getAssignmentsByTeacher(teacherId: string, activeOnly = true) {
    return this.repo.findByTeacherId(teacherId, { activeOnly });
  }
}

export const batchSubjectTeacherService = new BatchSubjectTeachersService();
