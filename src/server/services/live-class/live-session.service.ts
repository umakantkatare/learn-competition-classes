import "server-only";

import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
} from "node:crypto";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { AppError, getPgError } from "@/helper/errors/app-error";
import {
  cancelZoomMeeting,
  createZoomMeeting,
  generateMeetingSdkSignature,
  getZoomZakToken,
  ZoomIntegrationError,
} from "@/lib/zoom-meeting";
import {
  liveSessionRepository,
  type LiveSession,
  type LiveSessionDetails,
} from "@/server/repositories/live-class/live-session.repository";
import { createLiveSessionSchema } from "@/validations/live-class/live-class-validation";
import { updateLiveSessionSchema } from "@/validations/live-class/live-class-validation";
import { teacherRepository } from "@/server/repositories/academic/teacher-repository";
import { ChapterRepository } from "@/server/repositories/academic/chapter-repository";
import { LectureRepository } from "@/server/repositories/academic/lecture-repository";
import { BatchSubjectRepository } from "@/server/repositories/academic/batch-subject-repository";
import { BatchSubjectTeacherRepository } from "@/server/repositories/academic/batch-subject-teacher-repository";
import { BatchLectureRepository } from "@/server/repositories/academic/batch-lecture-repository";
import type { UserRole } from "@/lib/permissions";

export type ScheduledLiveSession = Omit<
  LiveSession,
  "zoomPasscodeEncrypted" | "idempotencyKey" | "requestFingerprint"
> &
  Pick<
    LiveSessionDetails,
    | "batchName"
    | "subjectName"
    | "chapterTitle"
    | "lectureTitle"
    | "teacherName"
  >;

function getPasscodeEncryptionKey(): Buffer {
  const configuredKey = process.env.ZOOM_PASSCODE_ENCRYPTION_KEY?.trim();
  const isHexEncodedKey =
    !!configuredKey && /^[\da-fA-F]{64}$/.test(configuredKey);
  const key = isHexEncodedKey ? Buffer.from(configuredKey, "hex") : null;

  if (!key || key.length !== 32) {
    console.error("[LIVE_SESSION_ENCRYPTION_CONFIG_INVALID]", {
      variable: "ZOOM_PASSCODE_ENCRYPTION_KEY",
      configurationPresent: !!configuredKey,
      keyLength: configuredKey?.length ?? 0,
      hexFormatValid: isHexEncodedKey,
      decodedKeyBytes: key?.length ?? 0,
      validationStatus: "invalid",
    });
    throw new AppError(
      "Zoom passcode encryption is misconfigured. Set ZOOM_PASSCODE_ENCRYPTION_KEY to the existing 32-byte key encoded as exactly 64 hexadecimal characters.",
      500,
      "ZOOM_ENCRYPTION_NOT_CONFIGURED",
    );
  }

  return key;
}

function encryptZoomPasscode(
  passcode: string | null,
  key: Buffer,
): string | null {
  if (passcode === null) return null;

  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([
    cipher.update(passcode, "utf8"),
    cipher.final(),
  ]);

  return [
    "v1",
    iv.toString("base64"),
    cipher.getAuthTag().toString("base64"),
    encrypted.toString("base64"),
  ].join(":");
}

function decryptZoomPasscode(
  encryptedPasscode: string | null,
): string {
  if (!encryptedPasscode) return "";
  const key = getPasscodeEncryptionKey();

  const [version, encodedIv, encodedAuthTag, encodedCiphertext, ...extra] =
    encryptedPasscode.split(":");
  if (
    version !== "v1" ||
    !encodedIv ||
    !encodedAuthTag ||
    encodedCiphertext === undefined ||
    extra.length > 0
  ) {
    throw new AppError(
      "The Zoom meeting passcode could not be read. Please contact support.",
      500,
      "ZOOM_PASSCODE_DECRYPTION_FAILED",
    );
  }

  try {
    const iv = Buffer.from(encodedIv, "base64");
    const authTag = Buffer.from(encodedAuthTag, "base64");
    const ciphertext = Buffer.from(encodedCiphertext, "base64");
    if (iv.length !== 12 || authTag.length !== 16) {
      throw new Error("Invalid encrypted passcode data.");
    }

    const decipher = createDecipheriv("aes-256-gcm", key, iv);
    decipher.setAuthTag(authTag);
    return Buffer.concat([
      decipher.update(ciphertext),
      decipher.final(),
    ]).toString("utf8");
  } catch {
    throw new AppError(
      "The Zoom meeting passcode could not be read. Please contact support.",
      500,
      "ZOOM_PASSCODE_DECRYPTION_FAILED",
    );
  }
}

