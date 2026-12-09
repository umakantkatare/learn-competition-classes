"use client";

import { useEffect, useState } from "react";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Loader2, Pencil } from "lucide-react";
import { useUpdateLiveClass } from "@/hooks/live-class/use-update-live-class";
import { updateLiveSessionSchema } from "@/validations/live-class/live-class-validation";
import type { LiveClassesData } from "@/hooks/live-class/use-live-classes";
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

const updateFormSchema = z.object({
  scheduledAt: z.string().trim().optional(),
  durationMinutes: z.coerce.number().int().positive().max(1440).optional(),
}).refine((value) => Boolean(value.scheduledAt) || Boolean(value.durationMinutes), {
  message: "At least one field is required.",
});

type UpdateFormValues = z.input<typeof updateFormSchema>;

function toDatetimeLocal(value: Date) {
  const date = new Date(value);
  const offset = date.getTimezoneOffset();
  return new Date(date.getTime() - offset * 60_000).toISOString().slice(0, 16);
}

export function UpdateLiveClassForm({ liveClass }: { liveClass: LiveClassesData[number] }) {
  const [open, setOpen] = useState(false);
  const mutation = useUpdateLiveClass();
  const form = useForm<UpdateFormValues>({
    resolver: zodResolver(updateFormSchema),
    defaultValues: {
      scheduledAt: toDatetimeLocal(liveClass.scheduledAt),
      durationMinutes: liveClass.durationMinutes,
    },
  });

  useEffect(() => {
    if (open) {
      form.reset({
        scheduledAt: toDatetimeLocal(liveClass.scheduledAt),
        durationMinutes: liveClass.durationMinutes,
      });
    }
  }, [open, liveClass, form]);

  async function onSubmit(values: UpdateFormValues) {
    const payload = updateLiveSessionSchema.parse({
      ...(values.scheduledAt ? { scheduledAt: new Date(values.scheduledAt) } : {}),
      ...(values.durationMinutes ? { durationMinutes: values.durationMinutes } : {}),
    });
    await mutation.mutateAsync({ id: liveClass.id, payload });
    setOpen(false);
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button type="button" variant="outline" size="sm" className="w-full" />}>
        <Pencil className="size-4" /> Update
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Update Live Class</DialogTitle>
          <DialogDescription>Only the schedule and duration can be changed.</DialogDescription>
        </DialogHeader>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <Controller control={form.control} name="scheduledAt" render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid}>
              <FieldLabel htmlFor="scheduledAt">Schedule</FieldLabel>
              <Input id="scheduledAt" type="datetime-local" {...field} disabled={mutation.isPending} />
              <FieldError errors={[fieldState.error]} />
            </Field>
          )} />
          <Controller control={form.control} name="durationMinutes" render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid}>
              <FieldLabel htmlFor="durationMinutes">Duration (minutes)</FieldLabel>
              <Input
                id="durationMinutes"
                type="number"
                min={1}
                max={1440}
                name={field.name}
                ref={field.ref}
                value={typeof field.value === "number" ? field.value : ""}
                onBlur={field.onBlur}
                onChange={(event) => field.onChange(event.target.value === "" ? undefined : Number(event.target.value))}
                disabled={mutation.isPending}
              />
              <FieldError errors={[fieldState.error]} />
            </Field>
          )} />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={mutation.isPending}>Cancel</Button>
            <Button type="submit" disabled={mutation.isPending}>
              {mutation.isPending && <Loader2 className="size-4 animate-spin" />} Save changes
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
