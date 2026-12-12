import "server-only";

import { AppError } from "@/helper/errors/app-error";
import {
  LectureProgressRepository,
  type LectureProgress,
} from "@/server/repositories/academic/lecture-progress-repository";
import { EnrollmentService } from "@/server/services/academic/enrollment-service";
import type { SaveLectureProgressInput } from "@/types/lecture-progress";

type ProgressRepository = Pick<
  LectureProgressRepository,
  "findByStudentAndBatch" | "hasLessonAccess" | "save"
>;
type ProgressEnrollmentService = Pick<EnrollmentService, "hasValidAccess">;
const MAX_VIDEO_DURATION_SECONDS = 24 * 60 * 60;

export class LectureProgressService {
  constructor(
    private readonly repository: ProgressRepository =
      new LectureProgressRepository(),
    private readonly enrollmentService: ProgressEnrollmentService =
      new EnrollmentService(),
  ) {}

  private async requireEnrollment(
    studentId: string,
    batchId: string,
  ): Promise<void> {
    const hasAccess = await this.enrollmentService.hasValidAccess(
      studentId,
      batchId,
    );

    if (!hasAccess) {
      throw new AppError(
        "An active enrollment is required to access this lesson.",
        403,
        "ENROLLMENT_REQUIRED",
      );
    }
  }

  async getBatchProgress(
    studentId: string,
    batchId: string,
  ): Promise<LectureProgress[]> {
    await this.requireEnrollment(studentId, batchId);
    return this.repository.findByStudentAndBatch(studentId, batchId);
  }

  async saveProgress(
    studentId: string,
    input: SaveLectureProgressInput,
  ): Promise<LectureProgress> {
    await this.requireEnrollment(studentId, input.batchId);

    const hasLessonAccess = await this.repository.hasLessonAccess(
      input.batchId,
      input.lectureId,
    );

    if (!hasLessonAccess) {
      throw new AppError(
        "This lesson is not available in the enrolled batch.",
        404,
        "LESSON_NOT_AVAILABLE",
      );
    }

    if (
      !Number.isFinite(input.duration) ||
      input.duration <= 0 ||
      input.duration > MAX_VIDEO_DURATION_SECONDS ||
      !Number.isFinite(input.currentPosition) ||
      input.currentPosition < 0 ||
      input.currentPosition > input.duration
    ) {
      throw new AppError(
        "Invalid playback progress.",
        400,
        "INVALID_PLAYBACK_PROGRESS",
      );
    }

    const duration = Math.round(input.duration * 100) / 100;
    if (duration <= 0) {
      throw new AppError(
        "Invalid playback duration.",
        400,
        "INVALID_PLAYBACK_PROGRESS",
      );
    }
    const lastWatchedPosition =
      Math.round(Math.min(input.currentPosition, duration) * 100) / 100;

    return this.repository.save({
      studentId,
      batchId: input.batchId,
      lectureId: input.lectureId,
      duration,
      lastWatchedPosition,
      isCompleted: input.isCompleted,
    });
  }
}

export const lectureProgressService = new LectureProgressService();
