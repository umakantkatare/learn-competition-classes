import { db } from "@/db";
import { BatchLectureRepository } from "@/server/repositories/academic/batch-lecture-repository";
import { BatchRepository } from "@/server/repositories/academic/batch-repository";
import { LectureRepository } from "@/server/repositories/academic/lecture-repository";
import { AppError, getPgError } from "@/helper/errors/app-error";

export class BatchLectureService {
  constructor(
    private readonly batchLectureRepo = new BatchLectureRepository(),
    private readonly batchRepo = new BatchRepository(),
    private readonly lectureRepo = new LectureRepository(),
  ) {}

  private handleDbError(error: unknown): never {
    const pgError = getPgError(error);

    if (pgError?.code === "23505") {
      throw new AppError(
        "This lecture is already assigned to this batch.",
        409,
        "DUPLICATE_ASSIGNMENT",
        "lectureId",
      );
    }

    if (pgError?.code === "23503") {
      const constraint = pgError.constraint ?? "";

      if (constraint.includes("batch")) {
        throw new AppError("Batch not found.", 404, "BATCH_NOT_FOUND", "batchId");
      }

      if (constraint.includes("lecture")) {
        throw new AppError(
          "One or more specified lectures do not exist.",
          404,
          "LECTURE_NOT_FOUND",
          "lectureId",
        );
      }
    }

    throw error;
  }

  // 1. Single lecture assign (1 DB query)
  async assignLectureToBatch(batchId: string, lectureId: string) {
    try {
      const created = await this.batchLectureRepo.create({
        batchId,
        lectureId,
      });

      if (!created) {
        throw new AppError(
          "Failed to assign lecture to batch.",
          500,
          "ASSIGN_FAILED",
        );
      }

      return created;
    } catch (error) {
      if (error instanceof AppError) throw error;
      this.handleDbError(error);
    }
  }

  // 2. Multiple lectures assign (1 DB query, zero N+1)
  async assignMultipleLectures(batchId: string, lectureIds: string[]) {
    const uniqueLectureIds = [...new Set(lectureIds)];
    if (uniqueLectureIds.length === 0) return [];

    try {
      return await this.batchLectureRepo.createMany(
        uniqueLectureIds.map((lectureId) => ({ batchId, lectureId })),
      );
    } catch (error) {
      if (error instanceof AppError) throw error;
      this.handleDbError(error);
    }
  }

  // 3. Ek hi lecture ko multiple batches me share/assign karo (1 DB query)
  async assignLectureToBatches(lectureId: string, batchIds: string[]) {
    const uniqueBatchIds = [...new Set(batchIds)];
    if (uniqueBatchIds.length === 0) return [];

    try {
      return await this.batchLectureRepo.createMany(
        uniqueBatchIds.map((batchId) => ({ batchId, lectureId })),
      );
    } catch (error) {
      if (error instanceof AppError) throw error;
      this.handleDbError(error);
    }
  }

  // 4. Batch ke saare lectures atomically sync karo
  async syncLecturesForBatch(batchId: string, lectureIds: string[]) {
    const uniqueLectureIds = [...new Set(lectureIds)];

    try {
      await db.transaction(async (tx) => {
        await this.batchLectureRepo.deleteByBatchExcept(
          batchId,
          uniqueLectureIds,
          tx,
        );

        if (uniqueLectureIds.length > 0) {
          await this.batchLectureRepo.createMany(
            uniqueLectureIds.map((lectureId) => ({ batchId, lectureId })),
            tx,
          );
        }
      });

      return this.getLecturesForBatch(batchId);
    } catch (error) {
      if (error instanceof AppError) throw error;
      this.handleDbError(error);
    }
  }

  // 5. Get lectures assigned to a batch (parallel check + joined data)
  async getLecturesForBatch(batchId: string) {
    const [batchItem, rows] = await Promise.all([
      this.batchRepo.findById(batchId),
      this.batchLectureRepo.findLecturesByBatchId(batchId),
    ]);

    if (!batchItem) {
      throw new AppError("Batch not found.", 404, "BATCH_NOT_FOUND", "batchId");
    }

    return rows.map(({ lecture: l, teacher }) => ({
      ...l,
      teacher,
    }));
  }

  // 6. Get batches containing a lecture (parallel check + joined data)
  async getBatchesForLecture(lectureId: string) {
    const [lectureItem, batches] = await Promise.all([
      this.lectureRepo.findById(lectureId),
      this.batchLectureRepo.findBatchesByLectureId(lectureId),
    ]);

    if (!lectureItem) {
      throw new AppError(
        "Lecture not found.",
        404,
        "LECTURE_NOT_FOUND",
        "lectureId",
      );
    }

    return batches;
  }

  // 7. Remove one lecture from a batch (1 DB query)
  async removeLectureFromBatch(batchId: string, lectureId: string) {
    const deleted = await this.batchLectureRepo.delete(batchId, lectureId);

    if (!deleted) {
      throw new AppError(
        "Assignment not found. The lecture is not assigned to this batch.",
        404,
        "ASSIGNMENT_NOT_FOUND",
      );
    }

    return deleted;
  }
}

export const batchLectureService = new BatchLectureService();