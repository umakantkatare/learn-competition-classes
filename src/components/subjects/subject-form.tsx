"use client";

import { useEffect, useState } from "react";
import { Controller, useForm, type UseFormSetError } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { BookOpen, Loader2, Pencil, Plus } from "lucide-react";

// Hooks & Errors
import {
  useCreateSubject,
  useUpdateSubject,
} from "@/hooks/academic/use-subject";
import { ActionError } from "@/helper/errors/action-error";

// Validation
import {
  createSubjectSchema,
  updateSubjectSchema,
  type CreateSubjectInput,
} from "@/validations/academic/subject-validation";

// UI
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

// --------------------------------------------------
// Types
// --------------------------------------------------

type SubjectFormValues = CreateSubjectInput;
type SubjectFormField = keyof SubjectFormValues;

const SUBJECT_FORM_FIELDS = new Set<string>(["name"]);

interface SubjectFormProps {
  initialData?: SubjectFormValues & {
    id: string;
  };
  onSuccessCallback?: () => void;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  hideTrigger?: boolean;
}

// --------------------------------------------------
// Helpers
// --------------------------------------------------

const getDefaultValues = (
  initialData?: SubjectFormProps["initialData"],
): SubjectFormValues => ({
  name: initialData?.name ?? "",
});

function applyServerFieldErrors(
  error: unknown,
  setError: UseFormSetError<SubjectFormValues>,
) {
  if (!(error instanceof ActionError)) return;

  if (error.errors) {
    for (const [field, messages] of Object.entries(error.errors)) {
      if (SUBJECT_FORM_FIELDS.has(field) && messages?.[0]) {
        setError(field as SubjectFormField, {
          type: "server",
          message: messages[0],
        });
      }
    }
    return;
  }

  if (error.field && SUBJECT_FORM_FIELDS.has(error.field)) {
    setError(error.field as SubjectFormField, {
      type: "server",
      message: error.message,
    });
  }
}

// --------------------------------------------------
// Component
// --------------------------------------------------

export default function SubjectForm({
  initialData,
  onSuccessCallback,
  open: controlledOpen,
  onOpenChange,
  hideTrigger = false,
}: SubjectFormProps) {
  const [internalOpen, setInternalOpen] = useState(false);

  const isControlled = controlledOpen !== undefined;
  const open = isControlled ? controlledOpen : internalOpen;
  const isEditing = Boolean(initialData);

  // Mutations
  const createSubjectMutation = useCreateSubject();
  const updateSubjectMutation = useUpdateSubject();

  const isPending =
    createSubjectMutation.isPending || updateSubjectMutation.isPending;

  // React Hook Form
  const form = useForm<SubjectFormValues>({
    resolver: zodResolver(
      isEditing ? updateSubjectSchema : createSubjectSchema,
    ),
    defaultValues: getDefaultValues(initialData),
  });

  // Reset form when dialog opens
  useEffect(() => {
    if (!open) return;

    form.reset(getDefaultValues(initialData));
  }, [initialData, open, form]);

  // Dialog Open/Close
  function handleOpenChange(nextOpen: boolean, force = false) {
    if (!force && isPending) return;

    if (!isControlled) {
      setInternalOpen(nextOpen);
    }

    onOpenChange?.(nextOpen);

    if (!nextOpen) {
      form.reset(getDefaultValues(initialData));
    }
  }

  // Submit Form
  async function onSubmit(values: SubjectFormValues) {
    try {
      if (isEditing && initialData) {
        await updateSubjectMutation.mutateAsync({
          id: initialData.id,
          formData: values,
        });
      } else {
        await createSubjectMutation.mutateAsync(values);
      }

      handleOpenChange(false, true);
      onSuccessCallback?.();
    } catch (error) {
      // Mutation hooks already display toast.error; map field-level errors onto inputs.
      applyServerFieldErrors(error, form.setError);
    }
  }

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
                    Edit Subject
                  </>
                ) : (
                  <>
                    <Plus className="mr-2 size-4" />
                    Create Subject
                  </>
                )}
              </Button>
            }
          />
        </div>
      )}

      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-[480px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <span className="flex size-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
              {isEditing ? (
                <Pencil className="size-4" />
              ) : (
                <BookOpen className="size-4" />
              )}
            </span>

            {isEditing ? "Edit Subject" : "Create Subject"}
          </DialogTitle>

          <DialogDescription>
            {isEditing
              ? "Update the subject details below."
              : "Add a new subject to assign across teachers and batches."}
          </DialogDescription>
        </DialogHeader>

        <form
          onSubmit={form.handleSubmit(onSubmit)}
          className="space-y-5 border-t pt-6"
          noValidate
        >
          {/* Subject Name */}
          <Controller
            control={form.control}
            name="name"
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor="subject-name">
                  Subject Name <span className="text-destructive">*</span>
                </FieldLabel>

                <div className="relative">
                  <BookOpen className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />

                  <Input
                    {...field}
                    id="subject-name"
                    placeholder="e.g. Mathematics"
                    className="pl-9"
                    disabled={isPending}
                    aria-invalid={fieldState.invalid}
                  />
                </div>

                {fieldState.error && <FieldError errors={[fieldState.error]} />}
              </Field>
            )}
          />

          {/* Form Actions */}
          <DialogFooter className="gap-2 border-t pt-4 sm:gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={isPending}
              onClick={() => handleOpenChange(false)}
            >
              Cancel
            </Button>

            <Button type="submit" disabled={isPending}>
              {isPending ? (
                <>
                  <Loader2 className="mr-2 size-4 animate-spin" />
                  Saving...
                </>
              ) : isEditing ? (
                "Save Changes"
              ) : (
                "Create Subject"
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}