export class LiveSessionService {
  constructor(
    private readonly repository = liveSessionRepository,
    private readonly createMeeting = createZoomMeeting,
    private readonly chapterRepository = new ChapterRepository(),
    private readonly lectureRepository = new LectureRepository(),
    private readonly batchSubjectRepository = new BatchSubjectRepository(),
    private readonly batchSubjectTeacherRepository =
      new BatchSubjectTeacherRepository(),
    private readonly batchLectureRepository = new BatchLectureRepository(),
  ) {}

  private handleDbError(error: unknown): never {
    const pgError = getPgError(error);

    if (pgError?.code === "23505") {
      throw new AppError(
        "A live class is already scheduled for this lecture and time.",
        409,
        "DUPLICATE_LIVE_SESSION",
      );
    }

    if (pgError?.code === "23503") {
      throw new AppError(
        "The selected user, batch, or lecture is no longer available.",
        400,
        "INVALID_LIVE_SESSION_REFERENCE",
      );
    }

    throw error;
  }

  async scheduleLiveClass(
    input: unknown,
    createdBy: string,
    role: UserRole,
  ): Promise<ScheduledLiveSession> {
    if (role !== "admin" && role !== "manager") {
      throw new AppError(
        "Only admins and live class managers can schedule live classes.",
        403,
        "FORBIDDEN",
      );
    }
    const data = createLiveSessionSchema.parse(input);
    const userId = createdBy.trim();

    if (!userId) {
      throw new AppError(
        "An authenticated user is required to schedule a live class.",
        401,
        "AUTHENTICATION_REQUIRED",
      );
    }

    if (data.scheduledAt.getTime() <= Date.now()) {
      throw new AppError(
        "A live class must be scheduled for a future date and time.",
        400,
        "INVALID_SCHEDULE_TIME",
        "scheduledAt",
      );
    }

    if (data.durationMinutes > 1440) {
      throw new AppError(
        "Live class duration cannot exceed 1440 minutes.",
        400,
        "INVALID_DURATION",
        "durationMinutes",
      );
    }

    if (data.provider !== "ZOOM") {
      throw new AppError(
        "The selected live class provider is not supported.",
        400,
        "UNSUPPORTED_LIVE_SESSION_PROVIDER",
        "provider",
      );
    }

    const requestFingerprint = createHash("sha256")
      .update(
        JSON.stringify({
          batchId: data.batchId,
          subjectId: data.subjectId,
          chapterId: data.chapterId ?? null,
          newChapterTitle: data.newChapterTitle ?? null,
          lectureTitle: data.lectureTitle,
          teacherId: data.teacherId ?? null,
          provider: data.provider,
          scheduledAt: data.scheduledAt.toISOString(),
          durationMinutes: data.durationMinutes,
          createdBy: userId,
        }),
      )
      .digest("hex");

    let zoomMeeting: Awaited<ReturnType<typeof createZoomMeeting>> | undefined;
    try {
      const result = await db.transaction(async (tx) => {
        await tx.execute(
          sql`select pg_advisory_xact_lock(hashtextextended(${data.idempotencyKey}, 0))`,
        );

        const existing = await this.repository.findByIdempotencyKey(
          data.idempotencyKey,
          tx,
        );
        if (existing) {
          if (existing.requestFingerprint !== requestFingerprint) {
            throw new AppError(
              "This scheduling request key was already used with different details. Update the form and submit again.",
              409,
              "IDEMPOTENCY_KEY_REUSED",
            );
          }

          const details = await this.repository.findDetailsById(existing.id, tx);
          if (!details) {
            throw new AppError(
              "The previously scheduled live class could not be loaded.",
              500,
              "LIVE_SESSION_PERSISTENCE_FAILED",
            );
          }
          return { session: existing, details };
        }

        if (
          await this.repository.hasPendingZoomMeetingCleanup(
            data.idempotencyKey,
            tx,
          )
        ) {
          throw new AppError(
            "A previous Zoom meeting for this request needs reconciliation before it can be retried.",
            409,
            "ZOOM_RECONCILIATION_REQUIRED",
          );
        }

        if (
          !(await this.batchSubjectRepository.exists(
            data.batchId,
            data.subjectId,
            tx,
          ))
        ) {
          throw new AppError(
            "The selected subject is not assigned to this batch.",
            400,
            "DATABASE_VALIDATION_ERROR",
            "subjectId",
          );
        }

        const assignments =
          await this.batchSubjectTeacherRepository.findByBatchAndSubject(
            data.batchId,
            data.subjectId,
            { activeOnly: true },
            tx,
          );
        const assignment = data.teacherId
          ? assignments.find((item) => item.teacherId === data.teacherId)
          : assignments.length === 1
            ? assignments[0]
            : undefined;
        if (!assignment) {
          throw new AppError(
            assignments.length === 0
              ? "No active teacher is assigned to this batch and subject."
              : "Select a teacher actively assigned to this batch and subject.",
            409,
            "TEACHER_ASSIGNMENT_INACTIVE",
            "teacherId",
          );
        }

        let resolvedChapterId = data.chapterId;
        const newChapterTitle = data.newChapterTitle?.trim();
        let newChapterSortOrder = 0;
        if (resolvedChapterId) {
          const selectedChapter = await this.chapterRepository.findById(
            resolvedChapterId,
            tx,
          );
          const isAssociated =
            selectedChapter?.subjectId === data.subjectId &&
            (await this.chapterRepository.isAssociatedWithBatch(
              data.batchId,
              data.subjectId,
              resolvedChapterId,
              tx,
            ));
          if (!isAssociated) {
            throw new AppError(
              "The selected chapter is not associated with this batch and subject.",
              400,
              "DATABASE_VALIDATION_ERROR",
              "chapterId",
            );
          }
        } else {
          if (!newChapterTitle) {
            throw new AppError(
              "Enter a chapter title.",
              400,
              "DATABASE_VALIDATION_ERROR",
              "newChapterTitle",
            );
          }
          const existingChapters =
            await this.chapterRepository.findByBatchAndSubject(
              data.batchId,
              data.subjectId,
              tx,
            );
          if (
            existingChapters.some(
              (item) =>
                item.title.trim().toLowerCase() ===
                newChapterTitle.toLowerCase(),
            )
          ) {
            throw new AppError(
              "A chapter with this title already exists for the selected batch and subject.",
              409,
              "CHAPTER_ALREADY_EXISTS",
              "newChapterTitle",
            );
          }
          newChapterSortOrder = await this.chapterRepository.getNextSortOrder(
            data.subjectId,
            tx,
          );
        }

        const encryptionKey = getPasscodeEncryptionKey();
        try {
          zoomMeeting = await this.createMeeting({
            topic: data.lectureTitle,
            startTime: data.scheduledAt,
            durationMinutes: data.durationMinutes,
          });
        } catch (error) {
          if (error instanceof ZoomIntegrationError) {
            throw new AppError(
              error.message,
              error.statusCode,
              "ZOOM_MEETING_CREATION_FAILED",
            );
          }
          throw new AppError(
            "Unable to create the Zoom meeting.",
            502,
            "ZOOM_MEETING_CREATION_FAILED",
          );
        }

        if (!resolvedChapterId) {
          if (!newChapterTitle) {
            throw new AppError(
              "Enter a chapter title.",
              400,
              "DATABASE_VALIDATION_ERROR",
              "newChapterTitle",
            );
          }
          try {
            const createdChapter = await this.chapterRepository.create(
              {
                subjectId: data.subjectId,
                title: newChapterTitle,
                sortOrder: newChapterSortOrder,
              },
              tx,
            );
            resolvedChapterId = createdChapter.id;
            const associated = await this.chapterRepository.associateWithBatch(
              data.batchId,
              data.subjectId,
              resolvedChapterId,
              tx,
            );
            if (!associated) {
              throw new Error("Chapter association was not created.");
            }
          } catch (error) {
            console.error("[LIVE_CLASS_CHAPTER_CREATE_FAILED]", {
              databaseCode: getPgError(error)?.code ?? "UNKNOWN",
            });
            throw new AppError(
              "The chapter could not be created for this live class.",
              500,
              "CHAPTER_CREATION_FAILED",
            );
          }
        }

        if (!resolvedChapterId) {
          throw new AppError(
            "The live class chapter could not be resolved.",
            400,
            "DATABASE_VALIDATION_ERROR",
            "chapterId",
          );
        }

        let createdLecture;
        try {
          createdLecture = await this.lectureRepository.create(
            {
              title: data.lectureTitle,
              subjectId: data.subjectId,
              chapterId: resolvedChapterId,
              teacherId: assignment.teacherId,
              lectureType: "LIVE",
              isFreeDemo: false,
            },
            tx,
          );
        } catch (error) {
          console.error("[LIVE_CLASS_LECTURE_CREATE_FAILED]", {
            databaseCode: getPgError(error)?.code ?? "UNKNOWN",
          });
          throw new AppError(
            "The lecture could not be created for this live class.",
            500,
            "LECTURE_CREATION_FAILED",
          );
        }

        try {
          await this.batchLectureRepository.create(
            {
              batchId: data.batchId,
              subjectId: data.subjectId,
              teacherId: assignment.teacherId,
              lectureId: createdLecture.id,
            },
            tx,
          );
        } catch (error) {
          console.error("[LIVE_CLASS_BATCH_LECTURE_ASSOCIATION_FAILED]", {
            databaseCode: getPgError(error)?.code ?? "UNKNOWN",
          });
          throw new AppError(
            "The lecture could not be associated with the selected batch.",
            500,
            "LECTURE_CREATION_FAILED",
          );
        }

        let session: LiveSession;
        try {
          session = await this.repository.create(
            {
              batchId: data.batchId,
              lectureId: createdLecture.id,
              createdBy: userId,
              provider: data.provider,
              status: "CREATED",
              zoomMeetingId: String(zoomMeeting.id),
              zoomMeetingUuid: zoomMeeting.uuid,
              zoomPasscodeEncrypted: encryptZoomPasscode(
                zoomMeeting.password,
                encryptionKey,
              ),
              scheduledAt: data.scheduledAt,
              durationMinutes: data.durationMinutes,
              idempotencyKey: data.idempotencyKey,
              requestFingerprint,
            },
            tx,
          );
        } catch (error) {
          console.error("[LIVE_SESSION_PERSIST_ERROR]", {
            databaseCode: getPgError(error)?.code ?? "UNKNOWN",
          });
          throw new AppError(
            "The live class could not be saved.",
            500,
            "LIVE_SESSION_PERSISTENCE_FAILED",
          );
        }

        let details: LiveSessionDetails | undefined;
        try {
          details = await this.repository.findDetailsById(session.id, tx);
        } catch (error) {
          console.error("[LIVE_SESSION_DETAILS_PERSIST_ERROR]", {
            databaseCode: getPgError(error)?.code ?? "UNKNOWN",
          });
          throw new AppError(
            "The live class could not be loaded after saving.",
            500,
            "LIVE_SESSION_PERSISTENCE_FAILED",
          );
        }
        if (!details) {
          throw new AppError(
            "The live class could not be loaded after saving.",
            500,
            "LIVE_SESSION_PERSISTENCE_FAILED",
          );
        }
        return { session, details };
      });

      return this.safeSession(result.session, result.details);
    } catch (error) {
      if (zoomMeeting) {
        try {
          await cancelZoomMeeting(String(zoomMeeting.id));
        } catch {
          console.error("[LIVE_SESSION_ZOOM_RECONCILIATION_REQUIRED]", {
            zoomMeetingId: String(zoomMeeting.id),
            idempotencyKey: data.idempotencyKey,
          });
          try {
            await this.repository.recordZoomMeetingCleanupFailure(
              String(zoomMeeting.id),
              data.idempotencyKey,
            );
          } catch {
            console.error(
              "[LIVE_SESSION_ZOOM_RECONCILIATION_RECORD_FAILED]",
              {
                zoomMeetingId: String(zoomMeeting.id),
                idempotencyKey: data.idempotencyKey,
              },
            );
          }
        }
      }

      if (error instanceof AppError) throw error;
      const pgError = getPgError(error);
      if (pgError?.code === "23505" || pgError?.code === "23503") {
        this.handleDbError(error);
      }
      if (zoomMeeting) {
        throw new AppError(
          "The live class could not be saved.",
          500,
          "LIVE_SESSION_PERSISTENCE_FAILED",
        );
      }
      throw new AppError(
        "The scheduling details could not be validated.",
        500,
        "DATABASE_VALIDATION_ERROR",
      );
    }
  }

