import { db } from "@/db";
import { BatchLectureRepository } from "@/server/repositories/academic/batch-lecture-repository";
import { BatchSubjectTeacherRepository } from "@/server/repositories/academic/batch-subject-teacher-repository";
import {
  LectureRepository,
  type NewLecture,
  type UpdateLecture,
} from "@/server/repositories/academic/lecture-repository";
import { ChapterRepository } from "@/server/repositories/academic/chapter-repository";
import { BatchSubjectRepository } from "@/server/repositories/academic/batch-subject-repository";
import { AppError, getPgError } from "@/helper/errors/app-error";
import { createScheduledLectureSchema } from "@/validations/academic/lecture-validation";

export class LectureService {
  constructor(
    private readonly lectureRepo = new LectureRepository(),
    private readonly chapterRepo = new ChapterRepository(),
    private readonly batchSubjectRepo = new BatchSubjectRepository(),
    private readonly batchLectureRepo = new BatchLectureRepository(),
    private readonly batchSubjectTeacherRepo = new BatchSubjectTeacherRepository(),
  ) {}

  private handleDbError(error: unknown): never {
    const pgError = getPgError(error);

    if (pgError?.code === "23503") {
      const constraint = pgError.constraint ?? "";

      if (constraint.includes("subject")) {
        throw new AppError(
          "The specified subject does not exist.",
          404,
          "SUBJECT_NOT_FOUND",
          "subjectId",
        );
      }

      if (constraint.includes("chapter")) {
        throw new AppError(
          "The specified chapter does not exist.",
          404,
          "CHAPTER_NOT_FOUND",
          "chapterId",
        );
      }

      if (constraint.includes("teacher")) {
        throw new AppError(
          "The specified teacher does not exist.",
          404,
          "TEACHER_NOT_FOUND",
          "teacherId",
        );
      }

      throw new AppError(
        "Cannot perform this action because related records exist.",
        409,
        "LECTURE_IN_USE",
      );
    }

    throw error;
  }

  private async ensureChapterBelongsToSubject(
    chapterId: string,
    subjectId: string,
  ) {
    const chapter = await this.chapterRepo.findById(chapterId);

    if (!chapter) {
      throw new AppError(
        "The specified chapter does not exist.",
        404,
        "CHAPTER_NOT_FOUND",
        "chapterId",
      );
    }

    if (chapter.subjectId !== subjectId) {
      throw new AppError(
        "The chapter does not belong to the specified subject.",
        400,
        "CHAPTER_SUBJECT_MISMATCH",
        "chapterId",
      );
    }
  }

  private validateLectureData(data: {
    title: string;
    lectureType: string;
  }) {
    if (!data.title.trim()) {
      throw new AppError(
        "Lecture title cannot be empty.",
        400,
        "INVALID_TITLE",
        "title",
      );
    }
  }

  async createLecture(data: NewLecture) {
    const lectureType = data.lectureType ?? "LIVE";

    this.validateLectureData({
      title: data.title,
      lectureType,
    });

    await this.ensureChapterBelongsToSubject(data.chapterId, data.subjectId);

    try {
      const created = await this.lectureRepo.create({
        ...data,
        lectureType,
        title: data.title.trim(),
      });

      if (!created) {
        throw new AppError("Failed to create lecture.", 500, "CREATE_FAILED");
      }

      return created;
    } catch (error) {
      if (error instanceof AppError) throw error;
      this.handleDbError(error);
    }
  }

