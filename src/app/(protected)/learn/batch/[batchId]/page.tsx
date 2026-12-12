
import { forbidden, redirect } from "next/navigation";

import LearningPlayer from "@/components/batches/learning-player";
import { getCurrentUser } from "@/lib/authorize";
import { ROLES } from "@/lib/permissions";
import { BatchLectureService } from "@/server/services/academic/batch-lecture-service";
import { BatchService } from "@/server/services/academic/batch-service";
import { ChapterService } from "@/server/services/academic/chapter-service";
import { EnrollmentService } from "@/server/services/academic/enrollment-service";
import { LectureProgressService } from "@/server/services/academic/lecture-progress-service";

const batchService = new BatchService();
const enrollmentService = new EnrollmentService();
const batchLectureService = new BatchLectureService();
const chapterService = new ChapterService();
const lectureProgressService = new LectureProgressService();

export default async function LearnBatchPage({
  params,
}: {
  params: Promise<{ batchId: string }>;
}) {
  /* ------------------------------------------------------------------------ */
  /* Authentication                                                           */
  /* ------------------------------------------------------------------------ */

  const user = await getCurrentUser();

  if (!user) {
    redirect("/sign-in");
  }
  if (user.role !== ROLES.STUDENT) {
    forbidden();
  }

  const { batchId } = await params;

  /* ------------------------------------------------------------------------ */
  /* Enrollment Access                                                        */
  /* ------------------------------------------------------------------------ */

  const hasAccess = await enrollmentService.hasValidAccess(
    user.id,
    batchId,
  );

  if (!hasAccess) {
    redirect("/student/my-batches");
  }

  /* ------------------------------------------------------------------------ */
  /* Fetch Batch and Lectures                                                 */
  /* ------------------------------------------------------------------------ */

  const [batch, lectures, progressRecords] = await Promise.all([
    batchService.getBatchById(batchId),
    batchLectureService.getPlayableLecturesForBatch(batchId),
    lectureProgressService.getBatchProgress(user.id, batchId),
  ]);

  if (!batch) {
    redirect("/student/my-batches");
  }

  /* ------------------------------------------------------------------------ */
  /* Fetch Chapters                                                           */
  /* ------------------------------------------------------------------------ */

  const chaptersBySubject = await Promise.all(
    batch.subjects.map(async (subject) => {
      const chapters = await chapterService.getChaptersByBatchAndSubject(
        batchId,
        subject.subjectId,
      );

      return {
        subjectId: subject.subjectId,
        chapters,
      };
    }),
  );

  /* ------------------------------------------------------------------------ */
  /* Index Lectures by Chapter                                                */
  /* ------------------------------------------------------------------------ */

  const lecturesByChapter = new Map<
    string,
    typeof lectures
  >();

  for (const lecture of lectures) {
    const existingLectures =
      lecturesByChapter.get(lecture.chapterId) ?? [];

    existingLectures.push(lecture);

    lecturesByChapter.set(
      lecture.chapterId,
      existingLectures,
    );
  }

  /* ------------------------------------------------------------------------ */
  /* Index Chapters by Subject                                                 */
  /* ------------------------------------------------------------------------ */

  const chaptersMap = new Map(
    chaptersBySubject.map(({ subjectId, chapters }) => [
      subjectId,
      chapters,
    ]),
  );
  const progressByLecture = new Map(
    progressRecords.map((progress) => [progress.lectureId, progress]),
  );

  /* ------------------------------------------------------------------------ */
  /* Build Course Content                                                      */
  /* ------------------------------------------------------------------------ */

  const courseContent = {
    batchId,
    title: batch.title,
    thumbnail: batch.thumbnail,
    previewVideo: batch.previewVideo,

    subjects: batch.subjects.map((subject) => {
      const chapters =
        chaptersMap.get(subject.subjectId) ?? [];

      return {
        id: subject.subjectId,
        name: subject.name,

        chapters: chapters.map((chapter) => {
          const chapterLectures =
            lecturesByChapter.get(chapter.id) ?? [];

          return {
            id: chapter.id,
            title: chapter.title,

            lectures: chapterLectures.map((lecture) => ({
              id: lecture.id,
              title: lecture.title,
              lectureType: lecture.lectureType,
              isFreeDemo: lecture.isFreeDemo,
              classNotesPdfUrl: lecture.classNotesPdfUrl,
              dppPdfUrl: lecture.dppPdfUrl,
              recordingUrl: lecture.recordingUrl,
              hasBunnyVideo: Boolean(lecture.bunnyVideoId),
              progress: (() => {
                const progress = progressByLecture.get(lecture.id);
                return progress
                  ? {
                      duration: progress.duration,
                      lastWatchedPosition: progress.lastWatchedPosition,
                      isCompleted: progress.isCompleted,
                      lastUpdatedAt: progress.lastUpdatedAt.toISOString(),
                    }
                  : null;
              })(),
            })),
          };
        }),
      };
    }),
  };

  /* ------------------------------------------------------------------------ */
  /* Render Learning Player                                                    */
  /* ------------------------------------------------------------------------ */

  return <LearningPlayer course={courseContent} />;
}