  private safeSession(
    session: LiveSession,
    details?: LiveSessionDetails,
  ): ScheduledLiveSession {
    return {
      id: session.id,
      batchId: session.batchId,
      lectureId: session.lectureId,
      createdBy: session.createdBy,
      provider: session.provider,
      status: session.status,
      zoomMeetingId: session.zoomMeetingId,
      zoomMeetingUuid: session.zoomMeetingUuid,
      scheduledAt: session.scheduledAt,
      startedAt: session.startedAt,
      endedAt: session.endedAt,
      durationMinutes: session.durationMinutes,
      createdAt: session.createdAt,
      updatedAt: session.updatedAt,
      batchName: details?.batchName ?? "Unknown batch",
      subjectName: details?.subjectName ?? "Unknown subject",
      chapterTitle: details?.chapterTitle ?? "Unassigned chapter",
      lectureTitle: details?.lectureTitle ?? "Untitled lecture",
      teacherName: details?.teacherName ?? "Unknown teacher",
    };
  }

  private requireManager(role: UserRole): void {
    if (role !== "admin" && role !== "manager") {
      throw new AppError(
        "Only admins and live class managers can perform this action.",
        403,
        "FORBIDDEN",
      );
    }
  }

  async listLiveClasses(actor: { id: string; role: UserRole }): Promise<ScheduledLiveSession[]> {
    let sessions: LiveSessionDetails[];

    if (actor.role === "admin" || actor.role === "manager") {
      sessions = await this.repository.findAllDetails();
    } else if (actor.role === "teacher") {
      const teacher = await teacherRepository.findByUserId(actor.id);
      if (!teacher) {
        throw new AppError("Teacher profile not found.", 404, "TEACHER_PROFILE_NOT_FOUND");
      }
      const assignedSessions = await this.repository.findForTeacher(teacher.id);
      sessions = await this.repository.findDetailsByIds(
        assignedSessions.map((session) => session.id),
      );
    } else if (actor.role === "student") {
      const enrolledSessions = await this.repository.findForStudent(actor.id);
      sessions = await this.repository.findDetailsByIds(
        enrolledSessions.map((session) => session.id),
      );
    } else {
      throw new AppError("You are not authorized to view live classes.", 403, "FORBIDDEN");
    }

    return sessions.map((session) => this.safeSession(session, session));
  }

