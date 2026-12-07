import {
  LectureRepository,
  type NewLecture,
  type UpdateLecture,
} from "@/server/repositories/academic/lecture-repository";
import { ChapterRepository } from "@/server/repositories/academic/chapter-repository";
import { AppError, getPgError } from "@/helper/errors/app-error";

export class LectureService {
  constructor(
    private readonly lectureRepo = new LectureRepository(),
    private readonly chapterRepo = new ChapterRepository(),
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

    if (pgError?.code === "23514") {
      throw new AppError(
        "Duration must be greater than 0.",
        400,
        "INVALID_DURATION",
        "durationMinutes",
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
    durationMinutes: number | null;
    lectureType: string;
    scheduledAt: Date | null;
  }) {
    if (!data.title.trim()) {
      throw new AppError(
        "Lecture title cannot be empty.",
        400,
        "INVALID_TITLE",
        "title",
      );
    }

    if (
      data.durationMinutes !== null &&
      (!Number.isInteger(data.durationMinutes) || data.durationMinutes <= 0)
    ) {
      throw new AppError(
        "Lecture duration must be a positive whole number.",
        400,
        "INVALID_DURATION",
        "durationMinutes",
      );
    }

    if (data.lectureType === "LIVE" && !data.scheduledAt) {
      throw new AppError(
        "Scheduled date/time is required for LIVE lectures.",
        400,
        "SCHEDULE_REQUIRED",
        "scheduledAt",
      );
    }

    if (data.scheduledAt === null && data.lectureType !== "VOD") {
      throw new AppError(
        "Only VOD lectures can have no scheduled date/time.",
        400,
        "INVALID_SCHEDULE",
        "scheduledAt",
      );
    }
  }

  async createLecture(data: NewLecture) {
    const lectureType = data.lectureType ?? "LIVE";

    this.validateLectureData({
      title: data.title,
      durationMinutes: data.durationMinutes ?? null,
      lectureType,
      scheduledAt: data.scheduledAt ?? null,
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
      durationMinutes:
        data.durationMinutes !== undefined
          ? data.durationMinutes
          : existing.durationMinutes,
      lectureType: data.lectureType ?? existing.lectureType,
      scheduledAt:
        data.scheduledAt !== undefined
          ? data.scheduledAt
          : existing.scheduledAt,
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