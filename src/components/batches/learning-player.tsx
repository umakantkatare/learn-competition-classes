
"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  BookOpen,
  Check,
  ChevronDown,
  ChevronRight,
  Clock3,
  GraduationCap,
  Play,
  Video,
} from "lucide-react";

type Lecture = {
  id: string;
  title: string;
  recordingUrl: string | null;
  durationMinutes: number | null;
  status: string;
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
  title: string;
  thumbnail: string;
  previewVideo: string | null;
  subjects: Subject[];
};

type SelectedLesson =
  | { type: "preview" }
  | { type: "lecture"; lecture: Lecture }
  | null;

function formatDuration(minutes: number | null) {
  if (!minutes || minutes <= 0) return null;

  const hours = Math.floor(minutes / 60);
  const remainingMinutes = minutes % 60;

  if (!hours) return `${remainingMinutes} min`;

  return remainingMinutes
    ? `${hours}h ${remainingMinutes}m`
    : `${hours}h`;
}

function isCompleted(lecture: Lecture) {
  return lecture.status === "COMPLETED";
}

function formatStatus(status: string) {
  return status
    .toLowerCase()
    .replaceAll("_", " ")
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

export default function LearningPlayer({
  course,
}: {
  course: CourseContent;
}) {
  const firstLecture = useMemo(
    () =>
      course.subjects
        .flatMap((subject) => subject.chapters)
        .flatMap((chapter) => chapter.lectures)
        .find((lecture) => Boolean(lecture.recordingUrl)) ??
      course.subjects
        .flatMap((subject) => subject.chapters)
        .flatMap((chapter) => chapter.lectures)[0],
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

  const playerTitle =
    selectedLesson?.type === "preview"
      ? "Introduction"
      : selectedLecture?.title ??
        "Select a lecture to start learning";

  function selectSubject(subject: Subject) {
    setSelectedSubjectId(subject.id);

    const lectures = subject.chapters.flatMap(
      (chapter) => chapter.lectures,
    );

    const nextLecture =
      lectures.find((lecture) =>
        Boolean(lecture.recordingUrl),
      ) ?? lectures[0];

    const nextChapter = subject.chapters.find(
      (chapter) =>
        chapter.lectures.some(
          (lecture) => lecture.id === nextLecture?.id,
        ),
    );

    setExpandedChapterId(nextChapter?.id ?? "");

    if (nextLecture) {
      setSelectedLesson({
        type: "lecture",
        lecture: nextLecture,
      });
    } else if (course.previewVideo) {
      setSelectedLesson({ type: "preview" });
    } else {
      setSelectedLesson(null);
    }
  }

  function selectLecture(lecture: Lecture) {
    setSelectedLesson({
      type: "lecture",
      lecture,
    });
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
                onClick={() => setSelectedLesson({ type: "preview" })}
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

                  const recordedCount =
                    chapter.lectures.filter(
                      (lecture) =>
                        Boolean(lecture.recordingUrl),
                    ).length;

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
                            {recordedCount <
                              chapter.lectures.length &&
                              ` · ${
                                chapter.lectures.length -
                                recordedCount
                              } coming soon`}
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

                                const completed =
                                  isCompleted(lecture);

                                return (
                                  <button
                                    key={lecture.id}
                                    type="button"
                                    onClick={() =>
                                      selectLecture(lecture)
                                    }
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
                                      {completed ? (
                                        <Check className="size-3.5 text-primary" />
                                      ) : lecture.recordingUrl ? (
                                        <Play className="size-3.5" />
                                      ) : (
                                        <Video className="size-3.5 text-muted-foreground" />
                                      )}
                                    </span>

                                    <span className="min-w-0 flex-1">
                                      <span className="block text-sm leading-5">
                                        {lecture.title}
                                      </span>

                                      <span className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
                                        <Clock3 className="size-3" />

                                        {formatDuration(
                                          lecture.durationMinutes,
                                        ) ??
                                          (lecture.recordingUrl
                                            ? "Recording"
                                            : "Coming soon")}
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
    {videoUrl ? (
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

                  {selectedLecture.durationMinutes && (
                    <p className="mt-1 text-xs text-muted-foreground">
                      {formatDuration(
                        selectedLecture.durationMinutes,
                      )}
                    </p>
                  )}
                </div>

                <span className="rounded-full border bg-background px-3 py-1.5 text-xs text-muted-foreground">
                  {formatStatus(selectedLecture.status)}
                </span>
              </div>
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
