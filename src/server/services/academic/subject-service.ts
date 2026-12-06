import {
  SubjectRepository,
  type NewSubject,
  type UpdateSubject,
} from "@/server/repositories/academic/subject-repository";
import { AppError, getPgError } from "@/helper/errors/app-error";

export class SubjectService {
  constructor(private readonly subjectRepo = new SubjectRepository()) {}

  private handleDbError(error: unknown): never {
    const pgError = getPgError(error);

    if (pgError?.code === "23505") {
      throw new AppError(
        "A subject with this name already exists.",
        409,
        "DUPLICATE_SUBJECT",
        "name",
      );
    }

    if (pgError?.code === "23514") {
      throw new AppError(
        "Subject name cannot be empty.",
        400,
        "INVALID_SUBJECT_NAME",
        "name",
      );
    }

    if (pgError?.code === "23503") {
      throw new AppError(
        "Cannot delete this subject because it is still referenced by other records.",
        409,
        "SUBJECT_IN_USE",
      );
    }

    throw error;
  }

  async createSubject(data: NewSubject) {
    const name = data.name?.trim();

    if (!name) {
      throw new AppError(
        "Subject name cannot be empty.",
        400,
        "INVALID_SUBJECT_NAME",
        "name",
      );
    }

    try {
      const created = await this.subjectRepo.create({ ...data, name });

      if (!created) {
        throw new AppError("Failed to create subject.", 500, "CREATE_FAILED");
      }

      return created;
    } catch (error) {
      if (error instanceof AppError) throw error;
      this.handleDbError(error);
    }
  }

  async getSubjectById(id: string) {
    const existing = await this.subjectRepo.findById(id);

    if (!existing) {
      throw new AppError("Subject not found.", 404, "NOT_FOUND");
    }

    return existing;
  }

  async getAllSubjects() {
    return this.subjectRepo.findAll();
  }

  async getSubjectsByBatchId(batchId: string) {
    return this.subjectRepo.findByBatchId(batchId);
  }

  async updateSubject(id: string, data: UpdateSubject) {
    const name = data.name?.trim();

    if (!name) {
      throw new AppError(
        "Subject name cannot be empty.",
        400,
        "INVALID_SUBJECT_NAME",
        "name",
      );
    }

    try {
      const updated = await this.subjectRepo.update(id, { name });

      if (!updated) {
        throw new AppError("Subject not found.", 404, "NOT_FOUND");
      }

      return updated;
    } catch (error) {
      if (error instanceof AppError) throw error;
      this.handleDbError(error);
    }
  }

  async deleteSubject(id: string) {
    try {
      const deleted = await this.subjectRepo.delete(id);

      if (!deleted) {
        throw new AppError("Subject not found.", 404, "NOT_FOUND");
      }

      return deleted;
    } catch (error) {
      if (error instanceof AppError) throw error;
      this.handleDbError(error);
    }
  }
}

export const subjectService = new SubjectService();