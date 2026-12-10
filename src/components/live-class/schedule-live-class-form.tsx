"use client";

import { useState } from "react";
import { useForm, Controller, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { CalendarClock, Clock3, Loader2, Plus, RotateCw } from "lucide-react";
import { useGetAllBatches } from "@/hooks/academic/use-batches";
import {
  useChaptersByBatchAndSubject,
  useCreateChapterForSchedule,
} from "@/hooks/academic/use-chapter";
import { useLiveClassLectures } from "@/hooks/live-class/use-live-class-options";
import { useCreateScheduledLecture } from "@/hooks/live-class/use-create-scheduled-lecture";
import { useScheduleLiveClass } from "@/hooks/live-class/use-schedule-live-class";
import { createLiveSessionSchema } from "@/validations/live-class/live-class-validation";
import { createScheduledLectureSchema } from "@/validations/academic/lecture-validation";
import { createChapterSchema } from "@/validations/academic/chapter-validation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { toast } from "sonner";

function createLocalDateTime(date: string, time: string): Date | null {
  const dateParts = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  const timeParts = /^(\d{2}):(\d{2})$/.exec(time);
  if (!dateParts || !timeParts) return null;

  const [, year, month, day] = dateParts;
  const [, hour, minute] = timeParts;
  const result = new Date(
    Number(year),
    Number(month) - 1,
    Number(day),
    Number(hour),
    Number(minute),
  );

  if (
    result.getFullYear() !== Number(year) ||
    result.getMonth() !== Number(month) - 1 ||
    result.getDate() !== Number(day) ||
    result.getHours() !== Number(hour) ||
    result.getMinutes() !== Number(minute)
  ) {
    return null;
  }

  return result;
}

function getLocalDateInputValue(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function formatTime(date: Date): string {
  return new Intl.DateTimeFormat(undefined, {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).format(date);
}

const scheduleFormSchema = z
  .object({
    batchId: z.string().trim().min(1, "Select a batch."),
    subjectId: z.string().trim().min(1, "Select a subject."),
    chapterId: z.string().trim().min(1, "Select a chapter or topic."),
    lectureId: z.string().trim().min(1, "Select a lecture."),
    scheduledDate: z.string().min(1, "Select a class date."),
    startTime: z.string().min(1, "Select a start time."),
    durationMinutes: z
      .number()
      .int()
      .positive("Duration must be at least one minute.")
      .max(1440, "Maximum duration is 1440 minutes."),
  })
  .superRefine((values, context) => {
    const scheduledAt = createLocalDateTime(
      values.scheduledDate,
      values.startTime,
    );
    if (!scheduledAt) {
      context.addIssue({
        code: "custom",
        path: ["scheduledDate"],
        message: "Choose a valid future date and start time.",
      });
    }
  });

type ScheduleFormValues = z.infer<typeof scheduleFormSchema>;

interface ScheduleLiveClassFormProps {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  hideTrigger?: boolean;
  triggerLabel?: string;
}

export function ScheduleLiveClassForm({
  open: controlledOpen,
  onOpenChange,
  hideTrigger = false,
  triggerLabel = "Schedule Live Class",
}: ScheduleLiveClassFormProps = {}) {
  const [internalOpen, setInternalOpen] = useState(false);
  const open = controlledOpen ?? internalOpen;

  function setOpen(nextOpen: boolean) {
    if (onOpenChange) onOpenChange(nextOpen);
    else setInternalOpen(nextOpen);
  }

  const batchesQuery = useGetAllBatches();
  const mutation = useScheduleLiveClass();
  const createChapterMutation = useCreateChapterForSchedule();
  const createLectureMutation = useCreateScheduledLecture();
  const [chapterDialogOpen, setChapterDialogOpen] = useState(false);
  const [chapterTitle, setChapterTitle] = useState("");
  const [chapterError, setChapterError] = useState("");
  const [lectureTitle, setLectureTitle] = useState("");
  const [assignedTeacherId, setAssignedTeacherId] = useState("");
  const [lectureError, setLectureError] = useState("");
  const [createdLecture, setCreatedLecture] =
    useState<Awaited<ReturnType<typeof createLectureMutation.mutateAsync>> | null>(
      null,
    );
  const form = useForm<ScheduleFormValues>({
    resolver: zodResolver(scheduleFormSchema),
    defaultValues: {
      batchId: "",
      subjectId: "",
      chapterId: "",
      lectureId: "",
      scheduledDate: "",
      startTime: "",
      durationMinutes: 60,
    },
  });
  const batchId = useWatch({ control: form.control, name: "batchId" }) ?? "";
  const subjectId = useWatch({ control: form.control, name: "subjectId" }) ?? "";
  const chapterId = useWatch({ control: form.control, name: "chapterId" }) ?? "";
  const lectureId = useWatch({ control: form.control, name: "lectureId" }) ?? "";
  const scheduledDate =
    useWatch({ control: form.control, name: "scheduledDate" }) ?? "";
  const startTime =
    useWatch({ control: form.control, name: "startTime" }) ?? "";
  const durationMinutes =
    useWatch({ control: form.control, name: "durationMinutes" }) ?? 60;
  const optionsQuery = useLiveClassLectures(batchId);
  const chaptersQuery = useChaptersByBatchAndSubject(batchId, subjectId);

  const subjects = optionsQuery.data ?? [];
  const selectedSubject = subjects.find((item) => item.id === subjectId);
  const chapters = chaptersQuery.data ?? [];
  const selectedChapter = chapters.find((item) => item.id === chapterId);
  const selectedBatch = batchesQuery.data?.find((item) => item.id === batchId);
  const assignedTeachers = selectedSubject?.teachers ?? [];
  const effectiveTeacherId =
    assignedTeachers.length === 1
      ? assignedTeachers[0].id
      : assignedTeacherId;
  const selectedTeacher = assignedTeachers.find(
    (teacher) => teacher.id === effectiveTeacherId,
  );

  function resetCreatedAcademicContent() {
    setLectureTitle("");
    setAssignedTeacherId("");
    setLectureError("");
    setCreatedLecture(null);
  }

  async function onSubmit(values: ScheduleFormValues) {
    const scheduledAt = createLocalDateTime(
      values.scheduledDate,
      values.startTime,
    );
    if (!scheduledAt) {
      form.setError("scheduledDate", {
        message: "Choose a valid future date and start time.",
      });
      return;
    }

    try {
      const payload = createLiveSessionSchema.parse({
        batchId: values.batchId,
        lectureId: values.lectureId,
        provider: "ZOOM",
        scheduledAt,
        durationMinutes: values.durationMinutes,
      });
      await mutation.mutateAsync(payload);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "An unexpected error occurred.";
      toast.error(
        `Lecture created, but the live class was not scheduled: ${message}`,
      );
      return;
    }

    form.reset();
    resetCreatedAcademicContent();
    setChapterTitle("");
    setOpen(false);
  }

  async function handleCreateChapter() {
    const title = chapterTitle.trim();
    const parsed = createChapterSchema.safeParse({ batchId, subjectId, title });
    if (!parsed.success) {
      setChapterError(
        parsed.error.issues[0]?.message ?? "Enter a valid chapter title.",
      );
      return;
    }

    const duplicateChapter = chapters.find(
      (item) => item.title.trim().toLowerCase() === title.toLowerCase(),
    );
    if (duplicateChapter) {
      toast.error(
        "A chapter with this title already exists. Select it from Existing Chapter.",
      );
      return;
    }

    try {
      const chapter = await createChapterMutation.mutateAsync({
        batchId,
        subjectId,
        title,
      });
      form.setValue("chapterId", chapter.id, { shouldValidate: true });
      form.setValue("lectureId", "", { shouldValidate: true });
      resetCreatedAcademicContent();
      setChapterTitle("");
      setChapterDialogOpen(false);
    } catch {
      // The mutation hook reports the server error through the existing toast convention.
    }
  }

  async function handleCreateLecture() {
    setLectureError("");
    const parsed = createScheduledLectureSchema.safeParse({
      batchId,
      subjectId,
      chapterId,
      teacherId: effectiveTeacherId,
      title: lectureTitle,
    });
    if (!parsed.success) {
      setLectureError(parsed.error.issues[0]?.message ?? "Enter a valid lecture.");
      return;
    }

    try {
      const result = await createLectureMutation.mutateAsync(parsed.data);
      setCreatedLecture(result);
      form.setValue("lectureId", result.lecture.id, { shouldValidate: true });
    } catch {
      // The mutation hook reports the server error through the existing toast convention.
    }
  }

  const previewStart = createLocalDateTime(scheduledDate, startTime);
  const previewEnd =
    previewStart &&
    Number.isInteger(durationMinutes) &&
    durationMinutes > 0 &&
    durationMinutes <= 1440
      ? new Date(previewStart.getTime() + durationMinutes * 60_000)
      : null;
  const today = getLocalDateInputValue(new Date());

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {!hideTrigger && (
        <DialogTrigger render={<Button type="button" />}>
          <Plus className="size-4" /> {triggerLabel}
        </DialogTrigger>
      )}
      <DialogContent className="max-h-[90dvh] w-full min-w-0 overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Schedule Live Class</DialogTitle>
          <DialogDescription>
            Choose the assigned academic content, then set the class date,
            start time, and duration.
          </DialogDescription>
        </DialogHeader>

        <form
          onSubmit={form.handleSubmit(onSubmit)}
          className="min-w-0 space-y-5"
          noValidate
        >
          <div className="grid min-w-0 gap-4 sm:grid-cols-2">
            <Controller
              control={form.control}
              name="batchId"
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid} className="min-w-0">
                  <FieldLabel htmlFor="batchId">Batch</FieldLabel>
                  <select
                    id="batchId"
                    name={field.name}
                    ref={field.ref}
                    value={field.value}
                    onBlur={field.onBlur}
                    onChange={(event) => {
                      field.onChange(event);
                      form.setValue("subjectId", "");
                      form.setValue("chapterId", "");
                      form.setValue("lectureId", "");
                      resetCreatedAcademicContent();
                    }}
                    disabled={batchesQuery.isPending || batchesQuery.isError}
                    className="h-9 w-full min-w-0 rounded-lg border border-input bg-transparent px-3 text-sm outline-none focus:border-ring focus:ring-3 focus:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <option value="">
                      {batchesQuery.isPending
                        ? "Loading batches..."
                        : batchesQuery.data?.length
                          ? "Select batch"
                          : "No batches available"}
                    </option>
                    {batchesQuery.data?.map((batch) => (
                      <option key={batch.id} value={batch.id}>
                        {batch.title}
                      </option>
                    ))}
                  </select>
                  <FieldError errors={[fieldState.error]} />
                </Field>
              )}
            />

            <Controller
              control={form.control}
              name="subjectId"
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid} className="min-w-0">
                  <FieldLabel htmlFor="subjectId">Subject</FieldLabel>
                  <select
                    id="subjectId"
                    name={field.name}
                    ref={field.ref}
                    value={field.value}
                    onBlur={field.onBlur}
                    onChange={(event) => {
                      field.onChange(event);
                      form.setValue("chapterId", "");
                      form.setValue("lectureId", "");
                      resetCreatedAcademicContent();
                    }}
                    disabled={
                      !batchId ||
                      optionsQuery.isPending ||
                      optionsQuery.isError ||
                      !subjects.length
                    }
                    className="h-9 w-full min-w-0 rounded-lg border border-input bg-transparent px-3 text-sm outline-none focus:border-ring focus:ring-3 focus:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <option value="">
                      {!batchId
                        ? "Select a batch first"
                        : optionsQuery.isPending
                          ? "Loading subjects..."
                          : subjects.length
                            ? "Select subject"
                            : "No subjects available"}
                    </option>
                    {subjects.map((subject) => (
                      <option key={subject.id} value={subject.id}>
                        {subject.name}
                      </option>
                    ))}
                  </select>
                  <FieldError errors={[fieldState.error]} />
                </Field>
              )}
            />

          </div>

          <div className="min-w-0 space-y-2">
            <Controller
              control={form.control}
              name="chapterId"
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid} className="min-w-0">
                  <FieldLabel htmlFor="chapterId">Existing Chapter</FieldLabel>
                  <select
                    id="chapterId"
                    name={field.name}
                    ref={field.ref}
                    value={field.value}
                    onBlur={field.onBlur}
                    onChange={(event) => {
                      field.onChange(event);
                      form.setValue("lectureId", "");
                      resetCreatedAcademicContent();
                    }}
                    disabled={
                      !batchId ||
                      !subjectId ||
                      chaptersQuery.isPending ||
                      chaptersQuery.isError
                    }
                    className="h-9 w-full min-w-0 rounded-lg border border-input bg-transparent px-3 text-sm outline-none focus:border-ring focus:ring-3 focus:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <option value="">
                      {!batchId
                        ? "Select a batch first"
                        : !subjectId
                        ? "Select a subject first"
                        : chaptersQuery.isPending
                          ? "Loading chapters..."
                          : chapters.length
                            ? "Select an existing chapter"
                            : "No chapters available"}
                    </option>
                    {chapters.map((chapter) => (
                      <option key={chapter.id} value={chapter.id}>
                        {chapter.title}
                      </option>
                    ))}
                  </select>
                  <FieldError errors={[fieldState.error]} />
                </Field>
              )}
            />
            {batchId &&
              subjectId &&
              !chaptersQuery.isPending &&
              !chaptersQuery.isError &&
              chapters.length === 0 && (
                <p className="text-sm text-muted-foreground">
                  No chapters are associated with this batch and subject yet. Create one to continue.
                </p>
              )}
            {batchId && subjectId && chaptersQuery.isError && (
              <div
                role="alert"
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm"
              >
                <span>Could not load chapters: {chaptersQuery.error.message}</span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => chaptersQuery.refetch()}
                >
                  <RotateCw className="size-4" /> Retry
                </Button>
              </div>
            )}
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setChapterDialogOpen(true)}
              disabled={!batchId || !subjectId || createChapterMutation.isPending}
            >
              <Plus className="size-4" /> Create New Chapter
            </Button>
          </div>

          {batchesQuery.isError && (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm"
            >
              <span>{batchesQuery.error.message}</span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => batchesQuery.refetch()}
              >
                <RotateCw className="size-4" /> Retry
              </Button>
            </div>
          )}

          {batchId && optionsQuery.isPending && (
            <p role="status" className="text-sm text-muted-foreground">
              Loading subjects and assigned academic content...
            </p>
          )}
          {batchId && optionsQuery.isError && (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm"
            >
              <span>Could not load academic content: {optionsQuery.error.message}</span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => optionsQuery.refetch()}
              >
                <RotateCw className="size-4" /> Retry
              </Button>
            </div>
          )}

          {chapterId && selectedChapter && selectedSubject && (
            <section
              aria-label="Create lecture"
              className="min-w-0 space-y-4 rounded-lg border p-4"
            >
              <div>
                <h3 className="font-medium">Create Lecture</h3>
                <p className="mt-1 text-sm text-muted-foreground">
                  A new lecture is created for every scheduled class.
                </p>
              </div>
              <dl className="grid min-w-0 gap-x-4 gap-y-2 text-sm sm:grid-cols-3">
                <div className="min-w-0">
                  <dt className="text-muted-foreground">Batch</dt>
                  <dd className="break-words font-medium">
                    {selectedBatch?.title ?? "Selected batch"}
                  </dd>
                </div>
                <div className="min-w-0">
                  <dt className="text-muted-foreground">Subject</dt>
                  <dd className="break-words font-medium">
                    {selectedSubject.name}
                  </dd>
                </div>
                <div className="min-w-0">
                  <dt className="text-muted-foreground">Chapter</dt>
                  <dd className="break-words font-medium">
                    {selectedChapter.title}
                  </dd>
                </div>
              </dl>

              {optionsQuery.isPending && (
                <p role="status" className="text-sm text-muted-foreground">
                  Loading assigned teachers...
                </p>
              )}
              {assignedTeachers.length === 0 &&
                !optionsQuery.isPending &&
                !optionsQuery.isError && (
                  <p role="alert" className="text-sm text-destructive">
                    No active teacher is assigned to this batch and subject.
                    Assign a teacher before creating the lecture.
                  </p>
                )}
              {assignedTeachers.length === 1 && (
                <Field>
                  <FieldLabel>Assigned Teacher</FieldLabel>
                  <p className="rounded-lg border bg-muted/40 px-3 py-2 text-sm">
                    {assignedTeachers[0].name}
                  </p>
                </Field>
              )}
              {assignedTeachers.length > 1 && (
                <Field>
                  <FieldLabel htmlFor="assignedTeacherId">
                    Assigned Teacher
                  </FieldLabel>
                  <select
                    id="assignedTeacherId"
                    value={effectiveTeacherId}
                    onChange={(event) =>
                      setAssignedTeacherId(event.target.value)
                    }
                    disabled={Boolean(createdLecture)}
                    className="h-9 w-full min-w-0 rounded-lg border border-input bg-transparent px-3 text-sm outline-none focus:border-ring focus:ring-3 focus:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <option value="">Select an assigned teacher</option>
                    {assignedTeachers.map((teacher) => (
                      <option key={teacher.id} value={teacher.id}>
                        {teacher.name}
                      </option>
                    ))}
                  </select>
                </Field>
              )}
              <Field>
                <FieldLabel htmlFor="newLectureTitle">Lecture title</FieldLabel>
                <Input
                  id="newLectureTitle"
                  value={lectureTitle}
                  onChange={(event) => {
                    setLectureTitle(event.target.value);
                    setLectureError("");
                  }}
                  minLength={3}
                  maxLength={200}
                  required
                  disabled={
                    Boolean(createdLecture) || createLectureMutation.isPending
                  }
                  placeholder="Enter a new lecture title"
                />
              </Field>
              {lectureError && (
                <p role="alert" className="text-sm text-destructive">
                  {lectureError}
                </p>
              )}
              {!createdLecture && (
                <Button
                  type="button"
                  onClick={handleCreateLecture}
                  disabled={
                    createLectureMutation.isPending ||
                    !effectiveTeacherId ||
                    assignedTeachers.length === 0
                  }
                >
                  {createLectureMutation.isPending && (
                    <Loader2 className="size-4 animate-spin" />
                  )}
                  Create Lecture
                </Button>
              )}
              {createdLecture && selectedTeacher && (
                <div className="rounded-lg border bg-muted/40 p-3 text-sm">
                  <p className="font-medium">Lecture created</p>
                  <p className="mt-1 break-words">
                    {createdLecture.lecture.title} · {selectedTeacher.name}
                  </p>
                </div>
              )}
              <FieldError errors={[form.formState.errors.lectureId]} />
            </section>
          )}

          <div className="grid min-w-0 gap-4 sm:grid-cols-2">
            <Controller
              control={form.control}
              name="scheduledDate"
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid} className="min-w-0">
                  <FieldLabel htmlFor="scheduledDate">Class date</FieldLabel>
                  <Input
                    id="scheduledDate"
                    type="date"
                    min={today}
                    {...field}
                    disabled={mutation.isPending}
                  />
                  <FieldError errors={[fieldState.error]} />
                </Field>
              )}
            />
            <Controller
              control={form.control}
              name="startTime"
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid} className="min-w-0">
                  <FieldLabel htmlFor="startTime">Start time</FieldLabel>
                  <Input
                    id="startTime"
                    type="time"
                    {...field}
                    disabled={mutation.isPending}
                  />
                  <FieldError errors={[fieldState.error]} />
                </Field>
              )}
            />
            <Controller
              control={form.control}
              name="durationMinutes"
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid} className="min-w-0">
                  <FieldLabel htmlFor="durationMinutes">
                    Duration (minutes)
                  </FieldLabel>
                  <Input
                    id="durationMinutes"
                    type="number"
                    min={1}
                    max={1440}
                    name={field.name}
                    ref={field.ref}
                    value={field.value}
                    onBlur={field.onBlur}
                    onChange={(event) =>
                      field.onChange(
                        event.target.value === ""
                          ? Number.NaN
                          : Number(event.target.value),
                      )
                    }
                    disabled={mutation.isPending}
                  />
                  <FieldError errors={[fieldState.error]} />
                </Field>
              )}
            />
            <Field className="min-w-0">
              <FieldLabel htmlFor="endTime">Calculated end time</FieldLabel>
              <Input
                id="endTime"
                value={
                  previewEnd
                    ? `${formatTime(previewEnd)}${
                        getLocalDateInputValue(previewEnd) !== scheduledDate
                          ? " (next day)"
                          : ""
                      }`
                    : "Set a date, start time, and duration"
                }
                readOnly
                aria-readonly="true"
                disabled={!previewEnd}
              />
            </Field>
          </div>

          {createdLecture && selectedSubject && selectedChapter && (
            <section
              aria-label="Selected lecture preview"
              className="min-w-0 rounded-lg border bg-muted/40 p-4"
            >
              <h3 className="font-medium">Class preview</h3>
              <dl className="mt-3 grid min-w-0 gap-x-4 gap-y-3 text-sm sm:grid-cols-2">
                <div className="min-w-0">
                  <dt className="text-muted-foreground">Batch</dt>
                  <dd className="break-words font-medium">
                    {selectedBatch?.title ?? "Selected batch"}
                  </dd>
                </div>
                <div className="min-w-0">
                  <dt className="text-muted-foreground">Subject</dt>
                  <dd className="break-words font-medium">
                    {selectedSubject.name}
                  </dd>
                </div>
                <div className="min-w-0">
                  <dt className="text-muted-foreground">Chapter / Topic</dt>
                  <dd className="break-words font-medium">
                    {selectedChapter.title}
                  </dd>
                </div>
                <div className="min-w-0">
                  <dt className="text-muted-foreground">Lecture</dt>
                  <dd className="break-words font-medium">
                    {createdLecture.lecture.title}
                  </dd>
                </div>
                <div className="min-w-0">
                  <dt className="text-muted-foreground">
                    Assigned Teacher
                  </dt>
                  <dd className="break-words font-medium">
                    {createdLecture.teacher.name}
                  </dd>
                </div>
                <div className="min-w-0">
                  <dt className="text-muted-foreground">Schedule</dt>
                  <dd className="break-words font-medium">
                    {previewStart
                      ? new Intl.DateTimeFormat(undefined, {
                          dateStyle: "medium",
                          timeStyle: "short",
                        }).format(previewStart)
                      : "Choose a date and start time"}
                    {previewEnd &&
                      ` – ${formatTime(previewEnd)}${
                        getLocalDateInputValue(previewEnd) !== scheduledDate
                          ? " (next day)"
                          : ""
                      }`}
                    {previewStart &&
                      ` · ${durationMinutes} minute${
                        durationMinutes === 1 ? "" : "s"
                      }`}
                  </dd>
                </div>
              </dl>
              <div className="mt-3 flex items-center gap-2 text-xs text-muted-foreground">
                <CalendarClock className="size-4 shrink-0" />
                Times are shown in your local timezone.
                <Clock3 className="ml-1 size-4 shrink-0" />
                Start + duration determines the end time.
              </div>
            </section>
          )}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setOpen(false)}
              disabled={mutation.isPending}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={mutation.isPending || !lectureId || !createdLecture}
            >
              {mutation.isPending && (
                <Loader2 className="size-4 animate-spin" />
              )}
              Schedule
            </Button>
          </DialogFooter>
        </form>

        <Dialog
          open={chapterDialogOpen}
          onOpenChange={(nextOpen) => {
            setChapterDialogOpen(nextOpen);
            if (!nextOpen) {
              setChapterTitle("");
              setChapterError("");
            }
          }}
        >
          <DialogContent className="max-h-[85dvh] w-full min-w-0 overflow-y-auto sm:max-w-lg">
            <DialogHeader>
              <DialogTitle>Create New Chapter</DialogTitle>
              <DialogDescription>
                Add a chapter to {selectedSubject?.name ?? "the selected subject"}.
              </DialogDescription>
            </DialogHeader>
            <form
              onSubmit={(event) => {
                event.preventDefault();
                void handleCreateChapter();
              }}
              className="min-w-0 space-y-4"
              noValidate
            >
              <Field>
                <FieldLabel htmlFor="newChapterTitle">Chapter title</FieldLabel>
                <Input
                  id="newChapterTitle"
                  value={chapterTitle}
                  onChange={(event) => {
                    setChapterTitle(event.target.value);
                    setChapterError("");
                  }}
                  minLength={2}
                  maxLength={150}
                  required
                  disabled={createChapterMutation.isPending}
                  placeholder="Enter a chapter title"
                />
              </Field>
              {chapterError && (
                <p role="alert" className="text-sm text-destructive">
                  {chapterError}
                </p>
              )}
              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setChapterDialogOpen(false)}
                  disabled={createChapterMutation.isPending}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={
                    createChapterMutation.isPending ||
                    !chapterTitle.trim() ||
                    !subjectId
                  }
                >
                  {createChapterMutation.isPending && (
                    <Loader2 className="size-4 animate-spin" />
                  )}
                  Create Chapter
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </DialogContent>
    </Dialog>
  );
}
