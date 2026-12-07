import {
  ExamCategoryRepository,
  type NewExamCategory,
  type UpdateExamCategory,
} from "@/server/repositories/academic/exam-category-repository";
import { AppError, getPgError } from "@/helper/errors/app-error";

export class ExamCategoryService {
  constructor(
    private readonly categoryRepo = new ExamCategoryRepository(),
  ) {}

  private handleUniqueError(error: unknown): never {
    const pgError = getPgError(error);

    if (pgError?.code === "23505") {
      const constraint = pgError.constraint ?? "";
      const detail = pgError.detail ?? "";

      if (constraint.includes("slug") || detail.includes("(slug)")) {
        throw new AppError(
          "An exam category with this slug already exists.",
          409,
          "DUPLICATE_SLUG",
          "slug",
        );
      }

      if (constraint.includes("name") || detail.includes("(name)")) {
        throw new AppError(
          "An exam category with this name already exists.",
          409,
          "DUPLICATE_NAME",
          "name",
        );
      }

      throw new AppError(
        "Exam category already exists.",
        409,
        "CONFLICT",
      );
    }

    throw error;
  }

  async createCategory(data: NewExamCategory) {
    try {
      const created = await this.categoryRepo.create(data);

      if (!created) {
        throw new AppError(
          "Failed to create exam category.",
          500,
          "CREATE_FAILED",
        );
      }

      return created;
    } catch (error) {
      if (error instanceof AppError) throw error;
      this.handleUniqueError(error);
    }
  }

  async getCategoryById(id: string) {
    const category = await this.categoryRepo.findById(id);

    if (!category) {
      throw new AppError("Exam category not found.", 404, "NOT_FOUND");
    }

    return category;
  }

  async getCategoryBySlug(slug: string) {
    const category = await this.categoryRepo.findBySlug(slug);

    if (!category) {
      throw new AppError("Exam category not found.", 404, "NOT_FOUND");
    }

    return category;
  }

  async getAllCategories() {
    return this.categoryRepo.findAllCategories();
  }

  async getActiveCategories() {
    return this.categoryRepo.findAllActive();
  }

  async updateCategory(id: string, data: UpdateExamCategory) {
    if (Object.keys(data).length === 0) {
      throw new AppError(
        "At least one field is required to update a category.",
        400,
        "EMPTY_UPDATE",
      );
    }

    try {
      const updated = await this.categoryRepo.update(id, data);

      if (!updated) {
        throw new AppError("Exam category not found.", 404, "NOT_FOUND");
      }

      return updated;
    } catch (error) {
      if (error instanceof AppError) throw error;
      this.handleUniqueError(error);
    }
  }

  async deactivateCategory(id: string) {
    const deactivated = await this.categoryRepo.deactivate(id);

    if (!deactivated) {
      throw new AppError("Exam category not found.", 404, "NOT_FOUND");
    }

    return deactivated;
  }
}