import "server-only";

import { createCipheriv, randomBytes } from "node:crypto";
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
} from "@/server/repositories/live-class/live-session.repository";
import { createLiveSessionSchema } from "@/validations/live-class/live-class-validation";
import { updateLiveSessionSchema } from "@/validations/live-class/live-class-validation";
import { teacherRepository } from "@/server/repositories/academic/teacher-repository";
import type { UserRole } from "@/lib/permissions";

export type ScheduledLiveSession = Omit<
  LiveSession,
  "zoomPasscodeEncrypted"
>;

function getPasscodeEncryptionKey(): Buffer {
  const configuredKey = process.env.ZOOM_PASSCODE_ENCRYPTION_KEY?.trim();

  if (!configuredKey || !/^[\da-fA-F]{64}$/.test(configuredKey)) {
    throw new AppError(
      "Zoom passcode encryption is not configured.",
      500,
      "ZOOM_ENCRYPTION_NOT_CONFIGURED",
    );
  }

  return Buffer.from(configuredKey, "hex");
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

export class LiveSessionService {
  constructor(
    private readonly repository = liveSessionRepository,
    private readonly createMeeting = createZoomMeeting,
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

    let lecture;
    let hasActiveTeacher: boolean;
    let duplicate: LiveSession | undefined;

    try {
      [lecture, duplicate] = await Promise.all([
        this.repository.findLectureAssignedToBatch(data.batchId, data.lectureId),
        this.repository.findDuplicateSchedule(
          data.batchId,
          data.lectureId,
          data.scheduledAt,
        ),
      ]);
    } catch (error) {
      this.handleDbError(error);
    }

    if (!lecture) {
      throw new AppError(
        "The selected lecture is not assigned to this batch.",
        400,
        "LECTURE_NOT_ASSIGNED_TO_BATCH",
        "lectureId",
      );
    }

    if (lecture.lectureType !== "LIVE") {
      throw new AppError(
        "Only LIVE lectures can be scheduled as live classes.",
        400,
        "LECTURE_NOT_LIVE",
        "lectureId",
      );
    }

    if (!lecture.title.trim() || lecture.title.length > 200) {
      throw new AppError(
        "The lecture title must be between 1 and 200 characters to create a Zoom meeting.",
        400,
        "INVALID_ZOOM_MEETING_TOPIC",
        "lectureId",
      );
    }

    try {
      hasActiveTeacher = await this.repository.hasActiveTeacherAssignment(
        data.batchId,
        data.lectureId,
        lecture.teacherId,
      );
    } catch (error) {
      this.handleDbError(error);
    }

    if (!hasActiveTeacher) {
      throw new AppError(
        "The lecture's teacher does not have an active assignment to this batch and subject.",
        409,
        "TEACHER_ASSIGNMENT_INACTIVE",
        "lectureId",
      );
    }

    if (duplicate) {
      throw new AppError(
        "A live class is already scheduled for this lecture and time.",
        409,
        "DUPLICATE_LIVE_SESSION",
        "scheduledAt",
      );
    }

    // Validate the encryption key before creating a remote meeting.
    const encryptionKey = getPasscodeEncryptionKey();

    let zoomMeeting;
    try {
      zoomMeeting = await this.createMeeting({
        topic: lecture.title,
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

    let session: LiveSession;
    try {
      session = await this.repository.create({
        batchId: data.batchId,
        lectureId: data.lectureId,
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
      });
    } catch (error) {
      console.error("[LIVE_SESSION_PERSIST_ERROR]", {
        zoomMeetingId: zoomMeeting.id,
      });
      try {
        await cancelZoomMeeting(String(zoomMeeting.id));
      } catch {
        console.error("[LIVE_SESSION_ZOOM_RECONCILIATION_REQUIRED]", {
          zoomMeetingId: zoomMeeting.id,
        });
      }
      this.handleDbError(error);
    }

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
    };
  }

  private safeSession(session: LiveSession): ScheduledLiveSession {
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
    let sessions: LiveSession[];

    if (actor.role === "admin" || actor.role === "manager") {
      sessions = await this.repository.findAll();
    } else if (actor.role === "teacher") {
      const teacher = await teacherRepository.findByUserId(actor.id);
      if (!teacher) {
        throw new AppError("Teacher profile not found.", 404, "TEACHER_PROFILE_NOT_FOUND");
      }
      sessions = await this.repository.findForTeacher(teacher.id);
    } else if (actor.role === "student") {
      sessions = await this.repository.findForStudent(actor.id);
    } else {
      throw new AppError("You are not authorized to view live classes.", 403, "FORBIDDEN");
    }

    return sessions.map((session) => this.safeSession(session));
  }

  async getLiveClass(
    id: string,
    actor: { id: string; role: UserRole },
  ): Promise<ScheduledLiveSession> {
    const session = await this.repository.findById(id);
    if (!session) {
      throw new AppError("Live class not found.", 404, "LIVE_SESSION_NOT_FOUND");
    }

    if (actor.role === "admin" || actor.role === "manager") {
      return this.safeSession(session);
    }

    if (actor.role === "teacher") {
      const teacher = await teacherRepository.findByUserId(actor.id);
      const assignment = await this.repository.findSessionTeacher(session.id);
      if (!teacher || !assignment || assignment.teacherUserId !== actor.id) {
        throw new AppError("You are not authorized to view this live class.", 403, "FORBIDDEN");
      }
      return this.safeSession(session);
    }

    if (actor.role === "student") {
      if (!(await this.repository.hasActiveEnrollment(actor.id, session.batchId))) {
        throw new AppError("You are not authorized to view this live class.", 403, "FORBIDDEN");
      }
      return this.safeSession(session);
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
    return this.safeSession(updated);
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
    return this.safeSession(cancelled);
  }

  async startLiveClass(
    id: string,
    actor: { id: string; role: UserRole },
  ): Promise<{ sdkKey: string; meetingNumber: string; role: 1; signature: string; zakToken: string }> {
    if (actor.role !== "teacher") {
      throw new AppError("Only the assigned teacher can start this live class.", 403, "FORBIDDEN");
    }

    const session = await this.repository.findById(id);
    if (!session) {
      throw new AppError("Live class not found.", 404, "LIVE_SESSION_NOT_FOUND");
    }
    if (session.status !== "CREATED") {
      throw new AppError(
        "Only a scheduled live class can be started.",
        409,
        "INVALID_LIVE_SESSION_STATE",
      );
    }
    if (!session.zoomMeetingId) {
      throw new AppError("The live class has no persisted Zoom meeting.", 409, "ZOOM_MEETING_MISSING");
    }

    const teacher = await teacherRepository.findByUserId(actor.id);
    const assignment = await this.repository.findSessionTeacher(session.id);
    if (!teacher || !assignment || assignment.teacherProfileId !== teacher.id) {
      throw new AppError("You are not assigned to start this live class.", 403, "FORBIDDEN");
    }

    const [signature, zak] = await Promise.all([
      generateMeetingSdkSignature(session.zoomMeetingId, 1),
      getZoomZakToken(),
    ]);
    const sdkKey = process.env.ZOOM_MEETING_SDK_CLIENT_ID?.trim();
    if (!sdkKey) {
      throw new AppError("Meeting SDK credentials are not configured.", 500, "ZOOM_SDK_NOT_CONFIGURED");
    }

    const updated = await this.repository.startIfCreated(id, new Date());
    if (!updated) {
      throw new AppError("Live class not found.", 404, "LIVE_SESSION_NOT_FOUND");
    }

    return {
      sdkKey,
      meetingNumber: session.zoomMeetingId,
      role: 1,
      signature,
      zakToken: zak,
    };
  }

  async getStudentJoinConfig(
    id: string,
    actor: { id: string; role: UserRole },
  ): Promise<{ sdkKey: string; meetingNumber: string; role: 0; signature: string }> {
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

    const signature = await generateMeetingSdkSignature(session.zoomMeetingId, 0);
    const sdkKey = process.env.ZOOM_MEETING_SDK_CLIENT_ID?.trim();
    if (!sdkKey) {
      throw new AppError("Meeting SDK credentials are not configured.", 500, "ZOOM_SDK_NOT_CONFIGURED");
    }

    return {
      sdkKey,
      meetingNumber: session.zoomMeetingId,
      role: 0,
      signature,
    };
  }
}

export const liveSessionService = new LiveSessionService();
