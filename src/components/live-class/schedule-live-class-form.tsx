"use client";

import { useState } from "react";
import { useForm, Controller, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { CalendarClock, Clock3, Loader2, Plus, RotateCw } from "lucide-react";
import { useGetAllBatches } from "@/hooks/academic/use-batches";
import { useLiveClassLectures } from "@/hooks/live-class/use-live-class-options";
import { useScheduleLiveClass } from "@/hooks/live-class/use-schedule-live-class";
import { createLiveSessionSchema } from "@/validations/live-class/live-class-validation";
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

  const subjects = optionsQuery.data ?? [];
  const selectedSubject = subjects.find((item) => item.id === subjectId);
  const chapters = selectedSubject?.chapters ?? [];
  const selectedChapter = chapters.find((item) => item.id === chapterId);
  const lectures = selectedChapter?.lectures ?? [];
  const selectedLecture = lectures.find(
    (item) => item.id === lectureId,
  );
  const selectedBatch = batchesQuery.data?.find((item) => item.id === batchId);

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

    const payload = createLiveSessionSchema.parse({
      batchId: values.batchId,
      lectureId: values.lectureId,
      provider: "ZOOM",
      scheduledAt,
      durationMinutes: values.durationMinutes,
    });
    await mutation.mutateAsync(payload);
    form.reset();
    setOpen(false);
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

            <Controller
              control={form.control}
              name="chapterId"
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid} className="min-w-0">
                  <FieldLabel htmlFor="chapterId">Chapter / Topic</FieldLabel>
                  <select
                    id="chapterId"
                    name={field.name}
                    ref={field.ref}
                    value={field.value}
                    onBlur={field.onBlur}
                    onChange={(event) => {
                      field.onChange(event);
                      form.setValue("lectureId", "");
                    }}
                    disabled={!subjectId || !chapters.length}
                    className="h-9 w-full min-w-0 rounded-lg border border-input bg-transparent px-3 text-sm outline-none focus:border-ring focus:ring-3 focus:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <option value="">
                      {!subjectId
                        ? "Select a subject first"
                        : chapters.length
                          ? "Select chapter / topic"
                          : "No chapters / topics available"}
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

            <Controller
              control={form.control}
              name="lectureId"
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid} className="min-w-0">
                  <FieldLabel htmlFor="lectureId">Live Lecture</FieldLabel>
                  <select
                    id="lectureId"
                    name={field.name}
                    ref={field.ref}
                    value={field.value}
                    onBlur={field.onBlur}
                    onChange={field.onChange}
                    disabled={!chapterId || !lectures.length}
                    className="h-9 w-full min-w-0 rounded-lg border border-input bg-transparent px-3 text-sm outline-none focus:border-ring focus:ring-3 focus:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <option value="">
                      {!chapterId
                        ? "Select a chapter / topic first"
                        : lectures.length
                          ? "Select live lecture"
                          : "No live lectures assigned"}
                    </option>
                    {lectures.map((lecture) => (
                      <option key={lecture.id} value={lecture.id}>
                        {lecture.title}
                      </option>
                    ))}
                  </select>
                  <FieldError errors={[fieldState.error]} />
                </Field>
              )}
            />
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

          {selectedLecture && selectedSubject && selectedChapter && (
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
                    {selectedLecture.title}
                  </dd>
                </div>
                <div className="min-w-0">
                  <dt className="text-muted-foreground">
                    Assigned teacher (read-only)
                  </dt>
                  <dd className="break-words font-medium">
                    {selectedLecture.teacherName}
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
            <Button type="submit" disabled={mutation.isPending}>
              {mutation.isPending && (
                <Loader2 className="size-4 animate-spin" />
              )}
              Schedule
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
