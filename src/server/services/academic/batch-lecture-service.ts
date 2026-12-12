import { db } from "@/db";
import { BatchLectureRepository } from "@/server/repositories/academic/batch-lecture-repository";
import { BatchRepository } from "@/server/repositories/academic/batch-repository";
import { LectureRepository } from "@/server/repositories/academic/lecture-repository";
import { BatchSubjectTeacherRepository } from "@/server/repositories/academic/batch-subject-teacher-repository";
import { BatchSubjectRepository } from "@/server/repositories/academic/batch-subject-repository";
import { ChapterRepository } from "@/server/repositories/academic/chapter-repository";
import { AppError, getPgError } from "@/helper/errors/app-error";

export class BatchLectureService {
  constructor(
    private readonly batchLectureRepo = new BatchLectureRepository(),
    private readonly batchRepo = new BatchRepository(),
    private readonly lectureRepo = new LectureRepository(),
    private readonly batchSubjectTeacherRepo = new BatchSubjectTeacherRepository(),
    private readonly batchSubjectRepo = new BatchSubjectRepository(),
    private readonly chapterRepo = new ChapterRepository(),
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

  private async createAssignmentRows(batchId: string, lectureIds: string[]) {
    const lectures = await this.lectureRepo.findManyByIds(lectureIds);
    if (lectures.length !== lectureIds.length) {
      throw new AppError(
        "One or more specified lectures do not exist.",
        404,
        "LECTURE_NOT_FOUND",
        "lectureId",
      );
    }

    return Promise.all(
      lectures.map(async (item) => {
        const [batchHasSubject, chapterAssociated] = await Promise.all([
          this.batchSubjectRepo.exists(batchId, item.subjectId),
          this.chapterRepo.isAssociatedWithBatch(
            batchId,
            item.subjectId,
            item.chapterId,
          ),
        ]);

        if (!batchHasSubject) {
          throw new AppError(
            "The lecture subject is not assigned to this batch.",
            400,
            "BATCH_SUBJECT_MISMATCH",
          );
        }

        if (!chapterAssociated) {
          throw new AppError(
            "The lecture chapter is not associated with this batch and subject.",
            400,
            "CHAPTER_BATCH_MISMATCH",
          );
        }

        return {
          batchId,
          lectureId: item.id,
          subjectId: item.subjectId,
          teacherId: item.teacherId,
        };
      }),
    );
  }

  // 1. Assign one lecture to a batch.
  async assignLectureToBatch(batchId: string, lectureId: string) {
    try {
      const [assignment] = await this.createAssignmentRows(batchId, [
        lectureId,
      ]);
      const created = await this.batchLectureRepo.create(assignment);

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

  // 2. Assign multiple lectures to a batch without N+1 queries.
  async assignMultipleLectures(batchId: string, lectureIds: string[]) {
    const uniqueLectureIds = [...new Set(lectureIds)];
    if (uniqueLectureIds.length === 0) return [];

    try {
      return await this.batchLectureRepo.createMany(
        await this.createAssignmentRows(batchId, uniqueLectureIds),
      );
    } catch (error) {
      if (error instanceof AppError) throw error;
      this.handleDbError(error);
    }
  }

  // 3. Assign one lecture to multiple batches.
  async assignLectureToBatches(lectureId: string, batchIds: string[]) {
    const uniqueBatchIds = [...new Set(batchIds)];
    if (uniqueBatchIds.length === 0) return [];

    try {
      const assignments = await Promise.all(
        uniqueBatchIds.map((batchId) =>
          this.createAssignmentRows(batchId, [lectureId]),
        ),
      );
      return await this.batchLectureRepo.createMany(assignments.flat());
    } catch (error) {
      if (error instanceof AppError) throw error;
      this.handleDbError(error);
    }
  }

  // 4. Batch ke saare lectures atomically sync karo
  async syncLecturesForBatch(batchId: string, lectureIds: string[]) {
    const uniqueLectureIds = [...new Set(lectureIds)];

    try {
      const assignments = await this.createAssignmentRows(
        batchId,
        uniqueLectureIds,
      );
      await db.transaction(async (tx) => {
        await this.batchLectureRepo.deleteByBatchExcept(
          batchId,
          uniqueLectureIds,
          tx,
        );

        if (uniqueLectureIds.length > 0) {
          await this.batchLectureRepo.createMany(assignments, tx);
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

  async getPlayableLecturesForBatch(batchId: string) {
    const [batchItem, rows] = await Promise.all([
      this.batchRepo.findById(batchId),
      this.batchLectureRepo.findPlayableLecturesByBatchId(batchId),
    ]);

    if (!batchItem) {
      throw new AppError("Batch not found.", 404, "BATCH_NOT_FOUND", "batchId");
    }

    return rows.map(({ lecture: l, teacher, bunnyVideoId }) => ({
      ...l,
      teacher,
      bunnyVideoId,
    }));
  }

  async getLiveClassScheduleOptions(batchId: string) {
    const [batchItem, rows, assignments] = await Promise.all([
      this.batchRepo.findById(batchId),
      this.batchLectureRepo.findScheduleOptionsByBatchId(batchId),
      this.batchSubjectTeacherRepo.findByBatchId(batchId, {
        activeOnly: true,
      }),
    ]);

    if (!batchItem) {
      throw new AppError("Batch not found.", 404, "BATCH_NOT_FOUND", "batchId");
    }

    type ChapterOptions = {
      id: string;
      title: string;
      lectures: { id: string; title: string; teacherName: string }[];
    };
    type SubjectOptions = {
      id: string;
      name: string;
      teachers: { id: string; name: string }[];
      chapters: Map<string, ChapterOptions>;
    };

    const teachersBySubject = new Map<
      string,
      { id: string; name: string }[]
    >();
    for (const assignment of assignments) {
      const teachers = teachersBySubject.get(assignment.subjectId) ?? [];
      teachers.push({
        id: assignment.teacherId,
        name: assignment.user.name,
      });
      teachersBySubject.set(assignment.subjectId, teachers);
    }

    const subjects = new Map<string, SubjectOptions>();

    for (const row of rows) {
      let subjectOptions = subjects.get(row.subjectId);
      if (!subjectOptions) {
        subjectOptions = {
          id: row.subjectId,
          name: row.subjectName,
          teachers: teachersBySubject.get(row.subjectId) ?? [],
          chapters: new Map(),
        };
        subjects.set(row.subjectId, subjectOptions);
      }

      if (!row.chapterId || !row.chapterTitle) continue;

      let chapterOptions = subjectOptions.chapters.get(row.chapterId);
      if (!chapterOptions) {
        chapterOptions = {
          id: row.chapterId,
          title: row.chapterTitle,
          lectures: [],
        };
        subjectOptions.chapters.set(row.chapterId, chapterOptions);
      }

      if (
        row.assignedLectureId &&
        row.lectureId &&
        row.lectureTitle &&
        row.lectureType === "LIVE" &&
        row.teacherAssignmentActive &&
        row.teacherName
      ) {
        chapterOptions.lectures.push({
          id: row.lectureId,
          title: row.lectureTitle,
          teacherName: row.teacherName,
        });
      }
    }

    return [...subjects.values()].map(({ chapters, ...subjectOptions }) => ({
      ...subjectOptions,
      chapters: [...chapters.values()],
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