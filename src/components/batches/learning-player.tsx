
"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  BookOpen,
  ChevronDown,
  ChevronRight,
  GraduationCap,
  Play,
  Video,
} from "lucide-react";
import BunnyPlayer, {
  type BunnyPlayerEventData,
  type BunnyPlayerHandle,
  type BunnyPlayerState,
} from "@/components/video/bunny-player";
import { Button } from "@/components/ui/button";
import { useBunnyLessonEmbed } from "@/hooks/video/use-bunny-playback";
import { useSaveLectureProgress } from "@/hooks/video/use-lecture-progress";
import type { BunnyEmbedAuthorization } from "@/types/bunny-playback";
import {
  getResumePosition,
  type LectureProgressSnapshot,
  type SaveLectureProgressInput,
} from "@/types/lecture-progress";

type Lecture = {
  id: string;
  title: string;
  lectureType: "LIVE" | "VOD";
  isFreeDemo: boolean;
  classNotesPdfUrl: string | null;
  dppPdfUrl: string | null;
  recordingUrl: string | null;
  hasBunnyVideo: boolean;
  progress: LectureProgressSnapshot | null;
};

type Chapter = {
  id: string;
  title: string;
  lectures: Lecture[];
};

type Subject = {
  id: string;
  name: string;
  chapters: Chapter[];
};

type CourseContent = {
  batchId: string;
  title: string;
  thumbnail: string;
  previewVideo: string | null;
  subjects: Subject[];
};

type SelectedLesson =
  | { type: "preview" }
  | {
      type: "lecture";
      lecture: Lecture;
      authorization: BunnyEmbedAuthorization | null;
    }
  | null;

