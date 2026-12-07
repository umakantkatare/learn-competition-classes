import { db } from "@/db";
import {
  BatchRepository,
  type Batch,
  type BatchPagination,
  type UpdateBatch,
} from "@/server/repositories/academic/batch-repository";
import { ExaminationRepository } from "@/server/repositories/academic/examination-repository";
import { AppError, getPgError } from "@/helper/errors/app-error";
import type {
  CreateBatchInput,
  UpdateBatchInput,
} from "@/validations/academic/batch-validation";

type BatchStatus = "UPCOMING" | "ONGOING" | "COMPLETED";

interface BatchStatusUpdateStats {
  date: string;
  totalProcessed: number;
  upcomingToOngoing: number;
  ongoingToCompleted: number;
  upcomingToCompleted: number;
  unchanged: number;
}

export class BatchService {
  constructor(
    private readonly batchRepo = new BatchRepository(),
    private readonly examinationRepo = new ExaminationRepository(),
  ) {}

  // --------------------------------------------------
  // Error Handler
  // --------------------------------------------------

  private handleDbError(error: unknown): never {
    const pgError = getPgError(error);

    if (pgError?.code === "23505") {
      const constraint = pgError.constraint ?? "";
      const detail = pgError.detail ?? "";

      if (constraint.includes("slug") || detail.includes("(slug)")) {
        throw new AppError(
          "A batch with this slug already exists.",
          409,
          "DUPLICATE_SLUG",
          "slug",
        );
      }

      throw new AppError("Batch already exists.", 409, "CONFLICT");
    }

    if (pgError?.code === "23503") {
      const constraint = pgError.constraint ?? "";

      if (constraint.includes("examination")) {
        throw new AppError(
          "The specified examination does not exist.",
          400,
          "INVALID_EXAMINATION",
          "examinationId",
        );
      }

      if (constraint.includes("subject")) {
        throw new AppError(
          "One or more selected subjects do not exist.",
          400,
          "INVALID_SUBJECT",
          "subjects",
        );
      }

      if (constraint.includes("teacher")) {
        throw new AppError(
          "One or more selected teachers do not exist.",
          400,
          "INVALID_TEACHER",
          "subjects",
        );
      }

      throw new AppError(
        "Cannot perform this action because related records exist.",
        409,
        "FOREIGN_KEY_VIOLATION",
      );
    }

    throw error;
  }

  // --------------------------------------------------
  // Date & Validation Helpers
  // --------------------------------------------------

