"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Check, ChevronsUpDown, Loader2, Plus, X } from "lucide-react";

import {
  useCreateBatch,
  useUpdateBatch,
  type Batch,
} from "@/hooks/academic/use-batches";
import { useGetAllExaminations } from "@/hooks/academic/use-exams";
import { useGetAllTeachers } from "@/hooks/academic/use-teachers";
import { useGetAllSubjects } from "@/hooks/academic/use-subject";

import {
  getBatchFormSchema,
  type BatchFormValues,
  type BatchFormOutput,
} from "@/validations/academic/batch-validation";

import { uploadFile } from "@/helper/imagekit/upload";
import BatchMediaUpload from "./batch-media-upload";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Switch } from "@/components/ui/switch";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "@/components/ui/field";

import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";

import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";

import { ScrollArea } from "@/components/ui/scroll-area";

// ============================================
// TYPES
// ============================================

interface BatchFormProps {
  initialData?: Batch;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  hideTrigger?: boolean;
  onSuccessCallback?: () => void;
}

interface ExaminationOption {
  id: string;
  title?: string;
  name?: string;
  isActive: boolean;
}

interface TeacherOption {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  subjects: Array<{ id: string; name: string }>;
  experienceYears: number;
  qualification: string;
  bio: string | null;
}

interface UploadProgress {
  thumbnail: number;
  previewVideo: number;
}

// ============================================
// HELPER FUNCTIONS
// ============================================

function extractList<T>(response: unknown): T[] {
  if (Array.isArray(response)) return response as T[];

  if (!response || typeof response !== "object") return [];

  const result = response as Record<string, unknown>;

  if (Array.isArray(result.data)) return result.data as T[];
  if (Array.isArray(result.items)) return result.items as T[];
  if (Array.isArray(result.examinations)) return result.examinations as T[];
  if (Array.isArray(result.teachers)) return result.teachers as T[];

  if (result.data && typeof result.data === "object") {
    return extractList<T>(result.data);
  }

  return [];
}

function teacherTeachesSubject(
  teacher: TeacherOption,
  subjectId: string,
  subjectName: string,
): boolean {
  const normalizedName = subjectName.trim().toLowerCase();

  return teacher.subjects.some(
    (subject) =>
      subject.id === subjectId ||
      subject.name.trim().toLowerCase() === normalizedName,
  );
}

function getTodayInIndia(): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());

  const values = Object.fromEntries(
    parts.map(({ type, value }) => [type, value]),
  );

  return `${values.year}-${values.month}-${values.day}`;
}

function formatDateForInput(value: unknown): string {
  if (!value) return "";

  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}/.test(value)) {
    return value.slice(0, 10);
  }

  const date = value instanceof Date ? value : new Date(value as string);

  if (Number.isNaN(date.getTime())) return "";

  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function getDefaultValues(initialData?: Batch): BatchFormValues {
  return {
    examinationId: initialData?.examinationId ?? "",
    title: initialData?.title ?? "",
    slug: initialData?.slug ?? "",
    description: initialData?.description ?? "",

    features: initialData?.features ?? [],

    thumbnail: initialData?.thumbnail ?? null,
    thumbnailFileId: initialData?.thumbnailFileId ?? null,

    previewVideo: initialData?.previewVideo ?? null,
    previewVideoFileId: initialData?.previewVideoFileId ?? null,

    originalPrice: initialData ? Number(initialData.originalPrice) : 0,

    discountPrice: initialData ? Number(initialData.discountPrice) : 0,

    isFree: initialData?.isFree ?? false,

    startDate: formatDateForInput(initialData?.startDate),
    expiryDate: formatDateForInput(initialData?.expiryDate),

    validityMonths: initialData?.validityMonths ?? null,

    medium: initialData?.medium ?? "HINGLISH",

    isPublished: initialData?.isPublished ?? false,

    subjects:
      initialData?.subjects.map((subject) => ({
        subjectId: subject.subjectId,
        sortOrder: subject.sortOrder,
        teacherIds: subject.teachers.map((teacher) => teacher.teacherId),
      })) ?? [],
  } as BatchFormValues;
}

