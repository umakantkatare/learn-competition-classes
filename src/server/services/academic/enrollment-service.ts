import "server-only";

import { db } from "@/db";
import {
  EnrollmentRepository,
  type CreateEnrollmentData,
  type Enrollment,
  type UpdateEnrollment,
} from "@/server/repositories/academic/enrollment-repository";
import { BatchRepository } from "@/server/repositories/academic/batch-repository";
import { AppError, getPgError } from "@/helper/errors/app-error";

type EnrollmentExpiryUpdate = Pick<UpdateEnrollment, "expiresAt">;

export class EnrollmentService {
  private static readonly MAX_EXTENSION_MONTHS = 24;
  private static readonly MAX_ID_LENGTH = 128;

  constructor(
    private readonly enrollmentRepo = new EnrollmentRepository(),
    private readonly batchRepo = new BatchRepository(),
  ) {}

  // ---------------------------------------------
  // Error Handler
  // ---------------------------------------------

  private handleDbError(error: unknown): never {
    const pgError = getPgError(error);

    if (pgError?.code === "23505") {
      throw new AppError(
        "Student already has an active enrollment in this batch.",
        409,
        "ALREADY_ENROLLED",
        "batchId",
      );
    }

    if (pgError?.code === "23503") {
      const constraint = pgError.constraint ?? "";

      if (constraint.includes("batch")) {
        throw new AppError("Batch not found.", 404, "BATCH_NOT_FOUND", "batchId");
      }

      if (constraint.includes("user")) {
        throw new AppError("User not found.", 404, "USER_NOT_FOUND", "userId");
      }

      if (constraint.includes("order")) {
        throw new AppError("Order not found.", 404, "ORDER_NOT_FOUND", "orderId");
      }

      throw new AppError("Invalid reference provided.", 400, "INVALID_REFERENCE");
    }

    throw error;
  }

  // ---------------------------------------------
  // Validation Helpers
  // ---------------------------------------------

  private validateId(value: string, fieldName: string): string {
    if (typeof value !== "string") {
      throw new AppError(`Invalid ${fieldName}.`, 400, "INVALID_ID");
    }

    const normalized = value.trim();

    if (
      normalized.length === 0 ||
      normalized.length > EnrollmentService.MAX_ID_LENGTH
    ) {
      throw new AppError(`Invalid ${fieldName}.`, 400, "INVALID_ID");
    }

    return normalized;
  }

  private validateDate(
    value: Date | null | undefined,
    fieldName: string,
  ): void {
    if (
      value != null &&
      (!(value instanceof Date) || Number.isNaN(value.getTime()))
    ) {
      throw new AppError(`Invalid ${fieldName}.`, 400, "INVALID_DATE");
    }
  }

  private validatePositiveInteger(
    value: number,
    fieldName: string,
    max?: number,
  ): void {
    if (
      !Number.isSafeInteger(value) ||
      value <= 0 ||
      (max !== undefined && value > max)
    ) {
      throw new AppError(
        max
          ? `${fieldName} must be between 1 and ${max}.`
          : `${fieldName} must be a positive integer.`,
        400,
        "INVALID_NUMBER",
      );
    }
  }

  // ---------------------------------------------
  // Expiry Helpers
  // ---------------------------------------------

  private addMonths(date: Date, months: number): Date {
    const result = new Date(date);
    const originalDay = result.getUTCDate();

    result.setUTCDate(1);
    result.setUTCMonth(result.getUTCMonth() + months);

    const lastDayOfTargetMonth = new Date(
      Date.UTC(result.getUTCFullYear(), result.getUTCMonth() + 1, 0),
    ).getUTCDate();

    result.setUTCDate(Math.min(originalDay, lastDayOfTargetMonth));

    return result;
  }

  private calculateExpiryDate(
    enrolledAt: Date,
    validityMonths: number | null,
    batchExpiryDate: Date | null,
  ): Date {
    this.validateDate(enrolledAt, "Enrollment date");
    this.validateDate(batchExpiryDate, "Batch expiry date");

    const hasValidity = validityMonths !== null;
    const hasFixedExpiry = batchExpiryDate !== null;

    if (hasValidity === hasFixedExpiry) {
      throw new AppError(
        "Batch must have either validity months or a fixed expiry date.",
        400,
        "INVALID_BATCH_SCHEDULE",
      );
    }

    if (batchExpiryDate !== null) {
      const expiryDate = new Date(batchExpiryDate);

      if (expiryDate.getTime() <= enrolledAt.getTime()) {
        throw new AppError(
          "This batch has already expired.",
          400,
          "BATCH_EXPIRED",
        );
      }

      return expiryDate;
    }

    this.validatePositiveInteger(validityMonths!, "Batch validity");
    return this.addMonths(enrolledAt, validityMonths!);
  }

  private isExpired(expiresAt: Date | null, now = new Date()): boolean {
    return expiresAt !== null && expiresAt.getTime() <= now.getTime();
  }

  private assertEnrollmentCanBeModified(record: Enrollment): void {
    if (record.status === "REFUNDED") {
      throw new AppError(
        "Refunded enrollment cannot be modified.",
        409,
        "ENROLLMENT_REFUNDED",
      );
    }
  }

  private async requireEnrollment(enrollmentId: string): Promise<Enrollment> {
    const id = this.validateId(enrollmentId, "Enrollment ID");
    const record = await this.enrollmentRepo.findById(id);

    if (!record) {
      throw new AppError("Enrollment not found.", 404, "ENROLLMENT_NOT_FOUND");
    }

    return record;
  }

  // ---------------------------------------------
  // Create / Re-enroll Student
  // ---------------------------------------------

