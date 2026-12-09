"use client";

import { useState } from "react";
import { Loader2, Trash2 } from "lucide-react";
import { useCancelLiveClass } from "@/hooks/live-class/use-cancel-live-class";
import type { LiveClassesData } from "@/hooks/live-class/use-live-classes";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogMedia, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";

export function CancelLiveClassDialog({ liveClass }: { liveClass: LiveClassesData[number] }) {
  const [open, setOpen] = useState(false);
  const mutation = useCancelLiveClass();

  async function handleCancel() {
    if (mutation.isPending) return;
    await mutation.mutateAsync(liveClass.id);
    setOpen(false);
  }

  return (
    <AlertDialog open={open} onOpenChange={(next) => !mutation.isPending && setOpen(next)}>
      <AlertDialogTrigger
        render={<button type="button" className="inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-lg border border-destructive/30 bg-background px-3 text-sm font-medium text-destructive hover:bg-destructive/10 disabled:cursor-not-allowed disabled:opacity-50" disabled={mutation.isPending || liveClass.status === "CANCELLED" || liveClass.status === "ENDED"} />}
      >
        <Trash2 className="size-4" /> Cancel
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogMedia><Trash2 /></AlertDialogMedia>
          <AlertDialogTitle>Cancel this live class?</AlertDialogTitle>
          <AlertDialogDescription>
            This removes the scheduled Zoom session and cannot be undone.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={mutation.isPending}>Keep scheduled</AlertDialogCancel>
          <AlertDialogAction variant="destructive" onClick={handleCancel} disabled={mutation.isPending}>
            {mutation.isPending && <Loader2 className="size-4 animate-spin" />} Confirm cancellation
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
