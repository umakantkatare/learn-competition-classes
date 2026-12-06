import {
  ExaminationRepository,
  type NewExamination,
  type UpdateExamination,
} from "@/server/repositories/academic/examination-repository";
import { ExamCategoryRepository } from "@/server/repositories/academic/exam-category-repository";
import { AppError, getPgError } from "@/helper/errors/app-error";

export class ExaminationService {
  constructor(
    private readonly examinationRepo = new ExaminationRepository(),
    private readonly categoryRepo = new ExamCategoryRepository(),
  ) {}

  private handleDbError(error: unknown): never {
    const pgError = getPgError(error);

    if (pgError?.code === "23505") {
      const constraint = pgError.constraint ?? "";
      const detail = pgError.detail ?? "";

      if (constraint.includes("slug") || detail.includes("(slug)")) {
        throw new AppError(
          "An examination with this slug already exists.",
          409,
          "DUPLICATE_SLUG",
          "slug",
        );
      }

      throw new AppError("Examination already exists.", 409, "CONFLICT");
    }

    if (pgError?.code === "23503") {
      throw new AppError(
        "The specified exam category does not exist.",
        400,
        "INVALID_CATEGORY",
        "categoryId",
      );
    }

    throw error;
  }

  private async ensureActiveCategory(categoryId: string) {
    const category = await this.categoryRepo.findById(categoryId);

    if (!category) {
      throw new AppError(
        "Exam category not found.",
        404,
        "CATEGORY_NOT_FOUND",
        "categoryId",
      );
    }

    if (!category.isActive) {
      throw new AppError(
        "Cannot assign an examination to an inactive category.",
        400,
        "INACTIVE_CATEGORY",
        "categoryId",
      );
    }
  }

  async createExamination(data: NewExamination) {
    await this.ensureActiveCategory(data.categoryId);

    try {
      const created = await this.examinationRepo.create(data);

      if (!created) {
        throw new AppError(
          "Failed to create examination.",
          500,
          "CREATE_FAILED",
        );
      }

      return created;
    } catch (error) {
      if (error instanceof AppError) throw error;
      this.handleDbError(error);
    }
  }

  async getAllExaminations() {
    return this.examinationRepo.getAllExaminations();
  }

  async getExaminationById(id: string) {
    const exam = await this.examinationRepo.findById(id);

    if (!exam) {
      throw new AppError("Examination not found.", 404, "NOT_FOUND");
    }

    return exam;
  }

  async getExaminationBySlug(slug: string) {
    const exam = await this.examinationRepo.findBySlug(slug);

    if (!exam) {
      throw new AppError("Examination not found.", 404, "NOT_FOUND");
    }

    return exam;
  }

  async getExaminationsByCategory(categoryId: string) {
    const category = await this.categoryRepo.findById(categoryId);

    if (!category) {
      throw new AppError(
        "Exam category not found.",
        404,
        "CATEGORY_NOT_FOUND",
      );
    }

    return this.examinationRepo.findByCategory(categoryId);
  }

  async getActiveExaminationsByCategory(categoryId: string) {
    return this.examinationRepo.findActiveByCategory(categoryId);
  }

  async updateExamination(id: string, data: UpdateExamination) {
    if (Object.keys(data).length === 0) {
      throw new AppError(
        "At least one field is required to update an examination.",
        400,
        "EMPTY_UPDATE",
      );
    }

    if (data.categoryId) {
      await this.ensureActiveCategory(data.categoryId);
    }

    try {
      const updated = await this.examinationRepo.update(id, data);

      if (!updated) {
        throw new AppError("Examination not found.", 404, "NOT_FOUND");
      }

      return updated;
    } catch (error) {
      if (error instanceof AppError) throw error;
      this.handleDbError(error);
    }
  }

  async deactivateExamination(id: string) {
    const deactivated = await this.examinationRepo.deactivate(id);

    if (!deactivated) {
      throw new AppError("Examination not found.", 404, "NOT_FOUND");
    }

    return deactivated;
  }
}