  async enrollStudent(
    userId: string,
    batchId: string,
    orderId?: string,
  ): Promise<Enrollment> {
    const normalizedUserId = this.validateId(userId, "User ID");
    const normalizedBatchId = this.validateId(batchId, "Batch ID");
    const normalizedOrderId =
      orderId !== undefined ? this.validateId(orderId, "Order ID") : null;

    // Parallel read (1 roundtrip)
    const [batchItem, existing] = await Promise.all([
      this.batchRepo.findById(normalizedBatchId),
      this.enrollmentRepo.checkEnrollment(normalizedUserId, normalizedBatchId),
    ]);

    if (!batchItem) {
      throw new AppError("Batch not found.", 404, "BATCH_NOT_FOUND", "batchId");
    }

    const now = new Date();
    const expiresAt = this.calculateExpiryDate(
      now,
      batchItem.validityMonths ?? null,
      batchItem.expiryDate ?? null,
    );

    if (
      existing &&
      existing.status === "ACTIVE" &&
      !this.isExpired(existing.expiresAt, now)
    ) {
      throw new AppError(
        "Student is already enrolled in this batch.",
        409,
        "ALREADY_ENROLLED",
        "batchId",
      );
    }

    const enrollmentData: CreateEnrollmentData = {
      userId: normalizedUserId,
      batchId: normalizedBatchId,
      orderId: normalizedOrderId,
      expiresAt,
    };

    try {
      return await db.transaction(async (tx) => {
        if (existing?.status === "ACTIVE") {
          const expired = await this.enrollmentRepo.update(
            existing.id,
            { status: "EXPIRED" },
            tx,
          );

          if (!expired) {
            throw new AppError(
              "Failed to expire previous enrollment.",
              500,
              "EXPIRE_FAILED",
            );
          }
        }

        const created = await this.enrollmentRepo.create(enrollmentData, tx);

        if (!created) {
          throw new AppError(
            "Failed to create enrollment.",
            500,
            "CREATE_FAILED",
          );
        }

        return created;
      });
    } catch (error) {
      if (error instanceof AppError) throw error;
      this.handleDbError(error);
    }
  }

  // ---------------------------------------------
  // Access Validation & Reads
  // ---------------------------------------------

  async hasValidAccess(userId: string, batchId: string): Promise<boolean> {
    const normalizedUserId = this.validateId(userId, "User ID");
    const normalizedBatchId = this.validateId(batchId, "Batch ID");

    const record = await this.enrollmentRepo.findActiveEnrollment(
      normalizedUserId,
      normalizedBatchId,
    );

    if (!record) return false;
    return !this.isExpired(record.expiresAt);
  }

  async getUserEnrollments(userId: string): Promise<Enrollment[]> {
    const normalizedUserId = this.validateId(userId, "User ID");
    return this.enrollmentRepo.findUserEnrollments(normalizedUserId);
  }

  async getUserEnrollmentsWithBatch(userId: string) {
    const normalizedUserId = this.validateId(userId, "User ID");
    return this.enrollmentRepo.findUserEnrollmentsWithBatch(normalizedUserId);
  }

  // ---------------------------------------------
  // Revoke / Extend / Update
  // ---------------------------------------------

  async revokeEnrollment(enrollmentId: string): Promise<Enrollment> {
    const record = await this.requireEnrollment(enrollmentId);
    this.assertEnrollmentCanBeModified(record);

    if (record.status === "EXPIRED") return record;

    const updated = await this.enrollmentRepo.update(record.id, {
      status: "EXPIRED",
    });

    if (!updated) {
      throw new AppError(
        "Failed to revoke enrollment.",
        500,
        "REVOKE_FAILED",
      );
    }

    return updated;
  }

  async extendValidity(
    enrollmentId: string,
    extraMonths: number,
  ): Promise<Enrollment> {
    this.validatePositiveInteger(
      extraMonths,
      "Extension duration",
      EnrollmentService.MAX_EXTENSION_MONTHS,
    );

    const record = await this.requireEnrollment(enrollmentId);
    this.assertEnrollmentCanBeModified(record);

    const now = new Date();
    const baseDate =
      record.expiresAt && !this.isExpired(record.expiresAt, now)
        ? record.expiresAt
        : now;

    const expiresAt = this.addMonths(baseDate, extraMonths);

    try {
      const updated = await this.enrollmentRepo.update(record.id, {
        expiresAt,
        status: "ACTIVE",
      });

      if (!updated) {
        throw new AppError(
          "Failed to extend enrollment validity.",
          500,
          "EXTEND_FAILED",
        );
      }

      return updated;
    } catch (error) {
      if (error instanceof AppError) throw error;
      this.handleDbError(error);
    }
  }

  async updateEnrollment(
    enrollmentId: string,
    input: EnrollmentExpiryUpdate,
  ): Promise<Enrollment> {
    const keys = Object.keys(input);

    if (keys.length === 0 || input.expiresAt === undefined) {
      throw new AppError(
        "At least one field is required to update enrollment.",
        400,
        "EMPTY_UPDATE",
      );
    }

    if (keys.some((key) => key !== "expiresAt")) {
      throw new AppError(
        "Only expiresAt can be updated through this operation.",
        400,
        "INVALID_UPDATE_FIELD",
      );
    }

    this.validateDate(input.expiresAt, "Expiry date");

    const record = await this.requireEnrollment(enrollmentId);
    this.assertEnrollmentCanBeModified(record);

    const updated = await this.enrollmentRepo.update(record.id, {
      expiresAt: input.expiresAt,
    });

    if (!updated) {
      throw new AppError(
        "Failed to update enrollment.",
        500,
        "UPDATE_FAILED",
      );
    }

    return updated;
  }
}

export const enrollmentService = new EnrollmentService();