function generateSlug(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

// ============================================
// BATCH FORM
// ============================================

export default function BatchForm({
  initialData,
  open: controlledOpen,
  onOpenChange,
  hideTrigger = false,
  onSuccessCallback,
}: BatchFormProps) {
  // ------------------------------------------
  // STATE
  // ------------------------------------------

  const [internalOpen, setInternalOpen] = useState(false);
  const [examinationOpen, setExaminationOpen] = useState(false);
  const [mediumOpen, setMediumOpen] = useState(false);

  const [featureInput, setFeatureInput] = useState("");

  const [thumbnailFile, setThumbnailFile] = useState<File | null>(null);

  const [previewVideoFile, setPreviewVideoFile] = useState<File | null>(null);

  const [thumbnailRemoved, setThumbnailRemoved] = useState(false);

  const [previewVideoRemoved, setPreviewVideoRemoved] = useState(false);

  const [uploadProgress, setUploadProgress] = useState<UploadProgress>({
    thumbnail: 0,
    previewVideo: 0,
  });

  const [isUploading, setIsUploading] = useState(false);

  // ------------------------------------------
  // MODAL CONFIGURATION
  // ------------------------------------------

  const isControlled = controlledOpen !== undefined;

  const open = isControlled ? controlledOpen : internalOpen;

  const isEditing = Boolean(initialData);

  // ------------------------------------------
  // MUTATIONS & QUERIES
  // ------------------------------------------

  const createMutation = useCreateBatch();
  const updateMutation = useUpdateBatch();

  const examinationQuery = useGetAllExaminations();
  const teacherQuery = useGetAllTeachers();
  const subjectQuery = useGetAllSubjects();

  const examinations = useMemo(
    () => extractList<ExaminationOption>(examinationQuery.data),
    [examinationQuery.data],
  );

  const teachers = useMemo(
    () => extractList<TeacherOption>(teacherQuery.data),
    [teacherQuery.data],
  );

  const isPending = createMutation.isPending || updateMutation.isPending;

  const isBusy = isPending || isUploading;

  // ------------------------------------------
  // FORM CONFIGURATION
  // ------------------------------------------

  const formSchema = useMemo(() => getBatchFormSchema(isEditing), [isEditing]);

  const form = useForm<BatchFormValues, unknown, BatchFormOutput>({
    resolver: zodResolver(formSchema),
    defaultValues: getDefaultValues(initialData),
  });

  // ------------------------------------------
  // WATCH FIELDS
  // ------------------------------------------

  const title = form.watch("title");

  const previousTitle = useRef(initialData?.title ?? "");

  const isFree = form.watch("isFree");

  const features = form.watch("features") ?? [];

  const expiryDate = form.watch("expiryDate");

  const validityMonths = form.watch("validityMonths");

  const hasExpiryDate = Boolean(expiryDate);

  const hasValidityMonths =
    validityMonths !== null &&
    validityMonths !== undefined &&
    validityMonths !== "";

  // ------------------------------------------
  // AUTO GENERATE SLUG
  // ------------------------------------------

  useEffect(() => {
    if (title === previousTitle.current) return;

    previousTitle.current = title;

    form.setValue("slug", generateSlug(title ?? ""), {
      shouldDirty: true,
      shouldValidate: true,
    });
  }, [title, form]);

  // ------------------------------------------
  // RESET FORM
  // ------------------------------------------

  useEffect(() => {
    if (!open) return;

    form.reset(getDefaultValues(initialData));

    previousTitle.current = initialData?.title ?? "";

    setFeatureInput("");
    setThumbnailFile(null);
    setPreviewVideoFile(null);
    setThumbnailRemoved(false);
    setPreviewVideoRemoved(false);

    setUploadProgress({
      thumbnail: 0,
      previewVideo: 0,
    });
  }, [open, initialData, form]);

  function resetMediaState() {
    setThumbnailFile(null);
    setPreviewVideoFile(null);
    setThumbnailRemoved(false);
    setPreviewVideoRemoved(false);

    setUploadProgress({
      thumbnail: 0,
      previewVideo: 0,
    });
  }

  function handleOpenChange(nextOpen: boolean) {
    if (!isControlled) {
      setInternalOpen(nextOpen);
    }

    onOpenChange?.(nextOpen);

    if (!nextOpen) {
      form.reset(getDefaultValues(initialData));

      previousTitle.current = initialData?.title ?? "";

      setFeatureInput("");
      resetMediaState();
    }
  }

  // ------------------------------------------
  // FEATURES MANAGEMENT
  // ------------------------------------------

  function addFeature() {
    const value = featureInput.trim();

    if (!value) return;

    if (
      features.some((feature) => feature.toLowerCase() === value.toLowerCase())
    ) {
      form.setError("features", {
        type: "manual",
        message: "This feature has already been added.",
      });

      return;
    }

    if (value.length > 150) {
      form.setError("features", {
        type: "manual",
        message: "Feature must not exceed 150 characters.",
      });

      return;
    }

    form.setValue("features", [...features, value], {
      shouldDirty: true,
      shouldValidate: true,
    });

    form.clearErrors("features");
    setFeatureInput("");
  }

  function removeFeature(index: number) {
    form.setValue(
      "features",
      features.filter((_, itemIndex) => itemIndex !== index),
      {
        shouldDirty: true,
        shouldValidate: true,
      },
    );
  }

  // ------------------------------------------
  // SCHEDULE MANAGEMENT
  // ------------------------------------------

  function handleExpiryDateChange(value: string) {
    form.setValue("expiryDate", value, {
      shouldDirty: true,
      shouldValidate: true,
    });

    if (value) {
      form.setValue("validityMonths", null, {
        shouldDirty: true,
        shouldValidate: true,
      });
    }
  }

  function handleValidityChange(value: string) {
    form.setValue("validityMonths", value === "" ? null : Number(value), {
      shouldDirty: true,
      shouldValidate: true,
    });

    if (value !== "") {
      form.setValue("expiryDate", "", {
        shouldDirty: true,
        shouldValidate: true,
      });
    }
  }

  // ------------------------------------------
  // FORM SUBMISSION
  // ------------------------------------------

  async function onSubmit(values: BatchFormOutput) {
    setIsUploading(true);

    setUploadProgress({
      thumbnail: 0,
      previewVideo: 0,
    });

    try {
      if ((!values.thumbnail || thumbnailRemoved) && !thumbnailFile) {
        form.setError("thumbnail", {
          type: "manual",
          message: "A batch thumbnail is required.",
        });
        return;
      }

      let thumbnail = thumbnailRemoved ? null : (values.thumbnail ?? null);

      let thumbnailFileId = thumbnailRemoved
        ? null
        : (values.thumbnailFileId ?? null);

      let previewVideo = previewVideoRemoved
        ? null
        : (values.previewVideo ?? null);

      let previewVideoFileId = previewVideoRemoved
        ? null
        : (values.previewVideoFileId ?? null);

      // Upload thumbnail
      if (thumbnailFile) {
        const uploadedThumbnail = await uploadFile({
          file: thumbnailFile,
          fileName: thumbnailFile.name,
          folder: "batches/thumbnails",
          tags: ["batch", "thumbnail"],
          onProgress: (progress) => {
            setUploadProgress((current) => ({
              ...current,
              thumbnail: Math.round(progress),
            }));
          },
        });

        if (!uploadedThumbnail.url || !uploadedThumbnail.fileId) {
          throw new Error("Thumbnail upload failed.");
        }

        thumbnail = uploadedThumbnail.url;
        thumbnailFileId = uploadedThumbnail.fileId;
      }

      // Upload preview video
      if (previewVideoFile) {
        const uploadedVideo = await uploadFile({
          file: previewVideoFile,
          fileName: previewVideoFile.name,
          folder: "batches/previews",
          tags: ["batch", "preview-video"],
          onProgress: (progress) => {
            setUploadProgress((current) => ({
              ...current,
              previewVideo: Math.round(progress),
            }));
          },
        });

        if (!uploadedVideo.url || !uploadedVideo.fileId) {
          throw new Error("Preview video upload failed.");
        }

        previewVideo = uploadedVideo.url;
        previewVideoFileId = uploadedVideo.fileId;
      }

      const payload = {
        ...values,
        thumbnail: thumbnail ?? "",
        thumbnailFileId,
        previewVideo,
        previewVideoFileId,
        features: values.features ?? [],
        subjects: values.subjects ?? [],
        expiryDate: values.expiryDate ? String(values.expiryDate) : null,
        validityMonths: values.validityMonths ?? null,
      };

      // Update existing batch
      if (isEditing && initialData) {
        await updateMutation.mutateAsync({
          id: initialData.id,
          formData: payload,
        });
      } else {
        // Create new batch
        await createMutation.mutateAsync(payload);
      }

      handleOpenChange(false);
      onSuccessCallback?.();
    } catch (error) {
      console.error("Batch submission failed:", error);
    } finally {
      setIsUploading(false);
    }
  }

  // ------------------------------------------
  // OPTIONS
  // ------------------------------------------

  const mediumOptions = {
    ENGLISH: "English",
    HINDI: "Hindi",
    HINGLISH: "Hinglish",
  } as const;

  // ==========================================
  // UI
  // ==========================================

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      {!hideTrigger && (
        <div className="mb-5 flex justify-end">
          <DialogTrigger
            render={
              <Button>
                <Plus className="mr-2 h-4 w-4" />
                Create Batch
              </Button>
            }
          />
        </div>
      )}

      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>
            {isEditing ? "Update Batch" : "Create Batch"}
          </DialogTitle>

          <DialogDescription>
            {isEditing
              ? "Update the batch details and assigned teachers."
              : "Create a new batch and configure its details."}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
          {/* Examination */}
          <Controller
            control={form.control}
            name="examinationId"
            render={({ field, fieldState }) => {
              const activeExams = examinations.filter(
                (exam) => exam.isActive === true,
              );

              const selected = activeExams.find(
                (item) => item.id === field.value,
              );

              return (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel>Examination</FieldLabel>

                  <Popover
                    open={examinationOpen}
                    onOpenChange={setExaminationOpen}
                  >
                    <PopoverTrigger
                      render={
                        <Button
                          type="button"
                          variant="outline"
                          role="combobox"
                          aria-expanded={examinationOpen}
                          className="w-full justify-between font-normal"
                        >
                          <span className="truncate">
                            {selected?.title ??
                              selected?.name ??
                              "Select examination"}
                          </span>

                          <ChevronsUpDown className="ml-2 h-4 w-4 opacity-50" />
                        </Button>
                      }
                    />

                    <PopoverContent
                      className="w-[var(--anchor-width)] p-0"
                      align="start"
                    >
                      <Command>
                        <CommandInput placeholder="Search examination..." />

                        <CommandList>
                          {examinationQuery.isLoading ? (
                            <CommandEmpty>Loading examinations...</CommandEmpty>
                          ) : activeExams.length === 0 ? (
                            <CommandEmpty>
                              No active examinations found.
                            </CommandEmpty>
                          ) : (
                            <CommandGroup>
                              {activeExams.map((item) => {
                                const label =
                                  item.title ?? item.name ?? item.id;

                                return (
                                  <CommandItem
                                    key={item.id}
                                    value={label}
                                    onSelect={() => {
                                      field.onChange(item.id);
                                      setExaminationOpen(false);
                                    }}
                                  >
                                    <Check
                                      className={`mr-2 h-4 w-4 ${
                                        field.value === item.id
                                          ? "opacity-100"
                                          : "opacity-0"
                                      }`}
                                    />

                                    {label}
                                  </CommandItem>
                                );
                              })}
                            </CommandGroup>
                          )}
                        </CommandList>
                      </Command>
                    </PopoverContent>
                  </Popover>

                  <FieldError errors={[fieldState.error]} />
                </Field>
              );
            }}
          />

          {/* Basic Information */}
          <section className="space-y-4">
            <h3 className="text-sm font-semibold">Basic Information</h3>

            <div className="grid gap-4 sm:grid-cols-2">
              <Controller
                control={form.control}
                name="title"
                render={({ field, fieldState }) => (
                  <Field data-invalid={fieldState.invalid}>
                    <FieldLabel htmlFor="title">Batch Title</FieldLabel>

                    <Input
                      id="title"
                      placeholder="e.g. SSC CGL 2027 Batch"
                      {...field}
                    />

                    <FieldError errors={[fieldState.error]} />
                  </Field>
                )}
              />

              <Controller
                control={form.control}
                name="slug"
                render={({ field, fieldState }) => (
                  <Field data-invalid={fieldState.invalid}>
                    <FieldLabel htmlFor="slug">Slug</FieldLabel>

                    <Input
                      id="slug"
                      placeholder="ssc-cgl-2027-batch"
                      {...field}
                      readOnly
                      className="bg-muted"
                    />

                    <FieldError errors={[fieldState.error]} />
                  </Field>
                )}
              />
            </div>

            <Controller
              control={form.control}
              name="description"
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="description">Description</FieldLabel>

                  <Textarea
                    id="description"
                    placeholder="Enter batch description"
                    rows={4}
                    {...field}
                  />

                  <FieldError errors={[fieldState.error]} />
                </Field>
              )}
            />
          </section>

          {/* Batch Features */}
          <section className="space-y-3">
            <div>
              <h3 className="text-sm font-semibold">Batch Features</h3>
            </div>

            <div className="flex gap-2">
              <Input
                value={featureInput}
                onChange={(event) => setFeatureInput(event.target.value)}
                placeholder="e.g. Live classes, mock tests, study material"
                maxLength={150}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    addFeature();
                  }
                }}
              />

              <Button
                type="button"
                variant="outline"
                onClick={addFeature}
                disabled={!featureInput.trim()}
              >
                <Plus className="mr-2 h-4 w-4" />
                Add
              </Button>
            </div>

            {features.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {features.map((feature, index) => (
                  <div
                    key={`${feature}-${index}`}
                    className="flex items-center gap-2 rounded-md border bg-muted/40 px-3 py-2 text-sm"
                  >
                    <span>{feature}</span>

                    <button
                      type="button"
                      onClick={() => removeFeature(index)}
                      className="text-muted-foreground hover:text-destructive"
                      aria-label={`Remove ${feature}`}
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <FieldError errors={[form.formState.errors.features]} />
          </section>

          {/* Media Upload */}
          <section className="space-y-4">
            <BatchMediaUpload
              thumbnailFile={thumbnailFile}
              previewVideoFile={previewVideoFile}
              thumbnailUrl={initialData?.thumbnail ?? null}
              previewVideoUrl={initialData?.previewVideo ?? null}
              thumbnailRemoved={thumbnailRemoved}
              previewVideoRemoved={previewVideoRemoved}
              onThumbnailChange={(file) => {
                setThumbnailFile(file);
                if (file) form.clearErrors("thumbnail");
              }}
              onPreviewVideoChange={setPreviewVideoFile}
              onThumbnailRemove={setThumbnailRemoved}
              onPreviewVideoRemove={setPreviewVideoRemoved}
              disabled={isBusy}
            />
            <FieldError errors={[form.formState.errors.thumbnail]} />

            {isUploading && (thumbnailFile || previewVideoFile) && (
              <div className="space-y-2 rounded-md border p-3 text-sm">
                {thumbnailFile && (
                  <div className="space-y-1">
                    <div className="flex justify-between">
                      <span>Thumbnail upload</span>
                      <span>{uploadProgress.thumbnail}%</span>
                    </div>

                    <div className="h-2 overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full bg-primary transition-all"
                        style={{
                          width: `${uploadProgress.thumbnail}%`,
                        }}
                      />
                    </div>
                  </div>
                )}

                {previewVideoFile && (
                  <div className="space-y-1">
                    <div className="flex justify-between">
                      <span>Preview video upload</span>
                      <span>{uploadProgress.previewVideo}%</span>
                    </div>

                    <div className="h-2 overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full bg-primary transition-all"
                        style={{
                          width: `${uploadProgress.previewVideo}%`,
                        }}
                      />
                    </div>
                  </div>
                )}
              </div>
            )}
          </section>

          {/* Pricing */}
          <section className="space-y-4">
            <h3 className="text-sm font-semibold">Pricing</h3>

            <Controller
              control={form.control}
              name="isFree"
              render={({ field }) => (
                <Field className="flex flex-row items-center justify-between rounded-lg border p-3">
                  <div className="space-y-1">
                    <FieldLabel>Free Batch</FieldLabel>

                    <FieldDescription>
                      Allow students to access this batch without payment.
                    </FieldDescription>
                  </div>

                  <Switch
                    checked={field.value}
                    onCheckedChange={(checked) => {
                      field.onChange(checked);

                      if (checked) {
                        form.setValue("originalPrice", 0);
                        form.setValue("discountPrice", 0);
                      }
                    }}
                  />
                </Field>
              )}
            />

            {!isFree && (
              <div className="grid gap-4 sm:grid-cols-2">
                <Controller
                  control={form.control}
                  name="originalPrice"
                  render={({ field, fieldState }) => (
                    <Field data-invalid={fieldState.invalid}>
                      <FieldLabel htmlFor="originalPrice">
                        Original Price (₹)
                      </FieldLabel>

                      <Input
                        id="originalPrice"
                        type="number"
                        min="0"
                        placeholder="4999"
                        value={field.value ?? ""}
                        onChange={(event) =>
                          field.onChange(
                            event.target.value === ""
                              ? ""
                              : Number(event.target.value),
                          )
                        }
                      />

                      <FieldError errors={[fieldState.error]} />
                    </Field>
                  )}
                />

                <Controller
                  control={form.control}
                  name="discountPrice"
                  render={({ field, fieldState }) => (
                    <Field data-invalid={fieldState.invalid}>
                      <FieldLabel htmlFor="discountPrice">
                        Discount Price (₹)
                      </FieldLabel>

                      <Input
                        id="discountPrice"
                        type="number"
                        min="0"
                        placeholder="2999"
                        value={field.value ?? ""}
                        onChange={(event) =>
                          field.onChange(
                            event.target.value === ""
                              ? ""
                              : Number(event.target.value),
                          )
                        }
                      />

                      <FieldError errors={[fieldState.error]} />
                    </Field>
                  )}
                />
              </div>
            )}
          </section>

          {/* Batch Schedule */}
          <section className="space-y-4">
            <div>
              <h3 className="text-sm font-semibold">Batch Schedule</h3>

              <p className="text-sm text-muted-foreground">
                Choose either a fixed expiry date or a validity duration.
              </p>
            </div>

            <Controller
              control={form.control}
              name="startDate"
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="startDate">Start Date</FieldLabel>

                  <Input
                    id="startDate"
                    type="date"
                    name={field.name}
                    ref={field.ref}
                    onBlur={field.onBlur}
                    value={String(field.value ?? "")}
                    onChange={field.onChange}
                    min={isEditing ? undefined : getTodayInIndia()}
                  />

                  <FieldError errors={[fieldState.error]} />
                </Field>
              )}
            />

            <div className="grid gap-4 sm:grid-cols-2">
              <Controller
                control={form.control}
                name="expiryDate"
                render={({ fieldState }) => (
                  <Field data-invalid={fieldState.invalid}>
                    <FieldLabel htmlFor="expiryDate">Expiry Date</FieldLabel>

                    <Input
                      id="expiryDate"
                      type="date"
                      value={String(expiryDate ?? "")}
                      disabled={hasValidityMonths}
                      onChange={(event) =>
                        handleExpiryDateChange(event.target.value)
                      }
                    />

                    <FieldDescription>
                      Use this when the batch has a fixed expiry date.
                    </FieldDescription>

                    <FieldError errors={[fieldState.error]} />
                  </Field>
                )}
              />

              <Controller
                control={form.control}
                name="validityMonths"
                render={({ fieldState }) => (
                  <Field data-invalid={fieldState.invalid}>
                    <FieldLabel htmlFor="validityMonths">
                      Validity (Months)
                    </FieldLabel>

                    <Input
                      id="validityMonths"
                      type="number"
                      min="1"
                      placeholder="12"
                      value={String(validityMonths ?? "")}
                      disabled={hasExpiryDate}
                      onChange={(event) =>
                        handleValidityChange(event.target.value)
                      }
                    />

                    <FieldDescription>
                      Use this when access is valid for a fixed number of
                      months.
                    </FieldDescription>

                    <FieldError errors={[fieldState.error]} />
                  </Field>
                )}
              />
            </div>

            {(hasExpiryDate || hasValidityMonths) && (
              <p className="text-xs text-muted-foreground">
                {hasExpiryDate
                  ? "Fixed expiry date selected. Validity months are disabled."
                  : "Validity duration selected. Expiry date is disabled."}
              </p>
            )}
          </section>

          {/* Medium */}
          <section className="space-y-4">
            <Controller
              control={form.control}
              name="medium"
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel>Medium</FieldLabel>

                  <Popover open={mediumOpen} onOpenChange={setMediumOpen}>
                    <PopoverTrigger
                      render={
                        <Button
                          type="button"
                          variant="outline"
                          role="combobox"
                          aria-expanded={mediumOpen}
                          className="w-full justify-between font-normal"
                        >
                          {mediumOptions[
                            field.value as keyof typeof mediumOptions
                          ] ?? "Select medium"}

                          <ChevronsUpDown className="ml-2 h-4 w-4 opacity-50" />
                        </Button>
                      }
                    />

                    <PopoverContent
                      className="w-[var(--anchor-width)] p-0"
                      align="start"
                    >
                      <Command>
                        <CommandInput placeholder="Search medium..." />

                        <CommandList>
                          <CommandEmpty>No medium found.</CommandEmpty>

                          <CommandGroup>
                            {Object.entries(mediumOptions).map(
                              ([value, label]) => (
                                <CommandItem
                                  key={value}
                                  value={label}
                                  onSelect={() => {
                                    field.onChange(value);
                                    setMediumOpen(false);
                                  }}
                                >
                                  <Check
                                    className={`mr-2 h-4 w-4 ${
                                      field.value === value
                                        ? "opacity-100"
                                        : "opacity-0"
                                    }`}
                                  />

                                  {label}
                                </CommandItem>
                              ),
                            )}
                          </CommandGroup>
                        </CommandList>
                      </Command>
                    </PopoverContent>
                  </Popover>

                  <FieldError errors={[fieldState.error]} />
                </Field>
              )}
            />
          </section>

          {/* Batch Subjects */}
          <section className="space-y-3">
            <div>
              <h3 className="text-sm font-semibold">Batch Subjects</h3>
              <p className="text-sm text-muted-foreground">
                Select the subjects taught in this batch.
              </p>
            </div>

            <Controller
              control={form.control}
              name="subjects"
              render={({ field, fieldState }) => {
                const assignments = field.value ?? [];
                const selectedIds = assignments.map(
                  (assignment) => assignment.subjectId,
                );
                const availableSubjects = subjectQuery.data ?? [];

                return (
                  <Field data-invalid={fieldState.invalid}>
                    <ScrollArea className="h-52 rounded-md border p-3">
                      {subjectQuery.isPending ? (
                        <p className="p-2 text-sm text-muted-foreground">
                          Loading subjects...
                        </p>
                      ) : availableSubjects.length === 0 ? (
                        <p className="p-2 text-sm text-muted-foreground">
                          No subjects found.
                        </p>
                      ) : (
                        availableSubjects.map((subject) => {
                          const checked = selectedIds.includes(subject.id);
                          const existing = assignments.find(
                            (assignment) =>
                              assignment.subjectId === subject.id,
                          );

                          return (
                            <label
                              key={subject.id}
                              className="flex cursor-pointer items-center gap-3 rounded-md p-2 hover:bg-muted"
                            >
                              <Checkbox
                                checked={checked}
                                onCheckedChange={(value) =>
                                  field.onChange(
                                    value
                                      ? [
                                          ...assignments,
                                          {
                                            subjectId: subject.id,
                                            sortOrder: assignments.length + 1,
                                            teacherIds: [],
                                          },
                                        ]
                                      : assignments.filter(
                                          (assignment) =>
                                            assignment.subjectId !== subject.id,
                                        ),
                                  )
                                }
                              />
                              <span className="text-sm font-medium">
                                {subject.name}
                              </span>
                              {existing && (
                                <span className="ml-auto text-xs text-muted-foreground">
                                  {(existing.teacherIds ?? []).length} teacher(s)
                                </span>
                              )}
                            </label>
                          );
                        })
                      )}
                    </ScrollArea>

                    <FieldDescription>
                      {assignments.length} subject(s) selected
                    </FieldDescription>

                    <FieldError errors={[fieldState.error]} />
                  </Field>
                );
              }}
            />
          </section>

          {/* Assign Teachers */}
          <section className="space-y-3">
            <div>
              <h3 className="text-sm font-semibold">Assign Teachers</h3>

              <p className="text-sm text-muted-foreground">
                Select a subject to see and assign its teachers.
              </p>
            </div>

            {(() => {
              const assignments = form.watch("subjects") ?? [];
              if (assignments.length === 0) {
                return (
                  <p className="rounded-md border border-dashed p-4 text-sm text-muted-foreground">
                    Select subjects above to assign their teachers.
                  </p>
                );
              }

              return (
                <div className="space-y-4">
                  {assignments.map((assignment) => {
                    const subject = subjectQuery.data?.find(
                      (item) => item.id === assignment.subjectId,
                    );
                    const subjectName = subject?.name ?? "Selected subject";
                    const selectedTeacherIds = assignment.teacherIds ?? [];
                    const availableTeachers = teachers.filter((teacher) =>
                      teacherTeachesSubject(
                        teacher,
                        assignment.subjectId,
                        subjectName,
                      ),
                    );
                    const otherAssignedTeachers = selectedTeacherIds.flatMap(
                      (teacherId) => {
                        const teacher = teachers.find(
                          (item) => item.id === teacherId,
                        );

                        return teacher &&
                          !teacherTeachesSubject(
                            teacher,
                            assignment.subjectId,
                            subjectName,
                          )
                          ? [teacher]
                          : [];
                      },
                    );

                    function updateTeacherAssignment(
                      teacherId: string,
                      checked: boolean,
                    ) {
                      const nextTeacherIds = checked
                        ? [...selectedTeacherIds, teacherId]
                        : selectedTeacherIds.filter((id) => id !== teacherId);

                      form.setValue(
                        "subjects",
                        (form.getValues("subjects") ?? []).map((item) =>
                          item.subjectId === assignment.subjectId
                            ? { ...item, teacherIds: nextTeacherIds }
                            : item,
                        ),
                        { shouldDirty: true, shouldValidate: true },
                      );
                    }

                    return (
                      <div
                        key={assignment.subjectId}
                        className="space-y-2 rounded-lg border p-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h4 className="text-sm font-medium">{subjectName}</h4>
                          <span className="text-xs text-muted-foreground">
                            {availableTeachers.length} teacher(s) available
                          </span>
                        </div>

                        <Field>
                          <ScrollArea className="max-h-52 rounded-md border p-2">
                            {teacherQuery.isPending ? (
                              <p className="p-2 text-sm text-muted-foreground">
                                Loading teachers...
                              </p>
                            ) : availableTeachers.length === 0 ? (
                              <p className="p-2 text-sm text-muted-foreground">
                                No teachers are assigned to this subject yet.
                              </p>
                            ) : (
                              availableTeachers.map((teacher) => (
                                <label
                                  key={teacher.id}
                                  className="flex cursor-pointer items-start gap-3 rounded-md p-2 hover:bg-muted"
                                >
                                  <Checkbox
                                    checked={selectedTeacherIds.includes(
                                      teacher.id,
                                    )}
                                    onCheckedChange={(value) =>
                                      updateTeacherAssignment(
                                        teacher.id,
                                        Boolean(value),
                                      )
                                    }
                                  />
                                  <div className="min-w-0">
                                    <p className="text-sm font-medium">
                                      {teacher.name}
                                    </p>
                                    <p className="text-xs text-muted-foreground">
                                      {teacher.email}
                                    </p>
                                  </div>
                                </label>
                              ))
                            )}
                          </ScrollArea>
                          <FieldDescription>
                            {selectedTeacherIds.length} teacher(s) assigned to{" "}
                            {subjectName}
                          </FieldDescription>
                        </Field>

                        {otherAssignedTeachers.length > 0 && (
                          <div className="rounded-md border border-amber-500/40 bg-amber-500/5 p-2">
                            <p className="mb-1 text-xs text-muted-foreground">
                              These existing assignments are not listed for
                              this subject on the teacher profile:
                            </p>
                            {otherAssignedTeachers.map((teacher) => (
                              <label
                                key={teacher.id}
                                className="flex cursor-pointer items-center gap-3 rounded-md p-2 hover:bg-muted"
                              >
                                <Checkbox
                                  checked
                                  onCheckedChange={(value) =>
                                    updateTeacherAssignment(
                                      teacher.id,
                                      Boolean(value),
                                    )
                                  }
                                />
                                <span className="text-sm">{teacher.name}</span>
                              </label>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              );
            })()}
          </section>

          {/* Publishing */}
          <section className="space-y-4">
            <h3 className="text-sm font-semibold">Publishing</h3>

            <Controller
              control={form.control}
              name="isPublished"
              render={({ field }) => (
                <Field className="flex flex-row items-center justify-between rounded-lg border p-3">
                  <div className="space-y-1">
                    <FieldLabel>Publish Batch</FieldLabel>

                    <FieldDescription>
                      Published batches can be visible to students.
                    </FieldDescription>
                  </div>

                  <Switch
                    checked={field.value}
                    onCheckedChange={field.onChange}
                  />
                </Field>
              )}
            />
          </section>

          {/* Actions */}
          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => handleOpenChange(false)}
              disabled={isBusy}
            >
              Cancel
            </Button>

            <Button type="submit" disabled={isBusy}>
              {isBusy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}

              {isUploading
                ? "Uploading media..."
                : isEditing
                  ? "Update Batch"
                  : "Create Batch"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