  async getLiveClass(
    id: string,
    actor: { id: string; role: UserRole },
  ): Promise<ScheduledLiveSession> {
    const session = await this.repository.findById(id);
    if (!session) {
      throw new AppError("Live class not found.", 404, "LIVE_SESSION_NOT_FOUND");
    }
    const details = await this.repository.findDetailsById(id);

    if (actor.role === "admin" || actor.role === "manager") {
      return this.safeSession(session, details);
    }

    if (actor.role === "teacher") {
      const teacher = await teacherRepository.findByUserId(actor.id);
      const assignment = await this.repository.findSessionTeacher(session.id);
      if (!teacher || !assignment || assignment.teacherUserId !== actor.id) {
        throw new AppError("You are not authorized to view this live class.", 403, "FORBIDDEN");
      }
      return this.safeSession(session, details);
    }

    if (actor.role === "student") {
      if (!(await this.repository.hasActiveEnrollment(actor.id, session.batchId))) {
        throw new AppError("You are not authorized to view this live class.", 403, "FORBIDDEN");
      }
      return this.safeSession(session, details);
    }

    throw new AppError("You are not authorized to view this live class.", 403, "FORBIDDEN");
  }

  async updateLiveClass(
    id: string,
    input: unknown,
    actor: { id: string; role: UserRole },
  ): Promise<ScheduledLiveSession> {
    this.requireManager(actor.role);
    const data = updateLiveSessionSchema.parse(input);
    const session = await this.repository.findById(id);

    if (!session) {
      throw new AppError("Live class not found.", 404, "LIVE_SESSION_NOT_FOUND");
    }
    if (session.status !== "CREATED") {
      throw new AppError(
        "Only a scheduled live class can be updated.",
        409,
        "INVALID_LIVE_SESSION_STATE",
      );
    }

    const scheduledAt = data.scheduledAt ?? session.scheduledAt;
    if (scheduledAt.getTime() <= Date.now()) {
      throw new AppError("A live class must be scheduled in the future.", 400, "INVALID_SCHEDULE_TIME");
    }

    const duplicate = await this.repository.findDuplicateSchedule(
      session.batchId,
      session.lectureId,
      scheduledAt,
      id,
    );
    if (duplicate) {
      throw new AppError(
        "A live class is already scheduled for this lecture and time.",
        409,
        "DUPLICATE_LIVE_SESSION",
        "scheduledAt",
      );
    }

    const updated = await this.repository.updateIfCreated(id, {
      ...(data.scheduledAt ? { scheduledAt: data.scheduledAt } : {}),
      ...(data.durationMinutes ? { durationMinutes: data.durationMinutes } : {}),
    });
    if (!updated) {
      throw new AppError("Live class not found.", 404, "LIVE_SESSION_NOT_FOUND");
    }
    const details = await this.repository.findDetailsById(updated.id);
    return this.safeSession(updated, details);
  }