  async createScheduledLecture(input: unknown) {
    const data = createScheduledLectureSchema.parse(input);

    try {
      return await db.transaction(async (tx) => {
        const [chapter, batchHasSubject, chapterAssociated, assignments] =
          await Promise.all([
          this.chapterRepo.findById(data.chapterId, tx),
          this.batchSubjectRepo.exists(data.batchId, data.subjectId, tx),
          this.chapterRepo.isAssociatedWithBatch(
            data.batchId,
            data.subjectId,
            data.chapterId,
            tx,
          ),
          this.batchSubjectTeacherRepo.findByBatchAndSubject(
            data.batchId,
            data.subjectId,
            { activeOnly: true },
            tx,
          ),
        ]);

        if (!batchHasSubject) {
          throw new AppError(
            "The selected subject is not assigned to this batch.",
            400,
            "BATCH_SUBJECT_MISMATCH",
            "subjectId",
          );
        }

        if (!chapter) {
          throw new AppError(
            "The specified chapter does not exist.",
            404,
            "CHAPTER_NOT_FOUND",
            "chapterId",
          );
        }

        if (chapter.subjectId !== data.subjectId) {
          throw new AppError(
            "The chapter does not belong to the specified subject.",
            400,
            "CHAPTER_SUBJECT_MISMATCH",
            "chapterId",
          );
        }

        if (!chapterAssociated) {
          throw new AppError(
            "The selected chapter is not associated with this batch and subject.",
            400,
            "CHAPTER_BATCH_MISMATCH",
            "chapterId",
          );
        }

        const assignment = assignments.find(
          (item) => item.teacherId === data.teacherId,
        );
        if (!assignment) {
          throw new AppError(
            "Choose a teacher actively assigned to this batch and subject.",
            409,
            "TEACHER_ASSIGNMENT_INACTIVE",
            "teacherId",
          );
        }

        const createdLecture = await this.lectureRepo.create(
          {
            title: data.title.trim(),
            subjectId: data.subjectId,
            chapterId: data.chapterId,
            teacherId: assignment.teacherId,
            lectureType: "LIVE",
            isFreeDemo: false,
          },
          tx,
        );

        await this.batchLectureRepo.create(
          {
            batchId: data.batchId,
            subjectId: data.subjectId,
            teacherId: assignment.teacherId,
            lectureId: createdLecture.id,
          },
          tx,
        );

        return {
          lecture: createdLecture,
          teacher: {
            id: assignment.teacherId,
            name: assignment.user.name,
          },
        };
      });
    } catch (error) {
      if (error instanceof AppError) throw error;
      this.handleDbError(error);
    }
  }

  async getLectureById(id: string) {
    const existing = await this.lectureRepo.findById(id);

    if (!existing) {
      throw new AppError("Lecture not found.", 404, "NOT_FOUND");
    }

    return existing;
  }

  async getLecturesByChapter(chapterId: string) {
    const [chapter, rows] = await Promise.all([
      this.chapterRepo.findById(chapterId),
      this.lectureRepo.findByChapterId(chapterId),
    ]);

    if (!chapter) {
      throw new AppError(
        "Chapter not found.",
        404,
        "CHAPTER_NOT_FOUND",
        "chapterId",
      );
    }

    return rows.map(({ lecture: l, teacher }) => ({
      ...l,
      teacher,
    }));
  }

  async getLecturesByBatch(batchId: string) {
    const rows = await this.lectureRepo.findByBatchId(batchId);
    return rows.map(({ lecture: l, teacher }) => ({
      ...l,
      teacher,
    }));
  }

  async updateLecture(id: string, data: UpdateLecture) {
    if (Object.keys(data).length === 0) {
      throw new AppError(
        "At least one field is required to update a lecture.",
        400,
        "EMPTY_UPDATE",
      );
    }

    const existing = await this.lectureRepo.findById(id);

    if (!existing) {
      throw new AppError("Lecture not found.", 404, "NOT_FOUND");
    }

    const merged = {
      subjectId: data.subjectId ?? existing.subjectId,
      chapterId: data.chapterId ?? existing.chapterId,
      title: data.title ?? existing.title,
      lectureType: data.lectureType ?? existing.lectureType,
    };

    this.validateLectureData(merged);

    // Sirf tab check karo jab subjectId ya chapterId badal raha ho
    if (
      merged.chapterId !== existing.chapterId ||
      merged.subjectId !== existing.subjectId
    ) {
      await this.ensureChapterBelongsToSubject(
        merged.chapterId,
        merged.subjectId,
      );
    }

    const updateData: UpdateLecture = {
      ...data,
      ...(data.title !== undefined ? { title: data.title.trim() } : {}),
    };

    try {
      const updated = await this.lectureRepo.update(id, updateData);

      if (!updated) {
        throw new AppError("Lecture not found.", 404, "NOT_FOUND");
      }

      return updated;
    } catch (error) {
      if (error instanceof AppError) throw error;
      this.handleDbError(error);
    }
  }

  async deleteLecture(id: string) {
    try {
      const deleted = await this.lectureRepo.delete(id);

      if (!deleted) {
        throw new AppError("Lecture not found.", 404, "NOT_FOUND");
      }

      return deleted;
    } catch (error) {
      if (error instanceof AppError) throw error;
      this.handleDbError(error);
    }
  }
}

export const lectureService = new LectureService();