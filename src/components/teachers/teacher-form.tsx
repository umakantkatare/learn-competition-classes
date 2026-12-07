"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import {
  Controller,
  useForm,
  useWatch,
  type UseFormSetError,
} from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { toast } from "sonner";
import { upload } from "@imagekit/next";
import {
  Loader2,
  Plus,
  Pencil,
  UserRound,
  Mail,
  Phone,
  BriefcaseBusiness,
  GraduationCap,
  X,
  BookOpen,
  Trash2,
  FileText,
  Check,
  ChevronsUpDown,
} from "lucide-react";

// Hooks & Errors
import {
  useCreateTeacher,
  useUpdateTeacher,
} from "@/hooks/academic/use-teachers";
import { subjectKeys, useGetAllSubjects } from "@/hooks/academic/use-subject";
import { ActionError } from "@/helper/errors/action-error";

// Validation
import { createTeacherSchema } from "@/validations/academic/teacher-validations";

// UI
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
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
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { ALLOWED_IMAGE_TYPES, MAX_IMAGE_SIZE } from "@/constants/image-size";

// --------------------------------------------------
// Types
// --------------------------------------------------

type TeacherFormValues = z.input<typeof createTeacherSchema>;
type TeacherFormField = keyof TeacherFormValues;

const TEACHER_FORM_FIELDS = new Set<string>([
  "name",
  "email",
  "phoneNumber",
  "image",
  "avatarFileId",
  "bio",
  "subjectIds",
  "newSubjects",
  "experienceYears",
  "qualification",
]);

interface TeacherFormProps {
  initialData?: TeacherFormValues & {
    id: string;
  };
  onSuccessCallback?: () => void;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  hideTrigger?: boolean;
}

interface ImageKitAuthParams {
  token: string;
  expire: number;
  signature: string;
  publicKey: string;
}

const EMPTY_SUBJECTS: NonNullable<
  ReturnType<typeof useGetAllSubjects>["data"]
> = [];

// --------------------------------------------------
// Helpers
// --------------------------------------------------

const getDefaultValues = (
  initialData?: TeacherFormProps["initialData"],
): TeacherFormValues => ({
  name: initialData?.name ?? "",
  email: initialData?.email ?? "",
  phoneNumber: initialData?.phoneNumber ?? "",
  image: initialData?.image ?? null,
  avatarFileId: initialData?.avatarFileId ?? null,
  bio: initialData?.bio ?? "",
  subjectIds: initialData?.subjectIds ?? [],
  newSubjects: initialData?.newSubjects ?? [],
  experienceYears: initialData?.experienceYears ?? 1,
  qualification: initialData?.qualification ?? "",
});

function applyServerFieldErrors(
  error: unknown,
  setError: UseFormSetError<TeacherFormValues>,
) {
  if (!(error instanceof ActionError)) return;

  if (error.errors) {
    for (const [field, messages] of Object.entries(error.errors)) {
      if (TEACHER_FORM_FIELDS.has(field) && messages?.[0]) {
        setError(field as TeacherFormField, {
          type: "server",
          message: messages[0],
        });
      }
    }
    return;
  }

  if (error.field && TEACHER_FORM_FIELDS.has(error.field)) {
    setError(error.field as TeacherFormField, {
      type: "server",
      message: error.message,
    });
  }
}

async function authenticator(): Promise<ImageKitAuthParams> {
  const response = await fetch("/api/upload-auth", {
    method: "GET",
    credentials: "include",
    cache: "no-store",
  });

  if (!response.ok) {
    throw new Error("Unable to authenticate ImageKit upload.");
  }

  return response.json();
}

// --------------------------------------------------
// Component
// --------------------------------------------------