  async cancelLiveClass(
    id: string,
    actor: { id: string; role: UserRole },
  ): Promise<ScheduledLiveSession> {
    this.requireManager(actor.role);
    const session = await this.repository.findById(id);

    if (!session) {
      throw new AppError("Live class not found.", 404, "LIVE_SESSION_NOT_FOUND");
    }
    if (session.status === "CANCELLED" || session.status === "ENDED") {
      throw new AppError(
        "This live class cannot be cancelled.",
        409,
        "INVALID_LIVE_SESSION_STATE",
      );
    }

    if (session.zoomMeetingId) {
      try {
        await cancelZoomMeeting(session.zoomMeetingId);
      } catch (error) {
        if (error instanceof ZoomIntegrationError) {
          throw new AppError(
            "Unable to cancel the live class with Zoom.",
            error.statusCode,
            "ZOOM_MEETING_CANCELLATION_FAILED",
          );
        }
        throw error;
      }
    }

    const cancelled = await this.repository.cancelIfCancellable(id);
    if (!cancelled) {
      throw new AppError("Live class not found.", 404, "LIVE_SESSION_NOT_FOUND");
    }
    const details = await this.repository.findDetailsById(cancelled.id);
    return this.safeSession(cancelled, details);
  }

  async startLiveClass(
    id: string,
    actor: { id: string; role: UserRole },
  ): Promise<{
    meetingNumber: string;
    password: string;
    role: 1;
    signature: string;
    zakToken: string;
  }> {
    if (actor.role !== "teacher") {
      throw new AppError("Only the assigned teacher can start this live class.", 403, "FORBIDDEN");
    }

    const session = await this.repository.findById(id);
    if (!session) {
      throw new AppError("Live class not found.", 404, "LIVE_SESSION_NOT_FOUND");
    }
    if (session.status !== "CREATED" && session.status !== "LIVE") {
      throw new AppError(
        "This live class is no longer available to join.",
        409,
        "INVALID_LIVE_SESSION_STATE",
      );
    }
    if (!session.zoomMeetingId) {
      throw new AppError("The live class has no persisted Zoom meeting.", 409, "ZOOM_MEETING_MISSING");
    }

    await this.requireAssignedTeacher(session.id, actor.id);

    let password: string;
    try {
      password = decryptZoomPasscode(session.zoomPasscodeEncrypted);
    } catch (error) {
      console.error("[LIVE_CLASS_PASSCODE_DECRYPTION_FAILED]", {
        liveSessionId: id,
      });
      throw error;
    }

    let signature: string;
    try {
      signature = await generateMeetingSdkSignature(session.zoomMeetingId, 1);
    } catch (error) {
      console.error("[LIVE_CLASS_SDK_SIGNATURE_FAILED]", {
        liveSessionId: id,
      });
      if (error instanceof ZoomIntegrationError) {
        throw new AppError(
          error.message,
          error.statusCode,
          "ZOOM_SIGNATURE_GENERATION_FAILED",
        );
      }
      throw error;
    }

    let zakToken: string;
    try {
      zakToken = await getZoomZakToken();
    } catch (error) {
      console.error("[LIVE_CLASS_ZAK_RETRIEVAL_FAILED]", {
        liveSessionId: id,
      });
      if (error instanceof ZoomIntegrationError) {
        throw new AppError(
          "Zoom could not provide host credentials for this meeting. Please retry or contact support.",
          error.statusCode,
          "ZOOM_ZAK_UNAVAILABLE",
        );
      }
      throw error;
    }

    return {
      meetingNumber: session.zoomMeetingId,
      password,
      role: 1,
      signature,
      zakToken,
    };
  }

