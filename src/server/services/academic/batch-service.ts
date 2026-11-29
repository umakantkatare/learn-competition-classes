import { db } from "@/db";

import {
  BatchRepository,
  type Batch,
  type UpdateBatch,
} from "@/server/repositories/academic/batch-repository";

import { ExaminationRepository } from "@/server/repositories/academic/examination-repository";
import { BatchTeacherRepository } from "@/server/repositories/academic/batch-teacher-repository";
import { TeacherRepository } from "@/server/repositories/academic/teacher-repository";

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
  private readonly batchRepo: BatchRepository;
  private readonly examinationRepo: ExaminationRepository;
  private readonly batchTeacherRepo: BatchTeacherRepository;
  private readonly teacherRepo: TeacherRepository;

  constructor() {
    this.batchRepo = new BatchRepository();
    this.examinationRepo = new ExaminationRepository();
    this.batchTeacherRepo = new BatchTeacherRepository();
    this.teacherRepo = new TeacherRepository();
  }

  // --------------------------------------------------
  // Date Helpers
  // --------------------------------------------------

  private getIndiaDateKey(value: Date | string): string {
    if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
      return value;
    }

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
      throw new Error("Invalid batch date.");
    }

    return new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Kolkata",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(date);
  }

  /**
   * Create-only validation.
   * Existing batches may have past start dates.
   */
  private validateStartDate(startDate: Date | string): void {
    const today = this.getIndiaDateKey(new Date());
    const selectedDate = this.getIndiaDateKey(startDate);

    if (selectedDate < today) {
      throw new Error("Batch start date cannot be earlier than today's date.");
    }
  }

  // --------------------------------------------------
  // Validation Helpers
  // --------------------------------------------------

  private async validateTeachers(teacherIds: string[]): Promise<void> {
    const uniqueTeacherIds = [...new Set(teacherIds)];

    if (uniqueTeacherIds.length === 0) return;

    const teachers = await this.teacherRepo.findManyByIds(uniqueTeacherIds);

    if (teachers.length !== uniqueTeacherIds.length) {
      throw new Error("One or more teacher profiles were not found.");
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
      throw new Error("Batch prices must be valid non-negative numbers.");
    }

    if (isFree && (originalPrice !== 0 || discountPrice !== 0)) {
      throw new Error(
        "Free batches must have zero original and discount prices.",
      );
    }

    if (!isFree && discountPrice > originalPrice) {
      throw new Error(
        "Discount price cannot be greater than the original price.",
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
      throw new Error(
        "Provide either expiry date or validity months, not both.",
      );
    }

    if (
      validityMonths !== null &&
      (!Number.isInteger(validityMonths) || validityMonths <= 0)
    ) {
      throw new Error("Validity months must be a positive integer.");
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
      throw new Error("Expiry date must be after the start date.");
    }
  }

  // --------------------------------------------------
  // Expiry Calculation
  // --------------------------------------------------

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

  // --------------------------------------------------
  // Batch Status
  // --------------------------------------------------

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
      throw new Error("Batch expiry date or validity months are required.");
    }

    if (today >= expiryDateKey) {
      return "COMPLETED";
    }

    if (today < startDateKey) {
      return "UPCOMING";
    }

    return "ONGOING";
  }

  // --------------------------------------------------
  // Enrichment
  // --------------------------------------------------

  /**
   * Fetch teacher details in one repository query.
   * Avoids fetching each teacher individually.
   */
  private async enrichBatch(batch: Batch) {
    const assignments = await this.batchTeacherRepo.findTeachersByBatchId(
      batch.id,
    );

    return {
      ...batch,
      teachers: assignments.map((assignment) => ({
        batchId: assignment.batchId,
        teacherId: assignment.teacherId,
        teacher: assignment.teacher
          ? {
              ...assignment.teacher,
              user: assignment.user,
            }
          : null,
      })),
    };
  }

  /**
   * Fetch all teacher assignments for all batches in one query.
   * Avoids N+1 queries when returning multiple batches.
   */
  private async enrichBatches(batches: Batch[]) {
    if (batches.length === 0) return [];

    const batchIds = batches.map((batch) => batch.id);

    const assignments =
      await this.batchTeacherRepo.findTeachersByBatchIds(batchIds);

    const teachersByBatch = new Map<
      string,
      Array<{
        batchId: string;
        teacherId: string;
        teacher: (typeof assignments)[number]["teacher"] | null;
      }>
    >();

    for (const assignment of assignments) {
      const teacherAssignment = {
        batchId: assignment.batchId,
        teacherId: assignment.teacherId,
        teacher: assignment.teacher
          ? {
              ...assignment.teacher,
              user: assignment.user,
            }
          : null,
      };

      const current = teachersByBatch.get(assignment.batchId) ?? [];

      current.push(teacherAssignment);
      teachersByBatch.set(assignment.batchId, current);
    }

    return batches.map((batch) => ({
      ...batch,
      teachers: teachersByBatch.get(batch.id) ?? [],
    }));
  }

  // --------------------------------------------------
  // Create Batch
  // --------------------------------------------------

  async createBatch(data: CreateBatchInput, userId: string) {
    const { teacherIds = [], ...batchData } = data;

    // Validate examination
    const examination = await this.examinationRepo.findById(
      batchData.examinationId,
    );

    if (!examination) {
      throw new Error("The specified examination does not exist.");
    }

    if (!examination.isActive) {
      throw new Error("Cannot create a batch for an inactive examination.");
    }

    this.validateStartDate(batchData.startDate);

    // Validate pricing and schedule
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

    // Independent validations
    const [existingBatch] = await Promise.all([
      this.batchRepo.findBySlug(batchData.slug),
      this.validateTeachers(teacherIds),
    ]);

    if (existingBatch) {
      throw new Error("A batch with this slug already exists.");
    }

    // Create batch and assignments atomically
    const newBatch = await db.transaction(async (tx) => {
      const createdBatch = await this.batchRepo.create(
        {
          ...batchData,
          features: batchData.features ?? [],
          thumbnail: batchData.thumbnail ?? "",
          thumbnailFileId: batchData.thumbnailFileId ?? null,
          previewVideo: batchData.previewVideo ?? null,
          previewVideoFileId: batchData.previewVideoFileId ?? null,
          createdBy: userId,
        },
        tx,
      );

      if (teacherIds.length > 0) {
        await this.batchTeacherRepo.createMany(
          [...new Set(teacherIds)].map((teacherId) => ({
            batchId: createdBatch.id,
            teacherId,
          })),
          tx,
        );
      }

      return createdBatch;
    });

    return this.getBatchById(newBatch.id);
  }

  // --------------------------------------------------
  // Get Batches
  // --------------------------------------------------

  async getAllBatches() {
    const batches = await this.batchRepo.findAll();

    return this.enrichBatches(batches);
  }

  async getAllPublishedBatches() {
    const batches = await this.batchRepo.findAllPublished();

    return this.enrichBatches(batches);
  }

  async getPublishedBatchById(id: string) {
    const batch = await this.batchRepo.findPublishedById(id);

    if (!batch) {
      throw new Error("Batch not found.");
    }

    return this.enrichBatch(batch);
  }

  async getBatchById(id: string) {
    const batch = await this.batchRepo.findById(id);

    if (!batch) {
      throw new Error("Batch not found.");
    }

    return this.enrichBatch(batch);
  }

  async getBatchBySlug(slug: string) {
    const batch = await this.batchRepo.findPublishedBySlug(slug);

    if (!batch) {
      throw new Error("Batch not found.");
    }

    return this.enrichBatch(batch);
  }

  async getBatchesByExamination(examinationId: string) {
    const examination = await this.examinationRepo.findById(examinationId);

    if (!examination) {
      throw new Error("Examination not found.");
    }

    const batches = await this.batchRepo.findByExaminationId(examinationId);

    return this.enrichBatches(batches);
  }

  // --------------------------------------------------
  // Update Batch
  // --------------------------------------------------

  async updateBatch(id: string, data: UpdateBatchInput) {
    const currentBatch = await this.batchRepo.findById(id);

    if (!currentBatch) {
      throw new Error("Batch not found.");
    }

    const { teacherIds, ...batchData } = data;

    // Validate examination only when it changes
    const examinationChanged =
      batchData.examinationId !== undefined &&
      batchData.examinationId !== currentBatch.examinationId;

    if (examinationChanged) {
      const examination = await this.examinationRepo.findById(
        batchData.examinationId!,
      );

      if (!examination) {
        throw new Error("The specified examination does not exist.");
      }

      if (!examination.isActive) {
        throw new Error("Cannot assign an inactive examination.");
      }
    }

    // Validate slug only when it changes
    if (batchData.slug !== undefined && batchData.slug !== currentBatch.slug) {
      const existingBatch = await this.batchRepo.findBySlug(batchData.slug);

      if (existingBatch && existingBatch.id !== id) {
        throw new Error("Another batch is already using this slug.");
      }
    }

    // Resolve final pricing
    const finalOriginalPrice = Number(
      batchData.originalPrice ?? currentBatch.originalPrice,
    );

    const finalDiscountPrice = Number(
      batchData.discountPrice ?? currentBatch.discountPrice,
    );

    const finalIsFree = batchData.isFree ?? currentBatch.isFree;

    this.validatePricing(finalIsFree, finalOriginalPrice, finalDiscountPrice);

    // Past start dates are allowed for existing batches
    const finalStartDate = batchData.startDate ?? currentBatch.startDate;

    // Resolve final schedule
    let finalExpiryDate: Date | string | null = currentBatch.expiryDate;

    let finalValidityMonths: number | null = currentBatch.validityMonths;

    if (batchData.expiryDate !== undefined && batchData.expiryDate !== null) {
      finalExpiryDate = batchData.expiryDate;
      finalValidityMonths = null;
    }

    if (
      batchData.validityMonths !== undefined &&
      batchData.validityMonths !== null
    ) {
      finalValidityMonths = batchData.validityMonths;
      finalExpiryDate = null;
    }

    // Explicit null handling
    if (
      batchData.expiryDate === null &&
      batchData.validityMonths === undefined
    ) {
      finalExpiryDate = null;
    }

    if (
      batchData.validityMonths === null &&
      batchData.expiryDate === undefined
    ) {
      finalValidityMonths = null;
    }

    this.validateSchedule(finalExpiryDate, finalValidityMonths);

    this.validateExpiryDate(finalStartDate, finalExpiryDate);

    // Validate teachers only when supplied
    if (teacherIds !== undefined) {
      await this.validateTeachers(teacherIds);
    }

    // Prepare update payload
    const { thumbnail, ...batchFields } = batchData;
    const updateData: UpdateBatch = {
      ...batchFields,
      ...(thumbnail !== undefined && thumbnail !== null ? { thumbnail } : {}),
    };

    // Always synchronize both schedule fields when either changes.
    // This ensures the previous schedule value is cleared in DB.
    const scheduleChanged =
      batchData.expiryDate !== undefined ||
      batchData.validityMonths !== undefined;

    if (scheduleChanged) {
      updateData.expiryDate = finalExpiryDate as Date | null;
      updateData.validityMonths = finalValidityMonths;
    }

    await db.transaction(async (tx) => {
      // Update batch fields
      if (Object.keys(updateData).length > 0) {
        const result = await this.batchRepo.update(id, updateData, tx);

        if (!result) {
          throw new Error("Failed to update batch.");
        }
      }

      // Synchronize teacher assignments using a diff
      if (teacherIds !== undefined) {
        const uniqueTeacherIds = [...new Set(teacherIds)];

        const existingAssignments = await this.batchTeacherRepo.findByBatchId(
          id,
          tx,
        );

        const existingTeacherIds = new Set(
          existingAssignments.map((assignment) => assignment.teacherId),
        );

        const requestedTeacherIds = new Set(uniqueTeacherIds);

        const teachersToRemove = [...existingTeacherIds].filter(
          (teacherId) => !requestedTeacherIds.has(teacherId),
        );

        const teachersToAdd = uniqueTeacherIds.filter(
          (teacherId) => !existingTeacherIds.has(teacherId),
        );

        // Remove only obsolete assignments
        for (const teacherId of teachersToRemove) {
          await this.batchTeacherRepo.delete(id, teacherId, tx);
        }

        // Insert only new assignments
        if (teachersToAdd.length > 0) {
          await this.batchTeacherRepo.createMany(
            teachersToAdd.map((teacherId) => ({
              batchId: id,
              teacherId,
            })),
            tx,
          );
        }
      }
    });

    return this.getBatchById(id);
  }

  // --------------------------------------------------
  // Update Batch Statuses (Cron Job)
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

      for (const batch of batches) {
        const nextStatus = this.calculateBatchStatus(
          batch.startDate,
          batch.expiryDate,
          batch.validityMonths,
          today,
        );

        if (batch.status === nextStatus) {
          stats.unchanged++;
          continue;
        }

        const previousStatus = batch.status;

        const updated = await this.batchRepo.update(
          batch.id,
          { status: nextStatus },
          tx,
        );

        if (!updated) {
          throw new Error(`Failed to update batch status: ${batch.id}`);
        }

        if (previousStatus === "UPCOMING" && nextStatus === "ONGOING") {
          stats.upcomingToOngoing++;
        } else if (previousStatus === "ONGOING" && nextStatus === "COMPLETED") {
          stats.ongoingToCompleted++;
        } else if (
          previousStatus === "UPCOMING" &&
          nextStatus === "COMPLETED"
        ) {
          stats.upcomingToCompleted++;
        }
      }
    });

    return stats;
  }

  // --------------------------------------------------
  // Publish Batch
  // --------------------------------------------------

  async publishBatch(id: string) {
    const batch = await this.batchRepo.findById(id);

    if (!batch) {
      throw new Error("Batch not found.");
    }

    const examination = await this.examinationRepo.findById(
      batch.examinationId,
    );

    if (!examination || !examination.isActive) {
      throw new Error("Cannot publish a batch under an inactive examination.");
    }

    const result = await this.batchRepo.publish(id);

    if (!result) {
      throw new Error("Failed to publish batch.");
    }

    return this.enrichBatch(result);
  }

  // --------------------------------------------------
  // Unpublish Batch
  // --------------------------------------------------

  async unpublishBatch(id: string) {
    const batch = await this.batchRepo.findById(id);

    if (!batch) {
      throw new Error("Batch not found.");
    }

    const result = await this.batchRepo.unpublish(id);

    if (!result) {
      throw new Error("Failed to unpublish batch.");
    }

    return this.enrichBatch(result);
  }
}

export const batchService = new BatchService();
