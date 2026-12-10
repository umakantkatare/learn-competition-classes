import { db } from "@/db";
import {
  ChapterRepository,
  type NewChapter,
  type UpdateChapter,
} from "@/server/repositories/academic/chapter-repository";
import { SubjectRepository } from "@/server/repositories/academic/subject-repository";
import { BatchSubjectRepository } from "@/server/repositories/academic/batch-subject-repository";
import { AppError, getPgError } from "@/helper/errors/app-error";

export class ChapterService {
  constructor(
    private readonly chapterRepo = new ChapterRepository(),
    private readonly subjectRepo = new SubjectRepository(),
    private readonly batchSubjectRepo = new BatchSubjectRepository(),
  ) {}

  private handleDbError(error: unknown): never {
    const pgError = getPgError(error);

    if (pgError?.code === "23503") {
      const constraint = pgError.constraint ?? "";

      if (constraint.includes("batch_chapters_batch_subject")) {
        throw new AppError(
          "The selected subject is not assigned to this batch.",
          400,
          "BATCH_SUBJECT_MISMATCH",
          "subjectId",
        );
      }

      if (constraint.includes("subject")) {
        throw new AppError(
          "The specified subject does not exist.",
          404,
          "SUBJECT_NOT_FOUND",
          "subjectId",
        );
      }

      throw new AppError(
        "Cannot perform this action because related records exist.",
        409,
        "CHAPTER_IN_USE",
      );
    }

    if (pgError?.code === "23505") {
      throw new AppError("Chapter already exists.", 409, "CONFLICT");
    }

    if (pgError?.code === "23514") {
      throw new AppError(
        "Invalid chapter data provided.",
        400,
        "CHECK_VIOLATION",
      );
    }

    throw error;
  }

  async createChapter(data: NewChapter & { batchId?: string }) {
    const title = data.title?.trim();
    const { batchId, ...chapterData } = data;

    if (!title) {
      throw new AppError(
        "Chapter title cannot be empty.",
        400,
        "INVALID_TITLE",
        "title",
      );
    }

    if (data.sortOrder !== undefined && data.sortOrder < 1) {
      throw new AppError(
        "Sort order must be 1 or greater.",
        400,
        "INVALID_SORT_ORDER",
        "sortOrder",
      );
    }

    try {
      return await db.transaction(async (tx) => {
        const subject = await this.subjectRepo.findById(data.subjectId, tx);
        if (!subject) {
          throw new AppError(
            "The specified subject does not exist.",
            404,
            "SUBJECT_NOT_FOUND",
            "subjectId",
          );
        }

        if (
          batchId &&
          !(await this.batchSubjectRepo.exists(
            batchId,
            data.subjectId,
            tx,
          ))
        ) {
          throw new AppError(
            "The selected subject is not assigned to this batch.",
            400,
            "BATCH_SUBJECT_MISMATCH",
            "subjectId",
          );
        }

        if (batchId) {
          const existingChapters =
            await this.chapterRepo.findByBatchAndSubject(
              batchId,
              data.subjectId,
              tx,
            );
          if (
            existingChapters.some(
              (chapter) =>
                chapter.title.trim().toLowerCase() === title.toLowerCase(),
            )
          ) {
            throw new AppError(
              "A chapter with this title already exists for the selected batch and subject.",
              409,
              "CHAPTER_ALREADY_EXISTS",
              "title",
            );
          }
        }

        const sortOrder =
          data.sortOrder ??
          (await this.chapterRepo.getNextSortOrder(data.subjectId, tx));

        const created = await this.chapterRepo.create(
          {
            ...chapterData,
            title,
            sortOrder,
          },
          tx,
        );

        if (!created) {
          throw new AppError("Failed to create chapter.", 500, "CREATE_FAILED");
        }

        if (batchId) {
          const associated = await this.chapterRepo.associateWithBatch(
            batchId,
            data.subjectId,
            created.id,
            tx,
          );

          if (!associated) {
            throw new AppError(
              "The chapter is already associated with this batch.",
              409,
              "DUPLICATE_ASSOCIATION",
            );
          }
        }

        return created;
      });
    } catch (error) {
      if (error instanceof AppError) throw error;
      this.handleDbError(error);
    }
  }

  async getChapterById(id: string) {
    const existing = await this.chapterRepo.findById(id);

    if (!existing) {
      throw new AppError("Chapter not found.", 404, "NOT_FOUND");
    }

    return existing;
  }

  async getChaptersBySubject(subjectId: string) {
    const [subject, chapters] = await Promise.all([
      this.subjectRepo.findById(subjectId),
      this.chapterRepo.findBySubjectId(subjectId),
    ]);

    if (!subject) {
      throw new AppError(
        "Subject not found.",
        404,
        "SUBJECT_NOT_FOUND",
        "subjectId",
      );
    }

    return chapters;
  }

  async getChaptersByBatchAndSubject(batchId: string, subjectId: string) {
    const [subject, batchHasSubject] = await Promise.all([
      this.subjectRepo.findById(subjectId),
      this.batchSubjectRepo.exists(batchId, subjectId),
    ]);

    if (!subject) {
      throw new AppError(
        "Subject not found.",
        404,
        "SUBJECT_NOT_FOUND",
        "subjectId",
      );
    }

    if (!batchHasSubject) {
      throw new AppError(
        "The selected subject is not assigned to this batch.",
        400,
        "BATCH_SUBJECT_MISMATCH",
        "subjectId",
      );
    }

    return this.chapterRepo.findByBatchAndSubject(batchId, subjectId);
  }

  async updateChapter(id: string, data: UpdateChapter) {
    if (Object.keys(data).length === 0) {
      throw new AppError(
        "At least one field is required to update a chapter.",
        400,
        "EMPTY_UPDATE",
      );
    }

    const updateData: UpdateChapter = { ...data };

    if (data.title !== undefined) {
      const title = data.title.trim();

      if (!title) {
        throw new AppError(
          "Chapter title cannot be empty.",
          400,
          "INVALID_TITLE",
          "title",
        );
      }

      updateData.title = title;
    }

    if (data.sortOrder !== undefined && data.sortOrder < 1) {
      throw new AppError(
        "Sort order must be 1 or greater.",
        400,
        "INVALID_SORT_ORDER",
        "sortOrder",
      );
    }

    try {
      const updated = await this.chapterRepo.update(id, updateData);

      if (!updated) {
        throw new AppError("Chapter not found.", 404, "NOT_FOUND");
      }

      return updated;
    } catch (error) {
      if (error instanceof AppError) throw error;
      this.handleDbError(error);
    }
  }

  async deleteChapter(id: string) {
    try {
      return await db.transaction(async (tx) => {
        const deleted = await this.chapterRepo.delete(id, tx);

        if (!deleted) {
          throw new AppError("Chapter not found.", 404, "NOT_FOUND");
        }

        await this.chapterRepo.decrementSortOrderAfter(
          deleted.subjectId,
          deleted.sortOrder,
          tx,
        );

        return deleted;
      });
    } catch (error) {
      if (error instanceof AppError) throw error;
      this.handleDbError(error);
    }
  }
}

export const chapterService = new ChapterService();