  private async requireAssignedTeacher(
    sessionId: string,
    userId: string,
  ): Promise<void> {
    const [teacher, assignment] = await Promise.all([
      teacherRepository.findByUserId(userId),
      this.repository.findSessionTeacher(sessionId),
    ]);

    if (
      !teacher ||
      !assignment ||
      assignment.teacherProfileId !== teacher.id ||
      assignment.teacherUserId !== userId
    ) {
      throw new AppError(
        "You are not assigned to this live class.",
        403,
        "FORBIDDEN",
      );
    }
  }

  async confirmLiveClassStarted(
    id: string,
    actor: { id: string; role: UserRole },
  ): Promise<void> {
    if (actor.role !== "teacher") {
      throw new AppError("Only the assigned teacher can start this live class.", 403, "FORBIDDEN");
    }

    const session = await this.repository.findById(id);
    if (!session) {
      throw new AppError("Live class not found.", 404, "LIVE_SESSION_NOT_FOUND");
    }
    await this.requireAssignedTeacher(session.id, actor.id);

    if (session.status === "LIVE") return;
    if (session.status !== "CREATED") {
      throw new AppError(
        "This live class is no longer scheduled for startup.",
        409,
        "INVALID_LIVE_SESSION_STATE",
      );
    }

    const updated = await this.repository.startIfCreated(id, new Date());
    if (!updated) {
      const current = await this.repository.findById(id);
      if (current?.status === "LIVE") return;
      throw new AppError(
        "The live class status changed before Zoom startup was confirmed. Please refresh and retry.",
        409,
        "LIVE_SESSION_START_CONFLICT",
      );
    }
  }

