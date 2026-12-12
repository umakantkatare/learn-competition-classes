import "server-only";

import { createHash } from "node:crypto";
import { AppError } from "@/helper/errors/app-error";
import { BatchLectureRepository } from "@/server/repositories/academic/batch-lecture-repository";
import { EnrollmentService } from "@/server/services/academic/enrollment-service";
import type { BunnyEmbedAuthorization } from "@/types/bunny-playback";

const EMBED_TOKEN_TTL_SECONDS = 60 * 60;
const BUNNY_VIDEO_ID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function requireConfig(name: "BUNNY_STREAM_LIBRARY_ID" | "BUNNY_STREAM_TOKEN_KEY") {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new AppError(
      "Secure video playback is not configured.",
      503,
      "BUNNY_CONFIGURATION_MISSING",
    );
  }
  return value;
}

export class BunnyStreamService {
  constructor(
    private readonly batchLectureRepository: Pick<
      BatchLectureRepository,
      "findPublishedBunnyVideoForLesson"
    > = new BatchLectureRepository(),
    private readonly enrollmentService: Pick<
      EnrollmentService,
      "hasValidAccess"
    > = new EnrollmentService(),
  ) {}

  async createLessonEmbedAuthorization(
    userId: string,
    batchId: string,
    lectureId: string,
  ): Promise<BunnyEmbedAuthorization> {
    const hasAccess = await this.enrollmentService.hasValidAccess(
      userId,
      batchId,
    );

    if (!hasAccess) {
      throw new AppError(
        "An active enrollment is required to watch this lesson.",
        403,
        "ENROLLMENT_REQUIRED",
      );
    }

    const videoId =
      await this.batchLectureRepository.findPublishedBunnyVideoForLesson(
        batchId,
        lectureId,
      );

    if (!videoId) {
      throw new AppError(
        "This lesson has no published video available.",
        404,
        "BUNNY_VIDEO_UNAVAILABLE",
      );
    }

    if (!BUNNY_VIDEO_ID_PATTERN.test(videoId)) {
      throw new AppError(
        "This lesson's video is not configured correctly.",
        500,
        "BUNNY_VIDEO_ID_INVALID",
      );
    }

    const libraryId = requireConfig("BUNNY_STREAM_LIBRARY_ID");
    const tokenKey = requireConfig("BUNNY_STREAM_TOKEN_KEY");
    const expires = Math.floor(Date.now() / 1000) + EMBED_TOKEN_TTL_SECONDS;
    const token = createHash("sha256")
      .update(`${tokenKey}${videoId}${expires}`)
      .digest("hex");

    if (!/^[0-9a-f]{64}$/.test(token) || expires <= Math.floor(Date.now() / 1000)) {
      throw new AppError(
        "Secure video playback authorization could not be created.",
        500,
        "BUNNY_TOKEN_INVALID",
      );
    }

    const embedUrl = new URL(
      `https://iframe.mediadelivery.net/embed/${encodeURIComponent(
        libraryId,
      )}/${encodeURIComponent(videoId)}`,
    );
    embedUrl.searchParams.set("token", token);
    embedUrl.searchParams.set("expires", String(expires));

    return { embedUrl: embedUrl.toString(), expires };
  }
}

export const bunnyStreamService = new BunnyStreamService();