export default function TeacherForm({
  initialData,
  onSuccessCallback,
  open: controlledOpen,
  onOpenChange,
  hideTrigger = false,
}: TeacherFormProps) {
  const queryClient = useQueryClient();

  const [internalOpen, setInternalOpen] = useState(false);

  const isControlled = controlledOpen !== undefined;
  const open = isControlled ? controlledOpen : internalOpen;

  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [subjectInput, setSubjectInput] = useState("");
  const [subjectsOpen, setSubjectsOpen] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  const isEditing = Boolean(initialData);

  // Queries & Mutations
  const {
    data: availableSubjects = EMPTY_SUBJECTS,
    isLoading: isLoadingSubjects,
    isError: isSubjectsError,
  } = useGetAllSubjects(open);
  const createTeacherMutation = useCreateTeacher();
  const updateTeacherMutation = useUpdateTeacher();

  const isPending =
    createTeacherMutation.isPending || updateTeacherMutation.isPending;

  // React Hook Form
  const form = useForm<TeacherFormValues>({
    resolver: zodResolver(createTeacherSchema),
    defaultValues: getDefaultValues(initialData),
  });

  const imageUrl = useWatch({ control: form.control, name: "image" });
  const selectedSubjectIds =
    useWatch({ control: form.control, name: "subjectIds" }) ?? [];
  const newSubjects =
    useWatch({ control: form.control, name: "newSubjects" }) ?? [];
  const totalSelectedSubjects = selectedSubjectIds.length + newSubjects.length;

  const { subjectsById, subjectsByName } = useMemo(() => {
    const byId = new Map<string, (typeof availableSubjects)[number]>();
    const byName = new Map<string, (typeof availableSubjects)[number]>();

    for (const subject of availableSubjects) {
      byId.set(subject.id, subject);
      byName.set(subject.name.trim().toLowerCase(), subject);
    }

    return { subjectsById: byId, subjectsByName: byName };
  }, [availableSubjects]);

  // Cleanup Object URL
  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  // Cleanup Active Upload on Unmount
  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  // Image Upload
  async function handleImageUpload(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";

    if (!file || isUploading || isPending) return;

    if (!ALLOWED_IMAGE_TYPES.some((type) => type === file.type)) {
      toast.error("Only JPEG, PNG and WebP images are allowed.");
      return;
    }

    if (file.size > MAX_IMAGE_SIZE) {
      toast.error("Image size cannot exceed 5MB.");
      return;
    }

    const localPreview = URL.createObjectURL(file);
    setPreviewUrl(localPreview);

    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      setIsUploading(true);
      setUploadProgress(0);

      const authParams = await authenticator();

      const uploadResponse = await upload({
        ...authParams,
        file,
        fileName: file.name,
        useUniqueFileName: true,
        folder: "/teachers",
        onProgress: (progressEvent) => {
          const progress =
            progressEvent.total > 0
              ? Math.round((progressEvent.loaded / progressEvent.total) * 100)
              : 0;

          setUploadProgress(progress);
        },
        abortSignal: controller.signal,
      });

      form.setValue("image", uploadResponse.url ?? null, {
        shouldValidate: true,
        shouldDirty: true,
      });

      form.setValue("avatarFileId", uploadResponse.fileId ?? null, {
        shouldValidate: true,
        shouldDirty: true,
      });

      setPreviewUrl(null);
      toast.success("Profile image uploaded successfully.");
    } catch (error) {
      setPreviewUrl(null);

      if (controller.signal.aborted) {
        toast.info("Image upload cancelled.");
        return;
      }

      toast.error(
        error instanceof Error
          ? error.message
          : "Unable to upload profile image.",
      );
    } finally {
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
        setIsUploading(false);
        setUploadProgress(0);
      }
    }
  }

  function handleCancelUpload() {
    abortControllerRef.current?.abort();
  }

  function handleRemoveImage() {
    if (isUploading || isPending) return;

    setPreviewUrl(null);

    form.setValue("image", null, {
      shouldValidate: true,
      shouldDirty: true,
    });

    form.setValue("avatarFileId", null, {
      shouldValidate: true,
      shouldDirty: true,
    });

    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }

    toast.success("Profile image removed.");
  }

  // Subjects Management (Existing + New)
  function handleToggleExistingSubject(subjectId: string) {
    if (isPending) return;

    const isSelected = selectedSubjectIds.includes(subjectId);

    if (isSelected) {
      form.setValue(
        "subjectIds",
        selectedSubjectIds.filter((id) => id !== subjectId),
        { shouldValidate: true, shouldDirty: true },
      );
      return;
    }

    if (totalSelectedSubjects >= 10) {
      toast.error("You can select a maximum of 10 subjects.");
      return;
    }

    form.setValue("subjectIds", [...selectedSubjectIds, subjectId], {
      shouldValidate: true,
      shouldDirty: true,
    });
  }

  function handleAddNewSubject() {
    const subjectName = subjectInput.trim();
    if (!subjectName) return;

    if (totalSelectedSubjects >= 10) {
      toast.error("You can select a maximum of 10 subjects.");
      return;
    }

    if (subjectName.length < 2 || subjectName.length > 50) {
      toast.error("Subject must contain 2 to 50 characters.");
      return;
    }

    const existingSubject = subjectsByName.get(subjectName.toLowerCase());

    if (existingSubject) {
      if (selectedSubjectIds.includes(existingSubject.id)) {
        toast.error("This subject is already selected.");
        return;
      }

      form.setValue("subjectIds", [...selectedSubjectIds, existingSubject.id], {
        shouldValidate: true,
        shouldDirty: true,
      });
      setSubjectInput("");
      return;
    }

    const alreadyAddedNew = newSubjects.some(
      (item) => item.toLowerCase() === subjectName.toLowerCase(),
    );

    if (alreadyAddedNew) {
      toast.error("This subject has already been added.");
      return;
    }

    form.setValue("newSubjects", [...newSubjects, subjectName], {
      shouldValidate: true,
      shouldDirty: true,
    });

    setSubjectInput("");
  }

  function handleRemoveNewSubject(subjectToRemove: string) {
    form.setValue(
      "newSubjects",
      newSubjects.filter((subject) => subject !== subjectToRemove),
      { shouldValidate: true, shouldDirty: true },
    );
  }

  function handleSubjectKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter") {
      event.preventDefault();
      handleAddNewSubject();
    }
  }

  // Dialog Open/Close
  function handleOpenChange(nextOpen: boolean, force = false) {
    if (!force && (isPending || isUploading)) return;

    if (!isControlled) {
      setInternalOpen(nextOpen);
    }

    onOpenChange?.(nextOpen);

    if (!nextOpen) {
      form.reset(getDefaultValues(initialData));
      setPreviewUrl(null);
      setSubjectInput("");
      setSubjectsOpen(false);

      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  }

  // Submit Form
  async function onSubmit(values: TeacherFormValues) {
    if (isUploading) {
      toast.error("Please wait until image upload completes.");
      return;
    }

    let subjectIds = [...(values.subjectIds ?? [])];
    let updatedNewSubjects = [...(values.newSubjects ?? [])];
    const pendingSubjectName = subjectInput.trim();

    if (pendingSubjectName) {
      if (pendingSubjectName.length < 2 || pendingSubjectName.length > 50) {
        toast.error("Subject must contain 2 to 50 characters.");
        return;
      }

      const existingSubject = subjectsByName.get(
        pendingSubjectName.toLowerCase(),
      );

      if (existingSubject) {
        if (!subjectIds.includes(existingSubject.id)) {
          subjectIds = [...subjectIds, existingSubject.id];
        }
      } else if (
        !updatedNewSubjects.some(
          (subject) =>
            subject.toLowerCase() === pendingSubjectName.toLowerCase(),
        )
      ) {
        updatedNewSubjects = [...updatedNewSubjects, pendingSubjectName];
      }
    }

    if (subjectIds.length + updatedNewSubjects.length > 10) {
      toast.error("You can select a maximum of 10 subjects.");
      return;
    }

    const submitValues = {
      ...values,
      subjectIds,
      newSubjects: updatedNewSubjects,
    };

    try {
      if (isEditing && initialData) {
        await updateTeacherMutation.mutateAsync({
          id: initialData.id,
          payload: submitValues,
        });

        toast.success("Teacher updated successfully.");
      } else {
        await createTeacherMutation.mutateAsync(submitValues);

        toast.success("Teacher created successfully.");
      }

      // Refresh subjects list if new subjects were created alongside the teacher
      if (submitValues.newSubjects.length > 0) {
        await queryClient.invalidateQueries({ queryKey: subjectKeys.all });
      }

      handleOpenChange(false, true);
      onSuccessCallback?.();
    } catch (error) {
      applyServerFieldErrors(error, form.setError);
      toast.error(
        error instanceof Error
          ? error.message
          : "Unable to save teacher. Please try again.",
      );
    }
  }

  const subjectsError =
    form.formState.errors.subjectIds || form.formState.errors.newSubjects;

  return (
    <Dialog open={open} onOpenChange={(nextOpen) => handleOpenChange(nextOpen)}>
      {!hideTrigger && (
        <div className="mb-5 flex justify-end">
          <DialogTrigger
            render={
              <Button>
                {isEditing ? (
                  <>
                    <Pencil className="mr-2 size-4" />
                    Edit Teacher
                  </>
                ) : (
                  <>
                    <Plus className="mr-2 size-4" />
                    Create Teacher
                  </>
                )}
              </Button>
            }
          />
        </div>
      )}

      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-[550px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <span className="flex size-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
              {isEditing ? (
                <Pencil className="size-4" />
              ) : (
                <GraduationCap className="size-4" />
              )}
            </span>

            {isEditing ? "Edit Teacher" : "Create Teacher"}
          </DialogTitle>

          <DialogDescription>
            {isEditing
              ? "Update the teacher profile and professional details."
              : "Enter the details below to add a new teacher."}
          </DialogDescription>
        </DialogHeader>

        <form
          onSubmit={(event) => {
            event.preventDefault();
            void form.handleSubmit(onSubmit)(event);
          }}
          className="space-y-6 border-t pt-6"
          noValidate
        >
          {/* Personal Information */}
          <section className="space-y-4">
            {/* Profile Image */}
            <section className="flex flex-col items-center gap-3">
              <div className="group relative">
                <div className="flex size-24 items-center justify-center overflow-hidden rounded-full border-2 border-dashed border-muted-foreground/30 bg-muted">
                  {previewUrl || imageUrl ? (
                    <Image
                      src={previewUrl || imageUrl!}
                      alt="Teacher profile"
                      width={96}
                      height={96}
                      unoptimized={Boolean(previewUrl)}
                      className="size-full rounded-full object-cover"
                    />
                  ) : (
                    <UserRound className="size-10 text-muted-foreground" />
                  )}
                </div>

                <button
                  type="button"
                  disabled={isPending || isUploading}
                  onClick={() => fileInputRef.current?.click()}
                  className="absolute bottom-0 right-0 flex size-8 items-center justify-center rounded-full border-2 border-background bg-primary text-primary-foreground shadow-sm hover:bg-primary/90 disabled:opacity-50"
                  aria-label={
                    imageUrl ? "Change profile image" : "Upload profile image"
                  }
                >
                  {isUploading ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : imageUrl ? (
                    <Pencil className="size-3.5" />
                  ) : (
                    <Plus className="size-4" />
                  )}
                </button>
              </div>

              <div className="space-y-1 text-center">
                <p className="text-sm font-semibold">Profile Photo</p>
                <p className="text-xs text-muted-foreground">
                  JPG, PNG or WebP. Maximum 5MB.
                </p>
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                disabled={isPending || isUploading}
                onChange={handleImageUpload}
              />

              {isUploading && (
                <div className="w-full max-w-xs space-y-2">
                  <div className="flex justify-between text-xs text-muted-foreground">
                    <span>Uploading image...</span>
                    <span>{uploadProgress}%</span>
                  </div>

                  <div
                    className="h-2 overflow-hidden rounded-full bg-muted"
                    role="progressbar"
                    aria-valuenow={uploadProgress}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-label="Image upload progress"
                  >
                    <div
                      className="h-full rounded-full bg-primary transition-all duration-300"
                      style={{ width: `${uploadProgress}%` }}
                    />
                  </div>

                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="w-full"
                    onClick={handleCancelUpload}
                  >
                    <X className="mr-2 size-3" />
                    Cancel Upload
                  </Button>
                </div>
              )}

              {(imageUrl || previewUrl) && !isUploading && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="text-xs text-destructive hover:text-destructive"
                  disabled={isPending}
                  onClick={handleRemoveImage}
                >
                  <Trash2 className="mr-1 size-3" />
                  Remove Photo
                </Button>
              )}
            </section>

            {/* Full Name */}
            <Controller
              control={form.control}
              name="name"
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="name">
                    Full Name <span className="text-destructive">*</span>
                  </FieldLabel>

                  <Input
                    {...field}
                    id="name"
                    placeholder="Enter teacher name"
                    disabled={isPending}
                    aria-invalid={fieldState.invalid}
                  />

                  {fieldState.error && (
                    <FieldError errors={[fieldState.error]} />
                  )}
                </Field>
              )}
            />

            {/* Email */}
            <Controller
              control={form.control}
              name="email"
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="email">
                    Email Address <span className="text-destructive">*</span>
                  </FieldLabel>

                  <div className="relative">
                    <Mail className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />

                    <Input
                      {...field}
                      id="email"
                      type="email"
                      placeholder="teacher@example.com"
                      className="pl-9"
                      disabled={isPending}
                      aria-invalid={fieldState.invalid}
                    />
                  </div>

                  {fieldState.error && (
                    <FieldError errors={[fieldState.error]} />
                  )}
                </Field>
              )}
            />

            {/* Phone Number */}
            <Controller
              control={form.control}
              name="phoneNumber"
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="phoneNumber">
                    Phone Number <span className="text-destructive">*</span>
                  </FieldLabel>

                  <div className="relative">
                    <Phone className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />

                    <Input
                      {...field}
                      id="phoneNumber"
                      type="tel"
                      placeholder="Enter 10-digit mobile number"
                      className="pl-9"
                      disabled={isPending}
                      aria-invalid={fieldState.invalid}
                    />
                  </div>

                  {fieldState.error && (
                    <FieldError errors={[fieldState.error]} />
                  )}
                </Field>
              )}
            />
          </section>

          {/* Professional Information */}
          <section className="space-y-4">
            <div className="flex items-center gap-2 border-b pb-2">
              <GraduationCap className="size-4 text-muted-foreground" />
              <h3 className="text-sm font-semibold">
                Professional Information
              </h3>
            </div>

            {/* Experience */}
            <Controller
              control={form.control}
              name="experienceYears"
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="experienceYears">
                    Experience (Years){" "}
                    <span className="text-destructive">*</span>
                  </FieldLabel>

                  <div className="relative">
                    <BriefcaseBusiness className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />

                    <Input
                      id="experienceYears"
                      type="number"
                      min={0}
                      max={60}
                      step={1}
                      placeholder="e.g. 5"
                      className="pl-9"
                      disabled={isPending}
                      value={
                        field.value === undefined || field.value === null
                          ? ""
                          : String(field.value)
                      }
                      onChange={(event) => {
                        const raw = event.target.value;
                        field.onChange(raw === "" ? "" : Number(raw));
                      }}
                      aria-invalid={fieldState.invalid}
                    />
                  </div>

                  {fieldState.error && (
                    <FieldError errors={[fieldState.error]} />
                  )}
                </Field>
              )}
            />

            {/* Qualification */}
            <Controller
              control={form.control}
              name="qualification"
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="qualification">Qualification</FieldLabel>

                  <div className="relative">
                    <GraduationCap className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />

                    <Input
                      {...field}
                      value={field.value ?? ""}
                      id="qualification"
                      placeholder="e.g. M.Sc. Mathematics, B.Ed."
                      className="pl-9"
                      disabled={isPending}
                      aria-invalid={fieldState.invalid}
                    />
                  </div>

                  {fieldState.error && (
                    <FieldError errors={[fieldState.error]} />
                  )}
                </Field>
              )}
            />

            {/* Subjects (Searchable Existing + Custom) */}
            <Field data-invalid={Boolean(subjectsError)}>
              <FieldLabel htmlFor="subject-selector">
                Subjects <span className="text-destructive">*</span>
              </FieldLabel>

              <Popover open={subjectsOpen} onOpenChange={setSubjectsOpen}>
                <PopoverTrigger
                  render={
                    <Button
                      id="subject-selector"
                      type="button"
                      variant="outline"
                      role="combobox"
                      aria-expanded={subjectsOpen}
                      aria-invalid={Boolean(subjectsError)}
                      disabled={
                        isPending ||
                        isLoadingSubjects ||
                        isSubjectsError ||
                        availableSubjects.length === 0
                      }
                      className="w-full justify-between font-normal"
                    >
                      <span className="truncate">
                        {isLoadingSubjects
                          ? "Loading subjects..."
                          : isSubjectsError
                            ? "Unable to load subjects"
                            : totalSelectedSubjects > 0
                              ? `${totalSelectedSubjects} subject(s) selected`
                              : "Select subjects"}
                      </span>

                      <ChevronsUpDown className="ml-2 size-4 shrink-0 opacity-50" />
                    </Button>
                  }
                />

                <PopoverContent
                  className="w-[var(--anchor-width)] p-0"
                  align="start"
                >
                  <Command>
                    <CommandInput placeholder="Search subjects..." />

                    <CommandList>
                      <CommandEmpty>No subject found.</CommandEmpty>

                      <CommandGroup heading="Available Subjects">
                        {availableSubjects.map((subject) => {
                          const isSelected = selectedSubjectIds.includes(
                            subject.id,
                          );

                          return (
                            <CommandItem
                              key={subject.id}
                              value={subject.name}
                              disabled={
                                isPending ||
                                (!isSelected && totalSelectedSubjects >= 10)
                              }
                              onSelect={() => {
                                handleToggleExistingSubject(subject.id);
                              }}
                            >
                              <Check
                                className={`mr-2 size-4 ${
                                  isSelected ? "opacity-100" : "opacity-0"
                                }`}
                              />

                              {subject.name}
                            </CommandItem>
                          );
                        })}
                      </CommandGroup>
                    </CommandList>
                  </Command>

                  <div className="flex justify-end border-t p-2">
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => setSubjectsOpen(false)}
                      disabled={isPending}
                    >
                      Done
                    </Button>
                  </div>
                </PopoverContent>
              </Popover>

              {/* Selected existing subjects */}
              {selectedSubjectIds.length > 0 && (
                <div className="flex flex-wrap gap-2 pt-2">
                  {selectedSubjectIds.map((subjectId) => {
                    const subject = subjectsById.get(subjectId);

                    return (
                      <span
                        key={subjectId}
                        className="inline-flex items-center gap-1.5 rounded-md border bg-primary/5 px-2.5 py-1 text-xs font-medium"
                      >
                        {subject?.name ?? "Selected subject"}

                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() => handleToggleExistingSubject(subjectId)}
                          className="text-muted-foreground hover:text-destructive disabled:opacity-50"
                          aria-label={`Remove ${subject?.name ?? "subject"}`}
                        >
                          <X className="size-3" />
                        </button>
                      </span>
                    );
                  })}
                </div>
              )}

              {/* Add custom subject */}
              <div className="flex gap-2 pt-2">
                <div className="relative flex-1">
                  <BookOpen className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />

                  <Input
                    id="newSubject"
                    placeholder="Add custom subject (e.g. Mathematics)"
                    className="pl-9"
                    value={subjectInput}
                    disabled={isPending}
                    onChange={(event) => setSubjectInput(event.target.value)}
                    onKeyDown={handleSubjectKeyDown}
                  />
                </div>

                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  onClick={handleAddNewSubject}
                  disabled={
                    isPending ||
                    !subjectInput.trim() ||
                    totalSelectedSubjects >= 10
                  }
                  aria-label="Add custom subject"
                >
                  <Plus className="size-4" />
                </Button>
              </div>

              {/* Selected custom subjects */}
              {newSubjects.length > 0 && (
                <div className="flex flex-wrap gap-2 pt-2">
                  {newSubjects.map((subject) => (
                    <span
                      key={subject}
                      className="inline-flex items-center gap-1.5 rounded-md border border-dashed border-primary/50 bg-primary/5 px-2.5 py-1 text-xs font-medium"
                    >
                      {subject}

                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() => handleRemoveNewSubject(subject)}
                        className="text-muted-foreground hover:text-destructive disabled:opacity-50"
                        aria-label={`Remove ${subject}`}
                      >
                        <X className="size-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}

              <p className="text-xs text-muted-foreground">
                Select existing subjects or add new ones ({totalSelectedSubjects}
                /10).
              </p>

              {subjectsError && <FieldError errors={[subjectsError]} />}
            </Field>
          </section>

          {/* Additional Information */}
          <section className="space-y-4">
            <div className="flex items-center gap-2 border-b pb-2">
              <FileText className="size-4 text-muted-foreground" />
              <h3 className="text-sm font-semibold">Additional Information</h3>
            </div>

            {/* Bio */}
            <Controller
              control={form.control}
              name="bio"
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="bio">Teacher Bio</FieldLabel>

                  <Textarea
                    {...field}
                    value={field.value ?? ""}
                    id="bio"
                    placeholder="Write a short introduction about the teacher..."
                    rows={4}
                    maxLength={2000}
                    disabled={isPending}
                    aria-invalid={fieldState.invalid}
                    className="resize-none"
                  />

                  <div className="flex justify-between">
                    {fieldState.error ? (
                      <FieldError errors={[fieldState.error]} />
                    ) : (
                      <span />
                    )}

                    <span className="text-xs text-muted-foreground">
                      {(field.value ?? "").length}/2000
                    </span>
                  </div>
                </Field>
              )}
            />
          </section>

          {/* Form Actions */}
          <DialogFooter className="gap-2 border-t pt-4 sm:gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={isPending || isUploading}
              onClick={() => handleOpenChange(false)}
            >
              Cancel
            </Button>

            <Button type="submit" disabled={isPending || isUploading}>
              {isPending ? (
                <>
                  <Loader2 className="mr-2 size-4 animate-spin" />
                  Saving...
                </>
              ) : isEditing ? (
                "Save Changes"
              ) : (
                "Create Teacher"
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}