  async completeLiveClass(
    id: string,
    actor: { id: string; role: UserRole },
  ): Promise<void> {
    if (actor.role !== "teacher") {
      throw new AppError("Only the assigned teacher can end this live class.", 403, "FORBIDDEN");
    }

    const session = await this.repository.findById(id);
    if (!session) {
      throw new AppError("Live class not found.", 404, "LIVE_SESSION_NOT_FOUND");
    }
    await this.requireAssignedTeacher(session.id, actor.id);

    if (session.status === "ENDED") return;
    if (session.status !== "LIVE") {
      throw new AppError(
        "Only a live class can be ended.",
        409,
        "INVALID_LIVE_SESSION_STATE",
      );
    }

    const updated = await this.repository.endIfLive(id, new Date());
    if (!updated) {
      const current = await this.repository.findById(id);
      if (current?.status === "ENDED") return;
      throw new AppError(
        "The live class status changed before it could be ended.",
        409,
        "LIVE_SESSION_END_CONFLICT",
      );
    }
  }

  async getStudentJoinConfig(
    id: string,
    actor: { id: string; role: UserRole },
  ): Promise<{
    meetingNumber: string;
    password: string;
    role: 0;
    signature: string;
  }> {
    if (actor.role !== "student") {
      throw new AppError("Only enrolled students can join this live class.", 403, "FORBIDDEN");
    }

    const session = await this.repository.findById(id);
    if (!session) {
      throw new AppError("Live class not found.", 404, "LIVE_SESSION_NOT_FOUND");
    }
    if (session.status !== "LIVE") {
      throw new AppError("This live class is not currently live.", 409, "LIVE_SESSION_NOT_LIVE");
    }
    if (!(await this.repository.hasActiveEnrollment(actor.id, session.batchId))) {
      throw new AppError("You are not enrolled in this batch.", 403, "NOT_ENROLLED");
    }
    if (!session.zoomMeetingId) {
      throw new AppError("The live class has no persisted Zoom meeting.", 409, "ZOOM_MEETING_MISSING");
    }

    let signature: string;
    try {
      signature = await generateMeetingSdkSignature(session.zoomMeetingId, 0);
    } catch (error) {
      console.error("[LIVE_CLASS_STUDENT_SIGNATURE_FAILED]", {
        liveSessionId: id,
      });
      if (error instanceof ZoomIntegrationError) {
        throw new AppError(
          error.message,
          error.statusCode,
          "ZOOM_SIGNATURE_GENERATION_FAILED",
        );
      }
      throw error;
    }

    let password: string;
    try {
      password = decryptZoomPasscode(session.zoomPasscodeEncrypted);
    } catch (error) {
      console.error("[LIVE_CLASS_PASSCODE_DECRYPTION_FAILED]", {
        liveSessionId: id,
      });
      throw error;
    }

    return {
      meetingNumber: session.zoomMeetingId,
      password,
      role: 0,
      signature,
    };
  }
}

export const liveSessionService = new LiveSessionService();