export default function LearningPlayer({
  course,
}: {
  course: CourseContent;
}) {
  const embedMutation = useBunnyLessonEmbed();
  const progressMutation = useSaveLectureProgress();
  const bunnyPlayerRef = useRef<BunnyPlayerHandle>(null);
  const selectionRequestRef = useRef(0);
  const playerStateRef = useRef<BunnyPlayerState | null>(null);
  const pendingProgressRef = useRef(
    new Map<string, SaveLectureProgressInput>(),
  );
  const savingProgressRef = useRef(false);
  const activeProgressAttemptsRef = useRef<Set<string> | null>(null);
  const lastProgressAttemptRef = useRef(new Map<string, number>());
  const [isAuthorizing, setIsAuthorizing] = useState(false);
  const [progressSaveError, setProgressSaveError] = useState(false);
  const [authorizationError, setAuthorizationError] = useState<string | null>(
    null,
  );

  const firstLecture = useMemo(
    () =>
      course.subjects
        .flatMap((subject) => subject.chapters)
        .flatMap((chapter) => chapter.lectures)
        [0],
    [course.subjects],
  );

  const initialSubject =
    course.subjects.find((subject) =>
      subject.chapters.some((chapter) =>
        chapter.lectures.some(
          (lecture) => lecture.id === firstLecture?.id,
        ),
      ),
    ) ?? course.subjects[0];

  const initialChapter = initialSubject?.chapters.find(
    (chapter) =>
      chapter.lectures.some(
        (lecture) => lecture.id === firstLecture?.id,
      ),
  );

  const [selectedSubjectId, setSelectedSubjectId] =
    useState(initialSubject?.id ?? "");

  const [expandedChapterId, setExpandedChapterId] =
    useState(initialChapter?.id ?? "");

  const [selectedLesson, setSelectedLesson] =
    useState<SelectedLesson>(() => {
      if (firstLecture) {
        return {
          type: "lecture",
          lecture: firstLecture,
          authorization: null,
        };
      }

      return course.previewVideo
        ? { type: "preview" }
        : null;
    });

  const selectedSubject = course.subjects.find(
    (subject) => subject.id === selectedSubjectId,
  );

  const selectedLecture =
    selectedLesson?.type === "lecture"
      ? selectedLesson.lecture
      : null;

  const videoUrl =
    selectedLesson?.type === "preview"
      ? course.previewVideo
      : selectedLecture?.recordingUrl ?? null;

  const embedAuthorization =
    selectedLesson?.type === "lecture"
      ? selectedLesson.authorization
      : null;

  const playerTitle =
    selectedLesson?.type === "preview"
      ? "Introduction"
      : selectedLecture?.title ??
        "Select a lecture to start learning";

  function enqueueProgress(input: SaveLectureProgressInput) {
    const key = `${input.batchId}:${input.lectureId}`;
    pendingProgressRef.current.set(key, input);
    activeProgressAttemptsRef.current?.delete(key);
    if (savingProgressRef.current) return;

    savingProgressRef.current = true;
    void (async () => {
      const attempted = new Set<string>();
      activeProgressAttemptsRef.current = attempted;
      try {
        while (true) {
          const nextEntry = [...pendingProgressRef.current.entries()].find(
            ([pendingKey]) => !attempted.has(pendingKey),
          );
          if (!nextEntry) break;

          const [pendingKey, nextProgress] = nextEntry;
          pendingProgressRef.current.delete(pendingKey);
          attempted.add(pendingKey);

          try {
            await progressMutation.mutateAsync(nextProgress);
            if (pendingProgressRef.current.size === 0) {
              setProgressSaveError(false);
            }
          } catch {
            setProgressSaveError(true);
            pendingProgressRef.current.set(
              pendingKey,
              pendingProgressRef.current.get(pendingKey) ?? nextProgress,
            );
          }
        }
      } finally {
        activeProgressAttemptsRef.current = null;
        savingProgressRef.current = false;
      }
    })();
  }

  function recordProgress(
    lecture: Lecture,
    currentTime: number,
    duration: number,
    isCompleted: boolean,
  ) {
    if (
      !Number.isFinite(currentTime) ||
      !Number.isFinite(duration) ||
      duration <= 0
    ) {
      return;
    }

    const now = Date.now();
    lastProgressAttemptRef.current.set(lecture.id, now);
    enqueueProgress({
      batchId: course.batchId,
      lectureId: lecture.id,
      currentPosition: isCompleted
        ? duration
        : Math.min(Math.max(currentTime, 0), duration),
      duration,
      isCompleted,
    });
  }

  function handlePlayerEvent(
    lecture: Lecture,
    event: BunnyPlayerEventData,
  ) {
    playerStateRef.current = event.state;

    if (event.event === "timeupdate") {
      const lastAttempt =
        lastProgressAttemptRef.current.get(lecture.id) ?? 0;
      if (Date.now() - lastAttempt < 15_000) return;
    } else if (event.event !== "pause" && event.event !== "ended") {
      return;
    }

    const { currentTime, duration } = event.state;
    if (event.event === "ended" && duration !== null) {
      recordProgress(lecture, duration, duration, true);
      return;
    }

    if (currentTime !== null && duration !== null) {
      recordProgress(lecture, currentTime, duration, false);
      return;
    }

    if (
      event.event === "pause" &&
      bunnyPlayerRef.current?.supports("method", "getCurrentTime")
    ) {
      bunnyPlayerRef.current?.getCurrentTime((position) => {
        const latestState = playerStateRef.current;
        if (latestState?.duration !== null && latestState?.duration !== undefined) {
          recordProgress(
            lecture,
            position,
            latestState.duration,
            false,
          );
        }
      });
    }
  }

  function handlePlaybackStateChange(state: BunnyPlayerState) {
    playerStateRef.current = state;
  }

  async function selectLecture(lecture: Lecture) {
    const requestId = ++selectionRequestRef.current;
    setSelectedLesson({ type: "lecture", lecture, authorization: null });
    setAuthorizationError(null);
    setIsAuthorizing(lecture.hasBunnyVideo);

    if (!lecture.hasBunnyVideo) return;

    try {
      const authorization = await embedMutation.mutateAsync({
        batchId: course.batchId,
        lectureId: lecture.id,
      });

      if (requestId === selectionRequestRef.current) {
        setSelectedLesson({ type: "lecture", lecture, authorization });
      }
    } catch (error: unknown) {
      if (requestId === selectionRequestRef.current) {
        setAuthorizationError(
          error instanceof Error
            ? error.message
            : "Unable to authorize this lesson's video.",
        );
      }
    } finally {
      if (requestId === selectionRequestRef.current) {
        setIsAuthorizing(false);
      }
    }
  }

  function selectPreview() {
    selectionRequestRef.current += 1;
    setIsAuthorizing(false);
    setAuthorizationError(null);
    setSelectedLesson({ type: "preview" });
  }

  function selectSubject(subject: Subject) {
    setSelectedSubjectId(subject.id);

    const lectures = subject.chapters.flatMap(
      (chapter) => chapter.lectures,
    );

    const nextLecture = lectures[0];

    const nextChapter = subject.chapters.find(
      (chapter) =>
        chapter.lectures.some(
          (lecture) => lecture.id === nextLecture?.id,
        ),
    );

    setExpandedChapterId(nextChapter?.id ?? "");

    if (nextLecture) {
      void selectLecture(nextLecture);
    } else if (course.previewVideo) {
      selectPreview();
    } else {
      selectionRequestRef.current += 1;
      setIsAuthorizing(false);
      setAuthorizationError(null);
      setSelectedLesson(null);
    }
  }

  return (
    <main className="min-h-screen bg-background">
      {/* Header */}
      <header className="sticky top-0 z-30 border-b bg-background">
        <div className="flex h-16 items-center gap-3 px-4 sm:px-6">
          <Link
            href="/student/my-batches"
            aria-label="Back to my batches"
            className="flex size-9 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <ArrowLeft className="size-4" />
          </Link>

          <div className="flex min-w-0 items-center gap-3">
            <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <GraduationCap className="size-5" />
            </div>

            <div className="min-w-0">
              <h1 className="truncate text-sm font-semibold sm:text-base">
                {course.title}
              </h1>

              <p className="text-xs text-muted-foreground">
                My learning
              </p>
            </div>
          </div>
        </div>
      </header>

      {/* Subject Selector */}
      <section className="sticky top-16 z-20 border-b bg-background">
        <div className="px-4 py-3 sm:px-6">
          <div className="mb-2 flex items-center gap-2">
            <BookOpen className="size-4 text-primary" />

            <h2 className="text-sm font-semibold">
              Subjects
            </h2>
          </div>

          <div className="flex gap-2 overflow-x-auto pb-1">
            {course.subjects.map((subject) => {
              const isSelected =
                selectedSubjectId === subject.id;

              return (
                <button
                  key={subject.id}
                  type="button"
                  onClick={() => selectSubject(subject)}
                  aria-pressed={isSelected}
                  className={`shrink-0 rounded-lg border px-4 py-2 text-sm font-medium transition-colors ${
                    isSelected
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border bg-background hover:bg-muted"
                  }`}
                >
                  {subject.name}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Main Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-[300px_minmax(0,1fr)]">
        {/* Chapter Sidebar */}
        <aside className="order-2 max-h-[50vh] min-w-0 overflow-y-auto border-b bg-background lg:order-1 lg:sticky lg:top-[132px] lg:h-[calc(100vh-132px)] lg:max-h-none lg:border-b-0 lg:border-r">
          <div className="border-b px-4 py-4">
            <h2 className="text-sm font-semibold">
              {selectedSubject?.name ?? "Course chapters"}
            </h2>

            <p className="mt-1 text-xs text-muted-foreground">
              {selectedSubject?.chapters.length ?? 0} chapters
            </p>
          </div>

          {course.previewVideo && (
            <section className="border-b">
              <button
                type="button"
                onClick={selectPreview}
                aria-pressed={selectedLesson?.type === "preview"}
                className={`flex w-full items-center gap-3 px-4 py-3.5 text-left transition-colors ${
                  selectedLesson?.type === "preview"
                    ? "bg-primary/10 text-primary"
                    : "hover:bg-muted/50"
                }`}
              >
                <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <Play className="size-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">
                    Introduction
                  </span>
                  <span className="mt-0.5 block text-xs text-muted-foreground">
                    Course preview
                  </span>
                </span>
              </button>
            </section>
          )}

          {selectedSubject?.chapters.length ? (
            <div className="divide-y">
              {selectedSubject.chapters.map(
                (chapter, chapterIndex) => {
                  const isExpanded =
                    expandedChapterId === chapter.id;

                  return (
                    <section key={chapter.id}>
                      {/* Chapter */}
                      <button
                        type="button"
                        aria-expanded={isExpanded}
                        onClick={() =>
                          setExpandedChapterId(
                            isExpanded ? "" : chapter.id,
                          )
                        }
                        className="flex w-full items-center gap-3 px-4 py-3.5 text-left transition-colors hover:bg-muted/50"
                      >
                        <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-xs font-semibold text-primary">
                          {String(chapterIndex + 1).padStart(
                            2,
                            "0",
                          )}
                        </span>

                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold">
                            {chapter.title}
                          </span>

                          <span className="mt-0.5 block text-xs text-muted-foreground">
                            {chapter.lectures.length} lectures
                          </span>
                        </span>

                        {isExpanded ? (
                          <ChevronDown className="size-4 shrink-0 text-muted-foreground" />
                        ) : (
                          <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
                        )}
                      </button>

                      {/* Lectures */}
                      {isExpanded && (
                        <div className="space-y-1 bg-muted/20 px-3 pb-3 pt-1">
                          {chapter.lectures.length ? (
                            chapter.lectures.map(
                              (lecture) => {
                                const isSelected =
                                  selectedLecture?.id ===
                                  lecture.id;

                                return (
                                  <button
                                    key={lecture.id}
                                    type="button"
                                    onClick={() => void selectLecture(lecture)}
                                    className={`relative flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left transition-colors ${
                                      isSelected
                                        ? "bg-primary/10 text-primary"
                                        : "hover:bg-background"
                                    }`}
                                  >
                                    {isSelected && (
                                      <span className="absolute inset-y-2 left-0 w-0.5 rounded-full bg-primary" />
                                    )}

                                    <span className="flex size-7 shrink-0 items-center justify-center rounded-md bg-background">
                                      <Video className="size-3.5 text-muted-foreground" />
                                    </span>

                                    <span className="min-w-0 flex-1">
                                      <span className="block text-sm leading-5">
                                        {lecture.title}
                                      </span>
                                    </span>
                                  </button>
                                );
                              },
                            )
                          ) : (
                            <p className="px-3 py-4 text-center text-xs text-muted-foreground">
                              No lectures available.
                            </p>
                          )}
                        </div>
                      )}
                    </section>
                  );
                },
              )}
            </div>
          ) : (
            <div className="px-5 py-10 text-center">
              <BookOpen className="mx-auto size-8 text-muted-foreground/50" />

              <p className="mt-3 text-sm font-medium">
                No chapters available
              </p>

              <p className="mt-1 text-xs text-muted-foreground">
                Chapters will appear here when added.
              </p>
            </div>
          )}
        </aside>

        {/* Video Player */}
        <section className="order-1 min-w-0 bg-muted/20 lg:order-2">
          <div className="mx-auto max-w-[1500px] space-y-5 p-4 sm:p-6 lg:p-8">
            {/* Lecture Title */}
            <div>
              <p className="text-xs font-medium text-muted-foreground">
                {selectedSubject?.name ?? "Course"}
              </p>

              <h2 className="mt-1 text-base font-semibold sm:text-lg">
                Lecture: {playerTitle}
              </h2>
            </div>

         
{/* Recording / Video Player */}
<div className="w-full min-w-0">
  <div className="relative mx-auto aspect-video w-full max-w-[1100px] max-h-[619px] overflow-hidden rounded-xl bg-black shadow-sm">
    {selectedLecture?.hasBunnyVideo && embedAuthorization ? (
      <BunnyPlayer
        key={selectedLecture.id}
        ref={bunnyPlayerRef}
        authorization={embedAuthorization}
        initialPosition={getResumePosition(selectedLecture.progress)}
        title={selectedLecture.title}
        onPlaybackStateChange={handlePlaybackStateChange}
        onPlayerEvent={(event) => handlePlayerEvent(selectedLecture, event)}
        onRetry={() => void selectLecture(selectedLecture)}
      />
    ) : selectedLecture?.hasBunnyVideo ? (
      <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-background px-6 text-center">
        {isAuthorizing ? (
          <p className="text-sm text-muted-foreground" role="status">
            Authorizing secure playback...
          </p>
        ) : authorizationError ? (
          <>
            <p className="text-sm text-destructive" role="alert">
              {authorizationError}
            </p>
            <Button
              variant="outline"
              size="sm"
              onClick={() => void selectLecture(selectedLecture)}
            >
              Retry playback
            </Button>
          </>
        ) : (
          <Button
            variant="outline"
            onClick={() => void selectLecture(selectedLecture)}
          >
            Load secure video
          </Button>
        )}
      </div>
    ) : videoUrl ? (
      <video
        key={videoUrl}
        className="absolute inset-0 h-full w-full object-contain"
        src={videoUrl}
        poster={course.thumbnail}
        controls
        playsInline
        preload="metadata"
      >
        Your browser does not support video playback.
      </video>
    ) : (
      <div className="absolute inset-0 flex items-center justify-center px-6 text-center text-white">
        <div className="max-w-sm">
          <div className="mx-auto flex size-14 items-center justify-center rounded-full bg-white/10">
            <Video className="size-6 text-white/80" />
          </div>

          <p className="mt-4 text-sm font-semibold">
            {selectedLecture
              ? "Recording coming soon"
              : "Select a lecture"}
          </p>

          <p className="mt-2 text-xs leading-5 text-white/60">
            {selectedLecture
              ? "This lecture has not been uploaded yet."
              : "Choose a chapter and lecture from the selected subject."}
          </p>
        </div>
      </div>
    )}
  </div>
</div>


            {/* Lecture Information */}
            {selectedLecture && (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold">
                    {selectedLecture.title}
                  </h3>
                </div>
              </div>
            )}

            {progressSaveError && (
              <p className="text-xs text-muted-foreground" role="status">
                Progress could not be saved yet. Playback will continue and retry.
              </p>
            )}

            {/* Overview Only */}
            <div className="border-b">
              <div className="border-b-2 border-primary px-1 pb-3 text-sm font-medium">
                Overview
              </div>
            </div>

            <div className="min-h-32 space-y-3">
              <h3 className="text-sm font-semibold">
                {selectedLesson?.type === "preview"
                  ? "Introduction overview"
                  : "Lecture overview"}
              </h3>

              <p className="text-sm leading-6 text-muted-foreground">
                {selectedLesson?.type === "preview"
                  ? `Watch the course introduction for ${
                      selectedSubject?.name ?? course.title
                    }.`
                  : selectedLecture
                    ? `You are learning ${selectedLecture.title} in ${
                        selectedSubject?.name ?? course.title
                      }.`
                    : `Select a lecture from ${
                        selectedSubject?.name ?? course.title
                      } to begin.`}
              </p>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