  private getIndiaDateKey(value: Date | string): string {
    if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
      return value;
    }

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
      throw new AppError("Invalid batch date.", 400, "INVALID_DATE");
    }

    return new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Kolkata",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(date);
  }

  private validateStartDate(startDate: Date | string): void {
    const today = this.getIndiaDateKey(new Date());
    const selectedDate = this.getIndiaDateKey(startDate);

    if (selectedDate < today) {
      throw new AppError(
        "Batch start date cannot be earlier than today's date.",
        400,
        "INVALID_START_DATE",
        "startDate",
      );
    }
  }

  private validatePricing(
    isFree: boolean,
    originalPrice: number,
    discountPrice: number,
  ): void {
    if (
      !Number.isFinite(originalPrice) ||
      !Number.isFinite(discountPrice) ||
      originalPrice < 0 ||
      discountPrice < 0
    ) {
      throw new AppError(
        "Batch prices must be valid non-negative numbers.",
        400,
        "INVALID_PRICE",
        "originalPrice",
      );
    }

    if (isFree && discountPrice !== 0) {
      throw new AppError(
        "Free batches must have zero discount price.",
        400,
        "INVALID_FREE_PRICE",
        "discountPrice",
      );
    }

    if (discountPrice > originalPrice) {
      throw new AppError(
        "Discount price cannot be greater than the original price.",
        400,
        "INVALID_DISCOUNT_PRICE",
        "discountPrice",
      );
    }
  }

  private validateSchedule(
    expiryDate: Date | string | null,
    validityMonths: number | null,
  ): void {
    const hasExpiryDate = expiryDate !== null;
    const hasValidityMonths = validityMonths !== null;

    if (hasExpiryDate === hasValidityMonths) {
      throw new AppError(
        "Provide either expiry date or validity months, not both.",
        400,
        "INVALID_SCHEDULE",
        "expiryDate",
      );
    }

    if (
      validityMonths !== null &&
      (!Number.isInteger(validityMonths) || validityMonths <= 0)
    ) {
      throw new AppError(
        "Validity months must be a positive integer.",
        400,
        "INVALID_VALIDITY",
        "validityMonths",
      );
    }
  }

  private validateExpiryDate(
    startDate: Date | string,
    expiryDate: Date | string | null,
  ): void {
    if (!expiryDate) return;

    const startDateKey = this.getIndiaDateKey(startDate);
    const expiryDateKey = this.getIndiaDateKey(expiryDate);

    if (expiryDateKey <= startDateKey) {
      throw new AppError(
        "Expiry date must be after the start date.",
        400,
        "INVALID_EXPIRY_DATE",
        "expiryDate",
      );
    }
  }

  private async ensureActiveExamination(examinationId: string): Promise<void> {
    const examination = await this.examinationRepo.findById(examinationId);

    if (!examination) {
      throw new AppError(
        "The specified examination does not exist.",
        404,
        "EXAMINATION_NOT_FOUND",
        "examinationId",
      );
    }

    if (!examination.isActive) {
      throw new AppError(
        "Cannot assign a batch to an inactive examination.",
        400,
        "INACTIVE_EXAMINATION",
        "examinationId",
      );
    }
  }

  private calculateExpiryDate(
    startDate: Date | string,
    validityMonths: number,
  ): string {
    const dateKey = this.getIndiaDateKey(startDate);
    const [year, month, day] = dateKey.split("-").map(Number);

    const targetMonth = month - 1 + validityMonths;
    const targetYear = year + Math.floor(targetMonth / 12);
    const normalizedMonth = targetMonth % 12;

    const lastDay = new Date(
      Date.UTC(targetYear, normalizedMonth + 1, 0),
    ).getUTCDate();

    const expiryDay = Math.min(day, lastDay);

    return [
      targetYear,
      String(normalizedMonth + 1).padStart(2, "0"),
      String(expiryDay).padStart(2, "0"),
    ].join("-");
  }

  private calculateBatchStatus(
    startDate: Date | string,
    expiryDate: Date | string | null,
    validityMonths: number | null,
    today: string,
  ): BatchStatus {
    const startDateKey = this.getIndiaDateKey(startDate);

    const expiryDateKey = expiryDate
      ? this.getIndiaDateKey(expiryDate)
      : validityMonths !== null
        ? this.calculateExpiryDate(startDate, validityMonths)
        : null;

    if (!expiryDateKey) {
      throw new AppError(
        "Batch expiry date or validity months are required.",
        400,
        "INVALID_SCHEDULE",
      );
    }

    if (today >= expiryDateKey) return "COMPLETED";
    if (today < startDateKey) return "UPCOMING";
    return "ONGOING";
  }

  // --------------------------------------------------
  // Enrichment (Subjects + Active Teachers)
  // --------------------------------------------------

  private async enrichBatches(batches: Batch[]) {
    if (batches.length === 0) return [];

    const batchIds = batches.map((b) => b.id);
    const { subjectRows, teacherRows } =
      await this.batchRepo.findSubjectsAndTeachersByBatchIds(batchIds);

    // Group teachers by `${batchId}:${subjectId}`
    const teachersMap = new Map<
      string,
      Array<{
        teacherId: string;
        experienceYears: number;
        qualification: string | null;
        bio: string | null;
        user: { id: string; name: string; image: string | null };
      }>
    >();

    for (const row of teacherRows) {
      const key = `${row.batchId}:${row.subjectId}`;
      const list = teachersMap.get(key) ?? [];
      list.push({
        teacherId: row.teacherId,
        experienceYears: row.experienceYears,
        qualification: row.qualification,
        bio: row.bio,
        user: row.user,
      });
      teachersMap.set(key, list);
    }

    // Group subjects by batchId
    const subjectsMap = new Map<
      string,
      Array<{
        subjectId: string;
        name: string;
        sortOrder: number;
        teachers: ReturnType<typeof teachersMap.get> extends infer T
          ? NonNullable<T>
          : never;
      }>
    >();

    for (const row of subjectRows) {
      const key = `${row.batchId}:${row.subjectId}`;
      const list = subjectsMap.get(row.batchId) ?? [];
      list.push({
        subjectId: row.subjectId,
        name: row.subjectName,
        sortOrder: row.sortOrder,
        teachers: teachersMap.get(key) ?? [],
      });
      subjectsMap.set(row.batchId, list);
    }

    return batches.map((b) => ({
      ...b,
      subjects: subjectsMap.get(b.id) ?? [],
    }));
  }

  private async enrichBatch(batchItem: Batch) {
    const [enriched] = await this.enrichBatches([batchItem]);
    return enriched;
  }

  // --------------------------------------------------
  // Create Batch
  // --------------------------------------------------

  async createBatch(data: CreateBatchInput, userId: string) {
    const { subjects = [], ...batchData } = data;

    await this.ensureActiveExamination(batchData.examinationId);

    this.validateStartDate(batchData.startDate);
    this.validatePricing(
      batchData.isFree,
      Number(batchData.originalPrice),
      Number(batchData.discountPrice),
    );
    this.validateSchedule(
      batchData.expiryDate ?? null,
      batchData.validityMonths ?? null,
    );
    this.validateExpiryDate(batchData.startDate, batchData.expiryDate ?? null);

    try {
      const createdBatch = await db.transaction(async (tx) => {
        const newBatch = await this.batchRepo.create(
          {
            ...batchData,
            features: batchData.features ?? [],
            thumbnailFileId: batchData.thumbnailFileId ?? null,
            previewVideo: batchData.previewVideo ?? null,
            previewVideoFileId: batchData.previewVideoFileId ?? null,
            createdBy: userId,
          },
          tx,
        );

        if (subjects.length > 0) {
          await this.batchRepo.syncSubjectsAndTeachers(
            newBatch.id,
            subjects,
            tx,
          );
        }

        return newBatch;
      });

      return this.enrichBatch(createdBatch);
    } catch (error) {
      if (error instanceof AppError) throw error;
      this.handleDbError(error);
    }
  }

  // --------------------------------------------------
  // Read Batches
  // --------------------------------------------------

  async getAllBatches() {
    const batches = await this.batchRepo.findAll();
    return this.enrichBatches(batches);
  }

  async getPaginatedBatches(pagination?: BatchPagination) {
    const result = await this.batchRepo.findPaginated(pagination);
    return {
      ...result,
      data: await this.enrichBatches(result.data),
    };
  }

  async getAllPublishedBatches() {
    const batches = await this.batchRepo.findAllPublished();
    return this.enrichBatches(batches);
  }

  async getPublishedPaginatedBatches(pagination?: BatchPagination) {
    const result = await this.batchRepo.findPublishedPaginated(pagination);
    return {
      ...result,
      data: await this.enrichBatches(result.data),
    };
  }

  async getBatchById(id: string) {
    const batchItem = await this.batchRepo.findById(id);

    if (!batchItem) {
      throw new AppError("Batch not found.", 404, "NOT_FOUND");
    }

    return this.enrichBatch(batchItem);
  }

  async getPublishedBatchById(id: string) {
    const batchItem = await this.batchRepo.findPublishedById(id);

    if (!batchItem) {
      throw new AppError("Batch not found.", 404, "NOT_FOUND");
    }

    return this.enrichBatch(batchItem);
  }

  async getBatchBySlug(slug: string) {
    const batchItem = await this.batchRepo.findPublishedBySlug(slug);

    if (!batchItem) {
      throw new AppError("Batch not found.", 404, "NOT_FOUND");
    }

    return this.enrichBatch(batchItem);
  }

  async getBatchesByExamination(examinationId: string) {
    const examination = await this.examinationRepo.findById(examinationId);

    if (!examination) {
      throw new AppError(
        "Examination not found.",
        404,
        "EXAMINATION_NOT_FOUND",
      );
    }

    const batches = await this.batchRepo.findByExaminationId(examinationId);
    return this.enrichBatches(batches);
  }

  // --------------------------------------------------
  // Update Batch
  // --------------------------------------------------

  async updateBatch(id: string, data: UpdateBatchInput) {
    if (Object.keys(data).length === 0) {
      throw new AppError(
        "At least one field is required to update a batch.",
        400,
        "EMPTY_UPDATE",
      );
    }

    const currentBatch = await this.batchRepo.findById(id);

    if (!currentBatch) {
      throw new AppError("Batch not found.", 404, "NOT_FOUND");
    }

    const { subjects, ...batchData } = data;

    if (
      batchData.examinationId !== undefined &&
      batchData.examinationId !== currentBatch.examinationId
    ) {
      await this.ensureActiveExamination(batchData.examinationId);
    }

    const finalOriginalPrice = Number(
      batchData.originalPrice ?? currentBatch.originalPrice,
    );
    const finalDiscountPrice = Number(
      batchData.discountPrice ?? currentBatch.discountPrice,
    );
    const finalIsFree = batchData.isFree ?? currentBatch.isFree;

    this.validatePricing(finalIsFree, finalOriginalPrice, finalDiscountPrice);

    const finalStartDate = batchData.startDate ?? currentBatch.startDate;
    let finalExpiryDate: Date | string | null = currentBatch.expiryDate;
    let finalValidityMonths: number | null = currentBatch.validityMonths;

    if (batchData.expiryDate !== undefined && batchData.expiryDate !== null) {
      finalExpiryDate = batchData.expiryDate;
      finalValidityMonths = null;
    } else if (
      batchData.validityMonths !== undefined &&
      batchData.validityMonths !== null
    ) {
      finalValidityMonths = batchData.validityMonths;
      finalExpiryDate = null;
    } else if (
      batchData.expiryDate === null &&
      batchData.validityMonths === undefined
    ) {
      finalExpiryDate = null;
    } else if (
      batchData.validityMonths === null &&
      batchData.expiryDate === undefined
    ) {
      finalValidityMonths = null;
    }

    this.validateSchedule(finalExpiryDate, finalValidityMonths);
    this.validateExpiryDate(finalStartDate, finalExpiryDate);

    const updateData: UpdateBatch = { ...batchData };
    const scheduleChanged =
      batchData.expiryDate !== undefined ||
      batchData.validityMonths !== undefined;

    if (scheduleChanged) {
      updateData.expiryDate = finalExpiryDate as Date | null;
      updateData.validityMonths = finalValidityMonths;
    }

    try {
      const updatedBatch = await db.transaction(async (tx) => {
        let latest = currentBatch;

        if (Object.keys(updateData).length > 0) {
          const result = await this.batchRepo.update(id, updateData, tx);
          if (!result) {
            throw new AppError("Batch not found.", 404, "NOT_FOUND");
          }
          latest = result;
        }

        if (subjects !== undefined) {
          await this.batchRepo.syncSubjectsAndTeachers(id, subjects, tx);
        }

        return latest;
      });

      return this.enrichBatch(updatedBatch);
    } catch (error) {
      if (error instanceof AppError) throw error;
      this.handleDbError(error);
    }
  }

  // --------------------------------------------------
  // Cron: Bulk Update Batch Statuses
  // --------------------------------------------------

  async updateBatchStatuses(): Promise<BatchStatusUpdateStats> {
    const today = this.getIndiaDateKey(new Date());
    const stats: BatchStatusUpdateStats = {
      date: today,
      totalProcessed: 0,
      upcomingToOngoing: 0,
      ongoingToCompleted: 0,
      upcomingToCompleted: 0,
      unchanged: 0,
    };

    await db.transaction(async (tx) => {
      const batches = await this.batchRepo.findAll(tx);
      stats.totalProcessed = batches.length;

      const toOngoingIds: string[] = [];
      const toCompletedIds: string[] = [];

      for (const b of batches) {
        const nextStatus = this.calculateBatchStatus(
          b.startDate,
          b.expiryDate,
          b.validityMonths,
          today,
        );

        if (b.status === nextStatus) {
          stats.unchanged++;
          continue;
        }

        if (nextStatus === "ONGOING") {
          toOngoingIds.push(b.id);
          if (b.status === "UPCOMING") stats.upcomingToOngoing++;
        } else if (nextStatus === "COMPLETED") {
          toCompletedIds.push(b.id);
          if (b.status === "ONGOING") stats.ongoingToCompleted++;
          if (b.status === "UPCOMING") stats.upcomingToCompleted++;
        }
      }

      await Promise.all([
        this.batchRepo.bulkUpdateStatus(toOngoingIds, "ONGOING", tx),
        this.batchRepo.bulkUpdateStatus(toCompletedIds, "COMPLETED", tx),
      ]);
    });

    return stats;
  }

  // --------------------------------------------------
  // Publish / Unpublish / Delete
  // --------------------------------------------------

  async publishBatch(id: string) {
    const batchItem = await this.batchRepo.findById(id);

    if (!batchItem) {
      throw new AppError("Batch not found.", 404, "NOT_FOUND");
    }

    await this.ensureActiveExamination(batchItem.examinationId);

    const published = await this.batchRepo.publish(id);

    if (!published) {
      throw new AppError("Failed to publish batch.", 500, "PUBLISH_FAILED");
    }

    return this.enrichBatch(published);
  }

  async unpublishBatch(id: string) {
    const unpublished = await this.batchRepo.unpublish(id);

    if (!unpublished) {
      throw new AppError("Batch not found.", 404, "NOT_FOUND");
    }

    return this.enrichBatch(unpublished);
  }

  async deleteBatch(id: string) {
    try {
      const deleted = await this.batchRepo.delete(id);

      if (!deleted) {
        throw new AppError("Batch not found.", 404, "NOT_FOUND");
      }

      return deleted;
    } catch (error) {
      if (error instanceof AppError) throw error;
      this.handleDbError(error);
    }
  }
}

export const batchService = new BatchService();
